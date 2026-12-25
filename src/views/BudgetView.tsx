import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Search,
  Target,
} from '../components/icons';
import {CategoryIcon} from '../components/CategoryIcon';
import {MoneyText} from '../components/MoneyText';
import {SavingsTargetModal} from '../components/SavingsTargetModal';
import {SpaceDropdown} from '../components/SpaceDropdown';
import {Tooltip} from '../components/Tooltip';
import {useFinance} from '../context/FinanceContext';
import {isExcludedFromCashflow} from '../lib/financeMetrics';
import {resolveTransactionBaseAmount} from '../lib/ledgerEngine';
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
  LIMITS,
  type BudgetCategory,
  type SavingsTargetMode,
  type ScopeFilter,
  type Transaction,
} from '../types/finance';

const BUDGET_PAGE_SIZE = 60;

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
    categoryGroups,
    categories,
    transactions,
    savingsTargets,
    togetherSpace,
    currency,
    privacyMode,
    fxRates,
  } = useFinance();

  const [scope, setScope] = useState<ScopeFilter>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [search, setSearch] = useState('');
  const [targetModalOpen, setTargetModalOpen] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(BUDGET_PAGE_SIZE);
  const [expandedBudgetGroups, setExpandedBudgetGroups] = useState<Record<string, boolean>>({});
  const [showUnbudgeted, setShowUnbudgeted] = useState(false);

  useEffect(() => {
    setVisibleLimit(BUDGET_PAGE_SIZE);
  }, [selectedMonth, scope, typeFilter, search]);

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
      if (isExcludedFromCashflow(t)) continue;
      const amt = resolveTransactionBaseAmount(t, currency, fxRates);
      if (t.type === 'income') {
        income += amt;
      } else {
        spent += amt;
        spentByCat[t.categoryId] = (spentByCat[t.categoryId] || 0) + amt;
      }
    }

    const expenseCategories = [...categories]
      .filter((c) => c.categoryType !== 'income')
      .sort(
        (a, b) => (a.sortOrder ?? 9999) - (b.sortOrder ?? 9999) || a.name.localeCompare(b.name)
      );
    const budgeted = expenseCategories.reduce((sum, c) => sum + c.monthlyLimit, 0);
    const rows = expenseCategories.map((cat) => {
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
  }, [categories, monthTransactions, fxRates, currency]);

  // Parent-level grouped budget sections (active budgeted/spent first; $0 unbudgeted tucked away)
  const groupedBudgetLimits = useMemo(() => {
    const orderedGroups = [...categoryGroups]
      .filter((g) => g.groupType !== 'income')
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    const groupIds = new Set(orderedGroups.map((g) => g.id));

    type CatRow = (typeof categoryRows)[number];
    interface ParentBudgetGroup {
      id: string;
      name: string;
      icon: string;
      color: BudgetCategory['color'];
      items: CatRow[];
      activeItems: CatRow[];
      unbudgetedItems: CatRow[];
      totalLimit: number;
      totalSpent: number;
      remaining: number;
      ratio: number;
    }

    const parentSections: ParentBudgetGroup[] = [];
    for (const grp of orderedGroups) {
      const items = categoryRows.filter((c) => c.groupId === grp.id);
      if (items.length === 0) continue;
      const totalLimit = items.reduce((s, c) => s + (c.monthlyLimit || 0), 0);
      const totalSpent = items.reduce((s, c) => s + c.spent, 0);
      parentSections.push({
        id: grp.id,
        name: grp.name,
        icon: grp.icon,
        color: grp.color,
        items,
        activeItems: items.filter((c) => c.monthlyLimit > 0 || c.spent > 0),
        unbudgetedItems: items.filter((c) => c.monthlyLimit <= 0 && c.spent <= 0),
        totalLimit,
        totalSpent,
        remaining: totalLimit - totalSpent,
        ratio: totalLimit > 0 ? (totalSpent / totalLimit) * 100 : 0,
      });
    }

    const ungrouped = categoryRows.filter((c) => !c.groupId || !groupIds.has(c.groupId));
    if (ungrouped.length > 0) {
      const totalLimit = ungrouped.reduce((s, c) => s + (c.monthlyLimit || 0), 0);
      const totalSpent = ungrouped.reduce((s, c) => s + c.spent, 0);
      parentSections.push({
        id: '__ungrouped__',
        name: 'Other Categories',
        icon: 'layers',
        color: 'slate',
        items: ungrouped,
        activeItems: ungrouped.filter((c) => c.monthlyLimit > 0 || c.spent > 0),
        unbudgetedItems: ungrouped.filter((c) => c.monthlyLimit <= 0 && c.spent <= 0),
        totalLimit,
        totalSpent,
        remaining: totalLimit - totalSpent,
        ratio: totalLimit > 0 ? (totalSpent / totalLimit) * 100 : 0,
      });
    }

    const activeGroups = parentSections.filter((g) => g.totalLimit > 0 || g.totalSpent > 0);
    const unbudgetedCategories = categoryRows.filter((c) => c.monthlyLimit <= 0 && c.spent <= 0);
    return {activeGroups, unbudgetedCategories};
  }, [categoryGroups, categoryRows]);

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return monthTransactions.filter((t) => {
      if (typeFilter !== 'all') {
        if (t.isReconciliation || t.type !== typeFilter) return false;
      }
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

  const categoryById = useMemo(() => {
    const map = new Map<string, BudgetCategory>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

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

  const fmt = (val: number, opts?: {compact?: boolean; signed?: boolean; whole?: boolean}) =>
    formatCurrency(val, currency, {...opts, masked: privacyMode});

  // Consistent precision across sibling KPI cards on narrow viewports (never mix ₱104K next to ₱72,000.00)
  const kpiMaxAbs = Math.max(
    Math.abs(totalIncome),
    Math.abs(totalBudgeted),
    Math.abs(totalSpent),
    Math.abs(remainingBudget)
  );
  const mobileKpiOpts = kpiMaxAbs >= 1_000_000 ? {compact: true} : {whole: true};

  return (
    <div className="space-y-4">
      {/* Header + Left-Aligned Controls */}
      <div className="space-y-2.5 sm:space-y-3">
        <div className="flex items-center justify-between gap-2.5">
          <h1 className="font-display text-[22px] sm:text-3xl font-bold tracking-tight text-[#111820] dark:text-[#F2F2F3] min-w-0 truncate">
            Budget
          </h1>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenAddCategory}
              className="btn-primary h-11 inline-flex items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold whitespace-nowrap"
            >
              <Plus className="h-4 w-4 shrink-0" />
              New Category
            </button>
          </div>
        </div>

        {/* Standardized Left-Aligned Filter Bar (Month Stepper + Scalable Space Dropdown) */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="surface-card inline-flex h-11 items-center justify-between gap-1 rounded-full p-1 lg:h-9 lg:px-1 lg:py-0 lg:gap-0.5">
            <Tooltip label="Previous month">
              <button
                type="button"
                onClick={() => onChangeMonth(shiftMonthKey(selectedMonth, -1))}
                aria-label="Previous month"
                className="flex h-9 w-9 lg:h-7 lg:w-7 items-center justify-center rounded-full text-[#4E5D6C] hover:bg-[#F2F0FE] dark:text-[#9AA8B6] dark:hover:bg-white/[0.08]"
              >
                <ChevronLeft className="h-4 w-4 lg:h-3.5 lg:w-3.5" />
              </button>
            </Tooltip>
            <span className="px-2.5 lg:px-2 text-xs sm:text-sm lg:text-xs font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9] whitespace-nowrap">
              {formatMonthLabel(selectedMonth)}
            </span>
            <Tooltip label="Next month">
              <button
                type="button"
                onClick={() => onChangeMonth(shiftMonthKey(selectedMonth, 1))}
                aria-label="Next month"
                className="flex h-9 w-9 lg:h-7 lg:w-7 items-center justify-center rounded-full text-[#4E5D6C] hover:bg-[#F2F0FE] dark:text-[#9AA8B6] dark:hover:bg-white/[0.08]"
              >
                <ChevronRight className="h-4 w-4 lg:h-3.5 lg:w-3.5" />
              </button>
            </Tooltip>
          </div>

          <SpaceDropdown
            mode="filter"
            value={scope}
            onChange={setScope}
            ariaLabel="Filter budget by space"
            className="min-h-[42px] rounded-full text-xs"
          />
        </div>
      </div>

      {/* Budget Summary Strip */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="surface-card rounded-2xl sm:rounded-[24px] p-3.5 sm:p-5 min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-[#738291] dark:text-[#8A99A8] truncate">Monthly Income</p>
          <p
            title={fmt(totalIncome)}
            className={`mt-1 sm:mt-1.5 text-[clamp(1rem,2.4vw,1.35rem)] xl:text-2xl font-semibold tracking-[-0.02em] tabular-nums whitespace-nowrap ${
              totalIncome > 0
                ? 'text-cf-pos'
                : 'text-[#111820] dark:text-[#F1F5F9]'
            }`}
          >
            <span className="sm:hidden"><MoneyText value={fmt(totalIncome, mobileKpiOpts)} muteCents={false} /></span>
            <span className="hidden sm:inline"><MoneyText value={fmt(totalIncome)} /></span>
          </p>
        </div>
        <div className="surface-card rounded-2xl sm:rounded-[24px] p-3.5 sm:p-5 min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-[#738291] dark:text-[#6E7E8F] truncate">Total Budget</p>
          <p
            title={fmt(totalBudgeted)}
            className="mt-1 sm:mt-1.5 text-[clamp(1rem,2.4vw,1.35rem)] xl:text-2xl font-semibold tracking-[-0.02em] tabular-nums whitespace-nowrap text-[#111820] dark:text-[#F1F5F9]"
          >
            <span className="sm:hidden"><MoneyText value={fmt(totalBudgeted, mobileKpiOpts)} muteCents={false} /></span>
            <span className="hidden sm:inline"><MoneyText value={fmt(totalBudgeted)} /></span>
          </p>
        </div>
        <div className="surface-card rounded-2xl sm:rounded-[24px] p-3.5 sm:p-5 min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-[#738291] dark:text-[#6E7E8F] truncate">Spent This Month</p>
          <p
            title={fmt(totalSpent)}
            className="mt-1 sm:mt-1.5 text-[clamp(1rem,2.4vw,1.35rem)] xl:text-2xl font-semibold tracking-[-0.02em] tabular-nums whitespace-nowrap text-[#111820] dark:text-[#F1F5F9]"
          >
            <span className="sm:hidden"><MoneyText value={fmt(totalSpent, mobileKpiOpts)} muteCents={false} /></span>
            <span className="hidden sm:inline"><MoneyText value={fmt(totalSpent)} /></span>
          </p>
        </div>
        <div className="surface-card rounded-2xl sm:rounded-[24px] p-3.5 sm:p-5 min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-[#738291] dark:text-[#6E7E8F] truncate">
            {remainingBudget >= 0 ? 'Remaining Allowance' : 'Over Budget'}
          </p>
          <p
            title={fmt(Math.abs(remainingBudget))}
            className={`mt-1 sm:mt-1.5 text-[clamp(1rem,2.4vw,1.35rem)] xl:text-2xl font-semibold tracking-[-0.02em] tabular-nums whitespace-nowrap ${
              remainingBudget >= 0
                ? 'text-[#121118] dark:text-[#F4F4F6]'
                : 'text-cf-neg'
            }`}
          >
            <span className="sm:hidden">
              <MoneyText value={fmt(Math.abs(remainingBudget), mobileKpiOpts)} muteCents={false} />
            </span>
            <span className="hidden sm:inline"><MoneyText value={fmt(Math.abs(remainingBudget))} /></span>
          </p>
        </div>
      </div>

      {/* Monthly Savings Target Progress */}
      <section className="surface-hero rounded-2xl sm:rounded-[28px] p-3.5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="icon-squircle flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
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
                ? 'border border-[#E2E0EC] dark:border-white/[0.08] bg-white/80 dark:bg-[var(--surface-elevated)] text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E]'
                : 'btn-primary'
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
                <div className="mt-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-1 tabular-nums">
                  <span
                    className={`text-2xl sm:text-3xl font-semibold tracking-[-0.03em] ${
                      savingsGoal.netSaved >= 0
                        ? 'text-[#121118] dark:text-[#F4F4F6]'
                        : 'text-cf-neg'
                    }`}
                  >
                    <MoneyText value={fmt(savingsGoal.netSaved, {signed: savingsGoal.netSaved < 0})} />
                  </span>
                  <span className="text-sm text-[#5B5578] dark:text-[#9A9AA3]">
                    {savingsGoal.needsIncome ? (
                      `of ${savingsGoal.rawValue}% income goal`
                    ) : (
                      <>
                        of <MoneyText value={fmt(savingsGoal.targetAmount)} muteCents={false} /> goal
                      </>
                    )}
                  </span>
                </div>
              </div>

              <div className="sm:text-right">
                {savingsGoal.needsIncome ? (
                  <p className="text-sm font-medium text-[#9A5E0D] dark:text-[#F0B95B]">
                    Log income to compute % goal
                  </p>
                ) : savingsGoal.netSaved < 0 ? (
                  <p className="text-sm font-medium text-cf-neg">
                    Deficit · Expenses exceed income
                  </p>
                ) : savingsGoal.gapOrSurplus >= 0 ? (
                  <p className="text-sm font-semibold text-cf-pos">
                    Goal reached · {formatPercent(savingsGoal.progressPct)}
                  </p>
                ) : (
                  <p
                    className={`text-sm font-medium ${
                      savingsGoal.progressPct >= 50
                        ? 'text-[#432EA8] dark:text-[#C4B5FD]'
                        : 'text-[#B45309] dark:text-[#F59E0B]'
                    }`}
                  >
                    {formatPercent(savingsGoal.progressPct)} of goal ·{' '}
                    <MoneyText value={fmt(Math.abs(savingsGoal.gapOrSurplus))} muteCents={false} /> to go
                  </p>
                )}
                {totalIncome > 0 && (
                  <p className="mt-0.5 text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                    {formatPercent(savingsGoal.savingsRate)} savings rate this month
                  </p>
                )}
              </div>
            </div>

            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#D9D3F5] dark:bg-[var(--surface-elevated)]">
              <div
                className={`h-full w-full origin-left rounded-full transition-[transform,background-color] duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
                  savingsGoal.netSaved < 0
                    ? 'bg-cf-neg'
                    : savingsGoal.progressPct >= 50
                      ? 'bg-[#5B45C6] dark:bg-[#9B87F5]'
                      : 'bg-[#D97706] dark:bg-[#F59E0B]'
                }`}
                style={{
                  transform: `scaleX(${
                    (savingsGoal.needsIncome
                      ? 0
                      : savingsGoal.netSaved < 0
                        ? 100
                        : savingsGoal.clampedProgress) / 100
                  })`,
                }}
              />
            </div>

            <div className="pt-5 border-t border-[#111820]/[0.06] dark:border-white/[0.06] space-y-4">
              {totalIncome > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                    <span>Where Your Income Goes</span>
                    <span className="tabular-nums">
                      Expenses {formatPercent(savingsGoal.expenseShare)} · Saved{' '}
                      {formatPercent(Math.max(0, savingsGoal.savingsRate))}
                    </span>
                  </div>
                  <div className="relative h-2 w-full overflow-hidden rounded-full bg-[#D9D3F5] dark:bg-[var(--surface-elevated)]">
                    {savingsGoal.savedShare > 0 && (
                      <div
                        className="absolute inset-0 origin-left bg-[#5B45C6] dark:bg-[#9B87F5] transition-transform duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)]"
                        style={{
                          transform: `scaleX(${Math.min(100, savingsGoal.expenseShare + savingsGoal.savedShare) / 100})`,
                        }}
                      />
                    )}
                    <div
                      className={`absolute inset-0 origin-left transition-[transform,background-color] duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
                        totalSpent > totalIncome
                          ? 'bg-cf-neg'
                          : 'bg-[#6E6C7A] dark:bg-[#5E6E7E]'
                      }`}
                      style={{
                        transform: `scaleX(${Math.min(100, Math.max(0, savingsGoal.expenseShare)) / 100})`,
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4 pt-1">
                <div className="min-w-0">
                  <p className="text-xs text-[#5B5578] dark:text-[#8A99A8]">Total Income</p>
                  <p
                    title={fmt(totalIncome)}
                    className="mt-0.5 text-sm sm:text-base font-semibold tabular-nums text-[#121118] dark:text-[#F4F4F6]"
                  >
                    <span className="sm:hidden"><MoneyText value={fmt(totalIncome, mobileKpiOpts)} muteCents={false} /></span>
                    <span className="hidden sm:inline"><MoneyText value={fmt(totalIncome)} /></span>
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">Total Expenses</p>
                  <p
                    title={fmt(totalSpent)}
                    className="mt-0.5 text-sm sm:text-base font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]"
                  >
                    <span className="sm:hidden"><MoneyText value={fmt(totalSpent, mobileKpiOpts)} muteCents={false} /></span>
                    <span className="hidden sm:inline"><MoneyText value={fmt(totalSpent)} /></span>
                  </p>
                </div>
                <div className="col-span-2 sm:col-span-1 min-w-0">
                  <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">
                    {savingsGoal.needsIncome
                      ? 'Target Rate'
                      : savingsGoal.gapOrSurplus >= 0
                        ? 'Ahead of Goal'
                        : 'Gap to Goal'}
                  </p>
                  <p
                    title={
                      savingsGoal.needsIncome
                        ? `${savingsGoal.rawValue}%`
                        : savingsGoal.gapOrSurplus >= 0
                          ? fmt(savingsGoal.gapOrSurplus, {signed: savingsGoal.gapOrSurplus > 0})
                          : fmt(Math.abs(savingsGoal.gapOrSurplus))
                    }
                    className={`mt-0.5 text-sm sm:text-base font-semibold tabular-nums ${
                      savingsGoal.needsIncome
                        ? 'text-[#121118] dark:text-[#F4F4F6]'
                        : savingsGoal.gapOrSurplus >= 0
                          ? 'text-cf-pos'
                          : 'text-cf-neg'
                    }`}
                  >
                    {savingsGoal.needsIncome ? (
                      `${savingsGoal.rawValue}%`
                    ) : savingsGoal.gapOrSurplus >= 0 ? (
                      <>
                        <span className="sm:hidden">
                          <MoneyText
                            value={fmt(savingsGoal.gapOrSurplus, {
                              signed: savingsGoal.gapOrSurplus > 0,
                              ...mobileKpiOpts,
                            })}
                            muteCents={false}
                          />
                        </span>
                        <span className="hidden sm:inline">
                          <MoneyText value={fmt(savingsGoal.gapOrSurplus, {signed: savingsGoal.gapOrSurplus > 0})} />
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="sm:hidden">
                          <MoneyText value={fmt(Math.abs(savingsGoal.gapOrSurplus), mobileKpiOpts)} muteCents={false} />
                        </span>
                        <span className="hidden sm:inline">
                          <MoneyText value={fmt(Math.abs(savingsGoal.gapOrSurplus))} />
                        </span>
                      </>
                    )}
                  </p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="surface-recessed mt-5 rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
            <span>
              Net saved in {formatMonthLabel(selectedMonth)}:{' '}
              <strong className="font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                <MoneyText value={fmt(savingsGoal.netSaved, {signed: savingsGoal.netSaved < 0})} />
              </strong>
            </span>
            <span className="text-xs tabular-nums">
              Income <MoneyText value={fmt(totalIncome)} /> · Expenses <MoneyText value={fmt(totalSpent)} />
            </span>
          </div>
        )}
      </section>

      {/* Grouped Parent-Level Category Limits (Active first; unbudgeted $0 tucked cleanly) */}
      <section className="surface-card rounded-[24px] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
              Monthly Category Limits
            </h2>
            <p className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6] mt-0.5">
              Grouped by parent category · <span className="sm:hidden">tap</span>
              <span className="hidden sm:inline">click</span> a group to inspect or adjust subcategories
              {monthPace && (
                <span className="ml-1.5 tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                  · Day {monthPace.day}/{monthPace.daysInMonth} pace
                </span>
              )}
            </p>
          </div>
        </div>

        {categoryRows.length === 0 ? (
          <div className="surface-recessed rounded-2xl py-8 px-6 text-center">
            <div className="icon-squircle mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-accent text-brand-ink">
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
              className="btn-primary mt-4 min-h-[42px] rounded-2xl px-5 py-2 text-sm font-medium transition"
            >
              Add First Category
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {groupedBudgetLimits.activeGroups.length > 0 ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-3 items-stretch">
                {groupedBudgetLimits.activeGroups.map((grp) => {
                  const isOver = grp.totalLimit > 0 && grp.totalSpent > grp.totalLimit;
                  const isNear = !isOver && grp.totalLimit > 0 && grp.ratio >= 80;
                  const colorMeta = CATEGORY_COLOR_META[grp.color] || CATEGORY_COLOR_META.sage;
                  const barClass = isOver
                    ? 'bg-cf-neg'
                    : isNear
                      ? 'bg-[#D97706] dark:bg-[#F59E0B]'
                      : 'bg-[#7C68EE] dark:bg-[#A78BFA]';
                  const isExpanded = Boolean(expandedBudgetGroups[grp.id]);
                  const visibleSubs =
                    grp.activeItems.length > 0 ? grp.activeItems : grp.items;

                  return (
                    <div
                      key={grp.id}
                      data-budget-group={grp.id}
                      className="h-full flex flex-col justify-between rounded-2xl border border-[#111820]/[0.07] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('selection');
                          setExpandedBudgetGroups((prev) => ({
                            ...prev,
                            [grp.id]: !prev[grp.id],
                          }));
                        }}
                        aria-expanded={isExpanded}
                        className="w-full flex-1 flex flex-col justify-between p-3.5 text-left hover:bg-[#F1F0F6] dark:hover:bg-[#191628] transition"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-2.5 w-full">
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <span
                              className={`icon-squircle mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${colorMeta.bg} ${colorMeta.text}`}
                            >
                              <CategoryIcon icon={grp.icon} className="h-4 w-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2 min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                  <span
                                    dir="auto"
                                    title={grp.name}
                                    className="text-sm font-semibold leading-snug text-[#111820] dark:text-[#F1F5F9] truncate min-w-0"
                                  >
                                    {grp.name}
                                  </span>
                                  <span className="shrink-0 rounded-full bg-[#EAE6FF] dark:bg-[#2A2B2E] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#4C3F99] dark:text-[#C5BEE8]">
                                    {grp.activeItems.length}/{grp.items.length}
                                  </span>
                                </div>
                                <ChevronDown
                                  className={`sm:hidden h-4 w-4 shrink-0 text-[#738291] transition-transform duration-150 ${
                                    isExpanded ? 'rotate-180' : ''
                                  }`}
                                />
                              </div>
                              <p
                                className={`hidden sm:block text-xs tabular-nums mt-0.5 ${
                                  grp.totalLimit <= 0
                                    ? 'text-[#6E6C7A] dark:text-[#9A9AA3]'
                                    : isOver
                                      ? 'text-[#C84050] dark:text-[#F87D8A] font-medium'
                                      : isNear
                                        ? 'text-[#B45309] dark:text-[#F59E0B] font-medium'
                                        : 'text-[#6E6C7A] dark:text-[#9A9AA3]'
                                }`}
                              >
                                {grp.totalLimit <= 0 ? (
                                  'Spent without a limit'
                                ) : isOver ? (
                                  <>
                                    Over budget by <MoneyText value={fmt(Math.abs(grp.remaining))} muteCents={false} />
                                  </>
                                ) : isNear ? (
                                  <>
                                    Near limit · <MoneyText value={fmt(grp.remaining)} muteCents={false} /> left
                                  </>
                                ) : (
                                  <>
                                    <MoneyText value={fmt(Math.max(0, grp.remaining))} muteCents={false} /> left
                                  </>
                                )}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-baseline sm:items-center justify-between sm:justify-end gap-2 pl-[46px] sm:pl-0 shrink-0">
                            <p
                              className={`sm:hidden text-[11px] tabular-nums min-w-0 truncate ${
                                grp.totalLimit <= 0
                                  ? 'text-[#6E6C7A] dark:text-[#9A9AA3]'
                                  : isOver
                                    ? 'text-[#C84050] dark:text-[#F87D8A] font-medium'
                                    : isNear
                                      ? 'text-[#B45309] dark:text-[#F59E0B] font-medium'
                                      : 'text-[#6E6C7A] dark:text-[#9A9AA3]'
                              }`}
                            >
                              {grp.totalLimit <= 0 ? (
                                'No limit'
                              ) : isOver ? (
                                <>
                                  Over <MoneyText value={fmt(Math.abs(grp.remaining))} muteCents={false} />
                                </>
                              ) : isNear ? (
                                <>
                                  <MoneyText value={fmt(grp.remaining)} muteCents={false} /> left
                                </>
                              ) : (
                                <>
                                  <MoneyText value={fmt(Math.max(0, grp.remaining))} muteCents={false} /> left
                                </>
                              )}
                            </p>
                            <div className="text-right tabular-nums shrink-0 whitespace-nowrap">
                              <p className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                                <MoneyText value={fmt(grp.totalSpent)} />
                              </p>
                              {grp.totalLimit > 0 && (
                                <p className="text-[11px] text-[#6E6C7A] dark:text-[#9A9AA3]">
                                  / <MoneyText value={fmt(grp.totalLimit)} muteCents={false} />
                                </p>
                              )}
                            </div>
                            <ChevronDown
                              className={`hidden sm:block h-4 w-4 text-[#738291] transition-transform duration-150 ${
                                isExpanded ? 'rotate-180' : ''
                              }`}
                            />
                          </div>
                        </div>

                        <div className="relative mt-3 h-2 w-full rounded-full bg-[#EAE7F5] dark:bg-[var(--surface-elevated)]">
                          <div className="h-full w-full overflow-hidden rounded-full">
                            <div
                              className={`h-full w-full origin-left rounded-full transition-[transform,background-color] duration-150 ${barClass}`}
                              style={{
                                transform: `scaleX(${Math.min(100, Math.max(0, grp.ratio)) / 100})`,
                              }}
                            />
                          </div>
                          {monthPace && grp.totalLimit > 0 && (
                            <span
                              title={`Month pace: Day ${monthPace.day} of ${monthPace.daysInMonth}`}
                              className="pointer-events-none absolute -top-0.5 h-3 w-[2px] -translate-x-1/2 rounded-full bg-[#111820]/45 dark:bg-white/60"
                              style={{left: `${monthPace.pct}%`}}
                            />
                          )}
                        </div>
                      </button>

                      {/* Expandable Subcategory Rows */}
                      <div
                        className="stakd-collapse"
                        data-open={isExpanded ? 'true' : 'false'}
                        aria-hidden={!isExpanded}
                      >
                        <div className="stakd-collapse-inner">
                          <div className="border-t border-[#15102A]/[0.06] dark:border-white/[0.06] bg-white/80 dark:bg-[var(--surface-card)]/80 divide-y divide-[#15102A]/[0.05] dark:divide-white/[0.05]">
                            {visibleSubs.map((cat) => {
                              const catTone =
                                CATEGORY_COLOR_META[cat.color] ?? CATEGORY_COLOR_META.sage;
                              const catOver = cat.monthlyLimit > 0 && cat.spent > cat.monthlyLimit;
                              return (
                                <button
                                  key={cat.id}
                                  type="button"
                                  onClick={() => onEditCategory(cat)}
                                  className="flex w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left hover:bg-[#F8F7FC] dark:hover:bg-[#2A2B2E] transition"
                                >
                                  <div className="flex items-center gap-2 min-w-0 flex-1">
                                    <span
                                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${catTone.bg} ${catTone.text}`}
                                    >
                                      <CategoryIcon icon={cat.icon} className="h-3.5 w-3.5" />
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <p
                                        title={cat.name}
                                        className="truncate text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]"
                                      >
                                        {cat.name}
                                      </p>
                                      <p
                                        className={`text-[11px] tabular-nums whitespace-nowrap truncate ${
                                          catOver
                                            ? 'text-[#C84050] dark:text-[#F87D8A]'
                                            : 'text-[#738291] dark:text-[#8A99A8]'
                                        }`}
                                      >
                                        {cat.monthlyLimit > 0 ? (
                                          catOver ? (
                                            <>
                                              Over by <MoneyText value={fmt(Math.abs(cat.remaining))} muteCents={false} />
                                            </>
                                          ) : (
                                            <>
                                              <MoneyText value={fmt(Math.max(0, cat.remaining))} muteCents={false} /> left
                                            </>
                                          )
                                        ) : (
                                          'Tap to set limit'
                                        )}
                                      </p>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <span className="text-xs font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                                      <MoneyText value={fmt(cat.spent)} />
                                      {cat.monthlyLimit > 0 && (
                                        <span className="font-normal text-[#738291] dark:text-[#9A9AA3]">
                                          {' '}
                                          / <MoneyText value={fmt(cat.monthlyLimit)} muteCents={false} />
                                        </span>
                                      )}
                                    </span>
                                    <Pencil className="h-3 w-3 text-[#738291]" />
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="surface-recessed rounded-2xl py-6 px-4 text-center">
                <p className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  No limits or spending this month
                </p>
                <p className="mt-0.5 text-xs text-[#738291] dark:text-[#8A99A8]">
                  Pick a category below to set your first monthly allowance.
                </p>
              </div>
            )}

            {/* Collapsible Unbudgeted $0 Categories Section */}
            {groupedBudgetLimits.unbudgetedCategories.length > 0 && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    setShowUnbudgeted((v) => !v);
                  }}
                  aria-expanded={showUnbudgeted}
                  data-budget-unbudgeted-toggle
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-dashed border-[#C5C0DA] dark:border-[#342E4F] px-3 text-xs font-semibold text-brand-ink hover:bg-accent/50 transition"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>
                    Set limit for another category ({groupedBudgetLimits.unbudgetedCategories.length})
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-150 ${
                      showUnbudgeted ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {showUnbudgeted && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {groupedBudgetLimits.unbudgetedCategories.map((cat) => {
                      const tone = CATEGORY_COLOR_META[cat.color] ?? CATEGORY_COLOR_META.sage;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          title={cat.name}
                          onClick={() => onEditCategory(cat)}
                          className="inline-flex max-w-full min-h-[36px] items-center gap-1.5 rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-2.5 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] hover:border-brand-ink/45 transition"
                        >
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${tone.bg} ${tone.text}`}
                          >
                            <CategoryIcon icon={cat.icon} className="h-3 w-3" />
                          </span>
                          <span className="truncate">{cat.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Transactions Ledger */}
      <section className="surface-card rounded-[28px] overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 sm:p-6 pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
              Monthly Activity
            </h2>
            <p className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6] mt-0.5 tabular-nums">
              {filteredTransactions.length}{' '}
              {filteredTransactions.length === 1 ? 'entry' : 'entries'} in{' '}
              {formatMonthLabel(selectedMonth)}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 lg:left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 lg:h-3.5 lg:w-3.5 text-[#738291] dark:text-[#6E7E8F]" />
              <input
                type="search"
                enterKeyHint="search"
                autoCapitalize="none"
                autoCorrect="off"
                maxLength={LIMITS.MERCHANT_MAX}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search merchant or #tag..."
                className="filter-input-compact w-full sm:w-64 lg:w-56 min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] pl-10 lg:pl-8 pr-3.5 lg:pr-3 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20"
              />
            </div>

            <div className="surface-recessed filter-track-compact grid grid-cols-3 gap-1 rounded-2xl p-1">
              {(['all', 'expense', 'income'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    if (typeFilter !== tab) triggerHaptic('selection');
                    setTypeFilter(tab);
                  }}
                  className={`no-press relative min-h-[36px] rounded-xl px-3 text-xs font-medium whitespace-nowrap ${
                    typeFilter === tab
                      ? 'seg-pill-active'
                      : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                  }`}
                >
                  <span className="relative z-10">
                    {tab === 'all' ? 'All' : tab === 'expense' ? 'Expenses' : 'Income'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredTransactions.length > 0 ? (
          <>
            <div className="list-inset border-t border-[#111820]/[0.06] dark:border-white/[0.06]">
              {filteredTransactions.slice(0, visibleLimit).map((tx) => {
                const actor =
                  tx.scope === 'together'
                    ? user && tx.ownerId === user.uid
                      ? 'by You'
                      : `by ${tx.loggedByName || 'Member'}`
                    : null;
                const txCurr = tx.currency ?? currency;
                const isTransfer = tx.type === 'transfer';
                const isIncome = tx.type === 'income';
                const tagText =
                  tx.tags && tx.tags.length > 0
                    ? tx.tags.map((tag) => `#${tag}`).join(' ')
                    : null;
                const metaTitle = [
                  tx.categoryName,
                  formatShortDate(tx.date),
                  tx.accountName,
                  actor ? `${togetherSpace?.name || 'Shared'} (${actor})` : null,
                  tagText,
                ]
                  .filter(Boolean)
                  .join(' · ');

                const txCat = categoryById.get(tx.categoryId);
                const catTone = txCat
                  ? CATEGORY_COLOR_META[txCat.color] ?? CATEGORY_COLOR_META.sage
                  : null;

                return (
                  <button
                    key={`${tx.scope ?? 'mine'}_${tx.id}`}
                    type="button"
                    onClick={() => onEditTransaction(tx)}
                    className="w-full min-h-[64px] py-3.5 px-4 sm:px-6 flex items-start justify-between gap-3 sm:gap-4 text-left hover:bg-[#F8F7FC] dark:hover:bg-[#2A2B2E] active:bg-[#F1F0F6] dark:active:bg-[#242038] transition"
                  >
                    <div className="flex flex-1 items-start gap-3.5 min-w-0 overflow-hidden">
                      {isTransfer ? (
                        <span className="icon-squircle mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EBF3FB] dark:bg-[#16293B] text-[#2563A8] dark:text-[#75B4F8]">
                          <ArrowLeftRight className="h-4 w-4" />
                        </span>
                      ) : (
                        <span
                          className={`icon-squircle mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.06] ${
                            catTone
                              ? `${catTone.bg} ${catTone.text}`
                              : isIncome
                                ? 'bg-cf-pos-soft text-cf-pos'
                                : 'bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] text-[#4E5D6C] dark:text-[#9AA8B6]'
                          }`}
                        >
                          {txCat ? (
                            <CategoryIcon icon={txCat.icon} className="h-4 w-4" />
                          ) : isIncome ? (
                            <ArrowDownLeft className="h-4 w-4" />
                          ) : (
                            <ArrowUpRight className="h-4 w-4" />
                          )}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p
                          dir="auto"
                          title={tx.merchant}
                          className="text-sm font-medium text-[#111820] dark:text-[#F1F5F9] line-clamp-2 break-words [overflow-wrap:anywhere]"
                        >
                          {tx.merchant}
                        </p>
                        <p
                          title={metaTitle}
                          className="block mt-0.5 text-xs text-[#738291] dark:text-[#6E7E8F] truncate"
                        >
                          {tx.categoryName} · {formatShortDate(tx.date)}
                          {tx.accountName ? ` · ${tx.accountName}` : ''}
                          {actor ? (
                            <span className="text-brand-ink">
                              {' '}
                              · {togetherSpace?.name || 'Shared'} ({actor})
                            </span>
                          ) : null}
                          {tagText && (
                            <span className="tabular-nums text-[11px]"> · {tagText}</span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`text-sm sm:text-base font-medium tabular-nums ${
                          isIncome
                            ? 'text-cf-pos'
                            : 'text-[#111820] dark:text-[#F1F5F9]'
                        }`}
                      >
                        <MoneyText
                          value={`${privacyMode ? '' : isIncome ? '+' : isTransfer ? '' : '−'}${formatCurrency(tx.amount, txCurr, {masked: privacyMode})}`}
                        />
                      </span>
                      {txCurr !== currency && !privacyMode && (
                        <p className="text-[11px] tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                          ≈ <MoneyText value={formatCurrency(resolveTransactionBaseAmount(tx, currency, fxRates), currency)} />
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
            {filteredTransactions.length > visibleLimit && (
              <div className="border-t border-[#111820]/[0.06] dark:border-white/[0.06] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 bg-[#F8F7FC] dark:bg-[var(--surface-input)]">
                <span className="text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                  Showing {visibleLimit} of {filteredTransactions.length}
                </span>
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + BUDGET_PAGE_SIZE)}
                  className="btn-primary inline-flex min-h-[38px] items-center justify-center rounded-xl px-4 text-xs font-medium transition"
                >
                  Show {Math.min(BUDGET_PAGE_SIZE, filteredTransactions.length - visibleLimit)} more
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="px-4 sm:px-6 pb-6">
            <div className="surface-recessed rounded-2xl py-10 px-6 text-center">
              <div className="icon-squircle mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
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
                  className="btn-primary mt-4 min-h-[44px] rounded-2xl px-5 py-2 text-sm font-medium transition"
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
