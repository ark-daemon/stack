import { db, type Transaction } from '../db';
import { advanceRecurringDueDate } from './entryConfig';
import { convertCurrency, getCachedFxRateSync } from '../services/fx';
import { resolveActiveActorIdentity } from '../services/household';

export interface RecordTransactionParams {
  id?: string;
  amount: number;
  targetAmount?: number;
  usdToPhpRate?: number;
  currency: Transaction['currency'];
  type: Transaction['type'];
  category: string;
  sourceAccountId: string;
  targetAccountId?: string;
  date?: string; // ISO 8601 string, defaults to now
  note?: string;
  tags?: string[];
  createdBy?: string;
  createdByEmail?: string;
}

export interface MovePocketFundsParams {
  parentAccountId: string;
  pocketId: string;
  amount: number;
  direction?: 'to_pocket' | 'from_pocket';
  note?: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function resolveFxRate(override?: number): number {
  return override && override > 0 ? override : getCachedFxRateSync().usdToPhp;
}

/**
 * Shared transactional ledger writer. Must be invoked inside a Dexie `'rw'`
 * transaction that includes at least `[db.transactions, db.accounts]`.
 */
export async function writeTransactionInActiveTx(
  params: RecordTransactionParams,
  actor: { name: string; email?: string }
): Promise<Transaction> {
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    throw new Error(`Invalid transaction amount: ${params.amount}`);
  }

  const fxRate = resolveFxRate(params.usdToPhpRate);
  const roundedAmount = round2(params.amount);

  const source = await db.accounts.get(params.sourceAccountId);
  if (!source) {
    throw new Error(`Source account not found: ${params.sourceAccountId}`);
  }

  const debitInSource = round2(
    convertCurrency(roundedAmount, params.currency, source.currency, fxRate)
  );
  let resolvedTargetAmount: number | undefined;

  if (params.type === 'expense') {
    await db.accounts.update(source.id, {
      balance: round2(source.balance - debitInSource),
    });
  } else if (params.type === 'income') {
    await db.accounts.update(source.id, {
      balance: round2(source.balance + debitInSource),
    });
  } else if (params.type === 'transfer') {
    if (!params.targetAccountId) {
      throw new Error('Target account required for internal transfer');
    }
    if (params.targetAccountId === params.sourceAccountId) {
      throw new Error('Source and target accounts must be different');
    }

    const target = await db.accounts.get(params.targetAccountId);
    if (!target) {
      throw new Error(`Target account not found: ${params.targetAccountId}`);
    }

    const creditInTarget =
      params.targetAmount !== undefined &&
      Number.isFinite(params.targetAmount) &&
      params.targetAmount > 0
        ? round2(params.targetAmount)
        : round2(
            convertCurrency(debitInSource, source.currency, target.currency, fxRate)
          );

    if (source.currency !== target.currency || params.targetAmount !== undefined) {
      resolvedTargetAmount = creditInTarget;
    }

    await db.accounts.update(source.id, {
      balance: round2(source.balance - debitInSource),
    });
    await db.accounts.update(target.id, {
      balance: round2(target.balance + creditInTarget),
    });
  }

  const tx: Transaction = {
    id: params.id || `tx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    amount: roundedAmount,
    ...(resolvedTargetAmount !== undefined
      ? { targetAmount: resolvedTargetAmount }
      : {}),
    currency: params.currency,
    type: params.type,
    category: params.category,
    sourceAccountId: params.sourceAccountId,
    targetAccountId: params.type === 'transfer' ? params.targetAccountId : undefined,
    date: params.date || new Date().toISOString(),
    note: params.note?.trim() || undefined,
    tags: params.tags,
    createdBy: actor.name,
    createdByEmail: actor.email,
  };

  await db.transactions.put(tx);
  return tx;
}

/**
 * Atomically records an expense, income, or internal transfer,
 * updates affected account balances (with FX conversion on cross-currency transfers),
 * and prevents partial balance corruption.
 */
export async function recordTransaction(
  params: RecordTransactionParams
): Promise<Transaction> {
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    throw new Error(`Invalid transaction amount: ${params.amount}`);
  }

  const actor = params.createdBy
    ? { name: params.createdBy, email: params.createdByEmail }
    : await resolveActiveActorIdentity();

  return db.transaction('rw', [db.transactions, db.accounts], async () => {
    return writeTransactionInActiveTx(params, actor);
  });
}

/**
 * Atomically reverses a transaction from the ledger and rolls back
 * exact balance modifications made to source and target accounts.
 */
export async function reverseTransaction(txId: string): Promise<void> {
  const fxRate = resolveFxRate();

  await db.transaction('rw', [db.transactions, db.accounts], async () => {
    const tx = await db.transactions.get(txId);
    if (!tx) return;

    const source = await db.accounts.get(tx.sourceAccountId);
    if (source) {
      const debitInSource = round2(
        convertCurrency(tx.amount, tx.currency, source.currency, fxRate)
      );

      if (tx.type === 'expense') {
        await db.accounts.update(source.id, {
          balance: round2(source.balance + debitInSource),
        });
      } else if (tx.type === 'income') {
        await db.accounts.update(source.id, {
          balance: round2(source.balance - debitInSource),
        });
      } else if (tx.type === 'transfer') {
        await db.accounts.update(source.id, {
          balance: round2(source.balance + debitInSource),
        });
        if (tx.targetAccountId) {
          const target = await db.accounts.get(tx.targetAccountId);
          if (target) {
            const creditInTarget =
              tx.targetAmount !== undefined && Number.isFinite(tx.targetAmount)
                ? round2(tx.targetAmount)
                : round2(
                    convertCurrency(
                      debitInSource,
                      source.currency,
                      target.currency,
                      fxRate
                    )
                  );
            await db.accounts.update(target.id, {
              balance: round2(target.balance - creditInTarget),
            });
          }
        }
      }
    }

    await db.transactions.delete(txId);
  });
}

/**
 * Atomically moves funds between a bank account's spendable balance and its nested pocket,
 * enforcing parent ownership and preventing negative pocket/spendable overdrafts.
 */
export async function movePocketFunds(
  params: MovePocketFundsParams
): Promise<Transaction> {
  const {
    parentAccountId,
    pocketId,
    amount,
    direction = 'to_pocket',
    note,
  } = params;

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error(`Invalid pocket transfer amount: ${amount}`);
  }

  const actor = await resolveActiveActorIdentity();
  const transferAmt = round2(amount);

  return db.transaction('rw', [db.transactions, db.accounts], async () => {
    const [parent, pocket] = await Promise.all([
      db.accounts.get(parentAccountId),
      db.accounts.get(pocketId),
    ]);
    if (!parent || !pocket) {
      throw new Error('Parent bank account or pocket not found');
    }
    if (!pocket.isPocket || pocket.parentAccountId !== parent.id) {
      throw new Error(`"${pocket.name}" is not a pocket inside "${parent.name}"`);
    }

    const isToPocket = direction === 'to_pocket';
    const sourceAcc = isToPocket ? parent : pocket;
    const targetAcc = isToPocket ? pocket : parent;

    if (transferAmt > sourceAcc.balance + 0.001) {
      throw new Error(
        `Insufficient balance in ${sourceAcc.name} (available: ${sourceAcc.balance.toFixed(2)})`
      );
    }

    const memo =
      note ||
      (isToPocket
        ? `Moved to ${pocket.name} pocket`
        : `Withdrawn from ${pocket.name} pocket`);

    return writeTransactionInActiveTx(
      {
        amount: transferAmt,
        currency: parent.currency,
        type: 'transfer',
        category: 'Internal Transfer',
        sourceAccountId: sourceAcc.id,
        targetAccountId: targetAcc.id,
        note: memo,
      },
      actor
    );
  });
}

/**
 * Atomically records a recurring bill payment and advances the bill's next due date.
 */
export async function markRecurringBillPaid(billId: string): Promise<void> {
  const actor = await resolveActiveActorIdentity();

  await db.transaction('rw', [db.recurring, db.transactions, db.accounts], async () => {
    const bill = await db.recurring.get(billId);
    if (!bill) return;

    const acc =
      (await db.accounts.get(bill.accountId)) ||
      (await db.accounts.toCollection().first());

    if (acc) {
      await writeTransactionInActiveTx(
        {
          amount: bill.amount,
          currency: acc.currency,
          type: 'expense',
          category: bill.category,
          sourceAccountId: acc.id,
          date: new Date().toISOString(),
          note: `Paid recurring bill: ${bill.name}`,
        },
        actor
      );
    }

    await db.recurring.update(bill.id, {
      nextDueDate: advanceRecurringDueDate(bill.nextDueDate, bill.recurrence),
    });
  });
}

export interface ReconcileAccountInput {
  accountId: string;
  actualBalance: number;
  note?: string;
  date?: string;
}

/**
 * Reconciles an account's stored ledger balance to match its actual statement balance
 * by recording an atomic adjustment transaction (`category: 'Reconciliation'`).
 * Returns `null` when the account is already exact.
 */
export async function reconcileAccountBalance(
  input: ReconcileAccountInput
): Promise<Transaction | null> {
  if (!Number.isFinite(input.actualBalance)) {
    throw new Error('Actual balance must be a valid number.');
  }

  const actor = await resolveActiveActorIdentity();
  const targetBalance = Math.round(input.actualBalance * 100) / 100;

  return db.transaction('rw', [db.accounts, db.transactions], async () => {
    const account = await db.accounts.get(input.accountId);
    if (!account) {
      throw new Error('Selected account could not be found.');
    }

    const diff = Math.round((targetBalance - account.balance) * 100) / 100;
    if (Math.abs(diff) < 0.005) {
      return null;
    }

    const tx = await writeTransactionInActiveTx(
      {
        amount: Math.abs(diff),
        currency: account.currency,
        type: diff > 0 ? 'income' : 'expense',
        category: 'Reconciliation',
        sourceAccountId: account.id,
        date: input.date || new Date().toISOString(),
        note: input.note?.trim() || 'Balance Reconciliation',
        tags: ['reconcile'],
      },
      actor
    );

    // Ensure exact target balance without sub-cent drift
    await db.accounts.update(account.id, {
      balance: targetBalance,
    });

    return tx;
  });
}
