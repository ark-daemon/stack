import React, {useMemo} from 'react';
import {
  Banknote,
  BarChart3,
  ChevronRight,
  CreditCard,
  Landmark,
  Moon,
  Repeat,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Tag,
  Target,
  TrendingUp,
  type AppIcon,
} from '../components/icons';
import {
  useFinanceAuth,
  useFinanceLedger,
  useFinanceUI,
  usePrivacyMode,
} from '../context/FinanceContext';
import {convertAmount, useLiveFxRates} from '../lib/fx';
import {formatCurrency, getCurrentMonthKey} from '../lib/format';
import {countDueRecurringItems} from '../lib/recurring';
import type {NavTab, TrackModuleKey} from '../types/finance';

interface MoreHubViewProps {
  activeModules: TrackModuleKey[];
  onNavigate: (tab: NavTab) => void;
  onPrefetchTab: (tab: NavTab) => void;
  onOpenTrackMore: () => void;
  onToggleTheme: () => void;
}

interface PrimaryCardItem {
  key: NavTab;
  label: string;
  subtitle: string;
  icon: AppIcon;
  badgeCount?: number;
  badgeTone?: 'alert' | 'neutral';
}

interface SecondaryToolItem {
  key: NavTab;
  label: string;
  subtitle: string;
  icon: AppIcon;
}

export const MoreHubView: React.FC<MoreHubViewProps> = ({
  activeModules,
  onNavigate,
  onPrefetchTab,
  onOpenTrackMore,
  onToggleTheme,
}) => {
  const {profile} = useFinanceAuth();
  const {theme} = useFinanceUI();
  const {privacyMode} = usePrivacyMode();
  const {
    categories,
    transactions,
    goals,
    recurringItems,
    holdings,
    receivables,
    creditCards,
    loans,
    insurancePolicies,
  } = useFinanceLedger();
  const {rates} = useLiveFxRates();

  const baseCurrency = profile?.currency ?? 'PHP';
  const currentMonth = useMemo(() => getCurrentMonthKey(), []);
  const maskOrFormat = (amount: number) =>
    privacyMode ? '••••' : formatCurrency(amount, baseCurrency, {compact: Math.abs(amount) >= 1_000_000});

  const primaryCards = useMemo<PrimaryCardItem[]>(() => {
    // 1. Budget
    const budgetedCats = categories.filter(
      (c) => (c.categoryType ?? 'expense') === 'expense' && (c.monthlyLimit ?? 0) > 0
    );
    const totalLimit = budgetedCats.reduce((sum, c) => sum + (c.monthlyLimit || 0), 0);
    const budgetedIds = new Set(budgetedCats.map((c) => c.id));
    const spentThisMonth = transactions
      .filter(
        (t) =>
          t.type === 'expense' &&
          !t.isReconciliation &&
          !t.isBalanceAdjustment &&
          t.monthKey === currentMonth &&
          budgetedIds.has(t.categoryId)
      )
      .reduce((sum, t) => {
        const txCur = t.currency ?? baseCurrency;
        const amt =
          txCur === baseCurrency
            ? t.amount
            : typeof t.baseAmountSnapshot === 'number' && t.baseCurrencyAtTx === baseCurrency
              ? t.baseAmountSnapshot
              : convertAmount(t.amount, txCur, baseCurrency, rates);
        return sum + amt;
      }, 0);
    const budgetPct = totalLimit > 0 ? Math.round((spentThisMonth / totalLimit) * 100) : 0;
    const budgetSubtitle =
      budgetedCats.length > 0
        ? `${budgetedCats.length} ${budgetedCats.length === 1 ? 'budget' : 'budgets'} · ${budgetPct}% used this month`
        : 'Set monthly category limits';

    // 2. Goals
    const activeGoals = goals.filter((g) => g.status === 'active');
    const goalTarget = activeGoals.reduce(
      (sum, g) => sum + convertAmount(g.targetAmount || 0, g.currency ?? baseCurrency, baseCurrency, rates),
      0
    );
    const goalSaved = activeGoals.reduce(
      (sum, g) => sum + convertAmount(g.currentAmount || 0, g.currency ?? baseCurrency, baseCurrency, rates),
      0
    );
    const goalPct = goalTarget > 0 ? Math.min(100, Math.round((goalSaved / goalTarget) * 100)) : 0;
    const goalsSubtitle =
      activeGoals.length > 0
        ? `${activeGoals.length} active ${activeGoals.length === 1 ? 'goal' : 'goals'} · ${goalPct}% funded`
        : 'Track savings targets';

    // 3. Bills & Routines
    const activeBills = recurringItems.filter((r) => r.status === 'active' && r.type === 'expense');
    const dueCount = countDueRecurringItems(recurringItems, profile?.paydaySchedule);
    const billsTotal = activeBills.reduce(
      (sum, r) => sum + convertAmount(r.amount || 0, r.currency ?? baseCurrency, baseCurrency, rates),
      0
    );
    const billsSubtitle =
      dueCount > 0
        ? `${dueCount} due soon · ${activeBills.length} active (${maskOrFormat(billsTotal)})`
        : activeBills.length > 0
          ? `${activeBills.length} active ${activeBills.length === 1 ? 'bill' : 'bills'} · ${maskOrFormat(billsTotal)}`
          : 'Automate recurring bills & routines';

    // 4. Portfolio (only when enabled)
    const portfolioEnabled = activeModules.includes('investments');
    const portfolioTotal = holdings.reduce((sum, h) => {
      const value =
        h.entryMode === 'lump_sum'
          ? h.unitPrice || 0
          : (h.quantity || 0) * (h.unitPrice || 0);
      return sum + convertAmount(value, h.currency ?? baseCurrency, baseCurrency, rates);
    }, 0);
    const portfolioSubtitle =
      holdings.length > 0
        ? `${holdings.length} ${holdings.length === 1 ? 'position' : 'positions'} · ${maskOrFormat(portfolioTotal)}`
        : 'Track stocks, funds, crypto & assets';

    // 5. Owed to You
    const openReceivables = receivables.filter((r) => r.status === 'open');
    const openOwedTotal = openReceivables.reduce((sum, r) => {
      return sum + convertAmount(Math.max(0, r.amount || 0), r.currency ?? baseCurrency, baseCurrency, rates);
    }, 0);
    const receivablesSubtitle =
      openReceivables.length > 0
        ? `${openReceivables.length} open · ${maskOrFormat(openOwedTotal)} owed`
        : 'Track money people owe you';

    const list: PrimaryCardItem[] = [
      {
        key: 'budget',
        label: 'Budget',
        subtitle: budgetSubtitle,
        icon: SlidersHorizontal,
      },
      {
        key: 'goals',
        label: 'Goals',
        subtitle: goalsSubtitle,
        icon: Target,
      },
      {
        key: 'recurring',
        label: 'Bills & Routines',
        subtitle: billsSubtitle,
        icon: Repeat,
        badgeCount: dueCount > 0 ? dueCount : undefined,
        badgeTone: 'alert',
      },
    ];

    if (portfolioEnabled) {
      list.push({
        key: 'investments',
        label: 'Portfolio',
        subtitle: portfolioSubtitle,
        icon: TrendingUp,
      });
    }

    list.push({
      key: 'receivables',
      label: 'Owed to You',
      subtitle: receivablesSubtitle,
      icon: Banknote,
      badgeCount: openReceivables.length > 0 ? openReceivables.length : undefined,
      badgeTone: 'neutral',
    });

    return list;
  }, [
    categories,
    transactions,
    currentMonth,
    baseCurrency,
    rates,
    goals,
    recurringItems,
    profile?.paydaySchedule,
    activeModules,
    holdings,
    receivables,
    privacyMode,
  ]);

  const secondaryTools = useMemo<SecondaryToolItem[]>(() => {
    const items: SecondaryToolItem[] = [];

    if (activeModules.includes('credit_cards')) {
      items.push({
        key: 'credit_cards',
        label: 'Credit Cards',
        subtitle:
          creditCards.length > 0
            ? `${creditCards.length} ${creditCards.length === 1 ? 'card' : 'cards'}`
            : 'Limits & statements',
        icon: CreditCard,
      });
    }
    if (activeModules.includes('loans')) {
      const activeLoans = loans.filter((l) => (l.remainingBalance || 0) > 0);
      items.push({
        key: 'loans',
        label: 'Loans & OLA',
        subtitle:
          activeLoans.length > 0
            ? `${activeLoans.length} active`
            : 'Payoff tracker',
        icon: Landmark,
      });
    }
    if (activeModules.includes('insurance')) {
      items.push({
        key: 'insurance',
        label: 'Insurance',
        subtitle:
          insurancePolicies.length > 0
            ? `${insurancePolicies.length} ${insurancePolicies.length === 1 ? 'policy' : 'policies'}`
            : 'Policies & renewals',
        icon: ShieldCheck,
      });
    }

    items.push(
      {
        key: 'insights',
        label: 'Insights',
        subtitle: 'Trends & breakdowns',
        icon: BarChart3,
      },
      {
        key: 'categories',
        label: 'Categories',
        subtitle: `${categories.length} categories`,
        icon: Tag,
      },
      {
        key: 'settings',
        label: 'Settings',
        subtitle: 'Spaces, data & tour',
        icon: Settings,
      }
    );

    return items;
  }, [activeModules, creditCards.length, loans, insurancePolicies, categories.length]);

  return (
    <div data-more-hub-view className="space-y-5 pb-4 max-w-3xl mx-auto">
      {/* Page Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-[#111820] dark:text-[#F2F2F3]">
            More
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-[#6E6C7A] dark:text-[#9A9AA3]">
            Manage your budgets, goals, and tools
          </p>
        </div>
        <button
          type="button"
          data-more-customize-btn
          onClick={onOpenTrackMore}
          className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] px-3.5 text-xs font-semibold text-[#111820] dark:text-[#F2F2F3] hover:bg-[#F7F6FC] dark:hover:bg-[var(--surface-elevated)] transition-colors"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-brand-ink" />
          <span>Customize</span>
        </button>
      </div>

      {/* Primary Planning Cards */}
      <section aria-label="Planning" className="space-y-2.5">
        <p className="px-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#738291] dark:text-[#8E8F94]">
          Plan &amp; Track
        </p>
        <div className="space-y-2">
          {primaryCards.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                data-more-card={item.key}
                onPointerDown={() => onPrefetchTab(item.key)}
                onClick={() => onNavigate(item.key)}
                className="surface-card w-full min-h-[64px] rounded-2xl px-3.5 py-3 flex items-center justify-between gap-3 text-left transition-colors hover:bg-[#FAF9FE] dark:hover:bg-[var(--surface-elevated)]"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent dark:bg-white/[0.06] text-brand-ink">
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#111820] dark:text-[#F2F2F3] truncate">
                        {item.label}
                      </span>
                      {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                        <span
                          className={`inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1.5 text-[10px] font-bold tabular-nums leading-none ${
                            item.badgeTone === 'alert'
                              ? 'bg-[#DC3545] text-white'
                              : 'bg-accent text-brand-ink dark:bg-[#9B87F5]/20 dark:text-[#D6CBFF]'
                          }`}
                        >
                          {item.badgeCount}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[#6E6C7A] dark:text-[#9A9AA3] truncate tabular-nums">
                      {item.subtitle}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#94A3B8] dark:text-[#6E7078]" />
              </button>
            );
          })}
        </div>
      </section>

      {/* Secondary Tools Grid */}
      <section aria-label="Tools" className="space-y-2.5">
        <p className="px-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#738291] dark:text-[#8E8F94]">
          Tools
        </p>
        <div data-more-tools-grid className="grid grid-cols-2 gap-2.5">
          {secondaryTools.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.key}
                type="button"
                data-more-tool={tool.key}
                onPointerDown={() => onPrefetchTab(tool.key)}
                onClick={() => onNavigate(tool.key)}
                className="surface-card min-h-[76px] rounded-2xl p-3.5 flex flex-col justify-between gap-2 text-left transition-colors hover:bg-[#FAF9FE] dark:hover:bg-[var(--surface-elevated)] last:odd:col-span-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent dark:bg-white/[0.06] text-brand-ink">
                    <Icon className="h-4 w-4" />
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#94A3B8] dark:text-[#6E7078]" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#111820] dark:text-[#F2F2F3] truncate">
                    {tool.label}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#6E6C7A] dark:text-[#9A9AA3] truncate">
                    {tool.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Quick Theme Switcher */}
      <div className="pt-1">
        <button
          type="button"
          onClick={onToggleTheme}
          className="surface-card w-full min-h-[50px] rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors hover:bg-[#FAF9FE] dark:hover:bg-[var(--surface-elevated)]"
        >
          <span className="flex items-center gap-2.5 text-sm font-medium text-[#111820] dark:text-[#F2F2F3]">
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-brand-ink" />
            ) : (
              <Moon className="h-4 w-4 text-brand-ink" />
            )}
            <span>{theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
          </span>
          <span className="text-xs font-medium text-[#6E6C7A] dark:text-[#9A9AA3]">
            {theme === 'dark' ? 'Dark' : 'Light'}
          </span>
        </button>
      </div>
    </div>
  );
};
