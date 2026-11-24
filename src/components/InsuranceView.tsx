import React, { useMemo, useState } from 'react';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import { CheckCircle2, Plus, Shield, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@ui-sdk/react/alert-dialog';
import { Button as SdkButton } from '@ui-sdk/react/button';
import { DateInput } from '@ui-sdk/react/date-input';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { Input as SdkInput } from '@ui-sdk/react/input';
import {
  NumberInput,
  NumberInputControl,
  NumberInputGroup,
} from '@ui-sdk/react/number-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select';
import type {
  Account,
  CurrencyCode,
  InsuranceKind,
  InsurancePolicy,
  PremiumCycle,
} from '../db';
import { monthlyPremiumEquivalent } from '../domain/modules';
import {
  createInsurancePolicy,
  deleteInsurancePolicy,
  recordInsurancePremiumPayment,
  updateInsurancePolicy,
} from '../domain/moduleStore';
import { convertCurrency } from '../services/fx';
import { cn, formatCurrency, SUPPORTED_CURRENCIES } from '../lib/utils';

const KIND_OPTIONS: { value: InsuranceKind; label: string }[] = [
  { value: 'life', label: 'Life' },
  { value: 'health', label: 'Health / HMO' },
  { value: 'auto', label: 'Auto' },
  { value: 'property', label: 'Property' },
  { value: 'travel', label: 'Travel' },
  { value: 'other', label: 'Other' },
];

const CYCLE_OPTIONS: { value: PremiumCycle; label: string }[] = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'semiannual', label: 'Every 6 Months' },
  { value: 'yearly', label: 'Yearly' },
];

interface InsuranceViewProps {
  policies: InsurancePolicy[];
  accounts: Account[];
  displayCurrency: CurrencyCode;
  usdToPhp: number;
  autoOpenAdd?: boolean;
  onConsumedAutoOpen?: () => void;
}

export const InsuranceView: React.FC<InsuranceViewProps> = ({
  policies,
  accounts,
  displayCurrency,
  usdToPhp,
  autoOpenAdd = false,
  onConsumedAutoOpen,
}) => {
  const paymentAccounts = useMemo(
    () =>
      accounts.filter(
        (a) => !a.isPocket && (a.type === 'bank' || a.type === 'wallet' || a.type === 'cash')
      ),
    [accounts]
  );

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [provider, setProvider] = useState('');
  const [kind, setKind] = useState<InsuranceKind>('health');
  const [currency, setCurrency] = useState<string>('PHP');
  const [coverageAmount, setCoverageAmount] = useState<number | null>(1000000);
  const [premiumAmount, setPremiumAmount] = useState<number | null>(2500);
  const [premiumCycle, setPremiumCycle] = useState<PremiumCycle>('monthly');
  const [nextDueDate, setNextDueDate] = useState<string | null>(() =>
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  );

  const [payingId, setPayingId] = useState<string | null>(null);
  const [payAccountId, setPayAccountId] = useState<string>('');

  const isFormOpen = showForm || autoOpenAdd;
  const effectivePayAccountId = payAccountId || paymentAccounts[0]?.id || '';

  const currencyItems = useMemo(
    () =>
      SUPPORTED_CURRENCIES.slice(0, 10).map((c) => ({
        value: c.code,
        label: `${c.code} (${c.symbol.trim()})`,
      })),
    []
  );

  const payAccountItems = useMemo(
    () =>
      paymentAccounts.map((a) => ({
        value: a.id,
        label: `${a.name} (${formatCurrency(a.balance, a.currency)})`,
      })),
    [paymentAccounts]
  );

  const totals = useMemo(() => {
    let totalCoverage = 0;
    let monthlyEquivalent = 0;
    let soonest: { policy: InsurancePolicy; date: Date } | null = null;

    for (const p of policies) {
      totalCoverage += convertCurrency(
        p.coverageAmount,
        p.currency,
        displayCurrency,
        usdToPhp
      );
      monthlyEquivalent += convertCurrency(
        monthlyPremiumEquivalent(p),
        p.currency,
        displayCurrency,
        usdToPhp
      );
      const d = parseISO(p.nextDueDate);
      if (!Number.isNaN(d.getTime()) && (!soonest || d < soonest.date)) {
        soonest = { policy: p, date: d };
      }
    }

    return { totalCoverage, monthlyEquivalent, soonest };
  }, [policies, displayCurrency, usdToPhp]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setProvider('');
    setKind('health');
    setCurrency(displayCurrency || 'PHP');
    setCoverageAmount(1000000);
    setPremiumAmount(2500);
    setPremiumCycle('monthly');
    setNextDueDate(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
    setShowForm(false);
    onConsumedAutoOpen?.();
  };

  const startEdit = (p: InsurancePolicy) => {
    setEditingId(p.id);
    setName(p.name);
    setProvider(p.provider);
    setKind(p.kind);
    setCurrency(p.currency);
    setCoverageAmount(p.coverageAmount);
    setPremiumAmount(p.premiumAmount);
    setPremiumCycle(p.premiumCycle);
    setNextDueDate(p.nextDueDate.slice(0, 10));
    setShowForm(true);
    onConsumedAutoOpen?.();
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !provider.trim() || !premiumAmount || premiumAmount <= 0) {
      toast.error('Enter policy name, provider, and premium amount.');
      return;
    }
    const isoDate = nextDueDate
      ? new Date(`${nextDueDate}T09:00:00`).toISOString()
      : new Date().toISOString();

    try {
      if (editingId) {
        await updateInsurancePolicy(editingId, {
          name: name.trim(),
          provider: provider.trim(),
          kind,
          currency,
          coverageAmount: coverageAmount ?? 0,
          premiumAmount,
          premiumCycle,
          nextDueDate: isoDate,
        });
        toast.success(`Updated ${name.trim()}`);
      } else {
        await createInsurancePolicy({
          name: name.trim(),
          provider: provider.trim(),
          kind,
          currency,
          coverageAmount: coverageAmount ?? 0,
          premiumAmount,
          premiumCycle,
          nextDueDate: isoDate,
        });
        toast.success(`Added ${name.trim()} to Insurance`);
      }
      resetForm();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save policy');
    }
  };

  const handleConfirmPay = async (policy: InsurancePolicy) => {
    if (!effectivePayAccountId) {
      toast.error('Choose an account to pay from.');
      return;
    }
    try {
      await recordInsurancePremiumPayment({
        policyId: policy.id,
        paymentAccountId: effectivePayAccountId,
        usdToPhpRate: usdToPhp,
      });
      setPayingId(null);
      toast.success(`Recorded premium payment for ${policy.name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Payment failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Insurance
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            Track life, health, HMO, auto, and property policies with premiums and renewal dates.
          </p>
        </div>

        <SdkButton
          type="button"
          onClick={() => {
            if (isFormOpen) {
              resetForm();
            } else {
              setEditingId(null);
              setShowForm(true);
            }
          }}
          className="h-9 px-3.5 rounded-lg bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[var(--brand-primary-hover)]"
        >
          <Plus className="size-4" aria-hidden="true" />
          <span>{isFormOpen ? 'Close Policy Form' : 'Add Policy'}</span>
        </SdkButton>
      </div>

      {/* Summary Strip */}
      <div className="apple-glass-card grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--border-subtle)]">
        <div className="p-5 space-y-1">
          <div className="text-xs font-medium text-[var(--text-muted)]">Total Coverage</div>
          <div className="text-2xl font-bold text-[var(--text-primary)] tabular-nums">
            {formatCurrency(totals.totalCoverage, displayCurrency)}
          </div>
          <div className="text-xs text-[var(--text-muted)]">
            {policies.length} active polic{policies.length === 1 ? 'y' : 'ies'}
          </div>
        </div>

        <div className="p-5 space-y-1">
          <div className="text-xs font-medium text-[var(--text-muted)]">Monthly Premium Pace</div>
          <div className="text-2xl font-bold text-[var(--text-primary)] tabular-nums">
            {formatCurrency(totals.monthlyEquivalent, displayCurrency)}
          </div>
          <div className="text-xs text-[var(--text-muted)]">
            Average cost per month across all cycles
          </div>
        </div>

        <div className="p-5 space-y-1">
          <div className="text-xs font-medium text-[var(--text-muted)]">Next Renewal Due</div>
          {totals.soonest ? (
            <>
              <div className="text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                {format(totals.soonest.date, 'MMM d, yyyy')}
              </div>
              <div className="text-xs text-[var(--brand-text)] font-medium truncate">
                {totals.soonest.policy.provider} · {totals.soonest.policy.name}
              </div>
            </>
          ) : (
            <>
              <div className="text-2xl font-bold text-[var(--text-muted)]">—</div>
              <div className="text-xs text-[var(--text-muted)]">
                Add a policy to track due dates
              </div>
            </>
          )}
        </div>
      </div>

      {/* Add / Edit Form */}
      {isFormOpen && (
        <form onSubmit={handleSave} className="apple-glass-card p-5 space-y-4">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {editingId ? 'Edit Insurance Policy' : 'New Insurance Policy'}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Policy Name
              </FieldLabel>
              <SdkInput
                value={name}
                onValueChange={setName}
                placeholder="e.g. Maxicare PRIMA, Sun Life Term"
                className="w-full h-9 px-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                required
              />
            </Field>

            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Insurer or Provider
              </FieldLabel>
              <SdkInput
                value={provider}
                onValueChange={setProvider}
                placeholder="e.g. Sun Life, AIA, Maxicare"
                className="w-full h-9 px-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                required
              />
            </Field>

            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Policy Type
              </FieldLabel>
              <Select
                value={kind}
                onValueChange={(v) => v && setKind(v as InsuranceKind)}
                items={KIND_OPTIONS}
              >
                <SelectTrigger className="w-full h-9 px-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {KIND_OPTIONS.map((k) => (
                    <SelectItem key={k.value} value={k.value}>
                      <SelectItemIndicator />
                      {k.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3.5">
            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Policy Currency
              </FieldLabel>
              <Select
                value={currency}
                onValueChange={(v) => v && setCurrency(v)}
                items={currencyItems}
              >
                <SelectTrigger className="w-full h-9 px-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {currencyItems.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      <SelectItemIndicator />
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Coverage Amount
              </FieldLabel>
              <NumberInput
                value={coverageAmount}
                onValueChange={setCoverageAmount}
                min={0}
                step={0.01}
                inputMode="decimal"
              >
                <NumberInputGroup className="w-full h-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] px-2.5">
                  <NumberInputControl className="w-full text-sm tabular-nums bg-transparent outline-none" />
                </NumberInputGroup>
              </NumberInput>
            </Field>

            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Premium Amount
              </FieldLabel>
              <NumberInput
                value={premiumAmount}
                onValueChange={setPremiumAmount}
                min={1}
                step={0.01}
                inputMode="decimal"
              >
                <NumberInputGroup className="w-full h-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] px-2.5">
                  <NumberInputControl className="w-full text-sm tabular-nums bg-transparent outline-none" />
                </NumberInputGroup>
              </NumberInput>
            </Field>

            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Billing Cycle
              </FieldLabel>
              <Select
                value={premiumCycle}
                onValueChange={(v) => v && setPremiumCycle(v as PremiumCycle)}
                items={CYCLE_OPTIONS}
              >
                <SelectTrigger className="w-full h-9 px-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CYCLE_OPTIONS.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      <SelectItemIndicator />
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Next Due Date
              </FieldLabel>
              <DateInput
                value={nextDueDate}
                onValueChange={setNextDueDate}
                className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] flex items-center"
              />
            </Field>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <SdkButton
              type="button"
              onClick={resetForm}
              className="h-9 px-3.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)]"
            >
              Cancel Policy
            </SdkButton>
            <SdkButton
              type="submit"
              className="h-9 px-4 rounded-lg bg-[var(--text-primary)] text-[var(--bg-surface)] text-xs font-semibold"
            >
              {editingId ? 'Save Policy Changes' : 'Save Policy'}
            </SdkButton>
          </div>
        </form>
      )}

      {/* Policy List or Empty State */}
      {policies.length === 0 ? (
        <div className="apple-glass-card p-8 text-center space-y-3">
          <div className="size-11 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] flex items-center justify-center mx-auto">
            <Shield className="size-5" aria-hidden="true" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              No insurance policies tracked yet
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Add life, HMO, auto, or property policies to see total coverage,
              monthly cost, and upcoming renewal dates.
            </p>
          </div>
          {!isFormOpen && (
            <SdkButton
              type="button"
              onClick={() => setShowForm(true)}
              className="h-9 px-4 rounded-lg bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="size-4" aria-hidden="true" />
              <span>Add First Policy</span>
            </SdkButton>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {policies.map((p) => {
            const due = parseISO(p.nextDueDate);
            const daysLeft = Number.isNaN(due.getTime())
              ? null
              : differenceInCalendarDays(due, new Date());
            const kindLabel =
              KIND_OPTIONS.find((k) => k.value === p.kind)?.label || p.kind;
            const cycleLabel =
              CYCLE_OPTIONS.find((c) => c.value === p.premiumCycle)?.label ||
              p.premiumCycle;

            return (
              <div key={p.id} className="apple-glass-card p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-semibold text-[var(--text-primary)]">
                        {p.name}
                      </h2>
                      <span className="text-xs font-medium px-2 py-0.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                        {kindLabel}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      {p.provider} · Coverage{' '}
                      <span className="tabular-nums font-medium text-[var(--text-primary)]">
                        {formatCurrency(p.coverageAmount, p.currency)}
                      </span>
                    </p>
                  </div>

                  <div className="text-right">
                    <div className="text-lg font-bold tabular-nums text-[var(--text-primary)]">
                      {formatCurrency(p.premiumAmount, p.currency)}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {cycleLabel}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                  <span className="text-[var(--text-secondary)]">
                    Next renewal:{' '}
                    <strong className="text-[var(--text-primary)] tabular-nums">
                      {Number.isNaN(due.getTime()) ? '—' : format(due, 'MMM d, yyyy')}
                    </strong>
                  </span>
                  {daysLeft !== null && (
                    <span
                      className={cn(
                        'tabular-nums font-semibold',
                        daysLeft <= 0
                          ? 'text-[var(--debt-rose)]'
                          : daysLeft <= 14
                            ? 'text-[var(--brand-text)]'
                            : 'text-[var(--text-muted)]'
                      )}
                    >
                      {daysLeft <= 0
                        ? 'Due now'
                        : daysLeft === 1
                          ? '1 day'
                          : `${daysLeft} days`}
                    </span>
                  )}
                </div>

                {payingId === p.id && (
                  <div className="p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2.5">
                    <Field>
                      <FieldLabel className="text-[11px] font-medium text-[var(--text-secondary)]">
                        Pay premium from ({p.name})
                      </FieldLabel>
                      <Select
                        value={effectivePayAccountId}
                        onValueChange={(v) => v && setPayAccountId(v)}
                        items={payAccountItems}
                      >
                        <SelectTrigger className="w-full h-8 px-2.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {payAccountItems.map((item) => (
                            <SelectItem key={item.value} value={item.value}>
                              <SelectItemIndicator />
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                    <div className="flex justify-end gap-2">
                      <SdkButton
                        type="button"
                        onClick={() => setPayingId(null)}
                        className="h-7 px-2.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Cancel
                      </SdkButton>
                      <SdkButton
                        type="button"
                        onClick={() => void handleConfirmPay(p)}
                        className="h-7 px-3 rounded-md bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] text-xs font-semibold"
                      >
                        Confirm Premium ({p.name})
                      </SdkButton>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
                  <SdkButton
                    type="button"
                    onClick={() => setPayingId(payingId === p.id ? null : p.id)}
                    className="h-8 px-3 rounded-md bg-[var(--text-primary)] text-[var(--bg-surface)] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                    <span>Pay {p.name}</span>
                  </SdkButton>

                  <div className="flex items-center gap-1.5">
                    <SdkButton
                      type="button"
                      onClick={() => startEdit(p)}
                      className="h-8 px-2.5 rounded-md bg-transparent text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
                    >
                      Edit {p.name}
                    </SdkButton>

                    <AlertDialog>
                      <AlertDialogTrigger
                        aria-label={`Delete ${p.name}`}
                        className="h-8 px-2 rounded-md text-xs text-[var(--debt-rose)] hover:bg-[var(--debt-rose-bg)] inline-flex items-center"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </AlertDialogTrigger>
                      <AlertDialogBackdrop />
                      <AlertDialogContent className="p-5 max-w-sm">
                        <AlertDialogTitle>Delete {p.name}?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Removes this policy from Insurance. Past premium
                          payments stay in your ledger.
                        </AlertDialogDescription>
                        <div className="mt-4 flex justify-end gap-2">
                          <AlertDialogClose className="h-8 px-3 rounded-lg bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)]">
                            Keep Policy
                          </AlertDialogClose>
                          <AlertDialogClose
                            value="confirm"
                            data-agent-confirm={`Deletes insurance policy ${p.name}`}
                            action={() => {
                              void deleteInsurancePolicy(p.id);
                              toast.success(`Removed ${p.name}`);
                            }}
                            className="h-8 px-3.5 rounded-lg bg-[var(--debt-rose)] text-white text-xs font-semibold"
                          >
                            Remove {p.name}
                          </AlertDialogClose>
                        </div>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
