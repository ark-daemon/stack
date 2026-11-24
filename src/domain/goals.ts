import {
  db,
  type Account,
  type CurrencyCode,
  type Goal,
  type GoalFundingMode,
  type GoalStatus,
} from '../db';
import { convertCurrency } from '../services/fx';

export interface GoalTemplate {
  id: string;
  name: string;
  icon: string;
}

export const GOAL_TEMPLATES: readonly GoalTemplate[] = [
  { id: 'emergency', name: 'Emergency Fund', icon: '🛡️' },
  { id: 'car', name: 'Car', icon: '🚗' },
  { id: 'home', name: 'Home', icon: '🏠' },
  { id: 'vacation', name: 'Vacation', icon: '✈️' },
  { id: 'wedding', name: 'Wedding', icon: '💍' },
  { id: 'education', name: 'Education', icon: '🎓' },
  { id: 'custom', name: 'Custom', icon: '✨' },
];

export interface CreateGoalInput {
  name: string;
  icon: string;
  templateId?: string;
  scope: 'mine' | 'ours';
  targetAmount: number;
  currency: CurrencyCode;
  targetDate?: string;
  fundingMode: GoalFundingMode;
  linkedAccountIds?: string[];
  initialAmount?: number;
}

/** Creates and persists a new financial goal in IndexedDB. */
export async function createGoal(input: CreateGoalInput): Promise<Goal> {
  const cleanName = input.name.trim();
  if (!cleanName) {
    throw new Error('Goal name is required.');
  }
  if (!Number.isFinite(input.targetAmount) || input.targetAmount <= 0) {
    throw new Error('Target amount must be greater than zero.');
  }

  const userIdRec = await db.settings.get('user_id');
  const ownerId =
    typeof userIdRec?.value === 'string' && userIdRec.value.trim()
      ? userIdRec.value
      : undefined;
  const initialAmount =
    input.initialAmount && Number.isFinite(input.initialAmount) && input.initialAmount > 0
      ? Math.round(input.initialAmount * 100) / 100
      : 0;
  const targetAmount = Math.round(input.targetAmount * 100) / 100;
  const isAlreadyComplete = initialAmount >= targetAmount;

  const goal: Goal = {
    id: `goal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    icon: input.icon || '🎯',
    templateId: input.templateId,
    scope: input.scope,
    targetAmount,
    currentAmount: initialAmount,
    currency: input.currency || 'PHP',
    targetDate: input.targetDate || undefined,
    fundingMode: input.fundingMode,
    linkedAccountIds:
      input.fundingMode === 'accounts'
        ? Array.from(new Set(input.linkedAccountIds || []))
        : undefined,
    status: isAlreadyComplete ? 'completed' : 'active',
    createdAt: new Date().toISOString(),
    completedAt: isAlreadyComplete ? new Date().toISOString() : undefined,
    ownerId,
  };

  await db.goals.put(goal);
  return goal;
}

/** Updates virtual/budgeted contribution progress on a goal cleanly. */
export async function adjustGoalProgress(
  goalId: string,
  deltaAmount: number
): Promise<Goal> {
  if (!Number.isFinite(deltaAmount) || deltaAmount === 0) {
    throw new Error('Adjustment amount must be non-zero.');
  }

  return db.transaction('rw', [db.goals], async () => {
    const existing = await db.goals.get(goalId);
    if (!existing) {
      throw new Error('Goal not found.');
    }

    const nextAmount = Math.max(
      0,
      Math.round((existing.currentAmount + deltaAmount) * 100) / 100
    );
    const reachedTarget = nextAmount >= existing.targetAmount;
    const nextStatus: GoalStatus =
      existing.status === 'archived'
        ? 'archived'
        : reachedTarget
          ? 'completed'
          : 'active';

    const updated: Goal = {
      ...existing,
      currentAmount: nextAmount,
      status: nextStatus,
      completedAt:
        nextStatus === 'completed'
          ? existing.completedAt || new Date().toISOString()
          : undefined,
    };

    await db.goals.put(updated);
    return updated;
  });
}

/** Updates linked accounts on a `'accounts'` funding mode goal. */
export async function updateGoalLinkedAccounts(
  goalId: string,
  linkedAccountIds: string[]
): Promise<Goal> {
  const existing = await db.goals.get(goalId);
  if (!existing) throw new Error('Goal not found.');

  const updated: Goal = {
    ...existing,
    fundingMode: 'accounts',
    linkedAccountIds: Array.from(new Set(linkedAccountIds)),
  };
  await db.goals.put(updated);
  return updated;
}

/** Transitions a goal between active, completed, or archived states. */
export async function setGoalStatus(
  goalId: string,
  status: GoalStatus
): Promise<Goal> {
  const existing = await db.goals.get(goalId);
  if (!existing) throw new Error('Goal not found.');

  const updated: Goal = {
    ...existing,
    status,
    completedAt:
      status === 'completed'
        ? existing.completedAt || new Date().toISOString()
        : undefined,
  };
  await db.goals.put(updated);
  return updated;
}

/** Permanently deletes a goal. */
export async function deleteGoal(goalId: string): Promise<void> {
  await db.goals.delete(goalId);
}

export interface GoalMetricsSummary {
  savedInGoalCurrency: number;
  savedInDisplayCurrency: number;
  targetInDisplayCurrency: number;
  progressPct: number;
  isLacking: boolean;
}

/** Computes converted progress and account-backing health for display cards. */
export function evaluateGoalMetrics(
  goal: Goal,
  accounts: Account[],
  displayCurrency: CurrencyCode,
  usdToPhp: number
): GoalMetricsSummary {
  let savedInGoalCurrency = goal.currentAmount;
  let isLacking = false;

  if (goal.fundingMode === 'accounts') {
    const linked = new Set(goal.linkedAccountIds || []);
    const matchedAccounts = accounts.filter((acc) => linked.has(acc.id));
    savedInGoalCurrency = matchedAccounts.reduce(
      (sum, acc) =>
        sum + convertCurrency(acc.balance, acc.currency, goal.currency, usdToPhp),
      0
    );
    if (matchedAccounts.length === 0 || matchedAccounts.some((acc) => acc.balance < 0)) {
      isLacking = true;
    } else if (goal.currentAmount > 0 && savedInGoalCurrency < goal.currentAmount) {
      isLacking = true;
    }
  }

  const savedInDisplayCurrency = convertCurrency(
    savedInGoalCurrency,
    goal.currency,
    displayCurrency,
    usdToPhp
  );
  const targetInDisplayCurrency = convertCurrency(
    goal.targetAmount,
    goal.currency,
    displayCurrency,
    usdToPhp
  );
  const progressPct =
    goal.targetAmount > 0
      ? Math.min(100, Math.max(0, (savedInGoalCurrency / goal.targetAmount) * 100))
      : 0;

  return {
    savedInGoalCurrency: Math.round(savedInGoalCurrency * 100) / 100,
    savedInDisplayCurrency,
    targetInDisplayCurrency,
    progressPct,
    isLacking,
  };
}
