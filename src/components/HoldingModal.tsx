import React, {useEffect, useMemo, useState} from 'react';
import {Trash2} from 'lucide-react';
import {useFinance} from '../context/FinanceContext';
import {
  LIQUIDITY_TIER_META,
  inferHoldingLiquidityTier,
} from '../lib/financeMetrics';
import {formatCurrency} from '../lib/format';
import {
  ASSET_CLASS_META,
  CURRENCIES,
  LIMITS,
  type AssetClass,
  type Holding,
  type LiquidityTier,
} from '../types/finance';
import {SheetModal} from './SheetModal';

interface HoldingModalProps {
  open: boolean;
  editing?: Holding | null;
  defaultAssetClass?: AssetClass;
  onClose: () => void;
}

const CLASS_ORDER: AssetClass[] = ['stocks', 'crypto', 'cash', 'real_estate', 'debt'];
const LIQUIDITY_TIERS: LiquidityTier[] = ['liquid', 'marketable', 'locked'];

export const HoldingModal: React.FC<HoldingModalProps> = ({
  open,
  editing,
  defaultAssetClass = 'stocks',
  onClose,
}) => {
  const {currency, investmentsEnabled, saveHolding, deleteHolding} = useFinance();
  const currencySymbol = CURRENCIES.find((c) => c.code === currency)?.symbol ?? '$';

  const [assetClass, setAssetClass] = useState<AssetClass>(defaultAssetClass);
  const [liquidityTierOverride, setLiquidityTierOverride] = useState<LiquidityTier | null>(null);
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('');
  const [costBasis, setCostBasis] = useState('');
  const [apr, setApr] = useState('');
  const [institution, setInstitution] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const meta = ASSET_CLASS_META[assetClass];

  const visibleClassOrder = useMemo(() => {
    if (investmentsEnabled || assetClass === 'stocks' || assetClass === 'crypto') {
      return CLASS_ORDER;
    }
    return CLASS_ORDER.filter((cls) => cls !== 'stocks' && cls !== 'crypto');
  }, [investmentsEnabled, assetClass]);

  const inferredTier = useMemo(
    () =>
      inferHoldingLiquidityTier({
        assetClass,
        name,
        symbol,
        institution,
      }),
    [assetClass, name, symbol, institution]
  );
  const activeTier = liquidityTierOverride ?? inferredTier;

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editing) {
      setAssetClass(editing.assetClass);
      setLiquidityTierOverride(editing.liquidityTier ?? null);
      setName(editing.name);
      setSymbol(editing.symbol);
      setQuantity(String(editing.quantity));
      setUnitPrice(String(editing.unitPrice));
      setCostBasis(editing.costBasis ? String(editing.costBasis) : '');
      setApr(editing.apr ? String(editing.apr) : '');
      setInstitution(editing.institution);
      setNote(editing.note);
    } else {
      const initialClass =
        !investmentsEnabled && (defaultAssetClass === 'stocks' || defaultAssetClass === 'crypto')
          ? 'cash'
          : defaultAssetClass;
      setAssetClass(initialClass);
      setLiquidityTierOverride(null);
      setName('');
      setSymbol('');
      setQuantity(initialClass === 'stocks' || initialClass === 'crypto' ? '' : '1');
      setUnitPrice('');
      setCostBasis('');
      setApr('');
      setInstitution('');
      setNote('');
    }
  }, [open, editing, defaultAssetClass, investmentsEnabled]);

  const parsedQty = parseFloat(quantity) || 0;
  const parsedUnit = parseFloat(unitPrice) || 0;
  const computedValue = meta.usesUnits ? parsedQty * parsedUnit : parsedUnit;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter an asset or account name.');
      return;
    }
    if (!Number.isFinite(parsedUnit) || parsedUnit < 0) {
      setError('Enter a valid non-negative value.');
      return;
    }
    if (meta.usesUnits && (!Number.isFinite(parsedQty) || parsedQty <= 0)) {
      setError('Enter a quantity greater than zero.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const parsedCost = parseFloat(costBasis);
      const parsedApr = parseFloat(apr);
      await saveHolding(
        {
          assetClass,
          liquidityTier: assetClass === 'debt' ? null : liquidityTierOverride,
          name: name.trim(),
          symbol: symbol.trim().toUpperCase(),
          quantity: meta.usesUnits ? parsedQty : 1,
          unitPrice: parsedUnit,
          costBasis: Number.isFinite(parsedCost) && parsedCost >= 0 ? parsedCost : computedValue,
          apr: Number.isFinite(parsedApr) && parsedApr >= 0 ? parsedApr : 0,
          institution: institution.trim(),
          note: note.trim(),
        },
        editing?.id
      );
      onClose();
    } catch {
      setError('Could not save holding. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await deleteHolding(editing.id);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetModal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit Holding' : 'Add Portfolio Position'}
      subtitle="Updates your live net worth and monthly snapshot automatically"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
            Asset Class
          </label>
          <div className="flex flex-wrap gap-1.5">
            {visibleClassOrder.map((cls) => {
              const active = assetClass === cls;
              return (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setAssetClass(cls)}
                  className={`min-h-[40px] rounded-xl px-3.5 text-xs font-medium transition whitespace-nowrap ${
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-[#F1F0F6] dark:bg-[#1C192B] text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  {ASSET_CLASS_META[cls].shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              {assetClass === 'debt' ? 'Liability Name' : 'Holding / Account Name'}
            </label>
            <input
              type="text"
              maxLength={LIMITS.HOLDING_NAME_MAX}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                assetClass === 'stocks'
                  ? 'e.g. Vanguard S&P 500 ETF'
                  : assetClass === 'crypto'
                    ? 'e.g. Bitcoin'
                    : assetClass === 'cash'
                      ? 'e.g. High-Yield Savings'
                      : assetClass === 'real_estate'
                        ? 'e.g. Primary Home or Collectibles'
                        : 'e.g. Home Mortgage or Auto Loan'
              }
              className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Ticker / Code
            </label>
            <input
              type="text"
              maxLength={LIMITS.SYMBOL_MAX}
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              placeholder={assetClass === 'stocks' ? 'VOO' : assetClass === 'crypto' ? 'BTC' : 'Optional'}
              className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 tabular-nums text-sm uppercase text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
            />
          </div>
        </div>

        {meta.usesUnits ? (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Quantity
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="0.00"
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Unit Price ({currencySymbol})
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                required
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                placeholder="0.00"
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
          </div>
        ) : (
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              {assetClass === 'debt'
                ? `Current Balance Owed (${currency})`
                : assetClass === 'cash'
                  ? `Current Balance (${currency})`
                  : `Estimated Market Value (${currency})`}
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 tabular-nums text-base text-[#4E5D6C] dark:text-[#9AA8B6]">
                {currencySymbol}
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                required
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                placeholder="0.00"
                className="w-full min-h-[48px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] pl-10 pr-4 text-lg tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {assetClass === 'cash' || assetClass === 'debt' ? (
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                {assetClass === 'debt' ? 'Interest Rate (APR %)' : 'Yield (APY %)'}
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                max="100"
                value={apr}
                onChange={(e) => setApr(e.target.value)}
                placeholder={assetClass === 'debt' ? '5.85' : '4.35'}
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Total Cost Basis ({currencySymbol})
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                value={costBasis}
                onChange={(e) => setCostBasis(e.target.value)}
                placeholder="Optional (defaults to current)"
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Institution / Custody
            </label>
            <input
              type="text"
              maxLength={LIMITS.INSTITUTION_MAX}
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              placeholder="e.g. Fidelity, Cold Wallet, Chase"
              className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
            />
          </div>
        </div>

        {assetClass !== 'debt' && (
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                Liquidity Tier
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
                    className={`min-h-[38px] rounded-xl text-xs font-medium transition ${
                      active
                        ? 'bg-white dark:bg-[#262338] text-brand-ink shadow-xs'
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

        <div>
          <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
            Note (optional)
          </label>
          <input
            type="text"
            maxLength={LIMITS.NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Notes or target allocation"
            className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
          />
        </div>

        <div className="flex items-center justify-between rounded-2xl bg-[#F1F0F6]/80 dark:bg-[#0F0D18] border border-[#111820]/[0.05] dark:border-white/[0.06] px-4 py-3 text-sm">
          <span className="text-[#4E5D6C] dark:text-[#9AA8B6]">
            {assetClass === 'debt' ? 'Net Worth Deduction' : 'Total Position Value'}
          </span>
          <span
            className={`font-semibold tabular-nums ${
              assetClass === 'debt'
                ? 'text-[#C84050] dark:text-[#F87D8A]'
                : 'text-[#111820] dark:text-[#F1F5F9]'
            }`}
          >
            {assetClass === 'debt' ? '-' : ''}
            {formatCurrency(computedValue, currency)}
          </span>
        </div>

        {error && (
          <p className="rounded-xl bg-[#FCEEEF] dark:bg-[#32171D] px-3.5 py-2.5 text-xs font-medium text-[#C84050] dark:text-[#F87D8A]">
            {error}
          </p>
        )}

        <div className="flex items-center gap-3 pt-2">
          {editing && (
            <button
              type="button"
              disabled={saving}
              onClick={handleDelete}
              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-[#C84050]/25 dark:border-[#F87D8A]/25 px-4 text-sm font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#32171D] transition"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="btn-primary flex-1 min-h-[46px] rounded-2xl px-5 text-sm font-medium disabled:opacity-60"
          >
            {saving ? 'Saving…' : editing ? 'Save Position' : 'Add to Portfolio'}
          </button>
        </div>
      </form>
    </SheetModal>
  );
};
