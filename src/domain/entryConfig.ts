import {
  addMonths,
  addWeeks,
  addYears,
  endOfMonth,
  parseISO,
  setDate,
} from 'date-fns';
import { db, type RecurrenceCadence } from '../db';

export interface CadenceOption {
  id: RecurrenceCadence;
  label: string;
  hint: string;
}

export const RECURRENCE_CADENCE_OPTIONS: CadenceOption[] = [
  { id: 'weekly', label: 'Weekly', hint: 'Every 7 days' },
  { id: 'biweekly', label: 'Every 2 weeks', hint: 'Every 14 days' },
  { id: 'twice_monthly', label: 'Twice monthly', hint: '15th & month-end' },
  { id: 'monthly', label: 'Monthly', hint: 'Once per month' },
  { id: 'quarterly', label: 'Quarterly', hint: 'Every 3 months' },
  { id: 'semiannual', label: 'Every 6 months', hint: 'Twice per year' },
  { id: 'yearly', label: 'Yearly', hint: 'Once per year' },
];

export function getCadenceLabel(cadence?: RecurrenceCadence): string {
  return (
    RECURRENCE_CADENCE_OPTIONS.find((opt) => opt.id === cadence)?.label ||
    'Monthly'
  );
}

/**
 * Advances a recurring bill's due date by one cadence interval.
 * Supports Philippine Kinsenas (twice monthly: 15th & end of month).
 */
export function advanceRecurringDueDate(
  currentIso: string,
  cadence: RecurrenceCadence
): string {
  const current = parseISO(currentIso);
  const safeCurrent = Number.isNaN(current.getTime()) ? new Date() : current;

  switch (cadence) {
    case 'weekly':
      return addWeeks(safeCurrent, 1).toISOString();
    case 'biweekly':
      return addWeeks(safeCurrent, 2).toISOString();
    case 'twice_monthly': {
      const day = safeCurrent.getDate();
      if (day <= 15) {
        return endOfMonth(safeCurrent).toISOString();
      }
      return setDate(addMonths(safeCurrent, 1), 15).toISOString();
    }
    case 'quarterly':
      return addMonths(safeCurrent, 3).toISOString();
    case 'semiannual':
      return addMonths(safeCurrent, 6).toISOString();
    case 'yearly':
      return addYears(safeCurrent, 1).toISOString();
    case 'monthly':
    default:
      return addMonths(safeCurrent, 1).toISOString();
  }
}

export interface CategoryMeta {
  name: string;
  emoji: string;
}

export interface CategoryGroup {
  id: string;
  title: string;
  emoji: string;
  items: CategoryMeta[];
}

export const EXPENSE_CATEGORY_GROUPS: CategoryGroup[] = [
  {
    id: 'essentials',
    title: 'ESSENTIALS',
    emoji: '🏠',
    items: [
      { name: 'Utilities', emoji: '💡' },
      { name: 'Loan & OLA', emoji: '💳' },
      { name: 'Health', emoji: '🩺' },
    ],
  },
  {
    id: 'food',
    title: 'FOOD & DRINKS',
    emoji: '🍽️',
    items: [
      { name: 'Food & Dining', emoji: '🍜' },
      { name: 'Shopping', emoji: '🛍️' },
      { name: 'Subscriptions', emoji: '🎵' },
    ],
  },
  {
    id: 'mobility',
    title: 'MOBILITY & WEALTH',
    emoji: '🚕',
    items: [
      { name: 'Transportation', emoji: '🚕' },
      { name: 'Investments', emoji: '📈' },
      { name: 'General', emoji: '🧾' },
    ],
  },
];

export const INCOME_CATEGORY_GROUPS: CategoryGroup[] = [
  {
    id: 'income',
    title: 'INCOME STREAMS',
    emoji: '💰',
    items: [
      { name: 'Salary', emoji: '🏦' },
      { name: 'Freelance', emoji: '💻' },
      { name: 'Dividends & Yield', emoji: '🌱' },
      { name: 'Bonus & Gift', emoji: '🎁' },
      { name: 'Other Income', emoji: '✨' },
    ],
  },
];

export const CATEGORY_EMOJI_MAP: Record<string, string> = {
  'Food & Dining': '🍜',
  Transportation: '🚕',
  Utilities: '💡',
  Subscriptions: '🎵',
  'Loan & OLA': '💳',
  Shopping: '🛍️',
  Health: '🩺',
  Investments: '📈',
  General: '🧾',
  Salary: '🏦',
  Freelance: '💻',
  'Dividends & Yield': '🌱',
  'Bonus & Gift': '🎁',
  'Other Income': '✨',
  'Internal Transfer': '🔄',
};

export function getCategoryEmoji(category: string): string {
  return CATEGORY_EMOJI_MAP[category] || '🏷️';
}

const CUSTOM_CATEGORIES_KEY = 'stack_custom_categories_v1';

export interface CustomCategoryEntry {
  name: string;
  type: 'expense' | 'income';
}

export async function loadCustomCategories(): Promise<CustomCategoryEntry[]> {
  try {
    const rec = await db.settings.get(CUSTOM_CATEGORIES_KEY);
    if (Array.isArray(rec?.value)) {
      return rec.value as CustomCategoryEntry[];
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

export async function saveCustomCategory(
  name: string,
  type: 'expense' | 'income'
): Promise<CustomCategoryEntry[]> {
  const clean = name.trim();
  if (!clean) return loadCustomCategories();

  const existing = await loadCustomCategories();
  if (
    existing.some(
      (c) => c.type === type && c.name.toLowerCase() === clean.toLowerCase()
    )
  ) {
    return existing;
  }

  const next = [...existing, { name: clean, type }];
  await db.settings.put({ key: CUSTOM_CATEGORIES_KEY, value: next });
  return next;
}

export interface QuickTemplate {
  id: string;
  label: string;
  type: 'expense' | 'income';
  amount: number;
  category: string;
  sourceAccountId?: string;
  note: string;
  tags?: string[];
}

const TEMPLATES_KEY = 'stack_quick_templates_v1';

export const DEFAULT_QUICK_TEMPLATES: QuickTemplate[] = [
  {
    id: 'tpl-grab',
    label: 'Grab Ride',
    type: 'expense',
    amount: 250,
    category: 'Transportation',
    note: 'Grab',
  },
  {
    id: 'tpl-lunch',
    label: 'Work Lunch',
    type: 'expense',
    amount: 180,
    category: 'Food & Dining',
    note: 'Lunch',
  },
  {
    id: 'tpl-coffee',
    label: 'Iced Coffee',
    type: 'expense',
    amount: 145,
    category: 'Food & Dining',
    note: 'Coffee',
  },
  {
    id: 'tpl-salary',
    label: 'Kinsenas Salary',
    type: 'income',
    amount: 25000,
    category: 'Salary',
    note: 'Kinsenas Payroll',
  },
  {
    id: 'tpl-freelance',
    label: 'Client Payment',
    type: 'income',
    amount: 5000,
    category: 'Freelance',
    note: 'Freelance Project',
  },
];

export function loadQuickTemplates(): QuickTemplate[] {
  try {
    const raw = localStorage.getItem(TEMPLATES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as QuickTemplate[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_QUICK_TEMPLATES;
}

export function saveQuickTemplate(template: Omit<QuickTemplate, 'id'>): QuickTemplate[] {
  const existing = loadQuickTemplates();
  const entry: QuickTemplate = {
    ...template,
    id: `tpl-${Date.now()}`,
  };
  const next = [entry, ...existing.slice(0, 11)];
  try {
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(next));
  } catch {
    // Ignore write failure
  }
  return next;
}

export function deleteQuickTemplate(id: string): QuickTemplate[] {
  const next = loadQuickTemplates().filter((t) => t.id !== id);
  try {
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(next));
  } catch {
    // Ignore write failure
  }
  return next;
}
