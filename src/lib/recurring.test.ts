import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceDateByCadence} from './format';
import {
  computeNextRecurringState,
  findMatchingRecurringItem,
  getRecurringMonthDays,
  isRecurringCompleted,
} from './recurring';
import {RECURRING_CADENCE_META, type RecurringItem} from '../types/finance';

test('advanceDateByCadence advances daily schedules by 1 day including month rollover', () => {
  assert.equal(advanceDateByCadence('2026-11-24', 'daily'), '2026-11-25');
  assert.equal(advanceDateByCadence('2026-11-30', 'daily'), '2026-12-01');
  assert.equal(advanceDateByCadence('2026-12-31', 'daily'), '2027-01-01');
});

test('RECURRING_CADENCE_META includes daily option with sensible monthly multiplier', () => {
  assert.equal(RECURRING_CADENCE_META.daily.label, 'Daily');
  assert.equal(RECURRING_CADENCE_META.daily.shortLabel, 'Daily');
  assert.ok(RECURRING_CADENCE_META.daily.monthlyMultiplier >= 30);
});

test('getRecurringMonthDays populates daily recurring items from nextDueDate onward', () => {
  assert.deepEqual(
    getRecurringMonthDays(
      {cadence: 'daily', nextDueDate: '2026-11-28', status: 'active'},
      '2026-11'
    ),
    [28, 29, 30]
  );

  // Future start month has no occurrences in earlier month
  assert.deepEqual(
    getRecurringMonthDays(
      {cadence: 'daily', nextDueDate: '2026-12-02', status: 'active'},
      '2026-11'
    ),
    []
  );

  // Earlier start month fills entire viewed month
  const decDays = getRecurringMonthDays(
    {cadence: 'daily', nextDueDate: '2026-11-15', status: 'active'},
    '2026-12'
  );
  assert.equal(decDays.length, 31);
  assert.equal(decDays[0], 1);
  assert.equal(decDays[30], 31);
});

test('findMatchingRecurringItem matches logged transaction by scope, type, and merchant', () => {
  const schedules: RecurringItem[] = [
    {
      id: 'rec_1',
      ownerId: 'u1',
      title: 'Spotify Duo',
      type: 'expense',
      amount: 214,
      currency: 'PHP',
      cadence: 'monthly',
      nextDueDate: '2026-12-01',
      categoryId: 'cat_sub',
      categoryName: 'Subscriptions',
      status: 'active',
      note: '',
      scope: 'mine',
    },
  ];

  assert.equal(
    findMatchingRecurringItem(
      {type: 'expense', merchant: '  spotify duo ', scope: 'mine'},
      schedules
    )?.id,
    'rec_1'
  );

  assert.equal(
    findMatchingRecurringItem(
      {type: 'expense', merchant: 'Spotify Duo', scope: 'together'},
      schedules
    ),
    null
  );

  assert.equal(
    findMatchingRecurringItem(
      {type: 'transfer', merchant: 'Spotify Duo', scope: 'mine'},
      schedules
    ),
    null
  );
});

test('computeNextRecurringState and isRecurringCompleted enforce payments, total, and until_date end conditions', () => {
  // Payments cap: 3 payments total, on 2nd already -> 3rd pauses schedule
  const byPayments = computeNextRecurringState({
    cadence: 'monthly',
    nextDueDate: '2026-12-01',
    amount: 1000,
    endCondition: 'payments',
    maxPayments: 3,
    completedPayments: 2,
    completedTotalAmount: 2000,
    status: 'active',
  });
  assert.equal(byPayments.completedPayments, 3);
  assert.equal(byPayments.reachedEnd, true);
  assert.equal(byPayments.status, 'paused');

  // Total cap: reaches 5000 limit
  const byTotal = computeNextRecurringState({
    cadence: 'monthly',
    nextDueDate: '2026-12-01',
    amount: 2500,
    endCondition: 'total',
    maxTotalAmount: 5000,
    completedPayments: 1,
    completedTotalAmount: 2500,
    status: 'active',
  });
  assert.equal(byTotal.completedTotalAmount, 5000);
  assert.equal(byTotal.reachedEnd, true);
  assert.equal(byTotal.status, 'paused');

  // Until date: advancing past endDate pauses schedule
  const byDate = computeNextRecurringState({
    cadence: 'monthly',
    nextDueDate: '2026-12-15',
    amount: 500,
    endCondition: 'until_date',
    endDate: '2026-12-31',
    completedPayments: 0,
    completedTotalAmount: 0,
    status: 'active',
  });
  assert.equal(byDate.nextDueDate, '2027-01-15');
  assert.equal(byDate.reachedEnd, true);
  assert.equal(byDate.status, 'paused');

  // Forever never completes
  assert.equal(
    isRecurringCompleted({
      endCondition: 'forever',
      nextDueDate: '2027-01-15',
      completedPayments: 99,
      completedTotalAmount: 999999,
    }),
    false
  );
});
