import React, {Suspense, lazy, useMemo, useState} from 'react';
import {
  ArrowRight,
  Landmark,
  Lock,
  Plus,
  TrendingDown,
  TrendingUp,
} from '../components/icons';
import {AccountLogo} from '../components/AccountLogo';
import {AnimatedCurrency} from '../components/AnimatedNumber';
import {CurrencyFlag} from '../components/CurrencyFlag';
import {MoneyText} from '../components/MoneyText';
import {SpaceDropdown} from '../components/SpaceDropdown';
import {SelectDropdown} from '../components/SelectDropdown';
import {useFinance} from '../context/FinanceContext';
import {
  LIQUIDITY_TIER_META,
  isExcludedFromCashflow,
  resolveAccountLiquidityTier,
  resolveHoldingLiquidityTier,
} from '../lib/financeMetrics';
import {resolveTransactionBaseAmount} from '../lib/ledgerEngine';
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
  type Account,
  type AssetClass,
  type CurrencyCode,
  type Holding,
  type LiquidityTier,
  type NavTab,
  getHoldingMarketValue,
} from '../types/finance';

const PortfolioNetWorthChart = lazy(() =>
  import('../components/PortfolioNetWorthChart').then((m) => ({
    default: m.PortfolioNetWorthChart,
  }))
);

interface PortfolioViewProps {
  embedded?: boolean;
  onNavigate?: (tab: NavTab) => void;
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

export const PortfolioView: React.FC<PortfolioViewProps> = ({
  embedded = false,
  onNavigate,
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
    dateFormat,
    theme,
    privacyMode,
    investmentsEnabled,
    toggleModule,
    fxRates,
    convertToBase,
  } = useFinance();

  const [ownerFilter, setOwnerFilter] = useState<string>('combined');
  const [timeframe, setTimeframe] = useState<TimeframeKey>(() =>
    snapshots.length >= 3 ? '6M' : '1M'
  );

  const otherMembers = useMemo(
    () => spaceMembers.filter((m) => !m.isMe),
    [spaceMembers]
  );

  const fmt = (val: number, opts?: {signed?: boolean; compact?: boolean; compactDecimals?: number}) =>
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
      kind: 'account' | 'holding' | 'forex';
      institution?: string;
      preset?: string;
      accountType?: Account['accountType'];
      color?: Account['color'];
      foreignCurrency?: CurrencyCode;
      assetColor?: string;
    }[] = [];
    const liabilityRows: {
      id: string;
      name: string;
      sub: string;
      amount: number;
      institution?: string;
      isCreditCard?: boolean;
    }[] = [];

    const pocketsByAccountId = new Map<string, number>();
    for (const p of pockets) {
      pocketsByAccountId.set(p.accountId, (pocketsByAccountId.get(p.accountId) ?? 0) + p.balance);
    }

    for (const acc of scopedAccounts) {
      const rawPocketsSum = acc.scope !== 'together' ? (pocketsByAccountId.get(acc.id) ?? 0) : 0;
      const accPocketsSum = rawPocketsSum > 0 ? convertToBase(rawPocketsSum, acc.currency) : 0;
      const val = convertToBase(acc.balance, acc.currency) + accPocketsSum;
      const tier = resolveAccountLiquidityTier(acc);
      if (val >= 0) {
        assetRows.push({
          id: `acc_${acc.id}`,
          name: acc.name,
          sub: accPocketsSum > 0 ? `${acc.currency} · incl. pockets` : acc.currency,
          amount: val,
          tier,
          kind: 'account',
          institution: acc.institution,
          preset: acc.preset,
          accountType: acc.accountType,
          color: acc.color,
        });
      } else {
        liabilityRows.push({
          id: `acc_${acc.id}`,
          name: acc.name,
          sub: acc.currency,
          amount: Math.abs(val),
          institution: acc.institution,
        });
      }
    }

    if (isPersonalIncluded) {
      for (const h of holdings) {
        const nativeCur = h.currency ?? currency;
        const val = convertToBase(getHoldingMarketValue(h), nativeCur);
        if (h.assetClass === 'debt') {
          liabilityRows.push({
            id: `hold_${h.id}`,
            name: h.name,
            sub: h.institution || 'Debt',
            amount: val,
            institution: h.institution,
          });
        } else {
          const meta = ASSET_CLASS_META[h.assetClass] ?? ASSET_CLASS_META.other;
          assetRows.push({
            id: `hold_${h.id}`,
            name: h.name,
            sub: h.institution
              ? `${meta.shortLabel} · ${h.institution}`
              : meta.shortLabel,
            amount: val,
            tier: resolveHoldingLiquidityTier(h),
            kind: 'holding',
            institution: h.institution,
            assetColor: meta.chartColor,
          });
        }
      }

      for (const fx of forexPositions) {
        assetRows.push({
          id: `fx_${fx.id}`,
          name: `${fx.foreignCurrency} Cash (${fx.location || 'Forex'})`,
          sub: `${new Intl.NumberFormat('en-US', {maximumFractionDigits: 4}).format(fx.amount)} ${fx.foreignCurrency}`,
          amount: convertToBase(fx.amount, fx.foreignCurrency),
          tier: 'liquid',
          kind: 'forex',
          foreignCurrency: fx.foreignCurrency,
        });
      }

      for (const cc of creditCards) {
        if (cc.statementBalance > 0) {
          liabilityRows.push({
            id: `cc_${cc.id}`,
            name: cc.name,
            sub: `Credit Card · ${cc.issuer}`,
            amount: convertToBase(cc.statementBalance, cc.currency),
            institution: cc.issuer,
            isCreditCard: true,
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
            institution: ln.provider,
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
        const amt = resolveTransactionBaseAmount(tx, currency, fxRates);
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
          label: formatShortDate(iso, dateFormat),
          fullLabel: formatShortDate(iso, dateFormat),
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

    const firstMonthKey = monthKeys[0] ?? '';
    const monthlyNetCashflow = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.monthKey < firstMonthKey) continue;
      if (isExcludedFromCashflow(tx)) continue;
      const matchesOwner =
        ownerFilter === 'combined'
          ? true
          : ownerFilter === 'mine'
            ? !user || tx.ownerId === user.uid
            : tx.ownerId === ownerFilter;
      if (!matchesOwner) continue;

      const amt = resolveTransactionBaseAmount(tx, currency, fxRates);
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
    fxRates,
    currency,
    dateFormat,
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
        : (high - low) * 0.14;
    const rawMin = low - pad;
    const rawMax = high + pad;
    const rawSpan = Math.max(rawMax - rawMin, 1);
    const roughStep = rawSpan / 4;
    const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
    const norm = roughStep / mag;
    const niceMult = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
    const step = niceMult * mag;
    const niceMin = Math.floor(rawMin / step) * step;
    const niceMax = Math.ceil(rawMax / step) * step;

    return {
      startValue,
      startLabel: chartSeries[0]?.label ?? '',
      endValue,
      diff,
      pct,
      isPositive: diff >= 0,
      high,
      low,
      yDomain: [niceMin, niceMax] as [number, number],
    };
  }, [chartSeries, breakdown.netWorth]);

  // Sleek Portfolio Summary pulled live from Portfolio holdings (no double-counting)
  const portfolioSummary = useMemo(() => {
    const assetHoldings = holdings.filter((h) => h.assetClass !== 'debt');
    const debtHoldings = holdings.filter((h) => h.assetClass === 'debt');
    let totalValue = 0;
    let totalCost = 0;
    const byClass = new Map<AssetClass, number>();
    for (const h of assetHoldings) {
      const nativeCur = h.currency ?? currency;
      const mvNative = getHoldingMarketValue(h);
      const cbNative = h.costBasis > 0 ? h.costBasis : mvNative;
      const mvBase = convertToBase(mvNative, nativeCur);
      const cbBase = convertToBase(cbNative, nativeCur);
      totalValue += mvBase;
      totalCost += cbBase;
      byClass.set(h.assetClass, (byClass.get(h.assetClass) ?? 0) + mvBase);
    }
    const pnl = totalValue - totalCost;
    const pnlPct = totalCost > 0.005 ? (pnl / totalCost) * 100 : null;
    const slices = Array.from(byClass.entries())
      .map(([assetClass, val]) => ({
        assetClass,
        meta: ASSET_CLASS_META[assetClass] ?? ASSET_CLASS_META.other,
        val,
        pct: totalValue > 0 ? (val / totalValue) * 100 : 0,
      }))
      .sort((a, b) => b.val - a.val);
    return {
      count: assetHoldings.length,
      totalValue,
      totalCost,
      pnl,
      pnlPct,
      slices,
      debtHoldings,
    };
  }, [holdings, currency, convertToBase]);

  const handleOpenPortfolioPage = async () => {
    triggerHaptic('selection');
    if (!investmentsEnabled) {
      await toggleModule('investments');
    }
    onNavigate?.('investments');
  };

  const isDark = theme === 'dark';
  const isDailyWindow = timeframe === '1W' || timeframe === '1M';

  return (
    <div className="space-y-4 sm:space-y-6 pb-6 sm:pb-8">
      {/* Top Bar: Label + Per-Member Tabs */}
      {(!embedded || togetherSpace) && (
        <div className="space-y-3">
          {!embedded && (
            <div className="hidden lg:block">
              <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-[#111820] dark:text-[#F1F5F9]">
                Net Worth &amp; Portfolio
              </h1>
              <p className="mt-1 text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
                Total assets, investments, and net worth growth over time
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <SpaceDropdown
              mode="filter"
              value={ownerFilter === 'mine' ? 'mine' : ownerFilter === 'combined' ? 'all' : 'together'}
              onChange={(next) => {
                if (next === 'all') setOwnerFilter('combined');
                else if (next === 'mine') setOwnerFilter('mine');
                else setOwnerFilter('combined');
              }}
              ariaLabel="Filter net worth by space"
              className="min-h-[38px] rounded-2xl text-xs"
            />
            {otherMembers.length > 0 && (
              <SelectDropdown
                variant="toolbar"
                ariaLabel="Filter net worth by member"
                value={ownerFilter}
                onChange={setOwnerFilter}
                active={ownerFilter !== 'combined'}
                menuMinWidth={185}
                options={[
                  {value: 'combined', label: 'All Members'},
                  {value: 'mine', label: 'Personal Only'},
                  ...otherMembers.map((m) => ({value: m.uid, label: m.name})),
                ]}
                className="min-h-[38px] rounded-2xl text-xs"
              />
            )}
          </div>
        </div>
      )}

      {/* Historical Net Worth Spotlight Hero Chart + Headline + Timeframe Switcher */}
      <section className="surface-hero rounded-2xl sm:rounded-[28px] p-3.5 sm:p-6 space-y-3.5 sm:space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#544A86] dark:text-[#A8A4BA]">
              Total Net Worth · {TIMEFRAME_LABELS[timeframe]}
            </p>
            <p className="mt-1 money-hero text-[clamp(1.65rem,7.2vw,2.75rem)] sm:text-5xl leading-[1.12] font-semibold tracking-[-0.025em] tabular-nums text-[#1E1D26] dark:text-[#F2F1FA] break-words">
              <AnimatedCurrency value={breakdown.netWorth} currency={currency} masked={privacyMode} />
            </p>
            <div
              aria-hidden={privacyMode}
              className={`mt-1.5 inline-flex flex-wrap items-center gap-1.5 text-xs sm:text-sm font-medium tabular-nums ${
                privacyMode ? 'invisible select-none' : ''
              } ${
                periodStats.isPositive
                  ? 'text-cf-pos'
                  : 'text-cf-neg'
              }`}
            >
              {periodStats.isPositive ? (
                <TrendingUp className="h-4 w-4 shrink-0" />
              ) : (
                <TrendingDown className="h-4 w-4 shrink-0" />
              )}
              <span>
                <MoneyText value={fmt(periodStats.diff, {signed: true})} />
              </span>
              {periodStats.pct !== null && (
                <span className="font-semibold">
                  ({formatPercent(periodStats.pct, true)})
                </span>
              )}
              <span className="font-sans text-xs font-normal text-[#738291] dark:text-[#9A9AA3]">
                · vs {periodStats.startLabel}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-7 sm:inline-flex rounded-2xl surface-recessed filter-track-compact p-1 w-full sm:w-auto shrink-0">
            {(['1W', '1M', '3M', '6M', 'YTD', '1Y', 'All'] as TimeframeKey[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => {
                  if (timeframe !== tf) triggerHaptic('selection');
                  setTimeframe(tf);
                }}
                className={`no-press relative min-h-[34px] rounded-xl px-1.5 sm:px-2.5 tabular-nums text-[11px] sm:text-xs font-semibold ${
                  timeframe === tf
                    ? 'seg-pill-active'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
                }`}
              >
                <span className="relative z-10">{tf}</span>
              </button>
            ))}
          </div>
        </div>

        <div data-networth-chart-box className="h-60 sm:h-80 w-full">
          <Suspense
            fallback={
              <div
                aria-busy="true"
                className="h-full w-full rounded-2xl bg-white/55 dark:bg-white/[0.04]"
              />
            }
          >
            <PortfolioNetWorthChart
              chartSeries={chartSeries}
              startValue={periodStats.startValue}
              yDomain={periodStats.yDomain}
              isPositive={periodStats.isPositive}
              isDark={isDark}
              currency={currency}
              privacyMode={privacyMode}
              isDailyWindow={isDailyWindow}
            />
          </Suspense>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-3 pt-4 border-t border-[#111820]/[0.06] dark:border-white/[0.08]">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[#544A86]/80 dark:text-[#9A9AA3] truncate">
              Start ({periodStats.startLabel})
            </p>
            <p
              title={fmt(periodStats.startValue)}
              className="mt-0.5 text-xs sm:text-sm font-semibold tabular-nums text-[#111820] dark:text-[#F4F4F6] whitespace-nowrap"
            >
              <MoneyText
                value={fmt(periodStats.startValue, {
                  compact: true,
                  compactDecimals: Math.abs(periodStats.startValue) >= 1_000_000 ? 2 : 1,
                })}
                muteCents={false}
              />
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[#544A86]/80 dark:text-[#9A9AA3] truncate">
              {timeframe} High
            </p>
            <p
              title={fmt(periodStats.high)}
              className="mt-0.5 text-xs sm:text-sm font-semibold tabular-nums text-cf-pos whitespace-nowrap"
            >
              <MoneyText
                value={fmt(periodStats.high, {
                  compact: true,
                  compactDecimals: Math.abs(periodStats.high) >= 1_000_000 ? 2 : 1,
                })}
                muteCents={false}
              />
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[#544A86]/80 dark:text-[#9A9AA3] truncate">
              {timeframe} Low
            </p>
            <p
              title={fmt(periodStats.low)}
              className="mt-0.5 text-xs sm:text-sm font-semibold tabular-nums text-[#4E5D6C] dark:text-[#C5C5CE] whitespace-nowrap"
            >
              <MoneyText
                value={fmt(periodStats.low, {
                  compact: true,
                  compactDecimals: Math.abs(periodStats.low) >= 1_000_000 ? 2 : 1,
                })}
                muteCents={false}
              />
            </p>
          </div>
        </div>
      </section>

      {/* 3-Tier Liquidity Breakdown (Liquid · Marketable · Locked) */}
      <section
        className={`grid grid-cols-1 gap-3.5 sm:gap-4 ${
          investmentsEnabled
            ? 'md:grid-cols-2 xl:grid-cols-3'
            : 'sm:grid-cols-2'
        }`}
      >
        <div className="surface-card rounded-[24px] p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="icon-squircle flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E6E6FA] dark:bg-[var(--surface-elevated)] text-brand-ink">
                <Landmark className="h-4 w-4" weight="duotone" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  {LIQUIDITY_TIER_META.liquid.label}
                </p>
                <p className="text-[11px] leading-snug text-[#738291] dark:text-[#6E7E8F] line-clamp-2 whitespace-normal">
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
              <MoneyText value={fmt(breakdown.liquidAssets)} />
            </p>
            <span className="shrink-0 text-[11px] text-[#738291] dark:text-[#6E7E8F]">
              {breakdown.liquidCount}{' '}
              {breakdown.liquidCount === 1 ? 'source' : 'sources'}
            </span>
          </div>

          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#F1F0F6] dark:bg-[var(--surface-elevated)]">
            <div
              className="h-full w-full origin-left rounded-full bg-brand-track transition-transform duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)]"
              style={{transform: `scaleX(${Math.min(100, Math.max(0, breakdown.liquidPct)) / 100})`}}
            />
          </div>
        </div>

        {investmentsEnabled && (
          <div className="surface-card min-w-0 rounded-[24px] p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="icon-squircle flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF3FA] dark:bg-[#15283A] text-[#2563A8] dark:text-[#75B4F8]">
                  <TrendingUp className="h-4 w-4" weight="duotone" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                    {LIQUIDITY_TIER_META.marketable.label}
                  </p>
                  <p className="text-[11px] leading-snug text-[#738291] dark:text-[#6E7E8F] line-clamp-2 whitespace-normal">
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
                <MoneyText value={fmt(breakdown.marketableAssets)} />
              </p>
              <span className="shrink-0 text-[11px] text-[#738291] dark:text-[#6E7E8F]">
                {breakdown.marketableCount}{' '}
                {breakdown.marketableCount === 1 ? 'position' : 'positions'}
              </span>
            </div>

            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#F1F0F6] dark:bg-[var(--surface-elevated)]">
              <div
                className="h-full w-full origin-left rounded-full bg-[#2563A8] dark:bg-[#75B4F8] transition-transform duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)]"
                style={{transform: `scaleX(${Math.min(100, Math.max(0, breakdown.marketablePct)) / 100})`}}
              />
            </div>
          </div>
        )}

        <div
          className={`surface-card min-w-0 rounded-[24px] p-4 sm:p-5 ${
            investmentsEnabled ? 'md:col-span-2 xl:col-span-1' : ''
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="icon-squircle flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDF4E5] dark:bg-[#2F2312] text-[#B87318] dark:text-[#F0B95B]">
                <Lock className="h-4 w-4" weight="duotone" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  {LIQUIDITY_TIER_META.locked.label}
                </p>
                <p className="text-[11px] leading-snug text-[#738291] dark:text-[#6E7E8F] line-clamp-2 whitespace-normal">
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
              <MoneyText value={fmt(breakdown.lockedAssets)} />
            </p>
            <span className="shrink-0 text-[11px] text-[#738291] dark:text-[#6E7E8F]">
              {breakdown.lockedCount}{' '}
              {breakdown.lockedCount === 1 ? 'asset' : 'assets'}
            </span>
          </div>

          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#F1F0F6] dark:bg-[var(--surface-elevated)]">
            <div
              className="h-full w-full origin-left rounded-full bg-[#B87318] dark:bg-[#F0B95B] transition-transform duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)]"
              style={{transform: `scaleX(${Math.min(100, Math.max(0, breakdown.lockedPct)) / 100})`}}
            />
          </div>
        </div>
      </section>

      {/* Clean Assets vs Liabilities Breakdown */}
      <section className="space-y-2.5">
        <h2 className="px-1 text-xs font-semibold uppercase tracking-wider text-[#4E5D6C] dark:text-[#9AA8B6]">
          Breakdown
        </h2>
        <div className="surface-card rounded-[28px] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 bg-[#F8F7FC] dark:bg-[var(--surface-input)] border-b border-[#111820]/[0.06] dark:border-white/[0.06]">
            <span className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">Assets</span>
            <span className="text-sm font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
              <MoneyText value={fmt(breakdown.totalAssets)} />
            </span>
          </div>
          <div className="list-inset-compact">
            {breakdown.assetRows.length === 0 ? (
              <p className="px-5 py-4 text-xs text-[#738291] dark:text-[#6E7E8F]">No assets in this view.</p>
            ) : (
              breakdown.assetRows.map((row) => (
                <div key={row.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {row.kind === 'account' ? (
                      <AccountLogo
                        name={row.name}
                        institution={row.institution}
                        preset={row.preset}
                        accountType={row.accountType}
                        color={row.color}
                        size="sm"
                      />
                    ) : row.kind === 'forex' && row.foreignCurrency ? (
                      <span className="icon-squircle flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F2F0FE] dark:bg-[var(--surface-elevated)]">
                        <CurrencyFlag code={row.foreignCurrency} size="md" />
                      </span>
                    ) : (
                      <AccountLogo
                        name={row.name}
                        institution={row.institution}
                        size="sm"
                      />
                    )}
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
                    <MoneyText value={fmt(row.amount)} />
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="flex items-center justify-between px-5 py-3.5 bg-[#F8F7FC] dark:bg-[var(--surface-input)] border-y border-[#111820]/[0.06] dark:border-white/[0.06]">
            <span className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
              Liabilities
            </span>
            <span className="text-sm font-semibold tabular-nums text-cf-neg">
              <MoneyText
                value={
                  breakdown.totalLiabilities > 0 ? `−${fmt(breakdown.totalLiabilities)}` : fmt(0)
                }
              />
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
                  <div className="flex items-center gap-3 min-w-0">
                    <AccountLogo
                      name={row.name}
                      institution={row.institution}
                      isCreditCard={row.isCreditCard}
                      color="plum"
                      size="sm"
                    />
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
                  <span className="shrink-0 text-sm font-medium tabular-nums text-cf-neg">
                    <MoneyText value={`−${fmt(row.amount)}`} />
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Sleek Portfolio Summary Card linking 1-tap to dedicated Portfolio page */}
      <section className="surface-card rounded-[28px] p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="flex items-start gap-3.5 min-w-0">
            <span className="icon-squircle flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EFEBFD] dark:bg-[#241B47] text-brand-ink">
              <TrendingUp className="h-5 w-5" weight="duotone" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  Portfolio &amp; Investments
                </h2>
                <span className="rounded-full bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#4E5D6C] dark:text-[#9AA8B6]">
                  {portfolioSummary.count}{' '}
                  {portfolioSummary.count === 1 ? 'position' : 'positions'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">
                {portfolioSummary.count > 0
                  ? 'Pulled live into Marketable & Locked tiers above with zero double-counting.'
                  : 'Track stocks, ETFs, crypto, MP2, bonds, property & other holdings in one dedicated workspace.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleOpenPortfolioPage()}
              className="btn-primary min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-2xl px-4 text-xs sm:text-sm font-semibold whitespace-nowrap"
            >
              <span>Manage Portfolio</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onOpenAddHolding('stocks')}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] px-3.5 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9] whitespace-nowrap transition"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Position
            </button>
          </div>
        </div>

        {portfolioSummary.count > 0 && (
          <div className="space-y-3 pt-3 border-t border-[#15102A]/[0.06] dark:border-white/[0.06]">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-2.5 tabular-nums">
                <span className="text-xl sm:text-2xl font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  <MoneyText value={fmt(portfolioSummary.totalValue)} />
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    portfolioSummary.pnl >= 0
                      ? 'bg-cf-pos-soft text-cf-pos'
                      : 'bg-cf-neg-soft text-cf-neg'
                  }`}
                >
                  <MoneyText value={fmt(portfolioSummary.pnl, {signed: true})} />
                  {portfolioSummary.pnlPct !== null && !privacyMode
                    ? ` (${formatPercent(portfolioSummary.pnlPct, true)})`
                    : ''}
                </span>
              </div>
              <span className="text-xs tabular-nums text-[#738291] dark:text-[#8A99A8]">
                Cost basis <MoneyText value={fmt(portfolioSummary.totalCost)} />
              </span>
            </div>

            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#ECEBF3] dark:bg-[var(--surface-elevated)] gap-0.5">
              {portfolioSummary.slices.map((s) => (
                <div
                  key={s.assetClass}
                  title={`${s.meta.label}: ${fmt(s.val)} (${formatPercent(s.pct)})`}
                  style={{
                    width: `${Math.max(s.pct, 2)}%`,
                    backgroundColor: s.meta.chartColor,
                  }}
                  className="h-full first:rounded-l-full last:rounded-r-full"
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
              {portfolioSummary.slices.slice(0, 5).map((s) => (
                <div key={s.assetClass} className="inline-flex items-center gap-1.5 tabular-nums">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{backgroundColor: s.meta.chartColor}}
                  />
                  <span className="font-medium text-[#111820] dark:text-[#F1F5F9]">
                    {s.meta.shortLabel}
                  </span>
                  <span className="text-[#738291] dark:text-[#8A99A8]">
                    {Math.round(s.pct)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {portfolioSummary.debtHoldings.length > 0 && (
          <div className="pt-3 border-t border-[#15102A]/[0.06] dark:border-white/[0.06] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#4E5D6C] dark:text-[#9AA8B6]">
                Tracked Debts &amp; Liabilities
              </span>
              <button
                type="button"
                onClick={() => onOpenAddHolding('debt')}
                className="text-xs font-medium text-brand-ink hover:underline"
              >
                + Add Liability
              </button>
            </div>
            <div className="divide-y divide-[#15102A]/[0.05] dark:divide-white/[0.05]">
              {portfolioSummary.debtHoldings.map((h) => {
                const val = convertToBase(getHoldingMarketValue(h), h.currency ?? currency);
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => onEditHolding(h)}
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:opacity-80 transition"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#111820] dark:text-[#F1F5F9] truncate">
                        {h.name}
                      </p>
                      <p className="text-xs text-[#738291] dark:text-[#8A99A8] truncate">
                        {h.institution || 'Liability'}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-medium tabular-nums text-cf-neg">
                      <MoneyText value={`−${fmt(val)}`} />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
