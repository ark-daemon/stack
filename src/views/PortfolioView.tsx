import React, {useMemo, useState} from 'react';
import {
  EChartsLineChart,
  type ChartConfig,
} from '@/components/evilcharts/charts/echarts-line-chart';
import {
  Bitcoin,
  Building2,
  CreditCard,
  Landmark,
  Plus,
  Search,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {motion} from 'motion/react';
import {AnimatedCurrency} from '../components/AnimatedNumber';
import {useFinance} from '../context/FinanceContext';
import {buildAxisTooltipOption, buildYAxisOption} from '../lib/chartHelpers';
import {FLUID_SPRINGS} from '../lib/fluidPhysics';
import {
  formatCurrency,
  formatMonthLabel,
  formatPercent,
  getCurrentMonthKey,
  shiftMonthKey,
} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {
  ASSET_CLASS_META,
  type AssetClass,
  type Holding,
  getHoldingMarketValue,
} from '../types/finance';

interface PortfolioViewProps {
  onOpenAddHolding: (defaultClass?: AssetClass) => void;
  onEditHolding: (holding: Holding) => void;
}

type TimeframeKey = '3M' | '6M' | 'YTD' | '1Y' | '5Y';

interface NetWorthPoint {
  monthKey: string;
  label: string;
  fullLabel: string;
  netWorth: number;
  momDelta: number | null;
}

const TIMEFRAME_LABELS: Record<TimeframeKey, string> = {
  '3M': 'last 3 months',
  '6M': 'last 6 months',
  YTD: 'year to date',
  '1Y': 'last 12 months',
  '5Y': 'historical',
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
      return <TrendingUp className={className} />;
    case 'crypto':
      return <Bitcoin className={className} />;
    case 'cash':
      return <Landmark className={className} />;
    case 'real_estate':
      return <Building2 className={className} />;
    case 'debt':
      return <CreditCard className={className} />;
  }
};

export const PortfolioView: React.FC<PortfolioViewProps> = ({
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
    convertToBase,
  } = useFinance();

  const [ownerFilter, setOwnerFilter] = useState<string>('combined');
  const [timeframe, setTimeframe] = useState<TimeframeKey>('6M');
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
      bucket: 'liquid' | 'invested';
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
      const bucket: 'liquid' | 'invested' =
        acc.accountType === 'stocks' || acc.accountType === 'crypto'
          ? 'invested'
          : 'liquid';
      if (val >= 0) {
        assetRows.push({
          id: `acc_${acc.id}`,
          name: acc.name,
          sub: accPocketsSum > 0 ? `${acc.currency} · incl. pockets` : acc.currency,
          amount: val,
          bucket,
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
            bucket: h.assetClass === 'cash' ? 'liquid' : 'invested',
          });
        }
      }

      for (const fx of forexPositions) {
        assetRows.push({
          id: `fx_${fx.id}`,
          name: `${fx.foreignCurrency} Cash (${fx.location || 'Forex'})`,
          sub: `${fx.amount.toLocaleString()} ${fx.foreignCurrency}`,
          amount: convertToBase(fx.amount, fx.foreignCurrency),
          bucket: 'liquid',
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

    const liquidRows = assetRows.filter((r) => r.bucket === 'liquid');
    const investedRows = assetRows.filter((r) => r.bucket === 'invested');
    const liquidAssets = liquidRows.reduce((s, r) => s + r.amount, 0);
    const investedAssets = investedRows.reduce((s, r) => s + r.amount, 0);
    const liquidPct = totalAssets > 0 ? (liquidAssets / totalAssets) * 100 : 0;
    const investedPct = totalAssets > 0 ? (investedAssets / totalAssets) * 100 : 0;

    return {
      assetRows,
      liabilityRows,
      totalAssets,
      totalLiabilities,
      netWorth: totalAssets - totalLiabilities,
      liquidAssets,
      investedAssets,
      liquidCount: liquidRows.length,
      investedCount: investedRows.length,
      liquidPct,
      investedPct,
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
    } else if (timeframe === '5Y') {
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
      if (tx.type === 'transfer') continue;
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

  const filteredHoldings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return holdings.filter((h) => {
      if (activeFilter !== 'all' && h.assetClass !== activeFilter) return false;
      if (!q) return true;
      return (
        h.name.toLowerCase().includes(q) ||
        h.symbol.toLowerCase().includes(q) ||
        h.institution.toLowerCase().includes(q) ||
        h.note.toLowerCase().includes(q)
      );
    });
  }, [holdings, activeFilter, search]);

  const filteredSubtotal = useMemo(
    () =>
      filteredHoldings.reduce((sum, h) => {
        const val = getHoldingMarketValue(h);
        return h.assetClass === 'debt' && activeFilter === 'all' ? sum - val : sum + val;
      }, 0),
    [filteredHoldings, activeFilter]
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
            text: `${formatCurrency(point.momDelta, currency, {signed: true})} MoM`,
            tone: point.momDelta >= 0 ? 'positive' : 'negative',
          };
        },
      }),
    }),
    [isDark, periodStats.yDomain, periodStats.isPositive, currency, privacyMode, chartSeries],
  );

  return (
    <div className="space-y-6 pb-8">
      {/* Top Bar: Label + Per-Member Tabs */}
      {(togetherSpace || true) && (
        <div
          className={`flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            togetherSpace ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="hidden lg:block">
            <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">
              Net Worth
            </p>
            <h1 className="mt-0.5 text-2xl sm:text-3xl font-semibold tracking-tight text-[#111820] dark:text-[#F1F5F9]">
              Net Worth &amp; Portfolio
            </h1>
          </div>

          {togetherSpace && (
            <div className="inline-flex rounded-2xl surface-card p-1 overflow-x-auto no-scrollbar scroll-fade-right sm:scroll-fade-none max-w-full">
              <button
                type="button"
                onClick={() => {
                  if (ownerFilter !== 'combined') triggerHaptic('selection');
                  setOwnerFilter('combined');
                }}
                className={`relative min-h-[38px] sm:min-h-[34px] rounded-xl px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  ownerFilter === 'combined'
                    ? 'text-white'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                {ownerFilter === 'combined' && (
                  <motion.span
                    layoutId="portfolio-owner-pill"
                    transition={FLUID_SPRINGS.indicator}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-xl bg-[#5B3FD1]"
                  />
                )}
                <span className="relative z-10">Combined</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (ownerFilter !== 'mine') triggerHaptic('selection');
                  setOwnerFilter('mine');
                }}
                className={`relative min-h-[38px] sm:min-h-[34px] rounded-xl px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  ownerFilter === 'mine'
                    ? 'text-white'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                {ownerFilter === 'mine' && (
                  <motion.span
                    layoutId="portfolio-owner-pill"
                    transition={FLUID_SPRINGS.indicator}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-xl bg-[#5B3FD1]"
                  />
                )}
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
                    className={`relative min-h-[38px] sm:min-h-[34px] rounded-xl px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      ownerFilter === m.uid
                        ? 'text-white'
                        : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                    }`}
                  >
                    {ownerFilter === m.uid && (
                      <motion.span
                        layoutId="portfolio-owner-pill"
                        transition={FLUID_SPRINGS.indicator}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-xl bg-[#5B3FD1]"
                      />
                    )}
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
      <section className="surface-hero rounded-[28px] p-4 sm:p-8 space-y-5 sm:space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#738291] dark:text-[#8A99A8]">
              Total Net Worth · {TIMEFRAME_LABELS[timeframe]}
            </p>
            <p className="mt-1 font-mono text-[clamp(1.75rem,7.8vw,3rem)] sm:text-5xl leading-[1.12] font-semibold tracking-[-0.03em] tabular-nums text-[#111820] dark:text-[#F1F5F9] break-words">
              <AnimatedCurrency value={breakdown.netWorth} currency={currency} masked={privacyMode} />
            </p>
            {!privacyMode && (
              <div
                className={`mt-2 inline-flex flex-wrap items-center gap-1.5 font-mono text-xs sm:text-sm font-medium tabular-nums ${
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

          <div className="grid grid-cols-5 sm:inline-flex rounded-2xl surface-recessed p-1 w-full sm:w-auto shrink-0">
            {(['3M', '6M', 'YTD', '1Y', '5Y'] as TimeframeKey[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => {
                  if (timeframe !== tf) triggerHaptic('selection');
                  setTimeframe(tf);
                }}
                className={`relative min-h-[38px] sm:min-h-[34px] rounded-xl px-2 sm:px-3 font-mono text-xs font-medium transition-colors ${
                  timeframe === tf
                    ? 'text-white'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
                }`}
              >
                {timeframe === tf && (
                  <motion.span
                    layoutId="portfolio-tf-pill"
                    transition={FLUID_SPRINGS.indicator}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-xl bg-[#5B3FD1]"
                  />
                )}
                <span className="relative z-10">{tf}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="h-56 sm:h-64 w-full">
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
            <EChartsLineChart.Line dataKey="netWorth" strokeWidth={2.75}>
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
              className="mt-0.5 font-mono text-xs sm:text-sm font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9] whitespace-nowrap"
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
              className="mt-0.5 font-mono text-xs sm:text-sm font-semibold tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8] whitespace-nowrap"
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
              className="mt-0.5 font-mono text-xs sm:text-sm font-semibold tabular-nums text-[#4E5D6C] dark:text-[#9AA8B6] whitespace-nowrap"
            >
              {fmt(periodStats.low, {compact: true})}
            </p>
          </div>
        </div>
      </section>

      {/* Compact Liquid vs Invested Assets Summary */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
        <div className="surface-card rounded-[24px] p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="icon-squircle flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]">
                <Landmark className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  Liquid Assets
                </p>
                <p className="text-[11px] text-[#738291] dark:text-[#6E7E8F] truncate">
                  Banks, e-wallets, cash &amp; forex
                </p>
              </div>
            </div>
            <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[#5B3FD1] dark:text-[#A78BFA]">
              {formatPercent(breakdown.liquidPct)}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <p
              title={fmt(breakdown.liquidAssets)}
              className="font-mono text-[clamp(1.125rem,5.4vw,1.5rem)] sm:text-2xl font-semibold tracking-tight tabular-nums text-[#111820] dark:text-[#F1F5F9] break-words"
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
              className="h-full rounded-full bg-[#5B3FD1] dark:bg-[#A78BFA] transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{width: `${Math.min(100, Math.max(0, breakdown.liquidPct))}%`}}
            />
          </div>
        </div>

        <div className="surface-card rounded-[24px] p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="icon-squircle flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF3FA] dark:bg-[#15283A] text-[#2563A8] dark:text-[#75B4F8]">
                <TrendingUp className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  Invested Assets
                </p>
                <p className="text-[11px] text-[#738291] dark:text-[#6E7E8F] truncate">
                  Stocks, crypto &amp; property
                </p>
              </div>
            </div>
            <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[#2563A8] dark:text-[#75B4F8]">
              {formatPercent(breakdown.investedPct)}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <p
              title={fmt(breakdown.investedAssets)}
              className="font-mono text-[clamp(1.125rem,5.4vw,1.5rem)] sm:text-2xl font-semibold tracking-tight tabular-nums text-[#111820] dark:text-[#F1F5F9] break-words"
            >
              {fmt(breakdown.investedAssets)}
            </p>
            <span className="shrink-0 text-[11px] text-[#738291] dark:text-[#6E7E8F]">
              {breakdown.investedCount}{' '}
              {breakdown.investedCount === 1 ? 'position' : 'positions'}
            </span>
          </div>

          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#F1F0F6] dark:bg-[#1C192B]">
            <div
              className="h-full rounded-full bg-[#2563A8] dark:bg-[#75B4F8] transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{width: `${Math.min(100, Math.max(0, breakdown.investedPct))}%`}}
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
            <span className="font-mono text-sm font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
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
                    <span className="icon-squircle flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]">
                      <Wallet className="h-4 w-4" />
                    </span>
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
                  </div>
                  <span className="shrink-0 font-mono text-sm font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9]">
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
            <span className="font-mono text-sm font-semibold tabular-nums text-[#C84050] dark:text-[#F87D8A]">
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
                  <span className="shrink-0 font-mono text-sm font-medium tabular-nums text-[#C84050] dark:text-[#F87D8A]">
                    −{fmt(row.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Multi-Asset Holdings Manager */}
      <section className="surface-card rounded-[28px] p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4">
          <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto no-scrollbar scroll-fade-right sm:scroll-fade-none pb-1 pr-6 sm:pr-0">
            {FILTER_TABS.map((tab) => {
              const active = activeFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    if (activeFilter !== tab.key) triggerHaptic('selection');
                    setActiveFilter(tab.key);
                  }}
                  className={`relative min-h-[38px] rounded-2xl px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-white dark:text-[#0C0B12]'
                      : 'bg-[#F1F0F6] dark:bg-[#0F0D18] text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="portfolio-holdings-filter-pill"
                      transition={FLUID_SPRINGS.indicator}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-2xl bg-[#111820] dark:bg-[#F1F5F9]"
                    />
                  )}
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
                className="w-full sm:w-52 min-h-[44px] sm:min-h-[42px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] pl-10 pr-3.5 text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-[#5B3FD1] dark:focus:border-[#A78BFA] focus:ring-2 focus:ring-[#5B3FD1]/20 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() =>
                onOpenAddHolding(activeFilter === 'all' ? 'stocks' : activeFilter)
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
            {filteredHoldings.length === 1 ? 'investment position' : 'investment positions'} · Tap to update
          </span>
          <span className="font-mono tabular-nums font-medium text-[#111820] dark:text-[#F1F5F9]">
            Subtotal:{' '}
            {activeFilter === 'debt' ? `−${fmt(filteredSubtotal)}` : fmt(filteredSubtotal)}
          </span>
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

                    <div className="text-right font-mono tabular-nums shrink-0">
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
                  onOpenAddHolding(activeFilter === 'all' ? 'stocks' : activeFilter)
                }
                className="btn-primary mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl px-5 text-sm font-semibold"
              >
                <Plus className="h-4 w-4" />
                Add Position
              </button>
            </div>
          )}
      </section>
    </div>
  );
};
