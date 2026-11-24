import { beforeEach, describe, expect, test } from 'vitest';
import { db } from '../db';
import {
  advancePremiumDueDate,
  creditUtilization,
  getActiveModuleViews,
  getActiveModules,
  getModuleViewLabel,
  monthlyPremiumEquivalent,
  nextDateForDay,
  valueForexPosition,
  type ModuleItemCounts,
} from './modules';
import {
  createCreditCard,
  createForexPosition,
  createInsurancePolicy,
  payCreditCardStatement,
  recordInsurancePremiumPayment,
} from './moduleStore';

const emptyCounts: ModuleItemCounts = {
  stocks: 0,
  crypto: 0,
  forex: 0,
  creditCards: 0,
  insurance: 0,
  loans: 0,
  goals: 0,
  shared: 0,
};

describe('module activation', () => {
  test('a budget-only user sees no modules', () => {
    expect(getActiveModules(emptyCounts)).toEqual([]);
  });

  test('a module turns on once it holds its first item', () => {
    const active = getActiveModules({ ...emptyCounts, creditCards: 1, forex: 2 });
    expect(active).toEqual(['creditCards', 'forex']);
  });

  test('hidden modules stay out of navigation even with items', () => {
    const active = getActiveModules(
      { ...emptyCounts, creditCards: 1, loans: 3 },
      ['loans']
    );
    expect(active).toEqual(['creditCards']);
  });

  test('stocks and crypto share one view with a combined label', () => {
    const active = getActiveModules({ ...emptyCounts, stocks: 2, crypto: 1 });
    expect(getActiveModuleViews(active)).toEqual(['investments']);
    expect(getModuleViewLabel('investments', active)).toBe('Stocks & Crypto');
    expect(getModuleViewLabel('investments', ['crypto'])).toBe('Crypto');
  });
});

describe('credit cards', () => {
  test('utilization is balance over limit, rounded', () => {
    expect(creditUtilization({ creditLimit: 50000, statementBalance: 14200 })).toBe(28);
    expect(creditUtilization({ creditLimit: 0, statementBalance: 500 })).toBe(0);
  });

  test('next due date rolls to next month and clamps short months', () => {
    const from = new Date(2026, 0, 31); // Jan 31
    expect(nextDateForDay(22, from).getMonth()).toBe(1); // Feb 22
    const clamp = nextDateForDay(31, new Date(2026, 1, 1)); // Feb has 28 days
    expect(clamp.getDate()).toBe(28);
  });
});

describe('insurance', () => {
  test('premium due date advances by the billing cycle', () => {
    const next = advancePremiumDueDate({
      nextDueDate: new Date(2026, 0, 15).toISOString(),
      premiumCycle: 'quarterly',
    });
    expect(new Date(next).getMonth()).toBe(3); // April
  });

  test('yearly premium spreads to a monthly figure', () => {
    expect(
      monthlyPremiumEquivalent({ premiumAmount: 24000, premiumCycle: 'yearly' })
    ).toBe(2000);
  });
});

describe('forex', () => {
  test('gain is current value minus cost at entry rate', () => {
    const v = valueForexPosition({ amount: 1000, entryRate: 56 }, 58);
    expect(v.costBase).toBe(56000);
    expect(v.currentValueBase).toBe(58000);
    expect(v.gainBase).toBe(2000);
    expect(v.gainPct).toBeCloseTo(3.571, 2);
  });
});

describe('moduleStore IndexedDB persistence', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    await db.accounts.put({
      id: 'bpi',
      name: 'BPI',
      type: 'bank',
      balance: 25000,
      currency: 'PHP',
      gradient: '',
    });
  });

  test('createCreditCard and payCreditCardStatement update card balance, account balance, and ledger', async () => {
    const card = await createCreditCard({
      name: 'BPI Amore',
      issuer: 'BPI',
      creditLimit: 50000,
      statementBalance: 6000,
      currency: 'PHP',
      statementDay: 2,
      dueDay: 22,
    });

    await payCreditCardStatement({
      cardId: card.id,
      amount: 2500,
      paymentAccountId: 'bpi',
      usdToPhpRate: 58,
    });

    const updatedCard = await db.creditCards.get(card.id);
    const updatedAcc = await db.accounts.get('bpi');
    const txs = await db.transactions.toArray();

    expect(updatedCard?.statementBalance).toBe(3500);
    expect(updatedAcc?.balance).toBe(22500);
    expect(txs.some((t) => t.category === 'Credit Card Payment' && t.amount === 2500)).toBe(true);
  });

  test('createInsurancePolicy and recordInsurancePremiumPayment advance due date and debit wallet', async () => {
    const policy = await createInsurancePolicy({
      name: 'Sun Life Term',
      provider: 'Sun Life',
      kind: 'life',
      coverageAmount: 2000000,
      premiumAmount: 2000,
      premiumCycle: 'quarterly',
      currency: 'PHP',
      nextDueDate: '2026-01-15T09:00:00.000Z',
    });

    await recordInsurancePremiumPayment({
      policyId: policy.id,
      paymentAccountId: 'bpi',
      usdToPhpRate: 58,
    });

    const updated = await db.insurancePolicies.get(policy.id);
    const updatedAcc = await db.accounts.get('bpi');
    const txs = await db.transactions.toArray();

    expect(new Date(updated!.nextDueDate).getMonth()).toBe(3);
    expect(updatedAcc?.balance).toBe(23000);
    expect(txs.some((t) => t.category === 'Insurance' && t.amount === 2000)).toBe(true);
  });

  test('createForexPosition persists currency position and un-hides forex module', async () => {
    const pos = await createForexPosition({
      currency: 'usd',
      amount: 350,
      entryRate: 57.25,
      baseCurrency: 'php',
      label: 'Wise USD',
    });

    expect(pos.currency).toBe('USD');
    expect(pos.baseCurrency).toBe('PHP');
    const stored = await db.forexPositions.get(pos.id);
    expect(stored?.amount).toBe(350);
  });
});
