import React, { useMemo, useState } from 'react';
import { Plus, RefreshCw, TrendingUp } from 'lucide-react';
import { toast } from 'sonner';
import { Button as SdkButton } from '@ui-sdk/react/button';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { Input as SdkInput } from '@ui-sdk/react/input';
import {
  NumberInput,
  NumberInputControl,
  NumberInputGroup,
} from '@ui-sdk/react/number-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select';
import {
  type Account,
  type CryptoHolding,
  type CurrencyCode,
  type StockHolding,
} from '../db';
import { addCryptoHolding, addStockHolding } from '../domain/accounts';
import { setModuleHidden } from '../domain/moduleStore';
import { type AccountValuation } from '../domain/portfolio';
import { convertCurrency } from '../services/fx';
import { refreshCryptoPortfolioPrices } from '../services/crypto';
import { AccountCard } from './AccountCard';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { formatCurrency } from '../lib/utils';

interface InvestmentsHubViewProps {
  accounts: Account[];
  pocketsByParent: Map<string, Account[]>;
  accountsById: Map<string, AccountValuation>;
  cryptoHoldings: CryptoHolding[];
  stockHoldings: StockHolding[];
  displayCurrency: CurrencyCode;
  usdToPhp: number;
  selectedAccountId: string | null;
  onSelectAccount: (id: string) => void;
  showStocksSection?: boolean;
  showCryptoSection?: boolean;
  autoOpenKind?: 'stocks' | 'crypto' | null;
  onConsumedAutoOpen?: () => void;
}

export const InvestmentsHubView: React.FC<InvestmentsHubViewProps> = ({
  accounts,
  pocketsByParent,
  accountsById,
  cryptoHoldings,
  stockHoldings,
  displayCurrency,
  usdToPhp,
  selectedAccountId,
  onSelectAccount,
  showStocksSection = true,
  showCryptoSection = true,
  autoOpenKind = null,
  onConsumedAutoOpen,
}) => {
  const [addKind, setAddKind] = useState<'stocks' | 'crypto' | null>(null);

  const [stockSymbol, setStockSymbol] = useState('');
  const [stockMarket, setStockMarket] = useState<'US' | 'PSE'>('US');
  const [stockShares, setStockShares] = useState<number | null>(1);
  const [stockPrice, setStockPrice] = useState<number | null>(100);

  const [coinSymbol, setCoinSymbol] = useState('');
  const [coinAmount, setCoinAmount] = useState<number | null>(0.1);
  const [saving, setSaving] = useState(false);

  const activeAddKind = addKind ?? autoOpenKind;

  const investmentAccounts = useMemo(
    () =>
      accounts.filter((a) => {
        if (a.isPocket) return false;
        if (a.type === 'stocks') return showStocksSection || stockHoldings.length > 0;
        if (a.type === 'crypto') return showCryptoSection || cryptoHoldings.length > 0;
        return false;
      }),
    [accounts, showStocksSection, showCryptoSection, stockHoldings.length, cryptoHoldings.length]
  );

  const breakdown = useMemo(() => {
    const cryptoTotal = investmentAccounts
      .filter((a) => a.type === 'crypto')
      .reduce(
        (sum, acc) =>
          sum +
          (accountsById.get(acc.id)?.displayedTotal ??
            convertCurrency(acc.balance, acc.currency, displayCurrency, usdToPhp)),
        0
      );

    const equitiesTotal = investmentAccounts
      .filter((a) => a.type === 'stocks')
      .reduce(
        (sum, acc) =>
          sum +
          (accountsById.get(acc.id)?.displayedTotal ??
            convertCurrency(acc.balance, acc.currency, displayCurrency, usdToPhp)),
        0
      );

    const total = cryptoTotal + equitiesTotal;
    const safeTotal = Math.max(0.01, total);

    return {
      total,
      cryptoTotal,
      equitiesTotal,
      cryptoPct: Math.round((cryptoTotal / safeTotal) * 100),
      equitiesPct: Math.max(0, 100 - Math.round((cryptoTotal / safeTotal) * 100)),
    };
  }, [investmentAccounts, accountsById, displayCurrency, usdToPhp]);

  const handleAddStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockSymbol.trim() || !stockShares || stockShares <= 0 || stockPrice === null) {
      toast.error('Enter a stock ticker, shares, and price.');
      return;
    }
    setSaving(true);
    try {
      await addStockHolding({
        symbol: stockSymbol.trim().toUpperCase(),
        market: stockMarket,
        shares: stockShares,
        price: Math.max(0, stockPrice),
        usdToPhp,
      });
      await setModuleHidden('stocks', false);
      toast.success(`Added ${stockSymbol.trim().toUpperCase()} to Stocks`);
      setStockSymbol('');
      setAddKind(null);
      onConsumedAutoOpen?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add stock');
    } finally {
      setSaving(false);
    }
  };

  const handleAddCrypto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coinSymbol.trim() || !coinAmount || coinAmount <= 0) {
      toast.error('Enter a coin symbol and quantity.');
      return;
    }
    setSaving(true);
    try {
      await addCryptoHolding({
        symbol: coinSymbol.trim().toUpperCase(),
        amount: coinAmount,
      });
      await setModuleHidden('crypto', false);
      toast.success(`Added ${coinSymbol.trim().toUpperCase()} to Crypto`);
      setCoinSymbol('');
      setAddKind(null);
      onConsumedAutoOpen?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add coin');
    } finally {
      setSaving(false);
    }
  };

  const marketItems = useMemo(
    () => [
      { value: 'US', label: 'US Equities (USD)' },
      { value: 'PSE', label: 'PSE Equities (PHP)' },
    ],
    []
  );

  const headingTitle =
    showStocksSection && showCryptoSection
      ? 'Investments & Web3'
      : showCryptoSection
        ? 'Crypto'
        : 'Stocks';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            {headingTitle}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            Track US and PSE equities, spot crypto wallets, cost basis, and live balances.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary" className="text-xs font-semibold tabular-nums">
            Valued in {displayCurrency}
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refreshCryptoPortfolioPrices(true)}
            className="rounded-lg gap-1.5 text-xs"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            <span>Sync Prices</span>
          </Button>
          <SdkButton
            type="button"
            onClick={() => {
              if (activeAddKind === 'stocks') {
                setAddKind(null);
                onConsumedAutoOpen?.();
              } else {
                setAddKind('stocks');
              }
            }}
            className="h-8 px-3 rounded-lg bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] text-xs font-semibold inline-flex items-center gap-1"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            <span>Add Stock</span>
          </SdkButton>
          <SdkButton
            type="button"
            onClick={() => {
              if (activeAddKind === 'crypto') {
                setAddKind(null);
                onConsumedAutoOpen?.();
              } else {
                setAddKind('crypto');
              }
            }}
            className="h-8 px-3 rounded-lg bg-[var(--text-primary)] text-[var(--bg-surface)] text-xs font-semibold inline-flex items-center gap-1"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            <span>Add Coin</span>
          </SdkButton>
        </div>
      </div>

      {activeAddKind === 'stocks' && (
        <form onSubmit={handleAddStock} className="apple-glass-card p-5 space-y-4">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Add Stock Holding
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Ticker Symbol
              </FieldLabel>
              <SdkInput
                value={stockSymbol}
                onValueChange={setStockSymbol}
                placeholder="e.g. VOO, AAPL, JFC"
                className="w-full h-9 px-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] uppercase"
                required
              />
            </Field>
            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Market
              </FieldLabel>
              <Select
                value={stockMarket}
                onValueChange={(v) => v && setStockMarket(v as 'US' | 'PSE')}
                items={marketItems}
              >
                <SelectTrigger className="w-full h-9 px-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {marketItems.map((m) => (
                    <SelectItem key={m.value} value={m.value}>
                      <SelectItemIndicator />
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Shares
              </FieldLabel>
              <NumberInput
                value={stockShares}
                onValueChange={setStockShares}
                min={0.0001}
                step={0.01}
                inputMode="decimal"
              >
                <NumberInputGroup className="w-full h-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] px-2.5">
                  <NumberInputControl className="w-full text-sm tabular-nums bg-transparent outline-none" />
                </NumberInputGroup>
              </NumberInput>
            </Field>
            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Price per Share ({stockMarket === 'US' ? 'USD' : 'PHP'})
              </FieldLabel>
              <NumberInput
                value={stockPrice}
                onValueChange={setStockPrice}
                min={0}
                step={0.01}
                inputMode="decimal"
              >
                <NumberInputGroup className="w-full h-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] px-2.5">
                  <NumberInputControl className="w-full text-sm tabular-nums bg-transparent outline-none" />
                </NumberInputGroup>
              </NumberInput>
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <SdkButton
              type="button"
              onClick={() => {
                setAddKind(null);
                onConsumedAutoOpen?.();
              }}
              className="h-8 px-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)]"
            >
              Cancel Stock
            </SdkButton>
            <SdkButton
              type="submit"
              disabled={saving}
              className="h-8 px-4 rounded-lg bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] text-xs font-semibold"
            >
              Save Stock Holding
            </SdkButton>
          </div>
        </form>
      )}

      {activeAddKind === 'crypto' && (
        <form onSubmit={handleAddCrypto} className="apple-glass-card p-5 space-y-4">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Add Crypto Holding
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Coin Symbol
              </FieldLabel>
              <SdkInput
                value={coinSymbol}
                onValueChange={setCoinSymbol}
                placeholder="e.g. BTC, ETH, SOL, USDT"
                className="w-full h-9 px-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] uppercase"
                required
              />
            </Field>
            <Field>
              <FieldLabel className="text-xs font-medium text-[var(--text-secondary)]">
                Quantity Held
              </FieldLabel>
              <NumberInput
                value={coinAmount}
                onValueChange={setCoinAmount}
                min={0.000001}
                step={0.01}
                inputMode="decimal"
              >
                <NumberInputGroup className="w-full h-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] px-2.5">
                  <NumberInputControl className="w-full text-sm tabular-nums bg-transparent outline-none" />
                </NumberInputGroup>
              </NumberInput>
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <SdkButton
              type="button"
              onClick={() => {
                setAddKind(null);
                onConsumedAutoOpen?.();
              }}
              className="h-8 px-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)]"
            >
              Cancel Coin
            </SdkButton>
            <SdkButton
              type="submit"
              disabled={saving}
              className="h-8 px-4 rounded-lg bg-[var(--text-primary)] text-[var(--bg-surface)] text-xs font-semibold"
            >
              Save Coin Holding
            </SdkButton>
          </div>
        </form>
      )}

      <div className="apple-glass-card p-6 space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-[var(--text-muted)]">
              Invested Holdings Total
            </div>
            <div className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums mt-1">
              {formatCurrency(breakdown.total, displayCurrency)}
            </div>
          </div>

          <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] text-xs font-medium tabular-nums">
            <TrendingUp className="size-3.5 text-[var(--brand-primary)]" aria-hidden="true" />
            <span>USD/PHP {usdToPhp.toFixed(2)}</span>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
            <span>Allocation</span>
            <span className="tabular-nums">
              {stockHoldings.length} Stocks · {cryptoHoldings.length} Crypto
            </span>
          </div>

          <div className="h-2.5 w-full rounded-full bg-[var(--surface-container)] overflow-hidden flex gap-0.5">
            {breakdown.equitiesTotal > 0 && (
              <div
                className="h-full bg-[var(--text-primary)]"
                style={{ width: `${breakdown.equitiesPct}%` }}
              />
            )}
            {breakdown.cryptoTotal > 0 && (
              <div
                className="h-full bg-[var(--brand-primary)]"
                style={{ width: `${breakdown.cryptoPct}%` }}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-5 pt-1 text-xs tabular-nums">
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-[var(--text-primary)]" />
              <span className="text-[var(--text-secondary)]">
                Stocks ({breakdown.equitiesPct}%):
              </span>
              <strong>
                {formatCurrency(breakdown.equitiesTotal, displayCurrency)}
              </strong>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-[var(--brand-primary)]" />
              <span className="text-[var(--text-secondary)]">
                Crypto ({breakdown.cryptoPct}%):
              </span>
              <strong>
                {formatCurrency(breakdown.cryptoTotal, displayCurrency)}
              </strong>
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {investmentAccounts.map((acc) => (
          <AccountCard
            key={acc.id}
            account={acc}
            pockets={pocketsByParent.get(acc.id) || []}
            valuation={accountsById.get(acc.id)}
            cryptoHoldings={cryptoHoldings}
            stockHoldings={stockHoldings}
            displayCurrency={displayCurrency}
            usdToPhp={usdToPhp}
            isSelected={selectedAccountId === acc.id}
            onSelectAccount={onSelectAccount}
          />
        ))}
      </div>
    </div>
  );
};
