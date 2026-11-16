import { db, type Account, type CryptoHolding, type StockHolding } from '../db';
import {
  fetchBinancePriceUsd,
  syncCryptoAccountTotal,
  syncStockAccountTotal,
} from '../services/crypto';
import {
  isPartnerOwnedId,
  queuePendingRemoteDelete,
  scheduleBackgroundAutoSync,
} from '../services/sync';

export interface CreatePocketParams {
  name: string;
  initialBalance?: number;
  targetAmount?: number;
}

export interface AddCryptoHoldingParams {
  symbol: string;
  amount: number;
}

export interface AddStockHoldingParams {
  symbol: string;
  name?: string;
  market: 'US' | 'PSE';
  shares: number;
  price: number;
  usdToPhp: number;
}

/**
 * Deep Account Management Module:
 * Enforces account balance mutations, pocket lifecycle invariants (atomic refund on close),
 * and live asset holdings synchronisation.
 */

/**
 * Updates an account's spendable balance, disabling auto-calculation from holdings
 * if manual override is requested for crypto/stock accounts.
 */
export async function updateAccountSpendable(
  accountId: string,
  newBalance: number,
  isHoldingsAccount = false
): Promise<void> {
  if (!Number.isFinite(newBalance) || newBalance < 0) {
    throw new Error(`Invalid spendable balance: ${newBalance}`);
  }

  const rounded = Math.round(newBalance * 100) / 100;

  await db.accounts.update(accountId, {
    balance: rounded,
    ...(isHoldingsAccount ? { autoCalculateFromHoldings: false } : {}),
  });
  scheduleBackgroundAutoSync();
}

/**
 * Toggles whether an account (and its nested pockets) is shared with a partner.
 */
export async function toggleAccountShared(
  accountId: string,
  partnerLabel?: string
): Promise<boolean> {
  const account = await db.accounts.get(accountId);
  if (!account) {
    throw new Error(`Account not found: ${accountId}`);
  }
  if (isPartnerOwnedId(accountId)) {
    return Boolean(account.isShared);
  }

  const nextShared = !account.isShared;
  const resolvedPartner = partnerLabel?.trim() || account.sharedWithPartner || 'Partner';

  await db.transaction('rw', [db.accounts], async () => {
    await db.accounts.update(accountId, {
      isShared: nextShared,
      sharedWithPartner: nextShared ? resolvedPartner : undefined,
    });
    await db.accounts
      .where('parentAccountId')
      .equals(accountId)
      .modify({
        isShared: nextShared,
        sharedWithPartner: nextShared ? resolvedPartner : undefined,
      });
  });

  scheduleBackgroundAutoSync();
  return nextShared;
}

/**
 * Toggles whether a crypto or stock account's balance is automatically calculated
 * from its individual holdings, synchronising immediately if turned back on.
 */
export async function toggleAccountAutoHoldings(
  account: Account,
  usdToPhp: number
): Promise<boolean> {
  const nextVal = account.autoCalculateFromHoldings === false;
  await db.accounts.update(account.id, { autoCalculateFromHoldings: nextVal });

  if (nextVal) {
    if (account.type === 'crypto') {
      await syncCryptoAccountTotal();
    } else if (account.type === 'stocks') {
      await syncStockAccountTotal(usdToPhp);
    }
  }

  return nextVal;
}

/**
 * Creates a new savings pocket under a parent bank account, preserving brand theme
 * and currency invariants.
 */
export async function createPocket(
  parentAccount: Account,
  params: CreatePocketParams
): Promise<Account> {
  const cleanName = params.name.trim();
  if (!cleanName) {
    throw new Error('Pocket name cannot be empty');
  }

  const initBal = Math.max(0, params.initialBalance || 0);
  const targetVal =
    params.targetAmount && params.targetAmount > 0
      ? params.targetAmount
      : Math.max(initBal * 2, 10000);

  const pocket: Account = {
    id: `pocket-${parentAccount.id}-${Date.now()}`,
    name: cleanName,
    type: parentAccount.type,
    balance: Math.round(initBal * 100) / 100,
    targetAmount: Math.round(targetVal * 100) / 100,
    currency: parentAccount.currency,
    gradient: parentAccount.gradient,
    borderColor: parentAccount.borderColor,
    accentColor: parentAccount.accentColor,
    isPocket: true,
    parentAccountId: parentAccount.id,
    isShared: parentAccount.isShared,
    sharedWithPartner: parentAccount.sharedWithPartner,
  };

  await db.accounts.put(pocket);
  scheduleBackgroundAutoSync();
  return pocket;
}

/**
 * Atomically closes a savings pocket and refunds its remaining balance
 * back to the parent account's spendable balance, preserving total Net Worth.
 */
export async function closePocketAndRefund(
  parentAccountId: string,
  pocket: Account
): Promise<void> {
  await db.transaction('rw', [db.accounts], async () => {
    const parent = await db.accounts.get(parentAccountId);
    if (parent && pocket.balance > 0) {
      const refunded = Math.round((parent.balance + pocket.balance) * 100) / 100;
      await db.accounts.update(parentAccountId, {
        balance: refunded,
      });
    }
    await db.accounts.delete(pocket.id);
  });
  await queuePendingRemoteDelete('accounts', pocket.id);
  scheduleBackgroundAutoSync();
}

/**
 * Adds a crypto holding, queries the latest USD ticker price,
 * and updates the crypto account balance.
 */
export async function addCryptoHolding(
  params: AddCryptoHoldingParams
): Promise<CryptoHolding> {
  const sym = params.symbol.trim().toUpperCase();
  if (!sym) throw new Error('Crypto symbol required');
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    throw new Error(`Invalid crypto amount: ${params.amount}`);
  }

  const livePrice = (await fetchBinancePriceUsd(sym)) || 1.0;
  const holding: CryptoHolding = {
    id: `crypto-${sym.toLowerCase()}-${Date.now()}`,
    symbol: sym,
    name: sym,
    amount: params.amount,
    lastPriceUsd: livePrice,
    updatedAt: new Date().toISOString(),
  };

  await db.cryptoHoldings.put(holding);
  await db.accounts.update('crypto', { autoCalculateFromHoldings: true });
  await syncCryptoAccountTotal();

  return holding;
}

/**
 * Removes a crypto holding and updates the crypto account total balance.
 */
export async function removeCryptoHolding(id: string): Promise<void> {
  await db.cryptoHoldings.delete(id);
  await queuePendingRemoteDelete('crypto_holdings', id);
  await syncCryptoAccountTotal();
  scheduleBackgroundAutoSync();
}

/**
 * Adds a stock equity holding, sets autoCalculate to true, and recalculates account balance.
 */
export async function addStockHolding(
  params: AddStockHoldingParams
): Promise<StockHolding> {
  const sym = params.symbol.trim().toUpperCase();
  if (!sym) throw new Error('Stock symbol required');
  if (!Number.isFinite(params.shares) || params.shares <= 0) {
    throw new Error(`Invalid stock shares: ${params.shares}`);
  }
  if (!Number.isFinite(params.price) || params.price < 0) {
    throw new Error(`Invalid stock price: ${params.price}`);
  }

  const holding: StockHolding = {
    id: `stock-${sym.toLowerCase()}-${Date.now()}`,
    symbol: sym,
    name: params.name?.trim() || `${sym} (${params.market})`,
    market: params.market,
    shares: params.shares,
    avgCost: params.price,
    currentPrice: params.price,
    currency: params.market === 'US' ? 'USD' : 'PHP',
    updatedAt: new Date().toISOString(),
  };

  await db.stockHoldings.put(holding);
  await db.accounts.update('stocks', { autoCalculateFromHoldings: true });
  await syncStockAccountTotal(params.usdToPhp);

  return holding;
}

/**
 * Updates a stock holding's price and recalculates the stock account balance.
 */
export async function updateStockHoldingPrice(
  holdingId: string,
  newPrice: number,
  usdToPhp: number
): Promise<void> {
  if (!Number.isFinite(newPrice) || newPrice < 0) {
    throw new Error(`Invalid stock price: ${newPrice}`);
  }

  await db.stockHoldings.update(holdingId, {
    currentPrice: newPrice,
    updatedAt: new Date().toISOString(),
  });
  await syncStockAccountTotal(usdToPhp);
}

/**
 * Removes a stock equity holding and recalculates the stock account balance.
 */
export async function removeStockHolding(
  id: string,
  usdToPhp: number
): Promise<void> {
  await db.stockHoldings.delete(id);
  await queuePendingRemoteDelete('stock_holdings', id);
  await syncStockAccountTotal(usdToPhp);
  scheduleBackgroundAutoSync();
}
