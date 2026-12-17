import React, {Suspense, lazy, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Calendar,
  Check,
  ChevronDown,
  Compass,
  Copy,
  FileText,
  Gift,
  Play,
  Plus,
  Scale,
  Sparkles,
  TrendingDown,
  Wallet,
  X,
} from '../components/icons';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';
import {AccountLogo} from '../components/AccountLogo';
import {CategoryIcon} from '../components/CategoryIcon';
import {MerchantLogo} from '../components/MerchantLogo';
import {MoneyText} from '../components/MoneyText';
import {SheetModal} from '../components/SheetModal';
import {Tooltip} from '../components/Tooltip';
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
const LazyOverviewNetWorthChart = lazy(loadOverviewNetWorthChart);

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
  computeAccountReconciliation,
  computeCashbackSummary,
  computeSafeToSpend,
  isAccountLowBalance,
  isExcludedFromCashflow,
  resolveAccountLiquidityTier,
} from '../lib/financeMetrics';
import {isPaydayWindow} from '../lib/paydaySplit';
import {MOTION_EASINGS} from '../lib/fluidPhysics';
import {triggerHaptic} from '../lib/haptics';
import {getRoutineTotal} from '../lib/routines';
import {resolveTransactionBaseAmount} from '../lib/ledgerEngine';
import {
  formatCurrency,
  formatDayHeading,
  formatFullTodayLabel,
  formatMonthLabel,
  formatNumericInput,
  formatShortMonthYear,
  formatPercent,
  formatShortDate,
  formatTimeLabel,
  getAvatarColorClass,
  getCurrentMonthKey,
  getCurrentTimeHHMM,
  getFirstName,
  getGreeting,
  getInitials,
  getTodayISO,
  parseNumericInput,
  shiftIsoDate,
  shiftMonthKey,
} from '../lib/format';
import {
  CATEGORY_COLOR_META,
  type Account,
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
  onOpenPaydaySplit,
  onOpenManageRoutines,
  onStartTour,
}) => {
  const {user, profile} = useFinanceAuth();
  const {
    spaceMembers,
    currency,
    dateFormat,
    theme,
    showSafeToSpend,
    paydaySchedule,
    fxRates,
    convertToBase,
  } = useFinanceUI();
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
    logRoutinePreset,
    reconcileAccountBalance,
    seedSampleData,
    updatePreferences,
  } = useFinanceActions();
  const prefersReducedMotion = useReducedMotion();

  const [heroMode, setHeroMode] = useState<'cash' | 'networth'>('cash');
  const [walletsOpen, setWalletsOpen] = useState(false);
  const [filterAccountId, setFilterAccountId] = useState<string | null>(null);
  const [safeMathOpen, setSafeMathOpen] = useState(false);
  const [selectedPulseIdx, setSelectedPulseIdx] = useState<number | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [payingBillId, setPayingBillId] = useState<string | null>(null);
  const [duplicatingTxId, setDuplicatingTxId] = useState<string | null>(null);
  const [justDuplicatedTxId, setJustDuplicatedTxId] = useState<string | null>(null);
  const duplicatedTimerRef = useRef<number | null>(null);
  const [checkInOpen, setCheckInOpen] = useState(false);

  useEffect(() => {
    return () => {
      if (duplicatedTimerRef.current !== null) {
        window.clearTimeout(duplicatedTimerRef.current);
      }
    };
  }, []);
  const [checkInAccountId, setCheckInAccountId] = useState('');
  const [checkInActualInput, setCheckInActualInput] = useState('');
  const [checkInNote, setCheckInNote] = useState('');
  const [savingCheckIn, setSavingCheckIn] = useState(false);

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

  const pinnedWallets = useMemo(() => liquidWallets.slice(0, 6), [liquidWallets]);

  const hasLowStoredValue = useMemo(
    () =>
      accounts.some(
        (acc) =>
          !acc.archived &&
          acc.accountType === 'stored_value' &&
          (!user || acc.ownerId === user.uid) &&
          isAccountLowBalance(acc)
      ),
    [accounts, user]
  );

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

  const showPaydayNudge = useMemo(
    () =>
      Boolean(onOpenPaydaySplit) &&
      isPaydayWindow(todayISO, paydaySchedule, profile?.paydaySplitPlan?.lastSplitDate),
    [onOpenPaydaySplit, todayISO, paydaySchedule, profile?.paydaySplitPlan?.lastSplitDate]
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
    const startISO = shiftIsoDate(todayISO, -13);
    for (const tx of transactions) {
      if (tx.type !== 'expense' || isExcludedFromCashflow(tx)) continue;
      if (tx.date < startISO || tx.date > todayISO) continue;
      const amt = resolveTransactionBaseAmount(tx, currency, fxRates);
      byDate.set(tx.date, (byDate.get(tx.date) ?? 0) + amt);
    }
    const days: {iso: string; shortLabel: string; amount: number; isToday: boolean}[] = [];
    for (let i = 13; i >= 0; i--) {
      const iso = shiftIsoDate(todayISO, -i);
      days.push({
        iso,
        shortLabel: formatShortDate(iso, dateFormat),
        amount: Math.round((byDate.get(iso) ?? 0) * 100) / 100,
        isToday: iso === todayISO,
      });
    }
    const total14d = days.reduce((sum, d) => sum + d.amount, 0);
    const max14d = Math.max(1, ...days.map((d) => d.amount));
    const avgPerDay = total14d / 14;
    return {days, total14d, max14d, avgPerDay};
  }, [transactions, todayISO, fxRates, currency, dateFormat]);

  // Recent Activity: Respects wallet tap-to-filter & groups strictly by calendar day
  const activeFilterAccount = useMemo(
    () => (filterAccountId ? accounts.find((a) => a.id === filterAccountId) ?? null : null),
    [accounts, filterAccountId]
  );

  const groupedRecentActivity = useMemo(() => {
    // Transactions are already date-descending in FinanceContext; pick top 8 in O(N) without copying/sorting 1,000+ rows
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
      if (filterAccountId && tx.accountId !== filterAccountId && tx.toAccountId !== filterAccountId) {
        continue;
      }
      totalCount += 1;
      if (top.length < 8) {
        top.push(tx);
        if (top.length === 8) top.sort(cmp);
      } else if (cmp(tx, top[7]) < 0) {
        top[7] = tx;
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
  }, [transactions, filterAccountId, todayISO, yesterdayISO, dateFormat]);

  // Set Actual Balance state helpers
  const activePersonalAccounts = useMemo(
    () => personalAccounts.filter((a) => !a.archived),
    [personalAccounts]
  );

  const selectedCheckInAccount = useMemo(
    () =>
      activePersonalAccounts.find((a) => a.id === checkInAccountId) ??
      activePersonalAccounts[0] ??
      null,
    [activePersonalAccounts, checkInAccountId]
  );

  const checkInPocketsTotal = useMemo(() => {
    if (!selectedCheckInAccount || selectedCheckInAccount.scope === 'together') return 0;
    return accountPocketsMap.get(selectedCheckInAccount.id) ?? 0;
  }, [selectedCheckInAccount, accountPocketsMap]);

  const parsedCheckInActual = parseNumericInput(checkInActualInput);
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
    const accPockets = account.scope !== 'together' ? accountPocketsMap.get(account.id) ?? 0 : 0;
    const recorded = Math.round((account.balance + accPockets) * 100) / 100;
    setCheckInAccountId(account.id);
    setCheckInActualInput(formatNumericInput(recorded));
  };

  const openCheckInModal = (account?: Account) => {
    const target = account ?? activePersonalAccounts[0];
    if (!target) {
      onNavigate('accounts');
      return;
    }
    triggerHaptic('selection');
    const accPockets = target.scope !== 'together' ? accountPocketsMap.get(target.id) ?? 0 : 0;
    const recorded = Math.round((target.balance + accPockets) * 100) / 100;
    setCheckInAccountId(target.id);
    setCheckInActualInput(formatNumericInput(recorded));
    setCheckInNote('');
    setCheckInOpen(true);
  };

  const handleSaveCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCheckInAccount || !Number.isFinite(parsedCheckInActual) || savingCheckIn) return;
    if (!checkInPreview || Math.abs(checkInPreview.delta) < 0.005) {
      toast(`${selectedCheckInAccount.name} is already up to date.`);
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
      toast.success(
        `Updated ${selectedCheckInAccount.name} (${delta > 0 ? '+' : '−'}${formatCurrency(
          Math.abs(delta),
          selectedCheckInAccount.currency
        )}).`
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
        date: todayISO,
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
      setJustDuplicatedTxId(tx.id);
      if (duplicatedTimerRef.current !== null) {
        window.clearTimeout(duplicatedTimerRef.current);
      }
      duplicatedTimerRef.current = window.setTimeout(() => {
        setJustDuplicatedTxId((prev) => (prev === tx.id ? null : prev));
        duplicatedTimerRef.current = null;
      }, 1200);
      toast.success(`Logged ${tx.merchant} again for today.`, {
        duration: 4800,
        ...(created
          ? {
              action: {
                label: 'Undo',
                onClick: () => {
                  void deleteTransaction(created).then(() => {
                    toast(`Removed ${tx.merchant}.`);
                  });
                },
              },
            }
          : {}),
      });
    } finally {
      setDuplicatingTxId(null);
    }
  };

  const handleRunRoutine = (routine: RoutinePreset) => {
    triggerHaptic('impact');
    void logRoutinePreset(routine).then(({count, total, createdTransactions, spaceName}) => {
      if (count <= 0) {
        triggerHaptic('warning');
        toast.error(`Could not log ${routine.name}. Add an active wallet first.`);
        return;
      }
      if (
        filterAccountId &&
        createdTransactions?.length &&
        !createdTransactions.some((t) => t.accountId === filterAccountId)
      ) {
        setFilterAccountId(null);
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
  const greetingText = getGreeting(new Date(), {isPayday: showPaydayNudge});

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

  const renderSpendingPulseCard = (compactMobile = false) => (
    <section
      className={`surface-card ${
        compactMobile ? 'rounded-[22px] p-4' : 'rounded-[28px] p-5 sm:p-6'
      } flex flex-col justify-between`}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold tracking-[-0.02em] text-[#1E1D26] dark:text-[#F2F1FA]">
            14-Day Spending Pulse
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
    <div className="space-y-4 sm:space-y-6 pb-4">
      {/* Dynamic Context Greeting + Date (Desktop Privacy Eye & Bell sit cleanly at top-right) */}
      <div className="flex items-start justify-between gap-3 lg:pr-24">
        <div className="min-w-0">
          <h1
            dir="auto"
            className="font-display text-xl sm:text-3xl font-medium tracking-[-0.02em] text-[#1E1D26] dark:text-[#F2F1FA] break-words [overflow-wrap:anywhere]"
          >
            {greetingText}, {firstName}
          </h1>
          <p className="mt-0.5 sm:mt-1 text-xs sm:text-sm text-[#6E6C7A] dark:text-[#8A99A8]">
            {formatFullTodayLabel()}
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
                    className="min-h-[42px] rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] px-4 text-xs sm:text-sm font-medium text-[#111820] dark:text-[#F1F5F9] whitespace-nowrap"
                  >
                    Start Fresh
                  </button>
                </div>
              </div>
            </section>
          </motion.div>
        )}
      </AnimatePresence>

      {/* TOP BENTO ROW: Single Lilac Hero Card (60% Tablet/Desktop) + 14-Day Spending Pulse (40%) */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        {/* SINGLE SOFT LILAC HERO CARD */}
        <div
          data-overview-hero-card
          className="md:col-span-7 surface-hero surface-hero-overview rounded-[26px] sm:rounded-[28px] p-4 sm:p-6 text-[#1E1D26] dark:text-[#F7F6FC] flex flex-col justify-between min-w-0"
        >
          <div>
            {/* Segmented Toggle (Ready Cash | Net Worth) + Trend Pill */}
            <div className="flex items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Hero balance view"
                className="relative inline-grid grid-cols-2 rounded-full bg-white/80 dark:bg-[rgba(213,207,255,0.10)] p-0.5 text-xs font-semibold border border-brand-ink/[0.1] dark:border-transparent"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={heroMode === 'cash'}
                  onClick={() => {
                    triggerHaptic('selection');
                    setHeroMode('cash');
                  }}
                  className="no-press inline-flex items-center justify-center whitespace-nowrap rounded-full px-2.5 sm:px-3 py-1 text-center text-[#5A5775] hover:text-[#1E1D26] dark:text-[#C4BCE4] dark:hover:text-[#F8F7FD] transition-colors"
                >
                  Ready Cash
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
                  className="no-press inline-flex items-center justify-center whitespace-nowrap rounded-full px-2.5 sm:px-3 py-1 text-center text-[#5A5775] hover:text-[#1E1D26] dark:text-[#C4BCE4] dark:hover:text-[#F8F7FD] transition-colors"
                >
                  Net Worth
                </button>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0.5 grid grid-cols-2 rounded-full bg-primary text-primary-foreground shadow-xs dark:shadow-none dark:bg-[#C9C1F6] dark:text-[#18142B]"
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
                  <span className="inline-flex items-center justify-center whitespace-nowrap rounded-full px-2.5 sm:px-3 py-1 text-center">
                    Ready Cash
                  </span>
                  <span className="inline-flex items-center justify-center whitespace-nowrap rounded-full px-2.5 sm:px-3 py-1 text-center">
                    Net Worth
                  </span>
                </div>
              </div>

              {netWorthDelta && (
                <Tooltip label="Net worth change vs. last month">
                  <button
                    type="button"
                    onClick={() => onNavigate('portfolio')}
                    className={`inline-flex items-center gap-1 rounded-full bg-white/82 px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors ${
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

            {/* Main Balance */}
            <div className="mt-3.5 sm:mt-4">
              <p className="text-[11px] sm:text-xs font-normal text-[#6E6C7A] dark:text-[#BDB5DC]">
                {heroMode === 'cash'
                  ? `Across ${liquidWallets.length} liquid ${liquidWallets.length === 1 ? 'wallet' : 'wallets'}`
                  : 'Cash + investments minus liabilities'}
              </p>
              <HeroLiveMoney amount={heroMode === 'cash' ? readyCashTotal : netWorth} currency={currency} />
            </div>

            {/* Solid Net Worth mini chart when switched to Net Worth mode */}
            {heroMode === 'networth' && (
              <div className="mt-3 rounded-2xl bg-white/78 dark:bg-[rgba(213,207,255,0.08)] border border-brand-ink/[0.1] dark:border-transparent p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[#514E66] dark:text-[#B5AED4]">
                    6-Month Net Worth
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('portfolio')}
                    className="inline-flex items-center gap-1 font-semibold text-brand-ink hover:underline"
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

            {/* Inner Safe to Spend Strip (Positive, Shortfall/Negative, or cleanly omitted when OFF) */}
            {showSafeToSpend && (
              <div
                className={`mt-3.5 rounded-2xl border px-3.5 py-2.5 text-xs transition ${
                  isShortfall
                    ? 'bg-[#FFF0F2] dark:bg-[rgba(242,109,99,0.14)] border-[#E04F5F]/30 dark:border-[rgba(242,109,99,0.32)] text-[#9B2233] dark:text-[#FCA5A5]'
                    : 'safe-to-spend-lilac bg-white/82 dark:bg-[rgba(213,207,255,0.08)] border-brand-ink/[0.12] dark:border-[rgba(213,207,255,0.14)]'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-2">
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <Sparkles
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isShortfall ? 'text-cf-neg' : 'text-brand-ink dark:text-[#D5CFFF]'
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
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold hover:underline shrink-0 ${
                      isShortfall ? 'text-cf-neg' : 'text-brand-ink dark:text-[#D5CFFF]'
                    }`}
                  >
                    <span>
                      until {formatShortDate(safeToSpend.nextPaydayISO)} · {safeToSpend.daysUntilPayday}d left
                    </span>
                    <ChevronDown
                      className={`h-3 w-3 transition-transform ${safeMathOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                </div>

                {isShortfall && (
                  <div className="mt-2 space-y-1">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F8D4DA] dark:bg-[rgba(242,109,99,0.22)]">
                      <div
                        className="h-full rounded-full bg-cf-neg"
                        style={{width: `${shortfallProgressPct}%`}}
                      />
                    </div>
                    <p className="text-[11px] opacity-90 text-pretty">
                      Bills before payday exceed liquid cash by{' '}
                      <LiveMoney amount={Math.abs(safeToSpend.safeToSpend)} currency={currency} />.
                    </p>
                  </div>
                )}

                {safeMathOpen && (
                  <div
                    className={`mt-2.5 pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums ${
                      isShortfall
                        ? 'border-[#E04F5F]/20 dark:border-[rgba(242,109,99,0.22)] text-[#9B2233] dark:text-[#FCA5A5]'
                        : 'border-black/[0.06] dark:border-[rgba(213,207,255,0.14)] text-[#514E66] dark:text-[#BDB5DC]'
                    }`}
                  >
                    <span>
                      Ready cash <LiveMoney amount={safeToSpend.liquidTotal} currency={currency} />
                    </span>
                    <span>
                      − {safeToSpend.upcomingBills.length}{' '}
                      {safeToSpend.upcomingBills.length === 1 ? 'bill' : 'bills'} (
                      <LiveMoney amount={safeToSpend.billsTotal} currency={currency} />)
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Hero Footer: Collapsible `X Wallets` Accordion + Check balance + Split Payday */}
          <div className="mt-3.5 pt-3 border-t border-brand-ink/[0.12] dark:border-[rgba(213,207,255,0.10)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                aria-expanded={walletsOpen}
                onClick={() => {
                  triggerHaptic('selection');
                  setWalletsOpen((v) => !v);
                }}
                className="relative inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-white/85 hover:bg-white dark:bg-[rgba(213,207,255,0.10)] dark:hover:bg-[rgba(213,207,255,0.16)] px-3 text-xs font-semibold text-[#34364A] dark:text-[#F2EFFF] transition"
              >
                <Wallet className="h-3.5 w-3.5 text-brand-ink" />
                <span>
                  {liquidWallets.length} {liquidWallets.length === 1 ? 'Wallet' : 'Wallets'}
                </span>
                {hasLowStoredValue && !walletsOpen && (
                  <span
                    title="A stored-value card is below its low-balance alert"
                    className="h-2 w-2 rounded-full bg-[#D97706]"
                    aria-label="Low stored-value balance alert"
                  />
                )}
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${walletsOpen ? 'rotate-180' : ''}`}
                />
              </button>

              <div className="flex items-center gap-1.5">
                {onOpenPaydaySplit && (
                  <button
                    type="button"
                    onClick={onOpenPaydaySplit}
                    className="hidden sm:inline-flex min-h-[34px] items-center rounded-full bg-white/70 hover:bg-white dark:bg-[rgba(213,207,255,0.10)] dark:hover:bg-[rgba(213,207,255,0.16)] px-3 text-xs font-semibold text-[#34364A] dark:text-[#F2EFFF] transition"
                  >
                    Split Payday
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openCheckInModal()}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-white/85 hover:bg-white dark:bg-[rgba(213,207,255,0.18)] dark:hover:bg-[rgba(213,207,255,0.24)] px-3 text-xs font-semibold text-brand-ink dark:text-[#F7F5FF] transition"
                >
                  <Scale className="h-3.5 w-3.5" />
                  <span>Check balance</span>
                </button>
              </div>
            </div>

            {/* Expandable 2-Column Pinned Liquid Wallets Accordion (Exact Whole Pesos + Tap-to-Filter) */}
            <AnimatePresence initial={false}>
              {walletsOpen && (
                <motion.div
                  key="hero-wallets-accordion"
                  initial={prefersReducedMotion ? {opacity: 0} : {opacity: 0, y: -6}}
                  animate={prefersReducedMotion ? {opacity: 1} : {opacity: 1, y: 0}}
                  exit={prefersReducedMotion ? {opacity: 0} : {opacity: 0, y: -4}}
                  transition={{duration: 0.14, ease: MOTION_EASINGS.easeOut}}
                >
                  <div className="pt-3 space-y-2.5">
                    {pinnedWallets.length === 0 ? (
                      <p className="text-xs text-[#54526E] dark:text-[#BDB5DC]">
                        No liquid wallets yet. Add your first bank or e-wallet in Wallets.
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        {pinnedWallets.map(({account, totalInNative, isLow}) => {
                          const selected = filterAccountId === account.id;
                          return (
                            <button
                              key={account.id}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => {
                                triggerHaptic('selection');
                                setFilterAccountId(selected ? null : account.id);
                              }}
                              className={`min-w-0 flex items-center justify-between gap-2 rounded-2xl px-2.5 py-2 text-left transition ${
                                selected
                                  ? 'bg-white dark:bg-[rgba(213,207,255,0.22)] ring-2 ring-brand-ink'
                                  : 'bg-white/85 hover:bg-white dark:bg-[rgba(213,207,255,0.09)] dark:hover:bg-[rgba(213,207,255,0.15)]'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <AccountLogo
                                  preset={account.preset}
                                  name={account.name}
                                  institution={account.institution}
                                  accountType={account.accountType}
                                  color={account.color}
                                  size="xs"
                                />
                                <span className="text-[11px] sm:text-xs font-semibold truncate text-[#141224] dark:text-[#F7F6FC]">
                                  {account.name}
                                </span>
                                {isLow && (
                                  <span
                                    title="Low balance alert"
                                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#D97706]"
                                  />
                                )}
                              </div>
                              <span className="text-[11px] sm:text-xs font-bold tabular-nums shrink-0 text-[#141224] dark:text-[#F7F6FC]">
                                <LiveMoney amount={totalInNative} currency={account.currency} whole />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      {onOpenPaydaySplit ? (
                        <button
                          type="button"
                          onClick={onOpenPaydaySplit}
                          className="sm:hidden inline-flex min-h-[34px] items-center justify-center rounded-xl bg-white/85 dark:bg-[#211D30] dark:border dark:border-[rgba(196,181,253,0.15)] px-3 text-xs font-semibold text-[#34364A] dark:text-[#ECEAF8]"
                        >
                          Split Payday
                        </button>
                      ) : (
                        <span />
                      )}
                      <button
                        type="button"
                        onClick={() => onNavigate('accounts')}
                        className="ml-auto inline-flex min-h-[34px] items-center gap-1 rounded-xl px-2 text-xs font-semibold text-brand-ink hover:underline"
                      >
                        <span>All wallets</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* TABLET & DESKTOP RIGHT BENTO (40%): 14-Day Spending Pulse */}
        <div className="hidden md:block md:col-span-5 min-w-0">{renderSpendingPulseCard(false)}</div>
      </section>

      {/* MOBILE ABOVE-THE-FOLD: 1-Tap Routines Strip */}
      <section className="md:hidden space-y-2">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#738291] dark:text-[#8A99A8]">
            1-Tap Routines
          </span>
          <button
            type="button"
            onClick={() => (onOpenManageRoutines ? onOpenManageRoutines() : onNavigate('recurring'))}
            className="text-xs font-semibold text-brand-ink"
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
            className="w-full flex items-center justify-between gap-2 rounded-2xl border border-dashed border-brand-ink/30 bg-white/80 dark:bg-[#141417] px-3.5 py-2.5 text-xs font-medium text-[#514E66] dark:text-[#B8B3D2]"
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
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-brand-ink/[0.14] bg-accent/65 dark:bg-[#1D1933] px-3.5 py-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Calendar className="h-3.5 w-3.5 shrink-0 text-brand-ink" />
                <span className="font-semibold truncate text-[#141224] dark:text-white">
                  Next bill: {mobileNextUp.bill.title}
                </span>
                <span className="text-[11px] text-[#514E66] dark:text-[#B8B3D2] shrink-0 tabular-nums">
                  · {formatShortDate(mobileNextUp.bill.nextDueDate)}
                </span>
              </div>
              <button
                type="button"
                disabled={payingBillId === mobileNextUp.bill.id}
                onClick={() => void handleMarkBillPaid(mobileNextUp.bill)}
                aria-label={`Mark ${mobileNextUp.bill.title} paid`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#15102A]/12 dark:border-white/14 bg-white dark:bg-[#231F36] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[#141224] dark:text-[#F4F3FB] hover:border-brand-ink/40 shrink-0"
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
                    <Check className="h-3 w-3 text-brand-ink" weight="bold" />
                  </>
                )}
              </button>
            </div>
          )}

          {mobileNextUp.kind === 'payday' && onOpenPaydaySplit && (
            <button
              type="button"
              onClick={onOpenPaydaySplit}
              className="w-full flex items-center justify-between gap-2 rounded-2xl border border-brand-ink/[0.16] bg-accent/70 dark:bg-[#1D1933] px-3.5 py-2.5 text-xs font-semibold text-brand-ink"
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
                  Owed to you: <LiveMoney amount={openReceivablesSummary.total} currency={currency} /> ({openReceivablesSummary.count})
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

      {/* MAIN ROW: RECENT ACTIVITY (60% Tablet/Desktop) + ROUTINES & BILLS (40% Tablet/Desktop) */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        {/* Recent Activity Card (Grouped strictly by Calendar Day) */}
        <div className="md:col-span-7 surface-card rounded-[24px] sm:rounded-[28px] p-4 sm:p-5 space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-sm sm:text-base font-semibold tracking-[-0.02em] text-[#1E1D26] dark:text-[#F2F1FA]">
                Recent Activity
              </h2>
              {activeFilterAccount && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    setFilterAccountId(null);
                  }}
                  title={`Clear filter: ${activeFilterAccount.name}`}
                  className="inline-flex max-w-[180px] sm:max-w-[240px] items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-brand-ink hover:opacity-90"
                >
                  <span className="truncate">{activeFilterAccount.name}</span>
                  <span className="shrink-0">Clear</span>
                  <X className="h-3 w-3 shrink-0" />
                </button>
              )}
            </div>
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
              <p className="text-sm font-medium text-[#514E66] dark:text-[#A39EB8] text-pretty">
                {activeFilterAccount
                  ? `No recent entries for ${activeFilterAccount.name}.`
                  : 'No transactions logged yet.'}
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
            <div className="space-y-4">
              {groupedRecentActivity.groups.map((group) => (
                <div key={group.date} className="space-y-1">
                  <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-[#76728C] dark:text-[#8E89A8]">
                    {group.label}
                  </p>
                  <div className="space-y-0.5">
                    {group.items.map((tx) => {
                      const cat = categoryMap.get(tx.categoryId);
                      const colorMeta = CATEGORY_COLOR_META[cat?.color ?? 'slate'];
                      const isIncome = tx.type === 'income';
                      const isTransfer = tx.type === 'transfer';
                      const isReconciliation = Boolean(tx.isReconciliation);
                      const txCurr = tx.currency ?? currency;
                      const timeStr = formatTimeLabel(tx.time, tx.createdAt);
                      const actorName = tx.loggedByName || 'You';

                      return (
                        <div
                          key={tx.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => onEditTransaction(tx)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onEditTransaction(tx);
                            }
                          }}
                          className="group flex items-center justify-between gap-2.5 rounded-2xl px-2.5 py-2.5 hover:bg-[#F7F6FC] dark:hover:bg-[#1B182C] transition cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {!isTransfer && !isReconciliation ? (
                              <MerchantLogo
                                name={tx.merchant}
                                color={cat?.color ?? 'slate'}
                                size="sm"
                                fallbackIcon={cat?.icon ?? 'layers'}
                              />
                            ) : (
                              <span
                                className={`icon-squircle flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${colorMeta.bg} ${colorMeta.text}`}
                              >
                                <CategoryIcon icon={cat?.icon ?? 'layers'} className="h-4 w-4" />
                              </span>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <p
                                  dir="auto"
                                  title={tx.merchant}
                                  className="text-xs sm:text-sm font-semibold truncate text-[#141224] dark:text-[#F4F3FB]"
                                >
                                  {tx.merchant}
                                </p>
                                {tx.note && (
                                  <span title={tx.note} className="text-[#5B586B] dark:text-[#A8A4BE] shrink-0">
                                    <FileText className="h-3.5 w-3.5" />
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 flex flex-nowrap items-center gap-1 overflow-hidden text-[11px] text-[#6A667E] dark:text-[#9A96B2] min-w-0">
                                <span
                                  title={tx.accountName || tx.categoryName || 'Uncategorized'}
                                  className="truncate min-w-0"
                                >
                                  {tx.accountName || tx.categoryName || 'Uncategorized'}
                                </span>
                                {timeStr && (
                                  <>
                                    <span className="shrink-0">·</span>
                                    <span className="tabular-nums shrink-0 whitespace-nowrap">{timeStr}</span>
                                  </>
                                )}
                                {tx.tags && tx.tags.length > 0 && (
                                  <span className="shrink-0 max-w-[96px] truncate rounded bg-accent/80 px-1.5 py-0.5 text-[10px] font-medium text-brand-ink">
                                    #{tx.tags[0]}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <div className="text-right">
                              <p
                                className={`text-xs sm:text-sm font-medium tabular-nums ${
                                  isReconciliation
                                    ? 'text-[#6E6C7A] dark:text-[#A39EB8]'
                                    : isIncome
                                      ? 'text-cf-pos'
                                      : 'text-[#1E1D26] dark:text-[#F2F1FA]'
                                }`}
                              >
                                <LiveMoney
                                  amount={tx.amount}
                                  currency={txCurr}
                                  prefix={isIncome ? '+' : isTransfer ? '' : '−'}
                                  asMoneyText
                                />
                              </p>
                              {typeof tx.cashback === 'number' && tx.cashback > 0 && (
                                <p className="inline-flex items-center justify-end gap-0.5 text-[10px] font-semibold tabular-nums text-cf-pos">
                                  <Gift className="h-2.5 w-2.5" />
                                  <LiveMoney amount={tx.cashback} currency={txCurr} prefix="+" />
                                </p>
                              )}
                            </div>

                            {showMemberAvatar && (
                              <span
                                title={actorName}
                                className={`hidden sm:inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold ${getAvatarColorClass(actorName)}`}
                              >
                                {getInitials(actorName)}
                              </span>
                            )}

                            {!isReconciliation && (
                              <Tooltip
                                label={
                                  justDuplicatedTxId === tx.id
                                    ? 'Logged for today'
                                    : 'Duplicate for today'
                                }
                              >
                                <button
                                  type="button"
                                  onClick={(e) => void handleLogAgain(e, tx)}
                                  disabled={duplicatingTxId === tx.id}
                                  aria-label={`Duplicate ${tx.merchant} for today`}
                                  className="ml-1 inline-flex h-7 w-7 items-center justify-center rounded-xl text-[#5B586B] dark:text-[#B4B0CA] sm:opacity-75 sm:group-hover:opacity-100 sm:hover:opacity-100 focus-visible:opacity-100 hover:bg-accent hover:text-brand-ink transition-[opacity,background-color,color] duration-150"
                                >
                                  <span className="icon-morph-stack">
                                    <span data-hidden={justDuplicatedTxId === tx.id ? 'true' : undefined}>
                                      <Copy className="h-3.5 w-3.5" />
                                    </span>
                                    <span data-hidden={justDuplicatedTxId === tx.id ? undefined : 'true'}>
                                      <Check className="h-3.5 w-3.5 text-cf-pos" weight="bold" />
                                    </span>
                                  </span>
                                </button>
                              </Tooltip>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* TABLET & DESKTOP RIGHT COLUMN (40%): 1-Tap Routines + Upcoming Bills & Owed to You */}
        <div className="hidden md:block md:col-span-5 space-y-4 min-w-0">
          {/* 1-Tap Routines */}
          <section className="surface-card rounded-[28px] p-5 space-y-3">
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
                      className="w-full flex items-center justify-between gap-2.5 rounded-xl bg-[#F8F7FC] dark:bg-[#191629] hover:bg-accent/70 dark:hover:bg-[#231E3E] px-3.5 py-2.5 text-left transition"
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
                {dueSoonBills.slice(0, 3).map((bill) => (
                  <div
                    key={bill.id}
                    className="flex items-center justify-between gap-2.5 rounded-xl bg-[#F8F7FC] dark:bg-[#191629] px-3 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <MerchantLogo
                        name={bill.title}
                        color="indigo"
                        size="xs"
                        showMonogramFallback
                      />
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
                          className="inline-flex h-7 items-center justify-center gap-1 rounded-lg border border-[#15102A]/10 dark:border-white/12 bg-white dark:bg-[#231F36] px-2 text-[11px] font-medium text-[#4E5D6C] dark:text-[#C5C0E0] hover:border-brand-ink/40 hover:text-brand-ink transition-colors shrink-0"
                        >
                          <Check className="h-3 w-3" weight="bold" />
                          <span>{payingBillId === bill.id ? '…' : 'Pay'}</span>
                        </button>
                      </Tooltip>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {openReceivablesSummary.count > 0 && (
              <div className="pt-2.5 border-t border-[#15102A]/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6E6C7A] dark:text-[#9A95B5]">
                  <Banknote className="h-3.5 w-3.5 text-cf-pos shrink-0" />
                  <span>Owed to you</span>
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
        </div>
      </section>

      {/* MOBILE: 14-Day Spending Pulse cleanly placed BELOW Recent Activity */}
      <div className="md:hidden">{renderSpendingPulseCard(true)}</div>

      {/* Set Actual Balance Modal */}
      <SheetModal
        open={checkInOpen && Boolean(selectedCheckInAccount)}
        onClose={() => setCheckInOpen(false)}
        title="Set Actual Balance"
        subtitle="Snap your wallet to what your bank, e-wallet, or card shows right now"
        maxWidthClass="sm:max-w-md"
      >
        {selectedCheckInAccount && (
          <form onSubmit={handleSaveCheckIn} className="space-y-4">
            {activePersonalAccounts.length > 1 && (
              <div className="mobile-h-scroll flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {activePersonalAccounts.map((acc) => {
                  const isSelected = acc.id === selectedCheckInAccount.id;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => selectCheckInAccount(acc)}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-medium transition ${
                        isSelected
                          ? 'border-brand-ink bg-accent text-brand-ink'
                          : 'border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] text-[#4E5D6C] dark:text-[#9AA8B6]'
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
                  <p className="text-[11px] tabular-nums text-[#738291] dark:text-[#8E9EAE]">
                    {checkInPocketsTotal > 0 ? (
                      <>
                        Total in Stakd:{' '}
                        <LiveMoney
                          amount={selectedCheckInAccount.balance + checkInPocketsTotal}
                          currency={selectedCheckInAccount.currency}
                        />{' '}
                        (incl. pockets)
                      </>
                    ) : (
                      <>
                        In Stakd:{' '}
                        <LiveMoney
                          amount={selectedCheckInAccount.balance}
                          currency={selectedCheckInAccount.currency}
                        />
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1">
                  Actual balance in your bank ({selectedCheckInAccount.currency})
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={checkInActualInput}
                  onChange={(e) => setCheckInActualInput(formatNumericInput(e.target.value, {allowNegative: true}))}
                  className="w-full min-h-[48px] rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-white dark:bg-[#0E0E11] px-3.5 text-lg font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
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
                          ? 'text-cf-pos'
                          : 'text-cf-neg'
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
                  placeholder="Optional note (e.g. interest or fee)"
                  className="w-full min-h-[42px] rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-white dark:bg-[#0E0E11] px-3.5 text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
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
                className="min-h-[42px] rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] px-4 text-sm font-medium text-[#4E5D6C] dark:text-[#9AA8B6]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  savingCheckIn ||
                  !Number.isFinite(parsedCheckInActual) ||
                  !checkInPreview ||
                  Math.abs(checkInPreview.delta) < 0.005
                }
                className="btn-primary min-h-[42px] rounded-2xl px-5 text-sm font-semibold disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {savingCheckIn ? 'Saving…' : 'Save Balance'}
              </button>
            </div>
          </form>
        )}
      </SheetModal>
    </div>
  );
};
