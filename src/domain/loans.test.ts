import { beforeEach, describe, expect, test, vi } from 'vitest';
import { db, type Account, type OlaLoan } from '../db';
import {
  computeOlaLoanMetrics,
  createOlaLoan,
  payOlaInstallment,
  rankOlaLoansForPayoff,
} from './loans';

const PAY_ACCOUNT: Account = {
  id: 'gcash',
  name: 'GCash',
  type: 'wallet',
  balance: 10000,
  currency: 'PHP',
  gradient: '',
};

describe('OLA loan metrics, ranking, and atomic installment payoff', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await db.delete();
    await db.open();
    await db.accounts.put(PAY_ACCOUNT);
  });

  test('computeOlaLoanMetrics calculates total payable, fee %, and remaining debt', () => {
    const metrics = computeOlaLoanMetrics({
      principalReceived: 10000,
      installmentAmount: 2000,
      totalInstallments: 6,
      paidInstallments: 2,
    });

    expect(metrics.totalPayable).toBe(12000);
    expect(metrics.amountPaid).toBe(4000);
    expect(metrics.remainingInstallments).toBe(4);
    expect(metrics.remainingBalance).toBe(8000);
    expect(metrics.interestAndFees).toBe(2000);
    expect(metrics.interestPercentage).toBe(20);
    expect(metrics.progressPercentage).toBe(33);
  });

  test('rankOlaLoansForPayoff puts highest fee % active loan at #1 and excludes paid loans', () => {
    const loans: OlaLoan[] = [
      {
        id: 'cheap',
        appName: 'Billease',
        principalReceived: 10000,
        installmentAmount: 1000,
        totalInstallments: 10,
        paidInstallments: 1,
        frequency: 'monthly',
        nextDueDate: '2026-12-01T00:00:00.000Z',
        paymentAccountId: 'gcash',
        status: 'active',
        createdAt: '2026-10-01T00:00:00.000Z',
      },
      {
        id: 'costly',
        appName: 'JuanHand',
        principalReceived: 5000,
        installmentAmount: 1500,
        totalInstallments: 5,
        paidInstallments: 1,
        frequency: 'weekly',
        nextDueDate: '2026-11-25T00:00:00.000Z',
        paymentAccountId: 'gcash',
        status: 'active',
        createdAt: '2026-10-01T00:00:00.000Z',
      },
      {
        id: 'done',
        appName: 'Tala',
        principalReceived: 5000,
        installmentAmount: 6000,
        totalInstallments: 1,
        paidInstallments: 1,
        frequency: 'onetime',
        nextDueDate: '2026-10-15T00:00:00.000Z',
        paymentAccountId: 'gcash',
        status: 'paid',
        createdAt: '2026-10-01T00:00:00.000Z',
      },
    ];

    const ranked = rankOlaLoansForPayoff(loans);
    expect(ranked.map((r) => r.loan.id)).toEqual(['costly', 'cheap']);
    expect(ranked[0].rank).toBe(1);
    expect(ranked[0].metrics.interestPercentage).toBe(50);
  });

  test('payOlaInstallment debits wallet, logs expense, advances due date, and marks final payment paid', async () => {
    const loan = await createOlaLoan({
      appName: 'SPayLater (Shopee)',
      principalReceived: 2000,
      installmentAmount: 1120,
      totalInstallments: 2,
      paidInstallments: 1,
      frequency: 'monthly',
      nextDueDate: '2026-11-20T12:00:00.000Z',
      paymentAccountId: 'gcash',
    });

    const paidLoan = await payOlaInstallment(loan.id);
    expect(paidLoan?.paidInstallments).toBe(2);
    expect(paidLoan?.status).toBe('paid');
    expect((await db.accounts.get('gcash'))?.balance).toBe(8880);
    expect(await db.transactions.count()).toBe(1);
  });

  test('payOlaInstallment rolls back account debit and transaction if loan update fails atomically', async () => {
    const loan = await createOlaLoan({
      appName: 'GLoan (GCash)',
      principalReceived: 5000,
      installmentAmount: 1200,
      totalInstallments: 5,
      paidInstallments: 0,
      frequency: 'monthly',
      nextDueDate: '2026-11-20T12:00:00.000Z',
      paymentAccountId: 'gcash',
    });

    vi.spyOn(db.loans, 'update').mockRejectedValueOnce(
      new Error('Simulated IndexedDB quota error')
    );

    await expect(payOlaInstallment(loan.id)).rejects.toThrow(/quota error/i);

    // Atomic rollback guarantees zero ghost debit or orphaned expense row
    expect((await db.accounts.get('gcash'))?.balance).toBe(10000);
    expect(await db.transactions.count()).toBe(0);
    expect((await db.loans.get(loan.id))?.paidInstallments).toBe(0);
  });
});
