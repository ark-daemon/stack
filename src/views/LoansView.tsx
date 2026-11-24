import React, {useMemo, useState} from 'react';
import {Edit3, Landmark, Plus, Sparkles, Trash2} from 'lucide-react';
import {motion} from 'motion/react';
import {AccountLogo} from '../components/AccountLogo';
import {SelectDropdown} from '../components/SelectDropdown';
import {SheetModal} from '../components/SheetModal';
import {useFinance} from '../context/FinanceContext';
import {FLUID_SPRINGS} from '../lib/fluidPhysics';
import {formatCurrency} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {buildCurrencyOptions} from '../lib/selectOptions';
import {LIMITS, OLA_LOAN_PRESETS, type CurrencyCode, type Loan} from '../types/finance';

export const LoansView: React.FC = () => {
  const {
    loans,
    accounts,
    currency,
    privacyMode,
    convertToBase,
    saveLoan,
    deleteLoan,
    logLoanPayment,
  } = useFinance();

  const [sortMode, setSortMode] = useState<'due' | 'fee'>('fee');
  const [extraMonthly, setExtraMonthly] = useState(2000);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Loan | null>(null);
  const [name, setName] = useState('');
  const [provider, setProvider] = useState('');
  const [remainingBalance, setRemainingBalance] = useState('');
  const [monthlyInstallment, setMonthlyInstallment] = useState('');
  const [remainingMonths, setRemainingMonths] = useState('');
  const [monthlyFeePercent, setMonthlyFeePercent] = useState('');
  const [dueDay, setDueDay] = useState('15');
  const [loanCurrency, setLoanCurrency] = useState<CurrencyCode>(currency);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const [payLoan, setPayLoan] = useState<Loan | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payAccountId, setPayAccountId] = useState('');

  const sortedLoans = useMemo(() => {
    return [...loans].sort((a, b) => {
      if (sortMode === 'fee') return b.monthlyFeePercent - a.monthlyFeePercent;
      return a.dueDay - b.dueDay;
    });
  }, [loans, sortMode]);

  const summary = useMemo(() => {
    const totalRemaining = loans.reduce(
      (sum, l) => sum + convertToBase(l.remainingBalance, l.currency),
      0
    );
    const totalMonthly = loans.reduce(
      (sum, l) => sum + convertToBase(l.monthlyInstallment, l.currency),
      0
    );

    // Extra payment payoff simulation (avalanche on highest monthlyFeePercent first)
    const active = loans.filter((l) => l.remainingBalance > 0);
    if (active.length === 0) {
      return {totalRemaining: 0, totalMonthly: 0, baselineMonths: 0, fastMonths: 0, feeSaved: 0};
    }

    const simulate = (extra: number) => {
      const state = active
        .map((l) => ({
          bal: convertToBase(l.remainingBalance, l.currency),
          minPay: Math.max(100, convertToBase(l.monthlyInstallment, l.currency)),
          rate: Math.max(0, l.monthlyFeePercent) / 100,
        }))
        .sort((a, b) => b.rate - a.rate);

      let months = 0;
      let totalFees = 0;
      while (state.some((s) => s.bal > 1) && months < 120) {
        months += 1;
        let spare = extra;
        for (const s of state) {
          if (s.bal <= 0) continue;
          const fee = s.bal * s.rate;
          totalFees += fee;
          s.bal += fee;
          const pay = Math.min(s.bal, s.minPay);
          s.bal -= pay;
        }
        for (const s of state) {
          if (s.bal <= 0 || spare <= 0) continue;
          const bonus = Math.min(s.bal, spare);
          s.bal -= bonus;
          spare -= bonus;
        }
      }
      return {months, totalFees};
    };

    const baseline = simulate(0);
    const accelerated = simulate(extraMonthly);

    return {
      totalRemaining,
      totalMonthly,
      baselineMonths: baseline.months,
      fastMonths: accelerated.months,
      feeSaved: Math.max(0, Math.round(baseline.totalFees - accelerated.totalFees)),
    };
  }, [loans, extraMonthly, convertToBase]);

  const openModal = (loan?: Loan) => {
    if (loan) {
      setEditing(loan);
      setName(loan.name);
      setProvider(loan.provider);
      setRemainingBalance(String(loan.remainingBalance));
      setMonthlyInstallment(String(loan.monthlyInstallment));
      setRemainingMonths(String(loan.remainingMonths));
      setMonthlyFeePercent(String(loan.monthlyFeePercent));
      setDueDay(String(loan.dueDay));
      setLoanCurrency(loan.currency);
      setNote(loan.note);
    } else {
      setEditing(null);
      setName('SPayLater');
      setProvider('Shopee');
      setRemainingBalance('');
      setMonthlyInstallment('');
      setRemainingMonths('6');
      setMonthlyFeePercent('3.5');
      setDueDay('15');
      setLoanCurrency(currency);
      setNote('');
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await saveLoan(
        {
          name: name.trim(),
          provider: provider.trim(),
          remainingBalance: parseFloat(remainingBalance || '0') || 0,
          monthlyInstallment: parseFloat(monthlyInstallment || '0') || 0,
          remainingMonths: parseInt(remainingMonths || '0', 10) || 0,
          monthlyFeePercent: parseFloat(monthlyFeePercent || '0') || 0,
          dueDay: parseInt(dueDay || '15', 10) || 15,
          currency: loanCurrency,
          note: note.trim(),
        },
        editing?.id
      );
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payLoan) return;
    const amt = parseFloat(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    setSaving(true);
    try {
      const src = accounts.find((a) => a.id === payAccountId);
      await logLoanPayment(payLoan, amt, src);
      setPayLoan(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="hidden lg:block text-2xl sm:text-3xl font-semibold tracking-tight text-[#111820] dark:text-[#F1F5F9]">
            Loans &amp; OLA Payoff
          </h1>
          <p className="lg:mt-1 text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
            Track Philippine online lending apps and installments, ranked by due date or highest fee
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="grid grid-cols-2 sm:inline-flex rounded-2xl surface-recessed p-1">
            <button
              type="button"
              onClick={() => {
                if (sortMode !== 'fee') triggerHaptic('selection');
                setSortMode('fee');
              }}
              className={`relative min-h-[38px] rounded-xl px-3 text-xs font-medium transition-colors ${
                sortMode === 'fee'
                  ? 'text-[#111820] dark:text-[#F1F5F9]'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
              }`}
            >
              {sortMode === 'fee' && (
                <motion.span
                  layoutId="loans-sort-pill"
                  transition={FLUID_SPRINGS.indicator}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-xl bg-white dark:bg-[#262338] shadow-xs"
                />
              )}
              <span className="relative z-10">Sort: Fee %</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (sortMode !== 'due') triggerHaptic('selection');
                setSortMode('due');
              }}
              className={`relative min-h-[38px] rounded-xl px-3 text-xs font-medium transition-colors ${
                sortMode === 'due'
                  ? 'text-[#111820] dark:text-[#F1F5F9]'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
              }`}
            >
              {sortMode === 'due' && (
                <motion.span
                  layoutId="loans-sort-pill"
                  transition={FLUID_SPRINGS.indicator}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-xl bg-white dark:bg-[#262338] shadow-xs"
                />
              )}
              <span className="relative z-10">Sort: Due Day</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => openModal()}
            className="btn-primary inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-medium"
          >
            <Plus className="h-4 w-4" />
            Add Loan
          </button>
        </div>
      </div>

      {/* Payoff helper simulator */}
      <div className="surface-hero rounded-[28px] p-4 sm:p-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#738291] dark:text-[#6E7E8F]">
              Remaining Debt ({currency})
            </p>
            <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
              {formatCurrency(summary.totalRemaining, currency, {masked: privacyMode})}
            </p>
            <p className="mt-1 text-xs text-[#738291] dark:text-[#6E7E8F]">
              Monthly due: {formatCurrency(summary.totalMonthly, currency, {masked: privacyMode})}
            </p>
          </div>

          <div className="md:col-span-2 rounded-2xl bg-[#F1F0F6]/80 dark:bg-[#0F0D18] border border-[#111820]/[0.05] dark:border-white/[0.06] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                <Sparkles className="h-3.5 w-3.5 text-[#5B3FD1] dark:text-[#A78BFA]" />
                Extra Monthly Payoff Simulator (Highest Fee First)
              </span>
              <span className="font-mono text-sm font-semibold tabular-nums text-[#5B3FD1] dark:text-[#A78BFA]">
                +{formatCurrency(extraMonthly, currency)}/mo
              </span>
            </div>

            <input
              type="range"
              min={0}
              max={25000}
              step={500}
              value={extraMonthly}
              onChange={(e) => setExtraMonthly(Number(e.target.value))}
              className="mt-3 w-full accent-[#5B3FD1]"
            />

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
              <span>
                Debt-free in{' '}
                <strong className="font-mono text-[#111820] dark:text-[#F1F5F9]">
                  {summary.fastMonths} mo
                </strong>
                {summary.baselineMonths > summary.fastMonths && (
                  <span className="text-[#1F7A5A] dark:text-[#4ADEA8]">
                    {' '}
                    ({summary.baselineMonths - summary.fastMonths} mo faster)
                  </span>
                )}
              </span>
              <span>
                Est. fees saved:{' '}
                <strong className="font-mono text-[#1F7A5A] dark:text-[#4ADEA8]">
                  {formatCurrency(summary.feeSaved, currency, {masked: privacyMode})}
                </strong>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Loans list */}
      {sortedLoans.length === 0 ? (
        <div className="surface-card rounded-[28px] p-10 text-center">
          <div className="icon-squircle mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]">
            <Landmark className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
            Zero active loans
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
            Track GLoan, SPayLater, Billease, Maya Credit, Home Credit, or any installment plan here.
          </p>
          <button
            type="button"
            onClick={() => openModal()}
            className="btn-primary mt-5 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl px-5 text-sm font-medium"
          >
            <Plus className="h-4 w-4" />
            Add Loan
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {sortedLoans.map((loan, idx) => (
            <div
              key={loan.id}
              className="surface-card rounded-[28px] p-4 sm:p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <h3 className="truncate text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
                      {loan.name}
                    </h3>
                    {idx === 0 && sortMode === 'fee' && loan.remainingBalance > 0 && (
                      <span className="text-[11px] font-semibold text-[#C84050] dark:text-[#F87D8A]">
                        · Priority #1
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                    {loan.provider || 'Lender'} · Due day {loan.dueDay} · {loan.monthlyFeePercent}%/mo fee
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openModal(loan)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition"
                  aria-label={`Edit ${loan.name}`}
                >
                  <Edit3 className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 flex items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] uppercase tracking-wider text-[#738291] dark:text-[#6E7E8F]">Remaining</p>
                  <p className="font-mono text-xl sm:text-2xl font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9] truncate">
                    {formatCurrency(loan.remainingBalance, loan.currency, {masked: privacyMode})}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[11px] uppercase tracking-wider text-[#738291] dark:text-[#6E7E8F]">Installment</p>
                  <p className="font-mono text-xs sm:text-sm font-medium tabular-nums text-[#4E5D6C] dark:text-[#9AA8B6]">
                    {formatCurrency(loan.monthlyInstallment, loan.currency, {masked: privacyMode})}/mo ·{' '}
                    {loan.remainingMonths} mo left
                  </p>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-[#111820]/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-2">
                <p className="truncate text-xs text-[#738291] dark:text-[#6E7E8F]">{loan.note || 'Installment plan'}</p>
                <button
                  type="button"
                  disabled={loan.remainingBalance <= 0}
                  onClick={() => {
                    setPayLoan(loan);
                    setPayAmount(String(loan.monthlyInstallment || loan.remainingBalance));
                    setPayAccountId(accounts[0]?.id ?? '');
                  }}
                  className="btn-primary shrink-0 min-h-[42px] rounded-xl px-4 text-xs font-medium disabled:opacity-40"
                >
                  {loan.remainingBalance <= 0 ? 'Paid Off' : 'Log Payment'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add/Edit Loan Modal with 12 PH OLA Presets */}
      <SheetModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Loan' : 'Add Loan or OLA'}
        subtitle="Tap a Philippine lending preset or enter custom loan terms"
        footer={
          <div className="flex items-center gap-3">
            {editing && (
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  setSaving(true);
                  await deleteLoan(editing.id);
                  setSaving(false);
                  setModalOpen(false);
                }}
                className="inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl border border-[#C84050]/25 dark:border-[#F87D8A]/25 px-4 text-sm font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#32171D] transition"
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </button>
            )}
            <button
              type="submit"
              form="loan-editor-form"
              disabled={saving}
              className="btn-primary flex-1 min-h-[46px] rounded-2xl px-5 text-sm font-medium disabled:opacity-60"
            >
              {saving ? 'Saving…' : editing ? 'Save Loan' : 'Add Loan'}
            </button>
          </div>
        }
      >
        <form id="loan-editor-form" onSubmit={handleSave} className="space-y-4">
          {!editing && (
            <div>
              <p className="text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-2">
                PH OLA &amp; PayLater Presets
              </p>
              <div className="flex flex-wrap gap-1.5">
                {OLA_LOAN_PRESETS.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => {
                      setName(p.name);
                      setProvider(p.provider);
                      setMonthlyFeePercent(String(p.typicalFeePct));
                    }}
                    className={`min-h-[36px] rounded-xl px-3 text-xs font-medium transition ${
                      name === p.name
                        ? 'bg-[#5B3FD1] text-white'
                        : 'bg-[#F1F0F6] dark:bg-[#1C192B] text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#E6E3F2] dark:hover:bg-[#262338]'
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Loan Name
              </label>
              <input
                type="text"
                required
                maxLength={LIMITS.ACCOUNT_NAME_MAX}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Provider
              </label>
              <input
                type="text"
                maxLength={60}
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Balance Left
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                required
                value={remainingBalance}
                onChange={(e) => setRemainingBalance(e.target.value)}
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3.5 font-mono text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Monthly Due
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                required
                value={monthlyInstallment}
                onChange={(e) => setMonthlyInstallment(e.target.value)}
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3.5 font-mono text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Currency
              </label>
              <SelectDropdown
                ariaLabel="Loan Currency"
                value={loanCurrency}
                onChange={(val) => setLoanCurrency(val as CurrencyCode)}
                options={buildCurrencyOptions(true)}
                align="right"
                menuMinWidth={240}
                searchPlaceholder="Search currency…"
                className="font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Months Left
              </label>
              <input
                type="number"
                min="0"
                max="600"
                value={remainingMonths}
                onChange={(e) => setRemainingMonths(e.target.value)}
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3.5 font-mono text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Monthly Fee %
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={monthlyFeePercent}
                onChange={(e) => setMonthlyFeePercent(e.target.value)}
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3.5 font-mono text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Due Day
              </label>
              <input
                type="number"
                min="1"
                max="31"
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3.5 font-mono text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
              />
            </div>
          </div>
        </form>
      </SheetModal>

      {/* Log Payment Sheet */}
      <SheetModal
        open={Boolean(payLoan)}
        onClose={() => setPayLoan(null)}
        title={`Log Payment: ${payLoan?.name ?? ''}`}
        footer={
          <button
            type="submit"
            form="loan-payment-form"
            disabled={saving}
            className="btn-primary w-full min-h-[46px] rounded-2xl text-sm font-medium disabled:opacity-60"
          >
            {saving ? 'Recording…' : 'Confirm Installment Payment'}
          </button>
        }
      >
        <form id="loan-payment-form" onSubmit={handlePaySubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Payment Amount ({payLoan?.currency ?? currency})
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0.01"
              required
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="w-full min-h-[50px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 font-mono text-xl tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
            />
            {payLoan && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {payLoan.monthlyInstallment > 0 && (
                  <button
                    type="button"
                    onClick={() => setPayAmount(String(payLoan.monthlyInstallment))}
                    className="min-h-[34px] rounded-xl bg-[#F3F0FF] dark:bg-[#221B3D] px-3 text-xs font-medium text-[#5B3FD1] dark:text-[#A78BFA] hover:opacity-90 transition"
                  >
                    Monthly Due (
                    {formatCurrency(payLoan.monthlyInstallment, payLoan.currency, {
                      compact: true,
                      masked: privacyMode,
                    })}
                    )
                  </button>
                )}
                {payLoan.remainingBalance > 0 && (
                  <button
                    type="button"
                    onClick={() => setPayAmount(String(payLoan.remainingBalance))}
                    className="min-h-[34px] rounded-xl bg-[#F1F0F6] dark:bg-[#1C192B] px-3 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#E6E3F2] dark:hover:bg-[#262338] transition"
                  >
                    Full Remaining (
                    {formatCurrency(payLoan.remainingBalance, payLoan.currency, {
                      compact: true,
                      masked: privacyMode,
                    })}
                    )
                  </button>
                )}
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Deduct From Account (optional)
            </label>
            <SelectDropdown
              ariaLabel="Deduct From Account"
              value={payAccountId}
              onChange={setPayAccountId}
              searchPlaceholder="Search accounts…"
              options={[
                {
                  value: '',
                  label: 'Do not deduct from an account',
                  sublabel: 'Record payment only',
                },
                ...accounts.map((acc) => ({
                  value: acc.id,
                  label: acc.name,
                  meta: formatCurrency(acc.balance, acc.currency, {masked: privacyMode}),
                  keywords: `${acc.name} ${acc.institution} ${acc.currency}`,
                  icon: (
                    <AccountLogo
                      name={acc.name}
                      institution={acc.institution}
                      preset={acc.preset}
                      accountType={acc.accountType}
                      color={acc.color}
                      size="xs"
                    />
                  ),
                })),
              ]}
            />
          </div>
        </form>
      </SheetModal>
    </div>
  );
};
