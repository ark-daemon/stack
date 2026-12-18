import React, {useEffect, useState} from 'react';
import {RotateCcw} from './icons';
import {useFinance} from '../context/FinanceContext';
import {formatCurrency, formatMonthLabel} from '../lib/format';
import {
  CURRENCIES,
  LIMITS,
  type SavingsTarget,
  type SavingsTargetMode,
} from '../types/finance';
import {MoneyText} from './MoneyText';
import {SheetModal} from './SheetModal';

interface SavingsTargetModalProps {
  open: boolean;
  selectedMonth: string;
  monthIncome: number;
  monthSpent: number;
  monthOverride?: SavingsTarget | null;
  onClose: () => void;
}

const PERCENT_PRESETS = [15, 20, 25, 30];

export const SavingsTargetModal: React.FC<SavingsTargetModalProps> = ({
  open,
  selectedMonth,
  monthIncome,
  monthSpent,
  monthOverride,
  onClose,
}) => {
  const {
    profile,
    currency,
    saveDefaultSavingsTarget,
    saveMonthSavingsTarget,
    clearMonthSavingsTarget,
  } = useFinance();

  const currencySymbol = CURRENCIES.find((c) => c.code === currency)?.symbol ?? '$';
  const monthLabel = formatMonthLabel(selectedMonth);

  const [scope, setScope] = useState<'default' | 'month'>('default');
  const [mode, setMode] = useState<SavingsTargetMode>('fixed');
  const [valueInput, setValueInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');

    if (monthOverride) {
      setScope('month');
      setMode(monthOverride.mode);
      setValueInput(monthOverride.value > 0 ? String(monthOverride.value) : '');
    } else {
      setScope('default');
      const defMode = profile?.defaultSavingsTargetMode ?? 'percent';
      const defVal = profile?.defaultSavingsTargetValue ?? 0;
      setMode(defMode);
      setValueInput(defVal > 0 ? String(defVal) : '');
    }
  }, [open, monthOverride, profile?.defaultSavingsTargetMode, profile?.defaultSavingsTargetValue]);

  const handleScopeChange = (nextScope: 'default' | 'month') => {
    setScope(nextScope);
    setError('');
    if (nextScope === 'month' && monthOverride) {
      setMode(monthOverride.mode);
      setValueInput(monthOverride.value > 0 ? String(monthOverride.value) : '');
    } else if (nextScope === 'default') {
      const defMode = profile?.defaultSavingsTargetMode ?? mode;
      const defVal = profile?.defaultSavingsTargetValue ?? 0;
      setMode(defMode);
      if (defVal > 0) setValueInput(String(defVal));
    }
  };

  const parsedValue = parseFloat(valueInput);
  const validNumeric = Number.isFinite(parsedValue) && parsedValue >= 0 ? parsedValue : 0;
  const resolvedAmount =
    mode === 'percent' ? (monthIncome * Math.min(100, validNumeric)) / 100 : validNumeric;
  const currentNetSaved = monthIncome - monthSpent;
  const previewDiff = currentNetSaved - resolvedAmount;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(parsedValue) || parsedValue < 0) {
      setError('Enter a valid non-negative savings target.');
      return;
    }
    if (mode === 'percent' && parsedValue > 100) {
      setError('Percentage of income must be between 0% and 100%.');
      return;
    }
    if (mode === 'fixed' && parsedValue > LIMITS.AMOUNT_MAX) {
      setError('Target amount exceeds the maximum allowed limit.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      if (scope === 'month') {
        await saveMonthSavingsTarget(selectedMonth, mode, parsedValue);
      } else {
        await saveDefaultSavingsTarget(mode, parsedValue);
      }
      onClose();
    } catch {
      setError('Could not save your savings target. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetToDefault = async () => {
    setSaving(true);
    setError('');
    try {
      await clearMonthSavingsTarget(selectedMonth);
      onClose();
    } catch {
      setError('Could not reset the monthly override. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetModal
      open={open}
      mobileLayout="dialog"
      maxWidthClass="sm:max-w-md"
      onClose={onClose}
      title="Monthly Savings Target"
      subtitle="Compare net monthly savings directly against total income and expenses"
      footer={
        <div className="flex flex-wrap items-center gap-3">
          {monthOverride && (
            <button
              type="button"
              disabled={saving}
              onClick={handleResetToDefault}
              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] px-4 text-xs sm:text-sm font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4" />
              Reset to Default
            </button>
          )}
          <button
            type="submit"
            form="savings-target-form"
            disabled={saving}
            className="btn-primary flex-1 min-h-[46px] rounded-2xl px-5 text-sm font-medium disabled:opacity-60 whitespace-nowrap"
          >
            {saving
              ? 'Saving…'
              : scope === 'month'
                ? `Save for ${formatMonthLabel(selectedMonth, true)}`
                : 'Save Default Target'}
          </button>
        </div>
      }
    >
      <form id="savings-target-form" onSubmit={handleSubmit} className="space-y-5">
        {/* Scope Selector */}
        <div>
          <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
            Applies To
          </label>
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl surface-recessed p-1">
            <button
              type="button"
              onClick={() => handleScopeChange('default')}
              className={`min-h-[42px] rounded-xl px-3 text-xs sm:text-sm font-medium transition whitespace-nowrap ${
                scope === 'default'
                  ? 'seg-pill-active'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
              }`}
            >
              Default (All Months)
            </button>
            <button
              type="button"
              onClick={() => handleScopeChange('month')}
              className={`min-h-[42px] rounded-xl px-3 text-xs sm:text-sm font-medium transition truncate ${
                scope === 'month'
                  ? 'seg-pill-active'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
              }`}
            >
              Only {monthLabel}
            </button>
          </div>
        </div>

        {/* Mode Selector */}
        <div>
          <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
            Target Method
          </label>
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl surface-recessed p-1">
            <button
              type="button"
              onClick={() => {
                setMode('fixed');
                setError('');
              }}
              className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-medium transition whitespace-nowrap ${
                mode === 'fixed'
                  ? 'seg-pill-active'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
              }`}
            >
              Fixed Amount ({currency})
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('percent');
                setError('');
                if (parsedValue > 100) setValueInput('25');
              }}
              className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-medium transition whitespace-nowrap ${
                mode === 'percent'
                  ? 'seg-pill-active'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
              }`}
            >
              % of Monthly Income
            </button>
          </div>
        </div>

        {/* Target Input */}
        <div>
          <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
            {mode === 'percent' ? 'Target Savings Rate (%)' : `Monthly Target Amount (${currency})`}
          </label>
          <div className="relative">
            {mode === 'fixed' && (
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 tabular-nums text-lg text-[#4E5D6C] dark:text-[#9AA8B6]">
                {currencySymbol}
              </span>
            )}
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              max={mode === 'percent' ? 100 : LIMITS.AMOUNT_MAX}
              required
              value={valueInput}
              onChange={(e) => setValueInput(e.target.value)}
              placeholder={mode === 'percent' ? '25' : '2000'}
              className={`w-full min-h-[52px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] text-xl font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition ${
                mode === 'fixed' ? 'pl-11 pr-4' : 'pl-4 pr-11'
              }`}
            />
            {mode === 'percent' && (
              <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 tabular-nums text-lg text-[#4E5D6C] dark:text-[#9AA8B6]">
                %
              </span>
            )}
          </div>

          {mode === 'percent' && (
            <div className="mt-2.5 grid grid-cols-4 gap-2">
              {PERCENT_PRESETS.map((pct) => {
                const active = validNumeric === pct;
                return (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setValueInput(String(pct))}
                    className={`min-h-[40px] rounded-xl text-xs font-medium tabular-nums transition ${
                      active
                        ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink border border-brand-ink/40'
                        : 'bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
                    }`}
                  >
                    {pct}%
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Live Month Preview */}
        <div className="rounded-2xl bg-[#F1F0F6]/80 dark:bg-[var(--surface-input)] border border-[#111820]/[0.05] dark:border-white/[0.06] p-4 space-y-2 text-xs sm:text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0 flex-1 text-[#4E5D6C] dark:text-[#9AA8B6]">
              {monthLabel} Goal
            </span>
            <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
              {mode === 'percent' && monthIncome <= 0 ? (
                `${validNumeric}% of income`
              ) : (
                <MoneyText value={formatCurrency(resolvedAmount, currency)} muteCents={false} />
              )}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0 flex-1 text-[#4E5D6C] dark:text-[#9AA8B6]">
              Current Net Saved (Income − Expenses)
            </span>
            <span
              className={`shrink-0 whitespace-nowrap font-medium tabular-nums ${
                currentNetSaved >= 0
                  ? 'text-cf-pos'
                  : 'text-cf-neg'
              }`}
            >
              <MoneyText value={formatCurrency(currentNetSaved, currency, {signed: true})} muteCents={false} />
            </span>
          </div>
          {resolvedAmount > 0 && (
            <div className="pt-2 border-t border-[#111820]/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-3">
              <span className="min-w-0 flex-1 text-[#4E5D6C] dark:text-[#9AA8B6]">
                {previewDiff >= 0 ? 'Ahead of Goal' : 'Remaining to Goal'}
              </span>
              <span
                className={`shrink-0 whitespace-nowrap font-semibold tabular-nums ${
                  previewDiff >= 0
                    ? 'text-cf-pos'
                    : 'text-[#B87318] dark:text-[#F0B95B]'
                }`}
              >
                <MoneyText
                  value={
                    previewDiff >= 0
                      ? `+${formatCurrency(previewDiff, currency)}`
                      : formatCurrency(Math.abs(previewDiff), currency)
                  }
                  muteCents={false}
                />
              </span>
            </div>
          )}
        </div>

        {error && (
          <p className="rounded-xl bg-[#FCEEEF] dark:bg-[#32171D] px-3.5 py-2.5 text-xs font-medium text-[#C84050] dark:text-[#F87D8A]">
            {error}
          </p>
        )}
      </form>
    </SheetModal>
  );
};
