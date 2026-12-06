import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DICTIONARY_TERM_COUNT,
  resolveCategoryForBucket,
  suggestCategory,
} from './autoCategorize';
import {
  applyMerchantAutocomplete,
  getMergedMerchantAutocomplete,
  resolveCatalogMerchant,
} from './merchantCatalog';
import {searchCurrencies} from './currencyMeta';
import {parseQuickEntry} from './quickEntry';
import {STARTER_CATEGORIES} from './seedData';
import type {Account, BudgetCategory, Transaction} from '../types/finance';

const STARTER_CATS: BudgetCategory[] = STARTER_CATEGORIES.map((c) => ({
  ...c,
  ownerId: 'u1',
}));

const ACCOUNTS: Account[] = [
  {
    id: 'acc_gotyme',
    ownerId: 'u1',
    name: 'GoTyme',
    institution: 'GoTyme Bank',
    preset: 'gotyme',
    accountType: 'bank',
    currency: 'PHP',
    balance: 20000,
    color: 'teal',
    note: '',
  },
];

test('auto-category dictionary contains 500+ curated PH and everyday terms', () => {
  assert.ok(
    DICTIONARY_TERM_COUNT >= 500,
    `Expected >= 500 dictionary terms, got ${DICTIONARY_TERM_COUNT}`
  );
});

test('multi-word precedence beats single words and avoids collisions', () => {
  const waterBill = suggestCategory('1200 water bill', [], STARTER_CATS, 'expense');
  assert.equal(waterBill?.category.name, 'Water');

  const waterRefill = suggestCategory('50 water refill', [], STARTER_CATS, 'expense');
  assert.equal(waterRefill?.category.name, 'Coffee');

  const grabFood = suggestCategory('450 grabfood', [], STARTER_CATS, 'expense');
  assert.equal(grabFood?.category.name, 'Delivery');

  const grabRide = suggestCategory('180 grab', [], STARTER_CATS, 'expense');
  assert.equal(grabRide?.category.name, 'Rides');

  const carInsurance = suggestCategory('2500 car insurance', [], STARTER_CATS, 'expense');
  assert.equal(carInsurance?.category.name, 'Insurance');

  const palengke = suggestCategory('800 palengke', [], STARTER_CATS, 'expense');
  assert.equal(palengke?.category.name, 'Groceries');

  const taho = suggestCategory('65 taho', [], STARTER_CATS, 'expense');
  assert.equal(taho?.category.name, 'Snacks');

  const petron = suggestCategory('350 petron', [], STARTER_CATS, 'expense');
  assert.equal(petron?.category.name, 'Fuel');
});

test('short-token word boundaries prevent false positives inside unrelated words', () => {
  const husbandGift = suggestCategory('500 husband gift', [], STARTER_CATS, 'expense');
  assert.equal(husbandGift?.category.name, 'Gifts');
  assert.notEqual(husbandGift?.category.name, 'Coffee');

  const sbExact = suggestCategory('185 sb', [], STARTER_CATS, 'expense');
  assert.equal(sbExact?.category.name, 'Coffee');

  const palFlight = suggestCategory('5000 pal', [], STARTER_CATS, 'expense');
  assert.equal(palFlight?.category.name, 'Travel');

  const snackPack = suggestCategory('120 snack pack', [], STARTER_CATS, 'expense');
  assert.equal(snackPack?.category.name, 'Snacks');
});

test('merchant autocomplete ranks user history first, preserves math/currency/wallets, and resolves logos', () => {
  // Built-in catalog match for "180 jolli"
  const builtIn = getMergedMerchantAutocomplete({
    rawInput: '180 jolli',
    type: 'expense',
    transactions: [],
    categories: STARTER_CATS,
    resolveCategoryForBucket,
  });
  assert.equal(builtIn[0]?.merchant, 'Jollibee');
  assert.equal(builtIn[0]?.categoryName, 'Dining');
  assert.equal(builtIn[0]?.brandId, 'jollibee');

  // Fragment replacement preserves numbers, math expressions, currency tokens, and wallet tokens
  assert.equal(applyMerchantAutocomplete('180 jolli', 'Jollibee'), '180 Jollibee');
  assert.equal(applyMerchantAutocomplete('145+85 mcdo', "McDonald's"), "145+85 McDonald's");
  assert.equal(applyMerchantAutocomplete('baht 105 starb', 'Starbucks'), 'baht 105 Starbucks');
  assert.equal(
    applyMerchantAutocomplete('245 jolli gotyme', 'Jollibee', ['gotyme']),
    '245 Jollibee gotyme'
  );

  // Parsed completed input sets category and resolves catalog logo
  const parsedCompleted = parseQuickEntry('180 Jollibee', ACCOUNTS, STARTER_CATS, 'PHP');
  assert.equal(parsedCompleted.valid, true);
  assert.equal(parsedCompleted.amount, 180);
  assert.equal(parsedCompleted.merchant, 'Jollibee');
  assert.equal(parsedCompleted.matchedCategory?.name, 'Dining');
  assert.equal(resolveCatalogMerchant(parsedCompleted.merchant)?.brandId, 'jollibee');
  assert.equal(resolveCatalogMerchant('taho'), null);

  // User history outranks built-in catalog defaults
  const userTxs: Pick<
    Transaction,
    'type' | 'merchant' | 'categoryId' | 'categoryName' | 'accountId' | 'date' | 'isReconciliation'
  >[] = [
    {
      type: 'expense',
      merchant: 'Jollibee BGC',
      categoryId: 'sub_food_snacks',
      categoryName: 'Snacks',
      accountId: 'acc_gotyme',
      date: '2026-12-06',
    },
    {
      type: 'expense',
      merchant: 'Jollibee BGC',
      categoryId: 'sub_food_snacks',
      categoryName: 'Snacks',
      accountId: 'acc_gotyme',
      date: '2026-12-07',
    },
  ];
  const withHistory = getMergedMerchantAutocomplete({
    rawInput: '180 jolli',
    type: 'expense',
    transactions: userTxs,
    categories: STARTER_CATS,
    resolveCategoryForBucket,
  });
  assert.equal(withHistory[0]?.source, 'history');
  assert.equal(withHistory[0]?.merchant, 'Jollibee BGC');
  assert.equal(withHistory[0]?.categoryName, 'Snacks');
});

test('currency multi-field search matches ISO code, full name, country/demonym aliases, and symbols', () => {
  for (const q of ['baht', 'thailand', 'thai', '฿', 'thb']) {
    const res = searchCurrencies(q);
    assert.equal(res[0]?.code, 'THB', `Expected THB first for query "${q}", got ${res[0]?.code}`);
    assert.equal(res[0]?.name, 'Thai Baht');
  }

  assert.equal(searchCurrencies('japan')[0]?.code, 'JPY');
  assert.equal(searchCurrencies('yen')[0]?.code, 'JPY');
  assert.equal(searchCurrencies('korea')[0]?.code, 'KRW');
  assert.equal(searchCurrencies('won')[0]?.code, 'KRW');
  assert.equal(searchCurrencies('dubai')[0]?.code, 'AED');
  assert.equal(searchCurrencies('uae')[0]?.code, 'AED');
  assert.equal(searchCurrencies('dirham')[0]?.code, 'AED');
  assert.equal(searchCurrencies('uk')[0]?.code, 'GBP');
  assert.equal(searchCurrencies('pound')[0]?.code, 'GBP');
  assert.equal(searchCurrencies('vietnam')[0]?.code, 'VND');
  assert.equal(searchCurrencies('dong')[0]?.code, 'VND');
  assert.equal(searchCurrencies('₱')[0]?.code, 'PHP');
});
