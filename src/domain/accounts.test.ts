import { beforeEach, describe, expect, test } from 'vitest';
import { db, type Account } from '../db';
import {
  closePocketAndRefund,
  createPocket,
  updateAccountSpendable,
} from './accounts';

const BASE_PARENT: Account = {
  id: 'gotyme',
  name: 'GoTyme Bank',
  type: 'bank',
  balance: 24500,
  currency: 'PHP',
  gradient: '',
};

describe('accounts & savings pocket lifecycle', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    await db.accounts.put(BASE_PARENT);
  });

  test('updateAccountSpendable rounds to centavos and disables holdings auto-calc', async () => {
    await db.accounts.put({
      id: 'crypto',
      name: 'Crypto',
      type: 'crypto',
      balance: 100,
      currency: 'USDT',
      gradient: '',
      autoCalculateFromHoldings: true,
    });

    await updateAccountSpendable('crypto', 123.456, true);
    const updated = await db.accounts.get('crypto');
    expect(updated?.balance).toBe(123.46);
    expect(updated?.autoCalculateFromHoldings).toBe(false);

    await expect(updateAccountSpendable('gotyme', -10)).rejects.toThrow();
  });

  test('createPocket with initial balance deducts parent spendable and preserves Net Worth', async () => {
    const pocket = await createPocket(BASE_PARENT, {
      name: 'Japan Trip',
      initialBalance: 5000,
      targetAmount: 40000,
    });

    const freshParent = await db.accounts.get('gotyme');
    const freshPocket = await db.accounts.get(pocket.id);
    expect(freshParent?.balance).toBe(19500);
    expect(freshPocket?.balance).toBe(5000);

    // Total across parent + pocket equals original 24500 before and after closure
    await closePocketAndRefund('gotyme', freshPocket!);
    expect((await db.accounts.get('gotyme'))?.balance).toBe(24500);
    expect(await db.accounts.get(pocket.id)).toBeUndefined();
  });

  test('createPocket rejects initialBalance exceeding parent spendable balance', async () => {
    await expect(
      createPocket(BASE_PARENT, {
        name: 'Impossible Stash',
        initialBalance: 30000,
        targetAmount: 50000,
      })
    ).rejects.toThrow(/insufficient/i);

    expect((await db.accounts.get('gotyme'))?.balance).toBe(24500);
    expect(await db.accounts.count()).toBe(1);
  });
});
