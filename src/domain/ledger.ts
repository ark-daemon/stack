import { db, type Transaction } from '../db';
import {
  queuePendingRemoteDelete,
  resolveActiveActorIdentity,
  scheduleBackgroundAutoSync,
} from '../services/sync';

export interface RecordTransactionParams {
  id?: string;
  amount: number;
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

/**
 * Deep Ledger Module:
 * Enforces atomic financial transaction invariants, double-entry balance math,
 * and reversible transaction history across Philippine accounts and nested pockets.
 */

/**
 * Atomically records an expense, income, or internal transfer,
 * updates affected account balances, and prevents partial balance corruption.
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

  const tx: Transaction = {
    id: params.id || `tx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    amount: Math.round(params.amount * 100) / 100,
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

  await db.transaction('rw', [db.transactions, db.accounts], async () => {
    const source = await db.accounts.get(tx.sourceAccountId);
    if (!source) {
      throw new Error(`Source account not found: ${tx.sourceAccountId}`);
    }

    if (tx.type === 'expense') {
      await db.accounts.update(source.id, {
        balance: Math.round((source.balance - tx.amount) * 100) / 100,
      });
    } else if (tx.type === 'income') {
      await db.accounts.update(source.id, {
        balance: Math.round((source.balance + tx.amount) * 100) / 100,
      });
    } else if (tx.type === 'transfer') {
      if (!tx.targetAccountId) {
        throw new Error('Target account required for internal transfer');
      }
      const target = await db.accounts.get(tx.targetAccountId);
      if (!target) {
        throw new Error(`Target account not found: ${tx.targetAccountId}`);
      }

      await db.accounts.update(source.id, {
        balance: Math.round((source.balance - tx.amount) * 100) / 100,
      });
      await db.accounts.update(target.id, {
        balance: Math.round((target.balance + tx.amount) * 100) / 100,
      });
    }

    await db.transactions.put(tx);
  });

  scheduleBackgroundAutoSync();
  return tx;
}

/**
 * Atomically reverses a transaction from the ledger and rolls back
 * all balance modifications made to source and target accounts.
 */
export async function reverseTransaction(txId: string): Promise<void> {
  await db.transaction('rw', [db.transactions, db.accounts], async () => {
    const tx = await db.transactions.get(txId);
    if (!tx) return;

    const source = await db.accounts.get(tx.sourceAccountId);
    if (source) {
      if (tx.type === 'expense') {
        await db.accounts.update(source.id, {
          balance: Math.round((source.balance + tx.amount) * 100) / 100,
        });
      } else if (tx.type === 'income') {
        await db.accounts.update(source.id, {
          balance: Math.round((source.balance - tx.amount) * 100) / 100,
        });
      } else if (tx.type === 'transfer') {
        await db.accounts.update(source.id, {
          balance: Math.round((source.balance + tx.amount) * 100) / 100,
        });
        if (tx.targetAccountId) {
          const target = await db.accounts.get(tx.targetAccountId);
          if (target) {
            await db.accounts.update(target.id, {
              balance: Math.round((target.balance - tx.amount) * 100) / 100,
            });
          }
        }
      }
    }

    await db.transactions.delete(txId);
  });
  await queuePendingRemoteDelete('transactions', txId);
  scheduleBackgroundAutoSync();
}

/**
 * Moves funds between a bank account's spendable balance and its nested pocket.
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

  const parent = await db.accounts.get(parentAccountId);
  const pocket = await db.accounts.get(pocketId);
  if (!parent || !pocket) {
    throw new Error('Parent bank account or pocket not found');
  }

  const isToPocket = direction === 'to_pocket';
  const sourceId = isToPocket ? parent.id : pocket.id;
  const targetId = isToPocket ? pocket.id : parent.id;
  const memo = note || (isToPocket ? `Moved to ${pocket.name} pocket` : `Withdrawn from ${pocket.name} pocket`);

  return recordTransaction({
    amount,
    currency: parent.currency,
    type: 'transfer',
    category: 'Internal Transfer',
    sourceAccountId: sourceId,
    targetAccountId: targetId,
    note: memo,
  });
}
