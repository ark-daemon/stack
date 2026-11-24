import React, {useMemo, useState} from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Search,
  Target,
} from 'lucide-react';
import {motion} from 'motion/react';
import {CategoryIcon} from '../components/CategoryIcon';
import {QuickEntryBar} from '../components/QuickEntryBar';
import {SavingsTargetModal} from '../components/SavingsTargetModal';
import {useFinance} from '../context/FinanceContext';
import {FLUID_SPRINGS} from '../lib/fluidPhysics';
import {
  formatCurrency,
  formatMonthLabel,
  formatPercent,
  formatShortDate,
  getCurrentMonthKey,
  shiftMonthKey,
} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {
  CATEGORY_COLOR_META,
  type BudgetCategory,
  type SavingsTargetMode,
  type ScopeFilter,
  type Transaction,
} from '../types/finance';

interface BudgetViewProps {
  selectedMonth: string;
  onChangeMonth: (next: string) => void;
  onOpenAddCategory: () => void;
  onEditCategory: (cat: BudgetCategory) => void;
  onOpenAddTransaction: () => void;
  onEditTransaction: (tx: Transaction) => void;
}

export const BudgetView: React.FC<BudgetViewProps> = ({
  selectedMonth,
  onChangeMonth,
  onOpenAddCategory,
  onEditCategory,
  onOpenAddTransaction,
  onEditTransaction,
}) => {
  const {
    user,
    profile,
    categories,
    transactions,
    savingsTargets,
    togetherSpace,
    currency,
    privacyMode,
    convertToBase,
  } = useFinance();

  const [scope, setScope] = useState<ScopeFilter>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [search, setSearch] = useState('');
  const [targetModalOpen, setTargetModalOpen] = useState(false);

  const monthTransactions = useMemo(() => {
    return transactions.filter((t) => {
      if (t.monthKey !== selectedMonth) return false;
      if (scope === 'mine' && t.scope === 'together') return false;
      if (scope === 'together' && t.scope !== 'together') return false;
      return true;
    });
  }, [transactions, selectedMonth, scope]);

  const {totalBudgeted, totalSpent, totalIncome, categoryRows} = useMemo(() => {
    const spentByCat: Record<string, number> = {};
    let spent = 0;
    let income = 0;

    for (const t of monthTransactions) {
      if (t.type === 'transfer') continue;
      const amt = convertToBase(t.amount, t.currency ?? currency);
      if (t.type === 'income') {
        income += amt;
      } else {
        spent += amt;
        spentByCat[t.categoryId] = (spentByCat[t.categoryId] || 0) + amt;
      }
    }

    const budgeted = categories.reduce((sum, c) => sum + c.monthlyLimit, 0);
    const rows = categories.map((cat) => {
      const catSpent = spentByCat[cat.id] || 0;
      const remaining = cat.monthlyLimit - catSpent;
      const ratio = cat.monthlyLimit > 0 ? (catSpent / cat.monthlyLimit) * 100 : 0;
      return {...cat, spent: catSpent, remaining, ratio};
    });

    return {
      totalBudgeted: budgeted,
      totalSpent: spent,
      totalIncome: income,
      categoryRows: rows,
    };
  }, [categories, monthTransactions, convertToBase, currency]);

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return monthTransactions.filter((t) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (!q) return true;
      const tagStr = (t.tags ?? []).map((tag) => `#${tag}`).join(' ');
      return (
        t.merchant.toLowerCase().includes(q) ||
        t.categoryName.toLowerCase().includes(q) ||
        (t.accountName ?? '').toLowerCase().includes(q) ||
        tagStr.toLowerCase().includes(q) ||
        t.note.toLowerCase().includes(q)
      );
    });
  }, [monthTransactions, typeFilter, search]);

  const remainingBudget = totalBudgeted - totalSpent;

  const monthOverride = useMemo(
    () => savingsTargets.find((t) => t.monthKey === selectedMonth) ?? null,
    [savingsTargets, selectedMonth]
  );

  const savingsGoal = useMemo(() => {
    let source: 'override' | 'default' | null = null;
    let mode: SavingsTargetMode = 'fixed';
    let rawValue = 0;

    if (monthOverride) {
      source = 'override';
      mode = monthOverride.mode;
      rawValue = monthOverride.value;
    } else if (profile?.defaultSavingsTargetValue && profile.defaultSavingsTargetValue > 0) {
      source = 'default';
      mode = profile.defaultSavingsTargetMode ?? 'fixed';
      rawValue = profile.defaultSavingsTargetValue;
    }

    const hasTarget = source !== null && rawValue > 0;
    const netSaved = totalIncome - totalSpent;
    const needsIncome = hasTarget && mode === 'percent' && totalIncome <= 0;
    const targetAmount = !hasTarget
      ? 0
      : mode === 'percent'
        ? (totalIncome * rawValue) / 100
        : rawValue;
    const progressPct = targetAmount > 0 ? (netSaved / targetAmount) * 100 : 0;
    const clampedProgress = Math.max(0, Math.min(100, progressPct));
    const gapOrSurplus = netSaved - targetAmount;
    const savingsRate = totalIncome > 0 ? (netSaved / totalIncome) * 100 : 0;
    const expenseShare = totalIncome > 0 ? Math.min(100, (totalSpent / totalIncome) * 100) : 0;
    const savedShare =
      totalIncome > 0
        ? Math.max(0, Math.min(100 - expenseShare, (netSaved / totalIncome) * 100))
        : 0;

    return {
      source,
      mode,
      rawValue,
      hasTarget,
      needsIncome,
      netSaved,
      targetAmount,
      progressPct,
      clampedProgress,
      gapOrSurplus,
      savingsRate,
      expenseShare,
      savedShare,
    };
  }, [
    monthOverride,
    profile?.defaultSavingsTargetMode,
    profile?.defaultSavingsTargetValue,
    totalIncome,
    totalSpent,
  ]);

  // Live day-of-month pace marker when viewing the current month
  const monthPace = useMemo(() => {
    if (selectedMonth !== getCurrentMonthKey()) return null;
    const now = new Date();
    const day = now.getDate();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const pct = Math.min(98, Math.max(2, (day / daysInMonth) * 100));
    return {day, daysInMonth, pct};
  }, [selectedMonth]);

  const fmt = (val: number, opts?: {signed?: boolean}) =>
    formatCurrency(val, currency, {...opts, masked: privacyMode});

  return (
    <div className="space-y-6">
      <div className="hidden lg:block">
        <QuickEntryBar defaultScope={scope === 'together' ? 'together' : 'mine'} />
      </div>

      {/* Month Bar & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="surface-card flex flex-1 sm:flex-initial items-center justify-between gap-1 rounded-2xl p-1">
            <button
              type="button"
              onClick={() => onChangeMonth(shiftMonthKey(selectedMonth, -1))}
              aria-label="Previous month"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[#4E5D6C] hover:bg-[#F1F0F6] dark:text-[#9AA8B6] dark:hover:bg-[#1C192B] active:scale-[0.95] transition"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-3 text-sm font-semibold text-[#111820] dark:text-[#F1F5F9] whitespace-nowrap">
              {formatMonthLabel(selectedMonth)}
            </span>
            <button
              type="button"
              onClick={() => onChangeMonth(shiftMonthKey(selectedMonth, 1))}
              aria-label="Next month"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[#4E5D6C] hover:bg-[#F1F0F6] dark:text-[#9AA8B6] dark:hover:bg-[#1C192B] active:scale-[0.95] transition"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {togetherSpace && (
            <div className="surface-recessed inline-flex rounded-2xl p-1">
              {(['all', 'mine', 'together'] as ScopeFilter[]).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    if (scope !== opt) triggerHaptic('selection');
                    setScope(opt);
                  }}
                  className={`relative min-h-[38px] rounded-xl px-3 text-xs font-medium transition-colors ${
                    scope === opt
                      ? 'text-[#111820] dark:text-[#F1F5F9]'
                      : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                  }`}
                >
                  {scope === opt && (
                    <motion.span
                      layoutId="budget-scope-pill"
                      transition={FLUID_SPRINGS.indicator}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-xl bg-white dark:bg-[#262338] shadow-xs"
                    />
                  )}
                  <span className="relative z-10">
                    {opt === 'all' ? 'Combined' : opt === 'mine' ? 'Mine' : togetherSpace.name}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenAddCategory}
            className="surface-card w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-2xl px-4 py-2 text-xs sm:text-sm font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F8F7FC] dark:hover:bg-[#1C192B] active:scale-[0.98] transition whitespace-nowrap"
          >
            <Plus className="h-4 w-4 shrink-0" />
            New Category
          </button>
          <button
            type="button"
            onClick={onOpenAddTransaction}
            className="btn-primary hidden lg:inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl px-4 py-2 text-sm font-medium text-white active:scale-[0.98] transition whitespace-nowrap"
          >
            <Plus className="h-4 w-4 shrink-0" />
            Log Transaction
          </button>
        </div>
      </div>

      {/* Budget Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="surface-card rounded-[24px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F] truncate">Monthly Income</p>
          <p className="mt-1.5 font-mono text-lg sm:text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8] truncate">
            {fmt(totalIncome)}
          </p>
        </div>
        <div className="surface-card rounded-[24px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F] truncate">Total Budgeted</p>
          <p className="mt-1.5 font-mono text-lg sm:text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[#111820] dark:text-[#F1F5F9] truncate">
            {fmt(totalBudgeted)}
          </p>
        </div>
        <div className="surface-card rounded-[24px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F] truncate">Spent This Month</p>
          <p className="mt-1.5 font-mono text-lg sm:text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[#111820] dark:text-[#F1F5F9] truncate">
            {fmt(totalSpent)}
          </p>
        </div>
        <div className="surface-card rounded-[24px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F] truncate">
            {remainingBudget >= 0 ? 'Remaining Allowance' : 'Over Budget'}
          </p>
          <p
            className={`mt-1.5 font-mono text-lg sm:text-2xl font-semibold tracking-[-0.02em] tabular-nums truncate ${
              remainingBudget >= 0
                ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                : 'text-[#C84050] dark:text-[#F87D8A]'
            }`}
          >
            {fmt(Math.abs(remainingBudget))}
          </p>
        </div>
      </div>

      {/* Monthly Savings Target Progress */}
      <section className="surface-hero rounded-[28px] p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="icon-squircle flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]">
              <Target className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
                Monthly Savings Goal
              </h2>
              <p className="mt-0.5 text-xs text-[#4E5D6C] dark:text-[#9AA8B6] truncate">
                {savingsGoal.hasTarget
                  ? `${
                      savingsGoal.source === 'override'
                        ? `Custom for ${formatMonthLabel(selectedMonth)}`
                        : 'Default target'
                    } · ${
                      savingsGoal.mode === 'percent'
                        ? `${savingsGoal.rawValue}% of monthly income`
                        : `${fmt(savingsGoal.rawValue)} fixed`
                    }`
                  : 'Compare net savings directly against monthly income and expenses'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setTargetModalOpen(true)}
            className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-2xl px-4 py-2 text-sm font-medium transition whitespace-nowrap shrink-0 ${
              savingsGoal.hasTarget
                ? 'border border-[#E2E0EC] dark:border-[#262338] bg-white/80 dark:bg-[#14121F] text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B]'
                : 'btn-primary text-white'
            }`}
          >
            {savingsGoal.hasTarget ? (
              <>
                <Pencil className="h-3.5 w-3.5" />
                Edit Target
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" />
                Set Savings Target
              </>
            )}
          </button>
        </div>

        {savingsGoal.hasTarget ? (
          <div className="mt-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <p className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                  Current Net Saved (Income − Expenses)
                </p>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-1 font-mono tabular-nums">
                  <span
                    className={`text-2xl sm:text-3xl font-semibold tracking-[-0.03em] ${
                      savingsGoal.netSaved >= 0
                        ? 'text-[#111820] dark:text-[#F1F5F9]'
                        : 'text-[#C84050] dark:text-[#F87D8A]'
                    }`}
                  >
                    {fmt(savingsGoal.netSaved, {signed: savingsGoal.netSaved < 0})}
                  </span>
                  <span className="text-sm text-[#738291] dark:text-[#6E7E8F]">
                    {savingsGoal.needsIncome
                      ? `of ${savingsGoal.rawValue}% income goal`
                      : `of ${fmt(savingsGoal.targetAmount)} goal`}
                  </span>
                </div>
              </div>

              <div className="sm:text-right">
                {savingsGoal.needsIncome ? (
                  <p className="text-sm font-medium text-[#B87318] dark:text-[#F0B95B]">
                    Log income to compute % goal
                  </p>
                ) : savingsGoal.netSaved < 0 ? (
                  <p className="text-sm font-medium text-[#C84050] dark:text-[#F87D8A]">
                    Deficit · Expenses exceed income
                  </p>
                ) : savingsGoal.gapOrSurplus >= 0 ? (
                  <p className="text-sm font-medium text-[#1F7A5A] dark:text-[#4ADEA8]">
                    Goal reached · {formatPercent(savingsGoal.progressPct)}
                  </p>
                ) : (
                  <p
                    className={`text-sm font-medium ${
                      savingsGoal.progressPct >= 50
                        ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                        : 'text-[#B87318] dark:text-[#F0B95B]'
                    }`}
                  >
                    {formatPercent(savingsGoal.progressPct)} of goal ·{' '}
                    {fmt(Math.abs(savingsGoal.gapOrSurplus))} to go
                  </p>
                )}
                {totalIncome > 0 && (
                  <p className="mt-0.5 font-mono text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                    {formatPercent(savingsGoal.savingsRate)} savings rate this month
                  </p>
                )}
              </div>
            </div>

            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EAE7F5] dark:bg-[#1C192B]">
              <div
                className={`h-full rounded-full transition-[width,background-color] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  savingsGoal.netSaved < 0
                    ? 'bg-[#C84050] dark:bg-[#F87D8A]'
                    : savingsGoal.progressPct >= 50
                      ? 'bg-[#1F7A5A] dark:bg-[#4ADEA8]'
                      : 'bg-[#B87318] dark:bg-[#F0B95B]'
                }`}
                style={{
                  width: `${
                    savingsGoal.needsIncome
                      ? 0
                      : savingsGoal.netSaved < 0
                        ? 100
                        : savingsGoal.clampedProgress
                  }%`,
                }}
              />
            </div>

            <div className="pt-5 border-t border-[#111820]/[0.06] dark:border-white/[0.06] space-y-4">
              {totalIncome > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                    <span>Income Allocation</span>
                    <span className="font-mono tabular-nums">
                      Expenses {formatPercent(savingsGoal.expenseShare)} · Saved{' '}
                      {formatPercent(Math.max(0, savingsGoal.savingsRate))}
                    </span>
                  </div>
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#EAE7F5] dark:bg-[#1C192B]">
                    <div
                      className={`h-full transition-[width,background-color] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                        totalSpent > totalIncome
                          ? 'bg-[#C84050] dark:bg-[#F87D8A]'
                          : 'bg-[#738291] dark:bg-[#5E6E7E]'
                      }`}
                      style={{width: `${savingsGoal.expenseShare}%`}}
                    />
                    {savingsGoal.savedShare > 0 && (
                      <div
                        className="h-full bg-[#1F7A5A] dark:bg-[#4ADEA8] transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                        style={{width: `${savingsGoal.savedShare}%`}}
                      />
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4 pt-1">
                <div className="min-w-0">
                  <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">Total Income</p>
                  <p className="mt-0.5 font-mono text-sm sm:text-base font-semibold tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8] truncate">
                    {fmt(totalIncome)}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">Total Expenses</p>
                  <p className="mt-0.5 font-mono text-sm sm:text-base font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9] truncate">
                    {fmt(totalSpent)}
                  </p>
                </div>
                <div className="col-span-2 sm:col-span-1 min-w-0">
                  <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">
                    {savingsGoal.needsIncome
                      ? 'Target Rate'
                      : savingsGoal.gapOrSurplus >= 0
                        ? 'Above Goal'
                        : 'Gap to Goal'}
                  </p>
                  <p
                    className={`mt-0.5 font-mono text-sm sm:text-base font-semibold tabular-nums truncate ${
                      savingsGoal.needsIncome
                        ? 'text-[#111820] dark:text-[#F1F5F9]'
                        : savingsGoal.gapOrSurplus >= 0
                          ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                          : 'text-[#C84050] dark:text-[#F87D8A]'
                    }`}
                  >
                    {savingsGoal.needsIncome
                      ? `${savingsGoal.rawValue}%`
                      : savingsGoal.gapOrSurplus >= 0
                        ? `+${fmt(savingsGoal.gapOrSurplus)}`
                        : fmt(Math.abs(savingsGoal.gapOrSurplus))}
                  </p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="surface-recessed mt-5 rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
            <span>
              Net saved in {formatMonthLabel(selectedMonth)}:{' '}
              <strong className="font-mono font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                {fmt(savingsGoal.netSaved, {signed: savingsGoal.netSaved < 0})}
              </strong>
            </span>
            <span className="font-mono text-xs tabular-nums">
              Income {fmt(totalIncome)} · Expenses {fmt(totalSpent)}
            </span>
          </div>
        )}
      </section>

      {/* Category Limits */}
      <section className="surface-card rounded-[28px] p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
              Monthly Category Limits
            </h2>
            <p className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6] mt-0.5">
              Tap any category to adjust its allowance
              {monthPace && (
                <span className="ml-1.5 inline-flex items-center gap-1 text-[#738291] dark:text-[#6E7E8F]">
                  · <span className="inline-block h-2.5 w-[2px] rounded-full bg-[#111820]/45 dark:bg-white/55 align-middle" /> Day {monthPace.day}/{monthPace.daysInMonth} pace
                </span>
              )}
            </p>
          </div>
        </div>

        {categoryRows.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
            {categoryRows.map((cat) => {
              const isOver = cat.monthlyLimit > 0 && cat.spent > cat.monthlyLimit;
              const isNear = !isOver && cat.ratio >= 80;
              const colorMeta = CATEGORY_COLOR_META[cat.color] || CATEGORY_COLOR_META.sage;
              const barClass = isOver
                ? 'bg-[#C84050] dark:bg-[#F87D8A]'
                : isNear
                  ? 'bg-[#B87318] dark:bg-[#F0B95B]'
                  : colorMeta.bar;

              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onEditCategory(cat)}
                  className="group w-full text-left rounded-2xl border border-[#111820]/[0.06] dark:border-white/[0.06] bg-[#F8F7FC] dark:bg-[#0F0D18] p-3.5 hover:border-[#111820]/[0.12] dark:hover:border-white/[0.12] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] active:scale-[0.99] transition"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`icon-squircle flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${colorMeta.bg} ${colorMeta.text}`}
                      >
                        <CategoryIcon icon={cat.icon} className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-medium text-[#111820] dark:text-[#F1F5F9] truncate">
                            {cat.name}
                          </span>
                          <Pencil className="h-3 w-3 opacity-0 group-hover:opacity-60 text-[#4E5D6C] dark:text-[#9AA8B6] shrink-0 transition" />
                        </div>
                        <p
                          className={`text-xs ${
                            isOver
                              ? 'text-[#C84050] dark:text-[#F87D8A] font-medium'
                              : isNear
                                ? 'text-[#B87318] dark:text-[#F0B95B] font-medium'
                                : 'text-[#738291] dark:text-[#6E7E8F]'
                          }`}
                        >
                          {isOver
                            ? `Over budget by ${fmt(Math.abs(cat.remaining))}`
                            : isNear
                              ? `Near limit · ${fmt(cat.remaining)} left`
                              : `${fmt(Math.max(0, cat.remaining))} left`}
                        </p>
                      </div>
                    </div>

                    <div className="text-right font-mono tabular-nums shrink-0">
                      <p className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                        {fmt(cat.spent)}
                      </p>
                      <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">
                        / {fmt(cat.monthlyLimit)}
                      </p>
                    </div>
                  </div>

                  <div className="relative mt-3 h-2 w-full rounded-full bg-[#EAE7F5] dark:bg-[#1C192B]">
                    <div
                      className={`h-full rounded-full transition-[width,background-color] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${barClass}`}
                      style={{width: `${Math.min(100, cat.ratio)}%`}}
                    />
                    {monthPace && cat.monthlyLimit > 0 && (
                      <span
                        title={`Month pace: Day ${monthPace.day} of ${monthPace.daysInMonth}`}
                        className="pointer-events-none absolute -top-0.5 h-3 w-[2px] -translate-x-1/2 rounded-full bg-[#111820]/45 dark:bg-white/60"
                        style={{left: `${monthPace.pct}%`}}
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="surface-recessed rounded-2xl py-10 px-6 text-center">
            <div className="icon-squircle mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]">
              <Target className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
              No budget categories yet
            </p>
            <p className="mt-1 text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
              Create categories like Housing, Food &amp; Groceries, or Travel to track monthly limits.
            </p>
            <button
              type="button"
              onClick={onOpenAddCategory}
              className="btn-primary mt-4 min-h-[44px] rounded-2xl px-5 py-2 text-sm font-medium text-white transition"
            >
              Add First Category
            </button>
          </div>
        )}
      </section>

      {/* Transactions Ledger */}
      <section className="surface-card rounded-[28px] overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 sm:p-6 pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
              Cashflow Ledger
            </h2>
            <p className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6] mt-0.5">
              {filteredTransactions.length} entries in {formatMonthLabel(selectedMonth)}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#738291] dark:text-[#6E7E8F]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search merchant, account, #tag…"
                className="w-full sm:w-60 min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] pl-10 pr-3.5 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
              />
            </div>

            <div className="surface-recessed grid grid-cols-3 gap-1 rounded-2xl p-1">
              {(['all', 'expense', 'income'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    if (typeFilter !== tab) triggerHaptic('selection');
                    setTypeFilter(tab);
                  }}
                  className={`relative min-h-[36px] rounded-xl px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                    typeFilter === tab
                      ? 'text-[#111820] dark:text-[#F1F5F9]'
                      : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                  }`}
                >
                  {typeFilter === tab && (
                    <motion.span
                      layoutId="budget-type-pill"
                      transition={FLUID_SPRINGS.indicator}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-xl bg-white dark:bg-[#262338] shadow-xs"
                    />
                  )}
                  <span className="relative z-10">
                    {tab === 'all' ? 'All' : tab === 'expense' ? 'Expenses' : 'Income'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredTransactions.length > 0 ? (
          <div className="list-inset border-t border-[#111820]/[0.06] dark:border-white/[0.06]">
            {filteredTransactions.map((tx) => {
              const actor =
                tx.scope === 'together'
                  ? user && tx.ownerId === user.uid
                    ? 'by You'
                    : `by ${tx.loggedByName || 'Member'}`
                  : null;
              const txCurr = tx.currency ?? currency;

              return (
                <button
                  key={`${tx.scope ?? 'mine'}_${tx.id}`}
                  type="button"
                  onClick={() => onEditTransaction(tx)}
                  className="w-full min-h-[64px] py-3.5 px-4 sm:px-6 flex items-center justify-between gap-4 text-left hover:bg-[#F8F7FC] dark:hover:bg-[#1C192B] active:bg-[#F1F0F6] dark:active:bg-[#242038] transition"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span
                      className={`icon-squircle flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                        tx.type === 'income'
                          ? 'bg-[#EAF5F0] dark:bg-[#132C23] text-[#1F7A5A] dark:text-[#4ADEA8]'
                          : 'bg-[#F1F0F6] dark:bg-[#1C192B] text-[#4E5D6C] dark:text-[#9AA8B6]'
                      }`}
                    >
                      {tx.type === 'income' ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#111820] dark:text-[#F1F5F9] truncate">
                        {tx.merchant}
                      </p>
                      <p className="text-xs text-[#738291] dark:text-[#6E7E8F] truncate">
                        {tx.categoryName} · {formatShortDate(tx.date)}
                        {tx.accountName ? ` · ${tx.accountName}` : ''}
                        {actor ? (
                          <span className="text-[#5B3FD1] dark:text-[#A78BFA]">
                            {' '}
                            · {togetherSpace?.name || 'Shared'} ({actor})
                          </span>
                        ) : null}
                        {tx.tags && tx.tags.length > 0 && (
                          <span className="font-mono text-[11px]">
                            {' '}
                            · {tx.tags.map((tag) => `#${tag}`).join(' ')}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className={`font-mono text-sm sm:text-base font-medium tabular-nums ${
                        tx.type === 'income'
                          ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                          : 'text-[#111820] dark:text-[#F1F5F9]'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '−'}
                      {formatCurrency(tx.amount, txCurr, {masked: privacyMode})}
                    </span>
                    {txCurr !== currency && !privacyMode && (
                      <p className="font-mono text-[11px] tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                        ≈ {formatCurrency(convertToBase(tx.amount, txCurr), currency)}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="px-4 sm:px-6 pb-6">
            <div className="surface-recessed rounded-2xl py-10 px-6 text-center">
              <div className="icon-squircle mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]">
                <ArrowUpRight className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                No matching transactions
              </p>
              <p className="mt-1 text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                {monthTransactions.length === 0
                  ? `Log your first income or expense for ${formatMonthLabel(selectedMonth)}.`
                  : 'Try adjusting your search query or filter.'}
              </p>
              {monthTransactions.length === 0 && (
                <button
                  type="button"
                  onClick={onOpenAddTransaction}
                  className="btn-primary mt-4 min-h-[44px] rounded-2xl px-5 py-2 text-sm font-medium text-white transition"
                >
                  Log Transaction
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      <SavingsTargetModal
        open={targetModalOpen}
        selectedMonth={selectedMonth}
        monthIncome={totalIncome}
        monthSpent={totalSpent}
        monthOverride={monthOverride}
        onClose={() => setTargetModalOpen(false)}
      />
    </div>
  );
};
