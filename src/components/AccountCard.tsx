import React, { useMemo, useState } from 'react';
import { toast } from 'sonner';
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
  Users,
  Scale,
} from 'lucide-react';
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@ui-sdk/react/alert-dialog';
import { Button } from '@ui-sdk/react/button';
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from '@ui-sdk/react/collapsible';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
import {
  NumberInput,
  NumberInputControl,
  NumberInputGroup,
} from '@ui-sdk/react/number-input';
import {
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
} from '@ui-sdk/react/progress';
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
  type StockHolding,
  type CurrencyCode,
} from '../db';
import { getBaseAccountId } from '../domain/ownership';
import { movePocketFunds, reconcileAccountBalance } from '../domain/ledger';
import { type AccountValuation } from '../domain/portfolio';
import {
  updateAccountSpendable,
  toggleAccountShared,
  toggleAccountAutoHoldings,
  createPocket,
  closePocketAndRefund,
  addCryptoHolding,
  removeCryptoHolding,
  addStockHolding,
  updateStockHoldingPrice,
  removeStockHolding,
} from '../domain/accounts';
import {
  isAccountOwnedByPartner,
  resolvePartnerAccountOwnerLabel,
  useHousehold,
} from '../hooks/useHousehold';
import { convertCurrency } from '../services/fx';
import { refreshCryptoPortfolioPrices } from '../services/crypto';
import { cn, formatCurrency } from '../lib/utils';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';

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
  { badgeBg: string; accentHex: string; shortCode: string }
> = {
  gotyme: {
    badgeBg: 'bg-teal-500/15 text-teal-700 dark:text-teal-300',
    accentHex: '#0D9488',
    shortCode: 'GT',
  },
  maya: {
    badgeBg: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    accentHex: '#059669',
    shortCode: 'MY',
  },
  gcash: {
    badgeBg: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
    accentHex: '#0284C7',
    shortCode: 'GC',
  },
  seabank: {
    badgeBg: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
    accentHex: '#EA580C',
    shortCode: 'SB',
  },
  bpi: {
    badgeBg: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
    accentHex: '#DC2626',
    shortCode: 'BPI',
  },
  unionbank: {
    badgeBg: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    accentHex: '#D97706',
    shortCode: 'UB',
  },
  cash: {
    badgeBg: 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
    accentHex: '#475569',
    shortCode: 'PHP',
  },
  crypto: {
    badgeBg: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    accentHex: '#D97706',
    shortCode: 'CRY',
  },
  stocks: {
    badgeBg: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    accentHex: '#059669',
    shortCode: 'EQ',
  },
};

const MARKET_ITEMS: { value: 'PSE' | 'US'; label: string }[] = [
  { value: 'PSE', label: 'PSE (₱)' },
  { value: 'US', label: 'US ($)' },
];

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
  const [balanceInput, setBalanceInput] = useState<number | null>(account.balance);
  const [reconcileOpen, setReconcileOpen] = useState(false);
  const [reconcileTargetInput, setReconcileTargetInput] = useState<number | null>(
    account.balance
  );
  const [reconcileNote, setReconcileNote] = useState('Balance Reconciliation');

  const [addingPocket, setAddingPocket] = useState(false);
  const [pocketName, setPocketName] = useState('');
  const [pocketBalance, setPocketBalance] = useState<number | null>(0);
  const [pocketTarget, setPocketTarget] = useState<number | null>(null);

  const [fundingPocketId, setFundingPocketId] = useState<string | null>(null);
  const [fundAmount, setFundAmount] = useState<number | null>(null);

  const [addingCrypto, setAddingCrypto] = useState(false);
  const [cryptoSymbol, setCryptoSymbol] = useState('');
  const [cryptoAmount, setCryptoAmount] = useState<number | null>(null);
  const [refreshingCrypto, setRefreshingCrypto] = useState(false);

  const [addingStock, setAddingStock] = useState(false);
  const [stockSymbol, setStockSymbol] = useState('');
  const [stockName, setStockName] = useState('');
  const [stockMarket, setStockMarket] = useState<'PSE' | 'US'>('PSE');
  const [stockShares, setStockShares] = useState<number | null>(null);
  const [stockPrice, setStockPrice] = useState<number | null>(null);
  const [stockPriceEdits, setStockPriceEdits] = useState<Record<string, number | null>>({});

  const household = useHousehold();
  const isPartnerAccount = isAccountOwnedByPartner(account, household);
  const ownerLabel = resolvePartnerAccountOwnerLabel(
    account,
    household.partnerName
  );
  const baseAccountId = getBaseAccountId(account.id);
  const brand = BRAND_STYLE_MAP[baseAccountId] || BRAND_STYLE_MAP.cash;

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

  const marketItems = useMemo(() => MARKET_ITEMS, []);

  const handleSaveBalance = async (e: React.FormEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const parsed = balanceInput;
    if (parsed !== null && Number.isFinite(parsed) && parsed >= 0) {
      await updateAccountSpendable(
        account.id,
        parsed,
        account.type === 'crypto' || account.type === 'stocks'
      );
    }
    setEditingBalance(false);
  };

  const handleConfirmReconcile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reconcileTargetInput === null || !Number.isFinite(reconcileTargetInput)) {
      return;
    }
    try {
      const tx = await reconcileAccountBalance({
        accountId: account.id,
        actualBalance: reconcileTargetInput,
        note: reconcileNote,
      });
      setReconcileOpen(false);
      if (!tx) {
        toast.info(`${account.name} already matches that balance.`);
      } else {
        const diff = tx.type === 'income' ? tx.amount : -tx.amount;
        toast.success(
          `Reconciled ${account.name} (${formatCurrency(diff, account.currency, {
            showSign: true,
          })})`
        );
      }
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Could not reconcile account'
      );
    }
  };

  const handleToggleAutoHoldings = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await toggleAccountAutoHoldings(account, usdToPhp);
  };

  const handleToggleShared = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isPartnerAccount) return;
    await toggleAccountShared(account.id);
  };

  const handleCreatePocket = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!pocketName.trim()) return;
    const initBal = pocketBalance ?? 0;
    const targetVal = pocketTarget && pocketTarget > 0 ? pocketTarget : undefined;

    try {
      await createPocket(account, {
        name: pocketName,
        initialBalance: initBal,
        targetAmount: targetVal,
      });

      setPocketName('');
      setPocketBalance(0);
      setPocketTarget(null);
      setAddingPocket(false);
      setExpanded(true);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Could not create savings pocket'
      );
    }
  };

  const handleMoveToPocket = async (e: React.FormEvent, pocket: Account) => {
    e.preventDefault();
    e.stopPropagation();
    const amt = fundAmount;
    if (amt === null || !Number.isFinite(amt) || amt <= 0) return;

    try {
      await movePocketFunds({
        parentAccountId: account.id,
        pocketId: pocket.id,
        amount: amt,
        direction: 'to_pocket',
      });

      setFundAmount(null);
      setFundingPocketId(null);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'Could not transfer to pocket'
      );
    }
  };

  const handleAddCryptoHolding = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const sym = cryptoSymbol.trim().toUpperCase();
    const amt = cryptoAmount;
    if (!sym || amt === null || !Number.isFinite(amt) || amt <= 0) return;

    setRefreshingCrypto(true);
    await addCryptoHolding({ symbol: sym, amount: amt });

    setCryptoSymbol('');
    setCryptoAmount(null);
    setAddingCrypto(false);
    setRefreshingCrypto(false);
  };

  const handleRefreshCrypto = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setRefreshingCrypto(true);
    await refreshCryptoPortfolioPrices(true);
    setRefreshingCrypto(false);
  };

  const handleAddStockHolding = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const sym = stockSymbol.trim().toUpperCase();
    const shares = stockShares;
    const price = stockPrice;
    if (
      !sym ||
      shares === null ||
      !Number.isFinite(shares) ||
      shares <= 0 ||
      price === null ||
      !Number.isFinite(price)
    ) {
      return;
    }

    await addStockHolding({
      symbol: sym,
      name: stockName.trim() || undefined,
      market: stockMarket,
      shares,
      price,
      usdToPhp,
    });

    setStockSymbol('');
    setStockName('');
    setStockShares(null);
    setStockPrice(null);
    setAddingStock(false);
  };

  const renderBrandIcon = () => {
    if (account.logoUrl && !logoFailed) {
      return (
        <div className="relative size-10 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center overflow-hidden shrink-0">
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
        <div className={cn('size-10 rounded-xl flex items-center justify-center shrink-0', brand.badgeBg)}>
          <Banknote className="size-5" />
        </div>
      );
    }
    if (account.type === 'crypto') {
      return (
        <div className={cn('size-10 rounded-xl flex items-center justify-center shrink-0', brand.badgeBg)}>
          <Coins className="size-5" />
        </div>
      );
    }
    if (account.type === 'stocks') {
      return (
        <div className={cn('size-10 rounded-xl flex items-center justify-center shrink-0', brand.badgeBg)}>
          <TrendingUp className="size-5" />
        </div>
      );
    }

    return (
      <div
        className={cn(
          'size-10 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 border border-[var(--border-subtle)]',
          brand.badgeBg
        )}
      >
        {brand.shortCode}
      </div>
    );
  };

  const canHavePockets = account.type === 'bank' || account.type === 'wallet';
  const hasHoldingsDrawer = account.type === 'crypto' || account.type === 'stocks';

  const cardInner = (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          {renderBrandIcon()}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h3 className="font-semibold text-sm text-[var(--text-primary)] truncate">
                {account.name}
              </h3>
              {(account.isShared || isPartnerAccount) && (
                <span
                  className="text-xs font-medium px-2 py-0.5 rounded-full bg-sky-500/12 text-sky-700 dark:text-sky-300 border border-sky-500/25 flex items-center gap-1 shrink-0"
                  title={
                    isPartnerAccount
                      ? `Shared by ${account.ownerEmail || ownerLabel}`
                      : `Shared with ${account.sharedWithPartner || 'Partner'}`
                  }
                >
                  <Users className="size-3" />
                  <span>{isPartnerAccount ? `Shared by ${ownerLabel}` : 'Shared'}</span>
                </span>
              )}
              {pockets.length > 0 && (
                <span
                  className="text-xs font-medium px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)] tabular-nums shrink-0"
                  title={`${pockets.length} nested savings pocket(s)`}
                >
                  {pockets.length} {pockets.length === 1 ? 'Pocket' : 'Pockets'}
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--text-muted)] capitalize mt-0.5">
              {account.type === 'stocks'
                ? 'GoTrade & PSE Equities'
                : account.type === 'crypto'
                ? 'Binance / Cold Storage'
                : account.type}
            </p>
          </div>
        </div>

        <div
          className="flex items-center gap-1.5 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          {!isPartnerAccount && (
            <Button
              type="button"
              aria-label={`Toggle partner sharing for ${account.name}`}
              aria-pressed={!!account.isShared}
              onClick={handleToggleShared}
              className={cn(
                'size-8 rounded-lg flex items-center justify-center border',
                account.isShared
                  ? 'bg-[var(--brand-tint)] text-[var(--brand-primary)] border-[var(--brand-primary)]/30'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--text-primary)] border-[var(--border-subtle)]'
              )}
              title={
                account.isShared
                  ? 'Shared with Partner (tap to make personal)'
                  : 'Personal account (tap to share with partner)'
              }
            >
              <Users className="size-4" aria-hidden="true" />
            </Button>
          )}

          {!isPartnerAccount && (
            <Button
              type="button"
              aria-label={`Reconcile ${account.name} balance`}
              onClick={(e) => {
                e.stopPropagation();
                setReconcileTargetInput(account.balance);
                setReconcileNote('Balance Reconciliation');
                setReconcileOpen(true);
              }}
              className="size-8 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--brand-primary-hover)]"
              title="Reconcile balance to match statement"
            >
              <Scale className="size-4" aria-hidden="true" />
            </Button>
          )}

          <Button
            type="button"
            aria-label={`Edit ${account.name} balance`}
            onClick={(e) => {
              e.stopPropagation();
              setBalanceInput(account.balance);
              setEditingBalance(true);
            }}
            className="size-8 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            title="Edit spendable balance"
          >
            <Pencil className="size-4" aria-hidden="true" />
          </Button>

          {(canHavePockets || hasHoldingsDrawer) && (
            <CollapsibleTrigger
              aria-label={`Toggle ${account.name} details`}
              onClick={(e) => e.stopPropagation()}
              className="size-8 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              {expanded ? (
                <ChevronUp className="size-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="size-4" aria-hidden="true" />
              )}
            </CollapsibleTrigger>
          )}
        </div>
      </div>

      <div className="mt-4">
        {editingBalance ? (
          <form
            onSubmit={handleSaveBalance}
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-2"
          >
            <Field className="flex-1">
              <FieldLabel className="sr-only">
                {account.name} spendable balance
              </FieldLabel>
              <NumberInput
                value={balanceInput}
                onValueChange={(v) => setBalanceInput(v)}
                min={0}
                step={0.01}
              >
                <NumberInputGroup className="bg-[var(--bg-base)] border border-[var(--border-subtle)] rounded-lg">
                  <NumberInputControl
                    placeholder="Spendable balance"
                    className="w-full text-sm font-semibold text-[var(--text-primary)] tabular-nums"
                  />
                </NumberInputGroup>
              </NumberInput>
            </Field>
            <Button
              type="submit"
              aria-label={`Save ${account.name} balance`}
              className="size-8 rounded-lg bg-[var(--income-emerald-tint)] border border-[var(--income-emerald)]/35 flex items-center justify-center text-[var(--income-emerald)]"
            >
              <Check className="size-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              aria-label={`Cancel ${account.name} balance edit`}
              onClick={() => setEditingBalance(false)}
              className="size-8 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)]"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </form>
        ) : (
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-title-2 font-bold tabular-nums text-[var(--text-primary)]">
                {formatCurrency(totalDisplayedBalance, displayCurrency)}
              </span>
              {account.currency !== displayCurrency && (
                <span className="font-footnote text-[var(--text-muted)] tabular-nums">
                  {formatCurrency(totalNativeBalance, account.currency)}
                </span>
              )}
            </div>

            {pockets.length > 0 && (
              <div className="mt-1.5 flex items-center justify-between text-xs text-[var(--text-secondary)] tabular-nums">
                <span>
                  Spendable: {formatCurrency(spendableDisplayed, displayCurrency)}
                </span>
                <span className="font-medium text-[var(--brand-primary)]">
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

      {(canHavePockets || hasHoldingsDrawer) && (
        <CollapsiblePanel
          onClick={(e) => e.stopPropagation()}
          className="mt-4 pt-3.5 border-t border-[var(--border-subtle)] space-y-2.5"
        >
          {canHavePockets && (
            <>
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
                    className="rounded-xl bg-[var(--bg-base)] border border-[var(--border-subtle)] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Target
                          className="size-3.5 shrink-0"
                          style={{ color: brand.accentHex }}
                        />
                        <span className="font-medium text-[var(--text-primary)] truncate">
                          {pocket.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                          {formatCurrency(pocketDisp, displayCurrency)}
                        </span>
                        <Button
                          type="button"
                          onClick={() =>
                            setFundingPocketId(
                              fundingPocketId === pocket.id ? null : pocket.id
                            )
                          }
                          className="btn-auto h-auto px-2 py-0.5 rounded bg-[var(--bg-elevated)] hover:bg-[var(--brand-tint)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] flex items-center gap-1"
                          title="Move funds from spendable to pocket"
                        >
                          <ArrowRightLeft className="size-3" aria-hidden="true" />
                          <span>Move</span>
                          <span className="sr-only"> funds to {pocket.name}</span>
                        </Button>

                        <AlertDialog>
                          <AlertDialogTrigger
                            aria-label={`Close ${pocket.name} pocket`}
                            className="text-[var(--text-muted)] hover:text-[var(--debt-rose)] p-1 rounded-md bg-transparent border-0"
                            title="Remove pocket and return balance to spendable"
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </AlertDialogTrigger>
                          <AlertDialogBackdrop />
                          <AlertDialogContent className="p-5 max-w-sm">
                            <AlertDialogTitle>Close {pocket.name}?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Returns {formatCurrency(pocketDisp, displayCurrency)} back to {account.name} spendable balance.
                            </AlertDialogDescription>
                            <div className="mt-4 flex justify-end gap-2">
                              <AlertDialogClose className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)]">
                                Cancel
                              </AlertDialogClose>
                              <AlertDialogClose
                                value="confirm"
                                data-agent-confirm={`Closes ${pocket.name} pocket and returns balance to ${account.name}`}
                                action={() => closePocketAndRefund(account.id, pocket)}
                                className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--debt-rose)] text-white text-xs font-semibold border-0"
                              >
                                Confirm pocket closure
                              </AlertDialogClose>
                            </div>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Progress value={pct} max={100}>
                        <ProgressLabel className="sr-only">
                          {pocket.name} goal progress
                        </ProgressLabel>
                        <ProgressTrack className="h-2 rounded-full bg-[var(--bg-elevated)]">
                          <ProgressIndicator
                            className="rounded-full"
                            style={{ backgroundColor: brand.accentHex }}
                          />
                        </ProgressTrack>
                      </Progress>
                      <div className="flex items-center justify-between text-xs text-[var(--text-muted)] tabular-nums">
                        <span>{pct}% of goal</span>
                        <span>Goal: {formatCurrency(targetDisp, displayCurrency)}</span>
                      </div>
                    </div>

                    {fundingPocketId === pocket.id && (
                      <form
                        onSubmit={(e) => handleMoveToPocket(e, pocket)}
                        className="mt-2 pt-2 border-t border-[var(--border-subtle)] flex items-center gap-2"
                      >
                        <Field className="flex-1">
                          <FieldLabel className="sr-only">
                            Amount to transfer to {pocket.name}
                          </FieldLabel>
                          <NumberInput
                            value={fundAmount}
                            onValueChange={(v) => setFundAmount(v)}
                            min={0}
                            step={0.01}
                          >
                            <NumberInputGroup className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg">
                              <NumberInputControl
                                placeholder={`Amount (${account.currency})`}
                                className="w-full text-xs text-[var(--text-primary)] tabular-nums"
                              />
                            </NumberInputGroup>
                          </NumberInput>
                        </Field>
                        <Button
                          type="submit"
                          className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] text-xs font-semibold border-0 shrink-0"
                        >
                          <span>Transfer</span>
                          <span className="sr-only"> to {pocket.name}</span>
                        </Button>
                      </form>
                    )}
                  </div>
                );
              })}

              {addingPocket ? (
                <form
                  onSubmit={handleCreatePocket}
                  className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-3 space-y-2.5"
                >
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    New Savings Pocket in {account.name}
                  </div>
                  <Field>
                    <FieldLabel className="text-xs text-[var(--text-muted)]">
                      Pocket name in {account.name}
                    </FieldLabel>
                    <Input
                      type="text"
                      value={pocketName}
                      onValueChange={setPocketName}
                      placeholder="Pocket name (e.g. Travel Stash)"
                      className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
                    />
                  </Field>
                  <div className="grid grid-cols-2 gap-2">
                    <Field>
                      <FieldLabel className="text-xs text-[var(--text-muted)]">
                        Initial pocket balance
                      </FieldLabel>
                      <NumberInput
                        value={pocketBalance}
                        onValueChange={(v) => setPocketBalance(v)}
                        min={0}
                        step={0.01}
                      >
                        <NumberInputGroup className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg">
                          <NumberInputControl
                            placeholder="0"
                            className="w-full text-xs text-[var(--text-primary)] tabular-nums"
                          />
                        </NumberInputGroup>
                      </NumberInput>
                    </Field>
                    <Field>
                      <FieldLabel className="text-xs text-[var(--text-muted)]">
                        Pocket target goal
                      </FieldLabel>
                      <NumberInput
                        value={pocketTarget}
                        onValueChange={(v) => setPocketTarget(v)}
                        min={0}
                        step={0.01}
                      >
                        <NumberInputGroup className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg">
                          <NumberInputControl
                            placeholder="50000"
                            className="w-full text-xs text-[var(--text-primary)] tabular-nums"
                          />
                        </NumberInputGroup>
                      </NumberInput>
                    </Field>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      type="button"
                      onClick={() => setAddingPocket(false)}
                      className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]"
                    >
                      <span>Cancel pocket</span>
                    </Button>
                    <Button
                      type="submit"
                      className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] text-xs font-semibold border-0"
                    >
                      <span>Save Pocket</span>
                    </Button>
                  </div>
                </form>
              ) : (
                <Button
                  type="button"
                  onClick={() => setAddingPocket(true)}
                  className="btn-auto h-auto w-full py-2 rounded-xl border border-dashed border-[var(--border-subtle)] hover:border-[var(--brand-primary)] bg-transparent text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center gap-1.5"
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  <span>Add Savings Pocket</span>
                  <span className="sr-only"> in {account.name}</span>
                </Button>
              )}
            </>
          )}

          {account.type === 'crypto' && (
            <>
              <div className="flex items-center justify-between gap-2">
                <Button
                  type="button"
                  onClick={handleToggleAutoHoldings}
                  className="btn-auto h-auto text-xs font-medium px-2.5 py-1 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--warning-amber)] flex items-center gap-1"
                >
                  <Sparkles className="size-3" aria-hidden="true" />
                  <span>
                    {account.autoCalculateFromHoldings !== false
                      ? 'Auto-sum from live Binance feed'
                      : 'Manual balance override active'}
                  </span>
                </Button>
                <Button
                  type="button"
                  onClick={handleRefreshCrypto}
                  className="btn-auto h-auto px-2 py-1 rounded-md bg-transparent border-0 text-xs font-medium text-[var(--brand-primary)] hover:underline flex items-center gap-1"
                >
                  <RefreshCw
                    className={cn('size-3.5', refreshingCrypto && 'animate-spin')}
                    aria-hidden="true"
                  />
                  <span>Sync crypto</span>
                </Button>
              </div>

              <div className="space-y-2">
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
                      className="flex items-center justify-between rounded-xl bg-[var(--bg-base)] border border-[var(--border-subtle)] px-3 py-2 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                          <span>{h.symbol}</span>
                          <span className="text-xs font-normal text-[var(--text-muted)] tabular-nums">
                            {h.amount} {h.symbol}
                          </span>
                        </div>
                        <div className="text-xs text-[var(--text-muted)] tabular-nums">
                          Live: ${h.lastPriceUsd.toLocaleString('en-US', { maximumFractionDigits: 2 })} USDT
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[var(--warning-amber)] tabular-nums">
                          {formatCurrency(valDisp, displayCurrency)}
                        </span>
                        <AlertDialog>
                          <AlertDialogTrigger
                            aria-label={`Remove ${h.symbol} token`}
                            className="text-[var(--text-muted)] hover:text-[var(--debt-rose)] p-1 rounded-md bg-transparent border-0"
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </AlertDialogTrigger>
                          <AlertDialogBackdrop />
                          <AlertDialogContent className="p-5 max-w-sm">
                            <AlertDialogTitle>Remove {h.symbol}?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Deletes {h.amount} {h.symbol} from your tracked holdings.
                            </AlertDialogDescription>
                            <div className="mt-4 flex justify-end gap-2">
                              <AlertDialogClose className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)]">
                                Cancel
                              </AlertDialogClose>
                              <AlertDialogClose
                                value="confirm"
                                data-agent-confirm={`Deletes ${h.symbol} crypto holding`}
                                action={() => removeCryptoHolding(h.id)}
                                className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--debt-rose)] text-white text-xs font-semibold border-0"
                              >
                                Confirm token removal
                              </AlertDialogClose>
                            </div>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>
                  );
                })}
              </div>

              {addingCrypto ? (
                <form
                  onSubmit={handleAddCryptoHolding}
                  className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-3 space-y-2.5"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <Field>
                      <FieldLabel className="text-xs text-[var(--text-muted)]">
                        Token symbol
                      </FieldLabel>
                      <Input
                        type="text"
                        value={cryptoSymbol}
                        onValueChange={setCryptoSymbol}
                        placeholder="BTC, SOL"
                        className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] uppercase"
                      />
                    </Field>
                    <Field>
                      <FieldLabel className="text-xs text-[var(--text-muted)]">
                        Token units held
                      </FieldLabel>
                      <NumberInput
                        value={cryptoAmount}
                        onValueChange={(v) => setCryptoAmount(v)}
                        min={0}
                        step={0.0001}
                      >
                        <NumberInputGroup className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg">
                          <NumberInputControl
                            placeholder="0.5"
                            className="w-full text-xs text-[var(--text-primary)] tabular-nums"
                          />
                        </NumberInputGroup>
                      </NumberInput>
                    </Field>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      onClick={() => setAddingCrypto(false)}
                      className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]"
                    >
                      <span>Cancel token</span>
                    </Button>
                    <Button
                      type="submit"
                      disabled={refreshingCrypto}
                      className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] font-semibold text-xs border-0"
                    >
                      <span>{refreshingCrypto ? 'Fetching...' : 'Add Token'}</span>
                    </Button>
                  </div>
                </form>
              ) : (
                <Button
                  type="button"
                  onClick={() => setAddingCrypto(true)}
                  className="btn-auto h-auto w-full py-2 rounded-xl border border-dashed border-[var(--border-subtle)] hover:border-[var(--brand-primary)] bg-transparent text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center gap-1.5"
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  <span>Add Crypto Token</span>
                </Button>
              )}
            </>
          )}

          {account.type === 'stocks' && (
            <>
              <div className="flex items-center justify-between">
                <Button
                  type="button"
                  onClick={handleToggleAutoHoldings}
                  className="btn-auto h-auto text-xs font-medium px-2.5 py-1 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--income-emerald)] flex items-center gap-1"
                >
                  <Sparkles className="size-3" aria-hidden="true" />
                  <span>
                    {account.autoCalculateFromHoldings !== false
                      ? 'Auto-sum from Stock Positions'
                      : 'Manual balance override active'}
                  </span>
                </Button>
              </div>

              <div className="space-y-2">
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
                      className="rounded-xl bg-[var(--bg-base)] border border-[var(--border-subtle)] px-3 py-2 text-xs flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                          <span>{s.symbol}</span>
                          <span className="text-xs px-1.5 py-0.5 rounded bg-[var(--income-emerald-tint)] text-[var(--income-emerald)]">
                            {s.market}
                          </span>
                          <span className="text-xs font-normal text-[var(--text-muted)] tabular-nums">
                            {s.shares} sh
                          </span>
                        </div>
                        <Field className="flex-row! items-center gap-1.5">
                          <FieldLabel className="text-xs text-[var(--text-muted)] whitespace-nowrap">
                            {s.symbol} price ({s.currency})
                          </FieldLabel>
                          <NumberInput
                            value={stockPriceEdits[s.id] ?? s.currentPrice}
                            onValueChange={(next) => {
                              setStockPriceEdits((prev) => ({
                                ...prev,
                                [s.id]: next,
                              }));
                              if (
                                next !== null &&
                                Number.isFinite(next) &&
                                next > 0
                              ) {
                                void updateStockHoldingPrice(s.id, next, usdToPhp);
                              }
                            }}
                            min={0}
                            step={0.01}
                          >
                            <NumberInputGroup className="w-24 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-md">
                              <NumberInputControl
                                className="w-full text-xs text-[var(--text-primary)] tabular-nums"
                                title="Update market price per share"
                              />
                            </NumberInputGroup>
                          </NumberInput>
                        </Field>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-semibold text-[var(--income-emerald)] tabular-nums">
                          {formatCurrency(dispVal, displayCurrency)}
                        </span>
                        <AlertDialog>
                          <AlertDialogTrigger
                            aria-label={`Remove ${s.symbol} stock`}
                            className="text-[var(--text-muted)] hover:text-[var(--debt-rose)] p-1 rounded-md bg-transparent border-0"
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </AlertDialogTrigger>
                          <AlertDialogBackdrop />
                          <AlertDialogContent className="p-5 max-w-sm">
                            <AlertDialogTitle>Remove {s.symbol}?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Deletes {s.symbol} ({s.shares} shares) from your equities list.
                            </AlertDialogDescription>
                            <div className="mt-4 flex justify-end gap-2">
                              <AlertDialogClose className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)]">
                                Cancel
                              </AlertDialogClose>
                              <AlertDialogClose
                                value="confirm"
                                data-agent-confirm={`Deletes ${s.symbol} equity holding`}
                                action={() => removeStockHolding(s.id, usdToPhp)}
                                className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--debt-rose)] text-white text-xs font-semibold border-0"
                              >
                                Confirm equity removal
                              </AlertDialogClose>
                            </div>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>
                  );
                })}
              </div>

              {addingStock ? (
                <form
                  onSubmit={handleAddStockHolding}
                  className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-3 space-y-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <Field>
                      <FieldLabel className="text-xs text-[var(--text-muted)]">
                        Equity ticker
                      </FieldLabel>
                      <Input
                        type="text"
                        value={stockSymbol}
                        onValueChange={setStockSymbol}
                        placeholder="BDO / VOO"
                        className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] uppercase"
                      />
                    </Field>
                    <Field>
                      <FieldLabel className="text-xs text-[var(--text-muted)]">
                        Equity market
                      </FieldLabel>
                      <Select
                        value={stockMarket}
                        onValueChange={(v) =>
                          v && setStockMarket(v as 'PSE' | 'US')
                        }
                        items={marketItems}
                      >
                        <SelectTrigger className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]">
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
                      <FieldLabel className="text-xs text-[var(--text-muted)]">
                        Share quantity
                      </FieldLabel>
                      <NumberInput
                        value={stockShares}
                        onValueChange={(v) => setStockShares(v)}
                        min={0}
                        step={0.01}
                      >
                        <NumberInputGroup className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg">
                          <NumberInputControl
                            placeholder="10"
                            className="w-full text-xs text-[var(--text-primary)] tabular-nums"
                          />
                        </NumberInputGroup>
                      </NumberInput>
                    </Field>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Field>
                      <FieldLabel className="text-xs text-[var(--text-muted)]">
                        Company or ETF name
                      </FieldLabel>
                      <Input
                        type="text"
                        value={stockName}
                        onValueChange={setStockName}
                        placeholder="Company / ETF name"
                        className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
                      />
                    </Field>
                    <Field>
                      <FieldLabel className="text-xs text-[var(--text-muted)]">
                        Entry share price ({stockMarket === 'US' ? '$' : '₱'})
                      </FieldLabel>
                      <NumberInput
                        value={stockPrice}
                        onValueChange={(v) => setStockPrice(v)}
                        min={0}
                        step={0.01}
                      >
                        <NumberInputGroup className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg">
                          <NumberInputControl
                            placeholder="140"
                            className="w-full text-xs text-[var(--text-primary)] tabular-nums"
                          />
                        </NumberInputGroup>
                      </NumberInput>
                    </Field>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      onClick={() => setAddingStock(false)}
                      className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]"
                    >
                      <span>Cancel equity</span>
                    </Button>
                    <Button
                      type="submit"
                      className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] font-semibold text-xs border-0"
                    >
                      <span>Add Equity</span>
                    </Button>
                  </div>
                </form>
              ) : (
                <Button
                  type="button"
                  onClick={() => setAddingStock(true)}
                  className="btn-auto h-auto w-full py-2 rounded-xl border border-dashed border-[var(--border-subtle)] hover:border-[var(--brand-primary)] bg-transparent text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center gap-1.5"
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  <span>Add PSE / GoTrade Equity</span>
                </Button>
              )}
            </>
          )}
        </CollapsiblePanel>
      )}
    </>
  );

  const rootClasses = cn(
    'relative rounded-2xl bg-[var(--bg-surface)] p-4.5 text-[var(--text-primary)] border border-[var(--border-subtle)] transition-colors duration-150 select-none',
    onSelectAccount && 'cursor-pointer hover:border-[var(--brand-primary)]/50',
    isSelected && 'ring-2 ring-[var(--brand-primary)] border-[var(--brand-primary)]',
    compact ? 'snap-start min-w-[260px] sm:min-w-[290px]' : 'w-full'
  );

  const reconcileDialog = (
    <Dialog open={reconcileOpen} onOpenChange={setReconcileOpen}>
      <DialogContent className="sm:max-w-sm rounded-2xl bg-card border-border">
        <DialogHeader>
          <DialogTitle>Reconcile {account.name}</DialogTitle>
          <DialogDescription>
            Enter the exact current balance from your {account.name} app or
            statement to record a balancing adjustment.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleConfirmReconcile} className="space-y-4">
          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[var(--bg-elevated)] text-xs">
            <span className="text-[var(--text-muted)]">Current stakd balance</span>
            <span className="font-bold tabular-nums text-[var(--text-primary)]">
              {formatCurrency(account.balance, account.currency)}
            </span>
          </div>

          <Field>
            <FieldLabel className="text-xs font-semibold text-[var(--text-primary)]">
              Actual statement balance for {account.name}
            </FieldLabel>
            <NumberInput
              value={reconcileTargetInput}
              onValueChange={(v) => setReconcileTargetInput(v)}
              step={0.01}
            >
              <NumberInputGroup className="h-11 px-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] items-center gap-2">
                <NumberInputControl
                  inputMode="decimal"
                  placeholder="0.00"
                  className="w-full text-base font-bold tabular-nums bg-transparent border-0"
                />
              </NumberInputGroup>
            </NumberInput>
          </Field>

          <div className="space-y-1.5">
            <label
              htmlFor={`reconcile-note-${account.id}`}
              className="text-xs font-semibold text-[var(--text-primary)] block"
            >
              Adjustment note
            </label>
            <Input
              id={`reconcile-note-${account.id}`}
              type="text"
              value={reconcileNote}
              onValueChange={setReconcileNote}
              placeholder="Balance Reconciliation"
              className="w-full h-9 px-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs"
            />
          </div>

          {reconcileTargetInput !== null &&
            Number.isFinite(reconcileTargetInput) && (
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[var(--brand-tint)] border border-[var(--brand-primary)]/20 text-xs">
                <span className="text-[var(--text-muted)]">Adjustment entry</span>
                <span
                  className={cn(
                    'font-bold tabular-nums',
                    reconcileTargetInput - account.balance > 0
                      ? 'text-[var(--income-emerald)]'
                      : reconcileTargetInput - account.balance < 0
                        ? 'text-[var(--debt-rose)]'
                        : 'text-[var(--text-muted)]'
                  )}
                >
                  {formatCurrency(
                    reconcileTargetInput - account.balance,
                    account.currency,
                    { showSign: true }
                  )}
                </span>
              </div>
            )}

          <DialogFooter>
            <Button
              type="button"
              onClick={() => setReconcileOpen(false)}
              className="btn-auto h-9 px-4 rounded-xl bg-transparent border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                reconcileTargetInput === null ||
                !Number.isFinite(reconcileTargetInput)
              }
              className="btn-auto h-9 px-4 rounded-xl bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] text-xs font-semibold border-0"
            >
              Apply Reconciliation
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );

  if (canHavePockets || hasHoldingsDrawer) {
    return (
      <>
        <Collapsible
          open={expanded}
          onOpenChange={(next) => setExpanded(next)}
          onClick={() => onSelectAccount?.(account.id)}
          className={rootClasses}
        >
          {cardInner}
        </Collapsible>
        {reconcileDialog}
      </>
    );
  }

  return (
    <>
      <div onClick={() => onSelectAccount?.(account.id)} className={rootClasses}>
        {cardInner}
      </div>
      {reconcileDialog}
    </>
  );
};
