import React, {useEffect, useMemo, useState} from 'react';
import {Plus, Trash2, TrendingDown, TrendingUp} from './icons';
import {AccountLogo} from './AccountLogo';
import {SelectDropdown, type SelectOptionGroup} from './SelectDropdown';
import {SheetModal} from './SheetModal';
import {SpaceDropdown} from './SpaceDropdown';
import {useFinance} from '../context/FinanceContext';
import {toast} from 'sonner';
import {
  LIQUIDITY_TIER_META,
  inferHoldingLiquidityTier,
} from '../lib/financeMetrics';
import {formatCurrency, formatPercent} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {
  AssetClassIcon,
  INVESTMENT_PLATFORMS,
  PlatformLogo,
  matchInvestmentPlatform,
  type InvestmentPlatformGroup,
} from '../lib/investmentPlatforms';
import {CurrencyPicker} from './CurrencyPicker';
import {InlineFormError} from './InlineFormError';
import {MoneyText} from './MoneyText';
import {
  ASSET_CLASS_META,
  CURRENCIES,
  LIMITS,
  type AssetClass,
  type CurrencyCode,
  type Holding,
  type HoldingEntryMode,
  type LiquidityTier,
} from '../types/finance';

interface HoldingModalProps {
  open: boolean;
  editing?: Holding | null;
  defaultAssetClass?: AssetClass;
  onClose: () => void;
}

type HoldingDomain = 'stocks_funds' | 'crypto' | 'other';

function resolveHoldingDomain(cls: AssetClass): HoldingDomain {
  if (cls === 'stocks' || cls === 'etfs') return 'stocks_funds';
  if (cls === 'crypto') return 'crypto';
  return 'other';
}

const OTHER_ASSET_SUBTYPES: AssetClass[] = [
  'govt_savings',
  'fixed_income',
  'real_estate',
  'gold',
  'vehicles',
  'business',
  'other',
];

const LIQUIDITY_TIERS: LiquidityTier[] = ['liquid', 'marketable', 'locked'];

function formatNumericInput(n: number, maxDecimals = 6): string {
  if (!Number.isFinite(n) || n <= 0) return '';
  const factor = 10 ** maxDecimals;
  return String(Math.round(n * factor) / factor);
}

export const HoldingModal: React.FC<HoldingModalProps> = ({
  open,
  editing,
  defaultAssetClass = 'stocks',
  onClose,
}) => {
  const {
    currency: baseCurrency,
    accounts,
    activeSpaceId,
    togetherSpace,
    convertToBase,
    saveHolding,
    deleteHolding,
  } = useFinance();

  const [assetClass, setAssetClass] = useState<AssetClass>(defaultAssetClass);
  const [entryMode, setEntryMode] = useState<HoldingEntryMode>('units');
  const [holdingCurrency, setHoldingCurrency] = useState<CurrencyCode>(baseCurrency);
  const [liquidityTierOverride, setLiquidityTierOverride] = useState<LiquidityTier | null>(null);
  const [spaceVal, setSpaceVal] = useState<'mine' | 'together'>('mine');

  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [platformSelection, setPlatformSelection] = useState<string>('');
  const [customInstitution, setCustomInstitution] = useState('');

  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('');
  const [avgBuyPrice, setAvgBuyPrice] = useState('');
  const [costBasis, setCostBasis] = useState('');
  const [apr, setApr] = useState('');
  const [note, setNote] = useState('');

  const [alreadyOwned, setAlreadyOwned] = useState(true);
  const [deductAccountId, setDeductAccountId] = useState<string>('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const activeDomain = resolveHoldingDomain(assetClass);
  const precisionDecimals = activeDomain === 'crypto' ? 8 : 6;
  const meta = ASSET_CLASS_META[assetClass] ?? ASSET_CLASS_META.other;
  const currencyMeta = CURRENCIES.find((c) => c.code === holdingCurrency);
  const currencySymbol = currencyMeta?.symbol ?? '$';

  const otherAssetOptions = useMemo(() => {
    const list: AssetClass[] = [...OTHER_ASSET_SUBTYPES];
    if (assetClass === 'debt' || editing?.assetClass === 'debt') list.push('debt');
    if (assetClass === 'cash' || editing?.assetClass === 'cash') list.push('cash');
    return list.map((cls) => ({
      value: cls,
      label: ASSET_CLASS_META[cls].label,
      sublabel: ASSET_CLASS_META[cls].description,
      icon: (
        <span
          className={`inline-flex h-6 w-6 items-center justify-center rounded-lg ${ASSET_CLASS_META[cls].softBg} ${ASSET_CLASS_META[cls].softText}`}
        >
          <AssetClassIcon assetClass={cls} className="h-3.5 w-3.5" />
        </span>
      ),
    }));
  }, [assetClass, editing?.assetClass]);

  const platformGroups = useMemo<SelectOptionGroup[]>(() => {
    const orderedGroups: InvestmentPlatformGroup[] =
      activeDomain === 'crypto'
        ? ['Crypto & Custody']
        : activeDomain === 'stocks_funds'
          ? ['PH Brokers & Funds', 'Global Brokers']
          : ['PH Brokers & Funds', 'Global Brokers', 'Crypto & Custody'];

    const groups: SelectOptionGroup[] = orderedGroups.map((grp) => ({
      label: grp,
      options: INVESTMENT_PLATFORMS.filter((p) => p.group === grp).map((p) => ({
        value: p.name,
        label: p.name,
        shortLabel: p.shortName ?? p.name,
        keywords: p.keywords.join(' '),
        icon: <PlatformLogo institution={p.name} size="xs" />,
      })),
    }));
    groups.push({
      label: 'Other',
      options: [
        {
          value: '__custom__',
          label:
            activeDomain === 'crypto'
              ? 'Custom exchange or wallet…'
              : 'Custom broker / platform…',
          sublabel:
            activeDomain === 'crypto'
              ? 'Type any exchange, hardware wallet, or DeFi protocol'
              : 'Type any bank, broker, or custodian name',
          icon: (
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#EFEBFD] dark:bg-[#241B47] text-brand-ink">
              <Plus className="h-3.5 w-3.5" />
            </span>
          ),
        },
        {
          value: '',
          label:
            activeDomain === 'crypto'
              ? 'Self-custody / Unassigned'
              : 'None / Direct ownership',
          sublabel:
            activeDomain === 'crypto'
              ? 'Cold storage or hardware wallet without an exchange'
              : 'Property, vehicles, physical gold, or private equity',
        },
      ],
    });
    return groups;
  }, [activeDomain]);

  const walletOptions = useMemo(() => {
    return accounts.map((acc) => ({
      value: acc.id,
      label: acc.name,
      sublabel: acc.institution || acc.currency,
      meta: formatCurrency(acc.balance, acc.currency),
      icon: (
        <AccountLogo
          name={acc.name}
          institution={acc.institution}
          preset={acc.preset}
          accountType={acc.accountType}
          color={acc.color}
          size="xs"
        />
      ),
    }));
  }, [accounts]);

  const effectiveInstitution =
    platformSelection === '__custom__' ? customInstitution.trim() : platformSelection.trim();

  const inferredTier = useMemo(
    () =>
      inferHoldingLiquidityTier({
        assetClass,
        name,
        symbol,
        institution: effectiveInstitution,
      }),
    [assetClass, name, symbol, effectiveInstitution]
  );
  const activeTier = liquidityTierOverride ?? inferredTier;

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editing) {
      const editMeta = ASSET_CLASS_META[editing.assetClass] ?? ASSET_CLASS_META.other;
      const mode: HoldingEntryMode =
        editing.entryMode ?? (editMeta.usesUnits ? 'units' : 'lump_sum');
      setAssetClass(editing.assetClass);
      setEntryMode(mode);
      setHoldingCurrency(editing.currency ?? baseCurrency);
      setLiquidityTierOverride(editing.liquidityTier ?? null);
      setSpaceVal(editing.scope === 'together' ? 'together' : 'mine');
      setName(editing.name);
      setSymbol(editing.symbol);
      const matched = matchInvestmentPlatform(editing.institution);
      if (!editing.institution) {
        setPlatformSelection('');
        setCustomInstitution('');
      } else if (matched && matched.name.toLowerCase() === editing.institution.toLowerCase()) {
        setPlatformSelection(matched.name);
        setCustomInstitution('');
      } else {
        setPlatformSelection('__custom__');
        setCustomInstitution(editing.institution);
      }
      setQuantity(String(editing.quantity));
      setUnitPrice(String(editing.unitPrice));
      setCostBasis(editing.costBasis ? String(editing.costBasis) : '');
      setAvgBuyPrice(
        mode === 'units' && editing.quantity > 0 && editing.costBasis > 0
          ? formatNumericInput(editing.costBasis / editing.quantity)
          : ''
      );
      setApr(editing.apr ? String(editing.apr) : '');
      setNote(editing.note);
      setAlreadyOwned(true);
      setDeductAccountId(accounts[0]?.id ?? '');
    } else {
      const initMeta = ASSET_CLASS_META[defaultAssetClass] ?? ASSET_CLASS_META.stocks;
      const initMode: HoldingEntryMode = initMeta.usesUnits ? 'units' : 'lump_sum';
      setAssetClass(defaultAssetClass);
      setEntryMode(initMode);
      setHoldingCurrency(baseCurrency);
      setLiquidityTierOverride(null);
      setSpaceVal('mine');
      setName('');
      setSymbol('');
      setPlatformSelection('');
      setCustomInstitution('');
      setQuantity(initMode === 'units' ? '' : '1');
      setUnitPrice('');
      setAvgBuyPrice('');
      setCostBasis('');
      setApr('');
      setNote('');
      setAlreadyOwned(true);
      setDeductAccountId(accounts[0]?.id ?? '');
    }
  }, [open, editing, defaultAssetClass, baseCurrency, activeSpaceId, accounts]);

  const handleSelectAssetClass = (cls: AssetClass) => {
    triggerHaptic('selection');
    setAssetClass(cls);
    const nextMeta = ASSET_CLASS_META[cls] ?? ASSET_CLASS_META.other;
    const nextMode: HoldingEntryMode = nextMeta.usesUnits ? 'units' : 'lump_sum';
    setEntryMode(nextMode);
    if (nextMode === 'lump_sum') {
      setQuantity('1');
    } else if (quantity === '1' && !editing) {
      setQuantity('');
    }
    // Helpful platform auto-hint for Pag-IBIG MP2 when empty
    if (cls === 'govt_savings' && !platformSelection) {
      setPlatformSelection('Pag-IBIG MP2');
    }
  };

  const handleSelectDomain = (domain: HoldingDomain) => {
    if (domain === activeDomain) return;
    const nextClass: AssetClass =
      domain === 'stocks_funds' ? 'stocks' : domain === 'crypto' ? 'crypto' : 'govt_savings';
    handleSelectAssetClass(nextClass);
    // Clear mismatched platform selection when crossing between broker & crypto domains
    if (platformSelection && platformSelection !== '__custom__') {
      const matched = matchInvestmentPlatform(platformSelection);
      if (domain === 'crypto' && matched && matched.group !== 'Crypto & Custody') {
        setPlatformSelection('');
      } else if (domain === 'stocks_funds' && matched && matched.group === 'Crypto & Custody') {
        setPlatformSelection('');
      }
    }
  };

  const handleQuantityChange = (raw: string) => {
    setQuantity(raw);
    const q = parseFloat(raw);
    const avg = parseFloat(avgBuyPrice);
    const total = parseFloat(costBasis);
    if (Number.isFinite(q) && q > 0) {
      if (Number.isFinite(avg) && avg > 0) {
        setCostBasis(formatNumericInput(q * avg, precisionDecimals));
      } else if (Number.isFinite(total) && total > 0) {
        setAvgBuyPrice(formatNumericInput(total / q, precisionDecimals));
      }
    }
  };

  const handleAvgBuyChange = (raw: string) => {
    setAvgBuyPrice(raw);
    const avg = parseFloat(raw);
    const q = parseFloat(quantity);
    if (Number.isFinite(avg) && avg >= 0 && Number.isFinite(q) && q > 0) {
      setCostBasis(formatNumericInput(q * avg, precisionDecimals));
    } else if (!raw.trim()) {
      setCostBasis('');
    }
  };

  const handleCostBasisChange = (raw: string) => {
    setCostBasis(raw);
    const total = parseFloat(raw);
    const q = parseFloat(quantity);
    if (entryMode === 'units') {
      if (Number.isFinite(total) && total >= 0 && Number.isFinite(q) && q > 0) {
        setAvgBuyPrice(formatNumericInput(total / q, precisionDecimals));
      } else if (!raw.trim()) {
        setAvgBuyPrice('');
      }
    }
  };

  const parsedQty = parseFloat(quantity) || 0;
  const parsedUnit = parseFloat(unitPrice) || 0;
  const computedValueNative = entryMode === 'units' ? parsedQty * parsedUnit : parsedUnit;
  const parsedCostNative = parseFloat(costBasis);
  const effectiveCostNative =
    Number.isFinite(parsedCostNative) && parsedCostNative >= 0
      ? parsedCostNative
      : computedValueNative;
  const unrealizedPnlNative =
    assetClass !== 'debt' && effectiveCostNative > 0
      ? computedValueNative - effectiveCostNative
      : null;
  const unrealizedPnlPct =
    unrealizedPnlNative !== null && effectiveCostNative > 0
      ? (unrealizedPnlNative / effectiveCostNative) * 100
      : null;
  const computedValueBase = convertToBase(computedValueNative, holdingCurrency);
  const showCurrencyConversion = holdingCurrency !== baseCurrency && computedValueNative > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter a holding or asset name.');
      return;
    }
    if (!Number.isFinite(parsedUnit) || parsedUnit < 0) {
      setError('Enter a valid non-negative price or value.');
      return;
    }
    if (entryMode === 'units' && (!Number.isFinite(parsedQty) || parsedQty <= 0)) {
      setError('Enter a quantity greater than zero.');
      return;
    }
    if (!editing && !alreadyOwned && !deductAccountId) {
      setError('Choose a wallet to deduct from, or turn "Already owned" on.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const parsedApr = parseFloat(apr);
      const isShared = spaceVal === 'together' && Boolean(activeSpaceId);
      await saveHolding(
        {
          assetClass,
          liquidityTier: assetClass === 'debt' ? null : liquidityTierOverride,
          name: name.trim(),
          symbol: symbol.trim().toUpperCase(),
          quantity: entryMode === 'units' ? parsedQty : 1,
          unitPrice: parsedUnit,
          costBasis:
            Number.isFinite(parsedCostNative) && parsedCostNative >= 0
              ? parsedCostNative
              : computedValueNative,
          currency: holdingCurrency,
          entryMode,
          apr: Number.isFinite(parsedApr) && parsedApr >= 0 ? parsedApr : 0,
          institution: effectiveInstitution,
          note: note.trim(),
          scope: isShared ? 'together' : 'mine',
          ...(isShared ? {spaceId: activeSpaceId} : {}),
          ...(!editing && !alreadyOwned && deductAccountId ? {deductAccountId} : {}),
        },
        editing?.id
      );
      triggerHaptic('success');
      toast.success(
        editing
          ? `Updated ${name.trim()}`
          : !alreadyOwned && deductAccountId
            ? `Added ${name.trim()} and deducted from wallet`
            : `Added ${name.trim()} to Portfolio`
      );
      onClose();
    } catch {
      setError('Could not save position. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await deleteHolding(editing.id);
      triggerHaptic('warning');
      toast(`Removed ${editing.name} from Portfolio`);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const showYieldField =
    assetClass === 'fixed_income' ||
    assetClass === 'govt_savings' ||
    assetClass === 'cash' ||
    assetClass === 'debt';

  return (
    <SheetModal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit Position' : 'Add Portfolio Position'}
      subtitle="Tracks cost basis, live P&L, and Net Worth automatically"
      maxWidthClass="sm:max-w-xl"
      footer={
        <div className="flex items-center gap-2.5">
          {editing && (
            <button
              type="button"
              disabled={saving}
              onClick={handleDelete}
              className="inline-flex h-10 min-h-0 items-center justify-center gap-1.5 rounded-xl border border-[#C84050]/25 dark:border-[#F87D8A]/25 px-4 text-sm font-semibold text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#32171D] transition"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
          )}
          <button
            type="submit"
            form="holding-editor-form"
            disabled={saving}
            className="btn-primary flex-1 h-10 min-h-0 rounded-xl px-5 text-sm font-semibold disabled:opacity-60"
          >
            {saving ? 'Saving…' : editing ? 'Save Position' : 'Add Position'}
          </button>
        </div>
      }
    >
      <form id="holding-editor-form" onSubmit={handleSubmit} className="space-y-4 overflow-x-hidden pb-2">
        {/* Clean 3-Domain Selector: Stocks & Funds | Crypto | Other Assets */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
              Asset Category
            </label>
            <span className="text-[11px] text-[#738291] dark:text-[#9A9AA3] truncate">
              {meta.description}
            </span>
          </div>
          <div
            role="tablist"
            aria-label="Position domain"
            data-holding-domain-tabs
            className="grid grid-cols-3 gap-1 rounded-2xl surface-recessed p-1"
          >
            {(
              [
                {key: 'stocks_funds', label: 'Stocks & Funds'},
                {key: 'crypto', label: 'Crypto'},
                {key: 'other', label: 'Other Assets'},
              ] as const
            ).map((tab) => {
              const active = activeDomain === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  data-holding-domain={tab.key}
                  aria-selected={active}
                  onClick={() => handleSelectDomain(tab.key)}
                  className={`min-h-[36px] rounded-xl px-2 text-xs font-semibold transition whitespace-nowrap ${
                    active
                      ? 'seg-pill-active'
                      : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeDomain === 'stocks_funds' && (
            <div className="grid grid-cols-2 gap-1.5" data-holding-subtype-toggle>
              {(
                [
                  {key: 'stocks', label: 'Stocks & REITs'},
                  {key: 'etfs', label: 'ETFs & Mutual Funds'},
                ] as const
              ).map((sub) => {
                const active = assetClass === sub.key;
                return (
                  <button
                    key={sub.key}
                    type="button"
                    onClick={() => handleSelectAssetClass(sub.key)}
                    className={`min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition whitespace-nowrap ${
                      active
                        ? 'border-brand-ink bg-accent text-brand-ink'
                        : 'border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] text-[#4E5D6C] dark:text-[#9AA8B6]'
                    }`}
                  >
                    <AssetClassIcon assetClass={sub.key} className="h-3.5 w-3.5 shrink-0" />
                    <span>{sub.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {activeDomain === 'other' && (
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Asset Type
              </label>
              <SelectDropdown
                ariaLabel="Other asset type"
                value={assetClass}
                onChange={(next) => handleSelectAssetClass(next as AssetClass)}
                options={otherAssetOptions}
                className="min-h-[44px]"
              />
            </div>
          )}
        </div>

        {/* Name + Domain-Tailored Ticker / Symbol */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label
              htmlFor="pos-name"
              className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5"
            >
              {assetClass === 'debt'
                ? 'Liability Name'
                : activeDomain === 'crypto'
                  ? 'Coin / Token Name'
                  : activeDomain === 'stocks_funds'
                    ? 'Stock or Fund Name'
                    : 'Asset Name'}
            </label>
            <input
              id="pos-name"
              type="text"
              maxLength={LIMITS.HOLDING_NAME_MAX}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                assetClass === 'stocks'
                  ? 'e.g. Apple Inc., BDO, or AREIT'
                  : assetClass === 'etfs'
                    ? 'e.g. Vanguard S&P 500 ETF'
                    : assetClass === 'crypto'
                      ? 'e.g. Bitcoin, Ethereum, or Solana'
                      : assetClass === 'govt_savings'
                        ? 'e.g. Pag-IBIG MP2 (2024–2029)'
                        : assetClass === 'fixed_income'
                          ? 'e.g. RTB-30 or Maya Time Deposit'
                          : assetClass === 'real_estate'
                            ? 'e.g. BGC Condo Unit'
                            : assetClass === 'vehicles'
                              ? 'e.g. 2023 Honda Civic'
                              : assetClass === 'gold'
                                ? 'e.g. 24K Gold Bullion'
                                : assetClass === 'business'
                                  ? 'e.g. Coffee Shop Equity'
                                  : 'e.g. Asset Name'
              }
              className="w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3.5 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
            />
          </div>

          <div>
            <label
              htmlFor="pos-symbol"
              className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5"
            >
              {activeDomain === 'crypto' ? 'Coin Symbol' : 'Ticker / Symbol'}
            </label>
            <input
              id="pos-symbol"
              type="text"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              maxLength={LIMITS.SYMBOL_MAX}
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              placeholder={
                assetClass === 'etfs'
                  ? 'VOO / QQQ'
                  : assetClass === 'stocks'
                    ? 'AAPL / BDO'
                    : assetClass === 'crypto'
                      ? 'BTC / SOL'
                      : 'Optional'
              }
              className="w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3.5 tabular-nums text-sm uppercase text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
            />
          </div>
        </div>

        {/* Single Searchable Broker / Exchange Picker (Domain-Filtered, Zero Duplicate Chip Wall) + Currency */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="min-w-0">
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              {activeDomain === 'crypto'
                ? 'Exchange / Wallet'
                : activeDomain === 'stocks_funds'
                  ? 'Broker / Platform'
                  : 'Institution / Custodian'}
            </label>
            <SelectDropdown
              ariaLabel={
                activeDomain === 'crypto'
                  ? 'Crypto exchange or wallet'
                  : 'Platform or broker'
              }
              value={platformSelection}
              onChange={(next) => setPlatformSelection(next)}
              groups={platformGroups}
              placeholder={
                activeDomain === 'crypto'
                  ? 'Search exchange or wallet…'
                  : activeDomain === 'stocks_funds'
                    ? 'Search PH or global broker…'
                    : 'Choose institution or direct…'
              }
              searchable
              searchPlaceholder={
                activeDomain === 'crypto'
                  ? 'Search Binance, Coins.ph, PDAX, Ledger…'
                  : 'Search COL, DragonFi, GoTrade, IBKR, MP2…'
              }
              menuMinWidth={260}
              className="min-h-[44px]"
            />
            {platformSelection === '__custom__' && (
              <input
                type="text"
                maxLength={LIMITS.INSTITUTION_MAX}
                value={customInstitution}
                onChange={(e) => setCustomInstitution(e.target.value)}
                placeholder={
                  activeDomain === 'crypto'
                    ? 'Enter custom exchange or wallet'
                    : 'Enter custom broker, bank, or custodian'
                }
                className="mt-2 w-full min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none transition"
              />
            )}
          </div>

          <div className="min-w-0">
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Position Currency
            </label>
            <CurrencyPicker
              ariaLabel="Position currency"
              value={holdingCurrency}
              onChange={setHoldingCurrency}
              align="right"
              className="min-h-[44px]"
            />
          </div>
        </div>

        {/* Input Mode Toggle (Units x Price vs Lump Sum Value) + Space */}
        {(assetClass !== 'debt' || togetherSpace) && (
          <div
            className={`grid grid-cols-1 ${
              assetClass !== 'debt' && togetherSpace ? 'sm:grid-cols-2' : ''
            } gap-3`}
          >
            {assetClass !== 'debt' && (
              <div className="min-w-0">
                <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                  Pricing Mode
                </label>
                <div className="grid grid-cols-2 w-full min-w-0 rounded-2xl surface-recessed p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      setEntryMode('units');
                      if (quantity === '1' && !editing) setQuantity('');
                    }}
                    className={`min-h-[36px] rounded-xl px-2.5 text-xs font-semibold transition whitespace-nowrap ${
                      entryMode === 'units'
                        ? 'seg-pill-active'
                        : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                    }`}
                  >
                    Units × Price
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      setEntryMode('lump_sum');
                      setQuantity('1');
                    }}
                    className={`min-h-[36px] rounded-xl px-2.5 text-xs font-semibold transition whitespace-nowrap ${
                      entryMode === 'lump_sum'
                        ? 'seg-pill-active'
                        : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                    }`}
                  >
                    Lump Sum Value
                  </button>
                </div>
              </div>
            )}

            {togetherSpace && (
              <div className="min-w-0">
                <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                  Space
                </label>
                <SpaceDropdown
                  mode="picker"
                  value={spaceVal}
                  onChange={setSpaceVal}
                  ariaLabel="Position space"
                  className="w-full min-h-[44px] rounded-2xl text-xs"
                />
              </div>
            )}
          </div>
        )}

        {/* Pricing & Cost Basis Fields */}
        {entryMode === 'units' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="pos-qty"
                  className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5"
                >
                  {activeDomain === 'crypto' ? 'Coin Quantity' : 'Shares / Units'}
                </label>
                <input
                  id="pos-qty"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  required
                  value={quantity}
                  onChange={(e) => handleQuantityChange(e.target.value)}
                  placeholder={activeDomain === 'crypto' ? 'e.g. 0.02540000' : 'e.g. 10 or 2.5'}
                  className="w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3.5 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
              </div>

              <div>
                <label
                  htmlFor="pos-unit-price"
                  className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5"
                >
                  {activeDomain === 'crypto' ? 'Spot Price (24/7)' : 'Current Share Price'}
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 tabular-nums text-sm text-[#738291] dark:text-[#8E8E9A]">
                    {currencySymbol}
                  </span>
                  <input
                    id="pos-unit-price"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    required
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    placeholder="0.00"
                    className="w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] pl-9 pr-3.5 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="pos-avg-buy"
                  className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5"
                >
                  Avg Buy Price
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 tabular-nums text-sm text-[#738291] dark:text-[#8E8E9A]">
                    {currencySymbol}
                  </span>
                  <input
                    id="pos-avg-buy"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={avgBuyPrice}
                    onChange={(e) => handleAvgBuyChange(e.target.value)}
                    placeholder="Auto-syncs cost"
                    className="w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] pl-9 pr-3.5 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="pos-cost-basis"
                  className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5"
                >
                  Total Cost Basis
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 tabular-nums text-sm text-[#738291] dark:text-[#8E8E9A]">
                    {currencySymbol}
                  </span>
                  <input
                    id="pos-cost-basis"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={costBasis}
                    onChange={(e) => handleCostBasisChange(e.target.value)}
                    placeholder="Auto-syncs avg"
                    className="w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] pl-9 pr-3.5 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                  />
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="pos-lump-value"
                className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5"
              >
                {assetClass === 'debt'
                  ? `Current Balance Owed (${holdingCurrency})`
                  : `Current Value (${holdingCurrency})`}
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 tabular-nums text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
                  {currencySymbol}
                </span>
                <input
                  id="pos-lump-value"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  required
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] pl-9 pr-3.5 text-sm font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
              </div>
            </div>

            {assetClass !== 'debt' && (
              <div>
                <label
                  htmlFor="pos-lump-cost"
                  className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5"
                >
                  Total Principal / Cost Basis ({holdingCurrency})
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 tabular-nums text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
                    {currencySymbol}
                  </span>
                  <input
                    id="pos-lump-cost"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={costBasis}
                    onChange={(e) => handleCostBasisChange(e.target.value)}
                    placeholder="Defaults to current value"
                    className="w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] pl-9 pr-3.5 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Live Valuation & Unrealized P&L Preview */}
        <div className="rounded-2xl bg-[#F1F0F6]/85 dark:bg-[var(--surface-input)] border border-[#111820]/[0.05] dark:border-white/[0.06] px-4 py-3 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
              {assetClass === 'debt' ? 'Net Worth Deduction' : 'Current Position Value'}
            </span>
            <div className="text-right tabular-nums">
              <span
                className={`font-semibold ${
                  assetClass === 'debt'
                    ? 'text-[#C84050] dark:text-[#F87D8A]'
                    : 'text-[#111820] dark:text-[#F1F5F9]'
                }`}
              >
                <MoneyText
                  value={`${assetClass === 'debt' ? '−' : ''}${formatCurrency(computedValueNative, holdingCurrency)}`}
                />
              </span>
              {showCurrencyConversion && (
                <span className="ml-1.5 text-xs text-[#738291] dark:text-[#9A9AA3]">
                  (≈ <MoneyText value={formatCurrency(computedValueBase, baseCurrency)} muteCents={false} />)
                </span>
              )}
            </div>
          </div>

          {unrealizedPnlNative !== null && unrealizedPnlPct !== null && (
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#111820]/[0.05] dark:border-white/[0.05]">
              <span className="text-xs text-[#738291] dark:text-[#9A9AA3]">Unrealized P&amp;L</span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                  Math.abs(unrealizedPnlNative) < 0.005
                    ? 'bg-[#EAE9F4] dark:bg-[#222229] text-[#4E5D6C] dark:text-[#B4B4BE]'
                    : unrealizedPnlNative > 0
                      ? 'bg-cf-pos-soft text-cf-pos'
                      : 'bg-cf-neg-soft text-cf-neg'
                }`}
              >
                {Math.abs(unrealizedPnlNative) >= 0.005 && (
                  unrealizedPnlNative > 0 ? (
                    <TrendingUp className="h-3.5 w-3.5" />
                  ) : (
                    <TrendingDown className="h-3.5 w-3.5" />
                  )
                )}
                <span>
                  <MoneyText
                    value={formatCurrency(unrealizedPnlNative, holdingCurrency, {
                      signed: Math.abs(unrealizedPnlNative) >= 0.005,
                    })}
                    muteCents={false}
                  />{' '}
                  ({formatPercent(unrealizedPnlPct, Math.abs(unrealizedPnlPct) >= 0.05)})
                </span>
              </span>
            </div>
          )}
        </div>

        {/* Already Owned Toggle (New Positions Only) */}
        {!editing && assetClass !== 'debt' && (
          <div className="rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.07] bg-[#F8F7FC] dark:bg-[var(--surface-input)] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  Already owned (don&apos;t deduct from cash wallet)
                </p>
                <p className="mt-0.5 text-[11px] text-[#738291] dark:text-[#8A99A8]">
                  Keep ON when migrating existing holdings. Turn OFF for a fresh purchase.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={alreadyOwned}
                aria-label="Already owned (do not deduct from cash wallet)"
                onClick={() => {
                  triggerHaptic('selection');
                  setAlreadyOwned((prev) => !prev);
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                  alreadyOwned ? 'bg-[#8B7BE0] dark:bg-brand-track' : 'bg-[#D2CFE0] dark:bg-[#2A2A30]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform duration-150 ease-[var(--ease-out)] ${
                    alreadyOwned ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {!alreadyOwned && (
              <div className="pt-2 border-t border-[#15102A]/[0.06] dark:border-white/[0.06]">
                <label className="block text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                  Deduct cost basis from wallet
                </label>
                {walletOptions.length > 0 ? (
                  <SelectDropdown
                    ariaLabel="Deduct from wallet"
                    value={deductAccountId}
                    onChange={setDeductAccountId}
                    options={walletOptions}
                    placeholder="Select cash account…"
                    className="min-h-[42px]"
                  />
                ) : (
                  <p className="text-xs text-[#C84050] dark:text-[#F87D8A]">
                    No cash wallets added yet. Leave &ldquo;Already owned&rdquo; ON for now.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Liquidity Tier + Optional Yield / Note */}
        {assetClass !== 'debt' && (
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                Net Worth Liquidity Tier
              </label>
              {liquidityTierOverride !== null ? (
                <button
                  type="button"
                  onClick={() => setLiquidityTierOverride(null)}
                  className="text-[11px] font-medium text-brand-ink hover:underline"
                >
                  Reset to Auto ({LIQUIDITY_TIER_META[inferredTier].shortLabel})
                </button>
              ) : (
                <span className="text-[11px] text-[#738291] dark:text-[#6E7E8F]">
                  Auto: {LIQUIDITY_TIER_META[inferredTier].shortLabel}
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5 rounded-2xl surface-recessed p-1">
              {LIQUIDITY_TIERS.map((tier) => {
                const active = activeTier === tier;
                return (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setLiquidityTierOverride(tier === inferredTier ? null : tier)}
                    className={`min-h-[36px] rounded-xl text-xs font-medium transition ${
                      active
                        ? 'seg-pill-active'
                        : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
                    }`}
                  >
                    {LIQUIDITY_TIER_META[tier].shortLabel}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className={`grid grid-cols-1 ${showYieldField ? 'sm:grid-cols-3' : ''} gap-3`}>
          {showYieldField && (
            <div>
              <label
                htmlFor="pos-apr"
                className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5"
              >
                {assetClass === 'debt' ? 'Interest Rate (APR %)' : 'Est. Yield / Dividend (%)'}
              </label>
              <input
                id="pos-apr"
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                max="100"
                value={apr}
                onChange={(e) => setApr(e.target.value)}
                placeholder={assetClass === 'govt_savings' ? '7.05' : '5.50'}
                className="w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3.5 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
          )}

          <div className={showYieldField ? 'sm:col-span-2' : ''}>
            <label
              htmlFor="pos-note"
              className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5"
            >
              Note (optional)
            </label>
            <input
              id="pos-note"
              type="text"
              maxLength={LIMITS.NOTE_MAX}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Maturity date, thesis, or target allocation"
              className="w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3.5 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
            />
          </div>
        </div>

        <InlineFormError message={error} />
      </form>
    </SheetModal>
  );
};

export const PositionModal = HoldingModal;
