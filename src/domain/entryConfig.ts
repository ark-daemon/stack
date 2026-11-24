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
  color?: string;
}

export interface CategoryGroup {
  id: string;
  title: string;
  emoji: string;
  color?: string;
  type?: 'expense' | 'income';
  items: CategoryMeta[];
}

export interface CategoryGroupConfig {
  id: string;
  title: string;
  emoji: string;
  color: string;
  type: 'expense' | 'income';
  items: CategoryMeta[];
  isCustom?: boolean;
}

/** 36-swatch 4x9 color palette matching Cash Captain group customization dialog */
export const GROUP_COLOR_SWATCHES: readonly string[] = [
  '#C9736F', '#CC836E', '#CE936A', '#D0A466', '#D2B361', '#D4C25E', '#CBD063', '#B4D36A', '#9ED36D',
  '#84CE75', '#76C987', '#71C69B', '#72C2AE', '#75BEBE', '#7AB7CD', '#7EAEDB', '#80A2E4', '#8295E9',
  '#7D80C9', '#877CC7', '#9079C4', '#9A78C2', '#A677BF', '#B276BA', '#BC74B2', '#C576A8', '#CB779D',
  '#CE788F', '#CE7B87', '#9E938D', '#8C929C', '#7B859A', '#6D768E', '#646C80', '#6B5B95', '#8575B0',
];

export interface EmojiOption {
  emoji: string;
  keywords: string;
  section: string;
}

export const CATEGORY_EMOJI_LIBRARY: readonly EmojiOption[] = [
  // Finance & Symbols
  { emoji: '💰', keywords: 'money bag salary income savings cash', section: 'Finance' },
  { emoji: '🏦', keywords: 'bank salary deposit payroll', section: 'Finance' },
  { emoji: '💻', keywords: 'freelance laptop work tech remote', section: 'Finance' },
  { emoji: '🌱', keywords: 'dividends yield growth invest', section: 'Finance' },
  { emoji: '📈', keywords: 'stocks chart investments portfolio', section: 'Finance' },
  { emoji: '💳', keywords: 'card loan debt credit ola payment', section: 'Finance' },
  { emoji: '🧾', keywords: 'receipt bill invoice tax general', section: 'Finance' },
  { emoji: '⚖️', keywords: 'reconciliation balance adjust audit', section: 'Finance' },
  { emoji: '🪙', keywords: 'coin crypto currency token', section: 'Finance' },
  { emoji: '🎁', keywords: 'gift bonus present reward', section: 'Finance' },
  { emoji: '✨', keywords: 'sparkle bonus extra custom', section: 'Finance' },
  // Home & Essentials
  { emoji: '🏠', keywords: 'house home essentials rent mortgage', section: 'Essentials' },
  { emoji: '🏡', keywords: 'home rent condo apartment garden', section: 'Essentials' },
  { emoji: '💡', keywords: 'electricity bills utilities light power', section: 'Essentials' },
  { emoji: '💧', keywords: 'water utility bill home', section: 'Essentials' },
  { emoji: '📶', keywords: 'wifi internet phone fiber data', section: 'Essentials' },
  { emoji: '🛡️', keywords: 'insurance shield emergency health life', section: 'Essentials' },
  { emoji: '🔧', keywords: 'repair maintenance tools home', section: 'Essentials' },
  { emoji: '🧹', keywords: 'cleaning laundry chores home', section: 'Essentials' },
  // Food & Drinks
  { emoji: '🍽️', keywords: 'food dining restaurant plate dinner', section: 'Food & Drinks' },
  { emoji: '🛒', keywords: 'groceries supermarket cart market', section: 'Food & Drinks' },
  { emoji: '🍜', keywords: 'noodles ramen lunch dinner meal', section: 'Food & Drinks' },
  { emoji: '☕', keywords: 'coffee cafe drinks latte tea', section: 'Food & Drinks' },
  { emoji: '🛵', keywords: 'delivery grabfood foodpanda courier', section: 'Food & Drinks' },
  { emoji: '🍪', keywords: 'snacks dessert bakery cookie pastry', section: 'Food & Drinks' },
  { emoji: '🍕', keywords: 'pizza fast food party dinner', section: 'Food & Drinks' },
  { emoji: '🧋', keywords: 'milktea boba drink beverage', section: 'Food & Drinks' },
  // Transport & Travel
  { emoji: '🚕', keywords: 'taxi grab ride hailing transport', section: 'Transport & Travel' },
  { emoji: '🚗', keywords: 'car auto vehicle sedan drive', section: 'Transport & Travel' },
  { emoji: '⛽', keywords: 'gas fuel petrol station', section: 'Transport & Travel' },
  { emoji: '🅿️', keywords: 'parking toll expressway', section: 'Transport & Travel' },
  { emoji: '🚌', keywords: 'bus jeepney mrt commute public transit', section: 'Transport & Travel' },
  { emoji: '✈️', keywords: 'flight airplane travel vacation trip', section: 'Transport & Travel' },
  { emoji: '🏨', keywords: 'hotel staycation resort booking', section: 'Transport & Travel' },
  // Entertainment & Shopping
  { emoji: '🎬', keywords: 'cinema movies entertainment film', section: 'Entertainment & Shopping' },
  { emoji: '🎵', keywords: 'music spotify subscriptions streaming', section: 'Entertainment & Shopping' },
  { emoji: '🎮', keywords: 'gaming console steam playstation', section: 'Entertainment & Shopping' },
  { emoji: '📺', keywords: 'tv netflix youtube streaming video', section: 'Entertainment & Shopping' },
  { emoji: '🎟️', keywords: 'tickets events concert show', section: 'Entertainment & Shopping' },
  { emoji: '🛍️', keywords: 'shopping bag mall retail', section: 'Entertainment & Shopping' },
  { emoji: '👕', keywords: 'clothing apparel fashion shirt', section: 'Entertainment & Shopping' },
  { emoji: '📱', keywords: 'electronics phone gadget tech', section: 'Entertainment & Shopping' },
  { emoji: '📦', keywords: 'online shopping package shopee lazada', section: 'Entertainment & Shopping' },
  // Health, Wellness & Life
  { emoji: '🩺', keywords: 'health doctor clinic checkup medical', section: 'Health & Life' },
  { emoji: '💊', keywords: 'pharmacy medicine vitamins health', section: 'Health & Life' },
  { emoji: '🏋️', keywords: 'gym fitness workout sport', section: 'Health & Life' },
  { emoji: '🎓', keywords: 'education tuition school course book', section: 'Health & Life' },
  { emoji: '💍', keywords: 'wedding ring anniversary marriage', section: 'Health & Life' },
  { emoji: '🐾', keywords: 'pet dog cat vet food', section: 'Health & Life' },
  { emoji: '🏷️', keywords: 'tag label category custom', section: 'Health & Life' },
  // Smileys & Emotions
  { emoji: '😀', keywords: 'smile happy face joy', section: 'Smileys & Emotion' },
  { emoji: '😎', keywords: 'cool sunglasses vibe chill', section: 'Smileys & Emotion' },
  { emoji: '🥳', keywords: 'party celebrate birthday fun', section: 'Smileys & Emotion' },
  { emoji: '😌', keywords: 'calm peaceful relaxed relief', section: 'Smileys & Emotion' },
  { emoji: '🚀', keywords: 'rocket fast launch growth', section: 'Smileys & Emotion' },
  { emoji: '🎯', keywords: 'goal target bullseye focus', section: 'Smileys & Emotion' },
];

export const DEFAULT_CATEGORY_GROUPS: CategoryGroupConfig[] = [
  {
    id: 'income',
    title: 'Income',
    emoji: '💰',
    color: '#D2B361',
    type: 'income',
    items: [
      { name: 'Salary', emoji: '🏦', color: '#84CE75' },
      { name: 'Freelance', emoji: '💻', color: '#75BEBE' },
      { name: 'Dividends & Yield', emoji: '🌱', color: '#71C69B' },
      { name: 'Bonus & Gift', emoji: '🎁', color: '#B778E3' },
      { name: 'Other Income', emoji: '✨', color: '#9C7FE8' },
    ],
  },
  {
    id: 'essentials',
    title: 'Essentials',
    emoji: '🏠',
    color: '#9A5B0C',
    type: 'expense',
    items: [
      { name: 'Bills & Utilities', emoji: '💡', color: '#D2B361' },
      { name: 'Rent / Mortgage', emoji: '🏡', color: '#CE936A' },
      { name: 'Insurance', emoji: '🛡️', color: '#80A2E4' },
      { name: 'Utilities', emoji: '📶', color: '#7EAEDB' },
    ],
  },
  {
    id: 'food-drinks',
    title: 'Food & Drinks',
    emoji: '🍽️',
    color: '#D074D6',
    type: 'expense',
    items: [
      { name: 'Groceries', emoji: '🛒', color: '#76C987' },
      { name: 'Restaurants', emoji: '🍽️', color: '#D074D6' },
      { name: 'Food & Dining', emoji: '🍜', color: '#CC836E' },
      { name: 'Coffee & Drinks', emoji: '☕', color: '#9E938D' },
      { name: 'Food Delivery', emoji: '🛵', color: '#D0A466' },
      { name: 'Snacks', emoji: '🍪', color: '#CE936A' },
    ],
  },
  {
    id: 'transportation',
    title: 'Transportation',
    emoji: '🚕',
    color: '#7EAEDB',
    type: 'expense',
    items: [
      { name: 'Ride-Hailing', emoji: '🚗', color: '#80A2E4' },
      { name: 'Transportation', emoji: '🚕', color: '#7EAEDB' },
      { name: 'Gas & Fuel', emoji: '⛽', color: '#C9736F' },
      { name: 'Parking & Tolls', emoji: '🅿️', color: '#8C929C' },
      { name: 'Public Transit', emoji: '🚌', color: '#7AB7CD' },
    ],
  },
  {
    id: 'entertainment',
    title: 'Entertainment',
    emoji: '🎬',
    color: '#9C7FE8',
    type: 'expense',
    items: [
      { name: 'Subscriptions', emoji: '🎵', color: '#A97BE6' },
      { name: 'Gaming', emoji: '🎮', color: '#8689EB' },
      { name: 'Streaming', emoji: '📺', color: '#7EAEDB' },
      { name: 'Events', emoji: '🎟️', color: '#DA74C9' },
    ],
  },
  {
    id: 'shopping',
    title: 'Shopping',
    emoji: '🛍️',
    color: '#DF79A4',
    type: 'expense',
    items: [
      { name: 'Shopping', emoji: '🛍️', color: '#DF79A4' },
      { name: 'Clothing', emoji: '👕', color: '#C475DF' },
      { name: 'Electronics', emoji: '📱', color: '#7B859A' },
      { name: 'Online Shopping', emoji: '📦', color: '#D0A466' },
    ],
  },
  {
    id: 'health',
    title: 'Health & Wellness',
    emoji: '🩺',
    color: '#71C69B',
    type: 'expense',
    items: [
      { name: 'Health', emoji: '🩺', color: '#71C69B' },
      { name: 'Pharmacy', emoji: '💊', color: '#75BEBE' },
      { name: 'Fitness', emoji: '🏋️', color: '#84CE75' },
    ],
  },
  {
    id: 'debt-wealth',
    title: 'Loans & Wealth',
    emoji: '💳',
    color: '#8689EB',
    type: 'expense',
    items: [
      { name: 'Loan & OLA', emoji: '💳', color: '#C9736F' },
      { name: 'Investments', emoji: '📈', color: '#8689EB' },
      { name: 'General', emoji: '🧾', color: '#8C929C' },
    ],
  },
];

// Preserved grouped arrays for sub-pickers and tests
export const EXPENSE_CATEGORY_GROUPS: CategoryGroup[] = DEFAULT_CATEGORY_GROUPS.filter(
  (g) => g.type === 'expense'
).map((g) => ({
  id: g.id,
  title: g.title.toUpperCase(),
  emoji: g.emoji,
  color: g.color,
  type: g.type,
  items: g.items,
}));

export const INCOME_CATEGORY_GROUPS: CategoryGroup[] = DEFAULT_CATEGORY_GROUPS.filter(
  (g) => g.type === 'income'
).map((g) => ({
  id: g.id,
  title: g.title.toUpperCase(),
  emoji: g.emoji,
  color: g.color,
  type: g.type,
  items: g.items,
}));

export const CATEGORY_EMOJI_MAP: Record<string, string> = {
  ...Object.fromEntries(
    DEFAULT_CATEGORY_GROUPS.flatMap((g) => g.items.map((item) => [item.name, item.emoji]))
  ),
  'Internal Transfer': '🔄',
  Reconciliation: '⚖️',
};

export function getCategoryEmoji(category: string): string {
  return CATEGORY_EMOJI_MAP[category] || '🏷️';
}

const CUSTOM_CATEGORIES_KEY = 'stack_custom_categories_v1';
const CATEGORY_GROUPS_KEY = 'stack_category_groups_v2';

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

function cloneDefaultGroups(): CategoryGroupConfig[] {
  return DEFAULT_CATEGORY_GROUPS.map((g) => ({
    ...g,
    items: g.items.map((item) => ({ ...item })),
  }));
}

export async function loadCategoryGroups(): Promise<CategoryGroupConfig[]> {
  try {
    const rec = await db.settings.get(CATEGORY_GROUPS_KEY);
    if (Array.isArray(rec?.value) && rec.value.length > 0) {
      return rec.value as CategoryGroupConfig[];
    }
  } catch {
    // Fallback to defaults below
  }

  const base = cloneDefaultGroups();
  const legacyCustom = await loadCustomCategories();
  if (legacyCustom.length > 0) {
    const existingNames = new Set(
      base.flatMap((g) => g.items.map((i) => i.name.toLowerCase()))
    );
    for (const c of legacyCustom) {
      if (existingNames.has(c.name.toLowerCase())) continue;
      const targetGroup =
        c.type === 'income'
          ? base.find((g) => g.type === 'income')
          : base.find((g) => g.id === 'debt-wealth') || base[1];
      targetGroup?.items.push({
        name: c.name,
        emoji: getCategoryEmoji(c.name),
        color: '#8689EB',
      });
    }
  }
  return base;
}

async function persistCategoryGroups(
  groups: CategoryGroupConfig[]
): Promise<CategoryGroupConfig[]> {
  await db.settings.put({ key: CATEGORY_GROUPS_KEY, value: groups });
  return groups;
}

export async function saveCategoryGroup(input: {
  id?: string;
  title: string;
  emoji: string;
  color: string;
  type: 'expense' | 'income';
}): Promise<CategoryGroupConfig[]> {
  const cleanTitle = input.title.trim();
  if (!cleanTitle) return loadCategoryGroups();

  const groups = await loadCategoryGroups();
  if (input.id) {
    const next = groups.map((g) =>
      g.id === input.id
        ? {
            ...g,
            title: cleanTitle,
            emoji: input.emoji || g.emoji || '🏷️',
            color: input.color || g.color || '#9A5B0C',
            type: input.type,
          }
        : g
    );
    return persistCategoryGroups(next);
  }

  const id = `grp-${cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`;
  const created: CategoryGroupConfig = {
    id,
    title: cleanTitle,
    emoji: input.emoji || '🏷️',
    color: input.color || '#9A5B0C',
    type: input.type,
    items: [],
    isCustom: true,
  };
  return persistCategoryGroups([...groups, created]);
}

export async function deleteCategoryGroup(
  groupId: string
): Promise<CategoryGroupConfig[]> {
  const groups = await loadCategoryGroups();
  const next = groups.filter((g) => g.id !== groupId);
  return persistCategoryGroups(next.length > 0 ? next : cloneDefaultGroups());
}

export async function addCategoryToGroup(
  groupId: string,
  item: CategoryMeta
): Promise<CategoryGroupConfig[]> {
  const cleanName = item.name.trim();
  if (!cleanName) return loadCategoryGroups();

  const groups = await loadCategoryGroups();
  const target = groups.find((g) => g.id === groupId);
  if (!target) return groups;

  if (
    target.items.some((i) => i.name.toLowerCase() === cleanName.toLowerCase())
  ) {
    return groups;
  }

  const next = groups.map((g) =>
    g.id === groupId
      ? {
          ...g,
          items: [
            ...g.items,
            {
              name: cleanName,
              emoji: item.emoji || '🏷️',
              color: item.color || g.color || '#9A5B0C',
            },
          ],
        }
      : g
  );
  return persistCategoryGroups(next);
}

export async function updateCategoryInGroup(
  groupId: string,
  previousName: string,
  updated: CategoryMeta
): Promise<CategoryGroupConfig[]> {
  const cleanName = updated.name.trim();
  if (!cleanName) return loadCategoryGroups();

  const groups = await loadCategoryGroups();
  const next = groups.map((g) =>
    g.id === groupId
      ? {
          ...g,
          items: g.items.map((item) =>
            item.name === previousName
              ? {
                  name: cleanName,
                  emoji: updated.emoji || item.emoji || '🏷️',
                  color: updated.color || item.color || g.color,
                }
              : item
          ),
        }
      : g
  );
  return persistCategoryGroups(next);
}

export async function deleteCategoryFromGroup(
  groupId: string,
  categoryName: string
): Promise<CategoryGroupConfig[]> {
  const groups = await loadCategoryGroups();
  const next = groups.map((g) =>
    g.id === groupId
      ? {
          ...g,
          items: g.items.filter((item) => item.name !== categoryName),
        }
      : g
  );
  return persistCategoryGroups(next);
}

export async function saveCustomCategory(
  name: string,
  type: 'expense' | 'income',
  options?: { emoji?: string; groupId?: string; color?: string }
): Promise<CustomCategoryEntry[]> {
  const clean = name.trim();
  if (!clean) return loadCustomCategories();

  const existing = await loadCustomCategories();
  let nextCustom = existing;
  if (
    !existing.some(
      (c) => c.type === type && c.name.toLowerCase() === clean.toLowerCase()
    )
  ) {
    nextCustom = [...existing, { name: clean, type }];
    await db.settings.put({ key: CUSTOM_CATEGORIES_KEY, value: nextCustom });
  }

  const groups = await loadCategoryGroups();
  const targetGroup =
    (options?.groupId && groups.find((g) => g.id === options.groupId)) ||
    groups.find((g) => g.type === type) ||
    groups[0];
  if (targetGroup) {
    await addCategoryToGroup(targetGroup.id, {
      name: clean,
      emoji: options?.emoji || '🏷️',
      color: options?.color || targetGroup.color,
    });
  }

  return nextCustom;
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
    category: 'Ride-Hailing',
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
    category: 'Coffee & Drinks',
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
