import assert from 'node:assert/strict';
import test from 'node:test';
import {isAccountExcludedFromSafeToSpend} from '../ledgerEngine';
import {
  WALLET_QR_MAX_EDGE,
  WALLET_QR_QUALITY,
  buildWalletQrStoragePath,
  compressWalletQrWithEncoder,
} from '../receiptImage';
import {
  computeWalletCategoryDistribution,
  computeWalletMonthlyNetFlow,
  computeWalletRestOfMonthCashflow,
  computeWalletSevenDayActivity,
  computeWalletsHubTotals,
  reorderAccountList,
  sortAccountsByOrder,
} from '../walletStats';
import type {Account, BudgetCategory, Pocket, RecurringItem, Transaction} from '../../types/finance';

function makeAccount(overrides: Partial<Account>): Account {
  return {
    id: overrides.id ?? 'acc_1',
    name: overrides.name ?? 'GoTyme Bank',
    institution: overrides.institution ?? 'GoTyme',
    preset: overrides.preset ?? 'gotyme',
    accountType: overrides.accountType ?? 'bank',
    currency: overrides.currency ?? 'PHP',
    balance: overrides.balance ?? 10000,
    color: overrides.color ?? 'indigo',
    note: overrides.note ?? '',
    scope: overrides.scope ?? 'mine',
    ownerId: overrides.ownerId ?? 'u1',
    ...overrides,
  };
}

test('Pass 4G: excludeFromTotal removes wallet & its pockets from Wallets Hub total and Safe-to-Spend', () => {
  const included = makeAccount({id: 'a1', name: 'BPI', balance: 20000});
  const excluded = makeAccount({
    id: 'a2',
    name: 'Hidden Stash',
    balance: 50000,
    excludeFromTotal: true,
  });
  const pockets: Pocket[] = [
    {id: 'p1', accountId: 'a1', name: 'Bills', balance: 5000, targetAmount: 0, note: '', ownerId: 'u1'},
    {id: 'p2', accountId: 'a2', name: 'Emergency', balance: 15000, targetAmount: 0, note: '', ownerId: 'u1'},
  ];

  const totals = computeWalletsHubTotals({
    accounts: [included, excluded],
    pockets,
    creditCards: [],
    convertToBase: (amount) => amount,
  });

  assert.equal(totals.spendableBase, 20000);
  assert.equal(totals.pocketsBase, 5000);
  assert.equal(totals.combinedBase, 25000);
  assert.equal(totals.visiblePocketCount, 1);
  assert.equal(totals.excludedCount, 1);

  assert.equal(isAccountExcludedFromSafeToSpend(included), false);
  assert.equal(isAccountExcludedFromSafeToSpend(excluded), true);
});

test('Pass 4G: deterministic wallet ordering via sortAccountsByOrder and reorderAccountList', () => {
  const a = makeAccount({id: 'a', name: 'A', sortOrder: 2});
  const b = makeAccount({id: 'b', name: 'B', sortOrder: 0});
  const c = makeAccount({id: 'c', name: 'C', sortOrder: 1});
  const d = makeAccount({id: 'd', name: 'D'});

  const sorted = sortAccountsByOrder([a, b, c, d]);
  assert.deepEqual(
    sorted.map((x) => x.id),
    ['b', 'c', 'a', 'd']
  );

  const moved = reorderAccountList(sorted, 2, 0);
  assert.deepEqual(
    moved.map((x) => x.id),
    ['a', 'b', 'c', 'd']
  );
  assert.deepEqual(
    moved.map((x) => x.sortOrder),
    [0, 1, 2, 3]
  );
});

test('Pass 4G: computeWalletCategoryDistribution buckets top categories + Other and sums to 100%', () => {
  const categories: BudgetCategory[] = [
    {id: 'food', ownerId: 'u1', name: 'Food', color: 'amber', icon: 'utensils', monthlyLimit: 0},
    {id: 'groceries', ownerId: 'u1', name: 'Groceries', color: 'teal', icon: 'shopping-cart', monthlyLimit: 0},
    {id: 'transport', ownerId: 'u1', name: 'Transport', color: 'sky', icon: 'car', monthlyLimit: 0},
    {id: 'bills', ownerId: 'u1', name: 'Bills', color: 'rose', icon: 'receipt', monthlyLimit: 0},
    {id: 'fun', ownerId: 'u1', name: 'Fun', color: 'indigo', icon: 'sparkles', monthlyLimit: 0},
    {id: 'misc', ownerId: 'u1', name: 'Misc', color: 'slate', icon: 'tag', monthlyLimit: 0},
  ];
  const baseTx: Omit<Transaction, 'id' | 'amount' | 'categoryId' | 'categoryName'> = {
    currency: 'PHP',
    date: '2026-12-10',
    monthKey: '2026-12',
    accountId: 'a1',
    ownerId: 'u1',
    note: '',
    type: 'expense',
    merchant: 'Test',
    createdAt: '2026-12-10T00:00:00Z',
  };
  const txs: Transaction[] = [
    {...baseTx, id: '1', amount: 400, categoryId: 'food', categoryName: 'Food'},
    {...baseTx, id: '2', amount: 300, categoryId: 'groceries', categoryName: 'Groceries'},
    {...baseTx, id: '3', amount: 150, categoryId: 'transport', categoryName: 'Transport'},
    {...baseTx, id: '4', amount: 100, categoryId: 'bills', categoryName: 'Bills'},
    {...baseTx, id: '5', amount: 30, categoryId: 'fun', categoryName: 'Fun'},
    {...baseTx, id: '6', amount: 20, categoryId: 'misc', categoryName: 'Misc'},
    // Other wallet should be ignored
    {...baseTx, id: '7', accountId: 'a2', amount: 9999, categoryId: 'food', categoryName: 'Food'},
  ];

  const dist = computeWalletCategoryDistribution({
    transactions: txs,
    categories,
    accountId: 'a1',
    mode: 'expense',
  });

  assert.equal(dist.total, 1000);
  assert.equal(dist.slices.length, 4);
  assert.equal(dist.slices[0].name, 'Food');
  assert.equal(dist.slices[3].name, 'Other');
  assert.equal(dist.slices[3].amount, 150);
  const pctSum = dist.slices.reduce((sum, s) => sum + s.percent, 0);
  assert.equal(pctSum, 100);
});

test('Pass 4G: computeWalletRestOfMonthCashflow sums active wallet recurring items due in rest of month', () => {
  const baseRec: Omit<RecurringItem, 'id' | 'title' | 'type' | 'amount' | 'nextDueDate' | 'accountId' | 'status'> = {
    currency: 'PHP',
    cadence: 'monthly',
    categoryId: 'bills',
    categoryName: 'Bills',
    ownerId: 'u1',
    note: '',
  };
  const recurringItems: RecurringItem[] = [
    {
      ...baseRec,
      id: 'r1',
      title: 'Paycheck',
      type: 'income',
      amount: 35000,
      nextDueDate: '2026-12-25',
      accountId: 'a1',
      status: 'active',
    },
    {
      ...baseRec,
      id: 'r2',
      title: 'Internet',
      type: 'expense',
      amount: 1699,
      nextDueDate: '2026-12-20',
      accountId: 'a1',
      status: 'active',
    },
    {
      ...baseRec,
      id: 'r3',
      title: 'Paused Sub',
      type: 'expense',
      amount: 500,
      nextDueDate: '2026-12-22',
      accountId: 'a1',
      status: 'paused',
    },
    {
      ...baseRec,
      id: 'r4',
      title: 'Other Wallet Bill',
      type: 'expense',
      amount: 9000,
      nextDueDate: '2026-12-24',
      accountId: 'a2',
      status: 'active',
    },
    {
      ...baseRec,
      id: 'r5',
      title: 'Next Month Bill',
      type: 'expense',
      amount: 4000,
      nextDueDate: '2027-01-05',
      accountId: 'a1',
      status: 'active',
    },
  ];

  const rest = computeWalletRestOfMonthCashflow({
    recurringItems,
    accountId: 'a1',
    todayISO: '2026-12-18',
  });

  assert.equal(rest.expectedIn, 35000);
  assert.equal(rest.expectedOut, 1699);
  assert.equal(rest.inCount, 1);
  assert.equal(rest.outCount, 1);
});

test('Pass 4G: 7-day activity bars and monthly net flow compute accurately per wallet', () => {
  const txs: Transaction[] = [
    {
      id: 't1',
      type: 'income',
      amount: 10000,
      currency: 'PHP',
      date: '2026-12-15',
      monthKey: '2026-12',
      accountId: 'a1',
      ownerId: 'u1',
      note: '',
      categoryId: 'salary',
      categoryName: 'Salary',
      merchant: 'Payroll',
      createdAt: '2026-12-15T09:00:00Z',
    },
    {
      id: 't2',
      type: 'expense',
      amount: 2500,
      currency: 'PHP',
      date: '2026-12-18',
      monthKey: '2026-12',
      accountId: 'a1',
      ownerId: 'u1',
      note: '',
      categoryId: 'food',
      categoryName: 'Food',
      merchant: 'Dinner',
      createdAt: '2026-12-18T19:00:00Z',
    },
    {
      id: 't3',
      type: 'transfer',
      amount: 1500,
      currency: 'PHP',
      date: '2026-12-17',
      monthKey: '2026-12',
      accountId: 'a2',
      toAccountId: 'a1',
      ownerId: 'u1',
      note: '',
      categoryId: 'transfer',
      categoryName: 'Transfer',
      merchant: 'Top-up',
      createdAt: '2026-12-17T10:00:00Z',
    },
  ];

  const days = computeWalletSevenDayActivity({
    transactions: txs,
    accountId: 'a1',
    todayISO: '2026-12-18',
  });
  assert.equal(days.length, 7);
  assert.equal(days[6].date, '2026-12-18');
  assert.equal(days[6].outflow, 2500);
  assert.equal(days[5].inflow, 1500);
  assert.equal(days[3].inflow, 10000);

  const net = computeWalletMonthlyNetFlow({
    transactions: txs,
    accountId: 'a1',
    monthKey: '2026-12',
  });
  assert.equal(net.inflow, 11500);
  assert.equal(net.outflow, 2500);
  assert.equal(net.net, 9000);
  assert.equal(net.direction, 'in');
});

test('Pass 4G: Wallet QR storage path and high-contrast compression (1024px, 0.85 WebP + Safari JPEG fallback)', async () => {
  assert.equal(
    buildWalletQrStoragePath({
      scope: 'mine',
      userId: 'user_123',
      accountId: 'acc_gotyme',
      ext: 'webp',
    }),
    'personal/user_123/wallet-qr-acc_gotyme.webp'
  );
  assert.equal(
    buildWalletQrStoragePath({
      scope: 'together',
      userId: 'user_123',
      spaceId: 'space_home',
      accountId: 'acc_bpi',
      ext: 'jpg',
    }),
    'shared/space_home/wallet-qr-acc_bpi.jpg'
  );

  // Safari PNG fallback guard: when encoder returns PNG for image/webp, falls back to JPEG at 0.85
  const calls: {mime: string; quality: number; w: number; h: number}[] = [];
  const safariResult = await compressWalletQrWithEncoder(2048, 2048, async (attempt) => {
    calls.push({
      mime: attempt.mime,
      quality: attempt.quality,
      w: attempt.width,
      h: attempt.height,
    });
    if (attempt.mime === 'image/webp') {
      return {blob: new Blob([new Uint8Array(40_000)], {type: 'image/png'}), type: 'image/png', size: 40_000};
    }
    return {blob: new Blob([new Uint8Array(64_000)], {type: 'image/jpeg'}), type: 'image/jpeg', size: 64_000};
  });
  assert.equal(safariResult.mime, 'image/jpeg');
  assert.equal(safariResult.width, WALLET_QR_MAX_EDGE);
  assert.equal(safariResult.height, WALLET_QR_MAX_EDGE);
  assert.equal(calls[0].quality, WALLET_QR_QUALITY);
  assert.equal(calls[1].mime, 'image/jpeg');
  assert.equal(calls[1].quality, WALLET_QR_QUALITY);

  // Rejects files still exceeding 500 KB
  await assert.rejects(
    () =>
      compressWalletQrWithEncoder(1024, 1024, async (attempt) => ({
        blob: new Blob([new Uint8Array(600 * 1024)], {type: attempt.mime}),
        type: attempt.mime,
        size: 600 * 1024,
      })),
    /500 KB/i
  );
});
