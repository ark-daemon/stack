import React, {useMemo, useState} from 'react';
import {
  EChartsLineChart,
  type ChartConfig,
} from '@/components/evilcharts/charts/echarts-line-chart';
import {
  Bitcoin,
  Building2,
  CreditCard,
  Eye,
  EyeOff,
  Landmark,
  Lock,
  Plus,
  Search,
  TrendingDown,
  TrendingUp,
  Wallet,
} from '../components/icons';
import {AnimatedCurrency} from '../components/AnimatedNumber';
import {useFinance} from '../context/FinanceContext';
import {
  buildAxisTooltipOption,
  buildYAxisOption,
  CHART_FONT_FAMILY,
} from '../lib/chartHelpers';
import {
  LIQUIDITY_TIER_META,
  isExcludedFromCashflow,
  resolveAccountLiquidityTier,
  resolveHoldingLiquidityTier,
} from '../lib/financeMetrics';
import {
  formatCurrency,
  formatMonthLabel,
  formatPercent,
  formatShortDate,
  getCurrentMonthKey,
  getTodayISO,
  shiftIsoDate,
  shiftMonthKey,
} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {
  ASSET_CLASS_META,
  type AssetClass,
  type Holding,
  type LiquidityTier,
  getHoldingMarketValue,
} from '../types/finance';

interface PortfolioViewProps {
  embedded?: boolean;
  onOpenAddHolding: (defaultClass?: AssetClass) => void;
  onEditHolding: (holding: Holding) => void;
}

type TimeframeKey = '1W' | '1M' | '3M' | '6M' | 'YTD' | '1Y' | 'All';

interface NetWorthPoint {
  monthKey: string;
  label: string;
  fullLabel: string;
  netWorth: number;
  momDelta: number | null;
}

const TIMEFRAME_LABELS: Record<TimeframeKey, string> = {
  '1W': 'last 7 days',
  '1M': 'last 30 days',
  '3M': 'last 3 months',
  '6M': 'last 6 months',
  YTD: 'year to date',
  '1Y': 'last 12 months',
  All: 'all time',
};

const FILTER_TABS: {key: 'all' | AssetClass; label: string}[] = [
  {key: 'all', label: 'All'},
  {key: 'stocks', label: 'Stocks & ETFs'},
  {key: 'crypto', label: 'Crypto'},
  {key: 'cash', label: 'Cash'},
  {key: 'real_estate', label: 'Property & Custom'},
  {key: 'debt', label: 'Debts'},
];

const AssetClassIcon: React.FC<{assetClass: AssetClass; className?: string}> = ({
  assetClass,
  className = 'h-4 w-4',
}) => {
  switch (assetClass) {
    case 'stocks':
      return <TrendingUp className={className} weight="duotone" />;
    case 'crypto':
      return <Bitcoin className={className} weight="duotone" />;
    case 'cash':
      return <Landmark className={className} weight="duotone" />;
    case 'real_estate':
      return <Building2 className={className} weight="duotone" />;
    case 'debt':
      return <CreditCard className={className} weight="duotone" />;
  }
};

export const PortfolioView: React.FC<PortfolioViewProps> = ({
  embedded = false,
  onOpenAddHolding,
  onEditHolding,
}) => {
  const {
    user,
    accounts,
    personalAccounts,
    pockets,
    holdings,
    snapshots,
    transactions,
    creditCards,
    loans,
    forexPositions,
    togetherSpace,
    spaceMembers,
    currency,
    theme,
    privacyMode,
    togglePrivacyMode,
    investmentsEnabled,
    toggleModule,
    convertToBase,
  } = useFinance();

  const [ownerFilter, setOwnerFilter] = useState<string>('combined');
  const [timeframe, setTimeframe] = useState<TimeframeKey>(() =>
    snapshots.length >= 3 ? '6M' : '1M'
  );
  const [activeFilter, setActiveFilter] = useState<'all' | AssetClass>('all');
  const [search, setSearch] = useState('');

  const otherMembers = useMemo(
    () => spaceMembers.filter((m) => !m.isMe),
    [spaceMembers]
  );

  const fmt = (val: number, opts?: {signed?: boolean; compact?: boolean}) =>
    formatCurrency(val, currency, {...opts, masked: privacyMode});

  // Assets & Liabilities Breakdown respecting ownerFilter
  const breakdown = useMemo(() => {
    const isPersonalIncluded = ownerFilter === 'combined' || ownerFilter === 'mine';

    const scopedAccounts = accounts.filter((a) => {
      if (ownerFilter === 'combined') return true;
      if (ownerFilter === 'mine') return !user || a.ownerId === user.uid;
      return a.ownerId === ownerFilter;
    });

    const assetRows: {
      id: string;
      name: string;
      sub: string;
      amount: number;
      tier: LiquidityTier;
    }[] = [];
    const liabilityRows: {id: string; name: string; sub: string; amount: number}[] = [];

    for (const acc of scopedAccounts) {
      const accPocketsSum =
        acc.scope !== 'together'
          ? pockets
              .filter((p) => p.accountId === acc.id)
              .reduce((s, p) => s + convertToBase(p.balance, acc.currency), 0)
          : 0;
      const val = convertToBase(acc.balance, acc.currency) + accPocketsSum;
      const tier = resolveAccountLiquidityTier(acc);
      if (val >= 0) {
        assetRows.push({
          id: `acc_${acc.id}`,
          name: acc.name,
          sub: accPocketsSum > 0 ? `${acc.currency} · incl. pockets` : acc.currency,
          amount: val,
          tier,
        });
      } else {
        liabilityRows.push({
          id: `acc_${acc.id}`,
          name: acc.name,
          sub: acc.currency,
          amount: Math.abs(val),
        });
      }
    }

    if (isPersonalIncluded) {
      for (const h of holdings) {
        const val = getHoldingMarketValue(h);
        if (h.assetClass === 'debt') {
          liabilityRows.push({
            id: `hold_${h.id}`,
            name: h.name,
            sub: h.institution || 'Debt',
            amount: val,
          });
        } else {
          assetRows.push({
            id: `hold_${h.id}`,
            name: h.name,
            sub: ASSET_CLASS_META[h.assetClass].shortLabel,
            amount: val,
            tier: resolveHoldingLiquidityTier(h),
          });
        }
      }

      for (const fx of forexPositions) {
        assetRows.push({
          id: `fx_${fx.id}`,
          name: `${fx.foreignCurrency} Cash (${fx.location || 'Forex'})`,
          sub: `${fx.amount.toLocaleString()} ${fx.foreignCurrency}`,
          amount: convertToBase(fx.amount, fx.foreignCurrency),
          tier: 'liquid',
        });
      }

      for (const cc of creditCards) {
        if (cc.statementBalance > 0) {
          liabilityRows.push({
            id: `cc_${cc.id}`,
            name: cc.name,
            sub: `Credit Card · ${cc.issuer}`,
            amount: convertToBase(cc.statementBalance, cc.currency),
          });
        }
      }

      for (const ln of loans) {
        if (ln.remainingBalance > 0) {
          liabilityRows.push({
            id: `ln_${ln.id}`,
            name: ln.name,
            sub: `Loan · ${ln.provider}`,
            amount: convertToBase(ln.remainingBalance, ln.currency),
          });
        }
      }
    }

    // Pocket safety check for orphan pockets
    void personalAccounts;

    assetRows.sort((a, b) => b.amount - a.amount);
    liabilityRows.sort((a, b) => b.amount - a.amount);

    const totalAssets = assetRows.reduce((s, r) => s + r.amount, 0);
    const totalLiabilities = liabilityRows.reduce((s, r) => s + r.amount, 0);

    const liquidRows = assetRows.filter((r) => r.tier === 'liquid');
    const marketableRows = assetRows.filter((r) => r.tier === 'marketable');
    const lockedRows = assetRows.filter((r) => r.tier === 'locked');
    const liquidAssets = liquidRows.reduce((s, r) => s + r.amount, 0);
    const marketableAssets = marketableRows.reduce((s, r) => s + r.amount, 0);
    const lockedAssets = lockedRows.reduce((s, r) => s + r.amount, 0);
    const liquidPct = totalAssets > 0 ? (liquidAssets / totalAssets) * 100 : 0;
    const marketablePct = totalAssets > 0 ? (marketableAssets / totalAssets) * 100 : 0;
    const lockedPct = totalAssets > 0 ? (lockedAssets / totalAssets) * 100 : 0;

    return {
      assetRows,
      liabilityRows,
      totalAssets,
      totalLiabilities,
      netWorth: totalAssets - totalLiabilities,
      liquidAssets,
      marketableAssets,
      lockedAssets,
      liquidCount: liquidRows.length,
      marketableCount: marketableRows.length,
      lockedCount: lockedRows.length,
      liquidPct,
      marketablePct,
      lockedPct,
    };
  }, [
    ownerFilter,
    accounts,
    pockets,
    personalAccounts,
    holdings,
    forexPositions,
    creditCards,
    loans,
    user,
    convertToBase,
  ]);

  const chartSeries = useMemo<NetWorthPoint[]>(() => {
    // Daily reconstruction for new-user short windows (1W and 1M)
    if (timeframe === '1W' || timeframe === '1M') {
      const days = timeframe === '1W' ? 7 : 30;
      const today = getTodayISO();
      const dayKeys: string[] = [];
      for (let i = days - 1; i >= 0; i--) {
        dayKeys.push(shiftIsoDate(today, -i));
      }

      const dailyCashflow = new Map<string, number>();
      for (const tx of transactions) {
        if (isExcludedFromCashflow(tx)) continue;
        const matchesOwner =
          ownerFilter === 'combined'
            ? true
            : ownerFilter === 'mine'
              ? !user || tx.ownerId === user.uid
              : tx.ownerId === ownerFilter;
        if (!matchesOwner) continue;
        const amt = convertToBase(tx.amount, tx.currency || currency);
        const signed = tx.type === 'income' ? amt : -amt;
        dailyCashflow.set(tx.date, (dailyCashflow.get(tx.date) ?? 0) + signed);
      }

      const values = new Array<number>(dayKeys.length).fill(breakdown.netWorth);
      values[dayKeys.length - 1] = breakdown.netWorth;
      for (let i = dayKeys.length - 2; i >= 0; i--) {
        const nextDay = dayKeys[i + 1];
        const nextCf = dailyCashflow.get(nextDay) ?? 0;
        values[i] = values[i + 1] - nextCf;
      }

      return dayKeys.map((iso, idx) => {
        const rounded = Math.round(values[idx] * 100) / 100;
        const prevRounded = idx > 0 ? Math.round(values[idx - 1] * 100) / 100 : null;
        return {
          monthKey: iso,
          label: formatShortDate(iso),
          fullLabel: formatShortDate(iso),
          netWorth: rounded,
          momDelta:
            prevRounded === null ? null : Math.round((rounded - prevRounded) * 100) / 100,
        };
      });
    }

    const currentMonth = getCurrentMonthKey();

    let monthCount = 6;
    if (timeframe === '3M') {
      monthCount = 3;
    } else if (timeframe === '6M') {
      monthCount = 6;
    } else if (timeframe === 'YTD') {
      const currentMonthNum = Number(currentMonth.slice(5, 7)) || 1;
      monthCount = Math.max(2, currentMonthNum);
    } else if (timeframe === '1Y') {
      monthCount = 12;
    } else if (timeframe === 'All') {
      monthCount = Math.min(60, Math.max(12, snapshots.length || 12));
    }

    const monthKeys: string[] = [];
    for (let i = monthCount - 1; i >= 0; i--) {
      monthKeys.push(shiftMonthKey(currentMonth, -i));
    }

    const snapshotMap = new Map<string, number>();
    for (const snap of snapshots) {
      snapshotMap.set(snap.monthKey, snap.netWorth);
    }

    const canUseSnapshots =
      ownerFilter === 'combined' ||
      (ownerFilter === 'mine' && otherMembers.length === 0);

    const monthlyNetCashflow = new Map<string, number>();
    for (const tx of transactions) {
      if (isExcludedFromCashflow(tx)) continue;
      const matchesOwner =
        ownerFilter === 'combined'
          ? true
          : ownerFilter === 'mine'
            ? !user || tx.ownerId === user.uid
            : tx.ownerId === ownerFilter;
      if (!matchesOwner) continue;

      const amt = convertToBase(tx.amount, tx.currency || currency);
      const signedAmt = tx.type === 'income' ? amt : -amt;
      monthlyNetCashflow.set(
        tx.monthKey,
        (monthlyNetCashflow.get(tx.monthKey) ?? 0) + signedAmt
      );
    }

    const values = new Array<number>(monthKeys.length).fill(breakdown.netWorth);
    values[monthKeys.length - 1] = breakdown.netWorth;

    for (let i = monthKeys.length - 2; i >= 0; i--) {
      const mk = monthKeys[i];
      if (canUseSnapshots && snapshotMap.has(mk)) {
        values[i] = snapshotMap.get(mk)!;
      } else {
        const nextMk = monthKeys[i + 1];
        const nextCashflow = monthlyNetCashflow.get(nextMk) ?? 0;
        values[i] = values[i + 1] - nextCashflow;
      }
    }

    return monthKeys.map((mk, idx) => {
      const rounded = Math.round(values[idx] * 100) / 100;
      const prevRounded =
        idx > 0 ? Math.round(values[idx - 1] * 100) / 100 : null;
      return {
        monthKey: mk,
        label: formatMonthLabel(mk, true),
        fullLabel: formatMonthLabel(mk, false),
        netWorth: rounded,
        momDelta:
          prevRounded === null
            ? null
            : Math.round((rounded - prevRounded) * 100) / 100,
      };
    });
  }, [
    snapshots,
    transactions,
    timeframe,
    breakdown.netWorth,
    ownerFilter,
    otherMembers.length,
    user,
    convertToBase,
    currency,
  ]);

  const periodStats = useMemo(() => {
    const startValue = chartSeries[0]?.netWorth ?? breakdown.netWorth;
    const endValue =
      chartSeries[chartSeries.length - 1]?.netWorth ?? breakdown.netWorth;
    const diff = endValue - startValue;
    const pct =
      Math.abs(startValue) > 0.01 ? (diff / Math.abs(startValue)) * 100 : null;
    const values = chartSeries.map((p) => p.netWorth);
    const high = values.length > 0 ? Math.max(...values) : breakdown.netWorth;
    const low = values.length > 0 ? Math.min(...values) : breakdown.netWorth;
    const pad =
      high === low
        ? Math.max(Math.abs(high) * 0.08, 1000)
        : (high - low) * 0.16;

    return {
      startValue,
      startLabel: chartSeries[0]?.label ?? '',
      endValue,
      diff,
      pct,
      isPositive: diff >= 0,
      high,
      low,
      yDomain: [low - pad, high + pad] as [number, number],
    };
  }, [chartSeries, breakdown.netWorth]);

  const visibleFilterTabs = useMemo(() => {
    const allowed = investmentsEnabled
      ? FILTER_TABS
      : FILTER_TABS.filter((tab) => tab.key !== 'stocks' && tab.key !== 'crypto');
    return allowed.filter((tab) => {
      if (tab.key === 'all') return true;
      return holdings.some((h) => h.assetClass === tab.key);
    });
  }, [investmentsEnabled, holdings]);

  const effectiveFilter = useMemo(() => {
    if (!investmentsEnabled && (activeFilter === 'stocks' || activeFilter === 'crypto')) {
      return 'all' as const;
    }
    if (visibleFilterTabs.some((t) => t.key === activeFilter)) return activeFilter;
    return 'all' as const;
  }, [investmentsEnabled, activeFilter, visibleFilterTabs]);

  const visibleHoldingsBase = useMemo(
    () =>
      investmentsEnabled
        ? holdings
        : holdings.filter((h) => h.assetClass !== 'stocks' && h.assetClass !== 'crypto'),
    [holdings, investmentsEnabled]
  );

  const filteredHoldings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleHoldingsBase.filter((h) => {
      if (effectiveFilter !== 'all' && h.assetClass !== effectiveFilter) return false;
      if (!q) return true;
      return (
        h.name.toLowerCase().includes(q) ||
        h.symbol.toLowerCase().includes(q) ||
        h.institution.toLowerCase().includes(q) ||
        h.note.toLowerCase().includes(q)
      );
    });
  }, [visibleHoldingsBase, effectiveFilter, search]);

  const filteredSubtotal = useMemo(
    () =>
      filteredHoldings.reduce((sum, h) => {
        const val = getHoldingMarketValue(h);
        return h.assetClass === 'debt' && effectiveFilter === 'all' ? sum - val : sum + val;
      }, 0),
    [filteredHoldings, effectiveFilter]
  );

  const isDark = theme === 'dark';
  const chartData = useMemo(
    () =>
      chartSeries.map((pt) => ({
        ...pt,
        baseline: periodStats.startValue,
      })),
    [chartSeries, periodStats.startValue],
  );
  const netWorthConfig = useMemo<ChartConfig>(
    () => ({
      baseline: {
        label: 'Start',
        colors: {light: ['#D8D5E6'], dark: ['#2D2942']},
      },
      netWorth: {
        label: 'Net Worth',
        colors: periodStats.isPositive
          ? {light: ['#1F7A5A'], dark: ['#4ADEA8']}
          : {light: ['#C84050'], dark: ['#F87D8A']},
      },
    }),
    [periodStats.isPositive],
  );
  const portfolioChartOptions = useMemo(
    () => ({
      textStyle: {fontFamily: CHART_FONT_FAMILY},
      grid: {left: 6, right: 12, top: 12, bottom: 4, containLabel: true},
      yAxis: buildYAxisOption({
        isDark,
        min: periodStats.yDomain[0],
        max: periodStats.yDomain[1],
        tickFormatter: (v) =>
          formatCurrency(Number(v ?? 0), currency, {
            compact: true,
            masked: privacyMode,
          }),
      }),
      tooltip: buildAxisTooltipOption({
        isDark,
        ignoreSeriesKeys: ['baseline'],
        colorMap: {
          netWorth: periodStats.isPositive
            ? isDark
              ? '#4ADEA8'
              : '#1F7A5A'
            : isDark
              ? '#F87D8A'
              : '#C84050',
        },
        formatTitle: (axisVal, idx) => chartSeries[idx]?.fullLabel ?? axisVal,
        formatValue: (val) => formatCurrency(val, currency, {masked: privacyMode}),
        formatFooter: (idx) => {
          const point = chartSeries[idx];
          if (!point || point.momDelta === null || privacyMode) return null;
          return {
            text: `${formatCurrency(point.momDelta, currency, {signed: true})} ${
              timeframe === '1W' || timeframe === '1M' ? 'day' : 'MoM'
            }`,
            tone: point.momDelta >= 0 ? 'positive' : 'negative',
          };
        },
      }),
    }),
    [isDark, periodStats.yDomain, periodStats.isPositive, currency, privacyMode, chartSeries],
  );

  return (
    <div className="space-y-4 sm:space-y-6 pb-6 sm:pb-8">
      {/* Top Bar: Label + Per-Member Tabs */}
      {(!embedded || togetherSpace) && (
        <div className="space-y-3">
          {!embedded && (
            <div className="hidden lg:block">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#111820] dark:text-[#F1F5F9]">
                Net Worth &amp; Portfolio
              </h1>
              <p className="mt-1 text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
                Total assets, investments, and net worth growth over time
              </p>
            </div>
          )}

          {togetherSpace && (
            <div className="inline-flex rounded-2xl surface-card p-1 overflow-x-auto no-scrollbar scroll-fade-right sm:scroll-fade-none max-w-full">
              <button
                type="button"
                onClick={() => {
                  if (ownerFilter !== 'combined') triggerHaptic('selection');
                  setOwnerFilter('combined');
                }}
                className={`relative min-h-[38px] sm:min-h-[34px] rounded-xl px-3.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
                  ownerFilter === 'combined'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                <span className="relative z-10">Combined</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (ownerFilter !== 'mine') triggerHaptic('selection');
                  setOwnerFilter('mine');
                }}
                className={`relative min-h-[38px] sm:min-h-[34px] rounded-xl px-3.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
                  ownerFilter === 'mine'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                <span className="relative z-10">Mine</span>
              </button>
              {otherMembers.map((m) => {
                const words = m.name.trim().split(/\s+/).filter(Boolean);
                const firstName =
                  words.find((w) => /[\p{L}\p{N}]/u.test(w)) ?? words[0] ?? 'Member';
                return (
                  <button
                    key={m.uid}
                    type="button"
                    title={m.name}
                    onClick={() => {
                      if (ownerFilter !== m.uid) triggerHaptic('selection');
                      setOwnerFilter(m.uid);
                    }}
                    className={`relative min-h-[38px] sm:min-h-[34px] rounded-xl px-3.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
                      ownerFilter === m.uid
                        ? 'bg-primary text-primary-foreground'
                        : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                    }`}
                  >
                    <span
                      dir="auto"
                      className="relative z-10 inline-block max-w-[120px] truncate align-bottom"
                    >
                      {firstName}&apos;s
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Historical Net Worth Spotlight Hero Chart + Headline + Timeframe Switcher */}
      <section className="surface-hero rounded-2xl sm:rounded-[28px] p-3.5 sm:p-7 space-y-4 sm:space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-xs font-medium text-[#738291] dark:text-[#8A99A8]">
                Total Net Worth · {TIMEFRAME_LABELS[timeframe]}
              </p>
              <button
                type="button"
                data-tour="networth-privacy-toggle"
                onClick={() => {
                  triggerHaptic('selection');
                  void togglePrivacyMode();
                }}
                aria-label={privacyMode ? 'Show balances' : 'Hide balances'}
                title={privacyMode ? 'Show balances' : 'Hide balances'}
                className="flex h-7 w-7 items-center justify-center rounded-full text-[#6B6E82] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition"
              >
                {privacyMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="mt-1 text-[clamp(1.65rem,7.2vw,2.75rem)] sm:text-5xl leading-[1.12] font-semibold tracking-[-0.03em] tabular-nums text-[#111820] dark:text-[#F1F5F9] break-words">
              <AnimatedCurrency value={breakdown.netWorth} currency={currency} masked={privacyMode} />
            </p>
            {!privacyMode && (
              <div
                className={`mt-1.5 inline-flex flex-wrap items-center gap-1.5 text-xs sm:text-sm font-medium tabular-nums ${
                  periodStats.isPositive
                    ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                    : 'text-[#C84050] dark:text-[#F87D8A]'
                }`}
              >
                {periodStats.isPositive ? (
                  <TrendingUp className="h-4 w-4 shrink-0" />
                ) : (
                  <TrendingDown className="h-4 w-4 shrink-0" />
                )}
                <span>{fmt(periodStats.diff, {signed: true})}</span>
                {periodStats.pct !== null && (
                  <span className="font-semibold">
                    ({formatPercent(periodStats.pct, true)})
                  </span>
                )}
                <span className="font-sans text-xs font-normal text-[#738291] dark:text-[#6E7E8F]">
                  · vs {periodStats.startLabel}
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-7 sm:inline-flex rounded-2xl surface-recessed p-1 w-full sm:w-auto shrink-0">
            {(['1W', '1M', '3M', '6M', 'YTD', '1Y', 'All'] as TimeframeKey[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => {
                  if (timeframe !== tf) triggerHaptic('selection');
                  setTimeframe(tf);
                }}
                className={`relative min-h-[34px] rounded-xl px-1.5 sm:px-2.5 tabular-nums text-[11px] sm:text-xs font-semibold transition-colors duration-150 ${
                  timeframe === tf
                    ? 'bg-primary text-primary-foreground'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
                }`}
              >
                <span className="relative z-10">{tf}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="h-48 sm:h-64 w-full">
          <EChartsLineChart
            data={chartData}
            config={netWorthConfig}
            xDataKey="label"
            curveType="monotone"
            className="h-full w-full"
            chartOptions={portfolioChartOptions}
          >
            <EChartsLineChart.Grid />
            <EChartsLineChart.XAxis dataKey="label" hideDots />
            <EChartsLineChart.YAxis hideDots />
            <EChartsLineChart.Tooltip variant="frosted-glass" roundness="xl" />
            <EChartsLineChart.Line
              dataKey="baseline"
              strokeVariant="dashed"
              strokeWidth={1.25}
            />
            <EChartsLineChart.Line dataKey="netWorth" strokeVariant="solid" strokeWidth={2.75}>
              {chartData.length <= 16 ? (
                <EChartsLineChart.Dot variant="colored-border" />
              ) : null}
              <EChartsLineChart.ActiveDot variant="border" />
            </EChartsLineChart.Line>
          </EChartsLineChart>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-3 pt-4 border-t border-[#111820]/[0.06] dark:border-white/[0.06]">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[#738291] dark:text-[#6E7E8F] truncate">
              Start ({periodStats.startLabel})
            </p>
            <p
              title={fmt(periodStats.startValue)}
              className="mt-0.5 text-xs sm:text-sm font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9] whitespace-nowrap"
            >
              {fmt(periodStats.startValue, {compact: true})}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[#738291] dark:text-[#6E7E8F] truncate">
              {timeframe} High
            </p>
            <p
              title={fmt(periodStats.high)}
              className="mt-0.5 text-xs sm:text-sm font-semibold tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8] whitespace-nowrap"
            >
              {fmt(periodStats.high, {compact: true})}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[#738291] dark:text-[#6E7E8F] truncate">
              {timeframe} Low
            </p>
            <p
              title={fmt(periodStats.low)}
              className="mt-0.5 text-xs sm:text-sm font-semibold tabular-nums text-[#4E5D6C] dark:text-[#9AA8B6] whitespace-nowrap"
            >
              {fmt(periodStats.low, {compact: true})}
            </p>
          </div>
        </div>
      </section>

      {/* 3-Tier Liquidity Breakdown (Liquid · Marketable · Locked) */}
      <section
        className={`grid grid-cols-1 gap-3.5 sm:gap-4 ${
          investmentsEnabled
            ? 'md:grid-cols-3'
            : 'sm:grid-cols-2'
        }`}
      >
        <div className="surface-card rounded-[24px] p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="icon-squircle flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
                <Landmark className="h-4 w-4" weight="duotone" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  {LIQUIDITY_TIER_META.liquid.label}
                </p>
                <p className="text-[11px] text-[#738291] dark:text-[#6E7E8F] truncate">
                  {LIQUIDITY_TIER_META.liquid.description}
                </p>
              </div>
            </div>
            <span className="shrink-0 text-xs font-semibold tabular-nums text-brand-ink">
              {formatPercent(breakdown.liquidPct)}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <p
              title={fmt(breakdown.liquidAssets)}
              className="text-[clamp(1.125rem,5.4vw,1.375rem)] sm:text-xl font-semibold tracking-tight tabular-nums text-[#111820] dark:text-[#F1F5F9] break-words"
            >
              {fmt(breakdown.liquidAssets)}
            </p>
            <span className="shrink-0 text-[11px] text-[#738291] dark:text-[#6E7E8F]">
              {breakdown.liquidCount}{' '}
              {breakdown.liquidCount === 1 ? 'source' : 'sources'}
            </span>
          </div>

          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#F1F0F6] dark:bg-[#1C192B]">
            <div
              className="h-full w-full origin-left rounded-full bg-brand-track transition-transform duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)]"
              style={{transform: `scaleX(${Math.min(100, Math.max(0, breakdown.liquidPct)) / 100})`}}
            />
          </div>
        </div>

        {investmentsEnabled && (
          <div className="surface-card rounded-[24px] p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="icon-squircle flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF3FA] dark:bg-[#15283A] text-[#2563A8] dark:text-[#75B4F8]">
                  <TrendingUp className="h-4 w-4" weight="duotone" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                    {LIQUIDITY_TIER_META.marketable.label}
                  </p>
                  <p className="text-[11px] text-[#738291] dark:text-[#6E7E8F] truncate">
                    {LIQUIDITY_TIER_META.marketable.description}
                  </p>
                </div>
              </div>
              <span className="shrink-0 text-xs font-semibold tabular-nums text-[#2563A8] dark:text-[#75B4F8]">
                {formatPercent(breakdown.marketablePct)}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
              <p
                title={fmt(breakdown.marketableAssets)}
                className="text-[clamp(1.125rem,5.4vw,1.375rem)] sm:text-xl font-semibold tracking-tight tabular-nums text-[#111820] dark:text-[#F1F5F9] break-words"
              >
                {fmt(breakdown.marketableAssets)}
              </p>
              <span className="shrink-0 text-[11px] text-[#738291] dark:text-[#6E7E8F]">
                {breakdown.marketableCount}{' '}
                {breakdown.marketableCount === 1 ? 'position' : 'positions'}
              </span>
            </div>

            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#F1F0F6] dark:bg-[#1C192B]">
              <div
                className="h-full w-full origin-left rounded-full bg-[#2563A8] dark:bg-[#75B4F8] transition-transform duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)]"
                style={{transform: `scaleX(${Math.min(100, Math.max(0, breakdown.marketablePct)) / 100})`}}
              />
            </div>
          </div>
        )}

        <div className="surface-card rounded-[24px] p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="icon-squircle flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDF4E5] dark:bg-[#2F2312] text-[#B87318] dark:text-[#F0B95B]">
                <Lock className="h-4 w-4" weight="duotone" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  {LIQUIDITY_TIER_META.locked.label}
                </p>
                <p className="text-[11px] text-[#738291] dark:text-[#6E7E8F] truncate">
                  {LIQUIDITY_TIER_META.locked.description}
                </p>
              </div>
            </div>
            <span className="shrink-0 text-xs font-semibold tabular-nums text-[#B87318] dark:text-[#F0B95B]">
              {formatPercent(breakdown.lockedPct)}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <p
              title={fmt(breakdown.lockedAssets)}
              className="text-[clamp(1.125rem,5.4vw,1.375rem)] sm:text-xl font-semibold tracking-tight tabular-nums text-[#111820] dark:text-[#F1F5F9] break-words"
            >
              {fmt(breakdown.lockedAssets)}
            </p>
            <span className="shrink-0 text-[11px] text-[#738291] dark:text-[#6E7E8F]">
              {breakdown.lockedCount}{' '}
              {breakdown.lockedCount === 1 ? 'asset' : 'assets'}
            </span>
          </div>

          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#F1F0F6] dark:bg-[#1C192B]">
            <div
              className="h-full w-full origin-left rounded-full bg-[#B87318] dark:bg-[#F0B95B] transition-transform duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)]"
              style={{transform: `scaleX(${Math.min(100, Math.max(0, breakdown.lockedPct)) / 100})`}}
            />
          </div>
        </div>
      </section>

      {/* Clean Assets vs Liabilities Breakdown */}
      <section className="space-y-2.5">
        <h2 className="px-1 text-xs font-semibold text-[#4E5D6C] dark:text-[#9AA8B6]">
          Breakdown
        </h2>
        <div className="surface-card rounded-[28px] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 bg-[#F8F7FC] dark:bg-[#0F0D18] border-b border-[#111820]/[0.06] dark:border-white/[0.06]">
            <span className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">Assets</span>
            <span className="text-sm font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
              {fmt(breakdown.totalAssets)}
            </span>
          </div>
          <div className="list-inset-compact">
            {breakdown.assetRows.length === 0 ? (
              <p className="px-5 py-4 text-xs text-[#738291] dark:text-[#6E7E8F]">No assets in this view.</p>
            ) : (
              breakdown.assetRows.map((row) => (
                <div key={row.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="icon-squircle flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
                      <Wallet className="h-4 w-4" weight="duotone" />
                    </span>
                    <div className="min-w-0">
                      <p
                        dir="auto"
                        title={row.name}
                        className="truncate text-sm font-medium text-[#111820] dark:text-[#F1F5F9]"
                      >
                        {row.name}
                      </p>
                      <p title={`${row.sub} · ${LIQUIDITY_TIER_META[row.tier].shortLabel}`} className="truncate text-[11px] text-[#738291] dark:text-[#6E7E8F]">
                        {row.sub} · {LIQUIDITY_TIER_META[row.tier].shortLabel}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-sm font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                    {fmt(row.amount)}
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="flex items-center justify-between px-5 py-3.5 bg-[#F8F7FC] dark:bg-[#0F0D18] border-y border-[#111820]/[0.06] dark:border-white/[0.06]">
            <span className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
              Liabilities
            </span>
            <span className="text-sm font-semibold tabular-nums text-[#C84050] dark:text-[#F87D8A]">
              {breakdown.totalLiabilities > 0 ? `−${fmt(breakdown.totalLiabilities)}` : fmt(0)}
            </span>
          </div>
          {breakdown.liabilityRows.length === 0 ? (
            <p className="px-5 py-4 text-xs text-[#738291] dark:text-[#6E7E8F]">
              No liabilities in this view.
            </p>
          ) : (
            <div className="divide-y divide-[#111820]/[0.055] dark:divide-white/[0.06]">
              {breakdown.liabilityRows.map((row) => (
                <div key={row.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p
                      dir="auto"
                      title={row.name}
                      className="truncate text-sm font-medium text-[#111820] dark:text-[#F1F5F9]"
                    >
                      {row.name}
                    </p>
                    <p title={row.sub} className="truncate text-[11px] text-[#738291] dark:text-[#6E7E8F]">
                      {row.sub}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-medium tabular-nums text-[#C84050] dark:text-[#F87D8A]">
                    −{fmt(row.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Multi-Asset Holdings Manager (dynamically hides empty investment UI when Investments module is off) */}
      {!investmentsEnabled && visibleHoldingsBase.length === 0 ? (
        <section className="surface-card rounded-[28px] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <span className="icon-squircle flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
              <TrendingUp className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                Investments &amp; Crypto is turned off
              </p>
              <p className="mt-0.5 text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                Turn it on in Track More to track stocks, ETFs, or crypto inside Net Worth, or log locked assets like MP2 and property.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void toggleModule('investments')}
              className="btn-primary min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-2xl px-4 text-xs font-semibold whitespace-nowrap"
            >
              <TrendingUp className="h-3.5 w-3.5" />
              Enable Investments
            </button>
            <button
              type="button"
              onClick={() => onOpenAddHolding('cash')}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[#E2E0EC] dark:border-[#262338] px-3.5 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9] whitespace-nowrap transition"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Locked Asset / Debt
            </button>
          </div>
        </section>
      ) : (
      <section className="surface-card rounded-[28px] p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4">
          <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto no-scrollbar scroll-fade-right sm:scroll-fade-none pb-1 pr-6 sm:pr-0">
            {visibleFilterTabs.map((tab) => {
              const active = effectiveFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    if (effectiveFilter !== tab.key) triggerHaptic('selection');
                    setActiveFilter(tab.key);
                  }}
                  className={`relative min-h-[38px] rounded-2xl px-3.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#111820] dark:bg-[#F1F5F9] text-white dark:text-[#0C0B12]'
                      : 'bg-[#F1F0F6] dark:bg-[#0F0D18] text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-white'
                  }`}
                >
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#738291]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search holdings…"
                className="w-full sm:w-52 min-h-[44px] sm:min-h-[42px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] pl-10 pr-3.5 text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:ring-2 focus:ring-brand-ink/20 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() =>
                onOpenAddHolding(
                  effectiveFilter === 'all'
                    ? investmentsEnabled
                      ? 'stocks'
                      : 'cash'
                    : effectiveFilter
                )
              }
              className="btn-primary min-h-[44px] sm:min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-2xl px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              Add Position
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#738291] dark:text-[#6E7E8F] pb-3 border-b border-[#111820]/[0.06] dark:border-white/[0.06]">
          <span>
            {filteredHoldings.length}{' '}
            {filteredHoldings.length === 1 ? 'position' : 'positions'} · Tap to update
          </span>
          <div className="flex items-center gap-3">
            {!investmentsEnabled && (
              <button
                type="button"
                onClick={() => void toggleModule('investments')}
                className="text-xs font-medium text-brand-ink hover:underline"
              >
                + Enable Stocks &amp; Crypto
              </button>
            )}
            <span className="tabular-nums font-medium text-[#111820] dark:text-[#F1F5F9]">
              Subtotal:{' '}
              {effectiveFilter === 'debt' ? `−${fmt(filteredSubtotal)}` : fmt(filteredSubtotal)}
            </span>
          </div>
        </div>

        {filteredHoldings.length > 0 ? (
          <div className="list-inset -mx-2 sm:-mx-2.5 mt-1">
            {filteredHoldings.map((h) => {
              const meta = ASSET_CLASS_META[h.assetClass];
              const marketVal = getHoldingMarketValue(h);
              const gain =
                !meta.isLiability && h.assetClass !== 'cash' && h.costBasis > 0
                  ? marketVal - h.costBasis
                  : null;
              const gainPct =
                gain !== null && h.costBasis > 0 ? (gain / h.costBasis) * 100 : null;

              const detailParts: string[] = [meta.shortLabel];
              if (h.symbol) detailParts.push(h.symbol);
              if (h.institution) detailParts.push(h.institution);
              if (!meta.isLiability) {
                detailParts.push(LIQUIDITY_TIER_META[resolveHoldingLiquidityTier(h)].shortLabel);
              }
              if (meta.usesUnits && !privacyMode) {
                detailParts.push(
                  `${h.quantity.toLocaleString('en-US', {maximumFractionDigits: 6})} × ${formatCurrency(
                    h.unitPrice,
                    currency
                  )}`
                );
              }

              return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => onEditHolding(h)}
                    className="w-full min-h-[64px] py-3.5 px-3 flex items-center justify-between gap-4 text-left rounded-2xl hover:bg-[#F8F7FC] dark:hover:bg-[#1C192B] transition"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className={`icon-squircle flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${meta.softBg} ${meta.softText}`}
                      >
                        <AssetClassIcon assetClass={h.assetClass} className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p
                          dir="auto"
                          title={h.name}
                          className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9] truncate"
                        >
                          {h.name}
                        </p>
                        <p
                          title={detailParts.join(' · ')}
                          className="mt-0.5 text-xs text-[#738291] dark:text-[#6E7E8F] truncate"
                        >
                          {detailParts.join(' · ')}
                        </p>
                      </div>
                    </div>

                    <div className="text-right tabular-nums shrink-0">
                      <p
                        className={`text-sm sm:text-base font-semibold ${
                          meta.isLiability
                            ? 'text-[#C84050] dark:text-[#F87D8A]'
                            : 'text-[#111820] dark:text-[#F1F5F9]'
                        }`}
                      >
                        {meta.isLiability ? '−' : ''}
                        {fmt(marketVal)}
                      </p>
                      {gain !== null && gainPct !== null ? (
                        <p
                          className={`text-xs ${
                            gain >= 0
                              ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                              : 'text-[#C84050] dark:text-[#F87D8A]'
                          }`}
                        >
                          {fmt(gain, {signed: true})} · {formatPercent(gainPct, true)}
                        </p>
                      ) : h.apr > 0 ? (
                        <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">
                          {h.apr.toFixed(2)}% {meta.isLiability ? 'APR' : 'APY'}
                        </p>
                      ) : (
                        <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">
                          {meta.isLiability ? 'Liability' : 'Tracked'}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="mt-4 rounded-2xl surface-recessed py-10 px-6 text-center flex flex-col items-center">
              <span className="icon-squircle flex h-11 w-11 items-center justify-center rounded-2xl bg-white dark:bg-[#14121F] text-[#738291] dark:text-[#8A99A8]">
                <TrendingUp className="h-5 w-5" />
              </span>
              <p className="mt-3 text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                No holdings in this view
              </p>
              <p className="mt-1 max-w-xs text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                Track stocks, ETFs, crypto, MP2 savings, property, and debts here.
              </p>
              <button
                type="button"
                onClick={() =>
                  onOpenAddHolding(
                    effectiveFilter === 'all'
                      ? investmentsEnabled
                        ? 'stocks'
                        : 'cash'
                      : effectiveFilter
                  )
                }
                className="btn-primary mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl px-5 text-sm font-semibold"
              >
                <Plus className="h-4 w-4" />
                Add Position
              </button>
            </div>
          )}
      </section>
      )}
    </div>
  );
};
