import { describe, expect, test } from 'vitest';
import type {
  Account,
  CreditCard,
  ForexPosition,
  OlaLoan,
  RecurringBill,
  Transaction,
} from '../db';
import { evaluateKinsenasPlanner, evaluatePortfolio } from './portfolio';

describe('portfolio valuation and Kinsenas planner', () => {
  const accounts: Account[] = [
    {
      id: 'bpi',
      name: 'BPI',
      type: 'bank',
      balance: 20000,
      currency: 'PHP',
      gradient: '',
    },
    {
      id: 'pocket-bpi-save',
      name: 'House Fund',
      type: 'bank',
      balance: 10000,
      targetAmount: 50000,
      currency: 'PHP',
      gradient: '',
      isPocket: true,
      parentAccountId: 'bpi',
    },
    {
      id: 'crypto',
      name: 'Crypto',
      type: 'crypto',
      balance: 100,
      currency: 'USDT',
      gradient: '',
    },
  ];

  const loans: OlaLoan[] = [
    {
      id: 'ola-1',
      appName: 'SLoan',
      principalReceived: 4000,
      installmentAmount: 1500,
      totalInstallments: 3,
      paidInstallments: 1,
      frequency: 'monthly',
      nextDueDate: '2026-11-18T12:00:00.000Z',
      paymentAccountId: 'bpi',
      status: 'active',
      createdAt: '2026-10-01T00:00:00.000Z',
    },
  ];

  test('evaluatePortfolio sums accounts + pockets in base currency and subtracts OLA debt', () => {
    const now = new Date();
    const txs: Transaction[] = [
      {
        id: 't1',
        amount: 10,
        currency: 'USD',
        type: 'expense',
        category: 'Food & Dining',
        sourceAccountId: 'crypto',
        date: now.toISOString(),
      },
      {
        id: 't2',
        amount: 45000,
        currency: 'PHP',
        type: 'income',
        category: 'Salary',
        sourceAccountId: 'bpi',
        date: now.toISOString(),
      },
    ];

    // 20,000 + 10,000 + (100 * 58) = 35,800 net worth; OLA remaining = 3,000 -> 32,800 net
    const snap = evaluatePortfolio(accounts, txs, 'PHP', 58, loans);
    expect(snap.totalNetWorth).toBe(35800);
    expect(snap.totalOlaDebt).toBe(3000);
    expect(snap.netWorthAfterDebt).toBe(32800);
    expect(snap.monthlyMetrics.income).toBe(45000);
    expect(snap.monthlyMetrics.expense).toBe(580);
    expect(snap.monthlyMetrics.netSavings).toBe(44420);
  });

  test('evaluateKinsenasPlanner partitions 2nd Kinsenas dues and safe daily budget cleanly', () => {
    const bills: RecurringBill[] = [
      {
        id: 'bill-now',
        name: 'Internet',
        amount: 2000,
        accountId: 'bpi',
        category: 'Utilities',
        recurrence: 'monthly',
        nextDueDate: '2026-11-25T12:00:00.000Z',
      },
      {
        id: 'bill-next',
        name: 'Netflix',
        amount: 550,
        accountId: 'bpi',
        category: 'Subscriptions',
        recurrence: 'monthly',
        nextDueDate: '2026-12-05T12:00:00.000Z',
      },
    ];

    const summary = evaluateKinsenasPlanner(
      accounts,
      bills,
      loans,
      'PHP',
      58,
      new Date(2026, 10, 18, 9, 0, 0) // Nov 18, 2026 -> 2nd Kinsenas (13 days left)
    );

    expect(summary.cycleLabel).toBe('2nd Kinsenas (Until Month-End)');
    expect(summary.daysRemainingInCycle).toBe(13);
    expect(summary.liquidCashInBase).toBe(20000); // Pockets & crypto excluded from spendable cash
    expect(summary.dueThisCycleTotal).toBe(3500); // 1500 loan + 2000 bill-now
    expect(summary.dueNextCycleTotal).toBe(550);
    expect(summary.safeToSpendUntilPayday).toBe(16500);
  });

  test('evaluatePortfolio includes forexPositions in assets and subtracts creditCards debt', () => {
    const cards: CreditCard[] = [
      {
        id: 'cc-1',
        name: 'BPI Amore',
        creditLimit: 50000,
        statementBalance: 5000,
        currency: 'PHP',
        statementDay: 2,
        dueDay: 22,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    const forex: ForexPosition[] = [
      {
        id: 'fx-1',
        currency: 'USD',
        amount: 200,
        entryRate: 56,
        baseCurrency: 'PHP',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ];

    // accounts = 35,800; forex = 200 * 58 = 11,600; totalAssets = 47,400
    // ola debt = 3,000; card debt = 5,000; totalDebt = 8,000; netWorthAfterDebt = 39,400
    const snap = evaluatePortfolio(accounts, [], 'PHP', 58, loans, cards, forex);
    expect(snap.totalForexValue).toBe(11600);
    expect(snap.totalAssets).toBe(47400);
    expect(snap.totalCreditCardDebt).toBe(5000);
    expect(snap.totalDebt).toBe(8000);
    expect(snap.netWorthAfterDebt).toBe(39400);
  });
});
