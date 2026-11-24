import { beforeEach, describe, expect, test } from 'vitest';
import { db, type Account } from '../db';
import {
  adjustGoalProgress,
  createGoal,
  deleteGoal,
  evaluateGoalMetrics,
  setGoalStatus,
} from './goals';

const SEED_ACCOUNTS: Account[] = [
  {
    id: 'gotyme',
    name: 'GoTyme Bank',
    type: 'bank',
    balance: 24500,
    currency: 'PHP',
    gradient: '',
  },
  {
    id: 'usd_stash',
    name: 'USD Stash',
    type: 'bank',
    balance: 200,
    currency: 'USD',
    gradient: '',
  },
];

describe('goals domain logic', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    await db.accounts.bulkPut(SEED_ACCOUNTS);
  });

  test('creates budgeted goal, tracks contributions, auto-completes, and withdraws cleanly', async () => {
    const goal = await createGoal({
      name: 'Tokyo Trip',
      icon: '✈️',
      templateId: 'vacation',
      scope: 'mine',
      targetAmount: 10000,
      currency: 'PHP',
      fundingMode: 'budget',
    });

    expect(goal.status).toBe('active');
    expect(goal.currentAmount).toBe(0);

    const half = await adjustGoalProgress(goal.id, 5000);
    expect(half.currentAmount).toBe(5000);
    expect(half.status).toBe('active');

    const completed = await adjustGoalProgress(goal.id, 5000);
    expect(completed.currentAmount).toBe(10000);
    expect(completed.status).toBe('completed');
    expect(completed.completedAt).toBeTruthy();

    const withdrawn = await adjustGoalProgress(goal.id, -3000);
    expect(withdrawn.currentAmount).toBe(7000);
    expect(withdrawn.status).toBe('active');

    const archived = await setGoalStatus(goal.id, 'archived');
    expect(archived.status).toBe('archived');

    await deleteGoal(goal.id);
    expect(await db.goals.count()).toBe(0);
  });

  test('evaluates account-backed goals across currencies and flags lacking state', async () => {
    const goal = await createGoal({
      name: 'Emergency Fund',
      icon: '🛡️',
      scope: 'ours',
      targetAmount: 50000,
      currency: 'PHP',
      fundingMode: 'accounts',
      linkedAccountIds: ['gotyme', 'usd_stash'],
    });

    const summary = evaluateGoalMetrics(goal, SEED_ACCOUNTS, 'PHP', 58);
    // 24500 PHP + 200 * 58 = 36100 PHP
    expect(summary.savedInDisplayCurrency).toBe(36100);
    expect(summary.progressPct).toBeCloseTo(72.2, 1);
    expect(summary.isLacking).toBe(false);

    const unlinked = await createGoal({
      name: 'Car Downpayment',
      icon: '🚗',
      scope: 'mine',
      targetAmount: 100000,
      currency: 'PHP',
      fundingMode: 'accounts',
      linkedAccountIds: [],
    });
    const emptyEval = evaluateGoalMetrics(unlinked, SEED_ACCOUNTS, 'PHP', 58);
    expect(emptyEval.isLacking).toBe(true);
  });
});
