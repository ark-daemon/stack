import React, {Suspense, useCallback, useMemo, useState} from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Calendar,
  Check,
  ChevronDown,
  Compass,
  Gift,
  Play,
  Plus,
  Sparkles,
  TrendingDown,
} from '../components/icons';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';
import {CategoryIcon} from '../components/CategoryIcon';
import {MoneyText} from '../components/MoneyText';
import {Tooltip} from '../components/Tooltip';
import {TransactionDetailSheet} from '../components/TransactionDetailSheet';
import {TransactionRow} from '../components/TransactionRow';
import {lazyWithRetry} from '../lib/lazyRetry';
import {isSupabaseConfigured} from '../lib/supabase';
import {
  useFinanceActions,
  useFinanceAuth,
  useFinanceLedger,
  useFinanceUI,
  usePrivacyMode,
} from '../context/FinanceContext';
import {toast} from 'sonner';

const loadOverviewNetWorthChart = () =>
  import('../components/OverviewNetWorthChart').then((m) => ({default: m.OverviewNetWorthChart}));
const LazyOverviewNetWorthChart = lazyWithRetry(loadOverviewNetWorthChart);

const HeroLiveMoney: React.FC<{
  amount: number;
  currency: CurrencyCode;
}> = React.memo(({amount, currency}) => {
  const {privacyMode, togglePrivacyMode} = usePrivacyMode();
  const formatted = formatCurrency(amount, currency, {masked: privacyMode});
  return (
    <Tooltip label={privacyMode ? 'Click to show balances' : 'Click to hide balances'}>
      <button
        type="button"
        data-hero-balance
        onClick={() => {
          triggerHaptic('selection');
          void togglePrivacyMode();
        }}
        aria-label={privacyMode ? 'Show balances' : 'Hide balances'}
        className="no-press mt-0.5 block text-left money-hero text-3xl sm:text-[42px] font-semibold tabular-nums tracking-[-0.025em] leading-tight text-[#1E1D26] dark:text-[#F7F6FC] rounded-xl cursor-pointer hover:opacity-85 transition-opacity focus-visible:outline-none"
      >
        <MoneyText value={formatted} />
      </button>
    </Tooltip>
  );
});

const LiveMoney: React.FC<{
  amount: number;
  currency: CurrencyCode;
  compact?: boolean;
  signed?: boolean;
  whole?: boolean;
  prefix?: string;
  suffix?: string;
  asMoneyText?: boolean;
}> = React.memo(({amount, currency, compact, signed, whole, prefix = '', suffix = ''}) => {
  const {privacyMode} = usePrivacyMode();
  const formatted = `${prefix}${formatCurrency(amount, currency, {
    compact,
    signed,
    whole,
    masked: privacyMode,
  })}`;
  if (!suffix) return <MoneyText value={formatted} />;
  return (
    <span className="tabular-nums">
      <MoneyText value={formatted} />
      {suffix}
    </span>
  );
});

const LiveOverviewNetWorthChart: React.FC<{
  data: {month: string; netWorth: number}[];
  isDark: boolean;
  isPositive: boolean;
  currency: CurrencyCode;
}> = React.memo(({data, isDark, isPositive, currency}) => {
  const {privacyMode} = usePrivacyMode();
  return (
    <LazyOverviewNetWorthChart
      data={data}
      isDark={isDark}
      isPositive={isPositive}
      currency={currency}
      privacyMode={privacyMode}
    />
  );
});
import {
  computeCashbackSummary,
  computeSafeToSpend,
  isAccountLowBalance,
  isExcludedFromCashflow,
  resolveAccountLiquidityTier,
} from '../lib/financeMetrics';
import {getExactPaydayStatus} from '../lib/paydaySplit';
import {MOTION_EASINGS} from '../lib/fluidPhysics';
import {triggerHaptic} from '../lib/haptics';
import {getRoutineTotal} from '../lib/routines';
import {resolveTransactionBaseAmount} from '../lib/ledgerEngine';
import {
  formatCurrency,
  formatDayHeading,
  formatGlanceableTodaySubline,
  formatMonthLabel,
  formatPercent,
  formatShortDate,
  formatShortMonthYear,
  getContextualGreeting,
  getCurrentMonthKey,
  getCurrentTimeHHMM,
  getFirstName,
  getTodayISO,
  shiftIsoDate,
  shiftMonthKey,
} from '../lib/format';
import {
  CATEGORY_COLOR_META,
  type CurrencyCode,
  type NavTab,
  type RoutinePreset,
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
  onViewReceipt?: (tx: Transaction) => void;
  onOpenAddHolding: () => void;
  onOpenPaydaySplit?: () => void;
  onOpenManageRoutines?: () => void;
  onStartTour?: () => void;
}

function formatDayGroupLabel(
  isoDate: string,
  todayISO: string,
  yesterdayISO: string,
  dateFormat: import('../types/finance').DateFormatPreference
): string {
  if (isoDate === todayISO) return 'TODAY';
  if (isoDate === yesterdayISO) return 'YESTERDAY';
  return formatDayHeading(isoDate, dateFormat).toUpperCase();
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  selectedMonth,
  onNavigate,
  onOpenAddTransaction,
  onEditTransaction,
  onViewReceipt,
  onOpenPaydaySplit,
  onOpenManageRoutines,
  onStartTour,
}) => {
  const {user, profile, isPublicDemo} = useFinanceAuth();
  const {
    spaceMembers,
    togetherSpace,
    currency,
    dateFormat,
    theme,
    showSafeToSpend,
    paydaySchedule,
    fxRates,
    convertToBase,
  } = useFinanceUI();
  const {privacyMode} = usePrivacyMode();
  const {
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
  } = useFinanceLedger();
  const {
    markRecurringPaid,
    saveTransaction,
    deleteTransaction,
    restoreTransaction,
    logRoutinePreset,
    seedSampleData,
    updatePreferences,
  } = useFinanceActions();
  const prefersReducedMotion = useReducedMotion();

  const [heroMode, setHeroMode] = useState<'cash' | 'networth'>('cash');
  const [safeMathOpen, setSafeMathOpen] = useState(false);
  const [selectedPulseIdx, setSelectedPulseIdx] = useState<number | null>(null);
  const [spendPeriod, setSpendPeriod] = useState<'day' | 'week' | 'month'>('week');
  const [selectedSpendBarIdx, setSelectedSpendBarIdx] = useState<number | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [payingBillId, setPayingBillId] = useState<string | null>(null);
  const [viewingTx, setViewingTx] = useState<Transaction | null>(null);

  const todayISO = getTodayISO();
  const yesterdayISO = useMemo(() => shiftIsoDate(todayISO, -1), [todayISO]);
  const isDark = theme === 'dark';

  const firstName = useMemo(() => {
    if (profile?.nameConfirmed === false) return 'there';
    return getFirstName(profile?.displayName, 'there');
  }, [profile?.displayName, profile?.nameConfirmed]);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );
  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );

  const accountPocketsMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of pockets) {
      map.set(p.accountId, (map.get(p.accountId) ?? 0) + p.balance);
    }
    return map;
  }, [pockets]);

  const liquidWallets = useMemo(() => {
    return accounts
      .filter((a) => !a.archived && resolveAccountLiquidityTier(a) === 'liquid')
      .map((acc) => {
        const extraPockets = acc.scope !== 'together' ? accountPocketsMap.get(acc.id) ?? 0 : 0;
        const totalInNative = acc.balance + extraPockets;
        const totalInBase = convertToBase(totalInNative, acc.currency);
        return {
          account: acc,
          totalInNative,
          totalInBase,
          isLow: (!user || acc.ownerId === user.uid) && isAccountLowBalance(acc),
        };
      })
      .sort((a, b) => b.totalInBase - a.totalInBase);
  }, [accounts, accountPocketsMap, convertToBase, user]);

  const lowBalanceAccounts = useMemo(
    () =>
      accounts.filter(
        (acc) => !acc.archived && (!user || acc.ownerId === user.uid) && isAccountLowBalance(acc)
      ),
    [accounts, user]
  );

  const readyCashTotal = useMemo(
    () => liquidWallets.reduce((sum, item) => sum + item.totalInBase, 0),
    [liquidWallets]
  );

  // Combined Net Worth
  const netWorth = useMemo(() => {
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
      const val = convertToBase(getHoldingMarketValue(h), h.currency ?? currency);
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
    return assets - liabilities;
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

  // 6-Month Solid Net Worth Trend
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
      const amt = resolveTransactionBaseAmount(tx, currency, fxRates);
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
  }, [snapshots, transactions, netWorth, fxRates, currency]);

  const netWorthDelta = useMemo(() => {
    if (trendData.length < 2) return null;
    const first = trendData[0].netWorth;
    const last = trendData[trendData.length - 1].netWorth;
    const diff = last - first;
    if (Math.abs(diff) < 0.01 && snapshots.length < 2) return null;
    const pct = Math.abs(first) > 0.01 ? (diff / Math.abs(first)) * 100 : 0;
    return {diff, pct};
  }, [trendData, snapshots.length]);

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

  const {isExactPayday, isPaydayTomorrow} = useMemo(
    () => getExactPaydayStatus(todayISO, paydaySchedule),
    [todayISO, paydaySchedule]
  );

  const showPaydayNudge = useMemo(
    () =>
      Boolean(onOpenPaydaySplit) &&
      isExactPayday &&
      profile?.paydaySplitPlan?.lastSplitDate !== todayISO,
    [onOpenPaydaySplit, isExactPayday, profile?.paydaySplitPlan?.lastSplitDate, todayISO]
  );

  const dueSoonBills = useMemo(() => {
    const cutoffISO = shiftIsoDate(todayISO, 5);
    return recurringItems
      .filter((item) => item.status === 'active' && item.nextDueDate <= cutoffISO)
      .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
  }, [recurringItems, todayISO]);

  const openReceivablesSummary = useMemo(() => {
    const open = receivables.filter((r) => r.status === 'open');
    const total = open.reduce((sum, r) => sum + convertToBase(r.amount, r.currency), 0);
    return {count: open.length, total: Math.round(total * 100) / 100};
  }, [receivables, convertToBase]);

  // Month Cashflow + 14-Day Spending Pulse
  const monthSummary = useMemo(() => {
    let income = 0;
    let expenses = 0;
    for (const t of transactions) {
      if (t.monthKey !== selectedMonth || isExcludedFromCashflow(t)) continue;
      const amt = resolveTransactionBaseAmount(t, currency, fxRates);
      if (t.type === 'income') income += amt;
      else if (t.type === 'expense') expenses += amt;
    }
    const net = income - expenses;
    const savingsRate = income > 0 ? (net / income) * 100 : 0;
    const cashback = computeCashbackSummary(transactions, convertToBase, currency, selectedMonth);
    return {income, expenses, net, savingsRate, cashback};
  }, [transactions, selectedMonth, convertToBase, fxRates, currency]);

  const dailySpend14d = useMemo(() => {
    const byDate = new Map<string, number>();
    const countByDate = new Map<string, number>();
    const startISO = shiftIsoDate(todayISO, -13);
    for (const tx of transactions) {
      if (tx.type !== 'expense' || isExcludedFromCashflow(tx)) continue;
      if (tx.date < startISO || tx.date > todayISO) continue;
      const amt = resolveTransactionBaseAmount(tx, currency, fxRates);
      byDate.set(tx.date, (byDate.get(tx.date) ?? 0) + amt);
      countByDate.set(tx.date, (countByDate.get(tx.date) ?? 0) + 1);
    }
    const days: {iso: string; shortLabel: string; amount: number; count: number; isToday: boolean}[] = [];
    for (let i = 13; i >= 0; i--) {
      const iso = shiftIsoDate(todayISO, -i);
      days.push({
        iso,
        shortLabel: formatShortDate(iso, dateFormat),
        amount: Math.round((byDate.get(iso) ?? 0) * 100) / 100,
        count: countByDate.get(iso) ?? 0,
        isToday: iso === todayISO,
      });
    }
    const total14d = days.reduce((sum, d) => sum + d.amount, 0);
    const max14d = Math.max(1, ...days.map((d) => d.amount));
    const avgPerDay = total14d / 14;
    return {days, total14d, max14d, avgPerDay};
  }, [transactions, todayISO, fxRates, currency, dateFormat]);

  const last7DaysSpend = useMemo(() => {
    const weekdayInitials = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    const weekdayShorts = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const days = dailySpend14d.days.slice(-7).map((day) => {
      const weekdayIdx = new Date(`${day.iso}T12:00:00`).getDay();
      return {
        ...day,
        weekdayInitial: weekdayInitials[weekdayIdx] ?? '',
        weekdayShort: weekdayShorts[weekdayIdx] ?? '',
      };
    });
    const total7d = Math.round(days.reduce((sum, d) => sum + d.amount, 0) * 100) / 100;
    const count7d = days.reduce((sum, d) => sum + d.count, 0);
    const todayDay = days[days.length - 1];
    const todayAmount = todayDay?.amount ?? 0;
    const todayCount = todayDay?.count ?? 0;
    const max7d = Math.max(1, ...days.map((d) => d.amount));
    const avg7d = total7d / 7;
    return {days, total7d, count7d, todayAmount, todayCount, max7d, avg7d};
  }, [dailySpend14d]);

  const monthWeeklySpend = useMemo(() => {
    const [yStr, mStr] = selectedMonth.split('-');
    const year = Number(yStr) || new Date().getFullYear();
    const monthNum = Number(mStr) || new Date().getMonth() + 1;
    const lastDayOfMonth = new Date(year, monthNum, 0).getDate();
    const monthShort = new Date(year, monthNum - 1, 1).toLocaleDateString('en-US', {month: 'short'});
    const todayDayNum = todayISO.startsWith(selectedMonth) ? Number(todayISO.slice(8, 10)) : -1;

    const buckets = [
      {label: 'W1', start: 1, end: 7, amount: 0, count: 0},
      {label: 'W2', start: 8, end: 14, amount: 0, count: 0},
      {label: 'W3', start: 15, end: 21, amount: 0, count: 0},
      {label: 'W4', start: 22, end: lastDayOfMonth, amount: 0, count: 0},
    ];

    for (const tx of transactions) {
      if (tx.type !== 'expense' || tx.monthKey !== selectedMonth || isExcludedFromCashflow(tx)) continue;
      const dayNum = Number(tx.date.slice(8, 10)) || 1;
      const idx = dayNum <= 7 ? 0 : dayNum <= 14 ? 1 : dayNum <= 21 ? 2 : 3;
      const amt = resolveTransactionBaseAmount(tx, currency, fxRates);
      buckets[idx].amount += amt;
      buckets[idx].count += 1;
    }

    const weeks = buckets.map((b) => ({
      label: b.label,
      rangeLabel: `${b.label} · ${monthShort} ${b.start}-${b.end}`,
      amount: Math.round(b.amount * 100) / 100,
      count: b.count,
      isCurrent: todayDayNum >= b.start && todayDayNum <= b.end,
    }));
    const totalMonth = Math.round(weeks.reduce((sum, w) => sum + w.amount, 0) * 100) / 100;
    const totalCount = weeks.reduce((sum, w) => sum + w.count, 0);
    const maxWeek = Math.max(1, ...weeks.map((w) => w.amount));
    const avgWeek = totalMonth / 4;
    return {weeks, totalMonth, totalCount, maxWeek, avgWeek};
  }, [transactions, selectedMonth, todayISO, currency, fxRates]);

  const groupedRecentActivity = useMemo(() => {
    // Transactions are already date-descending in FinanceContext; pick top 5 in O(N) without copying/sorting 1,000+ rows
    const HOME_RECENT_CAP = 5;
    let totalCount = 0;
    const top: Transaction[] = [];
    const cmp = (a: Transaction, b: Transaction) => {
      const d = b.date.localeCompare(a.date);
      if (d !== 0) return d;
      const t = (b.time || '').localeCompare(a.time || '');
      if (t !== 0) return t;
      const ca = typeof a.createdAt === 'string' ? a.createdAt : '';
      const cb = typeof b.createdAt === 'string' ? b.createdAt : '';
      return cb.localeCompare(ca);
    };
    for (const tx of transactions) {
      totalCount += 1;
      if (top.length < HOME_RECENT_CAP) {
        top.push(tx);
        if (top.length === HOME_RECENT_CAP) top.sort(cmp);
      } else if (cmp(tx, top[HOME_RECENT_CAP - 1]) < 0) {
        top[HOME_RECENT_CAP - 1] = tx;
        top.sort(cmp);
      }
    }
    if (top.length < 8) top.sort(cmp);

    const byDate = new Map<string, {date: string; label: string; items: Transaction[]}>();
    for (const tx of top) {
      const existing = byDate.get(tx.date);
      if (existing) {
        existing.items.push(tx);
      } else {
        byDate.set(tx.date, {
          date: tx.date,
          label: formatDayGroupLabel(tx.date, todayISO, yesterdayISO, dateFormat),
          items: [tx],
        });
      }
    }
    return {totalCount, groups: Array.from(byDate.values())};
  }, [transactions, todayISO, yesterdayISO, dateFormat]);

  const handleRunRoutine = (routine: RoutinePreset) => {
    triggerHaptic('impact');
    void logRoutinePreset(routine).then(({count, total, createdTransactions, spaceName}) => {
      if (count <= 0) {
        triggerHaptic('warning');
        toast.error(`Could not log ${routine.name}. Add an active wallet first.`);
        return;
      }
      triggerHaptic('success');
      const spaceLabel = spaceName ? ` to ${spaceName}` : '';
      toast.success(
        `Logged ${routine.name}${spaceLabel} (${count} ${count === 1 ? 'item' : 'items'} · ${formatCurrency(
          total,
          currency
        )})`,
        {
          duration: 4800,
          ...(createdTransactions?.length
            ? {
                action: {
                  label: 'Undo',
                  onClick: () => {
                    void (async () => {
                      for (const created of createdTransactions) {
                        await deleteTransaction(created);
                      }
                      toast(`Undid ${routine.name}`);
                    })();
                  },
                },
              }
            : {}),
        }
      );
    });
  };

  const handleMarkBillPaid = async (bill: (typeof dueSoonBills)[number]) => {
    if (payingBillId) return;
    setPayingBillId(bill.id);
    try {
      const loggedTx = await markRecurringPaid(bill);
      triggerHaptic('success');
      toast.success(`${bill.type === 'income' ? 'Logged' : 'Marked paid'}: ${bill.title}`, {
        duration: 4800,
        ...(loggedTx
          ? {
              action: {
                label: 'Undo',
                onClick: () => {
                  void deleteTransaction(loggedTx).then(() => {
                    toast(`Undid ${bill.title}`);
                  });
                },
              },
            }
          : {}),
      });
    } finally {
      setPayingBillId(null);
    }
  };

  const handleLoadSample = async () => {
    setSeeding(true);
    try {
      const seedPromise = seedSampleData();
      toast.promise(seedPromise, {
        loading: 'Loading PH sample data…',
        success: () => {
          triggerHaptic('success');
          return 'PH sample data loaded.';
        },
        error: 'Could not load sample data.',
      });
      await seedPromise;
    } finally {
      setSeeding(false);
    }
  };

  const handleStartFresh = async () => {
    await updatePreferences({onboardingComplete: true});
  };

  const isEmptyWorkspace =
    accounts.length === 0 &&
    holdings.length === 0 &&
    categories.length === 0 &&
    transactions.length === 0;
  const showOnboardingCard = isEmptyWorkspace && profile && !profile.onboardingComplete;

  const isPositiveNetWorthTrend = !netWorthDelta || netWorthDelta.diff >= 0;

  const fmtPlain = (val: number, opts?: {compact?: boolean; signed?: boolean; whole?: boolean}) =>
    formatCurrency(val, currency, opts);

  const routines = profile?.routines ?? [];
  const isShortfall = safeToSpend.safeToSpend < 0;
  const shortfallProgressPct =
    safeToSpend.billsTotal > 0
      ? Math.max(
          4,
          Math.min(
            100,
            Math.round((Math.max(0, safeToSpend.liquidTotal) / safeToSpend.billsTotal) * 100)
          )
        )
      : 0;
  const showMemberAvatar = spaceMembers.length > 1;
  const nowDate = useMemo(() => new Date(), []);
  const greetingHeadline = getContextualGreeting(firstName, nowDate, {
    isExactPayday,
    isPaydayTomorrow,
  });
  const greetingSubline = formatGlanceableTodaySubline(nowDate, {
    daysUntilPayday: safeToSpend.daysUntilPayday,
    isExactPayday,
    isPaydayTomorrow,
  });

  // Conditional mobile "Next Up" strip — ONLY shown when something needs attention
  const mobileNextUp = useMemo(() => {
    if (dueSoonBills.length > 0) {
      return {kind: 'bill' as const, bill: dueSoonBills[0]};
    }
    if (showPaydayNudge && onOpenPaydaySplit) {
      return {kind: 'payday' as const};
    }
    if (openReceivablesSummary.count > 0) {
      return {kind: 'owed' as const};
    }
    if (lowBalanceAccounts.length > 0) {
      return {kind: 'low' as const, account: lowBalanceAccounts[0]};
    }
    return null;
  }, [dueSoonBills, showPaydayNudge, onOpenPaydaySplit, openReceivablesSummary.count, lowBalanceAccounts]);

  const activePulseDay =
    selectedPulseIdx !== null ? dailySpend14d.days[selectedPulseIdx] ?? null : null;

  const handleOverviewSwipeDelete = useCallback(
    (rowTx: Transaction) => {
      if (user && rowTx.ownerId !== user.uid) return;
      const deleted = {...rowTx};
      void deleteTransaction(rowTx).then(() => {
        triggerHaptic('warning');
        toast(`Deleted "${deleted.merchant}"`, {
          duration: 7000,
          action: {
            label: 'Undo',
            onClick: () => {
              void restoreTransaction(deleted).then(() => {
                triggerHaptic('success');
                toast.success('Transaction restored');
              });
            },
          },
        });
      });
    },
    [user, deleteTransaction, restoreTransaction]
  );

  const handleOverviewRowAction = useCallback(
    (_e: React.MouseEvent<HTMLButtonElement>, rowTx: Transaction) => {
      onEditTransaction(rowTx);
    },
    [onEditTransaction]
  );

  const handleOverviewDuplicate = useCallback(
    (rowTx: Transaction) => {
      triggerHaptic('selection');
      void saveTransaction({
        type: rowTx.type,
        amount: rowTx.amount,
        currency: rowTx.currency ?? currency,
        categoryId: rowTx.categoryId,
        categoryName: rowTx.categoryName,
        merchant: rowTx.merchant,
        note: rowTx.note,
        date: getTodayISO(),
        time: getCurrentTimeHHMM(),
        accountId: rowTx.accountId,
        accountName: rowTx.accountName,
        toAccountId: rowTx.toAccountId,
        toAccountName: rowTx.toAccountName,
        toAmount: rowTx.toAmount,
        toCurrency: rowTx.toCurrency,
        transferFee: rowTx.transferFee,
        fee: rowTx.fee,
        cashback: rowTx.cashback,
        cashbackAccountId: rowTx.cashbackAccountId,
        cashbackAccountName: rowTx.cashbackAccountName,
        tags: rowTx.tags,
        scope: rowTx.scope ?? 'mine',
      }).then((created) => {
        triggerHaptic('success');
        toast.success(`Duplicated "${rowTx.merchant}" for today`, {
          duration: 5000,
          ...(created
            ? {
                action: {
                  label: 'Undo',
                  onClick: () => {
                    void deleteTransaction(created).then(() => {
                      toast('Removed duplicate');
                    });
                  },
                },
              }
            : {}),
        });
      });
    },
    [saveTransaction, deleteTransaction, currency]
  );

  const renderMobileSpendStrip = () => {
    const bars = last7DaysSpend.days;
    const activeBar =
      selectedSpendBarIdx !== null && selectedSpendBarIdx >= 0 && selectedSpendBarIdx < bars.length
        ? bars[selectedSpendBarIdx]
        : null;

    const maxVal = last7DaysSpend.max7d;
    const avgVal = last7DaysSpend.avg7d;
    const avgLinePct =
      avgVal > 0 ? Math.min(90, Math.max(12, Math.round((avgVal / maxVal) * 100))) : 0;

    const pulseTitle = activeBar
      ? `${activeBar.weekdayShort}, ${activeBar.shortLabel}`
      : '7-Day Pulse';

    const pulseMetric = activeBar
      ? formatCurrency(activeBar.amount, currency, {
          whole: activeBar.amount >= 100,
          compact: activeBar.amount >= 100_000,
          masked: privacyMode,
        })
      : `Avg ${formatCurrency(avgVal, currency, {
          whole: true,
          compact: avgVal >= 100_000,
          masked: privacyMode,
        })}/d`;

    const periodLabel =
      spendPeriod === 'day'
        ? 'Today'
        : spendPeriod === 'week'
          ? 'This week'
          : 'This month';

    const periodAmount =
      spendPeriod === 'day'
        ? last7DaysSpend.todayAmount
        : spendPeriod === 'week'
          ? last7DaysSpend.total7d
          : monthSummary.expenses;

    const periodCount =
      spendPeriod === 'day'
        ? last7DaysSpend.todayCount
        : spendPeriod === 'week'
          ? last7DaysSpend.count7d
          : monthWeeklySpend.totalCount;

    const dayDeltaPct =
      spendPeriod === 'day' && avgVal > 0 && last7DaysSpend.todayAmount > 0
        ? Math.round(((last7DaysSpend.todayAmount - avgVal) / avgVal) * 100)
        : null;

    const periodMeta =
      dayDeltaPct !== null
        ? `${periodCount} ${periodCount === 1 ? 'entry' : 'entries'} · ${dayDeltaPct >= 0 ? '+' : ''}${dayDeltaPct}% vs avg`
        : `${periodCount} ${periodCount === 1 ? 'entry' : 'entries'}`;

    return (
      <section
        data-mobile-spend-strip
        className="grid grid-cols-2 gap-2.5 min-w-0"
      >
        {/* Left Card: 7-Day Pulse */}
        <div className="surface-card rounded-2xl p-3.5 flex flex-col justify-between gap-2.5 min-w-0">
          <div className="flex items-baseline justify-between gap-1.5 min-w-0">
            <p className="text-xs font-medium text-[#6E6C7A] dark:text-[#9A9AA3] truncate">
              {pulseTitle}
            </p>
            <span className="shrink-0 text-[11px] font-semibold tabular-nums text-[#1E1D26] dark:text-[#F2F1FA] whitespace-nowrap">
              {pulseMetric}
            </span>
          </div>

          <div
            className="relative h-14 flex items-end justify-between gap-1 touch-pan-y select-none"
            aria-label="Daily spending over the last 7 days"
            onPointerMove={(e) => {
              if (e.buttons === 0 && e.pointerType === 'mouse') return;
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(0.999, (e.clientX - rect.left) / rect.width));
              const nextIdx = Math.floor(ratio * bars.length);
              if (nextIdx !== selectedSpendBarIdx) {
                triggerHaptic('selection');
                setSelectedSpendBarIdx(nextIdx);
              }
            }}
          >
            {avgLinePct > 0 && (
              <div
                aria-hidden="true"
                style={{bottom: `${avgLinePct}%`}}
                className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[#8F83E8]/40 dark:border-[#C6B8FF]/30"
              />
            )}
            {bars.map((bar, idx) => {
              const pct =
                bar.amount <= 0
                  ? 12
                  : Math.max(20, Math.round((bar.amount / maxVal) * 100));
              const isSelected = selectedSpendBarIdx === idx;
              const isDimmed = selectedSpendBarIdx !== null && !isSelected;
              return (
                <button
                  key={bar.iso}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={`${bar.weekdayShort}, ${bar.shortLabel}: ${formatCurrency(bar.amount, currency, {masked: privacyMode})}`}
                  onClick={() => {
                    triggerHaptic('selection');
                    setSelectedSpendBarIdx((prev) => (prev === idx ? null : idx));
                  }}
                  className="no-press group relative z-10 flex-1 h-full flex flex-col items-center justify-end gap-1 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ink/30 rounded-md"
                >
                  <div className="w-full flex-1 flex items-end">
                    <span
                      className={`w-full h-full origin-bottom rounded-t-md rounded-b-[3px] transition-[transform,opacity,background-color] duration-150 ${
                        isSelected
                          ? 'bg-[#6D5DD3] dark:bg-[#C6B8FF]'
                          : bar.isToday
                            ? 'bg-[#8F83E8] dark:bg-[#B4A4FF]'
                            : bar.amount > 0
                              ? 'bg-[#D5CFFF] dark:bg-[#3A3458]'
                              : 'bg-[#ECEBF5] dark:bg-[#232426]'
                      } ${isDimmed ? 'opacity-45' : 'opacity-100'}`}
                      style={{transform: `scaleY(${Math.max(0.12, pct / 100)})`}}
                    />
                  </div>
                  <span
                    className={`text-[10px] leading-none font-semibold transition-colors ${
                      isSelected || bar.isToday
                        ? 'text-[#6D5DD3] dark:text-[#C6B8FF]'
                        : 'text-[#8E96A4] dark:text-[#787882]'
                    }`}
                  >
                    {bar.weekdayInitial}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Card: Today / This week / This month (Swipe left/right to switch D/W/M) */}
        <div
          className="surface-card rounded-2xl p-3.5 flex flex-col justify-between gap-2 min-w-0 touch-pan-y select-none"
          onTouchStart={(e) => {
            const x = e.touches[0]?.clientX;
            if (x !== undefined) e.currentTarget.dataset.swipeX = String(x);
          }}
          onTouchEnd={(e) => {
            const start = Number(e.currentTarget.dataset.swipeX);
            const end = e.changedTouches[0]?.clientX;
            delete e.currentTarget.dataset.swipeX;
            if (!Number.isFinite(start) || end === undefined) return;
            const dx = end - start;
            if (Math.abs(dx) < 28) return;
            const order: Array<'day' | 'week' | 'month'> = ['day', 'week', 'month'];
            const idx = order.indexOf(spendPeriod);
            const nextIdx = dx < 0 ? Math.min(order.length - 1, idx + 1) : Math.max(0, idx - 1);
            if (nextIdx !== idx) {
              triggerHaptic('selection');
              setSpendPeriod(order[nextIdx]);
            }
          }}
        >
          <div className="flex items-center justify-end">
            <div
              role="tablist"
              aria-label="Spending period"
              className="inline-flex items-stretch h-8 rounded-full bg-[#F3F2F8] dark:bg-[#232426] p-0.5 gap-0.5"
            >
              {([
                {id: 'day', label: 'D', title: 'Today'},
                {id: 'week', label: 'W', title: 'This week'},
                {id: 'month', label: 'M', title: 'This month'},
              ] as const).map((opt) => {
                const active = spendPeriod === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={opt.title}
                    onClick={() => {
                      triggerHaptic('selection');
                      setSpendPeriod(opt.id);
                    }}
                    className={`no-press h-full min-w-[26px] px-2 rounded-full text-[11px] font-semibold leading-none transition-colors ${
                      active
                        ? 'bg-white dark:bg-[#18181A] text-[#1E1D26] dark:text-[#F2F1FA] shadow-xs'
                        : 'text-[#6E6C7A] dark:text-[#9A9AA3]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-w-0">
            <p className="text-xs text-[#6E6C7A] dark:text-[#9A9AA3] truncate">
              {periodLabel}
            </p>
            <p className="mt-0.5 font-display text-xl font-semibold tabular-nums tracking-[-0.025em] text-[#1E1D26] dark:text-[#F2F1FA] truncate">
              <LiveMoney
                amount={periodAmount}
                currency={currency}
                compact={periodAmount >= 1_000_000}
                asMoneyText
              />
            </p>
          </div>

          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] tabular-nums text-[#76728C] dark:text-[#8E8F94] truncate">
              {periodMeta}
            </p>
            <span aria-hidden="true" className="flex items-center gap-1 shrink-0">
              {(['day', 'week', 'month'] as const).map((id) => (
                <span
                  key={id}
                  className={`h-1 rounded-full transition-colors duration-150 ${
                    spendPeriod === id ? 'w-3 bg-brand-ink' : 'w-1 bg-[#D4D0E5] dark:bg-white/20'
                  }`}
                />
              ))}
            </span>
          </div>
        </div>
      </section>
    );
  };

  const renderSpendingPulseCard = (compactMobile = false) => (
    <section
      className={`surface-card ${
        compactMobile ? 'rounded-[22px] p-4' : 'rounded-[28px] p-5 sm:p-6'
      } flex flex-col justify-between`}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold tracking-[-0.02em] text-[#1E1D26] dark:text-[#F2F1FA]">
            Recent Spending
          </h2>
          {activePulseDay ? (
            <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-brand-ink">
              {activePulseDay.shortLabel}: <LiveMoney amount={activePulseDay.amount} currency={currency} />
            </span>
          ) : monthSummary.income > 0 ? (
            <span
              data-pulse-period-pill
              className="rounded-full bg-cf-pos-soft px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-cf-pos"
            >
              {Math.max(0, Math.round(monthSummary.savingsRate))}% kept
            </span>
          ) : (
            <span
              data-pulse-period-pill
              className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-brand-ink"
            >
              {formatShortMonthYear(selectedMonth)}
            </span>
          )}
        </div>
        <p className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
          <span className="money-hero text-2xl font-semibold tabular-nums tracking-[-0.025em] text-[#1E1D26] dark:text-[#F2F1FA]">
            <LiveMoney amount={monthSummary.expenses} currency={currency} asMoneyText />
          </span>
          <span className="font-sans text-xs font-normal tracking-normal text-[#6E6C7A] dark:text-[#8E89A8] whitespace-nowrap">
            spent in {formatMonthLabel(selectedMonth)}
          </span>
        </p>
      </div>

      <div
        className={`mt-4 flex items-end justify-between gap-1.5 ${
          compactMobile ? 'h-20' : 'h-28'
        }`}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') setSelectedPulseIdx(null);
        }}
      >
        {dailySpend14d.days.map((day, idx) => {
          const pct =
            day.amount <= 0
              ? 10
              : Math.max(16, Math.round((day.amount / dailySpend14d.max14d) * 100));
          const active = selectedPulseIdx === idx || (selectedPulseIdx === null && day.isToday);
          return (
            <button
              key={day.iso}
              type="button"
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') setSelectedPulseIdx(idx);
              }}
              onClick={() => {
                triggerHaptic('selection');
                setSelectedPulseIdx((prev) => (prev === idx ? null : idx));
              }}
              aria-label={`${day.shortLabel}: ${fmtPlain(day.amount)}`}
              className="no-press group flex-1 h-full flex flex-col items-center justify-end focus:outline-none"
            >
              <span
                className={`w-full h-full origin-bottom rounded-t-lg rounded-b-sm transition-[transform,background-color] duration-150 ${
                  active
                    ? 'bg-[#8F83E8] dark:bg-[#D5CFFF]'
                    : day.amount > 0
                      ? 'bg-[#D5CFFF] dark:bg-[#3A3458] group-hover:bg-[#BEB5FA] dark:group-hover:bg-[#534A7C]'
                      : 'bg-[#ECEBF5] dark:bg-[#1E1E24]'
                }`}
                style={{transform: `scaleY(${Math.max(0.08, pct / 100)})`}}
              />
            </button>
          );
        })}
      </div>

      {dailySpend14d.days.length >= 2 && (
        <div
          aria-hidden="true"
          className="mt-1.5 flex items-center justify-between text-[10px] font-medium tabular-nums text-[#76728C] dark:text-[#8E89A8]"
        >
          <span>{dailySpend14d.days[0]?.shortLabel}</span>
          <span>{dailySpend14d.days[Math.floor((dailySpend14d.days.length - 1) / 2)]?.shortLabel}</span>
          <span>
            {dailySpend14d.days[dailySpend14d.days.length - 1]?.isToday
              ? 'Today'
              : dailySpend14d.days[dailySpend14d.days.length - 1]?.shortLabel}
          </span>
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-2 text-xs text-[#76728C] dark:text-[#9A9AA3] pt-3 border-t border-[#15102A]/[0.06] dark:border-white/[0.06]">
        <span className="tabular-nums">
          In{' '}
          <strong
            className={
              monthSummary.income > 0
                ? 'text-cf-pos'
                : 'text-[#514E66] dark:text-[#C5C3D2]'
            }
          >
            <LiveMoney
              amount={monthSummary.income}
              currency={currency}
              compact
              prefix={monthSummary.income > 0 ? '+' : ''}
            />
          </strong>
        </span>
        {monthSummary.cashback.total > 0 ? (
          <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-cf-pos">
            <Gift className="h-3.5 w-3.5" />
            <LiveMoney amount={monthSummary.cashback.total} currency={currency} prefix="+" suffix=" cashback" />
          </span>
        ) : (
          <span className="font-semibold tabular-nums text-[#514E66] dark:text-[#B8B3D2]">
            Avg <LiveMoney amount={dailySpend14d.avgPerDay} currency={currency} whole suffix="/day" />
          </span>
        )}
      </div>
    </section>
  );

  return (
    <div className="space-y-3 sm:space-y-5 pb-4">
      {/* Dynamic Context Greeting + Glanceable Subline (Desktop Privacy Eye & Bell sit cleanly at top-right) */}
      <div className="flex items-start justify-between gap-3 lg:pr-24">
        <div className="min-w-0">
          <h1
            dir="auto"
            data-overview-greeting
            className="font-display text-[26px] leading-[1.15] sm:text-3xl font-medium tracking-[-0.025em] text-[#1E1D26] dark:text-[#F2F2F3] break-words [overflow-wrap:anywhere]"
          >
            {greetingHeadline}
          </h1>
          <p
            data-overview-subline
            className="mt-0.5 sm:mt-1 text-xs sm:text-sm tabular-nums text-[#6E6C7A] dark:text-[#9A9AA3]"
          >
            {greetingSubline}
          </p>
        </div>
      </div>

      {/* Onboarding card for fresh empty workspaces */}
      <AnimatePresence initial={false}>
        {showOnboardingCard && (
          <motion.div
            key="onboarding-hero-card"
            initial={prefersReducedMotion ? {opacity: 0} : {opacity: 0, y: -6, scale: 0.98}}
            animate={prefersReducedMotion ? {opacity: 1} : {opacity: 1, y: 0, scale: 1}}
            exit={prefersReducedMotion ? {opacity: 0} : {opacity: 0, y: -6, scale: 0.98}}
            transition={{duration: 0.14, ease: MOTION_EASINGS.easeOut}}
          >
            <section className="surface-card rounded-[28px] p-5 sm:p-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="max-w-xl">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-brand-ink">
                    <Sparkles className="h-4 w-4" />
                    <span>Welcome to stakd</span>
                  </div>
                  <h2 className="mt-1 text-lg sm:text-xl font-semibold text-[#111820] dark:text-[#F1F5F9]">
                    Set up your personal wealth workspace
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9AA8B6] text-pretty">
                    Load sample Philippine accounts, bills, and categories to explore immediately, or start fresh.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={handleLoadSample}
                    className="btn-primary min-h-[42px] inline-flex items-center justify-center rounded-2xl px-4 text-xs sm:text-sm font-semibold disabled:opacity-60 whitespace-nowrap"
                  >
                    <span className="btn-label-stack">
                      <span data-hidden={seeding ? 'true' : undefined}>Load PH Sample Data</span>
                      <span data-hidden={seeding ? undefined : 'true'}>Loading Sample…</span>
                    </span>
                  </button>
                  {onStartTour && (
                    <button
                      type="button"
                      disabled={seeding}
                      onClick={onStartTour}
                      className="min-h-[42px] inline-flex items-center gap-1.5 rounded-2xl bg-accent px-4 text-xs sm:text-sm font-semibold text-brand-ink whitespace-nowrap"
                    >
                      <Compass className="h-4 w-4" />
                      <span>Start Tour</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={handleStartFresh}
                    className="min-h-[42px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] px-4 text-xs sm:text-sm font-medium text-[#111820] dark:text-[#F1F5F9] whitespace-nowrap"
                  >
                    Start Fresh
                  </button>
                </div>
              </div>
            </section>
          </motion.div>
        )}
      </AnimatePresence>

      {/* INDEPENDENT TWO-COLUMN BENTO STACK (Zero dead gap & zero cross-column shift on Ready Cash <-> Net Worth toggle) */}
      <section
        data-overview-bento
        className="grid grid-cols-1 md:grid-cols-12 items-start gap-3 sm:gap-4"
      >
        {/* LEFT COLUMN (60% Desktop/Tablet; full natural reading order on mobile) */}
        <div
          data-overview-left-col
          className="md:col-span-7 flex flex-col gap-3 sm:gap-4 min-w-0"
        >
        {/* SINGLE SOFT LILAC HERO CARD */}
        <div
          data-overview-hero-card
          className="surface-hero surface-hero-overview rounded-[24px] sm:rounded-[28px] p-3.5 sm:p-5 text-[#1E1D26] dark:text-[#F2F2F3] flex flex-col justify-between min-w-0"
        >
          <div>
            {/* Segmented Toggle (Ready Cash | Net Worth) + Trend Pill */}
            <div className="flex items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Hero balance view"
                className="relative inline-grid h-10 grid-cols-2 items-stretch rounded-full bg-white/80 dark:bg-[rgba(213,207,255,0.10)] p-1 text-xs font-semibold border border-brand-ink/[0.1] dark:border-transparent"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={heroMode === 'cash'}
                  onClick={() => {
                    triggerHaptic('selection');
                    setHeroMode('cash');
                  }}
                  className="no-press inline-flex h-full items-center justify-center whitespace-nowrap rounded-full px-3 sm:px-3.5 text-center text-[#5A5775] hover:text-[#1E1D26] dark:text-[#C4BCE4] dark:hover:text-[#F8F7FD] transition-colors"
                >
                  Cash
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={heroMode === 'networth'}
                  onPointerEnter={() => void loadOverviewNetWorthChart()}
                  onFocus={() => void loadOverviewNetWorthChart()}
                  onClick={() => {
                    triggerHaptic('selection');
                    setHeroMode('networth');
                  }}
                  className="no-press inline-flex h-full items-center justify-center whitespace-nowrap rounded-full px-3 sm:px-3.5 text-center text-[#5A5775] hover:text-[#1E1D26] dark:text-[#C4BCE4] dark:hover:text-[#F8F7FD] transition-colors"
                >
                  Net Worth
                </button>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-1 grid grid-cols-2 rounded-full bg-primary text-primary-foreground shadow-xs dark:shadow-none dark:bg-[#C9C1F6] dark:text-[#18142B]"
                  style={{
                    clipPath:
                      heroMode === 'cash'
                        ? 'inset(0 50% 0 0 round 9999px)'
                        : 'inset(0 0 0 50% round 9999px)',
                    transition: prefersReducedMotion
                      ? 'none'
                      : 'clip-path 180ms var(--ease-out)',
                  }}
                >
                  <span className="inline-flex h-full items-center justify-center whitespace-nowrap rounded-full px-3 sm:px-3.5 text-center">
                    Cash
                  </span>
                  <span className="inline-flex h-full items-center justify-center whitespace-nowrap rounded-full px-3 sm:px-3.5 text-center">
                    Net Worth
                  </span>
                </div>
              </div>

              {netWorthDelta && (
                <Tooltip label="Net worth change vs. last month">
                  <button
                    type="button"
                    onClick={() => onNavigate('portfolio')}
                    className={`inline-flex min-h-[34px] items-center gap-1 rounded-full bg-white/82 px-3 text-[11px] font-semibold tabular-nums transition-colors ${
                      netWorthDelta.diff === 0
                        ? 'text-[#514E66] dark:bg-[rgba(213,207,255,0.10)] dark:text-[#C4BCE4]'
                        : netWorthDelta.diff > 0
                          ? 'text-cf-pos dark:bg-[var(--cf-pos-soft)] dark:hover:brightness-110'
                          : 'text-cf-neg dark:bg-[var(--cf-neg-soft)] dark:hover:brightness-110'
                    }`}
                  >
                    {netWorthDelta.diff >= 0 ? (
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    ) : (
                      <TrendingDown className="h-3.5 w-3.5" />
                    )}
                    <span>{formatPercent(netWorthDelta.pct, true)}</span>
                    <span className="hidden sm:inline font-normal opacity-80">vs last mo</span>
                  </button>
                </Tooltip>
              )}
            </div>

            {/* Main Balance + Quiet View Wallets Corner Link */}
            <div className="mt-2.5 sm:mt-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] sm:text-xs font-normal text-[#6E6C7A] dark:text-[#9A9AA3]">
                  {heroMode === 'cash'
                    ? `Across ${liquidWallets.length} ${liquidWallets.length === 1 ? 'wallet' : 'wallets'}`
                    : 'Cash + investments minus liabilities'}
                </p>
                <div className="flex items-center gap-1.5 shrink-0">
                  {showPaydayNudge && onOpenPaydaySplit && (
                    <button
                      type="button"
                      onClick={onOpenPaydaySplit}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-white/80 dark:bg-white/[0.08] px-3 text-[11px] font-semibold text-brand-ink hover:opacity-90 transition"
                    >
                      Split Payday
                    </button>
                  )}
                  <button
                    type="button"
                    data-overview-view-wallets
                    onClick={() => onNavigate('accounts')}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-full px-2 -mr-2 text-[11px] sm:text-xs font-semibold text-brand-ink hover:underline"
                  >
                    <span>View wallets</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <HeroLiveMoney amount={heroMode === 'cash' ? readyCashTotal : netWorth} currency={currency} />
            </div>

            {/* Blended Net Worth mini chart when switched to Net Worth mode */}
            {heroMode === 'networth' && (
              <div className="mt-3 rounded-2xl bg-white/78 dark:bg-[rgba(213,207,255,0.08)] border border-brand-ink/[0.1] dark:border-transparent p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[#514E66] dark:text-[#B5AED4]">
                    6-Month Net Worth
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('portfolio')}
                    className="inline-flex min-h-[32px] items-center gap-1 font-semibold text-brand-ink hover:underline"
                  >
                    <span>Full breakdown</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
                <div className="h-20 w-full">
                  <Suspense fallback={<div className="shimmer-block h-full w-full rounded-xl" />}>
                    <LiveOverviewNetWorthChart
                      data={trendData}
                      isDark={isDark}
                      isPositive={isPositiveNetWorthTrend}
                      currency={currency}
                    />
                  </Suspense>
                </div>
              </div>
            )}

            {/* Inner Safe to Spend Payday Horizon Runway Strip */}
            {showSafeToSpend && (() => {
              const daysLeft = Math.max(1, safeToSpend.daysUntilPayday);
              const cycleSpan = Math.max(daysLeft, 15);
              const elapsedPct = Math.max(8, Math.min(94, ((cycleSpan - daysLeft) / cycleSpan) * 100));
              const dailyAllowance = safeToSpend.safeToSpend > 0 ? safeToSpend.safeToSpend / daysLeft : 0;
              const overDailyPace = !isShortfall && dailyAllowance > 0 && last7DaysSpend.todayAmount > dailyAllowance;

              return (
                <div
                  className={`mt-3.5 rounded-2xl border px-3.5 py-2.5 text-xs transition ${
                    isShortfall
                      ? 'bg-[#FFF0F2] dark:bg-[rgba(242,109,99,0.14)] border-[#E04F5F]/30 dark:border-[rgba(242,109,99,0.32)] text-[#9B2233] dark:text-[#FCA5A5]'
                      : 'safe-to-spend-lilac bg-white/82 dark:bg-[rgba(213,207,255,0.08)] border-brand-ink/[0.12] dark:border-[rgba(213,207,255,0.14)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <Sparkles
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isShortfall || overDailyPace ? 'text-cf-neg' : 'text-brand-ink dark:text-[#D5CFFF]'
                        }`}
                      />
                      <span
                        className={`font-medium ${
                          isShortfall
                            ? 'text-[#9B2233] dark:text-[#FCA5A5]'
                            : 'text-[#3B3654] dark:text-[#C4BCE4]'
                        }`}
                      >
                        {isShortfall ? 'Shortfall' : 'Safe to Spend'}
                      </span>
                      <strong
                        className={`tabular-nums font-semibold ${
                          isShortfall
                            ? 'text-[#9B2233] dark:text-[#FECACA]'
                            : 'text-[#1E1D26] dark:text-[#F4F3FA]'
                        }`}
                      >
                        <LiveMoney amount={safeToSpend.safeToSpend} currency={currency} asMoneyText />
                      </strong>
                    </span>

                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('selection');
                        setSafeMathOpen((v) => !v);
                      }}
                      className={`inline-flex min-h-[30px] items-center gap-1 rounded-full px-1.5 -mr-1.5 text-[11px] font-semibold hover:underline shrink-0 ${
                        isShortfall ? 'text-cf-neg' : 'text-brand-ink dark:text-[#D5CFFF]'
                      }`}
                    >
                      <span>{safeToSpend.daysUntilPayday}d left</span>
                      <ChevronDown
                        className={`h-3 w-3 transition-transform ${safeMathOpen ? 'rotate-180' : ''}`}
                      />
                    </button>
                  </div>

                  {/* Payday Horizon Segmented Daily Runway Ruler */}
                  <div className="mt-2.5 space-y-2" data-payday-runway>
                    {(() => {
                      const totalTicks = 15;
                      const pctFilled = isShortfall ? shortfallProgressPct : elapsedPct;
                      const todayIdx = Math.min(
                        totalTicks - 1,
                        Math.max(0, Math.round((pctFilled / 100) * (totalTicks - 1)))
                      );
                      return (
                        <div
                          className="flex items-end gap-[3px] h-4 w-full"
                          aria-label={`${safeToSpend.daysUntilPayday} days left until payday`}
                        >
                          {Array.from({length: totalTicks}, (_, i) => {
                            const isPast = i < todayIdx;
                            const isToday = i === todayIdx;
                            return (
                              <span
                                key={i}
                                className={`flex-1 rounded-full ${
                                  isToday
                                    ? isShortfall
                                      ? 'h-4 bg-cf-neg shadow-[0_0_8px_rgba(200,64,80,0.55)]'
                                      : overDailyPace
                                        ? 'h-4 bg-[#E88A38] dark:bg-[#F5A75C] shadow-[0_0_8px_rgba(232,138,56,0.5)]'
                                        : 'h-4 bg-brand-ink dark:bg-[#B8A8FF] shadow-[0_0_8px_rgba(99,85,216,0.5)]'
                                    : isPast
                                      ? isShortfall
                                        ? 'h-2 bg-cf-neg/65'
                                        : overDailyPace
                                          ? 'h-2 bg-[#E88A38]/65 dark:bg-[#F5A75C]/65'
                                          : 'h-2 bg-brand-track/75'
                                      : 'h-2 bg-[#E4E0F7] dark:bg-white/[0.1]'
                                }`}
                              />
                            );
                          })}
                        </div>
                      );
                    })()}
                    <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums text-[#6B6780] dark:text-[#A39EBE]">
                      <span className="inline-flex items-center gap-1 font-medium">
                        {isShortfall ? (
                          <span className="text-cf-neg font-semibold">
                            Short by{' '}
                            <LiveMoney amount={Math.abs(safeToSpend.safeToSpend)} currency={currency} whole />
                          </span>
                        ) : (
                          <>
                            <span className="font-semibold text-[#1E1D26] dark:text-[#F2F2F3]">
                              <LiveMoney amount={dailyAllowance} currency={currency} whole />
                            </span>
                            <span>/day safe pace</span>
                          </>
                        )}
                      </span>
                      <span className="rounded-full bg-[#EFEAFE] dark:bg-white/[0.07] px-2 py-0.5 text-[10px] font-semibold text-[#4333A8] dark:text-[#D5CFFF]">
                        Payday {formatShortDate(safeToSpend.nextPaydayISO)}
                      </span>
                    </div>
                  </div>

                  <div
                    className="stakd-collapse"
                    data-open={safeMathOpen ? 'true' : 'false'}
                    aria-hidden={!safeMathOpen}
                  >
                    <div className="stakd-collapse-inner">
                      <div
                        className={`mt-2.5 pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums ${
                          isShortfall
                            ? 'border-[#E04F5F]/20 dark:border-[rgba(242,109,99,0.22)] text-[#9B2233] dark:text-[#FCA5A5]'
                            : 'border-black/[0.06] dark:border-[rgba(213,207,255,0.14)] text-[#514E66] dark:text-[#BDB5DC]'
                        }`}
                      >
                        <span>
                          Cash <LiveMoney amount={safeToSpend.liquidTotal} currency={currency} />
                        </span>
                        <span>
                          − {safeToSpend.upcomingBills.length}{' '}
                          {safeToSpend.upcomingBills.length === 1 ? 'bill' : 'bills'} (
                          <LiveMoney amount={safeToSpend.billsTotal} currency={currency} />)
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>

      {/* MOBILE ABOVE-THE-FOLD: 1-Tap Routines Strip */}
      <section data-tour="overview-routines-mobile" className="md:hidden space-y-2">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#738291] dark:text-[#8A99A8]">
            1-Tap Routines
          </span>
          <button
            type="button"
            onClick={() => (onOpenManageRoutines ? onOpenManageRoutines() : onNavigate('recurring'))}
            className="inline-flex min-h-[34px] items-center rounded-full px-2 -mr-2 text-xs font-semibold text-brand-ink"
          >
            {routines.length > 0 ? 'Manage' : 'Set up'}
          </button>
        </div>

        {routines.length > 0 ? (
          <div className="mobile-h-scroll scroll-fade-x snap-x snap-proximity flex gap-2 overflow-x-auto pb-1 pr-6 no-scrollbar">
            {routines.map((routine) => {
              const total = getRoutineTotal(routine);
              return (
                <button
                  key={routine.id}
                  type="button"
                  onClick={() => handleRunRoutine(routine)}
                  className="snap-start shrink-0 max-w-[240px] inline-flex items-center gap-2.5 rounded-2xl border border-[#15102A]/[0.07] dark:border-[var(--border-subtle)] bg-white dark:bg-[var(--surface-card)] pl-2.5 pr-3 py-2"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-accent text-brand-ink">
                    <CategoryIcon icon={routine.icon} className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1 text-left">
                    <p
                      title={routine.name}
                      className="text-xs font-semibold leading-tight truncate text-[#141224] dark:text-[#F4F3FB]"
                    >
                      {routine.name}
                    </p>
                    <p className="text-[10px] text-[#76728C] dark:text-[#9A95B5] tabular-nums">
                      <LiveMoney amount={total} currency={currency} whole />
                    </p>
                  </div>
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Play className="h-2.5 w-2.5 translate-x-[0.5px]" weight="fill" />
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => (onOpenManageRoutines ? onOpenManageRoutines() : onNavigate('recurring'))}
            className="w-full flex items-center justify-between gap-2 rounded-2xl border border-dashed border-brand-ink/30 bg-white/80 dark:bg-[var(--surface-card)] px-3.5 py-2.5 text-xs font-medium text-[#514E66] dark:text-[#B8B3D2]"
          >
            <span className="inline-flex items-center gap-2">
              <Plus className="h-3.5 w-3.5 text-brand-ink" />
              <span>Create a 1-tap routine (e.g. Commute or Coffee)</span>
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-brand-ink" />
          </button>
        )}
      </section>

      {/* CONDITIONAL MOBILE "NEXT UP" STRIP — Hidden completely on quiet days */}
      {mobileNextUp && (
        <section className="md:hidden">
          {mobileNextUp.kind === 'bill' && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-brand-ink/[0.14] bg-accent/65 dark:bg-[var(--surface-card)] px-3.5 py-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Calendar className="h-3.5 w-3.5 shrink-0 text-brand-ink" />
                <span className="font-semibold truncate text-[#141224] dark:text-white">
                  Next bill: {mobileNextUp.bill.title}
                </span>
                <span className="text-[11px] text-[#514E66] dark:text-[#9A9AA3] shrink-0 tabular-nums">
                  · {formatShortDate(mobileNextUp.bill.nextDueDate)}
                </span>
              </div>
              <button
                type="button"
                disabled={payingBillId === mobileNextUp.bill.id}
                onClick={() => void handleMarkBillPaid(mobileNextUp.bill)}
                aria-label={`Mark ${mobileNextUp.bill.title} paid`}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#15102A]/12 dark:border-white/14 bg-white dark:bg-[var(--surface-elevated)] px-3 text-xs font-semibold tabular-nums text-[#141224] dark:text-[#F2F2F3] hover:border-brand-ink/40 shrink-0"
              >
                {payingBillId === mobileNextUp.bill.id ? (
                  '...'
                ) : (
                  <>
                    <LiveMoney
                      amount={mobileNextUp.bill.amount}
                      currency={mobileNextUp.bill.currency}
                      whole
                    />
                    <Check className="h-3.5 w-3.5 text-brand-ink" weight="bold" />
                  </>
                )}
              </button>
            </div>
          )}

          {mobileNextUp.kind === 'payday' && onOpenPaydaySplit && (
            <button
              type="button"
              onClick={onOpenPaydaySplit}
              className="w-full flex items-center justify-between gap-2 rounded-2xl border border-brand-ink/[0.16] bg-accent/70 dark:bg-[var(--surface-card)] px-3.5 py-2.5 text-xs font-semibold text-brand-ink"
            >
              <span className="inline-flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Payday arrived · Split your sweldo in 30s</span>
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}

          {mobileNextUp.kind === 'owed' && (
            <button
              type="button"
              onClick={() => onNavigate('receivables')}
              className="w-full flex items-center justify-between gap-2 rounded-2xl border border-[var(--cf-pos)]/20 bg-cf-pos-soft px-3.5 py-2 text-xs font-semibold text-cf-pos"
            >
              <span className="inline-flex items-center gap-2">
                <Banknote className="h-3.5 w-3.5" />
                <span>
                  To collect: <LiveMoney amount={openReceivablesSummary.total} currency={currency} /> ({openReceivablesSummary.count})
                </span>
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}

          {mobileNextUp.kind === 'low' && (
            <button
              type="button"
              onClick={() => onNavigate('accounts')}
              className="w-full flex items-center justify-between gap-2 rounded-2xl border border-amber-500/25 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300"
            >
              <span className="truncate">
                Low balance: {mobileNextUp.account.name} (
                <LiveMoney
                  amount={mobileNextUp.account.balance}
                  currency={mobileNextUp.account.currency}
                  whole
                />
                )
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </button>
          )}
        </section>
      )}

        {/* MOBILE: Compact 2-column 7-day bar chart + spend switcher strip */}
        <div className="md:hidden">{renderMobileSpendStrip()}</div>

        {/* Recent Activity Card (Unnested rows, tight day-group spacing, time-only under date headers) */}
        <div
          data-overview-recent-activity
          className="surface-card rounded-[24px] sm:rounded-[28px] p-3 sm:p-4 space-y-2 sm:space-y-2.5 min-w-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h2 className="font-display text-sm sm:text-base font-semibold tracking-[-0.02em] text-[#1E1D26] dark:text-[#F2F2F3]">
              Recent Activity
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="text-xs font-semibold text-brand-ink hover:underline"
            >
              See all
            </button>
          </div>

          {groupedRecentActivity.groups.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <p className="text-sm font-medium text-[#514E66] dark:text-[#9A9AA3] text-pretty">
                No transactions logged yet.
              </p>
              <button
                type="button"
                onClick={onOpenAddTransaction}
                className="btn-primary inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5" weight="bold" />
                <span>Log first entry</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {groupedRecentActivity.groups.map((group) => (
                <div key={group.date} className="space-y-0.5">
                  <p className="px-2 sm:px-2.5 text-[10px] font-bold uppercase tracking-wider text-[#76728C] dark:text-[#8E8F94]">
                    {group.label}
                  </p>
                  <div className="space-y-0.5">
                    {group.items.map((tx) => {
                      const cat = categoryMap.get(tx.categoryId);
                      const actorName = tx.loggedByName || 'You';
                      const isOwnedTx = !user || tx.ownerId === user.uid;
                      return (
                        <TransactionRow
                          key={tx.id}
                          tx={tx}
                          category={cat}
                          account={tx.accountId ? accountMap.get(tx.accountId) : undefined}
                          toAccount={tx.toAccountId ? accountMap.get(tx.toAccountId) : undefined}
                          displayAccountName={tx.accountName}
                          displayToAccountName={tx.toAccountName}
                          displayCategoryName={tx.categoryName}
                          currency={currency}
                          fxRates={fxRates}
                          privacyMode={privacyMode}
                          hideDate
                          togetherSpaceName={togetherSpace?.name}
                          showMemberAvatar={showMemberAvatar}
                          actorName={actorName}
                          swipeDisabled={!isOwnedTx}
                          onSwipeEdit={onEditTransaction}
                          onSwipeDelete={handleOverviewSwipeDelete}
                          onSelect={setViewingTx}
                          onActionClick={handleOverviewRowAction}
                          actionAriaLabel={`Edit ${tx.merchant}`}
                          onViewReceipt={onViewReceipt}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        </div>

        {/* RIGHT COLUMN (40% Desktop/Tablet — independent stack: 1-Tap Routines -> Upcoming Bills -> Spending Pulse at bottom) */}
        <div
          data-overview-right-col
          className="hidden md:flex md:col-span-5 flex-col gap-4 min-w-0"
        >
          {/* 1-Tap Routines */}
          <section data-tour="overview-routines-desktop" className="surface-card rounded-[28px] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold tracking-[-0.02em] text-[#1E1D26] dark:text-[#F2F1FA]">
                1-Tap Routines
              </h2>
              <button
                type="button"
                onClick={() => (onOpenManageRoutines ? onOpenManageRoutines() : onNavigate('recurring'))}
                className="text-xs font-semibold text-brand-ink hover:underline"
              >
                Manage
              </button>
            </div>

            {routines.length === 0 ? (
              <button
                type="button"
                onClick={() => (onOpenManageRoutines ? onOpenManageRoutines() : onNavigate('recurring'))}
                className="w-full flex items-center justify-between gap-2 rounded-xl border border-dashed border-brand-ink/30 bg-[#F8F7FC] dark:bg-[var(--surface-recessed)] px-3.5 py-3 text-xs font-medium text-[#514E66] dark:text-[#B8B3D2] hover:border-brand-ink/55 transition"
              >
                <span className="inline-flex items-center gap-2">
                  <Plus className="h-4 w-4 text-brand-ink" />
                  <span>Add a 1-tap routine (Commute, Coffee, Gym)</span>
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-brand-ink" />
              </button>
            ) : (
              <div className="space-y-2">
                {routines.slice(0, 4).map((routine) => {
                  const total = getRoutineTotal(routine);
                  return (
                    <button
                      key={routine.id}
                      type="button"
                      onClick={() => handleRunRoutine(routine)}
                      className="w-full flex items-center justify-between gap-2.5 rounded-xl bg-[#F8F7FC] dark:bg-[var(--surface-elevated)] hover:bg-accent/70 dark:hover:bg-[#2A2B2E] px-3.5 py-2.5 text-left transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent text-brand-ink">
                          <CategoryIcon icon={routine.icon} className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate text-[#141224] dark:text-white">
                            {routine.name}
                          </p>
                          <p className="text-[11px] text-[#76728C] dark:text-[#9A95B5] tabular-nums truncate">
                            {routine.legs.length} {routine.legs.length === 1 ? 'item' : 'items'} ·{' '}
                            <LiveMoney amount={total} currency={currency} />
                          </p>
                        </div>
                      </div>
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <Play className="h-3 w-3 translate-x-[0.5px]" weight="fill" />
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Upcoming Bills + Owed to You */}
          <section className="surface-card rounded-[28px] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold tracking-[-0.02em] text-[#1E1D26] dark:text-[#F2F1FA]">
                Upcoming Bills
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('recurring')}
                className="text-xs font-semibold text-brand-ink hover:underline whitespace-nowrap"
              >
                {dueSoonBills.length > 0 ? (
                  <>
                    Total{' '}
                    <span className="tabular-nums">
                      <LiveMoney
                        amount={dueSoonBills.slice(0, 3).reduce((sum, b) => sum + b.amount, 0)}
                        currency={currency}
                        whole
                      />
                    </span>
                  </>
                ) : (
                  'Schedule'
                )}
              </button>
            </div>

            {dueSoonBills.length === 0 ? (
              <p className="text-xs text-[#76728C] dark:text-[#8E89A8] py-1">
                No bills due in the next 5 days.
              </p>
            ) : (
              <div className="space-y-2">
                {dueSoonBills.slice(0, 3).map((bill) => {
                  const billCat = categoryMap.get(bill.categoryId);
                  const billTone = billCat
                    ? CATEGORY_COLOR_META[billCat.color] ?? CATEGORY_COLOR_META.indigo
                    : CATEGORY_COLOR_META.indigo;
                  return (
                  <div
                    key={bill.id}
                    className="flex items-center justify-between gap-2.5 rounded-xl bg-[#F8F7FC] dark:bg-[var(--surface-elevated)] px-3 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`icon-squircle flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.06] ${billTone.bg} ${billTone.text}`}
                      >
                        <CategoryIcon icon={billCat?.icon ?? 'receipt'} className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold truncate text-[#141224] dark:text-white">
                          {bill.title}
                        </p>
                        <p className="text-[11px] text-[#76728C] dark:text-[#9A95B5]">
                          Due {formatShortDate(bill.nextDueDate)}
                          {bill.accountName ? ` · ${bill.accountName}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-semibold tabular-nums text-[#141224] dark:text-[#F4F3FB] whitespace-nowrap">
                        <LiveMoney amount={bill.amount} currency={bill.currency} whole />
                      </span>
                      <Tooltip label="Mark bill paid">
                        <button
                          type="button"
                          disabled={payingBillId === bill.id}
                          onClick={() => void handleMarkBillPaid(bill)}
                          aria-label={`Mark ${bill.title} paid`}
                          className="inline-flex h-7 items-center justify-center gap-1 rounded-lg border border-[#15102A]/10 dark:border-white/12 bg-white dark:bg-[#2A2B2E] px-2 text-[11px] font-medium text-[#4E5D6C] dark:text-[#D1D1D6] hover:border-brand-ink/40 hover:text-brand-ink transition-colors shrink-0"
                        >
                          <Check className="h-3 w-3" weight="bold" />
                          <span>{payingBillId === bill.id ? '…' : 'Pay'}</span>
                        </button>
                      </Tooltip>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}

            {openReceivablesSummary.count > 0 && (
              <div className="pt-2.5 border-t border-[#15102A]/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6E6C7A] dark:text-[#9A95B5]">
                  <Banknote className="h-3.5 w-3.5 text-cf-pos shrink-0" />
                  <span>To collect</span>
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('receivables')}
                  className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums text-cf-pos hover:underline"
                >
                  <LiveMoney amount={openReceivablesSummary.total} currency={currency} />
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            )}
          </section>

          {renderSpendingPulseCard(false)}
        </div>
      </section>

      <TransactionDetailSheet
        open={Boolean(viewingTx)}
        tx={viewingTx}
        category={viewingTx ? categoryMap.get(viewingTx.categoryId) : undefined}
        account={viewingTx?.accountId ? accountMap.get(viewingTx.accountId) : undefined}
        toAccount={viewingTx?.toAccountId ? accountMap.get(viewingTx.toAccountId) : undefined}
        cashbackAccount={
          viewingTx?.cashbackAccountId ? accountMap.get(viewingTx.cashbackAccountId) : undefined
        }
        currency={currency}
        privacyMode={privacyMode}
        useSupabaseReceipts={Boolean(user && !isPublicDemo && isSupabaseConfigured)}
        togetherSpaceName={togetherSpace?.name}
        isReadOnly={Boolean(viewingTx && user && viewingTx.ownerId !== user.uid)}
        onClose={() => setViewingTx(null)}
        onEdit={(target) => {
          setViewingTx(null);
          onEditTransaction(target);
        }}
        onDuplicate={(target) => {
          setViewingTx(null);
          handleOverviewDuplicate(target);
        }}
        onDelete={(target) => {
          setViewingTx(null);
          handleOverviewSwipeDelete(target);
        }}
        onViewReceipt={onViewReceipt}
      />
    </div>
  );
};
