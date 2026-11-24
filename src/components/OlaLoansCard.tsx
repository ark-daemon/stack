import React, { useMemo, useState } from 'react';
import {
  Landmark,
  Plus,
  Check,
  Trash2,
  CheckCircle2,
  Clock,
  Sparkles,
  Flame,
  ArrowUpDown,
} from 'lucide-react';
import { differenceInDays, format, parseISO } from 'date-fns';
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@ui-sdk/react/alert-dialog';
import { Button } from '@ui-sdk/react/button';
import { Checkbox, CheckboxIndicator } from '@ui-sdk/react/checkbox';
import { DateInput } from '@ui-sdk/react/date-input';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from '@ui-sdk/react/number-input';
import {
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
} from '@ui-sdk/react/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select';
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from '@ui-sdk/react/slider';
import {
  type Account,
  type CurrencyCode,
  type OlaLoan,
  type OlaPaymentFrequency,
} from '../db';
import {
  PRESET_OLA_APPS,
  OLA_FREQUENCY_LABELS,
  OLA_FREQUENCY_SHORT_LABELS,
  computeOlaLoanMetrics,
  rankOlaLoansForPayoff,
  createOlaLoan,
  payOlaInstallment,
  deleteOlaLoan,
} from '../domain/loans';
import { convertCurrency } from '../services/fx';
import { triggerHaptic } from '../lib/haptics';
import { cn, formatCurrency } from '../lib/utils';

interface OlaLoansCardProps {
  loans: OlaLoan[];
  accounts: Account[];
  displayCurrency: CurrencyCode;
  usdToPhp: number;
}

function paymentsPerMonth(freq: OlaPaymentFrequency): number {
  switch (freq) {
    case 'bimonthly':
      return 2;
    case 'biweekly':
      return 26 / 12;
    case 'weekly':
      return 52 / 12;
    case 'monthly':
    case 'onetime':
    default:
      return 1;
  }
}

function simulateMonthsToPayoff(
  orderedLoans: OlaLoan[],
  extraMonthlyPhp: number
): number {
  const balances = orderedLoans.map((l) => computeOlaLoanMetrics(l).remainingBalance);
  const monthlyRates = orderedLoans.map(
    (l) => l.installmentAmount * paymentsPerMonth(l.frequency)
  );
  let months = 0;

  while (months < 120 && balances.some((b) => b > 0.01)) {
    months += 1;
    for (let i = 0; i < balances.length; i += 1) {
      if (balances[i] > 0) {
        balances[i] = Math.max(0, balances[i] - monthlyRates[i]);
      }
    }
    let pool = extraMonthlyPhp;
    for (let i = 0; i < balances.length && pool > 0; i += 1) {
      if (balances[i] > 0) {
        const applied = Math.min(balances[i], pool);
        balances[i] -= applied;
        pool -= applied;
      }
    }
  }

  return months;
}

export const OlaLoansCard: React.FC<OlaLoansCardProps> = ({
  loans,
  accounts,
  displayCurrency,
  usdToPhp,
}) => {
  const topAccounts = useMemo(
    () => accounts.filter((a) => !a.isPocket),
    [accounts]
  );
  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );

  const [adding, setAdding] = useState(false);
  const [selectedPresetId, setSelectedPresetId] = useState<string>('gloan');
  const [customAppName, setCustomAppName] = useState('');
  const [loanLabel, setLoanLabel] = useState('');
  const [principalInput, setPrincipalInput] = useState<number | null>(null);
  const [installmentInput, setInstallmentInput] = useState<number | null>(null);
  const [totalCountInput, setTotalCountInput] = useState<number | null>(6);
  const [paidCountInput, setPaidCountInput] = useState<number | null>(0);
  const [frequency, setFrequency] = useState<OlaPaymentFrequency>('monthly');
  const [nextDueDate, setNextDueDate] = useState<string | null>(() =>
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );
  const [paymentAccountId, setPaymentAccountId] = useState<string>('gcash');
  const [creditToWallet, setCreditToWallet] = useState(false);
  const [creditAccountId, setCreditAccountId] = useState<string>('gcash');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'due' | 'fee'>('due');
  const [extraMonthlyPhp, setExtraMonthlyPhp] = useState(0);

  const activeLoans = useMemo(
    () => loans.filter((l) => l.status !== 'paid'),
    [loans]
  );
  const paidLoans = useMemo(
    () => loans.filter((l) => l.status === 'paid'),
    [loans]
  );

  const payoffRankings = useMemo(
    () => rankOlaLoansForPayoff(activeLoans),
    [activeLoans]
  );
  const topPriority = payoffRankings[0];

  const rankByLoanId = useMemo(() => {
    const map = new Map<string, number>();
    payoffRankings.forEach((item) => map.set(item.loan.id, item.rank));
    return map;
  }, [payoffRankings]);

  const displayedActiveLoans = useMemo(() => {
    if (sortBy === 'fee') {
      return payoffRankings.map((item) => item.loan);
    }
    return activeLoans;
  }, [sortBy, payoffRankings, activeLoans]);

  const totalExtraFeesPhp = useMemo(
    () =>
      payoffRankings.reduce(
        (sum, r) => sum + Math.max(0, r.metrics.interestAndFees),
        0
      ),
    [payoffRankings]
  );
  const totalExtraFeesDisplayed = convertCurrency(
    totalExtraFeesPhp,
    'PHP',
    displayCurrency,
    usdToPhp
  );

  const totalRemainingPhp = useMemo(
    () =>
      activeLoans.reduce(
        (sum, l) => sum + computeOlaLoanMetrics(l).remainingBalance,
        0
      ),
    [activeLoans]
  );

  const totalRemainingDisplayed = convertCurrency(
    totalRemainingPhp,
    'PHP',
    displayCurrency,
    usdToPhp
  );

  const acceleratorStats = useMemo(() => {
    if (activeLoans.length === 0 || extraMonthlyPhp <= 0) {
      return { daysSaved: 0, installmentsSaved: 0, monthsLeft: 0 };
    }
    const ordered = payoffRankings.map((r) => r.loan);
    const baselineMonths = simulateMonthsToPayoff(ordered, 0);
    const acceleratedMonths = simulateMonthsToPayoff(ordered, extraMonthlyPhp);
    const monthsSaved = Math.max(0, baselineMonths - acceleratedMonths);
    const daysSaved = monthsSaved * 30;
    const totalRemainingInstallments = ordered.reduce(
      (sum, l) => sum + computeOlaLoanMetrics(l).remainingInstallments,
      0
    );
    const avgInstallment =
      ordered.reduce((sum, l) => sum + l.installmentAmount, 0) /
      Math.max(1, ordered.length);
    const installmentsSaved = Math.min(
      totalRemainingInstallments,
      Math.max(
        monthsSaved,
        Math.floor((extraMonthlyPhp * acceleratedMonths) / Math.max(1, avgInstallment))
      )
    );
    return { daysSaved, installmentsSaved, monthsLeft: acceleratedMonths };
  }, [activeLoans.length, payoffRankings, extraMonthlyPhp]);

  const selectedPreset =
    PRESET_OLA_APPS.find((p) => p.id === selectedPresetId) ||
    PRESET_OLA_APPS[0];

  const resolvedAppName =
    selectedPresetId === 'custom'
      ? customAppName.trim() || 'Custom OLA'
      : selectedPreset.name;

  const presetSelectItems = useMemo(
    () => PRESET_OLA_APPS.map((p) => ({ value: p.id, label: p.name })),
    []
  );

  const frequencySelectItems = useMemo(
    () =>
      (Object.entries(OLA_FREQUENCY_LABELS) as [OlaPaymentFrequency, string][]).map(
        ([value, label]) => ({ value, label })
      ),
    []
  );

  const accountSelectItems = useMemo(
    () => topAccounts.map((a) => ({ value: a.id, label: a.name })),
    [topAccounts]
  );

  const previewPrincipal = Math.max(0, principalInput ?? 0);
  const previewInstallment = Math.max(0, installmentInput ?? 0);
  const previewTotalCount = Math.max(1, Math.floor(totalCountInput ?? 1));
  const previewPaidCount = Math.max(
    0,
    Math.min(Math.floor(paidCountInput ?? 0), previewTotalCount)
  );
  const livePreview = computeOlaLoanMetrics({
    principalReceived: previewPrincipal,
    installmentAmount: previewInstallment,
    totalInstallments: previewTotalCount,
    paidInstallments: previewPaidCount,
  });

  const handleFrequencyChange = (nextFreq: OlaPaymentFrequency) => {
    setFrequency(nextFreq);
    if (nextFreq === 'onetime') {
      setTotalCountInput(1);
    }
  };

  const resetForm = () => {
    setSelectedPresetId('gloan');
    setCustomAppName('');
    setLoanLabel('');
    setPrincipalInput(null);
    setInstallmentInput(null);
    setTotalCountInput(6);
    setPaidCountInput(0);
    setFrequency('monthly');
    setCreditToWallet(false);
    setFormError(null);
  };

  const handleCreateOla = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const principal = principalInput;
    const installment = installmentInput;
    const totalCount = Math.floor(totalCountInput ?? 0);
    const paidCount = Math.floor(paidCountInput ?? 0);

    if (principal === null || !Number.isFinite(principal) || principal < 0) {
      setFormError('Enter how much money you got.');
      return;
    }
    if (installment === null || !Number.isFinite(installment) || installment <= 0) {
      setFormError('Enter how much you pay per schedule.');
      return;
    }
    if (!Number.isFinite(totalCount) || totalCount < 1) {
      setFormError('Total number of payments must be at least 1.');
      return;
    }
    if (selectedPresetId === 'custom' && !customAppName.trim()) {
      setFormError('Enter a name for your custom lending app.');
      return;
    }

    setSubmitting(true);
    try {
      const resolvedDue = nextDueDate || new Date().toISOString().slice(0, 10);
      await createOlaLoan({
        appName: resolvedAppName,
        loanLabel: loanLabel.trim() || undefined,
        principalReceived: principal,
        installmentAmount: installment,
        totalInstallments: totalCount,
        paidInstallments: paidCount,
        frequency,
        nextDueDate: new Date(resolvedDue).toISOString(),
        paymentAccountId: paymentAccountId || topAccounts[0]?.id || 'gcash',
        accentColor: selectedPreset.accentColor,
        creditReceivedToAccountId: creditToWallet ? creditAccountId : undefined,
      });

      setAdding(false);
      resetForm();
      setFeedback(`Added ${resolvedAppName} loan tracker`);
      setTimeout(() => setFeedback(null), 3000);
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Could not save OLA loan.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayInstallment = async (loan: OlaLoan) => {
    const updated = await payOlaInstallment(loan.id);
    if (updated) {
      triggerHaptic('commit');
      const doneText =
        updated.status === 'paid'
          ? `Paid final installment for ${loan.appName}!`
          : `Logged payment (${updated.paidInstallments}/${updated.totalInstallments}) for ${loan.appName}`;
      setFeedback(doneText);
      setTimeout(() => setFeedback(null), 3200);
    }
  };

  return (
    <div className="apple-glass-card p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Landmark className="size-4 text-[var(--debt-rose)] shrink-0" />
          <h3 className="font-semibold text-sm text-[var(--text-primary)] whitespace-nowrap">
            OLA Loans
          </h3>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {totalRemainingPhp > 0 && (
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[var(--debt-rose-bg)] text-[var(--debt-rose)] border border-[var(--debt-rose)]/25 tabular-nums">
              {formatCurrency(totalRemainingDisplayed, displayCurrency)} left
            </span>
          )}
          <Button
            type="button"
            onClick={() => setAdding((v) => !v)}
            className="btn-auto h-auto px-2 py-1 rounded-lg bg-transparent border-0 text-xs font-semibold text-[var(--brand-primary)] hover:underline flex items-center gap-1"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            <span>{adding ? 'Close loan form' : 'Add OLA loan'}</span>
          </Button>
        </div>
      </div>

      {feedback && (
        <div className="p-2.5 rounded-xl bg-[var(--income-emerald-tint)] border border-[var(--income-emerald)]/25 text-[var(--income-emerald)] text-xs flex items-center gap-1.5">
          <CheckCircle2 className="size-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {adding && (
        <form
          onSubmit={handleCreateOla}
          className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-3.5 space-y-3 text-xs"
        >
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--text-secondary)]">
              Which OLA / BNPL App?
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_OLA_APPS.slice(0, 7).map((preset) => {
                const active = selectedPresetId === preset.id;
                return (
                  <Button
                    key={preset.id}
                    type="button"
                    onClick={() => setSelectedPresetId(preset.id)}
                    className={cn(
                      'btn-auto h-auto px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors',
                      active
                        ? 'bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] border-[var(--brand-primary)]'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    {preset.name.replace(/\s*\([^)]*\)/, '')}
                  </Button>
                );
              })}
            </div>

            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-muted)]">
                Lending app preset
              </FieldLabel>
              <Select
                value={selectedPresetId}
                onValueChange={(next) => next && setSelectedPresetId(next)}
                items={presetSelectItems}
              >
                <SelectTrigger className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {presetSelectItems.map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      <SelectItemIndicator />
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            {selectedPresetId === 'custom' && (
              <Field>
                <FieldLabel className="text-xs font-medium text-[var(--text-muted)]">
                  Custom lending app name
                </FieldLabel>
                <Input
                  type="text"
                  value={customAppName}
                  onValueChange={setCustomAppName}
                  placeholder="Enter app name (e.g. Maya Personal Loan)"
                  className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
                />
              </Field>
            )}

            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-muted)]">
                Loan label (optional)
              </FieldLabel>
              <Input
                type="text"
                value={loanLabel}
                onValueChange={setLoanLabel}
                placeholder="Label (optional, e.g. Phone, Emergency cash)"
                className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-muted)]">
                How much you got (₱)
              </FieldLabel>
              <NumberInput
                value={principalInput}
                onValueChange={(v) => setPrincipalInput(v)}
                min={0}
                step={0.01}
              >
                <NumberInputGroup className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg">
                  <NumberInputDecrement aria-label="Decrease principal" />
                  <NumberInputControl
                    placeholder="10000"
                    className="w-full text-xs text-[var(--text-primary)] tabular-nums"
                  />
                  <NumberInputIncrement aria-label="Increase principal" />
                </NumberInputGroup>
              </NumberInput>
            </Field>

            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-muted)]">
                Pay per schedule (₱)
              </FieldLabel>
              <NumberInput
                value={installmentInput}
                onValueChange={(v) => setInstallmentInput(v)}
                min={0}
                step={0.01}
              >
                <NumberInputGroup className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg">
                  <NumberInputDecrement aria-label="Decrease installment" />
                  <NumberInputControl
                    placeholder="1950"
                    className="w-full text-xs text-[var(--text-primary)] tabular-nums"
                  />
                  <NumberInputIncrement aria-label="Increase installment" />
                </NumberInputGroup>
              </NumberInput>
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-muted)]">
                Every when you pay
              </FieldLabel>
              <Select
                value={frequency}
                onValueChange={(val) => val && handleFrequencyChange(val)}
                items={frequencySelectItems}
              >
                <SelectTrigger className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {frequencySelectItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      <SelectItemIndicator />
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <div className="grid grid-cols-2 gap-2">
              <Field>
                <FieldLabel className="text-xs font-medium text-[var(--text-muted)] whitespace-nowrap">
                  Total pays
                </FieldLabel>
                <NumberInput
                  value={totalCountInput}
                  onValueChange={(v) => setTotalCountInput(v)}
                  min={1}
                  max={120}
                  step={1}
                >
                  <NumberInputGroup className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg">
                    <NumberInputDecrement aria-label="Decrease total pays" />
                    <NumberInputControl className="w-full text-xs text-[var(--text-primary)] tabular-nums" />
                    <NumberInputIncrement aria-label="Increase total pays" />
                  </NumberInputGroup>
                </NumberInput>
              </Field>
              <Field>
                <FieldLabel className="text-xs font-medium text-[var(--text-muted)] whitespace-nowrap">
                  Paid count
                </FieldLabel>
                <NumberInput
                  value={paidCountInput}
                  onValueChange={(v) => setPaidCountInput(v)}
                  min={0}
                  max={previewTotalCount}
                  step={1}
                >
                  <NumberInputGroup className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg">
                    <NumberInputDecrement aria-label="Decrease paid count" />
                    <NumberInputControl className="w-full text-xs text-[var(--text-primary)] tabular-nums" />
                    <NumberInputIncrement aria-label="Increase paid count" />
                  </NumberInputGroup>
                </NumberInput>
              </Field>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-muted)]">
                Next due date
              </FieldLabel>
              <DateInput
                value={nextDueDate}
                onValueChange={(val) => setNextDueDate(val)}
                className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg text-xs text-[var(--text-primary)]"
              />
            </Field>

            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-muted)]">
                Pay from account
              </FieldLabel>
              <Select
                value={paymentAccountId}
                onValueChange={(val) => val && setPaymentAccountId(val)}
                items={accountSelectItems}
              >
                <SelectTrigger className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {accountSelectItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      <SelectItemIndicator />
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <div className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-2.5 space-y-2">
            <Field className="flex-row! items-center gap-2">
              <Checkbox
                checked={creditToWallet}
                onCheckedChange={(checked) => setCreditToWallet(checked === true)}
              >
                <CheckboxIndicator />
              </Checkbox>
              <FieldLabel className="text-xs text-[var(--text-primary)] cursor-pointer font-normal">
                Add received ₱ amount to my wallet balance now
              </FieldLabel>
            </Field>

            {creditToWallet && (
              <div className="pl-6">
                <Field>
                  <FieldLabel className="text-xs text-[var(--text-muted)]">
                    Deposit loan proceeds into
                  </FieldLabel>
                  <Select
                    value={creditAccountId}
                    onValueChange={(val) => val && setCreditAccountId(val)}
                    items={accountSelectItems}
                  >
                    <SelectTrigger className="w-full h-8 px-2.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {accountSelectItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          <SelectItemIndicator />
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
            )}
          </div>

          {(previewPrincipal > 0 || previewInstallment > 0) && (
            <div className="rounded-lg bg-[var(--debt-rose-bg)] border border-[var(--debt-rose)]/25 p-2.5 space-y-1 text-xs tabular-nums">
              <div className="flex items-center gap-1 font-semibold text-[var(--debt-rose)]">
                <Sparkles className="size-3.5 shrink-0" />
                <span>Loan Summary Preview</span>
              </div>
              <div className="text-[var(--text-primary)]">
                Got{' '}
                <span className="font-semibold">
                  {formatCurrency(
                    convertCurrency(previewPrincipal, 'PHP', displayCurrency, usdToPhp),
                    displayCurrency
                  )}
                </span>{' '}
                → Total payback{' '}
                <span className="font-semibold">
                  {formatCurrency(
                    convertCurrency(
                      livePreview.totalPayable,
                      'PHP',
                      displayCurrency,
                      usdToPhp
                    ),
                    displayCurrency
                  )}
                </span>{' '}
                <span className="text-[var(--text-muted)]">
                  ({formatCurrency(
                    convertCurrency(
                      previewInstallment,
                      'PHP',
                      displayCurrency,
                      usdToPhp
                    ),
                    displayCurrency
                  )}{' '}
                  × {previewTotalCount})
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>
                  Interest &amp; Fees:{' '}
                  <strong
                    className={
                      livePreview.interestAndFees > 0
                        ? 'text-[var(--debt-rose)]'
                        : 'text-[var(--income-emerald)]'
                    }
                  >
                    {livePreview.interestAndFees >= 0 ? '+' : ''}
                    {formatCurrency(
                      convertCurrency(
                        livePreview.interestAndFees,
                        'PHP',
                        displayCurrency,
                        usdToPhp
                      ),
                      displayCurrency
                    )}{' '}
                    ({livePreview.interestPercentage}%)
                  </strong>
                </span>
                <span>
                  Left:{' '}
                  <strong>
                    {formatCurrency(
                      convertCurrency(
                        livePreview.remainingBalance,
                        'PHP',
                        displayCurrency,
                        usdToPhp
                      ),
                      displayCurrency
                    )}
                  </strong>
                </span>
              </div>
            </div>
          )}

          {formError && (
            <div className="text-xs text-[var(--debt-rose)] font-medium">
              {formError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              onClick={() => {
                setAdding(false);
                resetForm();
              }}
              className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]"
            >
              Cancel loan form
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="btn-auto h-auto px-3.5 py-1.5 rounded-lg bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] font-semibold text-xs border-0 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Save OLA Loan'}
            </Button>
          </div>
        </form>
      )}

      {loans.length === 0 && !adding ? (
        <div className="py-5 text-center text-xs text-[var(--text-muted)]">
          No OLA loans tracked. Choose <strong>Add OLA loan</strong> to log GLoan,
          SPayLater, Billease, or any installment.
        </div>
      ) : (
        <div className="space-y-3">
          {activeLoans.length > 0 && (
            <div className="rounded-xl bg-[var(--bg-base)] border border-[var(--border-subtle)] p-3.5 space-y-2.5">
              <Field>
                <Slider
                  value={extraMonthlyPhp}
                  onValueChange={(next) =>
                    setExtraMonthlyPhp(Array.isArray(next) ? next[0] : next)
                  }
                  min={0}
                  max={20000}
                  step={500}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <FieldLabel className="font-semibold text-[var(--text-primary)]">
                      Extra monthly loan payment
                    </FieldLabel>
                    <SliderValue
                      aria-label="Extra monthly loan payment amount"
                      className="font-bold text-[var(--brand-primary)] tabular-nums"
                    >
                      {formatCurrency(
                        convertCurrency(extraMonthlyPhp, 'PHP', displayCurrency, usdToPhp),
                        displayCurrency
                      )}
                    </SliderValue>
                  </div>
                  <SliderControl className="mt-2">
                    <SliderTrack>
                      <SliderIndicator />
                      <SliderThumb />
                    </SliderTrack>
                  </SliderControl>
                </Slider>
              </Field>
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)] tabular-nums">
                <span>
                  {extraMonthlyPhp > 0
                    ? `Pays off ~${acceleratorStats.daysSaved} days earlier (${acceleratorStats.monthsLeft} mo left)`
                    : 'Slide to simulate extra monthly payoff'}
                </span>
                {extraMonthlyPhp > 0 && (
                  <span className="font-semibold text-[var(--income-emerald)] shrink-0">
                    {acceleratorStats.installmentsSaved} fewer payments
                  </span>
                )}
              </div>
            </div>
          )}

          {activeLoans.length > 0 && topPriority && topPriority.metrics.interestAndFees > 0 && (
            <div className="rounded-xl bg-[var(--warning-amber-tint)] border border-[var(--warning-amber)]/25 p-3 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--warning-amber)] whitespace-nowrap">
                  <Flame className="size-3.5 shrink-0" />
                  <span>Payoff Priority</span>
                </div>
                {activeLoans.length > 1 && (
                  <Button
                    type="button"
                    onClick={() =>
                      setSortBy((prev) => (prev === 'due' ? 'fee' : 'due'))
                    }
                    className="btn-auto h-auto px-2.5 py-1 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] flex items-center gap-1 hover:border-[var(--warning-amber)]/50 whitespace-nowrap shrink-0"
                  >
                    <ArrowUpDown className="size-3 text-[var(--warning-amber)] shrink-0" aria-hidden="true" />
                    <span>{sortBy === 'due' ? 'Sort: Due' : 'Sort: Fee'}</span>
                  </Button>
                )}
              </div>
              <div className="text-xs text-[var(--text-primary)] tabular-nums leading-snug">
                <span className="font-semibold">#1 Pay First:</span>{' '}
                <span>{topPriority.loan.appName}</span>{' '}
                <span className="text-[var(--debt-rose)] font-semibold whitespace-nowrap">
                  ({topPriority.metrics.interestPercentage}% • +
                  {formatCurrency(
                    convertCurrency(
                      topPriority.metrics.interestAndFees,
                      'PHP',
                      displayCurrency,
                      usdToPhp
                    ),
                    displayCurrency
                  )}
                  )
                </span>
              </div>
              <div className="text-xs text-[var(--text-muted)] tabular-nums">
                Total extra fees across {activeLoans.length} active OLA
                {activeLoans.length > 1 ? 's' : ''}:{' '}
                <span className="text-[var(--text-secondary)] font-medium">
                  {formatCurrency(totalExtraFeesDisplayed, displayCurrency)}
                </span>
              </div>
            </div>
          )}

          {displayedActiveLoans.map((loan) => {
            const metrics = computeOlaLoanMetrics(loan);
            const acc = accountMap.get(loan.paymentAccountId);
            const dueDate = parseISO(loan.nextDueDate);
            const daysLeft = differenceInDays(dueDate, new Date());

            const dispGot = convertCurrency(
              loan.principalReceived,
              'PHP',
              displayCurrency,
              usdToPhp
            );
            const dispInstallment = convertCurrency(
              loan.installmentAmount,
              'PHP',
              displayCurrency,
              usdToPhp
            );
            const dispRemaining = convertCurrency(
              metrics.remainingBalance,
              'PHP',
              displayCurrency,
              usdToPhp
            );
            const dispInterest = convertCurrency(
              metrics.interestAndFees,
              'PHP',
              displayCurrency,
              usdToPhp
            );
            const deleteLabel = `Remove ${loan.appName}${
              loan.loanLabel ? ` (${loan.loanLabel})` : ''
            } loan`;

            return (
              <div
                key={loan.id}
                className="rounded-xl bg-[var(--bg-base)] border border-[var(--border-subtle)] p-3.5 text-xs space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className="size-2.5 rounded-full shrink-0"
                        style={{
                          backgroundColor: loan.accentColor || '#6B5B95',
                        }}
                      />
                      <span className="font-semibold text-sm text-[var(--text-primary)] truncate">
                        {loan.appName}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-secondary)] font-medium">
                        {OLA_FREQUENCY_SHORT_LABELS[loan.frequency]}
                      </span>
                      {activeLoans.length > 1 &&
                        rankByLoanId.get(loan.id) === 1 &&
                        metrics.interestAndFees > 0 && (
                          <span className="text-xs px-2 py-0.5 rounded bg-[var(--warning-amber-tint)] text-[var(--warning-amber)] border border-[var(--warning-amber)]/25 font-semibold">
                            Highest Fee
                          </span>
                        )}
                    </div>
                    {loan.loanLabel && (
                      <div className="text-xs text-[var(--text-secondary)] truncate pl-4 mt-0.5">
                        {loan.loanLabel}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={cn(
                        'text-xs font-medium flex items-center gap-1 px-2 py-0.5 rounded-full',
                        daysLeft < 0
                          ? 'bg-[var(--debt-rose-bg)] text-[var(--debt-rose)]'
                          : daysLeft <= 4
                          ? 'bg-[var(--warning-amber-tint)] text-[var(--warning-amber)]'
                          : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                      )}
                    >
                      <Clock className="size-3" />
                      {daysLeft === 0
                        ? 'Due today'
                        : daysLeft > 0
                        ? `Due ${daysLeft}d (${format(dueDate, 'MMM d')})`
                        : `Overdue (${format(dueDate, 'MMM d')})`}
                    </span>

                    <AlertDialog>
                      <AlertDialogTrigger
                        aria-label={deleteLabel}
                        className="text-[var(--text-muted)] hover:text-[var(--debt-rose)] p-1 rounded-md border-0 bg-transparent"
                        title="Delete loan"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </AlertDialogTrigger>
                      <AlertDialogBackdrop />
                      <AlertDialogContent className="p-5 max-w-sm">
                        <AlertDialogTitle>Delete {loan.appName} loan?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Removes this loan tracker from OLA Loans. Existing paid transactions stay in your ledger.
                        </AlertDialogDescription>
                        <div className="mt-4 flex justify-end gap-2">
                          <AlertDialogClose className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)]">
                            Cancel
                          </AlertDialogClose>
                          <AlertDialogClose
                            value="confirm"
                            data-agent-confirm={`Deletes the ${loan.appName} loan schedule`}
                            action={() => deleteOlaLoan(loan.id)}
                            className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--debt-rose)] text-white text-xs font-semibold border-0"
                          >
                            Confirm loan removal
                          </AlertDialogClose>
                        </div>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-2.5 tabular-nums">
                  <div className="min-w-0">
                    <div className="text-xs text-[var(--text-muted)] truncate">Got</div>
                    <div className="font-semibold text-[var(--text-primary)] text-xs whitespace-nowrap truncate mt-0.5">
                      {formatCurrency(dispGot, displayCurrency)}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs text-[var(--text-muted)] truncate">
                      Pay / Term
                    </div>
                    <div className="font-semibold text-[var(--text-primary)] text-xs whitespace-nowrap truncate mt-0.5">
                      {formatCurrency(dispInstallment, displayCurrency)}
                    </div>
                  </div>
                  <div className="min-w-0 text-right">
                    <div className="text-xs text-[var(--text-muted)] truncate">Left</div>
                    <div className="font-bold text-[var(--debt-rose)] text-xs whitespace-nowrap truncate mt-0.5">
                      {formatCurrency(dispRemaining, displayCurrency)}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="space-y-1.5">
                    <Progress value={metrics.progressPercentage} max={100}>
                      <ProgressLabel className="sr-only">
                        {loan.appName} repayment progress
                      </ProgressLabel>
                      <ProgressTrack className="h-2 rounded-full bg-[var(--bg-elevated)]">
                        <ProgressIndicator
                          className="rounded-full"
                          style={{
                            backgroundColor: loan.accentColor || 'var(--brand-primary)',
                          }}
                        />
                      </ProgressTrack>
                    </Progress>
                    <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                      <span className="text-[var(--text-muted)]">
                        {loan.paidInstallments}/{loan.totalInstallments} paid
                      </span>
                      <span
                        className={
                          metrics.interestAndFees > 0
                            ? 'text-[var(--debt-rose)] font-medium'
                            : 'text-[var(--income-emerald)] font-medium'
                        }
                      >
                        {metrics.interestAndFees > 0
                          ? `Fee: +${formatCurrency(dispInterest, displayCurrency)} (${metrics.interestPercentage}%)`
                          : '0% interest'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-xs text-[var(--text-muted)] truncate">
                      Via {acc?.name || 'Wallet'}
                    </span>

                    <Button
                      type="button"
                      onClick={() => handlePayInstallment(loan)}
                      className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--income-emerald-tint)] hover:opacity-90 border border-[var(--income-emerald)]/30 text-xs font-semibold text-[var(--income-emerald)] flex items-center gap-1 shrink-0"
                      title={`Log installment via ${acc?.name || 'account'} and move due date`}
                    >
                      <Check className="size-3.5" aria-hidden="true" />
                      <span>
                        Pay {loan.appName} {formatCurrency(dispInstallment, displayCurrency)}
                      </span>
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}

          {paidLoans.length > 0 && (
            <div className="pt-1 space-y-2">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                Paid Off ({paidLoans.length})
              </div>
              {paidLoans.map((loan) => (
                <div
                  key={loan.id}
                  className="rounded-xl bg-[var(--bg-base)]/70 border border-[var(--border-subtle)] p-2.5 text-xs flex items-center justify-between gap-2 opacity-80"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="size-4 text-[var(--income-emerald)] shrink-0" />
                    <span className="font-medium text-[var(--text-primary)] truncate line-through">
                      {loan.appName}
                    </span>
                    <span className="text-xs text-[var(--text-muted)] tabular-nums shrink-0">
                      {loan.totalInstallments}/{loan.totalInstallments}
                    </span>
                  </div>
                  <AlertDialog>
                    <AlertDialogTrigger
                      aria-label={`Remove paid ${loan.appName} record`}
                      className="text-[var(--text-muted)] hover:text-[var(--debt-rose)] p-1 shrink-0 border-0 bg-transparent"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </AlertDialogTrigger>
                    <AlertDialogBackdrop />
                    <AlertDialogContent className="p-5 max-w-sm">
                      <AlertDialogTitle>Remove paid {loan.appName} record?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Clears this completed loan entry from your paid list.
                      </AlertDialogDescription>
                      <div className="mt-4 flex justify-end gap-2">
                        <AlertDialogClose className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)]">
                          Cancel
                        </AlertDialogClose>
                        <AlertDialogClose
                          value="confirm"
                          data-agent-confirm={`Deletes paid ${loan.appName} loan record`}
                          action={() => deleteOlaLoan(loan.id)}
                          className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--debt-rose)] text-white text-xs font-semibold border-0"
                        >
                          Confirm loan removal
                        </AlertDialogClose>
                      </div>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
