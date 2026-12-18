import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildStarterPaydaySplitPlan,
  computePaydaySplitBreakdown,
  getExactPaydayStatus,
  isPaydayWindow,
} from './paydaySplit';
import type {Account, Goal, PaydaySplitItem, Pocket} from '../types/finance';

const ACCOUNTS: Account[] = [
  {
    id: 'acc_bpi',
    ownerId: 'u1',
    name: 'BPI Payroll',
    preset: 'bpi',
    accountType: 'bank',
    currency: 'PHP',
    balance: 15000,
    institution: 'BPI',
    color: 'rose',
    note: '',
  },
  {
    id: 'acc_gotyme',
    ownerId: 'u1',
    name: 'GoTyme Bank',
    preset: 'gotyme',
    accountType: 'bank',
    currency: 'PHP',
    balance: 40000,
    institution: 'GoTyme',
    color: 'teal',
    note: '',
  },
  {
    id: 'acc_gcash',
    ownerId: 'u1',
    name: 'GCash',
    preset: 'gcash',
    accountType: 'ewallet',
    currency: 'PHP',
    balance: 2000,
    institution: 'GCash',
    color: 'sky',
    note: '',
  },
];

const POCKETS: Pocket[] = [
  {
    id: 'pkt_ef',
    ownerId: 'u1',
    accountId: 'acc_gotyme',
    name: 'Emergency Fund',
    balance: 50000,
    targetAmount: 100000,
    note: '',
  },
];

const GOALS: Goal[] = [
  {
    id: 'goal_trip',
    ownerId: 'u1',
    name: 'Japan Trip',
    targetAmount: 80000,
    currentAmount: 20000,
    currency: 'PHP',
    status: 'active',
    color: 'indigo',
    icon: 'plane',
    note: '',
  },
];

test('computePaydaySplitBreakdown calculates percent and fixed rows and detects over-allocation', () => {
  const items: PaydaySplitItem[] = [
    {id: '1', label: 'Bills', kind: 'keep', mode: 'percent', value: 40, enabled: true},
    {id: '2', label: 'Savings', kind: 'transfer', mode: 'percent', value: 25, targetAccountId: 'acc_gotyme', enabled: true},
    {id: '3', label: 'MeFund', kind: 'transfer', mode: 'fixed', value: 3000, targetAccountId: 'acc_gcash', enabled: true},
    {id: '4', label: 'Disabled', kind: 'keep', mode: 'percent', value: 50, enabled: false},
  ];

  const breakdown = computePaydaySplitBreakdown(20000, items);
  assert.equal(breakdown.rows[0].computedAmount, 8000);
  assert.equal(breakdown.rows[1].computedAmount, 5000);
  assert.equal(breakdown.rows[2].computedAmount, 3000);
  assert.equal(breakdown.rows[3].computedAmount, 0);
  assert.equal(breakdown.allocatedTotal, 16000);
  assert.equal(breakdown.unallocatedRemainder, 4000);
  assert.equal(breakdown.isOverAllocated, false);
  assert.equal(breakdown.allocatedPct, 80);

  const over = computePaydaySplitBreakdown(10000, [
    {id: 'a', label: 'Too much', kind: 'keep', mode: 'percent', value: 110, enabled: true},
  ]);
  assert.equal(over.isOverAllocated, true);
  assert.equal(over.unallocatedRemainder, -1000);
});

test('buildStarterPaydaySplitPlan binds payroll source, digital bank, pocket, and e-wallet for regular and bonus presets', () => {
  const regular = buildStarterPaydaySplitPlan({
    accounts: ACCOUNTS,
    pockets: POCKETS,
    goals: GOALS,
    variant: 'regular',
  });
  assert.equal(regular.sourceAccountId, 'acc_bpi');
  assert.equal(regular.items.length, 4);
  assert.equal(regular.items[1].kind, 'transfer');
  assert.equal(regular.items[1].targetAccountId, 'acc_gotyme');
  assert.equal(regular.items[2].kind, 'pocket');
  assert.equal(regular.items[2].targetPocketId, 'pkt_ef');
  assert.equal(regular.items[3].kind, 'transfer');
  assert.equal(regular.items[3].targetAccountId, 'acc_gcash');

  const bonus = buildStarterPaydaySplitPlan({
    accounts: ACCOUNTS,
    pockets: POCKETS,
    goals: GOALS,
    variant: 'bonus',
  });
  assert.equal(bonus.items.length, 3);
  assert.equal(bonus.items[1].kind, 'goal');
  assert.equal(bonus.items[1].targetGoalId, 'goal_trip');
});

test('isPaydayWindow detects semi-monthly and month-end clamped windows and respects recent split cooldown', () => {
  // 15th & 30th: Dec 14 (-1d), Dec 15 (0d), Dec 17 (+2d) -> true; Dec 18 (+3d) -> false
  assert.equal(isPaydayWindow('2026-12-14', {preset: '15_30'}), true);
  assert.equal(isPaydayWindow('2026-12-15', {preset: '15_30'}), true);
  assert.equal(isPaydayWindow('2026-12-17', {preset: '15_30'}), true);
  assert.equal(isPaydayWindow('2026-12-18', {preset: '15_30'}), false);

  // Cooldown: already split on Dec 15 -> suppresses Dec 16 nudge
  assert.equal(isPaydayWindow('2026-12-16', {preset: '15_30'}, '2026-12-15'), false);

  // Feb non-leap month-end clamp: 30th clamps to Feb 28
  assert.equal(isPaydayWindow('2026-02-28', {preset: '15_30'}), true);

  // Irregular / biweekly returns false (no fixed calendar day trigger)
  assert.equal(isPaydayWindow('2026-12-15', {preset: 'irregular'}), false);
});

test('getExactPaydayStatus clamps payday strictly to the exact date and 1 day prior', () => {
  assert.deepEqual(getExactPaydayStatus('2026-12-14', {preset: '15_30'}), {
    isExactPayday: false,
    isPaydayTomorrow: true,
  });
  assert.deepEqual(getExactPaydayStatus('2026-12-15', {preset: '15_30'}), {
    isExactPayday: true,
    isPaydayTomorrow: false,
  });
  // Dec 16 & Dec 17 must NOT stay in payday mode
  assert.deepEqual(getExactPaydayStatus('2026-12-16', {preset: '15_30'}), {
    isExactPayday: false,
    isPaydayTomorrow: false,
  });
  assert.deepEqual(getExactPaydayStatus('2026-12-17', {preset: '15_30'}), {
    isExactPayday: false,
    isPaydayTomorrow: false,
  });
  // Month-end clamp in February (non-leap)
  assert.deepEqual(getExactPaydayStatus('2026-02-28', {preset: '15_30'}), {
    isExactPayday: true,
    isPaydayTomorrow: false,
  });
});
