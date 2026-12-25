import React, {useMemo, useState} from 'react';
import {
  Check,
  Edit3,
  Plus,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
} from '../components/icons';
import {AnimatedCurrency} from '../components/AnimatedNumber';
import {MoneyText} from '../components/MoneyText';
import {SheetModal} from '../components/SheetModal';
import {SpaceDropdown} from '../components/SpaceDropdown';
import {useFinance} from '../context/FinanceContext';
import {toast} from 'sonner';
import {
  LIQUIDITY_TIER_META,
  resolveHoldingLiquidityTier,
} from '../lib/financeMetrics';
import {formatAppDate, formatCurrency, formatPercent} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {AssetClassIcon, PlatformLogo} from '../lib/investmentPlatforms';
import {
  ASSET_CLASS_META,
  PORTFOLIO_ASSET_CLASSES,
  type AssetClass,
  type Holding,
  type ScopeFilter,
  getHoldingMarketValue,
} from '../types/finance';

interface InvestmentsViewProps {
  onOpenAddPosition: (defaultClass?: AssetClass) => void;
  onEditPosition: (holding: Holding) => void;
}

type GroupMode = 'asset_class' | 'platform' | 'all';
type PortfolioDomain = 'all' | 'stocks_funds' | 'crypto' | 'other';

function getAssetDomain(cls: AssetClass): Exclude<PortfolioDomain, 'all'> {
  if (cls === 'stocks' || cls === 'etfs') return 'stocks_funds';
  if (cls === 'crypto') return 'crypto';
  return 'other';
}

const DOMAIN_TABS: {key: PortfolioDomain; label: string; shortLabel: string}[] = [
  {key: 'all', label: 'All Assets', shortLabel: 'All'},
  {key: 'stocks_funds', label: 'Stocks & Funds', shortLabel: 'Stocks & Funds'},
  {key: 'crypto', label: 'Crypto', shortLabel: 'Crypto'},
  {key: 'other', label: 'Other Assets', shortLabel: 'Other'},
];

interface EnrichedHolding {
  holding: Holding;
  nativeCurrency: NonNullable<Holding['currency']>;
  usesUnits: boolean;
  marketValueNative: number;
  costBasisNative: number;
  marketValueBase: number;
  costBasisBase: number;
  pnlBase: number;
  pnlPct: number | null;
  avgBuyNative: number | null;
}

export const InvestmentsView: React.FC<InvestmentsViewProps> = ({
  onOpenAddPosition,
  onEditPosition,
}) => {
  const {
    holdings,
    currency,
    dateFormat,
    privacyMode,
    convertToBase,
    saveHolding,
    deleteHolding,
  } = useFinance();

  const [spaceFilter, setSpaceFilter] = useState<ScopeFilter>('all');
  const [domainFilter, setDomainFilter] = useState<PortfolioDomain>('all');
  const [groupMode, setGroupMode] = useState<GroupMode>('asset_class');
  const [classFilter, setClassFilter] = useState<AssetClass | 'all'>('all');
  const [search, setSearch] = useState('');
  const [hoveredSlice, setHoveredSlice] = useState<AssetClass | null>(null);

  // Selected holding for Position Details drawer / bottom sheet
  const [selectedHoldingId, setSelectedHoldingId] = useState<string | null>(null);
  const [quickPriceInput, setQuickPriceInput] = useState('');
  const [tradeMode, setTradeMode] = useState<'add' | 'trim'>('add');
  const [tradeQtyInput, setTradeQtyInput] = useState('');
  const [tradePriceInput, setTradePriceInput] = useState('');
  const [busyDetailAction, setBusyDetailAction] = useState<'price' | 'trade' | 'delete' | null>(null);

  const fmt = (val: number, opts?: {signed?: boolean; compact?: boolean}) =>
    formatCurrency(val, currency, {...opts, masked: privacyMode});

  // Portfolio positions exclude legacy 'debt' liabilities
  const portfolioHoldings = useMemo<EnrichedHolding[]>(() => {
    return holdings
      .filter((h) => h.assetClass !== 'debt')
      .filter((h) => {
        if (spaceFilter === 'all') return true;
        if (spaceFilter === 'mine') return h.scope !== 'together';
        return h.scope === 'together';
      })
      .map((h) => {
        const nativeCurrency = h.currency ?? currency;
        const meta = ASSET_CLASS_META[h.assetClass] ?? ASSET_CLASS_META.other;
        const usesUnits = h.entryMode ? h.entryMode === 'units' : meta.usesUnits;
        const marketValueNative = getHoldingMarketValue(h);
        const costBasisNative = h.costBasis > 0 ? h.costBasis : marketValueNative;
        const marketValueBase = convertToBase(marketValueNative, nativeCurrency);
        const costBasisBase = convertToBase(costBasisNative, nativeCurrency);
        const pnlBase = marketValueBase - costBasisBase;
        const pnlPct = costBasisBase > 0.005 ? (pnlBase / costBasisBase) * 100 : null;
        const avgBuyNative =
          usesUnits && h.quantity > 0 ? costBasisNative / h.quantity : null;
        return {
          holding: h,
          nativeCurrency,
          usesUnits,
          marketValueNative,
          costBasisNative,
          marketValueBase,
          costBasisBase,
          pnlBase,
          pnlPct,
          avgBuyNative,
        };
      })
      .sort((a, b) => b.marketValueBase - a.marketValueBase);
  }, [holdings, spaceFilter, currency, convertToBase]);

  const domainCounts = useMemo(() => {
    const counts: Record<PortfolioDomain, number> = {
      all: portfolioHoldings.length,
      stocks_funds: 0,
      crypto: 0,
      other: 0,
    };
    for (const item of portfolioHoldings) {
      counts[getAssetDomain(item.holding.assetClass)] += 1;
    }
    return counts;
  }, [portfolioHoldings]);

  const domainHoldings = useMemo(() => {
    if (domainFilter === 'all') return portfolioHoldings;
    return portfolioHoldings.filter(
      (item) => getAssetDomain(item.holding.assetClass) === domainFilter
    );
  }, [portfolioHoldings, domainFilter]);

  // Hero Totals & Allocation Bar Slices (scoped to active domain)
  const summary = useMemo(() => {
    const totalValue = domainHoldings.reduce((s, item) => s + item.marketValueBase, 0);
    const totalCost = domainHoldings.reduce((s, item) => s + item.costBasisBase, 0);
    const totalPnl = totalValue - totalCost;
    const totalPnlPct = totalCost > 0.005 ? (totalPnl / totalCost) * 100 : null;

    const byClass = new Map<AssetClass, {value: number; count: number}>();
    for (const item of domainHoldings) {
      const cls = item.holding.assetClass;
      const cur = byClass.get(cls) ?? {value: 0, count: 0};
      cur.value += item.marketValueBase;
      cur.count += 1;
      byClass.set(cls, cur);
    }

    const slices = Array.from(byClass.entries())
      .map(([assetClass, stats]) => ({
        assetClass,
        meta: ASSET_CLASS_META[assetClass] ?? ASSET_CLASS_META.other,
        value: stats.value,
        count: stats.count,
        pct: totalValue > 0 ? (stats.value / totalValue) * 100 : 0,
      }))
      .sort((a, b) => b.value - a.value);

    return {totalValue, totalCost, totalPnl, totalPnlPct, slices};
  }, [domainHoldings]);

  // Filtered holdings by domain, search, and optional clicked allocation slice
  const filteredHoldings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return domainHoldings.filter((item) => {
      if (classFilter !== 'all' && item.holding.assetClass !== classFilter) return false;
      if (!q) return true;
      const h = item.holding;
      const clsLabel = (ASSET_CLASS_META[h.assetClass]?.label ?? '').toLowerCase();
      return (
        h.name.toLowerCase().includes(q) ||
        h.symbol.toLowerCase().includes(q) ||
        h.institution.toLowerCase().includes(q) ||
        h.note.toLowerCase().includes(q) ||
        clsLabel.includes(q)
      );
    });
  }, [domainHoldings, classFilter, search]);

  const defaultAddClassForDomain: AssetClass =
    classFilter !== 'all'
      ? classFilter
      : domainFilter === 'crypto'
        ? 'crypto'
        : domainFilter === 'other'
          ? 'govt_savings'
          : 'stocks';

  // Grouping logic
  const groupedSections = useMemo(() => {
    if (groupMode === 'all') {
      return [
        {
          id: 'all',
          title: 'All Investments',
          subtitle: `${filteredHoldings.length} ${filteredHoldings.length === 1 ? 'investment' : 'investments'}`,
          totalBase: filteredHoldings.reduce((s, i) => s + i.marketValueBase, 0),
          items: filteredHoldings,
        },
      ];
    }

    if (groupMode === 'platform') {
      const map = new Map<string, EnrichedHolding[]>();
      for (const item of filteredHoldings) {
        const key = item.holding.institution.trim() || 'Direct / Unassigned';
        const list = map.get(key) ?? [];
        list.push(item);
        map.set(key, list);
      }
      return Array.from(map.entries())
        .map(([platform, items]) => ({
          id: `plat_${platform}`,
          title: platform,
          platform,
          subtitle: `${items.length} ${items.length === 1 ? 'investment' : 'investments'}`,
          totalBase: items.reduce((s, i) => s + i.marketValueBase, 0),
          items,
        }))
        .sort((a, b) => b.totalBase - a.totalBase);
    }

    // By Asset Class
    const map = new Map<AssetClass, EnrichedHolding[]>();
    for (const item of filteredHoldings) {
      const cls = item.holding.assetClass;
      const list = map.get(cls) ?? [];
      list.push(item);
      map.set(cls, list);
    }
    return Array.from(map.entries())
      .map(([cls, items]) => {
        const meta = ASSET_CLASS_META[cls] ?? ASSET_CLASS_META.other;
        return {
          id: `cls_${cls}`,
          title: meta.label,
          assetClass: cls,
          subtitle: `${items.length} ${items.length === 1 ? 'investment' : 'investments'}`,
          totalBase: items.reduce((s, i) => s + i.marketValueBase, 0),
          items,
        };
      })
      .sort((a, b) => b.totalBase - a.totalBase);
  }, [filteredHoldings, groupMode]);

  const selectedItem = useMemo(
    () => portfolioHoldings.find((i) => i.holding.id === selectedHoldingId) ?? null,
    [portfolioHoldings, selectedHoldingId]
  );

  const openDetails = (item: EnrichedHolding) => {
    triggerHaptic('selection');
    setSelectedHoldingId(item.holding.id);
    setQuickPriceInput(String(item.holding.unitPrice));
    setTradeMode('add');
    setTradeQtyInput('');
    setTradePriceInput(String(item.holding.unitPrice));
  };

  const handleQuickUpdatePrice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    const nextPrice = parseFloat(quickPriceInput);
    if (!Number.isFinite(nextPrice) || nextPrice < 0) return;
    setBusyDetailAction('price');
    try {
      const h = selectedItem.holding;
      await saveHolding(
        {
          assetClass: h.assetClass,
          liquidityTier: h.liquidityTier,
          name: h.name,
          symbol: h.symbol,
          quantity: h.quantity,
          unitPrice: nextPrice,
          costBasis: h.costBasis,
          currency: selectedItem.nativeCurrency,
          entryMode: selectedItem.usesUnits ? 'units' : 'lump_sum',
          apr: h.apr,
          institution: h.institution,
          note: h.note,
          scope: h.scope,
          spaceId: h.spaceId,
        },
        h.id
      );
      triggerHaptic('success');
      toast.success(
        `Updated ${h.symbol || h.name} to ${formatCurrency(nextPrice, selectedItem.nativeCurrency)}`
      );
    } finally {
      setBusyDetailAction(null);
    }
  };

  const handleAddOrTrim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    const delta = parseFloat(tradeQtyInput);
    if (!Number.isFinite(delta) || delta <= 0) return;

    const h = selectedItem.holding;
    setBusyDetailAction('trade');
    try {
      if (selectedItem.usesUnits) {
        const tradePrice = parseFloat(tradePriceInput);
        const effectivePrice =
          Number.isFinite(tradePrice) && tradePrice >= 0 ? tradePrice : h.unitPrice;
        if (tradeMode === 'add') {
          const nextQty = Math.round((h.quantity + delta) * 1_000_000) / 1_000_000;
          const nextCost =
            Math.round((selectedItem.costBasisNative + delta * effectivePrice) * 100) / 100;
          await saveHolding(
            {
              assetClass: h.assetClass,
              liquidityTier: h.liquidityTier,
              name: h.name,
              symbol: h.symbol,
              quantity: nextQty,
              unitPrice: effectivePrice,
              costBasis: nextCost,
              currency: selectedItem.nativeCurrency,
              entryMode: 'units',
              apr: h.apr,
              institution: h.institution,
              note: h.note,
              scope: h.scope,
              spaceId: h.spaceId,
            },
            h.id
          );
          setQuickPriceInput(String(effectivePrice));
          toast.success(`Added ${delta} ${h.symbol || 'units'} to ${h.name}`);
        } else {
          const nextQty = Math.max(0, Math.round((h.quantity - delta) * 1_000_000) / 1_000_000);
          const ratio = h.quantity > 0 ? nextQty / h.quantity : 0;
          const nextCost = Math.round(selectedItem.costBasisNative * ratio * 100) / 100;
          await saveHolding(
            {
              assetClass: h.assetClass,
              liquidityTier: h.liquidityTier,
              name: h.name,
              symbol: h.symbol,
              quantity: nextQty,
              unitPrice: effectivePrice,
              costBasis: nextCost,
              currency: selectedItem.nativeCurrency,
              entryMode: 'units',
              apr: h.apr,
              institution: h.institution,
              note: h.note,
              scope: h.scope,
              spaceId: h.spaceId,
            },
            h.id
          );
          setQuickPriceInput(String(effectivePrice));
          toast.success(`Trimmed ${delta} ${h.symbol || 'units'} from ${h.name}`);
        }
      } else {
        // Lump sum add / withdraw
        const nextVal =
          tradeMode === 'add'
            ? Math.round((h.unitPrice + delta) * 100) / 100
            : Math.max(0, Math.round((h.unitPrice - delta) * 100) / 100);
        const nextCost =
          tradeMode === 'add'
            ? Math.round((selectedItem.costBasisNative + delta) * 100) / 100
            : Math.max(0, Math.round((selectedItem.costBasisNative - delta) * 100) / 100);
        await saveHolding(
          {
            assetClass: h.assetClass,
            liquidityTier: h.liquidityTier,
            name: h.name,
            symbol: h.symbol,
            quantity: 1,
            unitPrice: nextVal,
            costBasis: nextCost,
            currency: selectedItem.nativeCurrency,
            entryMode: 'lump_sum',
            apr: h.apr,
            institution: h.institution,
            note: h.note,
            scope: h.scope,
            spaceId: h.spaceId,
          },
          h.id
        );
        setQuickPriceInput(String(nextVal));
        toast.success(
          tradeMode === 'add'
            ? `Added ${formatCurrency(delta, selectedItem.nativeCurrency)} to ${h.name}`
            : `Withdrew ${formatCurrency(delta, selectedItem.nativeCurrency)} from ${h.name}`
        );
      }
      setTradeQtyInput('');
      triggerHaptic('success');
    } finally {
      setBusyDetailAction(null);
    }
  };

  const handleDeleteSelected = async () => {
    if (!selectedItem) return;
    const removed = selectedItem.holding;
    setBusyDetailAction('delete');
    try {
      await deleteHolding(removed.id);
      setSelectedHoldingId(null);
      triggerHaptic('warning');
      toast(`Deleted ${removed.name}`, {
        duration: 7000,
        action: {
          label: 'Undo',
          onClick: () => {
            void saveHolding({
              assetClass: removed.assetClass,
              liquidityTier: removed.liquidityTier,
              name: removed.name,
              symbol: removed.symbol,
              quantity: removed.quantity,
              unitPrice: removed.unitPrice,
              costBasis: removed.costBasis,
              currency: removed.currency,
              entryMode: removed.entryMode,
              apr: removed.apr,
              institution: removed.institution,
              note: removed.note,
              scope: removed.scope,
              spaceId: removed.spaceId,
            }).then(() => {
              triggerHaptic('success');
              toast.success(`Restored ${removed.name}`);
            });
          },
        },
      });
    } finally {
      setBusyDetailAction(null);
    }
  };

  const activeTooltipSlice = useMemo(() => {
    const target = hoveredSlice ?? (classFilter !== 'all' ? classFilter : null);
    if (!target) return null;
    return summary.slices.find((s) => s.assetClass === target) ?? null;
  }, [hoveredSlice, classFilter, summary.slices]);

  return (
    <div className="space-y-4 sm:space-y-5 pb-8" data-portfolio-view>
      {/* Header + Inline Space Switcher & Primary CTA */}
      <div className="flex items-center justify-between gap-2.5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#111820] dark:text-[#F2F2F3] min-w-0 truncate">
          Portfolio
        </h1>
        <div
          data-portfolio-header-actions
          className="flex items-center gap-2 shrink-0"
        >
          <SpaceDropdown
            mode="filter"
            value={spaceFilter}
            onChange={setSpaceFilter}
            ariaLabel="Filter portfolio by space"
            className="hidden sm:inline-flex min-h-[42px] rounded-full text-xs sm:text-[13px]"
          />
          <button
            type="button"
            data-add-position-btn
            onClick={() => onOpenAddPosition(defaultAddClassForDomain)}
            className="btn-primary inline-flex h-11 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold whitespace-nowrap shrink-0 shadow-sm"
          >
            <Plus className="h-4 w-4" weight="bold" />
            <span>Add Position</span>
          </button>
        </div>
      </div>

      {/* Hero-First Portfolio Summary Card (immediately visible above the fold on mobile) */}
      <section className="surface-hero rounded-[26px] sm:rounded-[28px] p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3.5 sm:gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#544A86] dark:text-[#A8A4BA]">
              {domainFilter === 'stocks_funds'
                ? 'Stocks & Funds'
                : domainFilter === 'crypto'
                  ? 'Crypto Portfolio · 24/7 Spot'
                  : domainFilter === 'other'
                    ? 'Other Assets'
                    : 'Total Portfolio Value'}{' '}
              · {domainHoldings.length}{' '}
              {domainHoldings.length === 1 ? 'position' : 'positions'}
            </p>
            <p
              data-portfolio-total-value
              data-total-raw={summary.totalValue.toFixed(2)}
              className="mt-1 money-hero text-[clamp(1.75rem,7.4vw,2.65rem)] sm:text-4xl leading-[1.12] font-semibold tracking-[-0.025em] tabular-nums text-[#1E1D26] dark:text-[#F2F1FA]"
            >
              <AnimatedCurrency value={summary.totalValue} currency={currency} masked={privacyMode} />
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:gap-5 sm:text-right">
            <div>
              <p className="text-[11px] font-medium text-[#738291] dark:text-[#8A99A8]">
                Total Cost Basis
              </p>
              <p className="mt-0.5 text-sm sm:text-base font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                <MoneyText value={fmt(summary.totalCost)} />
              </p>
            </div>

            <div>
              <p className="text-[11px] font-medium text-[#738291] dark:text-[#8A99A8]">
                Unrealized P&amp;L
              </p>
              <div className="mt-0.5">
                <span
                  data-portfolio-total-pnl
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs sm:text-sm font-semibold tabular-nums ${
                    Math.abs(summary.totalPnl) < 0.005
                      ? 'bg-[#EAE9F4] dark:bg-[#222229] text-[#4E5D6C] dark:text-[#B4B4BE]'
                      : summary.totalPnl > 0
                        ? 'bg-cf-pos-soft text-cf-pos'
                        : 'bg-cf-neg-soft text-cf-neg'
                  }`}
                >
                  {Math.abs(summary.totalPnl) >= 0.005 && (
                    summary.totalPnl > 0 ? (
                      <TrendingUp className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <TrendingDown className="h-3.5 w-3.5 shrink-0" />
                    )
                  )}
                  <span>
                    <MoneyText
                      value={fmt(summary.totalPnl, {signed: Math.abs(summary.totalPnl) >= 0.005})}
                      muteCents={false}
                    />
                  </span>
                  {summary.totalPnlPct !== null && !privacyMode && (
                    <span>({formatPercent(summary.totalPnlPct, Math.abs(summary.totalPnlPct) >= 0.05)})</span>
                  )}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Segmented Horizontal Allocation Bar */}
        {summary.slices.length > 0 && (
          <div className="space-y-2.5 pt-2.5 border-t border-[#15102A]/[0.06] dark:border-white/[0.06]">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                Asset Allocation
              </span>
              {activeTooltipSlice ? (
                <span className="font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                  {activeTooltipSlice.meta.label}:{' '}
                  <MoneyText value={fmt(activeTooltipSlice.value)} /> (
                  {formatPercent(activeTooltipSlice.pct)})
                </span>
              ) : (
                <span className="text-[11px] text-[#738291] dark:text-[#6E7E8F]">
                  Tap a pill to filter
                </span>
              )}
            </div>

            {/* Proportional Bento Allocation Strip */}
            <div
              data-portfolio-bento-bar
              className="flex h-11 w-full overflow-hidden rounded-2xl bg-[#ECEBF3] dark:bg-[var(--surface-elevated)] gap-1 p-1"
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse') setHoveredSlice(null);
              }}
            >
              {summary.slices.map((slice) => {
                const isSelected = classFilter === slice.assetClass;
                const dimmed = classFilter !== 'all' && !isSelected;
                const showInlineLabel = slice.pct >= 24;
                return (
                  <button
                    key={slice.assetClass}
                    type="button"
                    onPointerEnter={(e) => {
                      if (e.pointerType === 'mouse') setHoveredSlice(slice.assetClass);
                    }}
                    onClick={() => {
                      triggerHaptic('selection');
                      setClassFilter((prev) =>
                        prev === slice.assetClass ? 'all' : slice.assetClass
                      );
                    }}
                    style={{
                      width: `${Math.max(slice.pct, 4)}%`,
                      backgroundColor: slice.meta.chartColor,
                    }}
                    title={`${slice.meta.label}: ${Math.round(slice.pct)}%`}
                    className={`relative h-full rounded-xl px-2 flex items-center justify-between gap-1 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] transition-opacity duration-150 overflow-hidden ${
                      dimmed ? 'opacity-30' : 'opacity-100'
                    } ${isSelected ? 'ring-2 ring-white/90 dark:ring-white/80' : ''}`}
                  >
                    {showInlineLabel && (
                      <>
                        <span className="truncate text-[10.5px] font-bold tracking-tight drop-shadow-xs">
                          {slice.meta.shortLabel}
                        </span>
                        <span className="shrink-0 text-[10px] font-bold tabular-nums opacity-90">
                          {Math.round(slice.pct)}%
                        </span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {summary.slices.map((slice) => {
                const active = classFilter === slice.assetClass;
                return (
                  <button
                    key={slice.assetClass}
                    type="button"
                    onPointerEnter={(e) => {
                      if (e.pointerType === 'mouse') setHoveredSlice(slice.assetClass);
                    }}
                    onPointerLeave={(e) => {
                      if (e.pointerType === 'mouse') setHoveredSlice(null);
                    }}
                    onClick={() => {
                      triggerHaptic('selection');
                      setClassFilter((prev) =>
                        prev === slice.assetClass ? 'all' : slice.assetClass
                      );
                    }}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition ${
                      active
                        ? 'border-brand-ink bg-accent text-brand-ink'
                        : 'border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white/85 dark:bg-[var(--surface-card)]/85 text-[#4E5D6C] dark:text-[#B4ACC9] hover:border-brand-ink/35'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{backgroundColor: slice.meta.chartColor}}
                    />
                    <span>{slice.meta.shortLabel}</span>
                    <span className="tabular-nums font-semibold">
                      {Math.round(slice.pct)}%
                    </span>
                  </button>
                );
              })}
              {classFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setClassFilter('all')}
                  className="inline-flex min-h-[36px] items-center rounded-full px-3 text-xs font-semibold text-brand-ink hover:underline"
                >
                  Clear filter
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Asset Domain Tabs + Compact Grouping & Search Bar below Hero */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Portfolio asset domains"
            data-portfolio-domain-tabs
            className="inline-flex h-11 items-stretch max-w-full overflow-x-auto no-scrollbar rounded-full surface-recessed p-1 gap-0.5"
          >
            {DOMAIN_TABS.map((tab) => {
              const active = domainFilter === tab.key;
              const count = domainCounts[tab.key];
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  data-portfolio-domain={tab.key}
                  aria-selected={active}
                  onClick={() => {
                    triggerHaptic('selection');
                    setDomainFilter(tab.key);
                    setClassFilter('all');
                  }}
                  className={`no-press inline-flex h-full items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                    active
                      ? 'seg-pill-active'
                      : 'text-[#514E66] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-white'
                  }`}
                >
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                  {count > 0 && (
                    <span
                      className={`tabular-nums text-[10px] rounded-full px-1.5 py-0.5 leading-none ${
                        active
                          ? 'bg-black/[0.08] dark:bg-white/[0.12]'
                          : 'bg-black/[0.05] dark:bg-white/[0.07] text-[#6E6C7A] dark:text-[#8E8E9A]'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="sm:hidden">
            <SpaceDropdown
              mode="filter"
              value={spaceFilter}
              onChange={setSpaceFilter}
              ariaLabel="Filter portfolio by space"
              className="min-h-[42px] rounded-full text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Portfolio grouping"
            className="inline-flex h-10 items-stretch rounded-full surface-recessed p-1 gap-0.5"
          >
            {(
              [
                {key: 'asset_class', label: 'Asset Class'},
                {key: 'platform', label: 'Platform'},
                {key: 'all', label: 'All'},
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                role="tab"
                aria-selected={groupMode === opt.key}
                onClick={() => {
                  triggerHaptic('selection');
                  setGroupMode(opt.key);
                }}
                className={`no-press h-full rounded-full px-3 text-xs font-semibold transition whitespace-nowrap ${
                  groupMode === opt.key
                    ? 'seg-pill-active'
                    : 'text-[#514E66] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[160px] lg:max-w-xs">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#738291]" />
            <input
              type="text"
              enterKeyHint="search"
              autoCorrect="off"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search holdings…"
              aria-label="Filter holdings by ticker, name, or broker"
              className="w-full h-10 rounded-full border border-[#E2E0EC] dark:border-white/[0.08] bg-white dark:bg-[var(--surface-card)] pl-9 pr-3.5 text-xs sm:text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:ring-2 focus:ring-brand-ink/20 focus:outline-none transition"
            />
          </div>
        </div>
      </div>

      {/* Holdings Groups or Empty State */}
      {filteredHoldings.length === 0 ? (
        <section className="surface-card rounded-[28px] py-10 px-6 text-center flex flex-col items-center">
          <span className="icon-squircle flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFEBFD] dark:bg-[#241B47] text-brand-ink">
            <TrendingUp className="h-6 w-6" weight="duotone" />
          </span>
          <h2 className="mt-3 text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
            {portfolioHoldings.length === 0
              ? 'Bring your investments into one calm view'
              : domainHoldings.length === 0
                ? `No ${
                    domainFilter === 'stocks_funds'
                      ? 'Stocks & Funds'
                      : domainFilter === 'crypto'
                        ? 'Crypto'
                        : 'Other Assets'
                  } positions yet`
                : 'No matching positions'}
          </h2>
          <p className="mt-1 max-w-md text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
            {portfolioHoldings.length === 0
              ? 'Add ongoing stocks, ETFs, crypto, Pag-IBIG MP2, time deposits, or real estate with "Already owned" on so your bank balances stay untouched.'
              : domainHoldings.length === 0
                ? 'Add a position in this category with "Already owned" on so your cash wallet balances stay untouched.'
                : 'Try a different search keyword or clear your asset class filter.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => onOpenAddPosition(defaultAddClassForDomain)}
              className="btn-primary inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl px-4 text-xs sm:text-sm font-semibold"
            >
              <Plus className="h-4 w-4" />
              {domainFilter === 'crypto'
                ? 'Add Crypto'
                : domainFilter === 'stocks_funds'
                  ? 'Add Stock / Fund'
                  : 'Add Position'}
            </button>
            {portfolioHoldings.length === 0 && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenAddPosition('crypto')}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] px-3.5 text-xs font-semibold text-[#4E5D6C] dark:text-[#B4ACC9] hover:bg-[#F8F7FC] dark:hover:bg-[#2A2B2E] transition"
                >
                  + Crypto
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAddPosition('govt_savings')}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] px-3.5 text-xs font-semibold text-[#4E5D6C] dark:text-[#B4ACC9] hover:bg-[#F8F7FC] dark:hover:bg-[#2A2B2E] transition"
                >
                  + Pag-IBIG MP2
                </button>
              </>
            )}
          </div>
        </section>
      ) : (
        <div className={groupedSections.length > 1 ? 'grid grid-cols-1 xl:grid-cols-2 gap-4 items-stretch' : 'space-y-4'}>
          {groupedSections.map((section) => {
            const sharePct =
              summary.totalValue > 0 ? (section.totalBase / summary.totalValue) * 100 : 0;
            return (
              <section
                key={section.id}
                data-portfolio-group={section.id}
                className="surface-card rounded-2xl overflow-hidden flex flex-col h-full"
              >
                <div className="flex items-center justify-between gap-3 px-4 sm:px-5 pt-3.5 pb-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {'platform' in section && section.platform ? (
                      <PlatformLogo institution={section.platform} size="xs" />
                    ) : 'assetClass' in section && section.assetClass ? (
                      <span
                        className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${
                          ASSET_CLASS_META[section.assetClass].softBg
                        } ${ASSET_CLASS_META[section.assetClass].softText}`}
                      >
                        <AssetClassIcon assetClass={section.assetClass} className="h-3.5 w-3.5" />
                      </span>
                    ) : null}
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9] truncate">
                        {section.title}
                      </h2>
                      <p className="text-[11px] text-[#738291] dark:text-[#8A99A8] tabular-nums">
                        {section.subtitle} · {formatPercent(sharePct)} of portfolio
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                    <MoneyText value={fmt(section.totalBase)} />
                  </span>
                </div>

                <div className="divide-y divide-[#15102A]/[0.05] dark:divide-white/[0.05]">
                  {section.items.map((item) => {
                    const h = item.holding;
                    const meta = ASSET_CLASS_META[h.assetClass] ?? ASSET_CLASS_META.other;
                    const isPositive = item.pnlBase >= 0;
                    const isForeign = item.nativeCurrency !== currency;

                    return (
                      <button
                        key={h.id}
                        type="button"
                        data-holding-row={h.symbol || h.name}
                        onClick={() => openDetails(item)}
                        className="w-full min-h-[68px] px-3.5 sm:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F8F7FC] dark:hover:bg-[#2A2B2E]/70 transition"
                      >
                        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                          <PlatformLogo
                            institution={h.institution}
                            assetClass={h.assetClass}
                            size="md"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              {h.symbol && (
                                <span
                                  title={h.symbol}
                                  className="hidden sm:inline-flex shrink-0 max-w-[120px] truncate rounded-lg bg-[#EFEBFD] dark:bg-[#241B47] px-1.5 py-0.5 font-mono text-[11px] font-bold tracking-tight text-brand-ink"
                                >
                                  {h.symbol}
                                </span>
                              )}
                              <p
                                dir="auto"
                                title={h.name}
                                className="text-sm font-semibold leading-snug text-[#111820] dark:text-[#F1F5F9] line-clamp-2 break-words"
                              >
                                {h.name}
                              </p>
                            </div>
                            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#738291] dark:text-[#8A99A8] tabular-nums">
                              {h.symbol && (
                                <span className="sm:hidden shrink-0 rounded bg-[#EFEBFD] dark:bg-[#241B47] px-1 py-0.5 font-mono text-[10px] font-bold leading-none text-brand-ink">
                                  {h.symbol}
                                </span>
                              )}
                              <span className="leading-snug min-w-0">
                                {h.institution ? `${h.institution} · ` : `${meta.shortLabel} · `}
                                {item.usesUnits && !privacyMode ? (
                                  <>
                                    <span className="whitespace-nowrap">
                                      {h.quantity.toLocaleString('en-US', {
                                        maximumFractionDigits: h.assetClass === 'crypto' ? 8 : 6,
                                      })}{' '}
                                      {h.assetClass === 'stocks' || h.assetClass === 'etfs'
                                        ? h.quantity === 1
                                          ? 'share'
                                          : 'shares'
                                        : h.assetClass === 'crypto'
                                          ? h.symbol || (h.quantity === 1 ? 'coin' : 'coins')
                                          : h.quantity === 1
                                            ? 'unit'
                                            : 'units'}
                                    </span>
                                    {item.avgBuyNative !== null && (
                                      <span className="whitespace-nowrap">
                                        {' '}
                                        · Avg{' '}
                                        <MoneyText
                                          value={formatCurrency(
                                            item.avgBuyNative,
                                            item.nativeCurrency
                                          )}
                                          muteCents={false}
                                        />
                                      </span>
                                    )}
                                  </>
                                ) : h.apr > 0 ? (
                                  <span className="whitespace-nowrap">{`${h.apr.toFixed(2)}% Est. APY`}</span>
                                ) : (
                                  meta.shortLabel
                                )}
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          {/* Mini Brokerage Sparkline */}
                          {!privacyMode && item.pnlPct !== null && (
                            <svg
                              viewBox="0 0 44 20"
                              aria-hidden="true"
                              className={`block h-5 w-10 sm:w-11 shrink-0 ${
                                Math.abs(item.pnlBase) < 0.005
                                  ? 'text-[#94A3B8]'
                                  : isPositive
                                    ? 'text-[var(--cf-pos)]'
                                    : 'text-[var(--cf-neg)]'
                              }`}
                            >
                              {(() => {
                                const seed = h.id
                                  .split('')
                                  .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
                                const w1 = ((seed % 5) - 2) * 1.1;
                                const w2 = (((seed >> 2) % 5) - 2) * 1.2;
                                const pts =
                                  Math.abs(item.pnlBase) < 0.005
                                    ? `2,10 12,${10 + w1} 22,${10 - w2} 32,${10 + w1 * 0.6} 42,10`
                                    : isPositive
                                      ? `2,16 11,${14 + w1} 21,${11 - w2} 31,${8 + w1 * 0.6} 42,3`
                                      : `2,4 11,${7 + w1} 21,${10 - w2} 31,${13 + w1 * 0.6} 42,17`;
                                return (
                                  <polyline
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.8"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    points={pts}
                                  />
                                );
                              })()}
                            </svg>
                          )}

                          <div className="text-right tabular-nums shrink-0">
                            <p className="text-sm sm:text-base font-semibold whitespace-nowrap text-[#1E1D26] dark:text-[#F2F1FA]">
                              <MoneyText value={fmt(item.marketValueBase)} />
                            </p>
                            <div className="mt-1 flex flex-wrap items-center justify-end gap-x-1.5 gap-y-0.5">
                              {isForeign && !privacyMode && (
                                <span className="hidden sm:inline text-[11px] whitespace-nowrap text-[#738291] dark:text-[#9A9AA3]">
                                  <MoneyText
                                    value={formatCurrency(item.marketValueNative, item.nativeCurrency)}
                                    muteCents={false}
                                  />
                                </span>
                              )}
                              {item.pnlPct !== null ? (
                                <span
                                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${
                                    Math.abs(item.pnlBase) < 0.005
                                      ? 'bg-[#F1F0F6] dark:bg-white/[0.08] text-[#738291] dark:text-[#9A9AA3]'
                                      : isPositive
                                        ? 'bg-cf-pos-soft text-cf-pos'
                                        : 'bg-cf-neg-soft text-cf-neg'
                                  }`}
                                >
                                  {formatPercent(item.pnlPct, Math.abs(item.pnlPct) >= 0.05)}
                                </span>
                              ) : (
                                <span className="text-xs whitespace-nowrap text-[#738291] dark:text-[#9A9AA3]">
                                  Cost <MoneyText value={fmt(item.costBasisBase)} muteCents={false} />
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Position Details Sheet (Desktop Right Drawer / Mobile Swipe-Down BottomSheet) */}
      <SheetModal
        open={Boolean(selectedItem)}
        onClose={() => setSelectedHoldingId(null)}
        desktopLayout="drawer"
        title={selectedItem?.holding.name || 'Position Details'}
        subtitle={
          selectedItem
            ? `${
                ASSET_CLASS_META[selectedItem.holding.assetClass]?.label ?? 'Asset'
              }${selectedItem.holding.institution ? ` · ${selectedItem.holding.institution}` : ''}`
            : undefined
        }
      >
        {selectedItem && (
          <div className="space-y-4">
            {/* Summary Banner */}
            <div className="rounded-2xl bg-[#F8F7FC] dark:bg-[var(--surface-input)] border border-[#15102A]/[0.06] dark:border-white/[0.06] p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <PlatformLogo
                    institution={selectedItem.holding.institution}
                    assetClass={selectedItem.holding.assetClass}
                    size="lg"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {selectedItem.holding.symbol && (
                        <span className="rounded-lg bg-[#EFEBFD] dark:bg-[#241B47] px-2 py-0.5 font-mono text-xs font-bold text-brand-ink">
                          {selectedItem.holding.symbol}
                        </span>
                      )}
                      <span className="rounded-full bg-white dark:bg-[var(--surface-elevated)] border border-[#15102A]/[0.07] dark:border-white/[0.08] px-2 py-0.5 text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                        {
                          LIQUIDITY_TIER_META[resolveHoldingLiquidityTier(selectedItem.holding)]
                            .shortLabel
                        }
                      </span>
                    </div>
                    <p className="mt-1 text-xl font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                      <MoneyText value={fmt(selectedItem.marketValueBase)} />
                    </p>
                    {selectedItem.nativeCurrency !== currency && !privacyMode && (
                      <p className="text-xs tabular-nums text-[#738291] dark:text-[#8A99A8]">
                        <MoneyText
                          value={formatCurrency(
                            selectedItem.marketValueNative,
                            selectedItem.nativeCurrency
                          )}
                        />{' '}
                        ({selectedItem.nativeCurrency})
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-[#15102A]/[0.06] dark:border-white/[0.06] text-xs">
                <div>
                  <p className="text-[#738291] dark:text-[#8A99A8]">Total Cost Basis</p>
                  <p className="mt-0.5 font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                    <MoneyText value={fmt(selectedItem.costBasisBase)} />
                  </p>
                  {selectedItem.avgBuyNative !== null && !privacyMode && (
                    <p className="text-[11px] tabular-nums text-[#738291] dark:text-[#8A99A8]">
                      Avg{' '}
                      <MoneyText
                        value={formatCurrency(selectedItem.avgBuyNative, selectedItem.nativeCurrency)}
                      />{' '}
                      ×{' '}
                      {selectedItem.holding.quantity.toLocaleString('en-US', {
                        maximumFractionDigits: 6,
                      })}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-[#738291] dark:text-[#8A99A8]">Unrealized P&amp;L</p>
                  <p
                    className={`mt-0.5 font-semibold tabular-nums ${
                      selectedItem.pnlBase >= 0
                        ? 'text-cf-pos'
                        : 'text-cf-neg'
                    }`}
                  >
                    <MoneyText value={fmt(selectedItem.pnlBase, {signed: true})} />
                    {selectedItem.pnlPct !== null && !privacyMode
                      ? ` (${formatPercent(selectedItem.pnlPct, true)})`
                      : ''}
                  </p>
                  {selectedItem.holding.updatedAt && (
                    <p className="text-[11px] text-[#738291] dark:text-[#8A99A8]">
                      Updated{' '}
                      {formatAppDate(selectedItem.holding.updatedAt.slice(0, 10), {
                        format: dateFormat,
                      })}
                    </p>
                  )}
                </div>
              </div>
              {selectedItem.holding.note && (
                <p className="pt-2 border-t border-[#15102A]/[0.06] dark:border-white/[0.06] text-xs text-[#4E5D6C] dark:text-[#9AA8B6] break-words [overflow-wrap:anywhere]">
                  {selectedItem.holding.note}
                </p>
              )}
            </div>

            {/* Fast Inline Update Current Price / Value */}
            <form
              onSubmit={handleQuickUpdatePrice}
              className="rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.07] p-3.5 space-y-2.5"
            >
              <label
                htmlFor="detail-quick-price"
                className="block text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]"
              >
                {selectedItem.usesUnits
                  ? `Update Current Price (${selectedItem.nativeCurrency})`
                  : `Update Current Value (${selectedItem.nativeCurrency})`}
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="detail-quick-price"
                  type="number"
                  inputMode="decimal"
                  enterKeyHint="done"
                  step="any"
                  min="0"
                  required
                  value={quickPriceInput}
                  onChange={(e) => setQuickPriceInput(e.target.value)}
                  className="flex-1 min-w-0 min-h-[42px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3.5 text-sm font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busyDetailAction !== null}
                  className="btn-primary min-h-[42px] inline-flex items-center gap-1.5 rounded-xl px-4 text-xs font-semibold whitespace-nowrap disabled:opacity-60"
                >
                  <Check className="h-3.5 w-3.5 shrink-0" />
                  <span className="btn-label-stack">
                    <span data-hidden={busyDetailAction === 'price' ? 'true' : undefined}>Update</span>
                    <span data-hidden={busyDetailAction === 'price' ? undefined : 'true'}>Saving…</span>
                  </span>
                </button>
              </div>
            </form>

            {/* Fast Inline Add / Trim Shares or Value */}
            <form
              onSubmit={handleAddOrTrim}
              className="rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.07] p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  {selectedItem.usesUnits ? 'Add / Trim Shares' : 'Add / Withdraw Value'}
                </span>
                <div className="inline-flex rounded-xl surface-recessed p-0.5 gap-0.5">
                  <button
                    type="button"
                    onClick={() => setTradeMode('add')}
                    className={`min-h-[28px] rounded-lg px-2.5 text-[11px] font-semibold transition ${
                      tradeMode === 'add'
                        ? 'bg-white dark:bg-[#2A2B2E] text-cf-pos shadow-xs'
                        : 'text-[#514E66] dark:text-[#9A9AA3]'
                    }`}
                  >
                    + Add
                  </button>
                  <button
                    type="button"
                    onClick={() => setTradeMode('trim')}
                    className={`min-h-[28px] rounded-lg px-2.5 text-[11px] font-semibold transition ${
                      tradeMode === 'trim'
                        ? 'bg-white dark:bg-[#2A2B2E] text-cf-neg shadow-xs'
                        : 'text-[#514E66] dark:text-[#9A9AA3]'
                    }`}
                  >
                    − Trim
                  </button>
                </div>
              </div>

              <div className={`grid ${selectedItem.usesUnits ? 'grid-cols-2' : 'grid-cols-1'} gap-2`}>
                <div>
                  <label className="block text-[11px] text-[#738291] dark:text-[#8A99A8] mb-1">
                    {selectedItem.usesUnits
                      ? tradeMode === 'add'
                        ? 'Shares to add'
                        : 'Shares to trim'
                      : tradeMode === 'add'
                        ? `Amount added (${selectedItem.nativeCurrency})`
                        : `Amount withdrawn (${selectedItem.nativeCurrency})`}
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    enterKeyHint="done"
                    step="any"
                    min="0"
                    required
                    value={tradeQtyInput}
                    onChange={(e) => setTradeQtyInput(e.target.value)}
                    placeholder="0"
                    className="w-full min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none"
                  />
                </div>
                {selectedItem.usesUnits && (
                  <div>
                    <label className="block text-[11px] text-[#738291] dark:text-[#8A99A8] mb-1">
                      Price ({selectedItem.nativeCurrency})
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      enterKeyHint="done"
                      step="any"
                      min="0"
                      value={tradePriceInput}
                      onChange={(e) => setTradePriceInput(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={busyDetailAction !== null || !tradeQtyInput}
                className="w-full min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-elevated)] text-xs font-semibold text-[#111820] dark:text-[#F1F5F9] hover:border-brand-ink/40 disabled:opacity-50 transition"
              >
                {busyDetailAction === 'trade'
                  ? 'Updating…'
                  : tradeMode === 'add'
                    ? selectedItem.usesUnits
                      ? 'Add Shares & Recalculate Avg Cost'
                      : 'Add Contribution'
                    : selectedItem.usesUnits
                      ? 'Trim Shares'
                      : 'Record Withdrawal'}
              </button>
            </form>

            {/* Footer Actions: Edit & Delete */}
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  const target = selectedItem.holding;
                  setSelectedHoldingId(null);
                  onEditPosition(target);
                }}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] text-sm font-semibold text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F8F7FC] dark:hover:bg-[#2A2B2E] transition"
              >
                <Edit3 className="h-4 w-4 text-brand-ink" />
                <span>Edit Position</span>
              </button>
              <button
                type="button"
                disabled={busyDetailAction !== null}
                onClick={handleDeleteSelected}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[#C84050]/25 dark:border-[#F87D8A]/25 px-4 text-sm font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#32171D] transition"
              >
                <Trash2 className="h-4 w-4" />
                <span>Delete</span>
              </button>
            </div>
          </div>
        )}
      </SheetModal>
    </div>
  );
};

export const PORTFOLIO_CLASS_ORDER = PORTFOLIO_ASSET_CLASSES;
