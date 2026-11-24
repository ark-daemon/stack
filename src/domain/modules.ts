import { addMonths, isValid, parseISO, setDate, startOfDay } from 'date-fns';
import type {
  CreditCard,
  ForexPosition,
  InsurancePolicy,
  PremiumCycle,
} from '../db';

/**
 * Optional modules ("wings"). Core budgeting (Home, Transactions, Budget,
 * Accounts, Bills, Insights, Categories) is always on. A module appears in
 * navigation only once it holds at least one item, unless the user hides it.
 */
export type ModuleId =
  | 'stocks'
  | 'crypto'
  | 'forex'
  | 'creditCards'
  | 'insurance'
  | 'loans'
  | 'goals'
  | 'shared';

/** Workspace view each module opens. Stocks and crypto share one view. */
export type ModuleView =
  | 'investments'
  | 'forex'
  | 'cards'
  | 'insurance'
  | 'loans'
  | 'goals'
  | 'shared';

export interface ModuleDefinition {
  id: ModuleId;
  label: string;
  view: ModuleView;
  description: string;
  firstItemHint: string;
}

export const MODULES: readonly ModuleDefinition[] = [
  {
    id: 'creditCards',
    label: 'Credit Cards',
    view: 'cards',
    description: 'Limits, statement balances, utilization, and due dates.',
    firstItemHint: 'Add your first card',
  },
  {
    id: 'loans',
    label: 'Loans',
    view: 'loans',
    description: 'OLA and installment plans with payoff priority.',
    firstItemHint: 'Add your first loan',
  },
  {
    id: 'insurance',
    label: 'Insurance',
    view: 'insurance',
    description: 'Policies, coverage, premiums, and renewal dates.',
    firstItemHint: 'Add your first policy',
  },
  {
    id: 'stocks',
    label: 'Stocks',
    view: 'investments',
    description: 'PSE and US shares with average cost and gain or loss.',
    firstItemHint: 'Add your first stock',
  },
  {
    id: 'crypto',
    label: 'Crypto',
    view: 'investments',
    description: 'Coins and wallets with live prices and cost basis.',
    firstItemHint: 'Add your first coin',
  },
  {
    id: 'forex',
    label: 'Forex',
    view: 'forex',
    description: 'Foreign currency you hold, with entry rate and gain or loss.',
    firstItemHint: 'Add your first currency',
  },
  {
    id: 'goals',
    label: 'Savings Goals',
    view: 'goals',
    description: 'Targets for trips, emergency funds, and big buys.',
    firstItemHint: 'Create your first goal',
  },
  {
    id: 'shared',
    label: 'Shared Household',
    view: 'shared',
    description: 'Share chosen accounts with a partner. Private stays private.',
    firstItemHint: 'Invite your partner',
  },
] as const;

export type ModuleItemCounts = Record<ModuleId, number>;

export function getModule(id: ModuleId): ModuleDefinition {
  const found = MODULES.find((m) => m.id === id);
  if (!found) throw new Error(`Unknown module: ${id}`);
  return found;
}

/** Modules that hold at least one item and are not hidden by the user. */
export function getActiveModules(
  counts: ModuleItemCounts,
  hidden: readonly ModuleId[] = []
): ModuleId[] {
  const hiddenSet = new Set(hidden);
  return MODULES.filter((m) => counts[m.id] > 0 && !hiddenSet.has(m.id)).map(
    (m) => m.id
  );
}

/** Module views to show in navigation, in MODULES order, without duplicates. */
export function getActiveModuleViews(active: readonly ModuleId[]): ModuleView[] {
  const views: ModuleView[] = [];
  for (const m of MODULES) {
    if (active.includes(m.id) && !views.includes(m.view)) views.push(m.view);
  }
  return views;
}

/** Navigation label for a module view, e.g. "Stocks & Crypto" when both are on. */
export function getModuleViewLabel(
  view: ModuleView,
  active: readonly ModuleId[]
): string {
  if (view === 'investments') {
    const hasStocks = active.includes('stocks');
    const hasCrypto = active.includes('crypto');
    if (hasStocks && hasCrypto) return 'Stocks & Crypto';
    if (hasCrypto) return 'Crypto';
    return 'Stocks';
  }
  const def = MODULES.find((m) => m.view === view);
  return def?.label ?? view;
}

// ---------------------------------------------------------------------------
// Credit cards
// ---------------------------------------------------------------------------

export function creditUtilization(card: Pick<CreditCard, 'creditLimit' | 'statementBalance'>): number {
  if (card.creditLimit <= 0) return 0;
  return Math.max(0, Math.round((card.statementBalance / card.creditLimit) * 100));
}

/** Next calendar date for a day-of-month, clamped to the month's last day. */
export function nextDateForDay(day: number, from: Date = new Date()): Date {
  const today = startOfDay(from);
  const clampToMonth = (base: Date) => {
    const lastDay = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    return setDate(base, Math.min(Math.max(1, day), lastDay));
  };
  const thisMonth = clampToMonth(today);
  if (thisMonth >= today) return thisMonth;
  return clampToMonth(addMonths(new Date(today.getFullYear(), today.getMonth(), 1), 1));
}

// ---------------------------------------------------------------------------
// Insurance
// ---------------------------------------------------------------------------

const CYCLE_MONTHS: Record<PremiumCycle, number> = {
  monthly: 1,
  quarterly: 3,
  semiannual: 6,
  yearly: 12,
};

export function advancePremiumDueDate(policy: Pick<InsurancePolicy, 'nextDueDate' | 'premiumCycle'>): string {
  const current = parseISO(policy.nextDueDate);
  const base = isValid(current) ? current : new Date();
  return addMonths(base, CYCLE_MONTHS[policy.premiumCycle]).toISOString();
}

/** Premium cost spread to one month, for budgeting. */
export function monthlyPremiumEquivalent(policy: Pick<InsurancePolicy, 'premiumAmount' | 'premiumCycle'>): number {
  return policy.premiumAmount / CYCLE_MONTHS[policy.premiumCycle];
}

// ---------------------------------------------------------------------------
// Forex
// ---------------------------------------------------------------------------

export interface ForexValuation {
  /** Current rate: base currency per 1 unit held. */
  currentRate: number;
  /** Value in base currency at the current rate. */
  currentValueBase: number;
  /** Cost in base currency at the entry rate. */
  costBase: number;
  /** Unrealized gain (+) or loss (−) in base currency. */
  gainBase: number;
  gainPct: number;
}

export function valueForexPosition(
  position: Pick<ForexPosition, 'amount' | 'entryRate'>,
  currentRate: number
): ForexValuation {
  const currentValueBase = position.amount * currentRate;
  const costBase = position.amount * position.entryRate;
  const gainBase = currentValueBase - costBase;
  const gainPct = costBase > 0 ? (gainBase / costBase) * 100 : 0;
  return { currentRate, currentValueBase, costBase, gainBase, gainPct };
}
