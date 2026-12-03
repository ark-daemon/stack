import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildRoutineTransactions,
  getRoutineTotal,
  getStarterRoutineTemplates,
} from './routines';
import type {Account, BudgetCategory, RoutinePreset} from '../types/finance';

const TEST_CATEGORIES: BudgetCategory[] = [
  {id: 'cat_commute', ownerId: 'u1', name: 'Commute', monthlyLimit: 0, color: 'sky', icon: 'bus', categoryType: 'expense'},
  {id: 'cat_rides', ownerId: 'u1', name: 'Rides', monthlyLimit: 0, color: 'sky', icon: 'car', categoryType: 'expense'},
  {id: 'cat_fuel', ownerId: 'u1', name: 'Fuel', monthlyLimit: 0, color: 'cobalt', icon: 'fuel', categoryType: 'expense'},
  {id: 'cat_tolls', ownerId: 'u1', name: 'Tolls & Park', monthlyLimit: 0, color: 'cobalt', icon: 'car', categoryType: 'expense'},
  {id: 'cat_coffee', ownerId: 'u1', name: 'Coffee', monthlyLimit: 0, color: 'amber', icon: 'coffee', categoryType: 'expense'},
  {id: 'cat_delivery', ownerId: 'u1', name: 'Delivery', monthlyLimit: 0, color: 'coral', icon: 'pizza', categoryType: 'expense'},
];

const TEST_ACCOUNTS: Account[] = [
  {
    id: 'acc_cash',
    ownerId: 'u1',
    name: 'Cash Wallet',
    preset: 'cash',
    accountType: 'cash',
    currency: 'PHP',
    balance: 1000,
    institution: 'Wallet',
    color: 'slate',
    note: '',
  },
  {
    id: 'acc_beep',
    ownerId: 'u1',
    name: 'Beep Card',
    preset: 'beep',
    accountType: 'stored_value',
    currency: 'PHP',
    balance: 250,
    lowBalanceThreshold: 100,
    institution: 'AF Payments',
    color: 'indigo',
    note: '',
  },
  {
    id: 'acc_gcash',
    ownerId: 'u1',
    name: 'GCash',
    preset: 'gcash',
    accountType: 'ewallet',
    currency: 'PHP',
    balance: 3000,
    institution: 'GCash',
    color: 'sky',
    note: '',
  },
];

test('getRoutineTotal sums only finite positive legs rounded cleanly', () => {
  const routine: RoutinePreset = {
    id: 'r1',
    name: 'Office Run',
    icon: 'bus',
    color: 'sky',
    legs: [
      {id: 'l1', label: 'Trike', amount: 20, categoryId: 'cat_commute'},
      {id: 'l2', label: 'Jeep', amount: 17.5, categoryId: 'cat_commute'},
      {id: 'l3', label: 'Empty', amount: 0, categoryId: 'cat_commute'},
    ],
  };
  assert.equal(getRoutineTotal(routine), 37.5);
});

test('getStarterRoutineTemplates adapts templates and binds Beep stored-value account', () => {
  const commuteTemplates = getStarterRoutineTemplates({
    style: 'commute',
    categories: TEST_CATEGORIES,
    accounts: TEST_ACCOUNTS,
  });
  assert.equal(commuteTemplates.length, 3);
  assert.equal(commuteTemplates[0].name, 'To Office (Normal)');
  const mrtLeg = commuteTemplates[0].legs.find((l) => l.label.includes('MRT'));
  assert.equal(mrtLeg?.accountId, 'acc_beep');
  assert.equal(mrtLeg?.categoryId, 'cat_commute');

  const driveTemplates = getStarterRoutineTemplates({
    style: 'drive',
    categories: TEST_CATEGORIES,
    accounts: TEST_ACCOUNTS,
  });
  assert.equal(driveTemplates[0].name, 'Drive & Toll');
});

test('buildRoutineTransactions builds per-leg drafts and filters non-positive legs', () => {
  const routine: RoutinePreset = {
    id: 'r_commute',
    name: 'To Office (Normal)',
    icon: 'bus',
    color: 'sky',
    legs: [
      {id: 'l1', label: 'Tricycle', amount: 20, categoryId: 'cat_commute', accountId: 'acc_cash', tags: ['Commute']},
      {id: 'l2', label: 'MRT', amount: 20, categoryId: 'cat_commute', accountId: 'acc_beep'},
      {id: 'l3', label: 'Skipped Leg', amount: 0, categoryId: 'cat_coffee'},
    ],
  };

  const result = buildRoutineTransactions({
    routine,
    categories: TEST_CATEGORIES,
    accounts: TEST_ACCOUNTS,
    defaultCurrency: 'PHP',
    date: '2026-12-03',
    scope: 'mine',
    loggedByName: 'Alex',
  });

  assert.equal(result.drafts.length, 2);
  assert.equal(result.total, 40);
  assert.equal(result.drafts[0].merchant, 'Tricycle');
  assert.equal(result.drafts[0].accountId, 'acc_cash');
  assert.deepEqual(result.drafts[0].tags, ['commute']);
  assert.equal(result.drafts[0].note, 'Routine: To Office (Normal)');
  assert.equal(result.drafts[1].accountId, 'acc_beep');
});
