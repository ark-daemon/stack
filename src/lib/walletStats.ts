import {advanceDateByCadence, getCurrentMonthKey, getTodayISO, shiftIsoDate} from './format';
import {isExcludedFromCashflow, getTransactionSourceDeduction} from './financeMetrics';
import {addMoney, roundMoney, subMoney} from './moneyMath';
import type {
  Account,
  BudgetCategory,
  CategoryColor,
  CreditCard,
  CurrencyCode,
  Pocket,
  RecurringItem,
  Transaction,
} from '../types/finance';

export function sortAccountsByOrder<T extends Pick<Account, 'id' | 'sortOrder'>>(items: T[]): T[] {
  return items
    .map((item, idx) => ({item, idx}))
    .sort((a, b) => {
      const ao =
        typeof a.item.sortOrder === 'number' && Number.isFinite(a.item.sortOrder)
          ? a.item.sortOrder
          : Number.POSITIVE_INFINITY;
      const bo =
        typeof b.item.sortOrder === 'number' && Number.isFinite(b.item.sortOrder)
          ? b.item.sortOrder
          : Number.POSITIVE_INFINITY;
      if (ao !== bo) return ao - bo;
      return a.idx - b.idx;
    })
    .map((entry) => entry.item);
}

export function reorderAccountList<T extends Pick<Account, 'id' | 'sortOrder'>>(
  items: T[],
  fromIndex: number,
  toIndex: number
): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items.map((item, idx) => ({...item, sortOrder: idx}));
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next.map((item, idx) => ({...item, sortOrder: idx}));
}

export interface WalletsHubTotals {
  spendableBase: number;
  pocketsBase: number;
  visiblePocketCount: number;
  combinedBase: number;
  excludedCount: number;
  cardDebtBase: number;
  cardLimitBase: number;
  cardUtilization: number;
}

/**
 * Computes Wallets Hub summary totals, excluding archived accounts AND any account
 * marked `excludeFromTotal: true` without mutating historical transactions.
 */
export function computeWalletsHubTotals(params: {
  accounts: Account[];
  pockets: Pocket[];
  creditCards: CreditCard[];
  convertToBase: (amount: number, from: CurrencyCode) => number;
}): WalletsHubTotals {
  const {accounts, pockets, creditCards, convertToBase} = params;
  let spendableBase = 0;
  let pocketsBase = 0;
  let visiblePocketCount = 0;
  let excludedCount = 0;

  for (const acc of accounts) {
    if (acc.archived) continue;
    if (acc.excludeFromTotal) {
      excludedCount += 1;
      continue;
    }
    spendableBase = addMoney(spendableBase, convertToBase(acc.balance, acc.currency));
    if (acc.scope !== 'together') {
      const accPockets = pockets.filter((p) => p.accountId === acc.id);
      visiblePocketCount += accPockets.length;
      for (const p of accPockets) {
        pocketsBase = addMoney(pocketsBase, convertToBase(p.balance, acc.currency));
      }
    }
  }

  let cardDebtBase = 0;
  let cardLimitBase = 0;
  for (const c of creditCards) {
    cardDebtBase = addMoney(cardDebtBase, convertToBase(c.statementBalance, c.currency));
    cardLimitBase = addMoney(cardLimitBase, convertToBase(c.creditLimit, c.currency));
  }
  const cardUtilization = cardLimitBase > 0 ? Math.round((cardDebtBase / cardLimitBase) * 100) : 0;

  return {
    spendableBase,
    pocketsBase,
    visiblePocketCount,
    combinedBase: addMoney(spendableBase, pocketsBase),
    excludedCount,
    cardDebtBase,
    cardLimitBase,
    cardUtilization,
  };
}

export function getWalletTransactions(
  accountId: string,
  transactions: Transaction[]
): Transaction[] {
  return transactions
    .filter(
      (tx) =>
        tx.accountId === accountId ||
        tx.toAccountId === accountId ||
        tx.cashbackAccountId === accountId
    )
    .sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return (b.time ?? '').localeCompare(a.time ?? '');
    });
}

export interface WalletCategorySlice {
  id: string;
  name: string;
  amount: number;
  percent: number;
  color: CategoryColor;
  isOther?: boolean;
}

export interface WalletDistributionSummary {
  mode: 'expense' | 'income';
  total: number;
  slices: WalletCategorySlice[];
  txCount: number;
}

/**
 * Computes Expense or Income category distribution for a single wallet.
 * Groups top 4 categories and rolls any remaining categories into an "Other" bucket
 * with integer percentages summing to 100%.
 */
export function computeWalletCategoryDistribution(params: {
  accountId: string;
  transactions: Transaction[];
  categories: BudgetCategory[];
  mode: 'expense' | 'income';
  monthKey?: string;
}): WalletDistributionSummary {
  const {accountId, transactions, categories, mode, monthKey} = params;
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const bucketTotals = new Map<string, {name: string; amount: number; color: CategoryColor}>();

  let txCount = 0;
  let total = 0;

  for (const tx of transactions) {
    if (isExcludedFromCashflow(tx)) continue;
    if (tx.type !== mode) continue;
    if (tx.accountId !== accountId) continue;
    if (monthKey && tx.monthKey !== monthKey) continue;

    const amt = mode === 'expense' ? getTransactionSourceDeduction(tx) : roundMoney(tx.amount);
    if (amt <= 0) continue;

    txCount += 1;
    total = addMoney(total, amt);

    const cat = categoryMap.get(tx.categoryId);
    const key = cat?.id || tx.categoryId || 'other';
    const existing = bucketTotals.get(key);
    if (existing) {
      existing.amount = addMoney(existing.amount, amt);
    } else {
      bucketTotals.set(key, {
        name: cat?.name || tx.categoryName || (mode === 'income' ? 'Income' : 'Other'),
        amount: amt,
        color: cat?.color ?? (mode === 'income' ? 'sky' : 'indigo'),
      });
    }
  }

  if (total <= 0) {
    return {mode, total: 0, slices: [], txCount: 0};
  }

  const sorted = Array.from(bucketTotals.entries())
    .map(([id, entry]) => ({id, ...entry}))
    .sort((a, b) => b.amount - a.amount);

  const MAX_PRIMARY = 4;
  const combined: Array<{id: string; name: string; amount: number; color: CategoryColor; isOther?: boolean}> =
    sorted.length <= MAX_PRIMARY
      ? sorted
      : [
          ...sorted.slice(0, MAX_PRIMARY - 1),
          {
            id: '__other__',
            name: 'Other',
            amount: sorted.slice(MAX_PRIMARY - 1).reduce((s, x) => addMoney(s, x.amount), 0),
            color: 'slate',
            isOther: true,
          },
        ];

  // Largest-remainder rounding so displayed integer percentages always sum to 100%
  const rawPcts = combined.map((c) => (c.amount / total) * 100);
  const floored = rawPcts.map((p) => Math.floor(p));
  let remainder = 100 - floored.reduce((s, n) => s + n, 0);
  const order = rawPcts
    .map((p, idx) => ({idx, frac: p - floored[idx]}))
    .sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < order.length && remainder > 0; i++) {
    floored[order[i].idx] += 1;
    remainder -= 1;
  }

  const slices: WalletCategorySlice[] = combined.map((c, idx) => ({
    ...c,
    percent: floored[idx],
  }));

  return {mode, total, slices, txCount};
}

export interface WalletRestOfMonthCashflow {
  expectedIn: number;
  expectedOut: number;
  inCount: number;
  outCount: number;
}

/**
 * Calculates deterministic expected inflows and outflows for the remainder of the
 * current calendar month from active recurring items linked to this wallet.
 */
export function computeWalletRestOfMonthCashflow(params: {
  accountId: string;
  recurringItems: RecurringItem[];
  todayISO?: string;
}): WalletRestOfMonthCashflow {
  const {accountId, recurringItems, todayISO = getTodayISO()} = params;
  const monthKey = todayISO.slice(0, 7);
  const [y, m] = monthKey.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  const monthEndISO = `${monthKey}-${String(lastDay).padStart(2, '0')}`;

  let expectedIn = 0;
  let expectedOut = 0;
  let inCount = 0;
  let outCount = 0;

  for (const item of recurringItems) {
    if (item.status !== 'active') continue;
    if (item.accountId !== accountId) continue;
    if (!item.nextDueDate || !Number.isFinite(item.amount) || item.amount <= 0) continue;

    let cursor = item.nextDueDate;
    let guard = 0;
    while (cursor <= monthEndISO && guard < 40) {
      guard += 1;
      if (item.endCondition === 'until_date' && item.endDate && cursor > item.endDate) {
        break;
      }
      if (cursor >= todayISO && cursor <= monthEndISO) {
        if (item.type === 'income') {
          expectedIn = addMoney(expectedIn, item.amount);
          inCount += 1;
        } else {
          expectedOut = addMoney(expectedOut, item.amount);
          outCount += 1;
        }
      }
      const next = advanceDateByCadence(cursor, item.cadence);
      if (!next || next <= cursor) break;
      cursor = next;
    }
  }

  return {expectedIn, expectedOut, inCount, outCount};
}

export interface WalletSevenDayBar {
  date: string;
  weekdayLabel: string;
  outflow: number;
  inflow: number;
  totalActivity: number;
}

const SHORT_WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

/**
 * Computes 7-day daily activity buckets ending on `todayISO` for this wallet.
 */
export function computeWalletSevenDayActivity(params: {
  accountId: string;
  transactions: Transaction[];
  todayISO?: string;
}): WalletSevenDayBar[] {
  const {accountId, transactions, todayISO = getTodayISO()} = params;
  const buckets = new Map<string, WalletSevenDayBar>();
  const orderedDates: string[] = [];

  for (let offset = -6; offset <= 0; offset += 1) {
    const iso = shiftIsoDate(todayISO, offset);
    const [y, m, d] = iso.split('-').map(Number);
    const weekday = new Date(y, m - 1, d).getDay();
    orderedDates.push(iso);
    buckets.set(iso, {
      date: iso,
      weekdayLabel: SHORT_WEEKDAYS[weekday] ?? 'S',
      outflow: 0,
      inflow: 0,
      totalActivity: 0,
    });
  }

  for (const tx of transactions) {
    if (tx.isReconciliation || tx.isBalanceAdjustment) continue;
    const bucket = buckets.get(tx.date);
    if (!bucket) continue;

    if (tx.type === 'expense' && tx.accountId === accountId) {
      bucket.outflow = addMoney(bucket.outflow, getTransactionSourceDeduction(tx));
    } else if (tx.type === 'income' && tx.accountId === accountId) {
      bucket.inflow = addMoney(bucket.inflow, roundMoney(tx.amount));
    } else if (tx.type === 'transfer') {
      if (tx.accountId === accountId) {
        bucket.outflow = addMoney(bucket.outflow, getTransactionSourceDeduction(tx));
      }
      if (tx.toAccountId === accountId) {
        const credit = typeof tx.toAmount === 'number' && tx.toAmount > 0 ? tx.toAmount : tx.amount;
        bucket.inflow = addMoney(bucket.inflow, roundMoney(credit));
      }
    }
    if (tx.type === 'expense' && tx.cashback && tx.cashback > 0 && tx.cashbackAccountId === accountId) {
      bucket.inflow = addMoney(bucket.inflow, roundMoney(tx.cashback));
    }
  }

  return orderedDates.map((iso) => {
    const b = buckets.get(iso)!;
    return {
      ...b,
      totalActivity: addMoney(b.outflow, b.inflow),
    };
  });
}

export interface WalletMonthlyNetFlow {
  monthKey: string;
  inflow: number;
  outflow: number;
  net: number;
  direction: 'in' | 'out';
  inflowRatio: number;
}

/**
 * Computes monthly Net In / Net Out for a single wallet in its own currency.
 */
export function computeWalletMonthlyNetFlow(params: {
  accountId: string;
  transactions: Transaction[];
  monthKey?: string;
}): WalletMonthlyNetFlow {
  const {accountId, transactions, monthKey = getCurrentMonthKey()} = params;
  let inflow = 0;
  let outflow = 0;

  for (const tx of transactions) {
    if (tx.isReconciliation || tx.isBalanceAdjustment) continue;
    if (tx.monthKey !== monthKey) continue;

    if (tx.type === 'income' && tx.accountId === accountId) {
      inflow = addMoney(inflow, roundMoney(tx.amount));
    } else if (tx.type === 'expense' && tx.accountId === accountId) {
      outflow = addMoney(outflow, getTransactionSourceDeduction(tx));
    } else if (tx.type === 'transfer') {
      if (tx.accountId === accountId) {
        outflow = addMoney(outflow, getTransactionSourceDeduction(tx));
      }
      if (tx.toAccountId === accountId) {
        const credit = typeof tx.toAmount === 'number' && tx.toAmount > 0 ? tx.toAmount : tx.amount;
        inflow = addMoney(inflow, roundMoney(credit));
      }
    }
    if (tx.type === 'expense' && tx.cashback && tx.cashback > 0 && tx.cashbackAccountId === accountId) {
      inflow = addMoney(inflow, roundMoney(tx.cashback));
    }
  }

  const net = subMoney(inflow, outflow);
  const gross = addMoney(inflow, outflow);
  const inflowRatio = gross > 0 ? Math.min(1, Math.max(0, inflow / gross)) : 0.5;

  return {
    monthKey,
    inflow,
    outflow,
    net,
    direction: net >= 0 ? 'in' : 'out',
    inflowRatio,
  };
}

export interface EstimatedNetInterest {
  ratePa: number;
  netMonthly: number;
  netYearly: number;
}

/**
 * Pure display-only PH digital bank yield estimator (net after 20% withholding tax).
 * Never auto-posts transactions. Clamps negative balances to 0 and rounds to centavos.
 */
export function computeEstimatedNetInterest(
  balance: number,
  interestRatePa?: number | null
): EstimatedNetInterest | null {
  if (typeof interestRatePa !== 'number' || !Number.isFinite(interestRatePa)) {
    return null;
  }
  const rate = Math.min(100, Math.max(0, interestRatePa));
  if (rate <= 0) return null;
  const principal = Number.isFinite(balance) ? Math.max(0, balance) : 0;
  const netYearly = roundMoney(principal * (rate / 100) * 0.8);
  const netMonthly = roundMoney(netYearly / 12);
  return {
    ratePa: Math.round(rate * 100) / 100,
    netMonthly,
    netYearly,
  };
}

/**
 * Resolves the effective reconciliation mode: only strictly positive deltas (> 0.005)
 * can be recorded as real Interest Earned income; zero/negative deltas always fall back
 * to Balance Adjustment.
 */
export function resolveReconcileMode(
  delta: number,
  requestedMode: 'adjustment' | 'interest' = 'adjustment'
): 'adjustment' | 'interest' {
  if (requestedMode === 'interest' && Number.isFinite(delta) && delta > 0.005) {
    return 'interest';
  }
  return 'adjustment';
}

export interface ReconcileClassification {
  effectiveMode: 'adjustment' | 'interest';
  type: 'income' | 'expense';
  isReconciliation: boolean;
  isBalanceAdjustment: boolean;
  categoryId: string;
  categoryName: string;
  merchant: string;
  tags: string[];
}

/**
 * Deterministic classification for a balance reconciliation entry.
 */
export function buildReconcileClassification(params: {
  delta: number;
  requestedMode?: 'adjustment' | 'interest';
  accountName: string;
  existingInterestCategory?: {id: string; name: string} | null;
}): ReconcileClassification {
  const effectiveMode = resolveReconcileMode(params.delta, params.requestedMode);
  if (effectiveMode === 'interest') {
    return {
      effectiveMode: 'interest',
      type: 'income',
      isReconciliation: false,
      isBalanceAdjustment: false,
      categoryId: params.existingInterestCategory?.id || 'cat_interest_earned',
      categoryName: params.existingInterestCategory?.name || 'Interest',
      merchant: 'Interest Earned',
      tags: ['interest'],
    };
  }
  return {
    effectiveMode: 'adjustment',
    type: params.delta > 0 ? 'income' : 'expense',
    isReconciliation: true,
    isBalanceAdjustment: true,
    categoryId: 'reconciliation',
    categoryName: 'Balance Adjustment',
    merchant: `Balance adjustment · ${params.accountName}`,
    tags: ['reconciliation'],
  };
}
