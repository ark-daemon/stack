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
  const [principalInput, setPrincipalInput] = useState('');
  const [installmentInput, setInstallmentInput] = useState('');
  const [totalCountInput, setTotalCountInput] = useState('6');
  const [paidCountInput, setPaidCountInput] = useState('0');
  const [frequency, setFrequency] = useState<OlaPaymentFrequency>('monthly');
  const [nextDueDate, setNextDueDate] = useState(() =>
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );
  const [paymentAccountId, setPaymentAccountId] = useState<string>('gcash');
  const [creditToWallet, setCreditToWallet] = useState(false);
  const [creditAccountId, setCreditAccountId] = useState<string>('gcash');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'due' | 'fee'>('due');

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

  const selectedPreset =
    PRESET_OLA_APPS.find((p) => p.id === selectedPresetId) ||
    PRESET_OLA_APPS[0];

  const resolvedAppName =
    selectedPresetId === 'custom'
      ? customAppName.trim() || 'Custom OLA'
      : selectedPreset.name;

  // Live cost preview metrics while filling form
  const previewPrincipal = Math.max(0, parseFloat(principalInput) || 0);
  const previewInstallment = Math.max(0, parseFloat(installmentInput) || 0);
  const previewTotalCount = Math.max(1, parseInt(totalCountInput, 10) || 1);
  const previewPaidCount = Math.max(
    0,
    Math.min(parseInt(paidCountInput, 10) || 0, previewTotalCount)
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
      setTotalCountInput('1');
    }
  };

  const resetForm = () => {
    setSelectedPresetId('gloan');
    setCustomAppName('');
    setLoanLabel('');
    setPrincipalInput('');
    setInstallmentInput('');
    setTotalCountInput('6');
    setPaidCountInput('0');
    setFrequency('monthly');
    setCreditToWallet(false);
    setFormError(null);
  };

  const handleCreateOla = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const principal = parseFloat(principalInput);
    const installment = parseFloat(installmentInput);
    const totalCount = parseInt(totalCountInput, 10);
    const paidCount = parseInt(paidCountInput, 10) || 0;

    if (!Number.isFinite(principal) || principal < 0) {
      setFormError('Enter how much money you got.');
      return;
    }
    if (!Number.isFinite(installment) || installment <= 0) {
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
      await createOlaLoan({
        appName: resolvedAppName,
        loanLabel: loanLabel.trim() || undefined,
        principalReceived: principal,
        installmentAmount: installment,
        totalInstallments: totalCount,
        paidInstallments: paidCount,
        frequency,
        nextDueDate: new Date(nextDueDate || Date.now()).toISOString(),
        paymentAccountId: paymentAccountId || topAccounts[0]?.id || 'gcash',
        accentColor: selectedPreset.accentColor,
        creditReceivedToAccountId: creditToWallet ? creditAccountId : undefined,
      });

      setAdding(false);
      resetForm();
      setFeedback(`Added ${resolvedAppName} loan tracker`);
      setTimeout(() => setFeedback(null), 3000);
    } catch (err: any) {
      setFormError(err?.message || 'Could not save OLA loan.');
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
    <div className="apple-glass-card p-4 shadow-sm space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Landmark className="size-4 text-rose-400 shrink-0" />
          <h3 className="font-semibold text-xs text-[var(--text-primary)] whitespace-nowrap">
            OLA Loans
          </h3>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {totalRemainingPhp > 0 && (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-400 border border-rose-500/25 tabular-nums">
              {formatCurrency(totalRemainingDisplayed, displayCurrency)} left
            </span>
          )}
          <button
            type="button"
            onClick={() => setAdding((v) => !v)}
            className="text-[11px] font-medium text-[#6366F1] dark:text-[#38BDF8] hover:underline flex items-center gap-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]"
          >
            <Plus className="size-3" />
            {adding ? 'Close' : 'Add'}
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 text-xs flex items-center gap-1.5">
          <CheckCircle2 className="size-3.5 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Add OLA Form */}
      {adding && (
        <form
          onSubmit={handleCreateOla}
          className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-3 space-y-2.5 text-xs"
        >
          {/* Quick App Preset Pills */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-[var(--text-secondary)] block">
              Which OLA / BNPL App?
            </label>
            <div className="flex flex-wrap gap-1">
              {PRESET_OLA_APPS.slice(0, 7).map((preset) => {
                const active = selectedPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setSelectedPresetId(preset.id)}
                    className={cn(
                      'px-2 py-1 rounded-lg text-[10px] font-semibold border transition-colors',
                      active
                        ? 'bg-[#007AFF] text-white border-[#007AFF]'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    {preset.name.replace(/\s*\([^)]*\)/, '')}
                  </button>
                );
              })}
              <select
                aria-label="Choose OLA app"
                value={selectedPresetId}
                onChange={(e) => setSelectedPresetId(e.target.value)}
                className="px-2 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[10px] font-medium text-[var(--text-primary)] focus:outline-none focus:border-[#007AFF]"
              >
                {PRESET_OLA_APPS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {selectedPresetId === 'custom' && (
              <input
                type="text"
                value={customAppName}
                onChange={(e) => setCustomAppName(e.target.value)}
                placeholder="Enter app name (e.g. Maya Personal Loan)"
                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#007AFF]"
                autoFocus
              />
            )}

            <input
              type="text"
              value={loanLabel}
              onChange={(e) => setLoanLabel(e.target.value)}
              placeholder="Label (optional, e.g. Phone, Emergency cash)"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#007AFF]"
            />
          </div>

          {/* Core Loan Inputs: How much got, how much pay, schedule */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-medium text-[var(--text-muted)] block mb-1">
                How much you got (₱)
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                value={principalInput}
                onChange={(e) => setPrincipalInput(e.target.value)}
                placeholder="e.g. 10000"
                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] tabular-nums focus:outline-none focus:border-[#007AFF]"
              />
            </div>

            <div>
              <label className="text-[10px] font-medium text-[var(--text-muted)] block mb-1">
                Pay per schedule (₱)
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="1"
                value={installmentInput}
                onChange={(e) => setInstallmentInput(e.target.value)}
                placeholder="e.g. 1950"
                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] tabular-nums focus:outline-none focus:border-[#007AFF]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-medium text-[var(--text-muted)] block mb-1">
                Every when you pay
              </label>
              <select
                value={frequency}
                onChange={(e) =>
                  handleFrequencyChange(e.target.value as OlaPaymentFrequency)
                }
                className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#007AFF]"
              >
                {Object.entries(OLA_FREQUENCY_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="text-[10px] font-medium text-[var(--text-muted)] block mb-1 whitespace-nowrap">
                  Total pays
                </label>
                <input
                  type="number"
                  min="1"
                  max="120"
                  value={totalCountInput}
                  onChange={(e) => setTotalCountInput(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] tabular-nums focus:outline-none focus:border-[#007AFF]"
                />
              </div>
              <div>
                <label className="text-[10px] font-medium text-[var(--text-muted)] block mb-1 whitespace-nowrap">
                  Paid
                </label>
                <input
                  type="number"
                  min="0"
                  max={previewTotalCount}
                  value={paidCountInput}
                  onChange={(e) => setPaidCountInput(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] tabular-nums focus:outline-none focus:border-[#007AFF]"
                />
              </div>
            </div>
          </div>

          {/* Next Due Date + Pay From Account */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-medium text-[var(--text-muted)] block mb-1">
                Next due date
              </label>
              <input
                type="date"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
                className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#007AFF]"
              />
            </div>

            <div>
              <label className="text-[10px] font-medium text-[var(--text-muted)] block mb-1">
                Pay from account
              </label>
              <select
                value={paymentAccountId}
                onChange={(e) => setPaymentAccountId(e.target.value)}
                className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#007AFF]"
              >
                {topAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Optional deposit received cash to wallet */}
          <div className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-2 space-y-1.5">
            <label className="flex items-center gap-2 cursor-pointer text-[11px] text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={creditToWallet}
                onChange={(e) => setCreditToWallet(e.target.checked)}
                className="rounded accent-[#007AFF]"
              />
              <span>Add received ₱ amount to my wallet balance now</span>
            </label>
            {creditToWallet && (
              <div className="flex items-center gap-2 pl-5">
                <span className="text-[10px] text-[var(--text-muted)]">
                  Deposit into:
                </span>
                <select
                  value={creditAccountId}
                  onChange={(e) => setCreditAccountId(e.target.value)}
                  className="px-2 py-1 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-primary)] focus:outline-none"
                >
                  {topAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Live Cost Transparency Preview */}
          {(previewPrincipal > 0 || previewInstallment > 0) && (
            <div className="rounded-lg bg-rose-500/10 border border-rose-500/25 p-2.5 space-y-1 text-[11px] tabular-nums">
              <div className="flex items-center gap-1 font-semibold text-rose-400">
                <Sparkles className="size-3 shrink-0" />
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
              <div className="flex items-center justify-between text-[10px] text-[var(--text-secondary)]">
                <span>
                  Interest &amp; Fees:{' '}
                  <strong
                    className={
                      livePreview.interestAndFees > 0
                        ? 'text-rose-400'
                        : 'text-emerald-400'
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
            <div className="text-[11px] text-rose-400 font-medium">
              {formError}
            </div>
          )}

          <div className="flex justify-end gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => {
                setAdding(false);
                resetForm();
              }}
              className="px-2.5 py-1.5 rounded-lg bg-black/10 dark:bg-white/10 text-[11px] text-[var(--text-secondary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-3 py-1.5 rounded-lg bg-[#007AFF] dark:bg-[#0A84FF] text-white font-semibold text-[11px] transition-transform duration-150 active:scale-[0.97] disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Save OLA Loan'}
            </button>
          </div>
        </form>
      )}

      {/* Active OLA Loans List */}
      {loans.length === 0 && !adding ? (
        <div className="py-4 text-center text-xs text-[var(--text-muted)]">
          No OLA loans tracked. Tap <strong>+ Add</strong> to log GLoan,
          SPayLater, Billease, or any installment.
        </div>
      ) : (
        <div className="space-y-2.5">
          {activeLoans.length > 0 && topPriority && topPriority.metrics.interestAndFees > 0 && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-2.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-400 whitespace-nowrap">
                  <Flame className="size-3.5 shrink-0" />
                  <span>Payoff Priority</span>
                </div>
                {activeLoans.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSortBy((prev) => (prev === 'due' ? 'fee' : 'due'))
                    }
                    className="px-2 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[10px] font-medium text-[var(--text-primary)] flex items-center gap-1 hover:border-amber-400/50 transition-transform duration-160 active:scale-[0.97] whitespace-nowrap shrink-0"
                  >
                    <ArrowUpDown className="size-2.5 text-amber-400 shrink-0" />
                    <span>
                      {sortBy === 'due' ? 'Sort: Due' : 'Sort: Fee'}
                    </span>
                  </button>
                )}
              </div>
              <div className="text-[11px] text-[var(--text-primary)] tabular-nums leading-snug">
                <span className="font-semibold">#1 Pay First:</span>{' '}
                <span>{topPriority.loan.appName}</span>{' '}
                <span className="text-rose-400 font-semibold whitespace-nowrap">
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
              <div className="text-[10px] text-[var(--text-muted)] tabular-nums">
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

            return (
              <div
                key={loan.id}
                className="rounded-xl bg-[var(--bg-base)] border border-[var(--border-subtle)] p-3 text-xs space-y-2"
              >
                {/* Top Row: Brand dot, Name, Frequency badge & Delete */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className="size-2 rounded-full shrink-0"
                        style={{
                          backgroundColor: loan.accentColor || '#6366F1',
                        }}
                      />
                      <span className="font-semibold text-[var(--text-primary)] truncate">
                        {loan.appName}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-secondary)] font-medium">
                        {OLA_FREQUENCY_SHORT_LABELS[loan.frequency]}
                      </span>
                      {activeLoans.length > 1 &&
                        rankByLoanId.get(loan.id) === 1 &&
                        metrics.interestAndFees > 0 && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/25 font-semibold">
                            Highest Fee
                          </span>
                        )}
                    </div>
                    {loan.loanLabel && (
                      <div className="text-[11px] text-[var(--text-secondary)] truncate pl-3.5 mt-0.5">
                        {loan.loanLabel}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={cn(
                        'text-[10px] font-medium flex items-center gap-0.5 px-1.5 py-0.5 rounded-full',
                        daysLeft < 0
                          ? 'bg-rose-500/15 text-rose-400'
                          : daysLeft <= 4
                          ? 'bg-amber-500/15 text-amber-400'
                          : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                      )}
                    >
                      <Clock className="size-2.5" />
                      {daysLeft === 0
                        ? 'Due today'
                        : daysLeft > 0
                        ? `Due ${daysLeft}d (${format(dueDate, 'MMM d')})`
                        : `Overdue (${format(dueDate, 'MMM d')})`}
                    </span>
                    <button
                      type="button"
                      aria-label={`Delete ${loan.appName} loan`}
                      onClick={() => deleteOlaLoan(loan.id)}
                      className="text-[var(--text-muted)] hover:text-rose-400 p-0.5 transition-transform duration-120 active:scale-[0.95]"
                      title="Delete loan"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                </div>

                {/* Key Metrics Grid: Got / Pay / Left */}
                <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-2 tabular-nums">
                  <div className="min-w-0">
                    <div className="text-[10px] text-[var(--text-muted)] truncate">
                      Got
                    </div>
                    <div className="font-semibold text-[var(--text-primary)] text-[11px] whitespace-nowrap truncate">
                      {formatCurrency(dispGot, displayCurrency)}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] text-[var(--text-muted)] truncate">
                      Pay / Term
                    </div>
                    <div className="font-semibold text-[var(--text-primary)] text-[11px] whitespace-nowrap truncate">
                      {formatCurrency(dispInstallment, displayCurrency)}
                    </div>
                  </div>
                  <div className="min-w-0 text-right">
                    <div className="text-[10px] text-[var(--text-muted)] truncate">
                      Left
                    </div>
                    <div className="font-bold text-rose-400 text-[11px] whitespace-nowrap truncate">
                      {formatCurrency(dispRemaining, displayCurrency)}
                    </div>
                  </div>
                </div>

                {/* Progress Bar + Transparency Metadata + Action Button */}
                <div className="space-y-2">
                  <div className="space-y-1">
                    <div className="h-1.5 w-full rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-[width] duration-250 ease-out"
                        style={{
                          width: `${metrics.progressPercentage}%`,
                          backgroundColor: loan.accentColor || '#6366F1',
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[10px] tabular-nums">
                      <span className="text-[var(--text-muted)]">
                        {loan.paidInstallments}/{loan.totalInstallments} paid
                      </span>
                      <span
                        className={
                          metrics.interestAndFees > 0
                            ? 'text-rose-400 font-medium'
                            : 'text-emerald-400 font-medium'
                        }
                      >
                        {metrics.interestAndFees > 0
                          ? `Fee: +${formatCurrency(dispInterest, displayCurrency)} (${metrics.interestPercentage}%)`
                          : '0% interest'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[10px] text-[var(--text-muted)] truncate">
                      Via {acc?.name || 'Wallet'}
                    </span>

                    <button
                      type="button"
                      onClick={() => handlePayInstallment(loan)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-[11px] font-semibold text-emerald-400 flex items-center gap-1 transition-transform duration-160 active:scale-[0.97] shrink-0"
                      title={`Log installment via ${acc?.name || 'account'} and move due date`}
                    >
                      <Check className="size-3" />
                      <span>
                        Pay {formatCurrency(dispInstallment, displayCurrency)}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Completed Loans */}
          {paidLoans.length > 0 && (
            <div className="pt-1 space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Paid Off ({paidLoans.length})
              </div>
              {paidLoans.map((loan) => (
                <div
                  key={loan.id}
                  className="rounded-xl bg-[var(--bg-base)]/60 border border-[var(--border-subtle)] p-2 text-xs flex items-center justify-between gap-2 opacity-75"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <CheckCircle2 className="size-3.5 text-emerald-400 shrink-0" />
                    <span className="font-medium text-[var(--text-primary)] truncate line-through">
                      {loan.appName}
                    </span>
                    <span className="text-[10px] text-[var(--text-muted)] tabular-nums shrink-0">
                      {loan.totalInstallments}/{loan.totalInstallments}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${loan.appName}`}
                    onClick={() => deleteOlaLoan(loan.id)}
                    className="text-[var(--text-muted)] hover:text-rose-400 p-0.5 shrink-0 transition-transform duration-120 active:scale-[0.95]"
                  >
                    <Trash2 className="size-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
