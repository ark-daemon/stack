import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateAmountExpression,
  getMerchantSuggestions,
  hasMathOperator,
  parseQuickEntry,
  suggestCategory,
} from './quickEntry';
import {STARTER_CATEGORIES} from './seedData';
import type {Account, BudgetCategory, Transaction} from '../types/finance';

const SAMPLE_ACCOUNTS: Account[] = [
  {
    id: 'acc_bpi',
    ownerId: 'u1',
    name: 'BPI Savings',
    institution: 'BPI',
    preset: 'bpi',
    accountType: 'bank',
    balance: 45000,
    currency: 'PHP',
    color: 'sky',
    note: '',
    scope: 'mine',
  },
  {
    id: 'acc_gotyme',
    ownerId: 'u1',
    name: 'GoTyme',
    institution: 'GoTyme Bank',
    preset: 'gotyme',
    accountType: 'ewallet',
    balance: 12500,
    currency: 'PHP',
    color: 'sage',
    note: '',
    scope: 'mine',
  },
];

const SAMPLE_CATEGORIES: BudgetCategory[] = [
  {
    id: 'cat_salary',
    ownerId: 'u1',
    name: 'Salary',
    monthlyLimit: 0,
    icon: 'briefcase',
    color: 'sage',
    groupId: 'income',
    categoryType: 'income',
  },
  {
    id: 'cat_food',
    ownerId: 'u1',
    name: 'Food & Dining',
    monthlyLimit: 12000,
    icon: 'utensils',
    color: 'rose',
    groupId: 'everyday',
    categoryType: 'expense',
  },
  {
    id: 'cat_coffee',
    ownerId: 'u1',
    name: 'Coffee & Snacks',
    monthlyLimit: 3000,
    icon: 'coffee',
    color: 'amber',
    groupId: 'everyday',
    categoryType: 'expense',
  },
  {
    id: 'cat_transport',
    ownerId: 'u1',
    name: 'Transport',
    monthlyLimit: 4000,
    icon: 'car',
    color: 'sky',
    groupId: 'everyday',
    categoryType: 'expense',
  },
];

test('evaluateAmountExpression evaluates safe inline math and rejects invalid input', () => {
  assert.equal(evaluateAmountExpression('145+85'), 230);
  assert.equal(evaluateAmountExpression('1200/3'), 400);
  assert.equal(evaluateAmountExpression('450*2'), 900);
  assert.equal(evaluateAmountExpression('450×2'), 900);
  assert.equal(evaluateAmountExpression('450x2'), 900);
  assert.equal(evaluateAmountExpression('500-50'), 450);
  assert.equal(evaluateAmountExpression('1.5k+250'), 1750);
  assert.equal(evaluateAmountExpression('(145+85)/2'), 115);
  assert.equal(evaluateAmountExpression('100+50*2'), 200);
  assert.equal(evaluateAmountExpression('145+'), null);
  assert.equal(evaluateAmountExpression('10/0'), null);
  assert.equal(evaluateAmountExpression('2026-11-29'), null);
  assert.equal(evaluateAmountExpression(''), null);
});

test('hasMathOperator detects arithmetic without misclassifying ISO dates or signed numbers', () => {
  assert.equal(hasMathOperator('145+85'), true);
  assert.equal(hasMathOperator('1200/3'), true);
  assert.equal(hasMathOperator('450x2'), true);
  assert.equal(hasMathOperator('1.5k×2'), true);
  assert.equal(hasMathOperator('2026-11-29'), false);
  assert.equal(hasMathOperator('+58k'), false);
  assert.equal(hasMathOperator('245'), false);
});

test('parseQuickEntry supports inline math, income prefixes, foreign currency, transfers, and ISO dates', () => {
  const mathExpense = parseQuickEntry(
    '145+85 coffee gotyme',
    SAMPLE_ACCOUNTS,
    SAMPLE_CATEGORIES,
    'PHP'
  );
  assert.equal(mathExpense.valid, true);
  assert.equal(mathExpense.type, 'expense');
  assert.equal(mathExpense.amount, 230);
  assert.equal(mathExpense.amountExpression, '145+85');
  assert.equal(mathExpense.merchant, 'Coffee');
  assert.equal(mathExpense.matchedAccount?.id, 'acc_gotyme');
  assert.equal(mathExpense.matchedCategory?.id, 'cat_coffee');

  const income = parseQuickEntry('+58k payroll bpi', SAMPLE_ACCOUNTS, SAMPLE_CATEGORIES, 'PHP');
  assert.equal(income.valid, true);
  assert.equal(income.type, 'income');
  assert.equal(income.amount, 58000);
  assert.equal(income.matchedAccount?.id, 'acc_bpi');

  const mathIncome = parseQuickEntry('+10k+2.5k freelance', SAMPLE_ACCOUNTS, SAMPLE_CATEGORIES, 'PHP');
  assert.equal(mathIncome.valid, true);
  assert.equal(mathIncome.type, 'income');
  assert.equal(mathIncome.amount, 12500);

  const transfer = parseQuickEntry(
    '3k transfer from BPI to GoTyme',
    SAMPLE_ACCOUNTS,
    SAMPLE_CATEGORIES,
    'PHP'
  );
  assert.equal(transfer.valid, true);
  assert.equal(transfer.type, 'transfer');
  assert.equal(transfer.amount, 3000);
  assert.equal(transfer.matchedAccount?.id, 'acc_bpi');
  assert.equal(transfer.matchedToAccount?.id, 'acc_gotyme');

  const fx = parseQuickEntry('1800 jpy ramen', SAMPLE_ACCOUNTS, SAMPLE_CATEGORIES, 'PHP');
  assert.equal(fx.valid, true);
  assert.equal(fx.currency, 'JPY');
  assert.equal(fx.amount, 1800);
  assert.equal(fx.merchant, 'Ramen');

  const dated = parseQuickEntry(
    '250 lunch 2026-11-29',
    SAMPLE_ACCOUNTS,
    SAMPLE_CATEGORIES,
    'PHP'
  );
  assert.equal(dated.valid, true);
  assert.equal(dated.amount, 250);
  assert.equal(dated.date, '2026-11-29');
  assert.equal(dated.amountExpression, undefined);
});

test('parseQuickEntry resolves commuter, rides, and coffee phrases against STARTER_CATEGORIES', () => {
  const starterBudgetCats: BudgetCategory[] = STARTER_CATEGORIES.map((c) => ({
    ...c,
    ownerId: 'u1',
  }));
  const starterAccounts: Account[] = [
    ...SAMPLE_ACCOUNTS,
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

  const jeep = parseQuickEntry('jeep 17', starterAccounts, starterBudgetCats, 'PHP');
  assert.equal(jeep.valid, true);
  assert.equal(jeep.amount, 17);
  assert.equal(jeep.matchedCategory?.name, 'Commute');

  const angkas = parseQuickEntry('angkas 125 gcash', starterAccounts, starterBudgetCats, 'PHP');
  assert.equal(angkas.valid, true);
  assert.equal(angkas.amount, 125);
  assert.equal(angkas.matchedAccount?.id, 'acc_gcash');
  assert.equal(angkas.matchedCategory?.name, 'Rides');

  const matcha = parseQuickEntry('matcha 180', starterAccounts, starterBudgetCats, 'PHP');
  assert.equal(matcha.valid, true);
  assert.equal(matcha.amount, 180);
  assert.equal(matcha.matchedCategory?.name, 'Coffee');
});

test('getMerchantSuggestions excludes transfers/reconciliations/exact matches and ranks prefix, count, and recency', () => {
  const txs: (Partial<Pick<Transaction, 'categoryName'>> &
    Pick<
      Transaction,
      'type' | 'merchant' | 'categoryId' | 'accountId' | 'date' | 'isReconciliation'
    >)[] = [
    {
      type: 'expense',
      merchant: 'Pickup Coffee',
      categoryId: 'cat_coffee',
      categoryName: 'Coffee',
      accountId: 'acc_gotyme',
      date: '2026-12-01',
    },
    {
      type: 'expense',
      merchant: 'Pickup Coffee',
      categoryId: 'cat_food',
      categoryName: 'Food & Dining',
      accountId: 'acc_gotyme',
      date: '2026-12-03',
    },
    {
      type: 'expense',
      merchant: 'Pickup Coffee',
      categoryId: 'cat_food',
      categoryName: 'Food & Dining',
      accountId: 'acc_gotyme',
      date: '2026-12-05',
    },
    {
      type: 'expense',
      merchant: 'Pick & Go Mart',
      categoryId: 'cat_food',
      categoryName: 'Food & Dining',
      accountId: 'acc_bpi',
      date: '2026-12-04',
    },
    {
      type: 'expense',
      merchant: 'Coffee Bean & Pick',
      categoryId: 'cat_coffee',
      categoryName: 'Coffee',
      accountId: 'acc_bpi',
      date: '2026-12-05',
    },
    {
      type: 'expense',
      merchant: 'Pick',
      categoryId: 'cat_food',
      accountId: 'acc_bpi',
      date: '2026-12-05',
    },
    {
      type: 'transfer',
      merchant: 'Pickup Transfer',
      categoryId: 'cat_transfer',
      accountId: 'acc_bpi',
      date: '2026-12-05',
    },
    {
      type: 'expense',
      isReconciliation: true,
      merchant: 'Pickup Adjust',
      categoryId: 'reconciliation',
      accountId: 'acc_bpi',
      date: '2026-12-05',
    },
    {
      type: 'income',
      merchant: 'Pick Freelance',
      categoryId: 'cat_salary',
      accountId: 'acc_bpi',
      date: '2026-12-05',
    },
  ];

  const results = getMerchantSuggestions(txs, 'expense', 'pick');
  assert.deepEqual(
    results.map((r) => r.merchant),
    ['Pickup Coffee', 'Pick & Go Mart', 'Coffee Bean & Pick']
  );
  assert.equal(results[0].count, 3);
  assert.equal(results[0].categoryId, 'cat_food');
  assert.equal(results[0].accountId, 'acc_gotyme');

  assert.deepEqual(getMerchantSuggestions(txs, 'transfer', 'pick'), []);
  assert.deepEqual(getMerchantSuggestions(txs, 'expense', 'p'), []);
});

test('parseQuickEntry detects spoken currency words and strips tokens cleanly', () => {
  const baht = parseQuickEntry('baht 105 snacks', SAMPLE_ACCOUNTS, SAMPLE_CATEGORIES, 'PHP');
  assert.equal(baht.valid, true);
  assert.equal(baht.currency, 'THB');
  assert.equal(baht.currencyMatched, true);
  assert.equal(baht.amount, 105);
  assert.equal(baht.merchant, 'Snacks');

  const yen = parseQuickEntry('1800 yen ramen', SAMPLE_ACCOUNTS, SAMPLE_CATEGORIES, 'PHP');
  assert.equal(yen.currency, 'JPY');
  assert.equal(yen.currencyMatched, true);
  assert.equal(yen.amount, 1800);
  assert.equal(yen.merchant, 'Ramen');

  const won = parseQuickEntry('won 15000 samgyup', SAMPLE_ACCOUNTS, SAMPLE_CATEGORIES, 'PHP');
  assert.equal(won.currency, 'KRW');
  assert.equal(won.currencyMatched, true);
  assert.equal(won.amount, 15000);
  assert.equal(won.merchant, 'Samgyup');

  const jollibee = parseQuickEntry(
    '145+85 jollibee',
    SAMPLE_ACCOUNTS,
    SAMPLE_CATEGORIES,
    'PHP'
  );
  assert.equal(jollibee.valid, true);
  assert.equal(jollibee.amount, 230);
  assert.equal(jollibee.amountExpression, '145+85');
  assert.equal(jollibee.matchedCategory?.id, 'cat_food');
  assert.equal(jollibee.categoryAutoMatched, true);
});

test('suggestCategory prioritizes user history before built-in PH dictionary', () => {
  const starterCats: BudgetCategory[] = STARTER_CATEGORIES.map((c) => ({...c, ownerId: 'u1'}));
  const history: Pick<
    Transaction,
    'type' | 'merchant' | 'note' | 'categoryId' | 'date' | 'isReconciliation'
  >[] = [
    {
      type: 'expense',
      merchant: 'Kanto Brew',
      note: 'Matcha refill',
      categoryId: starterCats.find((c) => c.name === 'Coffee')?.id ?? 'cat_coffee',
      date: '2026-12-05',
    },
  ];

  // Priority 1: personal history match beats generic keyword
  const fromHistory = suggestCategory('245 kanto brew', history, starterCats, 'expense');
  assert.equal(fromHistory?.source, 'history');
  assert.equal(fromHistory?.category.name, 'Coffee');

  // Priority 2: built-in PH dictionary matches Pickup Coffee, Jollibee, Meralco, Shopee, Mercury Drug
  assert.equal(
    suggestCategory('245 pickup coffee', [], starterCats, 'expense')?.category.name,
    'Coffee'
  );
  assert.equal(
    suggestCategory('145+85 jollibee', [], starterCats, 'expense')?.category.name,
    'Dining'
  );
  assert.equal(
    suggestCategory('meralco 4500', [], starterCats, 'expense')?.category.name,
    'Electric'
  );
  assert.equal(
    suggestCategory('shopee 699', [], starterCats, 'expense')?.category.name,
    'Online'
  );
  assert.equal(
    suggestCategory('mercury drug 320', [], starterCats, 'expense')?.category.name,
    'Meds'
  );
  assert.equal(
    suggestCategory('baht 105 snacks', [], starterCats, 'expense')?.category.name,
    'Snacks'
  );
  assert.equal(
    suggestCategory('chatgpt 1100', [], starterCats, 'expense')?.category.name,
    'Cloud & AI'
  );
});
