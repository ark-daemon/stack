import type {
  Account,
  BudgetCategory,
  CommuteStyle,
  CurrencyCode,
  RoutineLeg,
  RoutinePreset,
  TransactionType,
} from '../types/finance';
import {resolveAccountLiquidityTier} from './financeMetrics';

export const MAX_ROUTINES = 12;
export const MAX_ROUTINE_LEGS = 6;

export interface RoutineTransactionDraft {
  type: TransactionType;
  amount: number;
  categoryId: string;
  categoryName: string;
  merchant: string;
  note: string;
  date: string;
  accountId?: string;
  accountName?: string;
  currency: CurrencyCode;
  tags?: string[];
  loggedByName?: string;
  scope?: 'mine' | 'together';
  spaceId?: string;
  memberIds?: string[];
}

export function getRoutineTotal(routine: Pick<RoutinePreset, 'legs'>): number {
  const sum = routine.legs.reduce((total, leg) => {
    const val = Number.isFinite(leg.amount) && leg.amount > 0 ? leg.amount : 0;
    return total + val;
  }, 0);
  return Math.round(sum * 100) / 100;
}

function findCategoryIdByHints(
  categories: BudgetCategory[],
  hints: string[]
): string {
  const expenses = categories.filter((c) => c.categoryType !== 'income');
  const pool = expenses.length > 0 ? expenses : categories;
  for (const hint of hints) {
    const found = pool.find((c) => c.name.toLowerCase().includes(hint));
    if (found) return found.id;
  }
  return pool[0]?.id ?? '';
}

function findAccountIdByHints(
  accounts: Account[],
  hints: string[]
): string | undefined {
  for (const hint of hints) {
    const found = accounts.find((a) =>
      `${a.name} ${a.institution} ${a.preset} ${a.accountType}`
        .toLowerCase()
        .includes(hint)
    );
    if (found) return found.id;
  }
  return accounts[0]?.id;
}

function makeLeg(
  id: string,
  label: string,
  amount: number,
  categoryId: string,
  accountId?: string,
  tags?: string[]
): RoutineLeg {
  return {
    id,
    label,
    amount,
    categoryId,
    ...(accountId ? {accountId} : {}),
    ...(tags && tags.length > 0 ? {tags} : {}),
  };
}

export function getStarterRoutineTemplates(params: {
  style?: CommuteStyle;
  categories: BudgetCategory[];
  accounts: Account[];
}): RoutinePreset[] {
  const {style = 'commute', categories, accounts} = params;

  const commuteCat = findCategoryIdByHints(categories, ['commute', 'transport']);
  const ridesCat = findCategoryIdByHints(categories, ['rides', 'ride', 'commute', 'transport']);
  const fuelCat = findCategoryIdByHints(categories, ['fuel', 'gas', 'transport']);
  const tollsCat = findCategoryIdByHints(categories, ['tolls', 'park', 'transport']);
  const coffeeCat = findCategoryIdByHints(categories, ['coffee', 'snack', 'dining', 'food']);
  const snackCat = findCategoryIdByHints(categories, ['snacks', 'snack', 'dining', 'food']);
  const deliveryCat = findCategoryIdByHints(categories, ['delivery', 'dining', 'food']);

  const cashAcc = findAccountIdByHints(accounts, ['cash', 'wallet']);
  const storedValueAcc = findAccountIdByHints(accounts, ['beep', 'stored_value', 'filipay', 'cash']);
  const rfidAcc = findAccountIdByHints(accounts, ['autosweep', 'easytrip', 'rfid', 'stored_value']);
  const ewalletAcc = findAccountIdByHints(accounts, ['gcash', 'maya', 'ewallet', 'gotyme']);

  const commuteNormal: RoutinePreset = {
    id: 'tpl_commute_office',
    name: 'To Office (Normal)',
    icon: 'bus',
    color: 'sky',
    legs: [
      makeLeg('leg_trike', 'Tricycle', 20, commuteCat, cashAcc, ['commute']),
      makeLeg('leg_jeep', 'Modern Jeep', 17, commuteCat, cashAcc, ['commute']),
      makeLeg('leg_mrt', 'MRT / LRT', 20, commuteCat, storedValueAcc, ['commute']),
    ],
  };

  const lateRainSurge: RoutinePreset = {
    id: 'tpl_late_rain',
    name: 'Late / Rain Surge',
    icon: 'zap',
    color: 'amber',
    legs: [
      makeLeg('leg_moto', 'Angkas / Grab', 145, ridesCat, ewalletAcc, ['late-tax']),
      makeLeg('leg_coffee', 'Iced Coffee', 140, coffeeCat, ewalletAcc),
    ],
  };

  const driveAndToll: RoutinePreset = {
    id: 'tpl_drive_toll',
    name: 'Drive & Toll',
    icon: 'car',
    color: 'cobalt',
    legs: [
      makeLeg('leg_fuel', 'Fuel Top-Up', 1000, fuelCat, ewalletAcc),
      makeLeg('leg_toll', 'Toll / RFID', 160, tollsCat, rfidAcc ?? ewalletAcc),
      makeLeg('leg_park', 'Parking', 60, tollsCat, cashAcc),
    ],
  };

  const wfhBreak: RoutinePreset = {
    id: 'tpl_coffee_snack',
    name: 'Coffee & Snack Run',
    icon: 'coffee',
    color: 'coral',
    legs: [
      makeLeg('leg_brew', 'Iced Coffee / Matcha', 150, coffeeCat, ewalletAcc),
      makeLeg('leg_merienda', 'Merienda / Delivery', 149, style === 'wfh' ? deliveryCat : snackCat, ewalletAcc),
    ],
  };

  if (style === 'drive') {
    return [driveAndToll, lateRainSurge, wfhBreak];
  }
  if (style === 'both') {
    return [commuteNormal, driveAndToll, lateRainSurge];
  }
  if (style === 'wfh') {
    return [wfhBreak, lateRainSurge, commuteNormal];
  }
  return [commuteNormal, lateRainSurge, wfhBreak];
}

export function buildRoutineTransactions(params: {
  routine: RoutinePreset;
  categories: BudgetCategory[];
  accounts: Account[];
  defaultCurrency: CurrencyCode;
  date: string;
  scope?: 'mine' | 'together';
  ownerId?: string;
  spaceId?: string;
  memberIds?: string[];
  loggedByName?: string;
}): {
  drafts: RoutineTransactionDraft[];
  total: number;
} {
  const {
    routine,
    categories,
    accounts,
    defaultCurrency,
    date,
    scope = 'mine',
    ownerId,
    spaceId,
    memberIds,
    loggedByName,
  } = params;

  const fallbackCategory =
    categories.find((c) => c.categoryType !== 'income') ?? categories[0];

  const isLiquidWallet = (acc: Account) =>
    resolveAccountLiquidityTier(acc) === 'liquid';
  const matchesScope = (acc: Account) =>
    scope === 'together' ? acc.scope === 'together' : acc.scope !== 'together';
  const isOwned = (acc: Account) => !ownerId || !acc.ownerId || acc.ownerId === ownerId;

  const fallbackAccount =
    accounts.find((a) => isLiquidWallet(a) && isOwned(a) && matchesScope(a)) ??
    accounts.find((a) => isLiquidWallet(a) && isOwned(a)) ??
    accounts.find((a) => isLiquidWallet(a) && matchesScope(a)) ??
    accounts.find((a) => isLiquidWallet(a)) ??
    accounts.find((a) => isOwned(a) && matchesScope(a)) ??
    accounts.find((a) => matchesScope(a)) ??
    accounts[0];

  const drafts: RoutineTransactionDraft[] = [];
  let total = 0;

  for (const leg of routine.legs) {
    const amount = Number.isFinite(leg.amount) ? Math.round(leg.amount * 100) / 100 : 0;
    if (amount <= 0) continue;

    const category =
      categories.find((c) => c.id === leg.categoryId) ?? fallbackCategory;
    const account =
      (leg.accountId ? accounts.find((a) => a.id === leg.accountId) : undefined) ??
      fallbackAccount;

    const cleanLabel = leg.label.trim() || category?.name || routine.name;
    const tags = Array.isArray(leg.tags)
      ? leg.tags.map((t) => t.trim().toLowerCase()).filter(Boolean)
      : [];

    drafts.push({
      type: 'expense',
      amount,
      categoryId: category?.id ?? leg.categoryId ?? 'other',
      categoryName: category?.name ?? 'Other',
      merchant: cleanLabel,
      note: `Routine: ${routine.name}`,
      date,
      accountId: account?.id,
      accountName: account?.name,
      currency: account?.currency ?? defaultCurrency,
      ...(tags.length > 0 ? {tags} : {}),
      ...(loggedByName ? {loggedByName} : {}),
      scope,
      ...(scope === 'together' && spaceId ? {spaceId, memberIds} : {}),
    });
    total += amount;
  }

  return {
    drafts,
    total: Math.round(total * 100) / 100,
  };
}
