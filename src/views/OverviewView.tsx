import React, {useMemo, useState} from 'react';
import {
  EChartsAreaChart,
  type ChartConfig,
} from '@/components/evilcharts/charts/echarts-area-chart';
import {
  ArrowLeftRight,
  ArrowRight,
  Banknote,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Copy,
  Eye,
  EyeOff,
  Gift,
  Percent,
  Plus,
  Receipt,
  Repeat,
  Scale,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Coins,
  Zap,
} from '../components/icons';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';
import {AccountLogo} from '../components/AccountLogo';
import {AnimatedCurrency, AnimatedPercent} from '../components/AnimatedNumber';
import {CategoryIcon} from '../components/CategoryIcon';
import {SheetModal} from '../components/SheetModal';
import {useFinance} from '../context/FinanceContext';
import {useToast} from '../context/ToastContext';
import {buildAxisTooltipOption, CHART_FONT_FAMILY} from '../lib/chartHelpers';
import {
  computeAccountReconciliation,
  computeCashbackSummary,
  computeSafeToSpend,
  formatPaydayScheduleLabel,
  isAccountLowBalance,
  isExcludedFromCashflow,
} from '../lib/financeMetrics';
import {isPaydayWindow} from '../lib/paydaySplit';
import {MOTION_EASINGS} from '../lib/fluidPhysics';
import {triggerHaptic} from '../lib/haptics';
import {
  formatCurrency,
  formatFullTodayLabel,
  formatMonthLabel,
  formatPercent,
  formatRelativeDate,
  formatShortDate,
  getAvatarColorClass,
  getCurrentMonthKey,
  getCurrentTimeHHMM,
  getGreeting,
  getInitials,
  getTodayISO,
  shiftMonthKey,
} from '../lib/format';
import {
  CATEGORY_COLOR_META,
  type Account,
  type CurrencyCode,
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
  onOpenTransfer?: (preset?: {
    toAccountId?: string;
    amount?: number;
    currency?: CurrencyCode;
  }) => void;
  onEditTransaction: (tx: Transaction) => void;
  onOpenAddHolding: () => void;
  onOpenPaydaySplit?: () => void;
  onStartTour?: () => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  selectedMonth,
  onChangeMonth,
  onNavigate,
  onOpenAddTransaction,
  onOpenManualWithType,
  onOpenTransfer,
  onEditTransaction,
  onOpenPaydaySplit,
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
    receivables,
    forexPositions,
    togetherSpace,
    spaceMembers,
    currency,
    theme,
    privacyMode,
    paydaySchedule,
    togglePrivacyMode,
    convertToBase,
    markRecurringPaid,
    saveTransaction,
    deleteTransaction,
    reconcileAccountBalance,
    seedSampleData,
    updatePreferences,
  } = useFinance();
  const {showToast} = useToast();
  const prefersReducedMotion = useReducedMotion();

  const [seeding, setSeeding] = useState(false);
  const [payingBillId, setPayingBillId] = useState<string | null>(null);
  const [duplicatingTxId, setDuplicatingTxId] = useState<string | null>(null);
  const [safeToSpendOpen, setSafeToSpendOpen] = useState(false);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [checkInAccountId, setCheckInAccountId] = useState('');
  const [checkInActualInput, setCheckInActualInput] = useState('');
  const [checkInNote, setCheckInNote] = useState('');
  const [savingCheckIn, setSavingCheckIn] = useState(false);

  const selectedCheckInAccount = useMemo(
    () => personalAccounts.find((a) => a.id === checkInAccountId) ?? personalAccounts[0] ?? null,
    [personalAccounts, checkInAccountId]
  );

  const checkInPocketsTotal = useMemo(() => {
    if (!selectedCheckInAccount || selectedCheckInAccount.scope === 'together') return 0;
    return pockets
      .filter((p) => p.accountId === selectedCheckInAccount.id)
      .reduce((sum, p) => sum + p.balance, 0);
  }, [selectedCheckInAccount, pockets]);

  const parsedCheckInActual = parseFloat(checkInActualInput);
  const checkInPreview = useMemo(() => {
    if (!selectedCheckInAccount || !Number.isFinite(parsedCheckInActual)) return null;
    return computeAccountReconciliation({
      spendableBalance: selectedCheckInAccount.balance,
      pocketsTotal: checkInPocketsTotal,
      actualTotal: parsedCheckInActual,
    });
  }, [selectedCheckInAccount, checkInPocketsTotal, parsedCheckInActual]);

  const selectCheckInAccount = (account: Account) => {
    triggerHaptic('selection');
    const accPockets =
      account.scope !== 'together'
        ? pockets
            .filter((p) => p.accountId === account.id)
            .reduce((sum, p) => sum + p.balance, 0)
        : 0;
    const recorded = Math.round((account.balance + accPockets) * 100) / 100;
    setCheckInAccountId(account.id);
    setCheckInActualInput(String(recorded));
  };

  const openCheckInModal = (account?: Account) => {
    const target = account ?? personalAccounts[0];
    if (!target) return;
    triggerHaptic('selection');
    const accPockets =
      target.scope !== 'together'
        ? pockets
            .filter((p) => p.accountId === target.id)
            .reduce((sum, p) => sum + p.balance, 0)
        : 0;
    const recorded = Math.round((target.balance + accPockets) * 100) / 100;
    setCheckInAccountId(target.id);
    setCheckInActualInput(String(recorded));
    setCheckInNote('');
    setCheckInOpen(true);
  };

  const handleSaveCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCheckInAccount || !Number.isFinite(parsedCheckInActual) || savingCheckIn) return;
    if (!checkInPreview || Math.abs(checkInPreview.delta) < 0.005) {
      showToast(`${selectedCheckInAccount.name} is already up to date.`, {tone: 'default'});
      setCheckInOpen(false);
      return;
    }
    setSavingCheckIn(true);
    try {
      const {delta} = await reconcileAccountBalance(
        selectedCheckInAccount,
        parsedCheckInActual,
        checkInNote.trim() || undefined
      );
      triggerHaptic('success');
      showToast(
        `Updated ${selectedCheckInAccount.name} (${delta > 0 ? '+' : '−'}${formatCurrency(
          Math.abs(delta),
          selectedCheckInAccount.currency
        )}).`,
        {tone: 'success'}
      );
      setCheckInOpen(false);
    } finally {
      setSavingCheckIn(false);
    }
  };

  const handleLogAgain = async (e: React.MouseEvent, tx: Transaction) => {
    e.stopPropagation();
    if (duplicatingTxId) return;
    setDuplicatingTxId(tx.id);
    try {
      const created = await saveTransaction({
        type: tx.type,
        amount: tx.amount,
        categoryId: tx.categoryId,
        categoryName: tx.categoryName,
        merchant: tx.merchant,
        note: tx.note,
        date: getTodayISO(),
        time: getCurrentTimeHHMM(),
        accountId: tx.accountId,
        accountName: tx.accountName,
        toAccountId: tx.toAccountId,
        toAccountName: tx.toAccountName,
        toAmount: tx.toAmount,
        toCurrency: tx.toCurrency,
        transferFee: tx.transferFee,
        fee: tx.fee,
        cashback: tx.cashback,
        cashbackAccountId: tx.cashbackAccountId,
        cashbackAccountName: tx.cashbackAccountName,
        currency: tx.currency,
        tags: tx.tags,
        scope: tx.scope,
      });
      triggerHaptic('success');
      showToast(`Logged ${tx.merchant} again for today.`, {
        tone: 'success',
        actionLabel: created ? 'Undo' : undefined,
        onAction: created
          ? async () => {
              await deleteTransaction(created);
              showToast(`Removed ${tx.merchant}.`, {tone: 'default'});
            }
          : undefined,
      });
    } finally {
      setDuplicatingTxId(null);
    }
  };

  const isEmptyWorkspace =
    accounts.length === 0 &&
    holdings.length === 0 &&
    categories.length === 0 &&
    transactions.length === 0;
  const showOnboardingCard = isEmptyWorkspace && profile && !profile.onboardingComplete;

  const firstName = useMemo(() => {
    if (profile?.nameConfirmed === false) return 'there';
    const raw = profile?.displayName || '';
    return raw.trim().split(/\s+/)[0] || 'there';
  }, [profile?.displayName, profile?.nameConfirmed]);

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
      if (isExcludedFromCashflow(tx)) continue;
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

  // This Month summary (transfers and reconciliation adjustments excluded)
  const monthSummary = useMemo(() => {
    let income = 0;
    let expenses = 0;
    for (const t of transactions) {
      if (t.monthKey !== selectedMonth || isExcludedFromCashflow(t)) continue;
      const amt = convertToBase(t.amount, t.currency ?? currency);
      if (t.type === 'income') income += amt;
      else if (t.type === 'expense') expenses += amt;
    }
    const net = income - expenses;
    const savingsRate = income > 0 ? (net / income) * 100 : 0;
    const cashback = computeCashbackSummary(transactions, convertToBase, currency, selectedMonth);
    return {income, expenses, net, savingsRate, cashback};
  }, [transactions, selectedMonth, convertToBase, currency]);

  const openReceivablesSummary = useMemo(() => {
    const open = receivables.filter((r) => r.status === 'open');
    const total = open.reduce((sum, r) => sum + convertToBase(r.amount, r.currency), 0);
    return {count: open.length, total: Math.round(total * 100) / 100};
  }, [receivables, convertToBase]);

  const recentTransactions = useMemo(() => transactions.slice(0, 7), [transactions]);

  const currentMonthKey = getCurrentMonthKey();
  const todayISO = getTodayISO();

  const safeToSpend = useMemo(
    () =>
      computeSafeToSpend({
        accounts,
        holdings,
        recurringItems,
        todayISO,
        schedule: paydaySchedule,
        convertToBase,
        baseCurrency: currency,
      }),
    [accounts, holdings, recurringItems, todayISO, paydaySchedule, convertToBase, currency]
  );

  const showPaydayNudge = useMemo(
    () =>
      Boolean(onOpenPaydaySplit) &&
      isPaydayWindow(todayISO, paydaySchedule, profile?.paydaySplitPlan?.lastSplitDate),
    [onOpenPaydaySplit, todayISO, paydaySchedule, profile?.paydaySplitPlan?.lastSplitDate]
  );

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

  const lowBalanceAccounts = useMemo(
    () =>
      accounts.filter(
        (acc) => (!user || acc.ownerId === user.uid) && isAccountLowBalance(acc)
      ),
    [accounts, user]
  );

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
  const isDark = theme === 'dark';
  const sparklineConfig = useMemo<ChartConfig>(
    () => ({
      netWorth: {
        label: 'Net Worth',
        colors: isPositiveNetWorthTrend
          ? {light: ['#1F7A5A'], dark: ['#4ADEA8']}
          : {light: ['#C84050'], dark: ['#F87D8A']},
      },
    }),
    [isPositiveNetWorthTrend],
  );
  const sparklineChartOptions = useMemo(
    () => ({
      textStyle: {fontFamily: CHART_FONT_FAMILY},
      grid: {left: 4, right: 4, top: 8, bottom: 4},
      yAxis: {type: 'value', show: false, scale: true},
      tooltip: buildAxisTooltipOption({
        isDark,
        colorMap: {
          netWorth: isPositiveNetWorthTrend
            ? isDark
              ? '#4ADEA8'
              : '#1F7A5A'
            : isDark
              ? '#F87D8A'
              : '#C84050',
        },
        formatValue: (val) => formatCurrency(val, currency, {masked: privacyMode}),
      }),
    }),
    [isDark, isPositiveNetWorthTrend, currency, privacyMode],
  );
  const showMemberAvatar = spaceMembers.length > 1;
  const fmt = (val: number, opts?: {compact?: boolean; signed?: boolean}) =>
    formatCurrency(val, currency, {...opts, masked: privacyMode});

  return (
    <div className="space-y-3.5 sm:space-y-6 pb-4 sm:pb-6">
      {/* Compact Mobile / Airy Desktop Greeting Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-3xl font-semibold tracking-tight text-[#111820] dark:text-[#F1F5F9]">
            {getGreeting()}, {firstName}
          </h1>
          <p className="mt-0.5 sm:mt-1 text-xs sm:text-sm text-[#738291] dark:text-[#6E7E8F]">
            {formatFullTodayLabel()}
            {togetherSpace ? ` · Active space: ${togetherSpace.name}` : ''}
          </p>
        </div>

        <button
          type="button"
          data-tour="privacy-toggle"
          onClick={() => {
            triggerHaptic('selection');
            void togglePrivacyMode();
          }}
          aria-label={privacyMode ? 'Show balances' : 'Hide balances'}
          title={privacyMode ? 'Show balances (H)' : 'Hide balances (H)'}
          className="hidden lg:flex h-9 w-9 shrink-0 items-center justify-center rounded-xl surface-card text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-white transition"
        >
          {privacyMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>

      {/* Onboarding card for fresh workspaces */}
      <AnimatePresence initial={false}>
        {showOnboardingCard && (
          <motion.div
            key="onboarding-hero-card"
            initial={prefersReducedMotion ? {opacity: 0} : {opacity: 0, y: -6, scale: 0.98}}
            animate={prefersReducedMotion ? {opacity: 1} : {opacity: 1, y: 0, scale: 1}}
            exit={prefersReducedMotion ? {opacity: 0} : {opacity: 0, height: 0}}
            transition={{
              duration: prefersReducedMotion ? 0.16 : 0.22,
              ease: MOTION_EASINGS.easeOut,
            }}
            className="overflow-hidden"
          >
            <section className="surface-hero rounded-[28px] p-6 sm:p-7">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                <div className="max-w-xl">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-brand-ink">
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
                      className="min-h-[44px] inline-flex items-center gap-2 rounded-2xl border border-brand-ink/25 bg-[#E6E6FA] dark:bg-[#21203B] px-4 py-2.5 text-sm font-semibold text-brand-ink hover:bg-[#DCDCF7] dark:hover:bg-[#2B2A4D] transition whitespace-nowrap"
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
          </motion.div>
        )}
      </AnimatePresence>

      {/* Safe-to-Spend Top Card with Tap-to-Expand Math */}
      <section className="surface-card rounded-2xl sm:rounded-[28px] p-3.5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection');
              setSafeToSpendOpen((v) => !v);
            }}
            aria-expanded={safeToSpendOpen}
            className="min-w-0 flex-1 text-left"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-[#738291] dark:text-[#8A99A8]">
                Safe to Spend
              </span>
              <span className="rounded-full bg-[#E6E6FA]/80 dark:bg-[#21203B] px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-brand-ink">
                Until {formatShortDate(safeToSpend.nextPaydayISO)} · {safeToSpend.daysUntilPayday}d
              </span>
              {safeToSpend.safeToSpend < 0 && (
                <span className="rounded-full bg-[#FCEEEF] dark:bg-[#32171D] px-2 py-0.5 text-[11px] font-semibold text-[#C84050] dark:text-[#F87D8A]">
                  Shortfall
                </span>
              )}
            </div>

            <p
              className={`mt-1.5 text-[clamp(1.65rem,7vw,2.25rem)] sm:text-[34px] leading-[1.12] font-semibold tracking-[-0.03em] tabular-nums break-words ${
                safeToSpend.safeToSpend < 0
                  ? 'text-[#C84050] dark:text-[#F87D8A]'
                  : 'text-[#111820] dark:text-[#F1F5F9]'
              }`}
            >
              <AnimatedCurrency value={safeToSpend.safeToSpend} currency={currency} masked={privacyMode} />
            </p>

            <p className="mt-1 text-xs tabular-nums text-[#4E5D6C] dark:text-[#9AA8B6]">
              Cash &amp; banks {fmt(safeToSpend.liquidTotal)} − {safeToSpend.upcomingBills.length} scheduled{' '}
              {safeToSpend.upcomingBills.length === 1 ? 'bill' : 'bills'} {fmt(safeToSpend.billsTotal)}
            </p>
          </button>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
            {personalAccounts.length > 0 && (
              <button
                type="button"
                onClick={() => openCheckInModal()}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3 text-xs font-medium text-[#111820] dark:text-[#F1F5F9] hover:border-brand-ink transition whitespace-nowrap"
              >
                <Scale className="h-3.5 w-3.5 text-brand-ink" />
                <span>Check balance</span>
              </button>
            )}

            {onOpenPaydaySplit && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  onOpenPaydaySplit();
                }}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-[#D4D2F0] dark:border-[#34315A] bg-[#E6E6FA]/60 dark:bg-[#21203B] px-3 text-xs font-semibold text-brand-ink hover:bg-[#E6E6FA] dark:hover:bg-[#2B284C] transition whitespace-nowrap"
              >
                <Coins className="h-3.5 w-3.5" />
                <span>Split Payday</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setSafeToSpendOpen((v) => !v);
              }}
              aria-expanded={safeToSpendOpen}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3 text-xs font-medium text-brand-ink whitespace-nowrap"
            >
              <span className="btn-label-stack">
                <span data-hidden={safeToSpendOpen ? 'true' : undefined}>See math</span>
                <span data-hidden={!safeToSpendOpen ? 'true' : undefined}>Hide math</span>
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  safeToSpendOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>
        </div>

        {showPaydayNudge && onOpenPaydaySplit && (
          <div className="mt-3 rounded-2xl border border-[#D4D2F0]/80 dark:border-[#34315A] bg-[#F4F3FC] dark:bg-[#191730] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 text-xs text-[#111820] dark:text-[#F1F5F9]">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-brand-ink" />
              <span className="truncate font-medium">
                Payday window: split your cutoff in 30 seconds.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                onOpenPaydaySplit();
              }}
              className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-lg bg-[#FFFFFF] dark:bg-[#252242] px-2.5 text-xs font-semibold text-brand-ink hover:opacity-90 transition whitespace-nowrap"
            >
              Split now
            </button>
          </div>
        )}

        <AnimatePresence initial={false}>
          {safeToSpendOpen && (
            <motion.div
              key="safe-to-spend-breakdown"
              initial={prefersReducedMotion ? {opacity: 0} : {opacity: 0, height: 0}}
              animate={prefersReducedMotion ? {opacity: 1} : {opacity: 1, height: 'auto'}}
              exit={prefersReducedMotion ? {opacity: 0} : {opacity: 0, height: 0}}
              transition={{
                duration: prefersReducedMotion ? 0.14 : 0.22,
                ease: MOTION_EASINGS.easeOut,
              }}
              className="overflow-hidden"
            >
              <div className="pt-4 mt-4 border-t border-[#111820]/[0.06] dark:border-white/[0.06] space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Cash & Banks Sources */}
                  <div className="rounded-2xl surface-recessed p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                        Cash &amp; Banks
                      </span>
                      <span className="text-xs font-semibold tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]">
                        +{fmt(safeToSpend.liquidTotal)}
                      </span>
                    </div>
                    {safeToSpend.liquidSources.length === 0 ? (
                      <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">
                        Add a bank, e-wallet, or cash account to see spendable money.
                      </p>
                    ) : (
                      <div className="space-y-1">
                        {safeToSpend.liquidSources.map((src) => {
                          const matchingAccount = src.id.startsWith('acc_')
                            ? personalAccounts.find((a) => `acc_${a.id}` === src.id)
                            : undefined;
                          if (matchingAccount) {
                            return (
                              <button
                                key={src.id}
                                type="button"
                                onClick={() => openCheckInModal(matchingAccount)}
                                className="flex w-full items-center justify-between gap-3 rounded-lg px-1.5 py-1 text-left text-xs hover:bg-white/75 dark:hover:bg-[#1C192B] transition"
                              >
                                <span className="truncate text-[#4E5D6C] dark:text-[#9AA8B6]">
                                  {src.name}
                                </span>
                                <span className="inline-flex shrink-0 items-center gap-2">
                                  <span className="font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                                    {fmt(src.amountBase)}
                                  </span>
                                  <span className="rounded-md bg-[#E6E6FA]/80 dark:bg-[#21203B] px-1.5 py-0.5 text-[10px] font-medium text-brand-ink">
                                    Update
                                  </span>
                                </span>
                              </button>
                            );
                          }
                          return (
                            <div
                              key={src.id}
                              className="flex items-center justify-between gap-3 px-1.5 py-1 text-xs"
                            >
                              <span className="truncate text-[#4E5D6C] dark:text-[#9AA8B6]">
                                {src.name}
                              </span>
                              <span className="shrink-0 font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                                {fmt(src.amountBase)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Scheduled Bills due on or before next payday */}
                  <div className="rounded-2xl surface-recessed p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                        Bills due by {formatShortDate(safeToSpend.nextPaydayISO)}
                      </span>
                      <span className="text-xs font-semibold tabular-nums text-[#C84050] dark:text-[#F87D8A]">
                        −{fmt(safeToSpend.billsTotal)}
                      </span>
                    </div>
                    {safeToSpend.upcomingBills.length === 0 ? (
                      <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">
                        No unpaid bills scheduled before your next payday.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {safeToSpend.upcomingBills.map((bill) => (
                          <div
                            key={bill.id}
                            className="flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="truncate text-[#4E5D6C] dark:text-[#9AA8B6]">
                                {bill.title}
                              </span>
                              {bill.isOverdue ? (
                                <span className="shrink-0 rounded-md bg-[#FCEEEF] dark:bg-[#32171D] px-1.5 py-0.5 text-[10px] font-medium text-[#C84050] dark:text-[#F87D8A]">
                                  Overdue
                                </span>
                              ) : (
                                <span className="shrink-0 text-[11px] tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                                  · {formatShortDate(bill.dueDate)}
                                </span>
                              )}
                            </div>
                            <span className="shrink-0 font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                              −{fmt(bill.amountBase)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#738291] dark:text-[#6E7E8F]">
                  <span>Payday schedule: {formatPaydayScheduleLabel(paydaySchedule)}</span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onNavigate('settings')}
                      className="font-medium text-brand-ink hover:underline"
                    >
                      Edit payday →
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('recurring')}
                      className="font-medium text-brand-ink hover:underline"
                    >
                      Manage bills →
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* 2-Card Hero Row: Spotlight Net Worth · 6M  +  This Month */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-5 items-stretch">
        {/* Left: Spotlight Hero Net Worth Sparkline */}
        <section className="lg:col-span-6 surface-hero rounded-2xl sm:rounded-[28px] p-3.5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-[#738291] dark:text-[#8A99A8]">
                  Net Worth · 6M
                </span>
                <button
                  type="button"
                  data-tour="mobile-privacy-toggle"
                  onClick={() => {
                    triggerHaptic('selection');
                    void togglePrivacyMode();
                  }}
                  aria-label={privacyMode ? 'Show balances' : 'Hide balances'}
                  className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#EFEBFD] dark:bg-[#231B42] text-brand-ink transition"
                >
                  {privacyMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('portfolio')}
                className="inline-flex min-h-[30px] sm:min-h-[36px] items-center gap-1 rounded-xl px-1.5 text-xs font-medium text-brand-ink hover:underline transition whitespace-nowrap"
              >
                View net worth
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="mt-1 sm:mt-1.5 text-[clamp(1.45rem,6.2vw,2.25rem)] sm:text-[36px] leading-[1.12] font-semibold tracking-[-0.03em] tabular-nums text-[#111820] dark:text-[#F1F5F9] break-words">
              <AnimatedCurrency value={netWorth} currency={currency} masked={privacyMode} />
            </p>

            {/* Next Upcoming Bill & Income Mini Glance */}
            {(() => {
              const activeRec = recurringItems
                .filter((r) => r.status === 'active')
                .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
              const nextExp = activeRec.find((r) => r.type === 'expense');
              const nextInc = activeRec.find((r) => r.type === 'income');
              if (!nextExp && !nextInc) return null;
              return (
                <div className="mt-2.5 grid grid-cols-2 gap-2 pt-2.5 border-t border-[#15102A]/[0.06] dark:border-white/[0.07]">
                  <button
                    type="button"
                    onClick={() => onNavigate('recurring')}
                    className="text-left min-w-0"
                  >
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#8A99A8]">
                      Next Bill
                    </span>
                    <span className="block truncate text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                      {nextExp
                        ? `${nextExp.title} · ${formatShortDate(nextExp.nextDueDate)}`
                        : 'None'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('recurring')}
                    className="text-left min-w-0"
                  >
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#8A99A8]">
                      Next Income
                    </span>
                    <span className="block truncate text-xs font-semibold text-[#1F7A5A] dark:text-[#4ADEA8]">
                      {nextInc
                        ? `${nextInc.title} · ${formatShortDate(nextInc.nextDueDate)}`
                        : 'None'}
                    </span>
                  </button>
                </div>
              );
            })()}

            {netWorthDelta && !privacyMode && (
              <p
                className={`mt-1.5 sm:mt-2 inline-flex items-center gap-1.5 text-xs font-medium tabular-nums ${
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

            {openReceivablesSummary.count > 0 && (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('receivables')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#E9F7F1] dark:bg-[#132E24] px-2.5 py-1 text-[11px] font-semibold text-[#1F7A5A] dark:text-[#4ADEA8] hover:opacity-90 transition"
                >
                  <Banknote className="h-3.5 w-3.5 shrink-0" />
                  <span className="tabular-nums">
                    Owed to you: {fmt(openReceivablesSummary.total)} ({openReceivablesSummary.count})
                  </span>
                  <ArrowRight className="h-3 w-3 shrink-0" />
                </button>
              </div>
            )}
          </div>

          <div className="mt-3 h-16 sm:mt-5 sm:h-24 w-full">
            <EChartsAreaChart
              data={trendData}
              config={sparklineConfig}
              xDataKey="month"
              curveType="monotone"
              animation={!prefersReducedMotion}
              className="h-full w-full"
              chartOptions={sparklineChartOptions}
            >
              <EChartsAreaChart.Area dataKey="netWorth" variant="gradient" strokeWidth={2.4}>
                <EChartsAreaChart.ActiveDot variant="border" />
              </EChartsAreaChart.Area>
              <EChartsAreaChart.Tooltip variant="frosted-glass" roundness="xl" />
            </EChartsAreaChart>
          </div>
        </section>

        {/* Right: This Month 4-Row Summary */}
        <section className="lg:col-span-6 surface-card rounded-[24px] sm:rounded-[28px] p-4 sm:p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-2 sm:mb-3">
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
                <span className="inline-block px-1 text-xs font-semibold text-[#4E5D6C] dark:text-[#9AA8B6] whitespace-nowrap">
                  {formatMonthLabel(selectedMonth, true)}
                </span>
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
                  className="ml-1 min-h-[32px] rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] px-2.5 text-[11px] font-medium text-brand-ink hover:opacity-90 transition"
                >
                  Today
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('insights')}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl px-1.5 text-xs font-medium text-brand-ink hover:underline transition whitespace-nowrap shrink-0"
            >
              Insights
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-0.5 sm:space-y-1.5">
            <div className="flex items-center justify-between gap-3 rounded-2xl px-2 py-1.5 sm:py-2 hover:bg-[#F7F7FA]/80 dark:hover:bg-[#1C192B]/60 transition">
              <div className="flex items-center gap-3">
                <span className="icon-squircle flex h-8 w-8 items-center justify-center rounded-xl bg-[#E9F5F0] dark:bg-[#142D25] text-[#1F7A5A] dark:text-[#4ADEA8]">
                  <TrendingUp className="h-4 w-4" weight="duotone" />
                </span>
                <span className="text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">Income</span>
              </div>
              <span className="shrink-0 text-sm sm:text-base font-semibold tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]">
                <AnimatedCurrency value={monthSummary.income} currency={currency} masked={privacyMode} />
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl px-2 py-2 hover:bg-[#F7F7FA]/80 dark:hover:bg-[#1C192B]/60 transition">
              <div className="flex items-center gap-3">
                <span className="icon-squircle flex h-8 w-8 items-center justify-center rounded-xl bg-[#FCEEEF] dark:bg-[#341A20] text-[#C84050] dark:text-[#F87D8A]">
                  <TrendingDown className="h-4 w-4" weight="duotone" />
                </span>
                <span className="text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">Expenses</span>
              </div>
              <span className="shrink-0 text-sm sm:text-base font-semibold tabular-nums text-[#C84050] dark:text-[#F87D8A]">
                <AnimatedCurrency value={monthSummary.expenses} currency={currency} masked={privacyMode} />
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl px-2 py-2 hover:bg-[#F7F7FA]/80 dark:hover:bg-[#1C192B]/60 transition">
              <div className="flex items-center gap-3">
                <span className="icon-squircle flex h-8 w-8 items-center justify-center rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
                  <ArrowLeftRight className="h-4 w-4" weight="duotone" />
                </span>
                <span className="text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">Net cash flow</span>
              </div>
              <span
                className={`shrink-0 text-sm sm:text-base font-semibold tabular-nums ${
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
                <span className="icon-squircle flex h-8 w-8 items-center justify-center rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
                  <Percent className="h-3.5 w-3.5" weight="duotone" />
                </span>
                <span className="text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">Savings rate</span>
              </div>
              <span className="shrink-0 text-sm sm:text-base font-semibold tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]">
                <AnimatedPercent
                  value={monthSummary.income > 0 ? monthSummary.savingsRate : 0}
                  masked={privacyMode}
                />
              </span>
            </div>

            {monthSummary.cashback.total > 0 && (
              <div className="flex items-center justify-between gap-3 rounded-2xl px-2 py-2 hover:bg-[#F7F7FA]/80 dark:hover:bg-[#1C192B]/60 transition">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="icon-squircle flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#E9F5F0] dark:bg-[#142D25] text-[#1F7A5A] dark:text-[#4ADEA8]">
                    <Gift className="h-4 w-4" weight="duotone" />
                  </span>
                  <div className="min-w-0">
                    <span className="block text-sm text-[#4E5D6C] dark:text-[#9AA8B6] leading-tight">
                      Cashback earned
                    </span>
                    <span className="block text-[11px] text-[#738291] dark:text-[#7D8C9C]">
                      {monthSummary.cashback.count}{' '}
                      {monthSummary.cashback.count === 1 ? 'rebate' : 'rebates'} this month
                    </span>
                  </div>
                </div>
                <span className="shrink-0 text-sm sm:text-base font-semibold tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]">
                  <AnimatedCurrency
                    value={monthSummary.cashback.total}
                    currency={currency}
                    signed
                    masked={privacyMode}
                  />
                </span>
              </div>
            )}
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
          <span className="icon-squircle flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="truncate text-sm text-[#738291] dark:text-[#8A99A8] group-hover:text-[#111820] dark:group-hover:text-[#F1F5F9] transition">
            New Entry: try &ldquo;245 coffee gotyme&rdquo;, &ldquo;145+85 lunch&rdquo;, or &ldquo;3k transfer bpi to gotyme&rdquo;
          </span>
        </div>
        <kbd className="desktop-kbd-only shrink-0 items-center rounded-lg border border-[#E2E0EC] dark:border-[#262338] bg-[#F7F7FA] dark:bg-[#0F0D18] px-2 py-0.5 font-mono text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
          N
        </kbd>
      </button>

      {/* Compact Low-Balance Reminder Nudge (only shown when ≥1 owned card/wallet hits threshold) */}
      {lowBalanceAccounts.length > 0 && (() => {
        const firstLow = lowBalanceAccounts[0];
        return (
          <div className="surface-card surface-interactive rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="icon-squircle flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDF4E6] dark:bg-[#312412] text-[#B87318] dark:text-[#F0B95B]">
                <Zap className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[#111820] dark:text-[#F1F5F9]">
                  {firstLow.name} is low (
                  <span className="tabular-nums">
                    {formatCurrency(firstLow.balance, firstLow.currency, {masked: privacyMode})}
                  </span>{' '}
                  left)
                </p>
                <p className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6] tabular-nums">
                  Alert set at{' '}
                  {formatCurrency(firstLow.lowBalanceThreshold ?? 0, firstLow.currency, {
                    masked: privacyMode,
                  })}
                  {lowBalanceAccounts.length > 1
                    ? ` · +${lowBalanceAccounts.length - 1} more low`
                    : ''}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              {onOpenTransfer && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenTransfer({
                      toAccountId: firstLow.id,
                      currency: firstLow.currency,
                    })
                  }
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-brand-ink/25 bg-[#E6E6FA]/75 dark:bg-[#21203B] px-3 text-xs font-semibold text-brand-ink hover:bg-[#DCDCF7] dark:hover:bg-[#2B2A4D] transition whitespace-nowrap"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  <span>Top up</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('accounts')}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9] transition whitespace-nowrap"
              >
                Wallets →
              </button>
            </div>
          </div>
        );
      })()}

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
                <div className="flex items-baseline gap-1.5 min-w-0">
                  <p
                    dir="auto"
                    title={nextBill.title}
                    className="truncate text-sm font-medium text-[#111820] dark:text-[#F1F5F9]"
                  >
                    {nextBill.title}
                  </p>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-[#4E5D6C] dark:text-[#9AA8B6]">
                    · {formatCurrency(nextBill.amount, nextBill.currency, {masked: privacyMode})}
                  </span>
                </div>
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
                className="flex-1 sm:flex-none inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-transparent bg-[#F1F0F6] dark:bg-[#1C192B] px-3 text-xs font-medium text-[#4C4E63] dark:text-[#DDDCEB] hover:bg-[#E7E5F2] dark:hover:bg-[#262338] disabled:opacity-50 transition whitespace-nowrap"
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
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-brand-ink hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition whitespace-nowrap"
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
            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl px-1.5 text-xs font-medium text-brand-ink hover:underline transition"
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
                <span className="desktop-inline-only">
                  Record your first expense, paycheck, or transfer, or press{' '}
                  <kbd className="font-mono">N</kbd> anytime.
                </span>
                <span className="touch-inline-only">
                  Tap + below to log your first expense, paycheck, or transfer.
                </span>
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
                const isReconciliation = Boolean(tx.isReconciliation);
                const isIncome = tx.type === 'income';
                const txFee =
                  tx.type === 'expense'
                    ? tx.fee && tx.fee > 0
                      ? tx.fee
                      : 0
                    : tx.type === 'transfer' && tx.transferFee && tx.transferFee > 0
                      ? tx.transferFee
                      : 0;
                const actorName =
                  tx.loggedByName || (user && tx.ownerId === user.uid ? firstName : 'Member');

                const rowMeta = isTransfer
                  ? `${tx.accountName || 'Account'} → ${tx.toAccountName || 'Account'}`
                  : [
                      tx.categoryName,
                      tx.accountName,
                      tx.scope === 'together' && togetherSpace ? togetherSpace.name : null,
                    ]
                      .filter(Boolean)
                      .join(' · ');

                return (
                  <div
                    key={`${tx.scope ?? 'mine'}_${tx.id}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => onEditTransaction(tx)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onEditTransaction(tx);
                      }
                    }}
                    className="flex w-full min-h-[64px] cursor-pointer items-start justify-between gap-3 px-4 sm:px-5 py-3.5 text-left hover:bg-[#F8F7FC] dark:hover:bg-[#1C192B] active:bg-[#F1F0F6] dark:active:bg-[#242038] transition"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div
                        className={`icon-squircle mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                          isReconciliation
                            ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                            : isTransfer
                              ? 'bg-[#EAF3FA] dark:bg-[#15283A] text-[#2563A8] dark:text-[#75B4F8]'
                              : isIncome
                                ? 'bg-[#E9F5F0] dark:bg-[#142D25] text-[#1F7A5A] dark:text-[#4ADEA8]'
                                : `${tone.bg} ${tone.text}`
                        }`}
                      >
                        {isReconciliation ? (
                          <Scale className="h-4.5 w-4.5" weight="duotone" />
                        ) : isTransfer ? (
                          <ArrowLeftRight className="h-4.5 w-4.5" weight="duotone" />
                        ) : (
                          <CategoryIcon icon={cat?.icon ?? 'layers'} className="h-4.5 w-4.5" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p
                            dir="auto"
                            title={tx.merchant}
                            className="line-clamp-2 break-words text-sm font-medium text-[#111820] dark:text-[#F1F5F9]"
                          >
                            {tx.merchant}
                          </p>
                          {isReconciliation && (
                            <span className="shrink-0 rounded-md bg-[#E6E6FA] dark:bg-[#21203B] px-1.5 py-0.5 text-[10px] font-medium text-brand-ink">
                              Adjustment
                            </span>
                          )}
                        </div>
                        <p
                          title={rowMeta}
                          className="mt-0.5 truncate text-xs text-[#738291] dark:text-[#6E7E8F]"
                        >
                          {rowMeta}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p
                        className={`text-sm font-semibold tabular-nums ${
                          isReconciliation
                            ? 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                            : isIncome
                              ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                              : isTransfer
                                ? 'text-[#111820] dark:text-[#F1F5F9]'
                                : 'text-[#C84050] dark:text-[#F87D8A]'
                        }`}
                      >
                        {isIncome ? '+' : isTransfer ? '' : '−'}
                        {formatCurrency(tx.amount, txCurr, {masked: privacyMode})}
                      </p>
                      {txFee > 0 && (
                        <p className="text-[11px] tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                          + {formatCurrency(txFee, txCurr, {masked: privacyMode})} fee
                        </p>
                      )}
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
                        {!isReconciliation && (
                          <button
                            type="button"
                            onClick={(e) => handleLogAgain(e, tx)}
                            disabled={duplicatingTxId === tx.id}
                            aria-label={`Log ${tx.merchant} again`}
                            title="Log again for today"
                            className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-transparent text-[#738291] dark:text-[#8A99A8] hover:border-[#E2E0EC] dark:hover:border-[#262338] hover:bg-white dark:hover:bg-[#14121F] hover:text-brand-ink transition"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <SheetModal
        open={checkInOpen && Boolean(selectedCheckInAccount)}
        onClose={() => setCheckInOpen(false)}
        title="Check balance"
        subtitle="Match what your bank app shows right now"
        maxWidthClass="sm:max-w-md"
      >
        {selectedCheckInAccount && (
          <form onSubmit={handleSaveCheckIn} className="space-y-4">
            {personalAccounts.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {personalAccounts.map((acc) => {
                  const isSelected = acc.id === selectedCheckInAccount.id;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => selectCheckInAccount(acc)}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-medium transition ${
                        isSelected
                          ? 'border-brand-ink bg-[#EFEBFD] dark:bg-[#231B42] text-brand-ink'
                          : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#4E5D6C] dark:text-[#9AA8B6]'
                      }`}
                    >
                      <AccountLogo
                        preset={acc.preset}
                        name={acc.name}
                        institution={acc.institution}
                        accountType={acc.accountType}
                        color={acc.color}
                        size="xs"
                      />
                      <span>{acc.name}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="rounded-2xl surface-recessed p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <AccountLogo
                    preset={selectedCheckInAccount.preset}
                    name={selectedCheckInAccount.name}
                    institution={selectedCheckInAccount.institution}
                    accountType={selectedCheckInAccount.accountType}
                    color={selectedCheckInAccount.color}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                      {selectedCheckInAccount.name}
                    </p>
                    <p className="text-[11px] text-[#738291] dark:text-[#8E9EAE]">
                      {checkInPocketsTotal > 0
                        ? `Total in Stakd: ${formatCurrency(
                            selectedCheckInAccount.balance + checkInPocketsTotal,
                            selectedCheckInAccount.currency,
                            {masked: privacyMode}
                          )} (incl. pockets)`
                        : `In Stakd: ${formatCurrency(
                            selectedCheckInAccount.balance,
                            selectedCheckInAccount.currency,
                            {masked: privacyMode}
                          )}`}
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1">
                  Actual balance in your bank ({selectedCheckInAccount.currency})
                </label>
                <input
                  type="number"
                  step="any"
                  inputMode="decimal"
                  required
                  value={checkInActualInput}
                  onChange={(e) => setCheckInActualInput(e.target.value)}
                  className="w-full min-h-[48px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] px-3.5 text-lg font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]"
                />
              </div>

              {checkInPreview && (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#4E5D6C] dark:text-[#9AA8B6]">Difference</span>
                  {Math.abs(checkInPreview.delta) < 0.005 ? (
                    <span className="font-medium text-[#738291] dark:text-[#8E9EAE]">
                      Already matches
                    </span>
                  ) : (
                    <span
                      className={`font-semibold tabular-nums ${
                        checkInPreview.delta > 0
                          ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                          : 'text-[#C84050] dark:text-[#F87D8A]'
                      }`}
                    >
                      {checkInPreview.delta > 0 ? '+' : '−'}
                      {formatCurrency(Math.abs(checkInPreview.delta), selectedCheckInAccount.currency)}
                    </span>
                  )}
                </div>
              )}

              <div>
                <input
                  type="text"
                  maxLength={120}
                  value={checkInNote}
                  onChange={(e) => setCheckInNote(e.target.value)}
                  placeholder="Optional note (e.g. bank interest, small fee)"
                  className="w-full min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] px-3 text-xs text-[#111820] dark:text-[#F1F5F9]"
                />
              </div>

              <p className="text-[11px] text-[#738291] dark:text-[#8E9EAE]">
                Saves a quiet adjustment entry that will not change your monthly income, spending, or budgets.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCheckInOpen(false)}
                className="btn-secondary min-h-[42px] rounded-2xl px-4 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCheckIn || !Number.isFinite(parsedCheckInActual)}
                className="btn-primary min-h-[42px] rounded-2xl px-5 text-sm font-semibold disabled:opacity-50"
              >
                {savingCheckIn ? 'Saving...' : 'Save Balance'}
              </button>
            </div>
          </form>
        )}
      </SheetModal>
    </div>
  );
};
