import React, { useState } from 'react';
import {
  Banknote,
  Coins,
  TrendingUp,
  Plus,
  ChevronDown,
  ChevronUp,
  Pencil,
  Check,
  X,
  RefreshCw,
  Sparkles,
  Trash2,
  Target,
  ArrowRightLeft,
} from 'lucide-react';
import {
  db,
  type Account,
  type CryptoHolding,
  type StockHolding,
  type CurrencyCode,
} from '../db';
import { movePocketFunds } from '../domain/ledger';
import { type AccountValuation } from '../domain/portfolio';
import { convertCurrency } from '../services/fx';
import {
  refreshCryptoPortfolioPrices,
  syncCryptoAccountTotal,
  syncStockAccountTotal,
  fetchBinancePriceUsd,
} from '../services/crypto';
import { cn, formatCurrency } from '../lib/utils';

interface AccountCardProps {
  account: Account;
  pockets: Account[];
  valuation?: AccountValuation;
  cryptoHoldings?: CryptoHolding[];
  stockHoldings?: StockHolding[];
  displayCurrency: CurrencyCode;
  usdToPhp: number;
  compact?: boolean;
  isSelected?: boolean;
  onSelectAccount?: (accountId: string) => void;
}

const BRAND_STYLE_MAP: Record<
  string,
  { borderClass: string; badgeBg: string; accentHex: string; shortCode: string }
> = {
  gotyme: {
    borderClass: 'border-[#00D09C]/35',
    badgeBg: 'bg-[#00D09C]/15 text-[#00D09C]',
    accentHex: '#00D09C',
    shortCode: 'GT',
  },
  maya: {
    borderClass: 'border-[#00FF77]/35',
    badgeBg: 'bg-[#00FF77]/15 text-[#00FF77]',
    accentHex: '#00FF77',
    shortCode: 'MY',
  },
  gcash: {
    borderClass: 'border-[#38BDF8]/35',
    badgeBg: 'bg-[#38BDF8]/20 text-[#38BDF8]',
    accentHex: '#38BDF8',
    shortCode: 'GC',
  },
  seabank: {
    borderClass: 'border-[#FF5B00]/35',
    badgeBg: 'bg-[#FF5B00]/20 text-[#FF5B00]',
    accentHex: '#FF5B00',
    shortCode: 'SB',
  },
  bpi: {
    borderClass: 'border-[#DC2626]/35',
    badgeBg: 'bg-[#EF4444]/20 text-[#EF4444]',
    accentHex: '#EF4444',
    shortCode: 'BPI',
  },
  unionbank: {
    borderClass: 'border-[#F97316]/35',
    badgeBg: 'bg-[#F97316]/20 text-[#F97316]',
    accentHex: '#F97316',
    shortCode: 'UB',
  },
  cash: {
    borderClass: 'border-[#64748B]/35',
    badgeBg: 'bg-[#94A3B8]/20 text-[#CBD5E1]',
    accentHex: '#94A3B8',
    shortCode: 'PHP',
  },
  crypto: {
    borderClass: 'border-[#F59E0B]/35',
    badgeBg: 'bg-[#FBBF24]/20 text-[#FBBF24]',
    accentHex: '#FBBF24',
    shortCode: 'CRY',
  },
  stocks: {
    borderClass: 'border-[#10B981]/35',
    badgeBg: 'bg-[#34D399]/20 text-[#34D399]',
    accentHex: '#34D399',
    shortCode: 'EQ',
  },
};

export const AccountCard: React.FC<AccountCardProps> = ({
  account,
  pockets,
  valuation,
  cryptoHoldings = [],
  stockHoldings = [],
  displayCurrency,
  usdToPhp,
  compact = false,
  isSelected = false,
  onSelectAccount,
}) => {
  const [logoFailed, setLogoFailed] = useState(false);
  const [expanded, setExpanded] = useState(!compact && pockets.length > 0);
  const [editingBalance, setEditingBalance] = useState(false);
  const [balanceInput, setBalanceInput] = useState(String(account.balance));

  // New Pocket form state
  const [addingPocket, setAddingPocket] = useState(false);
  const [pocketName, setPocketName] = useState('');
  const [pocketBalance, setPocketBalance] = useState('');
  const [pocketTarget, setPocketTarget] = useState('');

  // Quick Pocket Transfer state
  const [fundingPocketId, setFundingPocketId] = useState<string | null>(null);
  const [fundAmount, setFundAmount] = useState('');

  // Crypto holding form state
  const [addingCrypto, setAddingCrypto] = useState(false);
  const [cryptoSymbol, setCryptoSymbol] = useState('');
  const [cryptoAmount, setCryptoAmount] = useState('');
  const [refreshingCrypto, setRefreshingCrypto] = useState(false);

  // Stock holding form state
  const [addingStock, setAddingStock] = useState(false);
  const [stockSymbol, setStockSymbol] = useState('');
  const [stockName, setStockName] = useState('');
  const [stockMarket, setStockMarket] = useState<'PSE' | 'US'>('PSE');
  const [stockShares, setStockShares] = useState('');
  const [stockPrice, setStockPrice] = useState('');

  const brand = BRAND_STYLE_MAP[account.id] || BRAND_STYLE_MAP.cash;

  // Use pre-computed valuation from deep Portfolio Valuation module when available
  const pocketsSumNative = valuation
    ? valuation.nativePocketsSum
    : pockets.reduce(
        (sum, p) =>
          sum + convertCurrency(p.balance, p.currency, account.currency, usdToPhp),
        0
      );

  const totalNativeBalance = valuation
    ? valuation.nativeTotal
    : account.balance + pocketsSumNative;

  const totalDisplayedBalance = valuation
    ? valuation.displayedTotal
    : convertCurrency(
        totalNativeBalance,
        account.currency,
        displayCurrency,
        usdToPhp
      );

  const spendableDisplayed = valuation
    ? valuation.displayedSpendable
    : convertCurrency(
        account.balance,
        account.currency,
        displayCurrency,
        usdToPhp
      );

  const handleSaveBalance = async (e: React.FormEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const parsed = parseFloat(balanceInput.replace(/,/g, ''));
    if (Number.isFinite(parsed) && parsed >= 0) {
      await db.accounts.update(account.id, {
        balance: Math.round(parsed * 100) / 100,
        autoCalculateFromHoldings:
          account.type === 'crypto' || account.type === 'stocks'
            ? false
            : account.autoCalculateFromHoldings,
      });
    }
    setEditingBalance(false);
  };

  const handleToggleAutoHoldings = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextVal = account.autoCalculateFromHoldings === false;
    await db.accounts.update(account.id, { autoCalculateFromHoldings: nextVal });
    if (nextVal) {
      if (account.type === 'crypto') await syncCryptoAccountTotal();
      if (account.type === 'stocks') await syncStockAccountTotal(usdToPhp);
    }
  };

  const handleCreatePocket = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!pocketName.trim()) return;
    const initBal = parseFloat(pocketBalance) || 0;
    const targetVal = parseFloat(pocketTarget) || Math.max(initBal * 2, 10000);

    const newPocket: Account = {
      id: `pocket-${account.id}-${Date.now()}`,
      name: pocketName.trim(),
      type: account.type,
      balance: initBal,
      targetAmount: targetVal,
      currency: account.currency,
      gradient: account.gradient,
      borderColor: account.borderColor,
      accentColor: account.accentColor,
      isPocket: true,
      parentAccountId: account.id,
    };

    await db.accounts.put(newPocket);
    setPocketName('');
    setPocketBalance('');
    setPocketTarget('');
    setAddingPocket(false);
    setExpanded(true);
  };

  const handleMoveToPocket = async (e: React.FormEvent, pocket: Account) => {
    e.preventDefault();
    e.stopPropagation();
    const amt = parseFloat(fundAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;

    await movePocketFunds({
      parentAccountId: account.id,
      pocketId: pocket.id,
      amount: amt,
      direction: 'to_pocket',
    });

    setFundAmount('');
    setFundingPocketId(null);
  };

  const handleDeletePocket = async (e: React.MouseEvent, pocket: Account) => {
    e.stopPropagation();
    // Return pocket balance to parent spendable balance so net worth stays accurate
    await db.transaction('rw', [db.accounts], async () => {
      const parent = await db.accounts.get(account.id);
      if (parent && pocket.balance > 0) {
        await db.accounts.update(account.id, {
          balance: Math.round((parent.balance + pocket.balance) * 100) / 100,
        });
      }
      await db.accounts.delete(pocket.id);
    });
  };

  const handleAddCryptoHolding = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const sym = cryptoSymbol.trim().toUpperCase();
    const amt = parseFloat(cryptoAmount);
    if (!sym || !Number.isFinite(amt) || amt <= 0) return;

    setRefreshingCrypto(true);
    const livePrice = (await fetchBinancePriceUsd(sym)) || 1.0;

    await db.cryptoHoldings.put({
      id: `crypto-${sym.toLowerCase()}-${Date.now()}`,
      symbol: sym,
      name: sym,
      amount: amt,
      lastPriceUsd: livePrice,
      updatedAt: new Date().toISOString(),
    });
    await db.accounts.update('crypto', { autoCalculateFromHoldings: true });
    await syncCryptoAccountTotal();

    setCryptoSymbol('');
    setCryptoAmount('');
    setAddingCrypto(false);
    setRefreshingCrypto(false);
  };

  const handleRefreshCrypto = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setRefreshingCrypto(true);
    await refreshCryptoPortfolioPrices(true);
    setRefreshingCrypto(false);
  };

  const handleDeleteCrypto = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    await db.cryptoHoldings.delete(id);
    await syncCryptoAccountTotal();
  };

  const handleAddStockHolding = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const sym = stockSymbol.trim().toUpperCase();
    const shares = parseFloat(stockShares);
    const price = parseFloat(stockPrice);
    if (!sym || !Number.isFinite(shares) || shares <= 0 || !Number.isFinite(price))
      return;

    await db.stockHoldings.put({
      id: `stock-${sym.toLowerCase()}-${Date.now()}`,
      symbol: sym,
      name: stockName.trim() || `${sym} (${stockMarket})`,
      market: stockMarket,
      shares,
      avgCost: price,
      currentPrice: price,
      currency: stockMarket === 'US' ? 'USD' : 'PHP',
      updatedAt: new Date().toISOString(),
    });
    await db.accounts.update('stocks', { autoCalculateFromHoldings: true });
    await syncStockAccountTotal(usdToPhp);

    setStockSymbol('');
    setStockName('');
    setStockShares('');
    setStockPrice('');
    setAddingStock(false);
  };

  const handleUpdateStockPrice = async (holding: StockHolding, newPriceStr: string) => {
    const p = parseFloat(newPriceStr);
    if (!Number.isFinite(p) || p <= 0) return;
    await db.stockHoldings.update(holding.id, {
      currentPrice: p,
      updatedAt: new Date().toISOString(),
    });
    await syncStockAccountTotal(usdToPhp);
  };

  const handleDeleteStock = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    await db.stockHoldings.delete(id);
    await syncStockAccountTotal(usdToPhp);
  };

  const renderBrandIcon = () => {
    if (account.logoUrl && !logoFailed) {
      return (
        <div className="relative size-9 rounded-xl bg-black/25 backdrop-blur-xs border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
          <img
            src={account.logoUrl}
            alt={account.name}
            className="size-7 object-contain"
            onError={() => setLogoFailed(true)}
          />
        </div>
      );
    }

    if (account.type === 'cash') {
      return (
        <div className={cn('size-9 rounded-xl flex items-center justify-center shrink-0', brand.badgeBg)}>
          <Banknote className="size-5" />
        </div>
      );
    }
    if (account.type === 'crypto') {
      return (
        <div className={cn('size-9 rounded-xl flex items-center justify-center shrink-0', brand.badgeBg)}>
          <Coins className="size-5" />
        </div>
      );
    }
    if (account.type === 'stocks') {
      return (
        <div className={cn('size-9 rounded-xl flex items-center justify-center shrink-0', brand.badgeBg)}>
          <TrendingUp className="size-5" />
        </div>
      );
    }

    return (
      <div
        className={cn(
          'size-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 border border-white/10',
          brand.badgeBg
        )}
      >
        {brand.shortCode}
      </div>
    );
  };

  const canHavePockets = account.type === 'bank' || account.type === 'wallet';
  const hasHoldingsDrawer =
    account.type === 'crypto' || account.type === 'stocks';

  return (
    <div
      onClick={() => onSelectAccount?.(account.id)}
      className={cn(
        'relative rounded-[20px] bg-gradient-to-br p-4.5 text-white border transition-transform duration-160 ease-out select-none shadow-[0_6px_24px_-2px_rgba(0,0,0,0.4),inset_0_1px_0_0_rgba(255,255,255,0.22)]',
        account.gradient,
        brand.borderClass,
        onSelectAccount && 'cursor-pointer active:scale-[0.98]',
        isSelected && 'ring-2 ring-[#0A84FF] ring-offset-2 ring-offset-black',
        compact ? 'min-w-[270px] sm:min-w-[290px]' : 'w-full'
      )}
    >
      {/* Top Row: Brand Logo + Name + Actions */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {renderBrandIcon()}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="font-semibold text-sm text-white truncate">
                {account.name}
              </h3>
              {pockets.length > 0 && (
                <span
                  className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-white/10 text-white/85 tabular-nums"
                  title={`${pockets.length} nested savings pocket(s)`}
                >
                  {pockets.length} {pockets.length === 1 ? 'Pocket' : 'Pockets'}
                </span>
              )}
            </div>
            <p className="text-[11px] text-white/60 capitalize">
              {account.type === 'stocks'
                ? 'GoTrade & PSE Equities'
                : account.type === 'crypto'
                ? 'Binance / Cold Storage'
                : account.type}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            aria-label={`Edit ${account.name} spendable balance`}
            onClick={(e) => {
              e.stopPropagation();
              setBalanceInput(String(account.balance));
              setEditingBalance(true);
            }}
            className="size-7 rounded-lg bg-white/5 hover:bg-white/15 flex items-center justify-center text-white/70 hover:text-white transition-transform duration-160 active:scale-[0.97]"
            title="Edit spendable balance"
          >
            <Pencil className="size-3.5" />
          </button>

          {(canHavePockets || hasHoldingsDrawer) && (
            <button
              type="button"
              aria-label={`Toggle ${account.name} details`}
              onClick={(e) => {
                e.stopPropagation();
                setExpanded((prev) => !prev);
              }}
              className="size-7 rounded-lg bg-white/5 hover:bg-white/15 flex items-center justify-center text-white/70 hover:text-white transition-transform duration-160 active:scale-[0.97]"
            >
              {expanded ? (
                <ChevronUp className="size-4" />
              ) : (
                <ChevronDown className="size-4" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Main Balance Display or Inline Balance Editor */}
      <div className="mt-3.5">
        {editingBalance ? (
          <form
            onSubmit={handleSaveBalance}
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1.5"
          >
            <input
              type="number"
              step="0.01"
              value={balanceInput}
              onChange={(e) => setBalanceInput(e.target.value)}
              autoFocus
              className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/20 text-white text-sm font-semibold tabular-nums focus:outline-none focus:border-[#38BDF8]"
              placeholder="Spendable balance"
            />
            <button
              type="submit"
              aria-label="Save balance"
              className="size-8 rounded-lg bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 active:scale-95"
            >
              <Check className="size-4" />
            </button>
            <button
              type="button"
              aria-label="Cancel balance edit"
              onClick={() => setEditingBalance(false)}
              className="size-8 rounded-lg bg-white/10 flex items-center justify-center text-white/70 active:scale-95"
            >
              <X className="size-4" />
            </button>
          </form>
        ) : (
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-title-2 font-bold tabular-nums text-white">
                {formatCurrency(totalDisplayedBalance, displayCurrency)}
              </span>
              {account.currency !== displayCurrency && (
                <span className="font-footnote text-white/60 tabular-nums">
                  {formatCurrency(totalNativeBalance, account.currency)}
                </span>
              )}
            </div>

            {/* Spendable vs Pockets breakdown when Pockets exist */}
            {pockets.length > 0 && (
              <div className="mt-1 flex items-center justify-between text-[11px] text-white/70 tabular-nums">
                <span>
                  Spendable: {formatCurrency(spendableDisplayed, displayCurrency)}
                </span>
                <span style={{ color: brand.accentHex }}>
                  Pockets:{' '}
                  {formatCurrency(
                    valuation
                      ? valuation.displayedPocketsSum
                      : convertCurrency(
                          pocketsSumNative,
                          account.currency,
                          displayCurrency,
                          usdToPhp
                        ),
                    displayCurrency
                  )}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Nested Savings Pockets Section */}
      {expanded && canHavePockets && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-3.5 pt-3 border-t border-white/10 space-y-2.5"
        >
          {pockets.map((pocket) => {
            const pocketVal = valuation?.pockets.find(
              (p) => p.pocket.id === pocket.id
            );
            const pocketDisp = pocketVal
              ? pocketVal.displayedBalance
              : convertCurrency(
                  pocket.balance,
                  pocket.currency,
                  displayCurrency,
                  usdToPhp
                );
            const targetDisp = pocketVal
              ? pocketVal.displayedTarget
              : convertCurrency(
                  pocket.targetAmount || pocket.balance || 10000,
                  pocket.currency,
                  displayCurrency,
                  usdToPhp
                );
            const pct = pocketVal
              ? pocketVal.progressPercentage
              : Math.min(
                  100,
                  Math.round(
                    ((pocket.balance || 0) / (pocket.targetAmount || 1)) * 100
                  )
                );

            return (
              <div
                key={pocket.id}
                className="rounded-xl bg-black/25 border border-white/10 p-2.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Target
                      className="size-3.5 shrink-0"
                      style={{ color: brand.accentHex }}
                    />
                    <span className="font-medium text-white/95 truncate">
                      {pocket.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-semibold text-white tabular-nums">
                      {formatCurrency(pocketDisp, displayCurrency)}
                    </span>
                    <button
                      type="button"
                      aria-label={`Move funds to ${pocket.name}`}
                      onClick={() =>
                        setFundingPocketId(
                          fundingPocketId === pocket.id ? null : pocket.id
                        )
                      }
                      className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-medium text-white/90 flex items-center gap-0.5 active:scale-95"
                      title="Move funds from spendable to pocket"
                    >
                      <ArrowRightLeft className="size-2.5" />
                      Move
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${pocket.name} pocket`}
                      onClick={(e) => handleDeletePocket(e, pocket)}
                      className="text-white/40 hover:text-rose-300 p-0.5"
                      title="Remove pocket and return balance to spendable"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-1.5">
                  <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-[width] duration-200 ease-out"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: brand.accentHex,
                      }}
                    />
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10px] text-white/60 tabular-nums">
                    <span>{pct}% of goal</span>
                    <span>Goal: {formatCurrency(targetDisp, displayCurrency)}</span>
                  </div>
                </div>

                {/* Quick Fund Form */}
                {fundingPocketId === pocket.id && (
                  <form
                    onSubmit={(e) => handleMoveToPocket(e, pocket)}
                    className="mt-2 pt-2 border-t border-white/10 flex items-center gap-1.5"
                  >
                    <input
                      type="number"
                      step="0.01"
                      value={fundAmount}
                      onChange={(e) => setFundAmount(e.target.value)}
                      placeholder={`Amount (${account.currency})`}
                      className="w-full px-2 py-1 rounded bg-black/40 border border-white/15 text-xs text-white tabular-nums focus:outline-none"
                      autoFocus
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1 rounded bg-white/20 hover:bg-white/30 text-[11px] font-semibold text-white shrink-0 active:scale-95"
                    >
                      Transfer
                    </button>
                  </form>
                )}
              </div>
            );
          })}

          {addingPocket ? (
            <form
              onSubmit={handleCreatePocket}
              className="rounded-xl bg-black/30 border border-white/15 p-2.5 space-y-2"
            >
              <div className="text-[11px] font-semibold text-white/80">
                New Savings Pocket in {account.name}
              </div>
              <input
                type="text"
                value={pocketName}
                onChange={(e) => setPocketName(e.target.value)}
                placeholder="Pocket name (e.g. Travel Stash)"
                className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/15 text-xs text-white focus:outline-none"
                autoFocus
              />
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="number"
                  step="0.01"
                  value={pocketBalance}
                  onChange={(e) => setPocketBalance(e.target.value)}
                  placeholder="Initial ₱ balance"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/15 text-xs text-white tabular-nums focus:outline-none"
                />
                <input
                  type="number"
                  step="0.01"
                  value={pocketTarget}
                  onChange={(e) => setPocketTarget(e.target.value)}
                  placeholder="Target goal ₱"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/15 text-xs text-white tabular-nums focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setAddingPocket(false)}
                  className="px-2.5 py-1 rounded-lg bg-white/10 text-xs text-white/75"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3 py-1 rounded-lg text-xs font-semibold text-slate-950 active:scale-95"
                  style={{ backgroundColor: brand.accentHex }}
                >
                  Save Pocket
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setAddingPocket(true)}
              className="w-full py-1.5 rounded-xl border border-dashed border-white/20 hover:border-white/35 text-[11px] font-medium text-white/75 hover:text-white flex items-center justify-center gap-1 transition-colors"
            >
              <Plus className="size-3.5" />
              Add Savings Pocket
            </button>
          )}
        </div>
      )}

      {/* Crypto Portfolio Live Holdings Drawer */}
      {expanded && account.type === 'crypto' && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-3.5 pt-3 border-t border-white/10 space-y-2"
        >
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={handleToggleAutoHoldings}
              className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/10 text-amber-200 flex items-center gap-1"
            >
              <Sparkles className="size-3" />
              {account.autoCalculateFromHoldings !== false
                ? 'Auto-sum from live Binance feed'
                : 'Manual balance override active'}
            </button>
            <button
              type="button"
              aria-label="Refresh Binance crypto prices"
              onClick={handleRefreshCrypto}
              className="text-[11px] text-amber-300 hover:text-amber-200 flex items-center gap-1"
            >
              <RefreshCw
                className={cn('size-3', refreshingCrypto && 'animate-spin')}
              />
              Sync
            </button>
          </div>

          <div className="space-y-1.5">
            {cryptoHoldings.map((h) => {
              const valUsd = h.amount * h.lastPriceUsd;
              const valDisp = convertCurrency(
                valUsd,
                'USD',
                displayCurrency,
                usdToPhp
              );
              return (
                <div
                  key={h.id}
                  className="flex items-center justify-between rounded-xl bg-black/25 border border-white/10 px-2.5 py-1.5 text-xs"
                >
                  <div>
                    <div className="font-semibold text-white flex items-center gap-1.5">
                      <span>{h.symbol}</span>
                      <span className="text-[10px] font-normal text-white/60 tabular-nums">
                        {h.amount} {h.symbol}
                      </span>
                    </div>
                    <div className="text-[10px] text-white/55 tabular-nums">
                      Live: ${h.lastPriceUsd.toLocaleString('en-US', { maximumFractionDigits: 2 })} USDT
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-amber-300 tabular-nums">
                      {formatCurrency(valDisp, displayCurrency)}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${h.symbol}`}
                      onClick={(e) => handleDeleteCrypto(e, h.id)}
                      className="text-white/40 hover:text-rose-300"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {addingCrypto ? (
            <form
              onSubmit={handleAddCryptoHolding}
              className="rounded-xl bg-black/30 border border-white/15 p-2.5 space-y-2"
            >
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={cryptoSymbol}
                  onChange={(e) => setCryptoSymbol(e.target.value)}
                  placeholder="Ticker (BTC, SOL)"
                  className="w-full px-2 py-1 rounded bg-black/40 border border-white/15 text-xs text-white uppercase focus:outline-none"
                  autoFocus
                />
                <input
                  type="number"
                  step="any"
                  value={cryptoAmount}
                  onChange={(e) => setCryptoAmount(e.target.value)}
                  placeholder="Units held"
                  className="w-full px-2 py-1 rounded bg-black/40 border border-white/15 text-xs text-white tabular-nums focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setAddingCrypto(false)}
                  className="px-2 py-1 rounded bg-white/10 text-[11px] text-white/75"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={refreshingCrypto}
                  className="px-2.5 py-1 rounded bg-amber-400 text-slate-950 font-semibold text-[11px]"
                >
                  {refreshingCrypto ? 'Fetching...' : 'Add Token'}
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setAddingCrypto(true)}
              className="w-full py-1.5 rounded-xl border border-dashed border-white/20 hover:border-white/35 text-[11px] font-medium text-white/75 hover:text-white flex items-center justify-center gap-1"
            >
              <Plus className="size-3.5" />
              Add Crypto Token
            </button>
          )}
        </div>
      )}

      {/* Stock Equities Holdings Drawer */}
      {expanded && account.type === 'stocks' && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-3.5 pt-3 border-t border-white/10 space-y-2"
        >
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={handleToggleAutoHoldings}
              className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/10 text-emerald-200 flex items-center gap-1"
            >
              <Sparkles className="size-3" />
              {account.autoCalculateFromHoldings !== false
                ? 'Auto-sum from Stock Positions'
                : 'Manual balance override active'}
            </button>
          </div>

          <div className="space-y-1.5">
            {stockHoldings.map((s) => {
              const rawVal = s.shares * s.currentPrice;
              const dispVal = convertCurrency(
                rawVal,
                s.currency,
                displayCurrency,
                usdToPhp
              );
              return (
                <div
                  key={s.id}
                  className="rounded-xl bg-black/25 border border-white/10 px-2.5 py-1.5 text-xs flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-white flex items-center gap-1.5">
                      <span>{s.symbol}</span>
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-white/10 text-emerald-300">
                        {s.market}
                      </span>
                      <span className="text-[10px] font-normal text-white/60 tabular-nums">
                        {s.shares} sh
                      </span>
                    </div>
                    <div className="text-[10px] text-white/60 flex items-center gap-1 tabular-nums">
                      <span>Price ({s.currency}):</span>
                      <input
                        type="number"
                        step="any"
                        defaultValue={s.currentPrice}
                        onBlur={(e) => handleUpdateStockPrice(s, e.target.value)}
                        className="w-16 px-1 py-0.2 rounded bg-black/40 border border-white/15 text-white text-[10px] tabular-nums"
                        title="Update market price per share"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-semibold text-emerald-300 tabular-nums">
                      {formatCurrency(dispVal, displayCurrency)}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${s.symbol}`}
                      onClick={(e) => handleDeleteStock(e, s.id)}
                      className="text-white/40 hover:text-rose-300"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {addingStock ? (
            <form
              onSubmit={handleAddStockHolding}
              className="rounded-xl bg-black/30 border border-white/15 p-2.5 space-y-2"
            >
              <div className="grid grid-cols-3 gap-1.5">
                <input
                  type="text"
                  value={stockSymbol}
                  onChange={(e) => setStockSymbol(e.target.value)}
                  placeholder="Ticker (BDO)"
                  className="px-2 py-1 rounded bg-black/40 border border-white/15 text-xs text-white uppercase focus:outline-none"
                  autoFocus
                />
                <select
                  value={stockMarket}
                  onChange={(e) => setStockMarket(e.target.value as 'PSE' | 'US')}
                  className="px-2 py-1 rounded bg-black/40 border border-white/15 text-xs text-white focus:outline-none"
                >
                  <option value="PSE">PSE (₱)</option>
                  <option value="US">US ($)</option>
                </select>
                <input
                  type="number"
                  step="any"
                  value={stockShares}
                  onChange={(e) => setStockShares(e.target.value)}
                  placeholder="Shares"
                  className="px-2 py-1 rounded bg-black/40 border border-white/15 text-xs text-white tabular-nums focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={stockName}
                  onChange={(e) => setStockName(e.target.value)}
                  placeholder="Company / ETF name"
                  className="px-2 py-1 rounded bg-black/40 border border-white/15 text-xs text-white focus:outline-none"
                />
                <input
                  type="number"
                  step="any"
                  value={stockPrice}
                  onChange={(e) => setStockPrice(e.target.value)}
                  placeholder={`Price (${stockMarket === 'US' ? '$' : '₱'})`}
                  className="px-2 py-1 rounded bg-black/40 border border-white/15 text-xs text-white tabular-nums focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setAddingStock(false)}
                  className="px-2 py-1 rounded bg-white/10 text-[11px] text-white/75"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded bg-emerald-400 text-slate-950 font-semibold text-[11px]"
                >
                  Add Equity
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setAddingStock(true)}
              className="w-full py-1.5 rounded-xl border border-dashed border-white/20 hover:border-white/35 text-[11px] font-medium text-white/75 hover:text-white flex items-center justify-center gap-1"
            >
              <Plus className="size-3.5" />
              Add PSE / GoTrade Equity
            </button>
          )}
        </div>
      )}
    </div>
  );
};
