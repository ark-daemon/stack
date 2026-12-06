import {
  ACCOUNT_PRESETS,
  CURRENCY_CODES,
  LIMITS,
  type Account,
  type AccountType,
  type BudgetCategory,
  type CategoryColor,
  type CreditCard,
  type CurrencyCode,
  type Transaction,
  type TransactionType,
} from '../types/finance';
import {getTodayISO} from './format';

export interface QuickEntryAccountOption {
  id: string;
  name: string;
  institution: string;
  preset: string;
  accountType: AccountType;
  currency: CurrencyCode;
  balance?: number;
  color: CategoryColor;
  scope?: 'mine' | 'together';
  isCreditCard?: boolean;
  statementBalance?: number;
  creditLimit?: number;
}

export type CategoryMatchSource = 'history' | 'direct' | 'keyword' | 'fallback';

export interface CategorySuggestionResult {
  category: BudgetCategory;
  source: CategoryMatchSource;
  matchedTerm?: string;
}

export interface ParsedQuickEntry {
  valid: boolean;
  type: TransactionType;
  amount: number;
  amountExpression?: string;
  currency: CurrencyCode;
  currencyMatched?: boolean;
  currencyAmbiguous?: boolean;
  merchant: string;
  date: string;
  tags: string[];
  matchedAccount?: QuickEntryAccountOption;
  matchedToAccount?: QuickEntryAccountOption;
  matchedCategory?: BudgetCategory;
  categoryAutoMatched?: boolean;
  categoryMatchSource?: CategoryMatchSource;
  inferredCategoryLabel: string;
}

const ISO_DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MATH_MULTIPLY_X_REGEX = /(\d(?:\.\d+)?\s*[km]?|\))\s*x\s*(\d|\()/gi;

type MathToken =
  | {kind: 'num'; value: number}
  | {kind: 'op'; value: '+' | '-' | '*' | '/'}
  | {kind: 'paren'; value: '(' | ')'};

function normalizeMathExpression(raw: string): string {
  return raw
    .trim()
    .replace(/[×]/g, '*')
    .replace(/[÷]/g, '/')
    .replace(/[−–]/g, '-')
    .replace(MATH_MULTIPLY_X_REGEX, '$1*$2');
}

/**
 * Checks whether an amount string contains an inline binary arithmetic operator
 * without misclassifying ISO dates such as 2026-11-29.
 */
export function hasMathOperator(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || ISO_DATE_ONLY_REGEX.test(trimmed)) return false;
  const normalized = normalizeMathExpression(trimmed).replace(/^[+-]\s*/, '');
  return /(\d(?:\.\d+)?\s*[km]?|\))\s*[+\-*/]\s*(\(?\d)/i.test(normalized);
}

function tokenizeMathExpression(expr: string): MathToken[] | null {
  const tokens: MathToken[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({kind: 'op', value: ch});
      i += 1;
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({kind: 'paren', value: ch});
      i += 1;
      continue;
    }
    if (/\d|\./.test(ch)) {
      let end = i;
      let sawDigit = false;
      let sawDot = false;
      while (end < expr.length) {
        const c = expr[end];
        if (/\d/.test(c)) {
          sawDigit = true;
          end += 1;
        } else if (c === ',' && sawDigit && !sawDot) {
          end += 1;
        } else if (c === '.' && !sawDot) {
          sawDot = true;
          end += 1;
        } else {
          break;
        }
      }
      if (!sawDigit) return null;
      const baseNum = parseFloat(expr.slice(i, end).replace(/,/g, ''));
      if (!Number.isFinite(baseNum)) return null;
      let multiplier = 1;
      if (end < expr.length && /[km]/i.test(expr[end])) {
        const suffix = expr[end].toLowerCase();
        multiplier = suffix === 'k' ? 1000 : 1_000_000;
        end += 1;
      }
      tokens.push({kind: 'num', value: baseNum * multiplier});
      i = end;
      continue;
    }
    return null;
  }
  return tokens;
}

/**
 * Safely evaluates a simple arithmetic amount expression (e.g. "145+85", "1200/3",
 * "450*2", "1.5k+250", "(145+85)/2") using a recursive-descent parser (no eval).
 * Returns null for invalid syntax, ISO dates, division by zero, or non-positive totals.
 */
export function evaluateAmountExpression(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed || ISO_DATE_ONLY_REGEX.test(trimmed)) return null;

  const normalized = normalizeMathExpression(trimmed);
  const tokens = tokenizeMathExpression(normalized);
  if (!tokens || tokens.length === 0) return null;

  let pos = 0;

  const parsePrimary = (): number | null => {
    const tok = tokens[pos];
    if (!tok) return null;
    if (tok.kind === 'num') {
      pos += 1;
      return tok.value;
    }
    if (tok.kind === 'paren' && tok.value === '(') {
      pos += 1;
      const inner = parseAdditive();
      const closeTok = tokens[pos];
      if (inner === null || !closeTok || closeTok.kind !== 'paren' || closeTok.value !== ')') {
        return null;
      }
      pos += 1;
      return inner;
    }
    return null;
  };

  const parseUnary = (): number | null => {
    const tok = tokens[pos];
    if (tok && tok.kind === 'op' && (tok.value === '+' || tok.value === '-')) {
      pos += 1;
      const val = parseUnary();
      if (val === null) return null;
      return tok.value === '-' ? -val : val;
    }
    return parsePrimary();
  };

  const parseMultiplicative = (): number | null => {
    let left = parseUnary();
    if (left === null) return null;
    while (pos < tokens.length) {
      const tok = tokens[pos];
      if (tok.kind !== 'op' || (tok.value !== '*' && tok.value !== '/')) break;
      pos += 1;
      const right = parseUnary();
      if (right === null) return null;
      if (tok.value === '/') {
        if (right === 0) return null;
        left = left / right;
      } else {
        left = left * right;
      }
    }
    return left;
  };

  const parseAdditive = (): number | null => {
    let left = parseMultiplicative();
    if (left === null) return null;
    while (pos < tokens.length) {
      const tok = tokens[pos];
      if (tok.kind !== 'op' || (tok.value !== '+' && tok.value !== '-')) break;
      pos += 1;
      const right = parseMultiplicative();
      if (right === null) return null;
      left = tok.value === '+' ? left + right : left - right;
    }
    return left;
  };

  const result = parseAdditive();
  if (result === null || pos !== tokens.length) return null;
  if (!Number.isFinite(result) || result <= 0 || result > LIMITS.AMOUNT_MAX) return null;
  return Math.round(result * 100) / 100;
}

const INCOME_KEYWORDS = [
  'salary',
  'payroll',
  'sweldo',
  'bonus',
  'freelance',
  'client',
  'dividend',
  'interest',
  'refund',
  'cashback',
  'received',
  'income',
];

const MERCHANT_CATEGORY_HINTS: {keywords: string[]; categoryHints: string[]; label: string}[] = [
  {
    keywords: [
      'starbucks',
      'sbux',
      'sb',
      'pickup coffee',
      'pickup',
      'zus',
      'dunkin',
      'tim hortons',
      "bo's",
      'bos coffee',
      'highlands',
      'coffee',
      'latte',
      'matcha',
      'bubble tea',
      'milk tea',
      'milktea',
      'boba',
      'coco',
      'gong cha',
    ],
    categoryHints: ['coffee', 'snack', 'dining', 'food'],
    label: 'Coffee',
  },
  {
    keywords: ['grabfood', 'foodpanda', 'deliveroo'],
    categoryHints: ['delivery', 'dining', 'food'],
    label: 'Delivery',
  },
  {
    keywords: [
      'grocery',
      'groceries',
      'sm supermarket',
      'sm groceries',
      'south groceries',
      'savemore',
      'puregold',
      'robinsons',
      's&r',
      'snr',
      'landers',
      'palengke',
      '7-eleven',
      '711',
      'lawson',
      'uncle john',
      'alfamart',
    ],
    categoryHints: ['grocer', 'food'],
    label: 'Groceries',
  },
  {
    keywords: ['snacks', 'snack', 'merienda', 'kwek'],
    categoryHints: ['snack', 'coffee', 'dining', 'food'],
    label: 'Snacks',
  },
  {
    keywords: [
      'jollibee',
      'mcdo',
      'mcdonalds',
      "mcdonald's",
      'kfc',
      'chowking',
      'mang inasal',
      'greenwich',
      'bonchon',
      'frankies',
      'kanto',
      'samgyup',
      'pho',
      'ramen',
      'lunch',
      'dinner',
      'breakfast',
    ],
    categoryHints: ['dining', 'food', 'eat', 'restaurant', 'snack'],
    label: 'Dining',
  },
  {
    keywords: [
      'beep',
      'mrt',
      'lrt',
      'pnr',
      'carousel',
      'edsa',
      'jeepney',
      'jeep',
      'tricycle',
      'trike',
      'bus',
      'uv',
      'fx',
      'filipay',
      'commute',
    ],
    categoryHints: ['commute', 'transport', 'transit'],
    label: 'Commute',
  },
  {
    keywords: ['angkas', 'moveit', 'move it', 'joyride', 'grabcar', 'grab', 'indrive', 'taxi'],
    categoryHints: ['rides', 'ride', 'transport', 'commute'],
    label: 'Rides',
  },
  {
    keywords: ['petron', 'shell', 'caltex', 'unioil', 'seaoil', 'cleanfuel', 'gas', 'fuel', 'diesel'],
    categoryHints: ['fuel', 'transport', 'car'],
    label: 'Fuel',
  },
  {
    keywords: ['carwash', 'vulcanizing'],
    categoryHints: ['car care', 'car', 'transport', 'upkeep'],
    label: 'Car Care',
  },
  {
    keywords: ['easytrip', 'autosweep', 'rfid', 'toll', 'slex', 'nlex', 'skyway', 'parking'],
    categoryHints: ['tolls', 'park', 'transport', 'car'],
    label: 'Tolls & Park',
  },
  {
    keywords: ['meralco', 'electric', 'electricity'],
    categoryHints: ['electric', 'utilit', 'bill', 'home'],
    label: 'Electric',
  },
  {
    keywords: ['maynilad', 'manila water', 'water'],
    categoryHints: ['water', 'utilit', 'bill', 'home'],
    label: 'Water',
  },
  {
    keywords: ['pldt', 'converge', 'internet', 'wifi', 'fiber'],
    categoryHints: ['internet', 'wifi', 'utilit', 'bill', 'home'],
    label: 'Internet',
  },
  {
    keywords: ['globe', 'smart', 'dito', 'gomo', 'load', 'promo'],
    categoryHints: ['mobile', 'telco', 'load', 'bill', 'utilit'],
    label: 'Mobile',
  },
  {
    keywords: ['rent', 'condo', 'assoc dues', 'assoc', 'dues'],
    categoryHints: ['rent', 'housing', 'condo', 'home', 'bill'],
    label: 'Rent',
  },
  {
    keywords: ['chatgpt', 'openai', 'claude', 'cursor', 'vercel', 'supabase', 'canva', 'adobe', 'icloud', 'gemini'],
    categoryHints: ['cloud', 'apps', 'sub', 'digital', 'stream'],
    label: 'Cloud & AI',
  },
  {
    keywords: ['steam', 'psn', 'valorant'],
    categoryHints: ['games', 'game', 'apps', 'digital', 'leisure'],
    label: 'Games',
  },
  {
    keywords: ['spotify', 'netflix', 'youtube', 'disney', 'apple', 'cinema', 'movie', 'date', 'flowers'],
    categoryHints: ['streaming', 'apps', 'events', 'hangouts', 'dates', 'sub', 'leisure', 'shop'],
    label: 'Streaming',
  },
  {
    keywords: ['uniqlo', 'zara', 'h&m', 'shein', 'zalora', 'nike'],
    categoryHints: ['clothes', 'apparel', 'shop', 'online', 'lifestyle'],
    label: 'Clothes',
  },
  {
    keywords: ['shopee', 'lazada', 'tiktok shop', 'tiktok', 'amazon'],
    categoryHints: ['online', 'shop', 'lifestyle'],
    label: 'Online',
  },
  {
    keywords: ['mercury drug', 'mercury', 'watsons', 'southstar', 'tgp', 'rose pharmacy', 'pharmacy', 'medicine', 'vitamins'],
    categoryHints: ['med', 'pharmacy', 'health', 'wellness'],
    label: 'Meds',
  },
  {
    keywords: ['hospital', 'clinic', 'dentist', 'doctor'],
    categoryHints: ['doctor', 'medical', 'health', 'wellness'],
    label: 'Doctor',
  },
  {
    keywords: ['gym', 'anytime fitness', 'anytime'],
    categoryHints: ['fitness', 'gym', 'health', 'wellness'],
    label: 'Fitness',
  },
  {
    keywords: ['haircut', 'barber', 'salon'],
    categoryHints: ['self-care', 'care', 'personal', 'groom', 'lifestyle', 'health'],
    label: 'Self-Care',
  },
  {
    keywords: ['laundry'],
    categoryHints: ['upkeep', 'home', 'self-care', 'personal', 'bill'],
    label: 'Upkeep',
  },
  {
    keywords: ['vet', 'pet'],
    categoryHints: ['pet', 'health', 'personal', 'lifestyle'],
    label: 'Pets',
  },
  {
    keywords: ['cebu pacific', 'cebupac', 'pal', 'airasia', 'hotel', 'airbnb', 'flight', 'klook'],
    categoryHints: ['travel', 'trip', 'vacation', 'getaway'],
    label: 'Travel & Trips',
  },
];

function keywordMatchesHaystack(haystack: string, keyword: string): boolean {
  if (keyword.includes(' ') || keyword.includes('&') || keyword.includes('-') || keyword.includes("'")) {
    return haystack.includes(keyword);
  }
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${escaped}\\b`, 'i').test(haystack);
}

/**
 * Local, synchronous auto-category engine for Quick Entry:
 * Priority 1: User's own recent transaction history (learns personal merchants & notes).
 * Priority 2: Direct category name match, then built-in Everyday & PH keyword dictionary.
 */
export function suggestCategory(
  text: string,
  recentTransactions: Pick<
    Transaction,
    'type' | 'merchant' | 'note' | 'categoryId' | 'date' | 'isReconciliation'
  >[],
  categories: BudgetCategory[],
  txType: TransactionType = 'expense'
): CategorySuggestionResult | null {
  if (txType === 'transfer') return null;
  const clean = text.trim().toLowerCase();
  if (clean.length < 2) return null;

  const pool =
    txType === 'income'
      ? categories.filter((c) => c.categoryType === 'income')
      : categories.filter((c) => c.categoryType !== 'income');
  if (pool.length === 0) return null;

  const poolById = new Map(pool.map((c) => [c.id, c]));

  // Strip numbers, currency symbols/words, and stop words to get clean searchable merchant text
  const cleanedText = clean
    .replace(/#[a-z0-9_-]+/gi, ' ')
    .replace(/[₱$€£¥₩฿₫₹]/g, ' ')
    .replace(/\b\d+(?:[.,]\d+)?[km]?\b/gi, ' ')
    .replace(/\b(php|usd|thb|baht|jpy|yen|sgd|krw|won|eur|gbp|hkd|twd|aud|cad|pesos?|dollars?|euros?|pounds?)\b/gi, ' ')
    .replace(/\b(at|on|via|using|from|to|for|today|yesterday)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleanedText.length < 2) return null;

  const tokens = cleanedText.split(/[^a-z0-9&'-]+/).filter((t) => t.length >= 2);

  // Priority 1: Strong User History match (exact or full-merchant phrase match)
  const strongHistoryScores = new Map<string, {score: number; latestDate: string; term: string}>();
  const weakHistoryScores = new Map<string, {score: number; latestDate: string; term: string}>();
  for (const tx of recentTransactions) {
    if (tx.isReconciliation || tx.type !== txType) continue;
    if (!tx.categoryId || !poolById.has(tx.categoryId)) continue;
    const pastMerchant = (tx.merchant || '').trim().toLowerCase();
    const pastNote = (tx.note || '').trim().toLowerCase();
    if (!pastMerchant && !pastNote) continue;

    if (
      pastMerchant.length >= 3 &&
      (cleanedText.includes(pastMerchant) || pastMerchant.includes(cleanedText))
    ) {
      const weight = pastMerchant === cleanedText ? 6 : 4;
      const prev = strongHistoryScores.get(tx.categoryId);
      strongHistoryScores.set(tx.categoryId, {
        score: (prev?.score ?? 0) + weight,
        latestDate: !prev || tx.date > prev.latestDate ? tx.date : prev.latestDate,
        term: prev && prev.score >= weight ? prev.term : pastMerchant,
      });
      continue;
    }

    let weakWeight = 0;
    let weakTerm = '';
    if (pastMerchant.length >= 3) {
      const strongToken = tokens.find(
        (tok) => tok.length >= 4 && keywordMatchesHaystack(pastMerchant, tok)
      );
      if (strongToken) {
        weakWeight = 2;
        weakTerm = strongToken;
      }
    }
    if (weakWeight === 0 && pastNote.length >= 3) {
      const noteToken = tokens.find(
        (tok) => tok.length >= 4 && keywordMatchesHaystack(pastNote, tok)
      );
      if (noteToken) {
        weakWeight = 1;
        weakTerm = noteToken;
      }
    }
    if (weakWeight > 0) {
      const prev = weakHistoryScores.get(tx.categoryId);
      weakHistoryScores.set(tx.categoryId, {
        score: (prev?.score ?? 0) + weakWeight,
        latestDate: !prev || tx.date > prev.latestDate ? tx.date : prev.latestDate,
        term: prev && prev.score >= weakWeight ? prev.term : weakTerm,
      });
    }
  }

  const pickBestScore = (
    scores: Map<string, {score: number; latestDate: string; term: string}>
  ): CategorySuggestionResult | null => {
    if (scores.size === 0) return null;
    let bestId: string | null = null;
    let bestScore = -1;
    let bestDate = '';
    let bestTerm = '';
    for (const [catId, info] of scores.entries()) {
      if (info.score > bestScore || (info.score === bestScore && info.latestDate > bestDate)) {
        bestId = catId;
        bestScore = info.score;
        bestDate = info.latestDate;
        bestTerm = info.term;
      }
    }
    if (!bestId) return null;
    const cat = poolById.get(bestId);
    return cat ? {category: cat, source: 'history', matchedTerm: bestTerm} : null;
  };

  const strongHistoryHit = pickBestScore(strongHistoryScores);
  if (strongHistoryHit) return strongHistoryHit;

  // Priority 2A: Direct match against user's category names
  const longTokens = tokens.filter((t) => t.length >= 3);
  if (longTokens.length > 0) {
    const directCat = pool.find((c) => {
      const catWords = c.name.toLowerCase().split(/[^a-z0-9]+/);
      return longTokens.some((tok) =>
        catWords.some((w) => w.startsWith(tok) || (tok.startsWith(w) && w.length >= 3))
      );
    });
    if (directCat) {
      return {category: directCat, source: 'direct', matchedTerm: directCat.name};
    }
  }

  // Priority 2B: Built-in Everyday & PH Keyword Dictionary
  for (const rule of MERCHANT_CATEGORY_HINTS) {
    const matchedKw = rule.keywords.find((kw) => keywordMatchesHaystack(cleanedText, kw));
    if (matchedKw) {
      for (const hint of rule.categoryHints) {
        const foundCat = pool.find((c) => c.name.toLowerCase().includes(hint));
        if (foundCat) {
          return {category: foundCat, source: 'keyword', matchedTerm: matchedKw};
        }
      }
    }
  }

  // Priority 2C: Weaker single-token history fallback
  return pickBestScore(weakHistoryScores);
}

const WEEKDAYS: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

const MONTHS: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getLastWeekdayISO(targetDay: number): string {
  const d = new Date();
  const curr = d.getDay();
  let diff = (curr - targetDay + 7) % 7;
  if (diff === 0) diff = 7;
  d.setDate(d.getDate() - diff);
  return toISODate(d);
}

export function buildAccountOptions(
  accounts: Account[],
  creditCards: CreditCard[] = []
): QuickEntryAccountOption[] {
  const regular: QuickEntryAccountOption[] = accounts.map((acc) => ({
    id: acc.id,
    name: acc.name,
    institution: acc.institution,
    preset: acc.preset,
    accountType: acc.accountType,
    currency: acc.currency,
    balance: acc.balance,
    color: acc.color,
    scope: acc.scope,
    isCreditCard: false,
  }));
  const cards: QuickEntryAccountOption[] = creditCards.map((card) => ({
    id: card.id,
    name: card.name,
    institution: card.issuer || 'Credit Card',
    preset: 'credit_card',
    accountType: 'bank',
    currency: card.currency,
    color: 'plum',
    scope: 'mine',
    isCreditCard: true,
    statementBalance: card.statementBalance,
    creditLimit: card.creditLimit,
  }));
  return [...regular, ...cards];
}

function findAccountMatch(
  text: string,
  accounts: QuickEntryAccountOption[],
  excludeId?: string
): {
  account?: QuickEntryAccountOption;
  matchedToken?: string;
} {
  const lower = text.toLowerCase();
  // Prefer full exact name matches before shorter single-word/issuer tokens
  for (const acc of accounts) {
    if (excludeId && acc.id === excludeId) continue;
    const accNameLower = acc.name.toLowerCase().trim();
    if (accNameLower.length >= 2) {
      const escaped = accNameLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${escaped}\\b`, 'i').test(lower)) {
        return {account: acc, matchedToken: accNameLower};
      }
    }
  }
  for (const acc of accounts) {
    if (excludeId && acc.id === excludeId) continue;
    const accNameLower = acc.name.toLowerCase();
    const firstWord = accNameLower.split(/\s+/)[0];
    const presetObj = ACCOUNT_PRESETS.find((p) => p.id === acc.preset);
    const issuerLower = acc.institution.toLowerCase().trim();
    const storedValueKeywords =
      acc.accountType === 'stored_value' ? ['beep', 'autosweep', 'easytrip', 'filipay', 'rfid'] : [];
    const candidates = [
      ...(firstWord.length >= 3 ? [firstWord] : []),
      ...(issuerLower.length >= 3 && issuerLower !== 'credit card' ? [issuerLower] : []),
      ...(presetObj?.keywords ?? []),
      ...storedValueKeywords,
    ];
    for (const token of candidates) {
      if (token.length < 2) continue;
      const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${escaped}\\b`, 'i').test(lower)) {
        return {account: acc, matchedToken: token};
      }
    }
  }
  return {};
}

export function parseQuickEntry(
  rawInput: string,
  accounts: Account[],
  categories: BudgetCategory[],
  defaultCurrency: CurrencyCode,
  creditCards: CreditCard[] = [],
  recentTransactions: Pick<
    Transaction,
    'type' | 'merchant' | 'note' | 'categoryId' | 'date' | 'isReconciliation'
  >[] = []
): ParsedQuickEntry {
  const allAccountOptions = buildAccountOptions(accounts, creditCards);
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      type: 'expense',
      amount: 0,
      currency: defaultCurrency,
      merchant: '',
      date: getTodayISO(),
      tags: [],
      inferredCategoryLabel: categories[0]?.name ?? 'General',
    };
  }

  let working = trimmed;

  // 1. Extract #tags (up to 5)
  const tags: string[] = [];
  working = working.replace(/#([a-zA-Z0-9_-]{1,28})/g, (_, tag: string) => {
    if (tags.length < 5) tags.push(tag.toLowerCase());
    return ' ';
  });

  // 2. Detect explicit income prefix (+), expense prefix (-), or transfer phrasing
  let type: TransactionType = 'expense';
  if (/^\+/.test(working)) {
    type = 'income';
    working = working.replace(/^\+\s*/, '');
  } else if (/^-/.test(working)) {
    type = 'expense';
    working = working.replace(/^-\s*/, '');
  } else if (/\btransfer\b/i.test(working) || /\bfrom\s+.+\s+to\s+.+/i.test(working)) {
    type = 'transfer';
  }

  // 3. Extract explicit ISO, relative, and specific dates (2026-11-29, yesterday, today, last friday, apr 1)
  let date = getTodayISO();
  const isoDateMatch = working.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoDateMatch) {
    date = isoDateMatch[1];
    working = working.replace(isoDateMatch[0], ' ');
  } else if (/\byesterday\b/i.test(working)) {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    date = toISODate(d);
    working = working.replace(/\byesterday\b/gi, ' ');
  } else if (/\btoday\b/i.test(working)) {
    date = getTodayISO();
    working = working.replace(/\btoday\b/gi, ' ');
  } else {
    const lastDayMatch = working.match(
      /\blast\s+(sunday|sun|monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thu|friday|fri|saturday|sat)\b/i
    );
    if (lastDayMatch) {
      const target = WEEKDAYS[lastDayMatch[1].toLowerCase()];
      if (target !== undefined) {
        date = getLastWeekdayISO(target);
        working = working.replace(lastDayMatch[0], ' ');
      }
    } else {
      const monthDayMatch = working.match(
        /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})\b/i
      );
      if (monthDayMatch) {
        const monthIdx = MONTHS[monthDayMatch[1].toLowerCase()];
        const dayNum = parseInt(monthDayMatch[2], 10);
        if (monthIdx !== undefined && dayNum >= 1 && dayNum <= 31) {
          const now = new Date();
          const candidate = new Date(now.getFullYear(), monthIdx, dayNum);
          date = toISODate(candidate);
          working = working.replace(monthDayMatch[0], ' ');
        }
      }
    }
  }

  // 4. Extract prefixed currency symbols or ISO codes (guarding English-word ISO codes)
  let currency: CurrencyCode = defaultCurrency;
  let currencyAmbiguous = false;

  const prefixedPatterns: {regex: RegExp; code: CurrencyCode}[] = [
    {regex: /US\$\s*/i, code: 'USD'},
    {regex: /S\$\s*/i, code: 'SGD'},
    {regex: /HK\$\s*/i, code: 'HKD'},
    {regex: /NT\$\s*/i, code: 'TWD'},
    {regex: /NZ\$\s*/i, code: 'NZD'},
    {regex: /MX\$\s*/i, code: 'MXN'},
    {regex: /A\$\s*/i, code: 'AUD'},
    {regex: /CA?\$\s*/i, code: 'CAD'},
    {regex: /R\$\s*/i, code: 'BRL'},
    {regex: /\bRM\s*(?=\d)/i, code: 'MYR'},
    {regex: /₱\s*/, code: 'PHP'},
    {regex: /€\s*/, code: 'EUR'},
    {regex: /£\s*/, code: 'GBP'},
    {regex: /¥\s*/, code: 'JPY'},
    {regex: /₩\s*/, code: 'KRW'},
    {regex: /฿\s*/, code: 'THB'},
    {regex: /₫\s*/, code: 'VND'},
    {regex: /₹\s*/, code: 'INR'},
    {regex: /₺\s*/, code: 'TRY'},
    {regex: /₪\s*/, code: 'ILS'},
    {regex: /₦\s*/, code: 'NGN'},
    {regex: /₴\s*/, code: 'UAH'},
    {regex: /₽\s*/, code: 'RUB'},
  ];

  // Spoken / common currency words (e.g. "baht 105 snacks", "1800 yen ramen", "15000 won kbbq")
  const SPOKEN_CURRENCY_ALIASES: {regex: RegExp; code: CurrencyCode; requireAdjacentNumber?: boolean}[] = [
    {regex: /\bbaht\b/i, code: 'THB'},
    {regex: /\byen\b/i, code: 'JPY'},
    {regex: /\bpesos?\b/i, code: 'PHP'},
    {regex: /\bdollars?\b/i, code: 'USD'},
    {regex: /\beuros?\b/i, code: 'EUR'},
    {regex: /\bpounds?\b/i, code: 'GBP'},
    {regex: /\bwon\b/i, code: 'KRW', requireAdjacentNumber: true},
  ];

  // ISO codes that collide with common English words require adjacency to a number (e.g. "500 TRY" or "TRY 500")
  const WORD_COLLISION_CODES = new Set<string>([
    'ALL', 'TRY', 'TOP', 'PEN', 'CUP', 'GEL', 'MAD', 'BOB', 'KID', 'RON',
    'MOP', 'BTN', 'MNT', 'NAD', 'PAB', 'SOS', 'BAM', 'ERN', 'IMP', 'JEP',
    'LAK', 'LYD', 'PGK', 'SCR', 'SHP', 'STN', 'VUV', 'GYD', 'FOK',
  ]);
  const SAFE_FREE_CODES = CURRENCY_CODES.filter((c) => !WORD_COLLISION_CODES.has(c));
  const ADJACENT_ONLY_CODES = CURRENCY_CODES.filter((c) => WORD_COLLISION_CODES.has(c));

  let matchedCurrency = false;
  for (const p of prefixedPatterns) {
    if (p.regex.test(working)) {
      currency = p.code;
      working = working.replace(p.regex, ' ');
      matchedCurrency = true;
      break;
    }
  }

  if (!matchedCurrency) {
    const safeRegex = new RegExp(`\\b(${SAFE_FREE_CODES.join('|')})\\b`, 'i');
    const safeMatch = working.match(safeRegex);
    if (safeMatch) {
      currency = safeMatch[1].toUpperCase() as CurrencyCode;
      working = working.replace(safeMatch[0], ' ');
      matchedCurrency = true;
    } else if (ADJACENT_ONLY_CODES.length > 0) {
      const adjList = ADJACENT_ONLY_CODES.join('|');
      const afterNumRegex = new RegExp(
        `(\\d+(?:,\\d{3})*(?:\\.\\d+)?[km]?)\\s+(${adjList})\\b`,
        'i'
      );
      const beforeNumRegex = new RegExp(
        `\\b(${adjList})\\s+(\\d+(?:,\\d{3})*(?:\\.\\d+)?[km]?)`,
        'i'
      );
      const afterMatch = working.match(afterNumRegex);
      const beforeMatch = !afterMatch ? working.match(beforeNumRegex) : null;
      if (afterMatch) {
        currency = afterMatch[2].toUpperCase() as CurrencyCode;
        working = working.replace(afterMatch[0], afterMatch[1]);
        matchedCurrency = true;
      } else if (beforeMatch) {
        currency = beforeMatch[1].toUpperCase() as CurrencyCode;
        working = working.replace(beforeMatch[0], beforeMatch[2]);
        matchedCurrency = true;
      }
    }

    if (!matchedCurrency) {
      for (const alias of SPOKEN_CURRENCY_ALIASES) {
        if (alias.requireAdjacentNumber) {
          const word = alias.regex.source;
          const afterRe = new RegExp(`(\\d+(?:,\\d{3})*(?:\\.\\d+)?[km]?)\\s+(?:${word})`, 'i');
          const beforeRe = new RegExp(`(?:${word})\\s+(\\d+(?:,\\d{3})*(?:\\.\\d+)?[km]?)`, 'i');
          const afterM = working.match(afterRe);
          const beforeM = !afterM ? working.match(beforeRe) : null;
          if (afterM) {
            currency = alias.code;
            working = working.replace(afterM[0], afterM[1]);
            matchedCurrency = true;
            break;
          } else if (beforeM) {
            currency = alias.code;
            working = working.replace(beforeM[0], beforeM[1]);
            matchedCurrency = true;
            break;
          }
        } else if (alias.regex.test(working)) {
          currency = alias.code;
          working = working.replace(alias.regex, ' ');
          matchedCurrency = true;
          break;
        }
      }
    }

    if (!matchedCurrency && /\$/.test(working)) {
      currency = 'USD';
      currencyAmbiguous = true;
      matchedCurrency = true;
      working = working.replace(/\$/g, ' ');
    }
  }

  // 5. Extract inline arithmetic expression (e.g. 145+85, 1200/3, 450*2, 1.5k+250) or single amount with optional k/m
  let amount = 0;
  let amountExpression: string | undefined;
  const exprMatch = working.match(
    /(?:^|\s)(\(?\d+(?:,\d{3})*(?:\.\d+)?\s*[km]?\)?(?:\s*(?:[+\-*/×÷−]|(?<=[\dkm)])\s*x)\s*\(?\d+(?:,\d{3})*(?:\.\d+)?\s*[km]?\)?)+)(?=\s|$)/i
  );
  if (exprMatch) {
    const rawExpr = exprMatch[1].trim();
    const evaluated = evaluateAmountExpression(rawExpr);
    if (evaluated !== null && evaluated > 0) {
      amount = evaluated;
      amountExpression = rawExpr;
      working = working.replace(exprMatch[0], ' ');
    }
  }
  if (amount <= 0) {
    const amountMatch = working.match(/(?:^|\s)(\d+(?:,\d{3})*(?:\.\d+)?)\s*([km])?(?=\s|$)/i);
    if (amountMatch) {
      const baseNum = parseFloat(amountMatch[1].replace(/,/g, ''));
      const suffix = amountMatch[2]?.toLowerCase();
      if (Number.isFinite(baseNum) && baseNum > 0) {
        amount = suffix === 'k' ? baseNum * 1000 : suffix === 'm' ? baseNum * 1_000_000 : baseNum;
      }
      working = working.replace(amountMatch[0], ' ');
    }
  }

  // 6. Match Accounts & Credit Cards (support "from X to Y" for transfers)
  let matchedAccount: QuickEntryAccountOption | undefined;
  let matchedToAccount: QuickEntryAccountOption | undefined;

  if (type === 'transfer') {
    const fromToMatch = working.match(/\bfrom\s+(.+?)\s+to\s+(.+)$/i);
    if (fromToMatch) {
      const fromRes = findAccountMatch(fromToMatch[1], allAccountOptions);
      matchedAccount = fromRes.account;
      const toRes = findAccountMatch(fromToMatch[2], allAccountOptions, matchedAccount?.id);
      matchedToAccount = toRes.account;
    } else {
      const toMatch = working.match(/\bto\s+(.+)$/i);
      if (toMatch) {
        const toRes = findAccountMatch(toMatch[1], allAccountOptions);
        matchedToAccount = toRes.account;
        const fromRes = findAccountMatch(
          working.replace(toMatch[0], ''),
          allAccountOptions,
          matchedToAccount?.id
        );
        matchedAccount = fromRes.account;
      } else {
        const first = findAccountMatch(working, allAccountOptions);
        matchedAccount = first.account;
        if (first.matchedToken) {
          const rest = working.replace(
            new RegExp(`\\b${first.matchedToken.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'),
            ' '
          );
          matchedToAccount = findAccountMatch(rest, allAccountOptions, matchedAccount?.id).account;
        }
      }
    }
    if (!matchedAccount && allAccountOptions.length >= 1) matchedAccount = allAccountOptions[0];
    if (!matchedToAccount && allAccountOptions.length >= 2) {
      matchedToAccount = allAccountOptions.find((a) => a.id !== matchedAccount?.id);
    }
  } else {
    const lowerFull = trimmed.toLowerCase();
    if (type === 'expense' && INCOME_KEYWORDS.some((kw) => lowerFull.includes(kw))) {
      type = 'income';
    }
    const found = findAccountMatch(working, allAccountOptions);
    if (found.account && found.matchedToken) {
      matchedAccount = found.account;
      working = working.replace(
        new RegExp(`\\b${found.matchedToken.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'),
        ' '
      );
    }
  }

  // 7. Clean remaining text as Merchant / Description
  let merchant: string;
  if (type === 'transfer') {
    merchant =
      matchedAccount && matchedToAccount
        ? `Transfer ${matchedAccount.name} → ${matchedToAccount.name}`
        : 'Account Transfer';
  } else {
    const cleanedMerchant = working
      .replace(/\b(at|on|via|using|from|to|for)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    merchant = cleanedMerchant
      ? cleanedMerchant
          .split(' ')
          .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1) : ''))
          .join(' ')
      : type === 'income'
        ? 'Salary'
        : 'Quick Expense';
  }

  // 8. Infer category via Priority 1 (user history) -> Priority 2 (direct / everyday + PH keywords) -> fallback
  let matchedCategory: BudgetCategory | undefined;
  let categoryAutoMatched = false;
  let categoryMatchSource: CategoryMatchSource | undefined;
  let inferredCategoryLabel =
    type === 'transfer'
      ? 'Transfer'
      : type === 'income'
        ? 'Salary'
        : categories[0]?.name ?? 'General';

  if (type === 'expense' || type === 'income') {
    const typeCategories =
      type === 'income'
        ? categories.filter((c) => c.categoryType === 'income')
        : categories.filter((c) => c.categoryType !== 'income');
    const searchHaystack = `${merchant} ${tags.join(' ')}`.trim();

    const suggestion = suggestCategory(searchHaystack, recentTransactions, categories, type);
    if (suggestion) {
      matchedCategory = suggestion.category;
      inferredCategoryLabel = suggestion.category.name;
      categoryAutoMatched = true;
      categoryMatchSource = suggestion.source;
    } else if (type === 'expense') {
      const lowerHaystack = searchHaystack.toLowerCase();
      for (const rule of MERCHANT_CATEGORY_HINTS) {
        if (rule.keywords.some((kw) => keywordMatchesHaystack(lowerHaystack, kw))) {
          inferredCategoryLabel = rule.label;
          break;
        }
      }
      if (typeCategories[0]) {
        matchedCategory = typeCategories[0];
        if (!inferredCategoryLabel) inferredCategoryLabel = typeCategories[0].name;
        categoryMatchSource = 'fallback';
      }
    } else if (type === 'income' && typeCategories[0]) {
      matchedCategory = typeCategories[0];
      inferredCategoryLabel = typeCategories[0].name;
      categoryMatchSource = 'fallback';
    }
  }

  return {
    valid: amount > 0 && merchant.length > 0,
    type,
    amount,
    amountExpression,
    currency,
    currencyMatched: matchedCurrency,
    currencyAmbiguous,
    merchant,
    date,
    tags,
    matchedAccount,
    matchedToAccount,
    matchedCategory,
    categoryAutoMatched,
    categoryMatchSource,
    inferredCategoryLabel,
  };
}

export interface MerchantSuggestion {
  merchant: string;
  count: number;
  latestDate: string;
  categoryId?: string;
  categoryName?: string;
  accountId?: string;
}

/**
 * Suggests previously used merchants matching `query` for the current transaction type,
 * ranked by prefix match, frequency, and recency, carrying the usual category and account.
 */
export function getMerchantSuggestions(
  transactions: (Partial<Pick<Transaction, 'categoryName'>> &
    Pick<
      Transaction,
      'type' | 'merchant' | 'categoryId' | 'accountId' | 'date' | 'isReconciliation'
    >)[],
  type: TransactionType,
  query: string,
  limit = 4
): MerchantSuggestion[] {
  if (type === 'transfer') return [];
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];

  interface GroupAcc {
    merchant: string;
    count: number;
    latestDate: string;
    catCounts: Map<string, {count: number; categoryName?: string; latestDate: string}>;
    accCounts: Map<string, {count: number; latestDate: string}>;
  }

  const groups = new Map<string, GroupAcc>();

  for (const tx of transactions) {
    if (tx.isReconciliation || tx.type !== type) continue;
    const rawName = tx.merchant?.trim();
    if (!rawName) continue;
    const key = rawName.toLowerCase();
    if (!key.includes(q) || key === q) continue;

    let group = groups.get(key);
    if (!group) {
      group = {
        merchant: rawName,
        count: 0,
        latestDate: tx.date,
        catCounts: new Map(),
        accCounts: new Map(),
      };
      groups.set(key, group);
    }

    group.count += 1;
    if (tx.date >= group.latestDate) {
      group.latestDate = tx.date;
      group.merchant = rawName;
    }

    if (tx.categoryId) {
      const prevCat = group.catCounts.get(tx.categoryId);
      group.catCounts.set(tx.categoryId, {
        count: (prevCat?.count ?? 0) + 1,
        categoryName: tx.categoryName ?? prevCat?.categoryName,
        latestDate: !prevCat || tx.date >= prevCat.latestDate ? tx.date : prevCat.latestDate,
      });
    }

    if (tx.accountId) {
      const prevAcc = group.accCounts.get(tx.accountId);
      group.accCounts.set(tx.accountId, {
        count: (prevAcc?.count ?? 0) + 1,
        latestDate: !prevAcc || tx.date >= prevAcc.latestDate ? tx.date : prevAcc.latestDate,
      });
    }
  }

  const results: MerchantSuggestion[] = [];
  for (const group of groups.values()) {
    let bestCategoryId: string | undefined;
    let bestCategoryName: string | undefined;
    let bestCatScore = -1;
    let bestCatDate = '';
    for (const [catId, info] of group.catCounts.entries()) {
      if (info.count > bestCatScore || (info.count === bestCatScore && info.latestDate > bestCatDate)) {
        bestCatScore = info.count;
        bestCatDate = info.latestDate;
        bestCategoryId = catId;
        bestCategoryName = info.categoryName;
      }
    }

    let bestAccountId: string | undefined;
    let bestAccScore = -1;
    let bestAccDate = '';
    for (const [accId, info] of group.accCounts.entries()) {
      if (info.count > bestAccScore || (info.count === bestAccScore && info.latestDate > bestAccDate)) {
        bestAccScore = info.count;
        bestAccDate = info.latestDate;
        bestAccountId = accId;
      }
    }

    results.push({
      merchant: group.merchant,
      count: group.count,
      latestDate: group.latestDate,
      categoryId: bestCategoryId,
      categoryName: bestCategoryName,
      accountId: bestAccountId,
    });
  }

  results.sort((a, b) => {
    const aPrefix = a.merchant.toLowerCase().startsWith(q) ? 1 : 0;
    const bPrefix = b.merchant.toLowerCase().startsWith(q) ? 1 : 0;
    if (aPrefix !== bPrefix) return bPrefix - aPrefix;
    if (a.count !== b.count) return b.count - a.count;
    if (a.latestDate !== b.latestDate) return b.latestDate.localeCompare(a.latestDate);
    return a.merchant.localeCompare(b.merchant);
  });

  return results.slice(0, limit);
}
