import test from 'node:test';
import assert from 'node:assert/strict';
import {computeTransactionBalanceDeltas} from '../ledgerEngine';
import {fromCents, toCents} from '../moneyMath';
import {
  RECENTLY_DELETED_TTL_DAYS,
  getDaysRemainingInTrash,
  pruneExpiredTombstones,
  stampSoftDelete,
  stripDeletedTombstone,
} from '../recentlyDeleted';
import {rankFrequentHabits} from '../frequentHabits';
import type {Account, RoutinePreset, Transaction} from '../../types/finance';

const SAMPLE_ACCOUNTS: Account[] = [
  {
    id: 'acc_gotyme',
    ownerId: 'u1',
    name: 'GoTyme Bank',
    preset: 'gotyme',
    accountType: 'bank',
    currency: 'PHP',
    balance: 48500.75,
    institution: 'GoTyme Bank',
    color: 'sky',
    note: '',
  },
  {
    id: 'acc_bpi',
    ownerId: 'u1',
    name: 'BPI Payroll',
    preset: 'bpi',
    accountType: 'bank',
    currency: 'PHP',
    balance: 120000.5,
    institution: 'BPI',
    color: 'rose',
    note: '',
  },
];

const FX_RATES = {PHP: 1, USD: 0.0175};

test('soft-delete -> balance reversal -> restore round-trip preserves exact centavos with zero penny drift', () => {
  const cases: Transaction[] = [
    {
      id: 'tx_coffee',
      ownerId: 'u1',
      type: 'expense',
      amount: 245.37,
      fee: 15.13,
      cashback: 4.91,
      cashbackAccountId: 'acc_gotyme',
      categoryId: 'cat_coffee',
      categoryName: 'Coffee & Snacks',
      merchant: 'Pickup Coffee',
      note: 'oat latte',
      date: '2026-12-18',
      monthKey: '2026-12',
      accountId: 'acc_gotyme',
      accountName: 'GoTyme Bank',
      currency: 'PHP',
    },
    {
      id: 'tx_transfer',
      ownerId: 'u1',
      type: 'transfer',
      amount: 3333.33,
      transferFee: 15.0,
      categoryId: 'transfer',
      categoryName: 'Transfer',
      merchant: 'Transfer BPI to GoTyme',
      note: '',
      date: '2026-12-18',
      monthKey: '2026-12',
      accountId: 'acc_bpi',
      accountName: 'BPI Payroll',
      toAccountId: 'acc_gotyme',
      toAccountName: 'GoTyme Bank',
      currency: 'PHP',
    },
    {
      id: 'tx_usd_fx',
      ownerId: 'u1',
      type: 'expense',
      amount: 19.99,
      categoryId: 'cat_subs',
      categoryName: 'Subscriptions',
      merchant: 'Cursor Pro',
      note: '',
      date: '2026-12-18',
      monthKey: '2026-12',
      accountId: 'acc_gotyme',
      accountName: 'GoTyme Bank',
      currency: 'USD',
      fxRateAtTx: 57.142857,
      baseCurrencyAtTx: 'PHP',
      baseAmountSnapshot: 1142.29,
    },
  ];

  for (const originalTx of cases) {
    const startBalances = new Map(SAMPLE_ACCOUNTS.map((a) => [a.id, toCents(a.balance)]));

    // 1. Soft-delete & reverse ledger deltas
    const tombstoned = stampSoftDelete(originalTx, '2026-12-18T08:00:00.000Z');
    assert.equal(tombstoned.deletedAt, '2026-12-18T08:00:00.000Z');

    const rollback = computeTransactionBalanceDeltas({
      tx: originalTx,
      direction: -1,
      accounts: SAMPLE_ACCOUNTS,
      creditCards: [],
      baseCurrency: 'PHP',
      fxRates: FX_RATES,
    });

    const afterDeleteAccounts = SAMPLE_ACCOUNTS.map((a) => ({
      ...a,
      balance: fromCents(toCents(a.balance) + (rollback.accountDeltasCents.get(a.id) ?? 0)),
    }));

    // Balance must have moved on delete
    assert.notEqual(
      toCents(afterDeleteAccounts[0].balance) + toCents(afterDeleteAccounts[1].balance),
      startBalances.get('acc_gotyme')! + startBalances.get('acc_bpi')! - (originalTx.type === 'transfer' ? 0 : 1)
    );

    // 2. Restore tombstone & re-apply ledger deltas
    const restored = stripDeletedTombstone(tombstoned);
    assert.equal('deletedAt' in restored, false);

    const reapply = computeTransactionBalanceDeltas({
      tx: restored,
      direction: 1,
      accounts: afterDeleteAccounts,
      creditCards: [],
      baseCurrency: 'PHP',
      fxRates: FX_RATES,
    });

    for (const acc of afterDeleteAccounts) {
      const finalCents = toCents(acc.balance) + (reapply.accountDeltasCents.get(acc.id) ?? 0);
      assert.equal(
        finalCents,
        startBalances.get(acc.id),
        `Exact centavo invariant failed on ${originalTx.id} for ${acc.id}`
      );
    }
  }
});

test('pruneExpiredTombstones enforces 30-day retention window and calculates remaining days', () => {
  const nowMs = Date.parse('2026-12-18T12:00:00.000Z');
  const baseTx: Transaction = {
    id: 'tx_base',
    ownerId: 'u1',
    type: 'expense',
    amount: 100,
    categoryId: 'cat_food',
    categoryName: 'Food',
    merchant: 'Jollibee',
    note: '',
    date: '2026-11-15',
    monthKey: '2026-11',
    currency: 'PHP',
  };

  const fresh = stampSoftDelete({...baseTx, id: 'tx_fresh'}, '2026-12-17T12:00:00.000Z'); // 1d ago -> 29d left
  const edgeKeep = stampSoftDelete({...baseTx, id: 'tx_edge'}, '2026-11-19T12:00:00.000Z'); // 29d ago -> 1d left
  const expired = stampSoftDelete({...baseTx, id: 'tx_old'}, '2026-11-18T11:59:59.000Z'); // >30d ago -> pruned
  const invalid = {...baseTx, id: 'tx_invalid', deletedAt: 'not-a-date'};

  const kept = pruneExpiredTombstones([edgeKeep, expired, fresh, invalid], nowMs);
  assert.deepEqual(
    kept.map((t) => t.id),
    ['tx_fresh', 'tx_edge']
  );

  assert.equal(getDaysRemainingInTrash(fresh.deletedAt, nowMs), RECENTLY_DELETED_TTL_DAYS - 1);
  assert.equal(getDaysRemainingInTrash(edgeKeep.deletedAt, nowMs), 1);
  assert.equal(getDaysRemainingInTrash(expired.deletedAt, nowMs), 0);
});

test('rankFrequentHabits ranks repeating recent expenses, deduplicates against routines, and skips deleted items', () => {
  const makeTx = (
    id: string,
    merchant: string,
    amount: number,
    date: string,
    extra: Partial<Transaction> = {}
  ): Transaction => ({
    id,
    ownerId: 'u1',
    type: 'expense',
    amount,
    categoryId: 'cat_coffee',
    categoryName: 'Coffee',
    merchant,
    note: '',
    date,
    monthKey: date.slice(0, 7),
    accountId: 'acc_gotyme',
    accountName: 'GoTyme Bank',
    currency: 'PHP',
    ...extra,
  });

  const routines: RoutinePreset[] = [
    {
      id: 'rt_1',
      name: 'Morning Coffee',
      icon: 'coffee',
      color: 'amber',
      legs: [{id: 'l1', label: 'Starbucks', amount: 180, categoryId: 'cat_coffee'}],
    },
  ];

  const txs: Transaction[] = [
    // Pickup Coffee x3 recent -> should rank #1
    makeTx('1', 'Pickup Coffee', 165, '2026-12-18'),
    makeTx('2', 'Pickup Coffee', 165, '2026-12-17'),
    makeTx('3', 'Pickup Coffee', 155, '2026-12-15'),
    // GrabFood x2 recent -> should rank #2
    makeTx('4', 'GrabFood', 245, '2026-12-18'),
    makeTx('5', 'GrabFood', 280, '2026-12-14'),
    // Old one-off -> ranks below recent repeating habits
    makeTx('6', 'Uniqlo', 1490, '2026-09-01'),
    // Routine duplicate -> must be filtered out
    makeTx('7', 'Starbucks', 180, '2026-12-18'),
    makeTx('8', 'Starbucks', 180, '2026-12-17'),
    // Soft-deleted -> must be excluded
    makeTx('9', 'Deleted Cafe', 300, '2026-12-18', {deletedAt: '2026-12-18T05:00:00.000Z'}),
  ];

  const chips = rankFrequentHabits({
    transactions: txs,
    routines,
    type: 'expense',
    baseCurrency: 'PHP',
    todayISO: '2026-12-18',
    limit: 5,
  });

  assert.equal(chips[0].merchant, 'Pickup Coffee');
  assert.equal(chips[0].amount, 165);
  assert.equal(chips[1].merchant, 'GrabFood');
  assert.equal(chips[1].amount, 245);
  assert.equal(chips.some((c) => c.merchant === 'Starbucks'), false);
  assert.equal(chips.some((c) => c.merchant === 'Deleted Cafe'), false);
});
