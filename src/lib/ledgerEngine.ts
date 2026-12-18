import {convertAmount, getPairRate, type FxRatesMap} from './fx';
import {addMoney, fromCents, roundMoney, subMoney, toCents} from './moneyMath';
import {
  LIMITS,
  type Account,
  type CreditCard,
  type CurrencyCode,
  type Transaction,
  type TransactionType,
} from '../types/finance';

export const FX_RATE_MIN = 0.000001;
export const FX_RATE_MAX = 10_000_000;
export const RECONCILE_AMOUNT_MAX = 2_000_000_000_000;

/**
 * Validates a transaction amount strictly: rejects non-finite, zero, or negative inputs
 * instead of silently coercing them to 0.01.
 */
export function validateTransactionAmount(
  amount: unknown,
  opts?: {isAdjustment?: boolean}
): number | null {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return null;
  const rounded = roundMoney(amount);
  const max = opts?.isAdjustment ? RECONCILE_AMOUNT_MAX : LIMITS.AMOUNT_MAX;
  if (rounded <= 0 || rounded > max) return null;
  return rounded;
}

/**
 * Validates an account actual balance input for reconciliation: rejects NaN/Infinity
 * instead of clamping non-finite values to -LIMITS.QUANTITY_MAX.
 */
export function validateActualBalance(actualBalance: unknown): number | null {
  if (typeof actualBalance !== 'number' || !Number.isFinite(actualBalance)) return null;
  const rounded = roundMoney(actualBalance);
  if (rounded < -LIMITS.QUANTITY_MAX || rounded > LIMITS.QUANTITY_MAX) return null;
  return rounded;
}

export type FxRateSource = 'live' | 'manual' | 'implied';

export interface HistoricalFxSnapshot {
  fxRateAtTx?: number;
  baseCurrencyAtTx?: CurrencyCode;
  baseAmountSnapshot?: number;
  fxRateSource?: FxRateSource;
}

export type TransactionBalanceLike = Pick<
  Transaction,
  | 'type'
  | 'amount'
  | 'currency'
  | 'accountId'
  | 'toAccountId'
  | 'toAmount'
  | 'toCurrency'
  | 'fee'
  | 'transferFee'
  | 'cashback'
  | 'cashbackAccountId'
  | 'fxRateAtTx'
  | 'baseCurrencyAtTx'
  | 'baseAmountSnapshot'
>;

export type TransactionBaseAmountLike = Pick<
  Transaction,
  'amount' | 'currency' | 'fxRateAtTx' | 'baseCurrencyAtTx' | 'baseAmountSnapshot'
>;

export function isBalanceAdjustmentTransaction(
  tx: Pick<Transaction, 'isReconciliation' | 'isBalanceAdjustment'>
): boolean {
  return Boolean(tx.isReconciliation || tx.isBalanceAdjustment);
}

export function isAccountExcludedFromSafeToSpend(
  acc: Pick<Account, 'accountType' | 'excludeFromSafeToSpend' | 'excludeFromTotal' | 'archived'>
): boolean {
  if (acc.archived) return true;
  if (acc.excludeFromTotal) return true;
  if (typeof acc.excludeFromSafeToSpend === 'boolean') {
    return acc.excludeFromSafeToSpend;
  }
  return acc.accountType === 'stored_value';
}

/**
 * Computes a locked historical FX snapshot for a transaction at save time.
 * For base-currency transactions, returns an empty snapshot (no extra payload needed).
 */
export function buildHistoricalFxSnapshot(params: {
  amount: number;
  txCurrency: CurrencyCode;
  baseCurrency: CurrencyCode;
  fxRates: FxRatesMap;
  manualFxRate?: number | null;
  manualBaseAmount?: number | null;
  fxRateSource?: FxRateSource;
}): HistoricalFxSnapshot {
  const {amount, txCurrency, baseCurrency, fxRates, manualFxRate, manualBaseAmount, fxRateSource} =
    params;
  const cleanAmount = roundMoney(amount);
  if (txCurrency === baseCurrency || cleanAmount <= 0) {
    return {};
  }

  if (
    typeof manualBaseAmount === 'number' &&
    Number.isFinite(manualBaseAmount) &&
    manualBaseAmount > 0
  ) {
    const clampedBase = Math.min(RECONCILE_AMOUNT_MAX, Math.max(0.01, roundMoney(manualBaseAmount)));
    const rawImplied = clampedBase / cleanAmount;
    const clampedImplied = Math.min(FX_RATE_MAX, Math.max(FX_RATE_MIN, rawImplied));
    const impliedRate = Math.round(clampedImplied * 1_000_000) / 1_000_000;
    return {
      fxRateAtTx: impliedRate,
      baseCurrencyAtTx: baseCurrency,
      baseAmountSnapshot: clampedBase,
      fxRateSource: fxRateSource ?? 'implied',
    };
  }

  if (typeof manualFxRate === 'number' && Number.isFinite(manualFxRate) && manualFxRate > 0) {
    const clampedRate = Math.min(FX_RATE_MAX, Math.max(FX_RATE_MIN, manualFxRate));
    const lockedRate = Math.round(clampedRate * 1_000_000) / 1_000_000;
    const rawBase = cleanAmount * lockedRate;
    const lockedBase = Number.isFinite(rawBase)
      ? Math.min(RECONCILE_AMOUNT_MAX, Math.max(0, roundMoney(rawBase)))
      : RECONCILE_AMOUNT_MAX;
    return {
      fxRateAtTx: lockedRate,
      baseCurrencyAtTx: baseCurrency,
      baseAmountSnapshot: lockedBase,
      fxRateSource: fxRateSource ?? 'manual',
    };
  }

  const liveRate = getPairRate(txCurrency, baseCurrency, fxRates);
  const safeRate = Number.isFinite(liveRate) && liveRate > 0 ? liveRate : 1;
  const roundedRate = Math.round(safeRate * 1_000_000) / 1_000_000;
  const lockedBase = roundMoney(convertAmount(cleanAmount, txCurrency, baseCurrency, fxRates));

  return {
    fxRateAtTx: roundedRate,
    baseCurrencyAtTx: baseCurrency,
    baseAmountSnapshot: lockedBase,
    fxRateSource: fxRateSource ?? 'live',
  };
}

/**
 * Resolves a transaction's historical base-currency amount without retroactive FX drift.
 * Uses locked `baseAmountSnapshot` whenever recorded for the matching base currency;
 * falls back gracefully to live FX conversion for legacy rows.
 */
export function resolveTransactionBaseAmount(
  tx: TransactionBaseAmountLike,
  baseCurrency: CurrencyCode,
  fxRates: FxRatesMap
): number {
  const txCurr = tx.currency ?? baseCurrency;
  const rawAmt = Number.isFinite(tx.amount) ? tx.amount : 0;

  if (txCurr === baseCurrency) {
    return roundMoney(rawAmt);
  }

  if (
    typeof tx.baseAmountSnapshot === 'number' &&
    Number.isFinite(tx.baseAmountSnapshot) &&
    tx.baseAmountSnapshot >= 0 &&
    (!tx.baseCurrencyAtTx || tx.baseCurrencyAtTx === baseCurrency)
  ) {
    return roundMoney(tx.baseAmountSnapshot);
  }

  if (
    typeof tx.fxRateAtTx === 'number' &&
    Number.isFinite(tx.fxRateAtTx) &&
    tx.fxRateAtTx > 0 &&
    (!tx.baseCurrencyAtTx || tx.baseCurrencyAtTx === baseCurrency)
  ) {
    return roundMoney(rawAmt * tx.fxRateAtTx);
  }

  return roundMoney(convertAmount(rawAmt, txCurr, baseCurrency, fxRates));
}

function convertTxAmountToTargetCurrency(
  amount: number,
  tx: TransactionBaseAmountLike,
  targetCurrency: CurrencyCode,
  baseCurrency: CurrencyCode,
  fxRates: FxRatesMap
): number {
  const txCurr = tx.currency ?? baseCurrency;
  if (txCurr === targetCurrency) {
    return roundMoney(amount);
  }
  // If converting into the locked base currency, honor the transaction's locked FX rate / snapshot!
  if (targetCurrency === baseCurrency) {
    if (
      typeof tx.baseAmountSnapshot === 'number' &&
      Number.isFinite(tx.baseAmountSnapshot) &&
      tx.baseAmountSnapshot >= 0 &&
      (!tx.baseCurrencyAtTx || tx.baseCurrencyAtTx === baseCurrency) &&
      toCents(amount) === toCents(tx.amount)
    ) {
      return roundMoney(tx.baseAmountSnapshot);
    }
    if (
      typeof tx.fxRateAtTx === 'number' &&
      Number.isFinite(tx.fxRateAtTx) &&
      tx.fxRateAtTx > 0 &&
      (!tx.baseCurrencyAtTx || tx.baseCurrencyAtTx === baseCurrency)
    ) {
      return roundMoney(amount * tx.fxRateAtTx);
    }
  }
  return roundMoney(convertAmount(amount, txCurr, targetCurrency, fxRates));
}

function getSourceOutflowAmount(tx: Pick<Transaction, 'type' | 'amount' | 'fee' | 'transferFee'>): number {
  const base = Number.isFinite(tx.amount) && tx.amount > 0 ? roundMoney(tx.amount) : 0;
  if (tx.type === 'transfer') {
    const fee =
      typeof tx.transferFee === 'number' && Number.isFinite(tx.transferFee) && tx.transferFee > 0
        ? roundMoney(tx.transferFee)
        : 0;
    return addMoney(base, fee);
  }
  if (tx.type === 'expense') {
    const fee =
      typeof tx.fee === 'number' && Number.isFinite(tx.fee) && tx.fee > 0 ? roundMoney(tx.fee) : 0;
    return addMoney(base, fee);
  }
  return base;
}

function getExpenseCashbackAmount(tx: Pick<Transaction, 'type' | 'cashback'>): number {
  if (tx.type !== 'expense') return 0;
  return typeof tx.cashback === 'number' && Number.isFinite(tx.cashback) && tx.cashback > 0
    ? roundMoney(tx.cashback)
    : 0;
}

export interface LedgerBalanceDeltas {
  accountDeltasCents: Map<string, number>;
  cardDeltasCents: Map<string, number>;
}

function addDeltaCents(map: Map<string, number>, id: string, cents: number) {
  if (!id || cents === 0) return;
  const next = (map.get(id) ?? 0) + cents;
  if (next === 0) map.delete(id);
  else map.set(id, next);
}

/**
 * Computes exact centavo balance deltas for applying (`direction = 1`) or reversing
 * (`direction = -1`) a single transaction across liquid accounts and credit cards.
 */
export function computeTransactionBalanceDeltas(params: {
  tx: TransactionBalanceLike;
  direction: 1 | -1;
  accounts: Pick<Account, 'id' | 'currency' | 'ownerId'>[];
  creditCards: Pick<CreditCard, 'id' | 'currency' | 'ownerId'>[];
  baseCurrency: CurrencyCode;
  fxRates: FxRatesMap;
  ownerUid?: string | null;
  target?: LedgerBalanceDeltas;
}): LedgerBalanceDeltas {
  const {tx, direction, accounts, creditCards, baseCurrency, fxRates, ownerUid} = params;
  const result: LedgerBalanceDeltas = params.target ?? {
    accountDeltasCents: new Map<string, number>(),
    cardDeltasCents: new Map<string, number>(),
  };

  const canTouch = (ownerId?: string) => !ownerUid || !ownerId || ownerId === ownerUid;
  const findAcc = (id?: string) => (id ? accounts.find((a) => a.id === id) : undefined);
  const findCard = (id?: string) => (id ? creditCards.find((c) => c.id === id) : undefined);

  const sourceTotal = getSourceOutflowAmount(tx);
  const cashbackAmt = getExpenseCashbackAmount(tx);
  const cashbackAccId = cashbackAmt > 0 ? tx.cashbackAccountId || tx.accountId || '' : '';

  if (tx.accountId) {
    const srcAcc = findAcc(tx.accountId);
    const srcCard = !srcAcc ? findCard(tx.accountId) : undefined;

    if (srcAcc && canTouch(srcAcc.ownerId)) {
      const converted = convertTxAmountToTargetCurrency(
        sourceTotal,
        tx,
        srcAcc.currency,
        baseCurrency,
        fxRates
      );
      const signed = tx.type === 'income' ? toCents(converted) : -toCents(converted);
      addDeltaCents(result.accountDeltasCents, srcAcc.id, signed * direction);
    } else if (srcCard && canTouch(srcCard.ownerId)) {
      const converted = convertTxAmountToTargetCurrency(
        sourceTotal,
        tx,
        srcCard.currency,
        baseCurrency,
        fxRates
      );
      // Credit card liability: expense/charge increases statementBalance, income/refund reduces it
      const signed = tx.type === 'income' ? -toCents(converted) : toCents(converted);
      addDeltaCents(result.cardDeltasCents, srcCard.id, signed * direction);
    }
  }

  if (cashbackAmt > 0 && cashbackAccId) {
    const cbAcc = findAcc(cashbackAccId);
    if (cbAcc && canTouch(cbAcc.ownerId)) {
      const convertedCb = convertTxAmountToTargetCurrency(
        cashbackAmt,
        tx,
        cbAcc.currency,
        baseCurrency,
        fxRates
      );
      addDeltaCents(result.accountDeltasCents, cbAcc.id, toCents(convertedCb) * direction);
    }
  }

  if (tx.type === 'transfer' && tx.toAccountId && tx.toAccountId !== tx.accountId) {
    const destAcc = findAcc(tx.toAccountId);
    const destCard = !destAcc ? findCard(tx.toAccountId) : undefined;
    const rawCredit =
      typeof tx.toAmount === 'number' && Number.isFinite(tx.toAmount) && tx.toAmount > 0
        ? roundMoney(tx.toAmount)
        : roundMoney(tx.amount);
    const creditCurrency = tx.toCurrency ?? tx.currency ?? baseCurrency;

    if (destAcc && canTouch(destAcc.ownerId)) {
      const convertedCredit =
        creditCurrency === destAcc.currency
          ? rawCredit
          : roundMoney(convertAmount(rawCredit, creditCurrency, destAcc.currency, fxRates));
      addDeltaCents(result.accountDeltasCents, destAcc.id, toCents(convertedCredit) * direction);
    } else if (destCard && canTouch(destCard.ownerId)) {
      const convertedPayment =
        creditCurrency === destCard.currency
          ? rawCredit
          : roundMoney(convertAmount(rawCredit, creditCurrency, destCard.currency, fxRates));
      // Paying a credit card reduces its statementBalance
      addDeltaCents(result.cardDeltasCents, destCard.id, -toCents(convertedPayment) * direction);
    }
  }

  return result;
}

/**
 * Computes the exact merged centavo deltas for editing an existing transaction:
 * atomically reverses `oldTx` and applies `newTx` (supports account swaps, type changes,
 * amount edits, fee edits, and cashback edits with zero float drift).
 */
export function computeTransactionEditDeltas(params: {
  oldTx: TransactionBalanceLike;
  newTx: TransactionBalanceLike;
  accounts: Pick<Account, 'id' | 'currency' | 'ownerId'>[];
  creditCards: Pick<CreditCard, 'id' | 'currency' | 'ownerId'>[];
  baseCurrency: CurrencyCode;
  fxRates: FxRatesMap;
  ownerUid?: string | null;
}): LedgerBalanceDeltas {
  const merged: LedgerBalanceDeltas = {
    accountDeltasCents: new Map<string, number>(),
    cardDeltasCents: new Map<string, number>(),
  };
  computeTransactionBalanceDeltas({
    tx: params.oldTx,
    direction: -1,
    accounts: params.accounts,
    creditCards: params.creditCards,
    baseCurrency: params.baseCurrency,
    fxRates: params.fxRates,
    ownerUid: params.ownerUid,
    target: merged,
  });
  computeTransactionBalanceDeltas({
    tx: params.newTx,
    direction: 1,
    accounts: params.accounts,
    creditCards: params.creditCards,
    baseCurrency: params.baseCurrency,
    fxRates: params.fxRates,
    ownerUid: params.ownerUid,
    target: merged,
  });
  return merged;
}

/**
 * Pure deterministic ledger replay from opening balances — used both for audit
 * verification and property-based invariant tests.
 */
export function replayLedgerBalances(params: {
  openingAccountBalances: Record<string, number>;
  openingCardBalances?: Record<string, number>;
  accounts: Pick<Account, 'id' | 'currency' | 'ownerId'>[];
  creditCards?: Pick<CreditCard, 'id' | 'currency' | 'ownerId'>[];
  transactions: TransactionBalanceLike[];
  baseCurrency: CurrencyCode;
  fxRates: FxRatesMap;
}): {
  accountBalances: Record<string, number>;
  cardBalances: Record<string, number>;
} {
  const accCents = new Map<string, number>();
  for (const acc of params.accounts) {
    accCents.set(acc.id, toCents(params.openingAccountBalances[acc.id] ?? 0));
  }
  const cardCents = new Map<string, number>();
  for (const card of params.creditCards ?? []) {
    cardCents.set(card.id, toCents(params.openingCardBalances?.[card.id] ?? 0));
  }

  for (const tx of params.transactions) {
    const deltas = computeTransactionBalanceDeltas({
      tx,
      direction: 1,
      accounts: params.accounts,
      creditCards: params.creditCards ?? [],
      baseCurrency: params.baseCurrency,
      fxRates: params.fxRates,
    });
    for (const [accId, delta] of deltas.accountDeltasCents.entries()) {
      accCents.set(accId, (accCents.get(accId) ?? 0) + delta);
    }
    for (const [cardId, delta] of deltas.cardDeltasCents.entries()) {
      cardCents.set(cardId, Math.max(0, (cardCents.get(cardId) ?? 0) + delta));
    }
  }

  const accountBalances: Record<string, number> = {};
  for (const [id, cents] of accCents.entries()) {
    accountBalances[id] = fromCents(cents);
  }
  const cardBalances: Record<string, number> = {};
  for (const [id, cents] of cardCents.entries()) {
    cardBalances[id] = fromCents(cents);
  }
  return {accountBalances, cardBalances};
}

/**
 * Computes monthly Income, Expenses, and Net Cash Flow using locked historical FX
 * snapshots and excluding transfers + balance adjustments.
 */
export function computeMonthlyCashflowTotals(params: {
  transactions: Pick<
    Transaction,
    | 'type'
    | 'amount'
    | 'currency'
    | 'monthKey'
    | 'isReconciliation'
    | 'isBalanceAdjustment'
    | 'fxRateAtTx'
    | 'baseCurrencyAtTx'
    | 'baseAmountSnapshot'
  >[];
  baseCurrency: CurrencyCode;
  fxRates: FxRatesMap;
  monthKey?: string;
}): {income: number; expenses: number; net: number} {
  let incomeCents = 0;
  let expenseCents = 0;
  for (const tx of params.transactions) {
    if (tx.type === 'transfer' || isBalanceAdjustmentTransaction(tx)) continue;
    if (params.monthKey && tx.monthKey !== params.monthKey) continue;
    const baseAmt = resolveTransactionBaseAmount(tx, params.baseCurrency, params.fxRates);
    if (tx.type === 'income') incomeCents += toCents(baseAmt);
    else if (tx.type === 'expense') expenseCents += toCents(baseAmt);
  }
  return {
    income: fromCents(incomeCents),
    expenses: fromCents(expenseCents),
    net: fromCents(incomeCents - expenseCents),
  };
}

export function buildReconciliationTxDraft(params: {
  id: string;
  ownerId: string;
  account: Pick<Account, 'id' | 'name' | 'currency' | 'balance' | 'scope'>;
  actualBalance: number;
  date: string;
  baseCurrency: CurrencyCode;
  fxRates: FxRatesMap;
  note?: string;
}): {delta: number; nextBalance: number; tx: Transaction | null} {
  const actual = roundMoney(params.actualBalance);
  const current = roundMoney(params.account.balance);
  const delta = subMoney(actual, current);
  if (toCents(delta) === 0) {
    return {delta: 0, nextBalance: current, tx: null};
  }
  const fxSnap = buildHistoricalFxSnapshot({
    amount: Math.abs(delta),
    txCurrency: params.account.currency,
    baseCurrency: params.baseCurrency,
    fxRates: params.fxRates,
  });
  const tx: Transaction = {
    id: params.id,
    ownerId: params.ownerId,
    type: (delta > 0 ? 'income' : 'expense') as TransactionType,
    isReconciliation: true,
    isBalanceAdjustment: true,
    amount: Math.abs(delta),
    categoryId: 'reconciliation',
    categoryName: 'Balance Adjustment',
    merchant: `Balance update · ${params.account.name}`,
    note: params.note?.trim() || 'Reconciled balance to match reality',
    date: params.date,
    monthKey: params.date.slice(0, 7),
    accountId: params.account.id,
    accountName: params.account.name,
    currency: params.account.currency,
    tags: ['reconciliation'],
    scope: params.account.scope ?? 'mine',
    ...fxSnap,
  };
  return {delta, nextBalance: actual, tx};
}
