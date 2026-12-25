import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Check, Edit3, Landmark, Plus, Search, Trash2, X} from '../components/icons';
import {AccountLogo} from '../components/AccountLogo';
import {FloatingPopover} from '../components/FloatingPopover';
import {HoldToConfirmButton} from '../components/HoldToConfirmButton';
import {InlineFormError} from '../components/InlineFormError';
import {MoneyText} from '../components/MoneyText';
import {SelectDropdown} from '../components/SelectDropdown';
import {SheetModal} from '../components/SheetModal';
import {SpaceDropdown} from '../components/SpaceDropdown';
import {useFinance} from '../context/FinanceContext';
import {formatCurrency, formatShortDate, getTodayISO} from '../lib/format';
import {getLoanMonthlyInstallment, getNextLoanDueDate} from '../lib/financeMetrics';
import {triggerHaptic} from '../lib/haptics';
import {buildCurrencyOptions} from '../lib/selectOptions';
import {
  CURRENCIES,
  LIMITS,
  OLA_LOAN_PRESETS,
  type CurrencyCode,
  type Loan,
  type LoanKind,
  type LoanPaymentFrequency,
  type ScopeFilter,
} from '../types/finance';

export const LoansView: React.FC = () => {
  const {
    user,
    loans,
    accounts,
    spaces,
    togetherSpace,
    currency,
    privacyMode,
    convertToBase,
    saveLoan,
    deleteLoan,
    logLoanPayment,
  } = useFinance();

  const [sortMode, setSortMode] = useState<'due' | 'fee'>('fee');
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('all');
  const [extraMonthly, setExtraMonthly] = useState(2000);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Loan | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [name, setName] = useState('');
  const [provider, setProvider] = useState('');
  const [loanKind, setLoanKind] = useState<LoanKind>('installment');
  const [selectedPresetHint, setSelectedPresetHint] = useState<string>('');
  const [remainingBalance, setRemainingBalance] = useState('');
  const [monthlyInstallment, setMonthlyInstallment] = useState('');
  const [remainingMonths, setRemainingMonths] = useState('');
  const [monthlyFeePercent, setMonthlyFeePercent] = useState('');
  const [dueDay, setDueDay] = useState('15');
  const [paymentFrequency, setPaymentFrequency] = useState<LoanPaymentFrequency>('monthly');
  const [secondDueDay, setSecondDueDay] = useState('30');
  const [loanCurrency, setLoanCurrency] = useState<CurrencyCode>(currency);
  const [loanSpaceId, setLoanSpaceId] = useState<string>('personal');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [payLoan, setPayLoan] = useState<Loan | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payAccountId, setPayAccountId] = useState('');

  const [loanPickerOpen, setLoanPickerOpen] = useState(false);
  const [loanPickerSearch, setLoanPickerSearch] = useState('');
  const loanMoreBtnRef = useRef<HTMLButtonElement>(null);
  const loanSearchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!loanPickerOpen) {
      setLoanPickerSearch('');
      return;
    }
    const id = window.setTimeout(() => loanSearchInputRef.current?.focus(), 40);
    return () => window.clearTimeout(id);
  }, [loanPickerOpen]);

  const topOlaPresets = useMemo(() => OLA_LOAN_PRESETS.slice(0, 7), []);
  const filteredOlaPresets = useMemo(() => {
    const q = loanPickerSearch.trim().toLowerCase();
    if (!q) return OLA_LOAN_PRESETS;
    return OLA_LOAN_PRESETS.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.provider.toLowerCase().includes(q) ||
        p.termsHint.toLowerCase().includes(q) ||
        (p.keywords ?? []).some((k) => k.toLowerCase().includes(q))
    );
  }, [loanPickerSearch]);

  const applyOlaPreset = (p: (typeof OLA_LOAN_PRESETS)[number]) => {
    triggerHaptic('selection');
    setName(p.name);
    setProvider(p.provider);
    setLoanKind(p.loanKind);
    setPaymentFrequency(p.paymentFrequency);
    setRemainingMonths(p.loanKind === 'revolving' ? '0' : String(p.defaultMonths));
    setMonthlyFeePercent(String(p.typicalFeePct));
    setSelectedPresetHint(p.termsHint);
    setLoanPickerOpen(false);
  };

  const todayISO = getTodayISO();

  const filteredLoans = useMemo(() => {
    return loans.filter((l) => {
      if (scopeFilter === 'mine') return l.scope !== 'together';
      if (scopeFilter === 'together') return l.scope === 'together';
      return true;
    });
  }, [loans, scopeFilter]);

  const sortedLoans = useMemo(() => {
    return [...filteredLoans].sort((a, b) => {
      if (sortMode === 'fee') return b.monthlyFeePercent - a.monthlyFeePercent;
      return getNextLoanDueDate(a, todayISO).localeCompare(getNextLoanDueDate(b, todayISO));
    });
  }, [filteredLoans, sortMode, todayISO]);

  const summary = useMemo(() => {
    const totalRemaining = filteredLoans.reduce(
      (sum, l) => sum + convertToBase(l.remainingBalance, l.currency),
      0
    );
    const totalMonthly = filteredLoans.reduce(
      (sum, l) => sum + convertToBase(getLoanMonthlyInstallment(l), l.currency),
      0
    );

    // Extra payment payoff simulation (avalanche on highest monthlyFeePercent first)
    const active = filteredLoans.filter((l) => l.remainingBalance > 0);
    if (active.length === 0) {
      return {
        totalRemaining: 0,
        totalMonthly: 0,
        baselineMonths: 0,
        fastMonths: 0,
        feeSaved: 0,
        baselineCapped: false,
        fastCapped: false,
      };
    }

    const simulate = (extra: number) => {
      const state = active
        .map((l) => ({
          bal: convertToBase(l.remainingBalance, l.currency),
          minPay: Math.max(100, convertToBase(getLoanMonthlyInstallment(l), l.currency)),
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
      const capped = state.some((s) => s.bal > 1);
      return {months, totalFees, capped};
    };

    const baseline = simulate(0);
    const accelerated = simulate(extraMonthly);

    return {
      totalRemaining,
      totalMonthly,
      baselineMonths: baseline.months,
      fastMonths: accelerated.months,
      feeSaved: Math.max(0, Math.round(baseline.totalFees - accelerated.totalFees)),
      baselineCapped: baseline.capped,
      fastCapped: accelerated.capped,
    };
  }, [filteredLoans, extraMonthly, convertToBase]);

  const openModal = (loan?: Loan) => {
    setConfirmDelete(false);
    if (loan) {
      setEditing(loan);
      setName(loan.name);
      setProvider(loan.provider);
      setLoanKind(loan.loanKind ?? 'installment');
      setSelectedPresetHint('');
      setRemainingBalance(String(loan.remainingBalance));
      setMonthlyInstallment(String(loan.monthlyInstallment));
      setRemainingMonths(String(loan.remainingMonths));
      setMonthlyFeePercent(String(loan.monthlyFeePercent));
      setDueDay(String(loan.dueDay));
      setPaymentFrequency(loan.paymentFrequency ?? 'monthly');
      setSecondDueDay(
        String(loan.secondDueDay ?? (loan.dueDay <= 15 ? Math.min(30, loan.dueDay + 15) : 30))
      );
      setLoanCurrency(loan.currency);
      setLoanSpaceId(loan.scope === 'together' ? (loan.spaceId || togetherSpace?.id || 'personal') : 'personal');
      setNote(loan.note);
    } else {
      const firstPreset = OLA_LOAN_PRESETS[0];
      setEditing(null);
      setName(firstPreset.name);
      setProvider(firstPreset.provider);
      setLoanKind(firstPreset.loanKind);
      setSelectedPresetHint(firstPreset.termsHint);
      setRemainingBalance('');
      setMonthlyInstallment('');
      setRemainingMonths(String(firstPreset.defaultMonths));
      setMonthlyFeePercent(String(firstPreset.typicalFeePct));
      setDueDay('15');
      setPaymentFrequency(firstPreset.paymentFrequency);
      setSecondDueDay('30');
      setLoanCurrency(currency);
      setLoanSpaceId(scopeFilter === 'together' && togetherSpace ? togetherSpace.id : 'personal');
      setNote('');
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Enter a loan or credit line name.');
      return;
    }
    const parsedBal = parseFloat(remainingBalance || '0');
    if (!Number.isFinite(parsedBal) || parsedBal < 0) {
      setFormError('Enter a valid non-negative remaining balance.');
      return;
    }
    setFormError('');
    setSaving(true);
    try {
      const clampedFirstDay = Math.max(1, Math.min(31, parseInt(dueDay || '15', 10) || 15));
      const clampedSecondDay = Math.max(1, Math.min(31, parseInt(secondDueDay || '30', 10) || 30));
      const isRevolving = loanKind === 'revolving';
      const effectiveFrequency: LoanPaymentFrequency = isRevolving ? 'monthly' : paymentFrequency;
      const isShared = loanSpaceId !== 'personal';
      await saveLoan(
        {
          name: name.trim(),
          provider: provider.trim(),
          loanKind,
          remainingBalance: parsedBal,
          monthlyInstallment: parseFloat(monthlyInstallment || '0') || 0,
          remainingMonths: isRevolving ? 0 : parseInt(remainingMonths || '0', 10) || 0,
          monthlyFeePercent: parseFloat(monthlyFeePercent || '0') || 0,
          dueDay: clampedFirstDay,
          paymentFrequency: effectiveFrequency,
          secondDueDay: effectiveFrequency === 'twice_monthly' ? clampedSecondDay : undefined,
          currency: loanCurrency,
          note: note.trim(),
          scope: isShared ? 'together' : 'mine',
          spaceId: isShared ? loanSpaceId : undefined,
        },
        editing?.id
      );
      setModalOpen(false);
    } catch {
      setFormError('Could not save loan. Please try again.');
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
    <div className="space-y-4 sm:space-y-6 pb-8">
      <div className="space-y-2.5 sm:space-y-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2.5">
            <h1 className="font-display text-[22px] sm:text-3xl font-bold tracking-tight text-[#111820] dark:text-[#F2F2F3] min-w-0 truncate">
              Loans
            </h1>

            <button
              type="button"
              onClick={() => openModal()}
              className="btn-primary inline-flex min-h-[38px] sm:min-h-[40px] items-center justify-center gap-1.5 rounded-xl sm:rounded-2xl px-3 sm:px-4 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>Add Loan</span>
            </button>
          </div>
          <p className="text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9A9AA3]">
            Track monthly or twice-a-month installments, ranked by due date or highest fee
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SpaceDropdown
            mode="filter"
            value={scopeFilter}
            onChange={setScopeFilter}
            ariaLabel="Filter loans by space"
            className="min-h-[38px] rounded-2xl text-xs"
          />
          <div className="inline-flex items-center gap-1.5">
            <span className="hidden sm:inline text-xs font-medium text-[#738291] dark:text-[#9A9AA3]">
              Sort
            </span>
            <div className="grid grid-cols-2 sm:inline-flex rounded-2xl surface-recessed filter-track-compact p-1">
              <button
                type="button"
                onClick={() => {
                  if (sortMode !== 'fee') triggerHaptic('selection');
                  setSortMode('fee');
                }}
                className={`no-press relative min-h-[34px] rounded-xl px-3 text-xs font-medium whitespace-nowrap ${
                  sortMode === 'fee'
                    ? 'seg-pill-active'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                <span className="relative z-10">Fee %</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (sortMode !== 'due') triggerHaptic('selection');
                  setSortMode('due');
                }}
                className={`no-press relative min-h-[34px] rounded-xl px-3 text-xs font-medium whitespace-nowrap ${
                  sortMode === 'due'
                    ? 'seg-pill-active'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                <span className="relative z-10">Next Due</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Payoff helper simulator */}
      {filteredLoans.length > 0 && (
        <div className="surface-hero rounded-2xl sm:rounded-[28px] p-3.5 sm:p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-5">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#544A86] dark:text-[#A8A4BA]">
                Remaining Debt ({currency})
              </p>
              <p
                className="mt-1.5 text-2xl sm:text-3xl font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]"
                title={privacyMode ? undefined : formatCurrency(summary.totalRemaining, currency)}
              >
                <span className="sm:hidden">
                  <MoneyText
                    value={formatCurrency(summary.totalRemaining, currency, {
                      compact: Math.abs(summary.totalRemaining) >= 1_000_000,
                      masked: privacyMode,
                    })}
                  />
                </span>
                <span className="hidden sm:inline">
                  <MoneyText value={formatCurrency(summary.totalRemaining, currency, {masked: privacyMode})} />
                </span>
              </p>
              <p
                className="mt-1 text-xs tabular-nums text-[#544A86]/80 dark:text-[#9A9AA3]"
                title={privacyMode ? undefined : formatCurrency(summary.totalMonthly, currency)}
              >
                Monthly Due:{' '}
                <span className="sm:hidden">
                  <MoneyText
                    value={formatCurrency(summary.totalMonthly, currency, {
                      compact: Math.abs(summary.totalMonthly) >= 1_000_000,
                      masked: privacyMode,
                    })}
                    muteCents={false}
                  />
                </span>
                <span className="hidden sm:inline">
                  <MoneyText value={formatCurrency(summary.totalMonthly, currency, {masked: privacyMode})} muteCents={false} />
                </span>
              </p>
            </div>

            <div className="md:col-span-2 min-w-0 rounded-2xl bg-white/75 dark:bg-[var(--surface-recessed)] border border-[#15102A]/[0.06] dark:border-white/[0.08] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  Pay Off Faster
                </span>
                <span className="text-sm font-semibold tabular-nums text-brand-ink">
                  <MoneyText value={`+${formatCurrency(extraMonthly, currency, {masked: privacyMode})}`} muteCents={false} />
                  /mo
                </span>
              </div>

              <input
                type="range"
                min={0}
                max={25000}
                step={500}
                value={extraMonthly}
                onChange={(e) => setExtraMonthly(Number(e.target.value))}
                className="mt-3 w-full accent-[#8B7BE0] dark:accent-[#D5CFFF]"
              />

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                <span>
                  Debt-free in{' '}
                  <strong className="tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                    {summary.fastCapped ? '120+ mo' : `${summary.fastMonths} mo`}
                  </strong>
                  {!summary.fastCapped && summary.baselineMonths > summary.fastMonths && (
                    <span className="tabular-nums font-semibold text-[#1F7A5A] dark:text-[#4ADEA8]">
                      {' '}
                      ({summary.baselineMonths - summary.fastMonths} mo faster)
                    </span>
                  )}
                </span>
                <span
                  title={privacyMode ? undefined : formatCurrency(summary.feeSaved, currency)}
                >
                  Est. fees saved:{' '}
                  <strong className="tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]">
                    <span className="sm:hidden">
                      <MoneyText
                        value={formatCurrency(summary.feeSaved, currency, {
                          compact: true,
                          masked: privacyMode,
                        })}
                        muteCents={false}
                      />
                    </span>
                    <span className="hidden sm:inline">
                      <MoneyText value={formatCurrency(summary.feeSaved, currency, {masked: privacyMode})} muteCents={false} />
                    </span>
                  </strong>
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Loans list */}
      {sortedLoans.length === 0 ? (
        <div className="surface-card rounded-[28px] p-10 text-center">
          <div className="icon-squircle mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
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
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
          {sortedLoans.map((loan, idx) => {
            const isRevolving = loan.loanKind === 'revolving';
            const isShortTerm = loan.loanKind === 'short_term';
            const isTwiceMonthly = !isRevolving && loan.paymentFrequency === 'twice_monthly';
            const day1 = Math.min(loan.dueDay, loan.secondDueDay ?? (loan.dueDay <= 15 ? 30 : 15));
            const day2 = Math.max(loan.dueDay, loan.secondDueDay ?? (loan.dueDay <= 15 ? 30 : 15));
            const nextDueISO = getNextLoanDueDate(loan, todayISO);
            const monthlyTotal = getLoanMonthlyInstallment(loan);
            const matchedSpace = loan.scope === 'together'
              ? spaces.find((s) => s.id === loan.spaceId) ?? togetherSpace
              : null;
            const providerSubtitle = isRevolving
              ? `${loan.provider || 'Lender'} · Credit line · Due day ${loan.dueDay} · ${loan.monthlyFeePercent}%/mo`
              : isTwiceMonthly
                ? `${loan.provider || 'Lender'} · 2×/mo (Days ${day1} & ${day2}) · ${loan.monthlyFeePercent}%/mo`
                : `${loan.provider || 'Lender'} · Due day ${loan.dueDay} · ${loan.monthlyFeePercent}%/mo fee`;
            return (
              <div
                key={loan.id}
                className="surface-card min-w-0 rounded-2xl sm:rounded-[28px] p-3.5 sm:p-5"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-3 min-w-0">
                    <AccountLogo
                      name={loan.name}
                      institution={loan.provider}
                      size="md"
                      className="mt-0.5"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <h3
                          dir="auto"
                          title={loan.name}
                          className="truncate text-[15px] sm:text-base font-semibold text-[#111820] dark:text-[#F4F4F6]"
                        >
                          {loan.name}
                        </h3>
                        {isRevolving && (
                          <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold text-brand-ink">
                            Revolving
                          </span>
                        )}
                        {isShortTerm && (
                          <span className="shrink-0 rounded-full bg-[#FEF3C7] dark:bg-[#332712] px-2 py-0.5 text-[10px] font-semibold text-[#B45309] dark:text-[#FCD34D]">
                            Short-term
                          </span>
                        )}
                        {isTwiceMonthly && (
                          <span className="shrink-0 rounded-full bg-[#EFEBFD] dark:bg-[#241B47] px-2 py-0.5 text-[10px] font-semibold text-brand-ink">
                            2×/mo
                          </span>
                        )}
                        {matchedSpace && (
                          <span className="shrink-0 rounded-full bg-[#F2F0FE] dark:bg-[var(--surface-elevated)] border border-[#15102A]/[0.07] dark:border-white/[0.08] px-2 py-0.5 text-[10px] font-medium text-[#514E66] dark:text-[#9A9AA3]">
                            {matchedSpace.name}
                          </span>
                        )}
                        {idx === 0 && sortMode === 'fee' && loan.remainingBalance > 0 && (
                          <span className="shrink-0 rounded-full bg-[#FCEEEF] dark:bg-[#3A1E24] px-2 py-0.5 text-[10px] font-semibold text-[#C84050] dark:text-[#F87D8A]">
                            Priority #1
                          </span>
                        )}
                      </div>
                      <p
                        title={providerSubtitle}
                        className="truncate tabular-nums text-xs text-[#4E5D6C] dark:text-[#9A9AA3]"
                      >
                        {providerSubtitle}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openModal(loan)}
                    className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
                    aria-label={`Edit ${loan.name}`}
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-3 sm:mt-4 flex flex-wrap items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-[#738291] dark:text-[#9A9AA3]">Remaining</p>
                    <p
                      className="text-lg sm:text-2xl font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]"
                      title={
                        privacyMode
                          ? undefined
                          : formatCurrency(loan.remainingBalance, loan.currency)
                      }
                    >
                      <span className="sm:hidden">
                        <MoneyText
                          value={formatCurrency(loan.remainingBalance, loan.currency, {
                            compact: Math.abs(loan.remainingBalance) >= 1_000_000,
                            masked: privacyMode,
                          })}
                        />
                      </span>
                      <span className="hidden sm:inline">
                        <MoneyText
                          value={formatCurrency(loan.remainingBalance, loan.currency, {
                            masked: privacyMode,
                          })}
                        />
                      </span>
                    </p>
                  </div>
                  <div className="min-w-0 text-left sm:text-right">
                    <p className="text-[11px] font-medium text-[#738291] dark:text-[#9A9AA3]">
                      {isRevolving ? 'Min / Statement' : isTwiceMonthly ? 'Per Payment' : 'Installment'}
                    </p>
                    <p
                      className="text-xs sm:text-sm font-medium tabular-nums text-[#4E5D6C] dark:text-[#B4B4BE]"
                      title={
                        privacyMode
                          ? undefined
                          : formatCurrency(monthlyTotal, loan.currency)
                      }
                    >
                      <span className="sm:hidden">
                        <MoneyText
                          value={formatCurrency(loan.monthlyInstallment, loan.currency, {
                            compact: Math.abs(loan.monthlyInstallment) >= 1_000_000,
                            masked: privacyMode,
                          })}
                          muteCents={false}
                        />
                      </span>
                      <span className="hidden sm:inline">
                        <MoneyText
                          value={formatCurrency(loan.monthlyInstallment, loan.currency, {
                            masked: privacyMode,
                          })}
                          muteCents={false}
                        />
                      </span>
                      {isRevolving
                        ? '/cycle'
                        : `${isTwiceMonthly ? '/pay' : '/mo'} · ${loan.remainingMonths} mo left`}
                    </p>
                    {isTwiceMonthly && (
                      <p className="text-[10px] tabular-nums text-[#738291] dark:text-[#9A9AA3]">
                        <MoneyText
                          value={formatCurrency(monthlyTotal, loan.currency, {
                            compact: true,
                            masked: privacyMode,
                          })}
                          muteCents={false}
                        />
                        /mo total
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-3 sm:mt-4 pt-2.5 sm:pt-3 border-t border-[#111820]/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium tabular-nums text-brand-ink">
                      Next due {formatShortDate(nextDueISO)}
                    </p>
                    {loan.note && (
                      <p
                        dir="auto"
                        title={loan.note}
                        className="truncate text-[11px] text-[#738291] dark:text-[#9A9AA3]"
                      >
                        {loan.note}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={loan.remainingBalance <= 0}
                    onClick={() => {
                      const ownedAccounts = accounts.filter((a) => !user || a.ownerId === user.uid);
                      setPayLoan(loan);
                      setPayAmount(String(loan.monthlyInstallment || loan.remainingBalance));
                      setPayAccountId(ownedAccounts[0]?.id ?? '');
                    }}
                    className="btn-card-action shrink-0 min-h-[38px] sm:min-h-[40px] rounded-xl px-3.5 sm:px-4 text-xs font-semibold"
                  >
                    {loan.remainingBalance <= 0 ? 'Paid Off' : 'Log Payment'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add/Edit Loan Modal with 12 PH OLA Presets */}
      <SheetModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Loan' : 'Add Loan or OLA'}
        subtitle="Tap a Philippine lending preset or enter custom loan terms"
        footer={
          <div className="flex flex-wrap items-center gap-3">
            {editing && (
              confirmDelete ? (
                <div className="flex items-center gap-1.5">
                  <HoldToConfirmButton
                    busy={saving}
                    holdMs={1500}
                    label="Hold to Delete"
                    holdingLabel="Keep holding…"
                    busyLabel="Deleting…"
                    onConfirm={async () => {
                      setSaving(true);
                      await deleteLoan(editing.id);
                      setSaving(false);
                      setModalOpen(false);
                    }}
                    className="inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl bg-[#C84050] px-4 text-sm font-medium text-white hover:bg-[#B23645] transition-colors duration-150 whitespace-nowrap"
                  />
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmDelete(false)}
                    className="inline-flex min-h-[46px] items-center rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] px-3 text-sm text-[#4E5D6C] dark:text-[#9AA8B6]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl border border-[#C84050]/25 dark:border-[#F87D8A]/25 px-4 text-sm font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#32171D] transition"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </button>
              )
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
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <p className="text-xs font-medium text-[#4E5D6C] dark:text-[#9A9AA3]">
                  PH OLA &amp; PayLater Presets
                </p>
                <p className="text-[11px] text-[#6E6C7A] dark:text-[#9A9AA3]">
                  Typical terms, adjust to match your in-app offer
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5" data-ola-presets-grid>
                {topOlaPresets.map((p, idx) => (
                  <button
                    key={p.name}
                    type="button"
                    data-ola-preset={p.name}
                    onClick={() => applyOlaPreset(p)}
                    className={`${idx >= 5 ? 'hidden sm:inline-flex' : 'inline-flex'} min-h-[36px] pointer-coarse:min-h-[40px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-left text-xs font-medium whitespace-nowrap transition ${
                      name === p.name
                        ? 'border-brand-ink bg-primary text-primary-foreground'
                        : 'border-[#15102A]/[0.07] dark:border-white/[0.08] bg-[#F8F8FC] dark:bg-[var(--surface-card)] text-[#2A2838] dark:text-[#E5E5EC] hover:border-brand-ink/40'
                    }`}
                  >
                    <AccountLogo name={p.name} institution={p.provider} size="xs" />
                    <span>{p.shortLabel ?? p.name}</span>
                  </button>
                ))}
                <button
                  ref={loanMoreBtnRef}
                  type="button"
                  data-ola-presets-more
                  onClick={() => setLoanPickerOpen((v) => !v)}
                  className="min-h-[36px] pointer-coarse:min-h-[40px] inline-flex items-center justify-center gap-1 rounded-xl border border-dashed border-brand-ink/35 bg-[#F2F0FE]/70 dark:bg-[#9B87F5]/12 px-2.5 py-1.5 text-xs font-medium text-brand-ink hover:bg-[#E6E2FF] dark:hover:bg-[#9B87F5]/20 transition whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" />
                  <span>More</span>
                </button>
              </div>
              {selectedPresetHint && (
                <p className="rounded-xl bg-[#F2F0FE] dark:bg-[var(--surface-card)] border border-[#15102A]/[0.06] dark:border-white/[0.07] px-3 py-1.5 text-[11px] text-[#4A4668] dark:text-[#9A9AA3]">
                  {selectedPresetHint}
                </p>
              )}

              <FloatingPopover
                open={loanPickerOpen}
                anchorRef={loanMoreBtnRef}
                onClose={() => setLoanPickerOpen(false)}
                align="right"
                minWidth={280}
                maxWidth={340}
                className="p-2"
              >
                <div className="shrink-0 flex items-center gap-2 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-2.5 py-2 focus-within:border-brand-ink focus-within:ring-2 focus-within:ring-brand-ink/20 transition">
                  <Search className="h-3.5 w-3.5 shrink-0 text-[#738291] dark:text-[#6E7E8F]" />
                  <input
                    ref={loanSearchInputRef}
                    type="text"
                    enterKeyHint="search"
                    autoCorrect="off"
                    value={loanPickerSearch}
                    onChange={(e) => setLoanPickerSearch(e.target.value)}
                    placeholder="Search OLA, PayLater, or lender…"
                    className="focus-ring-none w-full bg-transparent text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:outline-none"
                  />
                  {loanPickerSearch && (
                    <button
                      type="button"
                      onClick={() => setLoanPickerSearch('')}
                      aria-label="Clear lender search"
                      className="text-[#738291] hover:text-[#111820] dark:hover:text-[#F1F5F9]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="mt-2 flex-1 min-h-0 max-h-[min(15rem,calc(var(--popover-max-h,280px)-64px))] overflow-y-auto overscroll-contain space-y-1 pr-0.5">
                  {loanPickerSearch.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        const custom = loanPickerSearch.trim();
                        setName(custom);
                        setProvider(custom);
                        setSelectedPresetHint('');
                        setLoanPickerOpen(false);
                      }}
                      className="w-full min-h-[36px] flex items-center justify-between gap-2 rounded-xl border border-dashed border-brand-ink/40 bg-[#E6E6FA]/40 dark:bg-[#21203B]/50 px-2.5 py-1.5 text-left text-xs font-medium text-brand-ink"
                    >
                      <span className="truncate">Use custom: &ldquo;{loanPickerSearch.trim()}&rdquo;</span>
                    </button>
                  )}

                  {filteredOlaPresets.length === 0 ? (
                    <p className="px-2.5 py-3 text-center text-xs text-[#738291] dark:text-[#6E7E8F]">
                      No matching lenders
                    </p>
                  ) : (
                    filteredOlaPresets.map((p) => {
                      const active = name === p.name;
                      return (
                        <button
                          key={p.name}
                          type="button"
                          onClick={() => applyOlaPreset(p)}
                          className={`w-full min-h-[38px] pointer-coarse:min-h-[42px] flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-xs font-medium transition ${
                            active
                              ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                              : 'text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <AccountLogo name={p.name} institution={p.provider} size="xs" />
                            <span className="min-w-0">
                              <span className="block truncate">{p.name}</span>
                              <span className="block truncate text-[10px] font-normal text-[#738291] dark:text-[#8E8E9A]">
                                {p.provider}
                              </span>
                            </span>
                          </span>
                          {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </FloatingPopover>
            </div>
          )}

          {/* Space Selector (Personal vs Shared Spaces) */}
          {spaces.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9A9AA3] mb-1.5">
                Space
              </label>
              <SelectDropdown
                ariaLabel="Loan Space"
                value={loanSpaceId}
                onChange={setLoanSpaceId}
                options={[
                  {value: 'personal', label: 'Personal (Just Me)'},
                  ...spaces.map((sp) => ({
                    value: sp.id,
                    label: `${sp.name} (Shared)`,
                  })),
                ]}
              />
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
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Provider
              </label>
              <input
                type="text"
                maxLength={LIMITS.INSTITUTION_MAX}
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
          </div>

          {/* Loan Structure: Installment vs Revolving Credit Line vs Short-term */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9A9AA3] mb-1.5">
                Loan Type
              </label>
              <div className="grid grid-cols-3 gap-1 rounded-2xl surface-recessed p-1">
                {(
                  [
                    {key: 'installment', label: 'Installment'},
                    {key: 'revolving', label: 'Revolving Line'},
                    {key: 'short_term', label: 'Short-Term'},
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      setLoanKind(opt.key);
                      if (opt.key === 'revolving') {
                        setPaymentFrequency('monthly');
                        setRemainingMonths('0');
                      }
                    }}
                    className={`min-h-[36px] rounded-xl text-xs font-semibold transition ${
                      loanKind === opt.key
                        ? 'seg-pill-active'
                        : 'text-[#4E5D6C] dark:text-[#9A9AA3]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {loanKind !== 'revolving' && (
              <div>
                <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9A9AA3] mb-1.5">
                  Payment Schedule
                </label>
                <div className="grid grid-cols-2 gap-1.5 rounded-2xl surface-recessed p-1">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      setPaymentFrequency('monthly');
                    }}
                    className={`min-h-[38px] rounded-xl text-xs font-semibold transition ${
                      paymentFrequency === 'monthly'
                        ? 'seg-pill-active'
                        : 'text-[#4E5D6C] dark:text-[#9A9AA3]'
                    }`}
                  >
                    Monthly (1×/mo)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      setPaymentFrequency('twice_monthly');
                    }}
                    className={`min-h-[38px] rounded-xl text-xs font-semibold transition ${
                      paymentFrequency === 'twice_monthly'
                        ? 'seg-pill-active'
                        : 'text-[#4E5D6C] dark:text-[#9A9AA3]'
                    }`}
                  >
                    Twice a month (2×/mo)
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Balance Left
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 tabular-nums text-sm text-[#738291] dark:text-[#8E8E9A]">
                  {CURRENCIES.find((c) => c.code === loanCurrency)?.symbol ?? '₱'}
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  max={LIMITS.AMOUNT_MAX}
                  required
                  placeholder="15000"
                  value={remainingBalance}
                  onChange={(e) => setRemainingBalance(e.target.value)}
                  className="w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] pl-8 pr-3 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9A9AA3] mb-1.5">
                {loanKind === 'revolving'
                  ? 'Est. Cycle Payment'
                  : paymentFrequency === 'twice_monthly'
                    ? 'Per Payment Due'
                    : 'Monthly Due'}
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 tabular-nums text-sm text-[#738291] dark:text-[#8E8E9A]">
                  {CURRENCIES.find((c) => c.code === loanCurrency)?.symbol ?? '₱'}
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  max={LIMITS.AMOUNT_MAX}
                  required
                  placeholder="2500"
                  value={monthlyInstallment}
                  onChange={(e) => setMonthlyInstallment(e.target.value)}
                  className="w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] pl-8 pr-3 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
              </div>
              {paymentFrequency === 'twice_monthly' && parseFloat(monthlyInstallment) > 0 && (
                <p className="mt-1 text-[10px] tabular-nums text-brand-ink">
                  ≈ {formatCurrency(parseFloat(monthlyInstallment) * 2, loanCurrency)}/month
                </p>
              )}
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
                className="tabular-nums"
              />
            </div>
          </div>

          <div
            className={`grid gap-3 ${
              loanKind === 'revolving'
                ? 'grid-cols-2'
                : paymentFrequency === 'twice_monthly'
                  ? 'grid-cols-2 sm:grid-cols-4'
                  : 'grid-cols-2 sm:grid-cols-3'
            }`}
          >
            {loanKind !== 'revolving' && (
              <div>
                <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9A9AA3] mb-1.5">
                  Months Left
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="600"
                  value={remainingMonths}
                  onChange={(e) => setRemainingMonths(e.target.value)}
                  className="w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-card)] px-3.5 tabular-nums text-sm text-[#111820] dark:text-[#F4F4F6] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Monthly Fee
              </label>
              <div className="relative">
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  max="100"
                  placeholder="2.59"
                  value={monthlyFeePercent}
                  onChange={(e) => setMonthlyFeePercent(e.target.value)}
                  className="w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] pl-3.5 pr-8 tabular-nums text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#738291] dark:text-[#8E8E9A]">
                  %
                </span>
              </div>
            </div>
            <div className={paymentFrequency === 'twice_monthly' ? '' : 'col-span-2 sm:col-span-1'}>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                {paymentFrequency === 'twice_monthly' ? '1st Due Day' : 'Due Day'}
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max="31"
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3.5 tabular-nums text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
            {paymentFrequency === 'twice_monthly' && (
              <div>
                <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                  2nd Due Day
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="31"
                  value={secondDueDay}
                  onChange={(e) => setSecondDueDay(e.target.value)}
                  className="w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3.5 tabular-nums text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Note (optional)
            </label>
            <input
              type="text"
              maxLength={LIMITS.SHORT_NOTE_MAX}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Auto-debit from payroll account"
              className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
            />
          </div>
          <InlineFormError message={formError} />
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
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 tabular-nums text-lg text-[#738291] dark:text-[#8E8E9A]">
                {CURRENCIES.find((c) => c.code === (payLoan?.currency ?? currency))?.symbol ?? '₱'}
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0.01"
                max={LIMITS.AMOUNT_MAX}
                required
                placeholder="0.00"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full min-h-[50px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] pl-10 pr-4 text-xl tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
            {payLoan && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {payLoan.monthlyInstallment > 0 && (
                  <button
                    type="button"
                    onClick={() => setPayAmount(String(payLoan.monthlyInstallment))}
                    className="min-h-[34px] rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] px-3 text-xs font-medium text-brand-ink hover:opacity-90 transition"
                  >
                    {payLoan.paymentFrequency === 'twice_monthly' ? '1 Payment Due (' : 'Monthly Due ('}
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
                    className="min-h-[34px] rounded-xl bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] px-3 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#E6E3F2] dark:hover:bg-[#2A2B2E] transition"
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
                ...accounts
                  .filter((acc) => !user || acc.ownerId === user.uid)
                  .map((acc) => ({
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
