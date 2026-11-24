import { beforeEach, describe, expect, test } from 'vitest';
import { db, type Account } from '../db';
import {
  movePocketFunds,
  reconcileAccountBalance,
  recordTransaction,
  reverseTransaction,
} from './ledger';

const SEED_ACCOUNTS: Account[] = [
  {
    id: 'bpi',
    name: 'BPI',
    type: 'bank',
    balance: 68200,
    currency: 'PHP',
    gradient: '',
  },
  {
    id: 'gotyme',
    name: 'GoTyme Bank',
    type: 'bank',
    balance: 24500,
    currency: 'PHP',
    gradient: '',
  },
  {
    id: 'pocket-gotyme-ef',
    name: 'Emergency Fund',
    type: 'bank',
    balance: 5000,
    targetAmount: 50000,
    currency: 'PHP',
    gradient: '',
    isPocket: true,
    parentAccountId: 'gotyme',
  },
  {
    id: 'crypto',
    name: 'Crypto Portfolio',
    type: 'crypto',
    balance: 2745.5,
    currency: 'USDT',
    gradient: '',
  },
];

describe('ledger double-entry and cross-currency transfers', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    await db.accounts.bulkPut(SEED_ACCOUNTS);
  });

  test('records and reverses expense and income transactions accurately', async () => {
    const expense = await recordTransaction({
      amount: 1250.75,
      currency: 'PHP',
      type: 'expense',
      category: 'Food & Dining',
      sourceAccountId: 'bpi',
      createdBy: 'You',
    });
    expect((await db.accounts.get('bpi'))?.balance).toBe(66949.25);

    const income = await recordTransaction({
      amount: 5000,
      currency: 'PHP',
      type: 'income',
      category: 'Salary',
      sourceAccountId: 'bpi',
      createdBy: 'You',
    });
    expect((await db.accounts.get('bpi'))?.balance).toBe(71949.25);

    await reverseTransaction(expense.id);
    await reverseTransaction(income.id);
    expect((await db.accounts.get('bpi'))?.balance).toBe(68200);
    expect(await db.transactions.count()).toBe(0);
  });

  test('rejects invalid amounts and same-account transfers', async () => {
    await expect(
      recordTransaction({
        amount: 0,
        currency: 'PHP',
        type: 'expense',
        category: 'General',
        sourceAccountId: 'bpi',
        createdBy: 'You',
      })
    ).rejects.toThrow();

    await expect(
      recordTransaction({
        amount: 500,
        currency: 'PHP',
        type: 'transfer',
        category: 'Internal Transfer',
        sourceAccountId: 'bpi',
        targetAccountId: 'bpi',
        createdBy: 'You',
      })
    ).rejects.toThrow();
  });

  test('converts PHP -> USDT cross-currency transfers and preserves exact reversal', async () => {
    const tx = await recordTransaction({
      amount: 5800,
      currency: 'PHP',
      type: 'transfer',
      category: 'Internal Transfer',
      sourceAccountId: 'bpi',
      targetAccountId: 'crypto',
      usdToPhpRate: 58,
      createdBy: 'You',
    });

    expect((await db.accounts.get('bpi'))?.balance).toBe(62400);
    expect((await db.accounts.get('crypto'))?.balance).toBe(2845.5);
    expect(tx.targetAmount).toBe(100);

    // Reversal must roll back exact credited targetAmount even without matching current FX
    await reverseTransaction(tx.id);
    expect((await db.accounts.get('bpi'))?.balance).toBe(68200);
    expect((await db.accounts.get('crypto'))?.balance).toBe(2745.5);
  });

  test('converts USDT -> PHP cross-currency transfers and preserves exact reversal', async () => {
    const tx = await recordTransaction({
      amount: 100,
      currency: 'USDT',
      type: 'transfer',
      category: 'Internal Transfer',
      sourceAccountId: 'crypto',
      targetAccountId: 'bpi',
      usdToPhpRate: 58,
      createdBy: 'You',
    });

    expect((await db.accounts.get('crypto'))?.balance).toBe(2645.5);
    expect((await db.accounts.get('bpi'))?.balance).toBe(74000);
    expect(tx.targetAmount).toBe(5800);

    await reverseTransaction(tx.id);
    expect((await db.accounts.get('crypto'))?.balance).toBe(2745.5);
    expect((await db.accounts.get('bpi'))?.balance).toBe(68200);
  });

  test('movePocketFunds enforces parent relationship and prevents overdrafts', async () => {
    await expect(
      movePocketFunds({
        parentAccountId: 'bpi',
        pocketId: 'pocket-gotyme-ef',
        amount: 1000,
        direction: 'to_pocket',
      })
    ).rejects.toThrow();

    await expect(
      movePocketFunds({
        parentAccountId: 'gotyme',
        pocketId: 'pocket-gotyme-ef',
        amount: 30000,
        direction: 'to_pocket',
      })
    ).rejects.toThrow(/insufficient/i);

    await expect(
      movePocketFunds({
        parentAccountId: 'gotyme',
        pocketId: 'pocket-gotyme-ef',
        amount: 6000,
        direction: 'from_pocket',
      })
    ).rejects.toThrow(/insufficient/i);

    await movePocketFunds({
      parentAccountId: 'gotyme',
      pocketId: 'pocket-gotyme-ef',
      amount: 2500,
      direction: 'to_pocket',
    });
    expect((await db.accounts.get('gotyme'))?.balance).toBe(22000);
    expect((await db.accounts.get('pocket-gotyme-ef'))?.balance).toBe(7500);
  });

  test('reconcileAccountBalance records adjustment transactions and matches target', async () => {
    const exactNoop = await reconcileAccountBalance({
      accountId: 'bpi',
      actualBalance: 68200,
    });
    expect(exactNoop).toBeNull();

    const upTx = await reconcileAccountBalance({
      accountId: 'bpi',
      actualBalance: 68285,
    });
    expect(upTx?.type).toBe('income');
    expect(upTx?.amount).toBe(85);
    expect(upTx?.category).toBe('Reconciliation');
    expect((await db.accounts.get('bpi'))?.balance).toBe(68285);

    const downTx = await reconcileAccountBalance({
      accountId: 'bpi',
      actualBalance: 68000,
      note: 'Fee adjustment',
    });
    expect(downTx?.type).toBe('expense');
    expect(downTx?.amount).toBe(285);
    expect((await db.accounts.get('bpi'))?.balance).toBe(68000);

    if (downTx) {
      await reverseTransaction(downTx.id);
      expect((await db.accounts.get('bpi'))?.balance).toBe(68285);
    }
  });
});
