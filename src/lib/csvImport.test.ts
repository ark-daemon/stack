import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAutoCategoryInput,
  buildColumnMappingForPreset,
  buildCsvImportPreview,
  buildSampleCsvTemplate,
  detectCsvPreset,
  inferSlashDateOrder,
  parseCsvDate,
  parseCsvNumber,
  parseCsvText,
} from './csvImport';
import type {Account, BudgetCategory, CreditCard, Transaction} from '../types/finance';

const TEST_ACCOUNTS: Account[] = [
  {
    id: 'acc_bpi',
    ownerId: 'u1',
    name: 'BPI Payroll',
    preset: 'bpi',
    accountType: 'bank',
    currency: 'PHP',
    balance: 45000,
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
    balance: 12000,
    institution: 'GoTyme',
    color: 'cyan',
    note: '',
  },
];

const TEST_CARDS: CreditCard[] = [
  {
    id: 'card_bpi',
    ownerId: 'u1',
    name: 'BPI Visa Signature',
    issuer: 'BPI',
    creditLimit: 150000,
    statementBalance: 4200,
    currency: 'PHP',
    statementDay: 15,
    dueDay: 5,
    note: '',
  },
];

const TEST_CATEGORIES: BudgetCategory[] = [
  {
    id: 'cat_food',
    ownerId: 'u1',
    name: 'Food & Groceries',
    monthlyLimit: 12000,
    color: 'amber',
    icon: 'utensils',
    categoryType: 'expense',
  },
  {
    id: 'cat_coffee',
    ownerId: 'u1',
    name: 'Coffee & Snacks',
    monthlyLimit: 2500,
    color: 'ochre',
    icon: 'coffee',
    categoryType: 'expense',
  },
  {
    id: 'cat_salary',
    ownerId: 'u1',
    name: 'Salary',
    monthlyLimit: 0,
    color: 'sage',
    icon: 'briefcase',
    categoryType: 'income',
  },
];

const TEST_EXISTING_TXS: Transaction[] = [
  {
    id: 'tx_existing_1',
    ownerId: 'u1',
    type: 'expense',
    amount: 185,
    categoryId: 'cat_coffee',
    categoryName: 'Coffee & Snacks',
    merchant: 'Specialty Coffee',
    note: '',
    date: '2026-11-28',
    monthKey: '2026-11',
    accountId: 'acc_gotyme',
    accountName: 'GoTyme Bank',
    currency: 'PHP',
  },
];

test('parseCsvText handles BOM, quoted commas, embedded newlines, formula unescaping, and stakd combined sections', () => {
  const combinedCsv = [
    '\uFEFFTRANSACTIONS',
    'Date,Type,Merchant,Category,Account,Amount,Note',
    '2026-11-28,expense,"=Starbucks, BGC",Coffee & Snacks,GoTyme Bank,-185,"Line 1',
    'Line 2 ""quoted"""',
    "2026-11-29,income,'=Payroll Bonus,Salary,BPI Payroll,5000,Year-end",
    '',
    'PORTFOLIO HOLDINGS',
    'Asset Class,Name,Market Value',
    'stocks,S&P 500,100000',
  ].join('\r\n');

  const parsed = parseCsvText(combinedCsv);
  assert.equal(parsed.detectedStakdCombined, true);
  assert.equal(parsed.delimiter, ',');
  assert.deepEqual(parsed.headers, ['Date', 'Type', 'Merchant', 'Category', 'Account', 'Amount', 'Note']);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0][2], '=Starbucks, BGC');
  assert.equal(parsed.rows[0][6], 'Line 1\nLine 2 "quoted"');
  // Unescapes formula protection prefix "'" only before [=+-@]
  assert.equal(parsed.rows[1][2], '=Payroll Bonus');
});

test('parseCsvText supports semicolon and tab delimiters cleanly', () => {
  const semiCsv = 'Date;Merchant;Amount\n28/11/2026;Landers;-1.250,50';
  const parsedSemi = parseCsvText(semiCsv);
  assert.equal(parsedSemi.delimiter, ';');
  assert.equal(parsedSemi.rows[0][1], 'Landers');

  const tsvCsv = 'Date\tMerchant\tAmount\n2026-11-28\tGrab\t-240';
  const parsedTsv = parseCsvText(tsvCsv);
  assert.equal(parsedTsv.delimiter, '\t');
  assert.equal(parsedTsv.rows[0][1], 'Grab');
});

test('detectCsvPreset identifies all supported finance app formats', () => {
  assert.equal(
    detectCsvPreset(['Date', 'Scope', 'Type', 'Merchant', 'Category', 'Account', 'To Account', 'Amount']),
    'stakd'
  );
  assert.equal(
    detectCsvPreset(['Date', 'Wallet', 'Type', 'Category name', 'Amount', 'Currency', 'Note', 'Labels']),
    'spendee'
  );
  assert.equal(
    detectCsvPreset(['account', 'category', 'currency', 'amount', 'ref_currency_amount', 'type', 'date', 'note']),
    'wallet'
  );
  assert.equal(
    detectCsvPreset(['Date', 'Accounts', 'Category', 'Subcategory', 'Note', 'PHP', 'Income/Expense']),
    'money_manager'
  );
  assert.equal(
    detectCsvPreset(['account', 'amount', 'currency', 'title', 'note', 'date', 'income', 'category name']),
    'cashew'
  );
  assert.equal(
    detectCsvPreset(['Date', 'Merchant', 'Category', 'Account', 'Original Statement', 'Notes', 'Amount', 'Tags']),
    'monarch'
  );
  assert.equal(
    detectCsvPreset(['Account', 'Flag', 'Date', 'Payee', 'Category Group/Category', 'Memo', 'Outflow', 'Inflow']),
    'ynab'
  );
  assert.equal(detectCsvPreset(['Posted On', 'Details', 'Value']), 'generic');
});

test('parseCsvDate and inferSlashDateOrder parse ISO, MDY, DMY, 2-digit years, named months, and reject invalid days', () => {
  assert.equal(parseCsvDate('2026-11-30T14:22:00Z'), '2026-11-30');
  assert.equal(parseCsvDate('Nov 5, 2026 09:15 AM'), '2026-11-05');
  assert.equal(parseCsvDate('30 Nov 2026'), '2026-11-30');
  assert.equal(parseCsvDate('11/30/26', 'mdy'), '2026-11-30');
  assert.equal(parseCsvDate('2026-02-31'), null);

  const dmyColumn = ['28/11/2026', '05/12/2026', '15/11/2026'];
  const order = inferSlashDateOrder(dmyColumn);
  assert.equal(order, 'dmy');
  assert.equal(parseCsvDate('05/12/2026', 'auto', order), '2026-12-05');
});

test('parseCsvNumber handles currency symbols, US/EU formatting, and accounting negatives', () => {
  assert.equal(parseCsvNumber('₱1,250.50'), 1250.5);
  assert.equal(parseCsvNumber('(₱450.00)'), -450);
  assert.equal(parseCsvNumber('-1.234,56 €'), -1234.56);
  assert.equal(parseCsvNumber('PHP 980,25'), 980.25);
  assert.equal(parseCsvNumber('not-a-number'), null);
});

test('buildCsvImportPreview resolves Spendee preset, counts duplicates carefully, and tracks unmatched categories', () => {
  const csv = [
    'Date,Wallet,Type,Category name,Amount,Currency,Note,Labels',
    '2026-11-28,GoTyme Bank,Expense,Coffee,-185,PHP,Specialty Coffee,#coffee',
    '2026-11-28,GoTyme Bank,Expense,Coffee,-185,PHP,Specialty Coffee,#coffee',
    '2026-11-29,BPI Payroll,Expense,Pet Care,-650,PHP,Vet Checkup,#pets',
    '2026-11-30,BPI Payroll,Income,Salary,45000,PHP,Payday,#work',
    'bad-date,GoTyme Bank,Expense,Dining,-120,PHP,Bad Date Row,',
  ].join('\n');

  const table = parseCsvText(csv);
  const preset = detectCsvPreset(table.headers);
  assert.equal(preset, 'spendee');
  const mapping = buildColumnMappingForPreset(table.headers, preset);

  const preview = buildCsvImportPreview({
    table,
    mapping,
    preset,
    dateFormat: 'auto',
    signMode: 'negative_expense',
    defaultAccountId: 'acc_gotyme',
    defaultScope: 'mine',
    defaultCurrency: 'PHP',
    accounts: TEST_ACCOUNTS,
    creditCards: TEST_CARDS,
    categories: TEST_CATEGORIES,
    existingTransactions: TEST_EXISTING_TXS,
  });

  // 1st duplicate matches existing; 2nd identical coffee on same day stays ready (count-aware!)
  assert.equal(preview.duplicateCount, 1);
  assert.equal(preview.readyCount, 3);
  assert.equal(preview.errorCount, 1);
  assert.deepEqual(preview.unmatchedCategories, ['Pet Care']);
  assert.equal(preview.rows[0].status, 'duplicate');
  assert.equal(preview.rows[1].status, 'ready');
  assert.equal(preview.rows[1].input?.categoryId, 'cat_coffee');
  assert.equal(preview.rows[2].input?.merchant, 'Vet Checkup');
  assert.equal(preview.rows[2].matchedExistingCategory, false);
  assert.equal(preview.rows[3].input?.type, 'income');
  assert.equal(preview.rows[3].input?.categoryId, 'cat_salary');
  assert.equal(preview.rows[4].status, 'error');
});

test('buildCsvImportPreview supports YNAB split Outflow/Inflow columns and Cashew/Money Manager formats', () => {
  const ynabCsv = [
    'Account,Date,Payee,Category,Memo,Outflow,Inflow',
    'BPI Visa Signature,11/28/2026,SM Supermarket,Groceries,Weekly food,₱1450.00,',
    'BPI Payroll,11/30/2026,Acme Inc,Salary,Payroll,,₱32000.00',
  ].join('\n');
  const ynabTable = parseCsvText(ynabCsv);
  const ynabPreset = detectCsvPreset(ynabTable.headers);
  assert.equal(ynabPreset, 'ynab');
  const ynabMap = buildColumnMappingForPreset(ynabTable.headers, ynabPreset);
  const ynabPreview = buildCsvImportPreview({
    table: ynabTable,
    mapping: ynabMap,
    preset: ynabPreset,
    dateFormat: 'auto',
    signMode: 'negative_expense',
    defaultAccountId: '',
    defaultScope: 'mine',
    defaultCurrency: 'PHP',
    accounts: TEST_ACCOUNTS,
    creditCards: TEST_CARDS,
    categories: TEST_CATEGORIES,
    existingTransactions: [],
  });
  assert.equal(ynabPreview.readyCount, 2);
  assert.equal(ynabPreview.rows[0].input?.type, 'expense');
  assert.equal(ynabPreview.rows[0].input?.accountId, 'card_bpi');
  assert.equal(ynabPreview.rows[1].input?.type, 'income');
  assert.equal(ynabPreview.rows[1].input?.amount, 32000);

  // Cashew boolean Income + Money Manager Income/Expense positive expense
  const cashewCsv = [
    'account,amount,currency,title,note,date,income,category name',
    'GoTyme Bank,120,PHP,Taho Vendor,Morning snack,2026-11-30,false,Coffee',
    'BPI Payroll,5000,PHP,Refund,Tax refund,2026-11-30,true,Salary',
  ].join('\n');
  const cashewTable = parseCsvText(cashewCsv);
  const cashewPreset = detectCsvPreset(cashewTable.headers);
  assert.equal(cashewPreset, 'cashew');
  const cashewPreview = buildCsvImportPreview({
    table: cashewTable,
    mapping: buildColumnMappingForPreset(cashewTable.headers, cashewPreset),
    preset: cashewPreset,
    dateFormat: 'auto',
    signMode: 'negative_expense',
    defaultAccountId: '',
    defaultScope: 'mine',
    defaultCurrency: 'PHP',
    accounts: TEST_ACCOUNTS,
    creditCards: TEST_CARDS,
    categories: TEST_CATEGORIES,
    existingTransactions: [],
  });
  assert.equal(cashewPreview.rows[0].input?.type, 'expense');
  assert.equal(cashewPreview.rows[0].input?.amount, 120);
  assert.equal(cashewPreview.rows[1].input?.type, 'income');
  assert.equal(cashewPreview.rows[1].input?.amount, 5000);

  // Sample template & auto category helper
  const sample = buildSampleCsvTemplate('PHP');
  assert.equal(parseCsvText(sample).rows.length, 3);
  const autoCat = buildAutoCategoryInput('Pet Care', 'expense', 0);
  assert.equal(autoCat.icon, 'paw-print');
  assert.equal(autoCat.categoryType, 'expense');
});
