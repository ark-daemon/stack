import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeAccountReconciliation,
  computeCashbackSummary,
  computeMerchantHistory,
  computeNextPaydayDate,
  computeSafeToSpend,
  formatHoursOfWork,
  formatPaydayScheduleLabel,
  getLoanMonthlyInstallment,
  getNextLoanDueDate,
  getTransactionCashback,
  getTransactionSourceDeduction,
  isAccountLowBalance,
  isExcludedFromCashflow,
  resolveAccountLiquidityTier,
  resolveEffectiveHourlyRate,
  resolveHoldingLiquidityTier,
} from './financeMetrics';
import {getHoldingMarketValue, type Account, type CurrencyCode, type Holding, type RecurringItem} from '../types/finance';

const identityConvert = (amount: number, _from: CurrencyCode) => amount;

test('resolveAccountLiquidityTier infers smart defaults and honors manual override', () => {
  assert.equal(
    resolveAccountLiquidityTier({
      accountType: 'bank',
      name: 'SeaBank',
      institution: 'SeaBank PH',
      preset: 'seabank',
    }),
    'liquid'
  );
  assert.equal(
    resolveAccountLiquidityTier({
      accountType: 'ewallet',
      name: 'GCash',
      institution: 'GCash',
      preset: 'gcash',
    }),
    'liquid'
  );
  assert.equal(
    resolveAccountLiquidityTier({
      accountType: 'stocks',
      name: 'COL Financial',
      institution: 'COL',
      preset: 'custom',
    }),
    'marketable'
  );
  assert.equal(
    resolveAccountLiquidityTier({
      accountType: 'crypto',
      name: 'Ledger BTC',
      institution: 'Ledger',
      preset: 'custom',
    }),
    'marketable'
  );
  assert.equal(
    resolveAccountLiquidityTier({
      accountType: 'bank',
      name: 'BPI Time Deposit',
      institution: 'BPI',
      preset: 'bpi',
    }),
    'locked'
  );
  assert.equal(
    resolveAccountLiquidityTier({
      accountType: 'bank',
      name: 'BPI Time Deposit',
      institution: 'BPI',
      preset: 'bpi',
      liquidityTier: 'liquid',
    }),
    'liquid'
  );
});

test('resolveHoldingLiquidityTier separates liquid, marketable, and locked instruments', () => {
  assert.equal(
    resolveHoldingLiquidityTier({
      assetClass: 'stocks',
      name: 'VOO',
      symbol: 'VOO',
      institution: 'IBKR',
    }),
    'marketable'
  );
  assert.equal(
    resolveHoldingLiquidityTier({
      assetClass: 'cash',
      name: 'Pag-IBIG MP2 Savings',
      symbol: 'MP2',
      institution: 'Pag-IBIG Fund',
    }),
    'locked'
  );
  assert.equal(
    resolveHoldingLiquidityTier({
      assetClass: 'cash',
      name: 'USD Treasury Reserve',
      symbol: 'USD',
      institution: 'HSBC',
    }),
    'locked'
  );
  assert.equal(
    resolveHoldingLiquidityTier({
      assetClass: 'cash',
      name: 'Emergency Cash Stash',
      symbol: 'PHP',
      institution: 'Home Safe',
    }),
    'liquid'
  );
  assert.equal(
    resolveHoldingLiquidityTier({
      assetClass: 'real_estate',
      name: 'Condo Unit',
      symbol: '',
      institution: '',
    }),
    'locked'
  );
  assert.equal(
    resolveHoldingLiquidityTier({
      assetClass: 'cash',
      name: 'Pag-IBIG MP2 Savings',
      symbol: 'MP2',
      institution: 'Pag-IBIG Fund',
      liquidityTier: 'liquid',
    }),
    'liquid'
  );
  assert.equal(
    resolveHoldingLiquidityTier({
      assetClass: 'etfs',
      name: 'Vanguard S&P 500 ETF',
      symbol: 'VOO',
      institution: 'GoTrade',
    }),
    'marketable'
  );
  assert.equal(
    resolveHoldingLiquidityTier({
      assetClass: 'govt_savings',
      name: 'Pag-IBIG MP2',
      symbol: 'MP2',
      institution: 'Pag-IBIG MP2',
    }),
    'locked'
  );
  assert.equal(
    resolveHoldingLiquidityTier({
      assetClass: 'gold',
      name: '24K Gold Bullion',
      symbol: 'XAU',
      institution: '',
    }),
    'marketable'
  );
  assert.equal(
    getHoldingMarketValue({assetClass: 'etfs', quantity: 10, unitPrice: 545, entryMode: 'units'}),
    5450
  );
  assert.equal(
    getHoldingMarketValue({assetClass: 'govt_savings', quantity: 1, unitPrice: 145000, entryMode: 'lump_sum'}),
    145000
  );
});

test('computeNextPaydayDate handles mid-month, month-end clamping, leap years, and rollover', () => {
  assert.deepEqual(computeNextPaydayDate('2026-11-10', {preset: '15_30'}), {
    nextPaydayISO: '2026-11-15',
    daysUntil: 5,
  });
  // On payday itself, looks ahead to the next payday
  assert.deepEqual(computeNextPaydayDate('2026-11-15', {preset: '15_30'}), {
    nextPaydayISO: '2026-11-30',
    daysUntil: 15,
  });
  // Year rollover after Dec 30 -> Jan 15 next year
  assert.deepEqual(computeNextPaydayDate('2026-12-30', {preset: '15_30'}), {
    nextPaydayISO: '2027-01-15',
    daysUntil: 16,
  });
  // Feb non-leap clamps 30 -> 28
  assert.deepEqual(computeNextPaydayDate('2026-02-16', {preset: '15_30'}), {
    nextPaydayISO: '2026-02-28',
    daysUntil: 12,
  });
  // Feb leap year clamps 30 -> 29
  assert.deepEqual(computeNextPaydayDate('2024-02-16', {preset: '15_30'}), {
    nextPaydayISO: '2024-02-29',
    daysUntil: 13,
  });
  // Custom monthly day 31 clamps cleanly in 30-day April
  assert.deepEqual(computeNextPaydayDate('2026-04-02', {preset: 'monthly', dayOfMonth: 31}), {
    nextPaydayISO: '2026-04-30',
    daysUntil: 28,
  });
  // 1st & 15th preset
  assert.deepEqual(computeNextPaydayDate('2026-11-16', {preset: '1_15'}), {
    nextPaydayISO: '2026-12-01',
    daysUntil: 15,
  });
  // Biweekly (14d) & Irregular (30d buffer) presets
  assert.deepEqual(computeNextPaydayDate('2026-11-16', {preset: 'biweekly'}), {
    nextPaydayISO: '2026-11-30',
    daysUntil: 14,
  });
  assert.deepEqual(computeNextPaydayDate('2026-11-16', {preset: 'irregular'}), {
    nextPaydayISO: '2026-12-16',
    daysUntil: 30,
  });
  assert.equal(formatPaydayScheduleLabel({preset: 'biweekly'}), 'Every 2 weeks');
  assert.equal(formatPaydayScheduleLabel({preset: 'irregular'}), 'Irregular (30d buffer)');
});

test('computeSafeToSpend sums liquid cash and deducts unpaid bills due on or before next payday', () => {
  const accounts: Account[] = [
    {
      id: 'a1',
      ownerId: 'u1',
      name: 'SeaBank',
      preset: 'seabank',
      accountType: 'bank',
      currency: 'PHP',
      balance: 30000,
      institution: 'SeaBank PH',
      color: 'amber',
      note: '',
    },
    {
      id: 'a2',
      ownerId: 'u1',
      name: 'BPI Time Deposit',
      preset: 'bpi',
      accountType: 'bank',
      currency: 'PHP',
      balance: 100000,
      institution: 'BPI',
      color: 'rose',
      note: '',
    },
    {
      id: 'a3',
      ownerId: 'u1',
      name: 'COL Stocks',
      preset: 'custom',
      accountType: 'stocks',
      currency: 'PHP',
      balance: 50000,
      institution: 'COL',
      color: 'sage',
      note: '',
    },
  ];
  const holdings: Holding[] = [
    {
      id: 'h1',
      ownerId: 'u1',
      assetClass: 'cash',
      name: 'Pag-IBIG MP2',
      symbol: 'MP2',
      quantity: 1,
      unitPrice: 145000,
      costBasis: 145000,
      apr: 7,
      institution: 'Pag-IBIG',
      note: '',
    },
    {
      id: 'h2',
      ownerId: 'u1',
      assetClass: 'cash',
      name: 'Petty Cash Envelope',
      symbol: 'PHP',
      quantity: 1,
      unitPrice: 2500,
      costBasis: 2500,
      apr: 0,
      institution: 'Wallet',
      note: '',
    },
  ];
  const recurringItems: RecurringItem[] = [
    {
      id: 'r_overdue',
      ownerId: 'u1',
      title: 'Water Bill',
      type: 'expense',
      amount: 800,
      currency: 'PHP',
      cadence: 'monthly',
      nextDueDate: '2026-11-08',
      categoryId: 'bills',
      categoryName: 'Bills',
      status: 'active',
      note: '',
    },
    {
      id: 'r_on_payday',
      ownerId: 'u1',
      title: 'Internet',
      type: 'expense',
      amount: 1700,
      currency: 'PHP',
      cadence: 'monthly',
      nextDueDate: '2026-11-15',
      categoryId: 'bills',
      categoryName: 'Bills',
      status: 'active',
      note: '',
    },
    {
      id: 'r_after_payday',
      ownerId: 'u1',
      title: 'Rent Next Cycle',
      type: 'expense',
      amount: 15000,
      currency: 'PHP',
      cadence: 'monthly',
      nextDueDate: '2026-11-20',
      categoryId: 'bills',
      categoryName: 'Bills',
      status: 'active',
      note: '',
    },
    {
      id: 'r_paused',
      ownerId: 'u1',
      title: 'Paused Gym',
      type: 'expense',
      amount: 2000,
      currency: 'PHP',
      cadence: 'monthly',
      nextDueDate: '2026-11-12',
      categoryId: 'health',
      categoryName: 'Health',
      status: 'paused',
      note: '',
    },
    {
      id: 'r_income',
      ownerId: 'u1',
      title: 'Payroll',
      type: 'income',
      amount: 45000,
      currency: 'PHP',
      cadence: 'twice_monthly',
      nextDueDate: '2026-11-15',
      categoryId: 'income',
      categoryName: 'Income',
      status: 'active',
      note: '',
    },
  ];

  const result = computeSafeToSpend({
    accounts,
    holdings,
    recurringItems,
    todayISO: '2026-11-10',
    schedule: {preset: '15_30'},
    convertToBase: identityConvert,
    baseCurrency: 'PHP',
  });

  assert.equal(result.liquidTotal, 32500);
  assert.equal(result.billsTotal, 2500);
  assert.equal(result.safeToSpend, 30000);
  assert.equal(result.nextPaydayISO, '2026-11-15');
  assert.equal(result.upcomingBills.length, 2);
  assert.equal(result.upcomingBills[0].isOverdue, true);
  assert.equal(result.upcomingBills[1].isOverdue, false);
});

test('isExcludedFromCashflow excludes transfers and reconciliation entries', () => {
  assert.equal(isExcludedFromCashflow({type: 'transfer'}), true);
  assert.equal(isExcludedFromCashflow({type: 'income', isReconciliation: true}), true);
  assert.equal(isExcludedFromCashflow({type: 'expense', isReconciliation: true}), true);
  assert.equal(isExcludedFromCashflow({type: 'expense'}), false);
  assert.equal(isExcludedFromCashflow({type: 'income'}), false);
});

test('getTransactionSourceDeduction includes fees on expenses and transfers', () => {
  assert.equal(getTransactionSourceDeduction({type: 'expense', amount: 1000, fee: 18}), 1018);
  assert.equal(getTransactionSourceDeduction({type: 'expense', amount: 1000, fee: 0}), 1000);
  assert.equal(getTransactionSourceDeduction({type: 'transfer', amount: 5000, transferFee: 15}), 5015);
  assert.equal(getTransactionSourceDeduction({type: 'income', amount: 5000, fee: 20}), 5000);
});

test('computeAccountReconciliation compares actual total w/ pockets and applies delta to Spendable only', () => {
  // No pockets: adjusts Spendable directly
  assert.deepEqual(
    computeAccountReconciliation({
      spendableBalance: 10000,
      pocketsTotal: 0,
      actualTotal: 10350,
    }),
    {
      spendableBalance: 10000,
      pocketsTotal: 0,
      recordedTotal: 10000,
      actualTotal: 10350,
      delta: 350,
      nextSpendableBalance: 10350,
    }
  );

  // With Savings Pockets: bank total 229,500 vs 48,500 spendable + 180,500 pockets -> +500 into Spendable
  assert.deepEqual(
    computeAccountReconciliation({
      spendableBalance: 48500,
      pocketsTotal: 180500,
      actualTotal: 229500,
    }),
    {
      spendableBalance: 48500,
      pocketsTotal: 180500,
      recordedTotal: 229000,
      actualTotal: 229500,
      delta: 500,
      nextSpendableBalance: 49000,
    }
  );

  // Negative drift below pocketsTotal still adjusts Spendable without clamping
  assert.deepEqual(
    computeAccountReconciliation({
      spendableBalance: 5000,
      pocketsTotal: 20000,
      actualTotal: 18000,
    }),
    {
      spendableBalance: 5000,
      pocketsTotal: 20000,
      recordedTotal: 25000,
      actualTotal: 18000,
      delta: -7000,
      nextSpendableBalance: -2000,
    }
  );
});

test('computeSafeToSpend shows negative shortfall rather than clamping to zero', () => {
  const accounts: Account[] = [
    {
      id: 'a1',
      ownerId: 'u1',
      name: 'Main Bank',
      preset: 'bpi',
      accountType: 'bank',
      currency: 'PHP',
      balance: 3000,
      institution: 'BPI',
      color: 'rose',
      note: '',
    },
  ];
  const recurringItems: RecurringItem[] = [
    {
      id: 'r1',
      ownerId: 'u1',
      title: 'Rent',
      type: 'expense',
      amount: 10000,
      currency: 'PHP',
      cadence: 'monthly',
      nextDueDate: '2026-11-15',
      categoryId: 'bills',
      categoryName: 'Bills',
      status: 'active',
      note: '',
    },
  ];
  const res = computeSafeToSpend({
    accounts,
    holdings: [],
    recurringItems,
    todayISO: '2026-11-10',
    schedule: {preset: '15_30'},
    convertToBase: identityConvert,
    baseCurrency: 'PHP',
  });
  assert.equal(res.safeToSpend, -7000);
});

test('isAccountLowBalance flags positive finite thresholds at or below threshold', () => {
  assert.equal(isAccountLowBalance({balance: 65, lowBalanceThreshold: 100}), true);
  assert.equal(isAccountLowBalance({balance: 100, lowBalanceThreshold: 100}), true);
  assert.equal(isAccountLowBalance({balance: 101, lowBalanceThreshold: 100}), false);
  assert.equal(isAccountLowBalance({balance: 0, lowBalanceThreshold: null}), false);
  assert.equal(isAccountLowBalance({balance: 0, lowBalanceThreshold: 0}), false);
});

test('resolveEffectiveHourlyRate and formatHoursOfWork compute minutes, hours, and workdays cleanly', () => {
  assert.equal(resolveEffectiveHourlyRate(null), null);
  assert.equal(resolveEffectiveHourlyRate({monthlyNetIncome: 32000}), 200);
  assert.equal(resolveEffectiveHourlyRate({monthlyNetIncome: 32000, workHoursPerMonth: 80}), 400);
  assert.equal(resolveEffectiveHourlyRate({hourlyRate: 250, monthlyNetIncome: 32000}), 250);

  assert.equal(formatHoursOfWork(50, 200), '~15m of work');
  assert.equal(formatHoursOfWork(1, 200), '~1m of work');
  assert.equal(formatHoursOfWork(360, 200), '1.8 hrs of work');
  assert.equal(formatHoursOfWork(400, 200), '2 hrs of work');
  assert.equal(formatHoursOfWork(4000, 200), '20 hrs of work');
  assert.equal(formatHoursOfWork(8000, 200), '5 workdays');
  assert.equal(formatHoursOfWork(9600, 200), '6 workdays');
  assert.equal(formatHoursOfWork(0, 200), null);
  assert.equal(formatHoursOfWork(200, null), null);
});

test('getTransactionCashback returns positive cashback only for expenses', () => {
  assert.equal(getTransactionCashback({type: 'expense', cashback: 12.5}), 12.5);
  assert.equal(getTransactionCashback({type: 'expense', cashback: 0}), 0);
  assert.equal(getTransactionCashback({type: 'expense'}), 0);
  assert.equal(getTransactionCashback({type: 'income', cashback: 50}), 0);
  assert.equal(getTransactionCashback({type: 'transfer', cashback: 50}), 0);
});

test('getLoanMonthlyInstallment and getNextLoanDueDate handle 1x and 2x/month loans', () => {
  assert.equal(getLoanMonthlyInstallment({monthlyInstallment: 2500}), 2500);
  assert.equal(
    getLoanMonthlyInstallment({monthlyInstallment: 2500, paymentFrequency: 'monthly'}),
    2500
  );
  assert.equal(
    getLoanMonthlyInstallment({monthlyInstallment: 2500, paymentFrequency: 'twice_monthly'}),
    5000
  );

  // Twice monthly 15th & 30th: before 15th -> 15th, between 15 & 30 -> 30th, after 30 -> next month 15th
  assert.equal(
    getNextLoanDueDate({dueDay: 15, secondDueDay: 30, paymentFrequency: 'twice_monthly'}, '2026-11-10'),
    '2026-11-15'
  );
  assert.equal(
    getNextLoanDueDate({dueDay: 15, secondDueDay: 30, paymentFrequency: 'twice_monthly'}, '2026-11-16'),
    '2026-11-30'
  );
  assert.equal(
    getNextLoanDueDate({dueDay: 15, secondDueDay: 30, paymentFrequency: 'twice_monthly'}, '2026-12-31'),
    '2027-01-15'
  );
  // Clamps day 30 to Feb 28 on non-leap year
  assert.equal(
    getNextLoanDueDate({dueDay: 15, secondDueDay: 30, paymentFrequency: 'twice_monthly'}, '2026-02-18'),
    '2026-02-28'
  );
});

test('computeCashbackSummary totals expense cashback and filters by monthKey', () => {
  const convert = (amt: number, from: CurrencyCode) => (from === 'USD' ? amt * 58 : amt);
  const txs = [
    {type: 'expense' as const, cashback: 12.5, currency: 'PHP' as const, monthKey: '2026-12'},
    {type: 'expense' as const, cashback: 1, currency: 'USD' as const, monthKey: '2026-12'},
    {type: 'expense' as const, cashback: 20, currency: 'PHP' as const, monthKey: '2026-11'},
    {type: 'income' as const, cashback: 99, currency: 'PHP' as const, monthKey: '2026-12'},
    {
      type: 'expense' as const,
      cashback: 50,
      currency: 'PHP' as const,
      monthKey: '2026-12',
      isReconciliation: true,
    },
  ];
  const dec = computeCashbackSummary(txs, convert, 'PHP', '2026-12');
  assert.equal(dec.count, 2);
  assert.equal(dec.total, 70.5);

  const all = computeCashbackSummary(txs, convert, 'PHP');
  assert.equal(all.count, 3);
  assert.equal(all.total, 90.5);
});

test('computeMerchantHistory matches case-insensitively and computes YTD + average', () => {
  const txs = [
    {
      type: 'expense' as const,
      amount: 245,
      currency: 'PHP' as const,
      merchant: 'Pickup Coffee',
      date: '2026-12-04',
    },
    {
      type: 'expense' as const,
      amount: 215,
      currency: 'PHP' as const,
      merchant: '  pickup coffee ',
      date: '2026-11-28',
    },
    {
      type: 'expense' as const,
      amount: 140,
      currency: 'PHP' as const,
      merchant: 'Pickup Coffee',
      date: '2025-10-12',
    },
    {
      type: 'transfer' as const,
      amount: 1000,
      currency: 'PHP' as const,
      merchant: 'Pickup Coffee',
      date: '2026-12-01',
    },
  ];
  const stats = computeMerchantHistory(txs, 'Pickup Coffee', identityConvert, 'PHP', '2026');
  assert.equal(stats.count, 3);
  assert.equal(stats.totalBase, 600);
  assert.equal(stats.averageBase, 200);
  assert.equal(stats.ytdCount, 2);
  assert.equal(stats.ytdBase, 460);
  assert.equal(stats.lastDate, '2026-12-04');
});
