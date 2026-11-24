import React, {useMemo, useState} from 'react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  EyeOff,
  Percent,
  Plus,
  Receipt,
  Repeat,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Zap,
} from 'lucide-react';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';
import {AnimatedCurrency, AnimatedPercent} from '../components/AnimatedNumber';
import {CategoryIcon} from '../components/CategoryIcon';
import {useFinance} from '../context/FinanceContext';
import {useToast} from '../context/ToastContext';
import {
  formatCurrency,
  formatFullTodayLabel,
  formatMonthLabel,
  formatPercent,
  formatRelativeDate,
  formatShortDate,
  getAvatarColorClass,
  getCurrentMonthKey,
  getGreeting,
  getInitials,
  getTodayISO,
  shiftMonthKey,
} from '../lib/format';
import {
  CATEGORY_COLOR_META,
  type NavTab,
  type Transaction,
  type TransactionType,
  getHoldingMarketValue,
} from '../types/finance';

interface OverviewViewProps {
  selectedMonth: string;
  onChangeMonth: (next: string) => void;
  onNavigate: (tab: NavTab) => void;
  onOpenAddTransaction: () => void;
  onOpenManualWithType?: (type: TransactionType) => void;
  onEditTransaction: (tx: Transaction) => void;
  onOpenAddHolding: () => void;
  onStartTour?: () => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  selectedMonth,
  onChangeMonth,
  onNavigate,
  onOpenAddTransaction,
  onOpenManualWithType,
  onEditTransaction,
  onStartTour,
}) => {
  const {
    user,
    profile,
    accounts,
    personalAccounts,
    pockets,
    categories,
    transactions,
    recurringItems,
    holdings,
    snapshots,
    creditCards,
    loans,
    forexPositions,
    togetherSpace,
    spaceMembers,
    currency,
    theme,
    privacyMode,
    togglePrivacyMode,
    convertToBase,
    markRecurringPaid,
    seedSampleData,
    updatePreferences,
  } = useFinance();
  const {showToast} = useToast();
  const prefersReducedMotion = useReducedMotion();

  const [seeding, setSeeding] = useState(false);
  const [payingBillId, setPayingBillId] = useState<string | null>(null);

  const isEmptyWorkspace =
    accounts.length === 0 &&
    holdings.length === 0 &&
    categories.length === 0 &&
    transactions.length === 0;
  const showOnboardingCard = isEmptyWorkspace && profile && !profile.onboardingComplete;

  const firstName = useMemo(() => {
    const raw = profile?.displayName || user?.displayName || 'there';
    return raw.trim().split(/\s+/)[0] || 'there';
  }, [profile?.displayName, user?.displayName]);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  // Combined Net Worth
  const {netWorth} = useMemo(() => {
    let assets = 0;
    let liabilities = 0;

    for (const acc of accounts) {
      const val = convertToBase(acc.balance, acc.currency);
      if (val >= 0) assets += val;
      else liabilities += Math.abs(val);
    }
    for (const p of pockets) {
      const parent = personalAccounts.find((a) => a.id === p.accountId);
      assets += convertToBase(p.balance, parent?.currency ?? currency);
    }
    for (const h of holdings) {
      const val = getHoldingMarketValue(h);
      if (h.assetClass === 'debt') liabilities += val;
      else assets += val;
    }
    for (const fx of forexPositions) {
      assets += convertToBase(fx.amount, fx.foreignCurrency);
    }
    for (const cc of creditCards) {
      liabilities += convertToBase(cc.statementBalance, cc.currency);
    }
    for (const ln of loans) {
      liabilities += convertToBase(ln.remainingBalance, ln.currency);
    }
    return {netWorth: assets - liabilities};
  }, [
    accounts,
    pockets,
    personalAccounts,
    currency,
    holdings,
    forexPositions,
    creditCards,
    loans,
    convertToBase,
  ]);

  // 6-month continuous cashflow-backed Net Worth sparkline (synced with PortfolioView)
  const trendData = useMemo(() => {
    const currentMonth = getCurrentMonthKey();
    const monthKeys: string[] = [];
    for (let i = 5; i >= 0; i--) {
      monthKeys.push(shiftMonthKey(currentMonth, -i));
    }

    const snapshotMap = new Map<string, number>();
    for (const snap of snapshots) {
      snapshotMap.set(snap.monthKey, snap.netWorth);
    }

    const monthlyCashflow = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type === 'transfer') continue;
      const amt = convertToBase(tx.amount, tx.currency ?? currency);
      const signed = tx.type === 'income' ? amt : -amt;
      monthlyCashflow.set(tx.monthKey, (monthlyCashflow.get(tx.monthKey) ?? 0) + signed);
    }

    const values = new Array<number>(monthKeys.length).fill(netWorth);
    values[monthKeys.length - 1] = netWorth;
    for (let i = monthKeys.length - 2; i >= 0; i--) {
      const mk = monthKeys[i];
      if (snapshotMap.has(mk)) {
        values[i] = snapshotMap.get(mk)!;
      } else {
        const nextMk = monthKeys[i + 1];
        values[i] = values[i + 1] - (monthlyCashflow.get(nextMk) ?? 0);
      }
    }

    return monthKeys.map((mk, idx) => ({
      month: formatMonthLabel(mk, true),
      netWorth: Math.round(values[idx] * 100) / 100,
    }));
  }, [snapshots, transactions, netWorth, convertToBase, currency]);

  const netWorthDelta = useMemo(() => {
    if (trendData.length < 2) return null;
    const first = trendData[0].netWorth;
    const last = trendData[trendData.length - 1].netWorth;
    const diff = last - first;
    if (Math.abs(diff) < 0.01 && snapshots.length < 2) return null;
    const pct = Math.abs(first) > 0.01 ? (diff / Math.abs(first)) * 100 : 0;
    return {diff, pct};
  }, [trendData, snapshots.length]);

  // This Month summary (transfers excluded)
  const monthSummary = useMemo(() => {
    let income = 0;
    let expenses = 0;
    for (const t of transactions) {
      if (t.monthKey !== selectedMonth || t.type === 'transfer') continue;
      const amt = convertToBase(t.amount, t.currency ?? currency);
      if (t.type === 'income') income += amt;
      else if (t.type === 'expense') expenses += amt;
    }
    const net = income - expenses;
    const savingsRate = income > 0 ? (net / income) * 100 : 0;
    return {income, expenses, net, savingsRate};
  }, [transactions, selectedMonth, convertToBase, currency]);

  const recentTransactions = useMemo(() => transactions.slice(0, 7), [transactions]);

  const currentMonthKey = getCurrentMonthKey();
  const todayISO = getTodayISO();

  const dueSoonBills = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() + 3);
    const cutoffISO = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(
      cutoff.getDate()
    ).padStart(2, '0')}`;
    return recurringItems
      .filter((item) => item.status === 'active' && item.nextDueDate <= cutoffISO)
      .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
  }, [recurringItems]);

  const handleMarkNextBillPaid = async () => {
    const firstBill = dueSoonBills[0];
    if (!firstBill || payingBillId) return;
    setPayingBillId(firstBill.id);
    try {
      await markRecurringPaid(firstBill);
      showToast(
        `${firstBill.type === 'income' ? 'Logged' : 'Marked paid'}: ${firstBill.title}`,
        {tone: 'success'}
      );
    } finally {
      setPayingBillId(null);
    }
  };

  const handleLoadSample = async () => {
    setSeeding(true);
    try {
      await seedSampleData();
      showToast('PH sample data loaded. Launch Interactive Tour anytime.', {tone: 'success'});
    } finally {
      setSeeding(false);
    }
  };

  const handleStartFresh = async () => {
    await updatePreferences({onboardingComplete: true});
  };

  const isPositiveNetWorthTrend = !netWorthDelta || netWorthDelta.diff >= 0;
  const chartStroke = isPositiveNetWorthTrend
    ? theme === 'dark'
      ? '#4ADEA8'
      : '#1F7A5A'
    : theme === 'dark'
      ? '#F87D8A'
      : '#C84050';
  const showMemberAvatar = spaceMembers.length > 1;
  const fmt = (val: number, opts?: {compact?: boolean; signed?: boolean}) =>
    formatCurrency(val, currency, {...opts, masked: privacyMode});

  return (
    <div className="space-y-6 pb-6">
      {/* Airy Greeting Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#111820] dark:text-[#F1F5F9]">
            {getGreeting()}, {firstName}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#738291] dark:text-[#6E7E8F]">
            {formatFullTodayLabel()}
            {togetherSpace ? ` · Active space: ${togetherSpace.name}` : ''}
          </p>
        </div>

        <button
          type="button"
          data-tour="privacy-toggle"
          onClick={() => {
            const nextHidden = !privacyMode;
            void togglePrivacyMode();
            showToast(nextHidden ? 'Balances hidden' : 'Balances visible');
          }}
          aria-label={privacyMode ? 'Show balances' : 'Hide balances'}
          title={privacyMode ? 'Show balances (H)' : 'Hide balances (H)'}
          className="hidden lg:flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl surface-card text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-white transition"
        >
          {privacyMode ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
        </button>
      </div>

      {/* Onboarding card for fresh workspaces */}
      {showOnboardingCard && (
        <section className="surface-hero rounded-[28px] p-6 sm:p-7">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#5B3FD1] dark:text-[#A78BFA]">
                <Sparkles className="h-4 w-4" />
                <span>Welcome to stakd</span>
              </div>
              <h2 className="mt-1.5 text-xl font-semibold text-[#111820] dark:text-[#F1F5F9]">
                Set up your personal wealth workspace
              </h2>
              <p className="mt-1.5 text-sm text-[#4E5D6C] dark:text-[#9AA8B6] leading-relaxed">
                Load sample Philippine accounts (GoTyme, SeaBank, GCash, Maya, Cash), recurring bills,
                goals, and categories to explore immediately, or start fresh.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={seeding}
                onClick={handleLoadSample}
                className="btn-primary min-h-[44px] rounded-2xl px-5 py-2.5 text-sm font-semibold disabled:opacity-60 transition whitespace-nowrap"
              >
                {seeding ? 'Loading Sample…' : 'Load PH Sample Data'}
              </button>
              {onStartTour && (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={onStartTour}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-2xl border border-[#5B3FD1]/25 dark:border-[#A78BFA]/30 bg-[#F3F0FF] dark:bg-[#221B3D] px-4 py-2.5 text-sm font-semibold text-[#5B3FD1] dark:text-[#A78BFA] hover:bg-[#E8E2FF] dark:hover:bg-[#2C234D] transition whitespace-nowrap"
                >
                  <Compass className="h-4 w-4" />
                  <span>Start Interactive Tour</span>
                </button>
              )}
              <button
                type="button"
                disabled={seeding}
                onClick={handleStartFresh}
                className="min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-white/70 dark:bg-[#0F0D18] px-5 py-2.5 text-sm font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition whitespace-nowrap"
              >
                Start Fresh
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 2-Card Hero Row: Spotlight Net Worth · 6M  +  This Month */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        {/* Left: Spotlight Hero Net Worth Sparkline */}
        <section className="lg:col-span-6 surface-hero rounded-[28px] p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#738291] dark:text-[#8A99A8]">
                Net Worth · 6M
              </span>
              <button
                type="button"
                onClick={() => onNavigate('portfolio')}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl px-1.5 text-xs font-medium text-[#5B3FD1] dark:text-[#A78BFA] hover:underline transition whitespace-nowrap"
              >
                View net worth
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="mt-1.5 font-mono text-3xl sm:text-[38px] leading-[1.12] font-semibold tracking-[-0.03em] tabular-nums text-[#111820] dark:text-[#F1F5F9] break-words">
              <AnimatedCurrency value={netWorth} currency={currency} masked={privacyMode} />
            </p>

            {netWorthDelta && !privacyMode && (
              <p
                className={`mt-2 inline-flex items-center gap-1.5 font-mono text-xs font-medium tabular-nums ${
                  netWorthDelta.diff >= 0
                    ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                    : 'text-[#C84050] dark:text-[#F87D8A]'
                }`}
              >
                {netWorthDelta.diff >= 0 ? (
                  <TrendingUp className="h-3.5 w-3.5" />
                ) : (
                  <TrendingDown className="h-3.5 w-3.5" />
                )}
                <span>{fmt(netWorthDelta.diff, {signed: true})}</span>
                <span className="opacity-85">({formatPercent(netWorthDelta.pct, true)})</span>
              </p>
            )}
          </div>

          <div className="mt-5 h-24 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{top: 6, right: 2, left: 2, bottom: 2}}>
                <defs>
                  <linearGradient id="homeNetWorthGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={chartStroke} stopOpacity={0.26} />
                    <stop offset="85%" stopColor={chartStroke} stopOpacity={0.02} />
                    <stop offset="100%" stopColor={chartStroke} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <Tooltip
                  cursor={{
                    stroke: theme === 'dark' ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,34,0.14)',
                    strokeWidth: 1,
                    strokeDasharray: '3 3',
                  }}
                  content={({active, payload, label}) => {
                    if (!active || !payload || payload.length === 0) return null;
                    return (
                      <div className="chart-tooltip rounded-2xl px-3 py-2">
                        <p className="text-[11px] font-medium text-[#738291] dark:text-[#8A99A8]">
                          {label}
                        </p>
                        <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                          {fmt(Number(payload[0]?.value ?? 0))}
                        </p>
                      </div>
                    );
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="netWorth"
                  stroke={chartStroke}
                  strokeWidth={2.4}
                  fill="url(#homeNetWorthGrad)"
                  activeDot={{
                    r: 4.5,
                    fill: chartStroke,
                    stroke: theme === 'dark' ? '#14121F' : '#FFFFFF',
                    strokeWidth: 2,
                  }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Right: This Month 4-Row Summary */}
        <section className="lg:col-span-6 surface-card rounded-[28px] p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-0.5 min-w-0">
              <button
                type="button"
                onClick={() => onChangeMonth(shiftMonthKey(selectedMonth, -1))}
                aria-label="Previous month"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[#738291] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] hover:text-[#111820] dark:hover:text-[#F1F5F9] transition"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="min-w-[82px] text-center overflow-hidden">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={selectedMonth}
                    initial={prefersReducedMotion ? false : {opacity: 0, y: 4}}
                    animate={{opacity: 1, y: 0}}
                    exit={prefersReducedMotion ? undefined : {opacity: 0, y: -4}}
                    transition={{duration: 0.16, ease: [0.16, 1, 0.3, 1]}}
                    className="inline-block px-1 text-xs font-semibold text-[#4E5D6C] dark:text-[#9AA8B6] whitespace-nowrap"
                  >
                    {formatMonthLabel(selectedMonth, true)}
                  </motion.span>
                </AnimatePresence>
              </div>
              <button
                type="button"
                onClick={() => onChangeMonth(shiftMonthKey(selectedMonth, 1))}
                aria-label="Next month"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[#738291] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] hover:text-[#111820] dark:hover:text-[#F1F5F9] transition"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              {selectedMonth !== currentMonthKey && (
                <button
                  type="button"
                  onClick={() => onChangeMonth(currentMonthKey)}
                  className="ml-1 min-h-[32px] rounded-xl bg-[#F3F0FF] dark:bg-[#221B3D] px-2.5 text-[11px] font-medium text-[#5B3FD1] dark:text-[#A78BFA] hover:opacity-90 transition"
                >
                  Today
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('insights')}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl px-1.5 text-xs font-medium text-[#5B3FD1] dark:text-[#A78BFA] hover:underline transition whitespace-nowrap shrink-0"
            >
              Insights
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-3 rounded-2xl px-2 py-2 hover:bg-[#F7F7FA]/80 dark:hover:bg-[#1C192B]/60 transition">
              <div className="flex items-center gap-3">
                <span className="icon-squircle flex h-8 w-8 items-center justify-center rounded-xl bg-[#E9F5F0] dark:bg-[#142D25] text-[#1F7A5A] dark:text-[#4ADEA8]">
                  <TrendingUp className="h-4 w-4" />
                </span>
                <span className="text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">Income</span>
              </div>
              <span className="font-mono text-sm sm:text-base font-semibold tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]">
                <AnimatedCurrency value={monthSummary.income} currency={currency} masked={privacyMode} />
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl px-2 py-2 hover:bg-[#F7F7FA]/80 dark:hover:bg-[#1C192B]/60 transition">
              <div className="flex items-center gap-3">
                <span className="icon-squircle flex h-8 w-8 items-center justify-center rounded-xl bg-[#FCEEEF] dark:bg-[#341A20] text-[#C84050] dark:text-[#F87D8A]">
                  <TrendingDown className="h-4 w-4" />
                </span>
                <span className="text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">Expenses</span>
              </div>
              <span className="font-mono text-sm sm:text-base font-semibold tabular-nums text-[#C84050] dark:text-[#F87D8A]">
                <AnimatedCurrency value={monthSummary.expenses} currency={currency} masked={privacyMode} />
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl px-2 py-2 hover:bg-[#F7F7FA]/80 dark:hover:bg-[#1C192B]/60 transition">
              <div className="flex items-center gap-3">
                <span className="icon-squircle flex h-8 w-8 items-center justify-center rounded-xl bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]">
                  <ArrowLeftRight className="h-4 w-4" />
                </span>
                <span className="text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">Net cash flow</span>
              </div>
              <span
                className={`font-mono text-sm sm:text-base font-semibold tabular-nums ${
                  monthSummary.net >= 0
                    ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                    : 'text-[#C84050] dark:text-[#F87D8A]'
                }`}
              >
                <AnimatedCurrency
                  value={monthSummary.net}
                  currency={currency}
                  signed
                  masked={privacyMode}
                />
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl px-2 py-2 hover:bg-[#F7F7FA]/80 dark:hover:bg-[#1C192B]/60 transition">
              <div className="flex items-center gap-3">
                <span className="icon-squircle flex h-8 w-8 items-center justify-center rounded-xl bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]">
                  <Percent className="h-3.5 w-3.5" />
                </span>
                <span className="text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">Savings rate</span>
              </div>
              <span className="font-mono text-sm sm:text-base font-semibold tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]">
                <AnimatedPercent
                  value={monthSummary.income > 0 ? monthSummary.savingsRate : 0}
                  masked={privacyMode}
                />
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Mobile 1-Tap Quick Actions (complements center + Quick Entry FAB) */}
      <div className="grid grid-cols-3 gap-2.5 sm:hidden">
        <button
          type="button"
          onClick={() =>
            onOpenManualWithType ? onOpenManualWithType('expense') : onOpenAddTransaction()
          }
          className="surface-card min-h-[48px] flex items-center justify-center gap-1.5 rounded-2xl px-2.5 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] transition"
        >
          <TrendingDown className="h-3.5 w-3.5 shrink-0 text-[#C84050] dark:text-[#F87D8A]" />
          <span>Expense</span>
        </button>
        <button
          type="button"
          onClick={() =>
            onOpenManualWithType ? onOpenManualWithType('income') : onOpenAddTransaction()
          }
          className="surface-card min-h-[48px] flex items-center justify-center gap-1.5 rounded-2xl px-2.5 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] transition"
        >
          <TrendingUp className="h-3.5 w-3.5 shrink-0 text-[#1F7A5A] dark:text-[#4ADEA8]" />
          <span>Income</span>
        </button>
        <button
          type="button"
          onClick={() =>
            onOpenManualWithType ? onOpenManualWithType('transfer') : onOpenAddTransaction()
          }
          className="surface-card min-h-[48px] flex items-center justify-center gap-1.5 rounded-2xl px-2.5 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] transition"
        >
          <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 text-[#2563A8] dark:text-[#75B4F8]" />
          <span>Transfer</span>
        </button>
      </div>

      {/* Desktop Sleek Quick Entry Trigger Bar */}
      <button
        type="button"
        onClick={onOpenAddTransaction}
        className="surface-card surface-interactive hidden sm:flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left group"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="icon-squircle flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FDF4E6] dark:bg-[#312412] text-[#B87318] dark:text-[#F0B95B]">
            <Zap className="h-4 w-4" />
          </span>
          <span className="truncate text-sm text-[#738291] dark:text-[#8A99A8] group-hover:text-[#111820] dark:group-hover:text-[#F1F5F9] transition">
            Quick Entry: try &ldquo;378 grab yesterday&rdquo; or &ldquo;5k transfer from GoTyme to Cash&rdquo;
          </span>
        </div>
        <kbd className="inline-flex shrink-0 items-center rounded-lg border border-[#E2E0EC] dark:border-[#262338] bg-[#F7F7FA] dark:bg-[#0F0D18] px-2 py-0.5 font-mono text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
          N
        </kbd>
      </button>

      {/* Compact Due-Soon Recurring Nudge (only shown when ≥1 bill is due within 3 days or overdue) */}
      {dueSoonBills.length > 0 && (() => {
        const nextBill = dueSoonBills[0];
        const isOverdue = nextBill.nextDueDate < todayISO;
        return (
          <div className="surface-card surface-interactive rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`icon-squircle flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  isOverdue
                    ? 'bg-[#FCEEEF] dark:bg-[#341A20] text-[#C84050] dark:text-[#F87D8A]'
                    : 'bg-[#FDF4E6] dark:bg-[#312412] text-[#B87318] dark:text-[#F0B95B]'
                }`}
              >
                <Repeat className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[#111820] dark:text-[#F1F5F9]">
                  {nextBill.title}{' '}
                  <span className="font-mono font-semibold tabular-nums text-[#4E5D6C] dark:text-[#9AA8B6]">
                    · {formatCurrency(nextBill.amount, nextBill.currency, {masked: privacyMode})}
                  </span>
                </p>
                <p className="text-xs text-[#738291] dark:text-[#6E7E8F] truncate">
                  <span className={isOverdue ? 'font-medium text-[#C84050] dark:text-[#F87D8A]' : ''}>
                    {isOverdue ? 'Overdue' : `Due ${formatShortDate(nextBill.nextDueDate)}`}
                  </span>
                  {dueSoonBills.length > 1
                    ? ` · +${dueSoonBills.length - 1} more due soon`
                    : ` · ${formatRelativeDate(nextBill.nextDueDate)}`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={payingBillId === nextBill.id}
                onClick={handleMarkNextBillPaid}
                className="flex-1 sm:flex-none inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#F3F0FF] dark:bg-[#221B3D] px-3 text-xs font-medium text-[#5B3FD1] dark:text-[#A78BFA] hover:bg-[#E8E2FF] dark:hover:bg-[#2D2452] disabled:opacity-50 transition whitespace-nowrap"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {payingBillId === nextBill.id
                  ? 'Logging…'
                  : nextBill.type === 'income'
                    ? 'Log Received'
                    : 'Mark Paid'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('recurring')}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-[#5B3FD1] dark:text-[#A78BFA] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition whitespace-nowrap"
              >
                All
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </div>
        );
      })()}

      {/* Recent Transactions (Inset Hairline List) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-semibold text-[#4E5D6C] dark:text-[#9AA8B6]">
            Recent Transactions
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('transactions')}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl px-1.5 text-xs font-medium text-[#5B3FD1] dark:text-[#A78BFA] hover:underline transition"
          >
            View all
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="surface-card rounded-[28px] overflow-hidden">
          {recentTransactions.length === 0 ? (
            <div className="py-12 px-6 text-center flex flex-col items-center">
              <span className="icon-squircle flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F1F0F6] dark:bg-[#0F0D18] text-[#738291] dark:text-[#8A99A8]">
                <Receipt className="h-5 w-5" />
              </span>
              <p className="mt-3.5 text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                No transactions logged yet
              </p>
              <p className="mt-1 max-w-xs text-xs text-[#738291] dark:text-[#6E7E8F] leading-relaxed">
                Record your first expense, paycheck, or transfer, or press <kbd className="font-mono">N</kbd> anytime.
              </p>
              <button
                type="button"
                onClick={onOpenAddTransaction}
                className="btn-primary mt-4 inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl px-4 text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5" />
                Log Transaction
              </button>
            </div>
          ) : (
            <div className="list-inset">
              {recentTransactions.map((tx) => {
                const cat = categoryMap.get(tx.categoryId);
                const tone = cat ? CATEGORY_COLOR_META[cat.color] : CATEGORY_COLOR_META.slate;
                const txCurr = tx.currency ?? currency;
                const isTransfer = tx.type === 'transfer';
                const isIncome = tx.type === 'income';
                const actorName =
                  tx.loggedByName || (user && tx.ownerId === user.uid ? firstName : 'Member');

                return (
                  <button
                    key={`${tx.scope ?? 'mine'}_${tx.id}`}
                    type="button"
                    onClick={() => onEditTransaction(tx)}
                    className="flex w-full min-h-[64px] items-center justify-between gap-3 px-4 sm:px-5 py-3.5 text-left hover:bg-[#F8F7FC] dark:hover:bg-[#1C192B] active:bg-[#F1F0F6] dark:active:bg-[#242038] transition"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`icon-squircle flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                          isTransfer
                            ? 'bg-[#EAF3FA] dark:bg-[#15283A] text-[#2563A8] dark:text-[#75B4F8]'
                            : isIncome
                              ? 'bg-[#E9F5F0] dark:bg-[#142D25] text-[#1F7A5A] dark:text-[#4ADEA8]'
                              : `${tone.bg} ${tone.text}`
                        }`}
                      >
                        {isTransfer ? (
                          <ArrowLeftRight className="h-4.5 w-4.5" />
                        ) : (
                          <CategoryIcon icon={cat?.icon ?? 'layers'} className="h-4.5 w-4.5" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#111820] dark:text-[#F1F5F9]">
                          {tx.merchant}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-[#738291] dark:text-[#6E7E8F]">
                          {isTransfer
                            ? `${tx.accountName || 'Account'} → ${tx.toAccountName || 'Account'}`
                            : [
                                tx.categoryName,
                                tx.accountName,
                                tx.scope === 'together' && togetherSpace ? togetherSpace.name : null,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p
                        className={`font-mono text-sm font-semibold tabular-nums ${
                          isIncome
                            ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                            : isTransfer
                              ? 'text-[#111820] dark:text-[#F1F5F9]'
                              : 'text-[#C84050] dark:text-[#F87D8A]'
                        }`}
                      >
                        {isIncome ? '+' : isTransfer ? '' : '−'}
                        {formatCurrency(tx.amount, txCurr, {masked: privacyMode})}
                      </p>
                      <div className="mt-1 flex items-center justify-end gap-1.5 text-[11px] text-[#738291] dark:text-[#6E7E8F]">
                        {showMemberAvatar && (
                          <span
                            title={actorName}
                            className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-semibold ${getAvatarColorClass(actorName)}`}
                          >
                            {getInitials(actorName)}
                          </span>
                        )}
                        <span>{formatRelativeDate(tx.date)}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
