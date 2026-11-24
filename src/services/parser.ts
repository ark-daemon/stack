import {
  addDays,
  format,
  isToday,
  isYesterday,
  setHours,
  subDays,
} from 'date-fns';
import { type Account } from '../db';
import { PRESET_ACCOUNTS } from '../db/seed';
import { convertIsoCurrencyToAccount } from './fx';

export interface ParsedQuickEntry {
  amount: number;
  type: 'expense' | 'income' | 'transfer';
  category: string;
  sourceAccountId: string;
  sourceAccountName: string;
  targetAccountId?: string;
  targetAccountName?: string;
  note: string;
  dateIso?: string;
  dateLabel?: string;
  tags?: string[];
  foreignCurrency?: string;
  foreignAmount?: number;
  confidence: 'high' | 'medium';
  parsedBy: 'regex' | 'gemini';
}

export const EXPENSE_CATEGORIES = [
  'Food & Dining',
  'Transportation',
  'Utilities',
  'Subscriptions',
  'Loan & OLA',
  'Shopping',
  'Health',
  'Investments',
  'General',
] as const;

export const INCOME_CATEGORIES = [
  'Salary',
  'Freelance',
  'Dividends & Yield',
  'Bonus & Gift',
  'Other Income',
] as const;

const CATEGORY_KEYWORDS: Record<string, string[]> = {
  'Food & Dining': [
    'lunch',
    'dinner',
    'breakfast',
    'merienda',
    'coffee',
    'latte',
    'matcha',
    'food',
    'meal',
    'snack',
    'groceries',
    'grocery',
    'jollibee',
    'mcdo',
    'mcdonalds',
    'grabfood',
    'foodpanda',
    'starbucks',
    'ramen',
    'pho',
    'samgyup',
    'resto',
    'eat',
    'drinks',
    'boba',
    'bubble',
    'milktea',
    'tea',
    'subway',
  ],
  Transportation: [
    'grab',
    'grabcar',
    'car',
    'angkas',
    'joyride',
    'moveit',
    'taxi',
    'bus',
    'jeep',
    'mrt',
    'lrt',
    'beep',
    'toll',
    'autosweep',
    'easytrip',
    'rfid',
    'gas',
    'petron',
    'shell',
    'parking',
    'flight',
    'cebupac',
    'pal',
    'fare',
    'commute',
  ],
  Utilities: [
    'meralco',
    'electric',
    'electricity',
    'water',
    'maynilad',
    'manilawater',
    'pldt',
    'converge',
    'globe',
    'smart',
    'dito',
    'internet',
    'wifi',
    'postpaid',
    'load',
    'condo',
    'rent',
    'dues',
    'assoc',
    'laundry',
  ],
  Subscriptions: [
    'netflix',
    'spotify',
    'icloud',
    'youtube',
    'yt',
    'disney',
    'chatgpt',
    'claude',
    'canva',
    'prime',
    'apple',
    'googleone',
    'subscription',
    'sub',
  ],
  Shopping: [
    'shopee',
    'lazada',
    'tiktokshop',
    'uniqlo',
    'zara',
    'nike',
    'sm',
    'ayala',
    'mall',
    'clothes',
    'shoes',
    'gadget',
    'shopping',
    'gift',
    'ikea',
  ],
  Health: [
    'watsons',
    'mercury',
    'pharmacy',
    'meds',
    'medicine',
    'vitamins',
    'doctor',
    'dental',
    'dentist',
    'hospital',
    'clinic',
    'gym',
    'fitness',
    'anytime',
    'workout',
    'massage',
  ],
  Investments: [
    'dca',
    'invest',
    'btc',
    'eth',
    'sol',
    'pse',
    'reit',
    'mp2',
    'pagibig',
    'bonds',
    'etf',
  ],
  'Loan & OLA': [
    'ola',
    'loan',
    'gloan',
    'ggives',
    'gcredit',
    'spaylater',
    'sloan',
    'billease',
    'tala',
    'homecredit',
    'atome',
    'juanhand',
    'lazpaylater',
    'installment',
  ],
};

const INCOME_KEYWORD_MAP: Record<string, string> = {
  salary: 'Salary',
  payroll: 'Salary',
  sweldo: 'Salary',
  paycheck: 'Salary',
  wage: 'Salary',
  freelance: 'Freelance',
  client: 'Freelance',
  project: 'Freelance',
  commission: 'Freelance',
  dividend: 'Dividends & Yield',
  interest: 'Dividends & Yield',
  yield: 'Dividends & Yield',
  bonus: 'Bonus & Gift',
  '13th': 'Bonus & Gift',
  refund: 'Other Income',
  cashback: 'Other Income',
  income: 'Other Income',
};

const MONTH_INDEX: Record<string, number> = {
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

const WEEKDAY_INDEX: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
};

const SYMBOL_TO_ISO: Record<string, string> = {
  s$: 'SGD',
  us$: 'USD',
  $: 'USD',
  '₱': 'PHP',
  php: 'PHP',
  usd: 'USD',
  usdt: 'USDT',
  '₮': 'USDT',
  sgd: 'SGD',
  vnd: 'VND',
  '₫': 'VND',
  jpy: 'JPY',
  '¥': 'JPY',
  krw: 'KRW',
  '₩': 'KRW',
  thb: 'THB',
  '฿': 'THB',
  eur: 'EUR',
  '€': 'EUR',
  gbp: 'GBP',
  '£': 'GBP',
  myr: 'MYR',
  hkd: 'HKD',
  twd: 'TWD',
  aud: 'AUD',
  cad: 'CAD',
  cny: 'CNY',
  idr: 'IDR',
};

const KNOWN_ISO_CODES =
  'PHP|USD|USDT|SGD|VND|JPY|KRW|THB|EUR|GBP|MYR|HKD|TWD|AUD|CAD|CNY|IDR';

export function formatParsedDateLabel(date: Date): string {
  if (isToday(date)) return 'Today';
  if (isYesterday(date)) return 'Yesterday';
  return format(date, 'MMM d, yyyy');
}

function toSafeNoonDate(year: number, monthIndex: number, day: number): Date {
  // Using 12:00 local avoids UTC timezone shifts moving Manila dates back a day
  return setHours(new Date(year, monthIndex, day, 12, 0, 0, 0), 12);
}

function extractDateToken(text: string): {
  cleaned: string;
  dateIso?: string;
  dateLabel?: string;
} {
  let working = text;
  const now = new Date();

  const yesterdayMatch = working.match(/\byesterday\b/i);
  if (yesterdayMatch) {
    const d = subDays(now, 1);
    working = working.replace(/\byesterday\b/i, ' ').replace(/\s+/g, ' ').trim();
    return { cleaned: working, dateIso: d.toISOString(), dateLabel: 'Yesterday' };
  }

  const todayMatch = working.match(/\btoday\b/i);
  if (todayMatch) {
    working = working.replace(/\btoday\b/i, ' ').replace(/\s+/g, ' ').trim();
    return { cleaned: working, dateIso: now.toISOString(), dateLabel: 'Today' };
  }

  const tomorrowMatch = working.match(/\btomorrow\b/i);
  if (tomorrowMatch) {
    const d = addDays(now, 1);
    working = working.replace(/\btomorrow\b/i, ' ').replace(/\s+/g, ' ').trim();
    return {
      cleaned: working,
      dateIso: d.toISOString(),
      dateLabel: format(d, 'MMM d'),
    };
  }

  const lastWeekdayMatch = working.match(
    /\blast\s+(mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\b/i
  );
  if (lastWeekdayMatch) {
    const targetDay = WEEKDAY_INDEX[lastWeekdayMatch[1].toLowerCase()];
    if (targetDay !== undefined) {
      const currentDay = now.getDay();
      let diff = (currentDay - targetDay + 7) % 7;
      if (diff === 0) diff = 7;
      const resolved = subDays(now, diff);
      const safeDate = toSafeNoonDate(
        resolved.getFullYear(),
        resolved.getMonth(),
        resolved.getDate()
      );
      working = working
        .replace(lastWeekdayMatch[0], ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return {
        cleaned: working,
        dateIso: safeDate.toISOString(),
        dateLabel: format(safeDate, 'EEE, MMM d'),
      };
    }
  }

  const monthDayMatch = working.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:(?:st|nd|rd|th))?(?:\s*,?\s*(20\d{2}))?\b/i
  );
  if (monthDayMatch) {
    const monthIdx = MONTH_INDEX[monthDayMatch[1].toLowerCase()];
    const dayNum = parseInt(monthDayMatch[2], 10);
    const yearNum = monthDayMatch[3]
      ? parseInt(monthDayMatch[3], 10)
      : now.getFullYear();

    if (monthIdx !== undefined && dayNum >= 1 && dayNum <= 31) {
      const safeDate = toSafeNoonDate(yearNum, monthIdx, dayNum);
      working = working
        .replace(monthDayMatch[0], ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return {
        cleaned: working,
        dateIso: safeDate.toISOString(),
        dateLabel: formatParsedDateLabel(safeDate),
      };
    }
  }

  const isoDateMatch = working.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (isoDateMatch) {
    const y = parseInt(isoDateMatch[1], 10);
    const m = parseInt(isoDateMatch[2], 10) - 1;
    const d = parseInt(isoDateMatch[3], 10);
    if (m >= 0 && m <= 11 && d >= 1 && d <= 31) {
      const safeDate = toSafeNoonDate(y, m, d);
      working = working
        .replace(isoDateMatch[0], ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return {
        cleaned: working,
        dateIso: safeDate.toISOString(),
        dateLabel: formatParsedDateLabel(safeDate),
      };
    }
  }

  return { cleaned: working };
}

function extractTagsToken(text: string): {
  cleaned: string;
  tags: string[];
} {
  const tags: string[] = [];
  const seen = new Set<string>();
  const cleaned = text
    .replace(/\B#([a-zA-Z0-9_-]{1,32})/g, (_, rawTag: string) => {
      const normalized = rawTag.toLowerCase();
      if (!seen.has(normalized)) {
        seen.add(normalized);
        tags.push(rawTag);
      }
      return ' ';
    })
    .replace(/\s+/g, ' ')
    .trim();

  return { cleaned, tags };
}

const GENERIC_ACCOUNT_WORDS = new Set([
  'bank',
  'fund',
  'wallet',
  'account',
  'portfolio',
  'equities',
  'physical',
  'savings',
  'digital',
  'storage',
]);

function findMatchingAccount(
  token: string,
  accounts: Account[],
  allowMultiWordSubMatch = false
): Account | undefined {
  const clean = token.trim().toLowerCase();
  if (!clean) return undefined;

  // 1. Exact ID or name match on live DB accounts (including user-created Pockets)
  for (const acc of accounts) {
    const accName = acc.name.toLowerCase();
    const accId = acc.id.toLowerCase();
    if (accId === clean || accName === clean) {
      return acc;
    }
  }

  // 2. Exact match via preset id or alias
  for (const preset of PRESET_ACCOUNTS) {
    if (preset.id === clean || preset.aliases.includes(clean)) {
      const matched = accounts.find((a) => a.id === preset.id);
      if (matched) return matched;
    }
  }

  // 3. Distinctive single-word match (prevents short words like "me" matching "GoTyme")
  if (!clean.includes(' ') && clean.length >= 3 && !GENERIC_ACCOUNT_WORDS.has(clean)) {
    for (const acc of accounts) {
      const words = acc.name.toLowerCase().split(/\s+/);
      if (words.includes(clean)) {
        return acc;
      }
    }
  }

  // 4. Multi-word phrase tail matching (used strictly for transfer endpoints like "my bpi")
  if (allowMultiWordSubMatch && clean.includes(' ')) {
    const parts = clean.split(/\s+/).filter(Boolean);
    for (let i = parts.length - 1; i >= 0; i--) {
      const candidate = findMatchingAccount(parts[i], accounts, false);
      if (candidate) return candidate;
    }
  }

  return undefined;
}

function matchesCategoryKeyword(text: string, kw: string): boolean {
  const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\W)${escaped}(?:$|\\W)`, 'i').test(text);
}

async function callGeminiFlash(
  apiKey: string,
  parts: Array<Record<string, unknown>>
): Promise<string | null> {
  const key = apiKey.trim();
  if (!key) return null;

  const res = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
      },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      }),
    }
  );

  if (!res.ok) return null;
  const data = await res.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text || null;
}

function parseAmountValue(rawNum: string, kSuffix?: string): number {
  const base = parseFloat(rawNum.replace(/,/g, ''));
  if (!Number.isFinite(base) || base <= 0) return 0;
  return kSuffix ? base * 1000 : base;
}

/**
 * Tier 1: Instant Client-Side Regex Parser (0ms Latency, Offline)
 * Parses natural phrases including k shorthand, + income prefix,
 * travel/foreign currencies, relative/specific dates, and #tags.
 */
export function parseWithRegex(
  rawInput: string,
  accounts: Account[],
  usdToPhpRate?: number
): ParsedQuickEntry | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const fallbackAccount =
    accounts.find((a) => a.id === 'gcash') ||
    accounts.find((a) => !a.isPocket) ||
    accounts[0];

  // Step 1: Extract #tags and natural/specific date tokens
  const { cleaned: withoutTags, tags } = extractTagsToken(trimmed);
  const {
    cleaned: input,
    dateIso,
    dateLabel,
  } = extractDateToken(withoutTags);

  if (!input) return null;

  const resolveForeignConversion = (
    rawAmount: number,
    rawCurrencyToken: string | undefined,
    targetAccount: Account | undefined
  ) => {
    const targetCurr = targetAccount?.currency || 'PHP';
    if (!rawCurrencyToken) {
      return {
        amount: rawAmount,
        foreignCurrency: undefined,
        foreignAmount: undefined,
      };
    }

    const iso = SYMBOL_TO_ISO[rawCurrencyToken.toLowerCase()];
    if (!iso || iso === targetCurr) {
      return {
        amount: rawAmount,
        foreignCurrency: undefined,
        foreignAmount: undefined,
      };
    }

    return {
      amount: convertIsoCurrencyToAccount(
        rawAmount,
        iso,
        targetCurr,
        usdToPhpRate
      ),
      foreignCurrency: iso,
      foreignAmount: rawAmount,
    };
  };

  // Step 2: Explicit transfer with "to" ("transfer 1000 bpi to gotyme", "transfer $100 bpi to gotyme", or "bpi to gcash 500")
  const transferPattern1 = new RegExp(
    `^(?:transfer|move|send|instapay|pesonet)?\\s*[+]?(S\\$|US\\$|₱|\\$|₮|€|£|¥|₩|฿|₫|${KNOWN_ISO_CODES})?\\s*([\\d,]+(?:\\.\\d{1,2})?)(k)?(?:\\s*(${KNOWN_ISO_CODES}))?\\s+(?:from\\s+)?([a-zA-Z0-9\\s]+?)\\s+to\\s+([a-zA-Z0-9\\s]+)$`,
    'i'
  );
  const transferPattern2 = new RegExp(
    `^(?:transfer|move|send)?\\s*(?:from\\s+)?([a-zA-Z0-9\\s]+?)\\s+to\\s+([a-zA-Z0-9\\s]+?)\\s+[+]?(S\\$|US\\$|₱|\\$|₮|€|£|¥|₩|฿|₫|${KNOWN_ISO_CODES})?\\s*([\\d,]+(?:\\.\\d{1,2})?)(k)?(?:\\s*(${KNOWN_ISO_CODES}))?$`,
    'i'
  );

  const tm1 = input.match(transferPattern1);
  const tm2 = !tm1 ? input.match(transferPattern2) : null;

  if (tm1 || tm2) {
    const prefixCurr = tm1 ? tm1[1] : tm2![3];
    const rawAmt = tm1 ? tm1[2] : tm2![4];
    const kSuffix = tm1 ? tm1[3] : tm2![5];
    const suffixCurr = tm1 ? tm1[4] : tm2![6];
    const rawSrc = tm1 ? tm1[5] : tm2![1];
    const rawDst = tm1 ? tm1[6] : tm2![2];
    const rawTransferAmt = parseAmountValue(rawAmt, kSuffix);

    if (rawTransferAmt > 0) {
      const srcAcc = findMatchingAccount(rawSrc, accounts, true);
      const dstAcc = findMatchingAccount(rawDst, accounts, true);
      if (srcAcc && dstAcc && srcAcc.id !== dstAcc.id) {
        const fxRes = resolveForeignConversion(
          rawTransferAmt,
          suffixCurr || prefixCurr,
          srcAcc
        );
        return {
          amount: fxRes.amount,
          type: 'transfer',
          category: 'Internal Transfer',
          sourceAccountId: srcAcc.id,
          sourceAccountName: srcAcc.name,
          targetAccountId: dstAcc.id,
          targetAccountName: dstAcc.name,
          note: `Transfer from ${srcAcc.name} to ${dstAcc.name}`,
          dateIso,
          dateLabel,
          tags: tags.length ? tags : undefined,
          foreignCurrency: fxRes.foreignCurrency,
          foreignAmount: fxRes.foreignAmount,
          confidence: 'high',
          parsedBy: 'regex',
        };
      }
    }
  }

  // Step 3: Extract amount token with optional "+", currency symbol/ISO, and "k" suffix
  const amountRegex = new RegExp(
    `(^|\\s)([+]?)(S\\$|US\\$|₱|\\$|₮|€|£|¥|₩|฿|₫|${KNOWN_ISO_CODES})?\\s*([\\d,]+(?:\\.\\d{1,2})?)(k)?(?:\\s*(${KNOWN_ISO_CODES}))?(?=\\s|$)`,
    'i'
  );
  const amountMatch = input.match(amountRegex);
  if (!amountMatch) return null;

  const plusPrefix = amountMatch[2] === '+';
  const prefixCurr = amountMatch[3];
  const rawNumber = amountMatch[4];
  const kSuffix = amountMatch[5];
  const suffixCurr = amountMatch[6];

  const rawAmount = parseAmountValue(rawNumber, kSuffix);
  if (rawAmount <= 0) return null;

  const matchedCurrencyToken = suffixCurr || prefixCurr;

  // Remove the matched amount token cleanly
  const withoutAmount = (
    input.slice(0, amountMatch.index!) +
    ' ' +
    input.slice(amountMatch.index! + amountMatch[0].length)
  )
    .replace(/\s+/g, ' ')
    .trim();

  const words = withoutAmount.split(' ').filter(Boolean);
  if (words.length === 0) return null;

  // Step 4: Shorthand bare transfer ("5k transfer" / "transfer 5k")
  if (
    words.length <= 2 &&
    words.some((w) => /^(transfer|move|send)$/i.test(w)) &&
    accounts.length >= 2
  ) {
    const nonPocket = accounts.filter((a) => !a.isPocket);
    const pool = nonPocket.length >= 2 ? nonPocket : accounts;
    const srcAcc = pool[0];
    const dstAcc = pool.find((a) => a.id !== srcAcc.id) || pool[1];
    const fxRes = resolveForeignConversion(
      rawAmount,
      matchedCurrencyToken,
      srcAcc
    );

    if (srcAcc && dstAcc) {
      return {
        amount: fxRes.amount,
        type: 'transfer',
        category: 'Internal Transfer',
        sourceAccountId: srcAcc.id,
        sourceAccountName: srcAcc.name,
        targetAccountId: dstAcc.id,
        targetAccountName: dstAcc.name,
        note: `Transfer from ${srcAcc.name} to ${dstAcc.name}`,
        dateIso,
        dateLabel,
        tags: tags.length ? tags : undefined,
        foreignCurrency: fxRes.foreignCurrency,
        foreignAmount: fxRes.foreignAmount,
        confidence: 'medium',
        parsedBy: 'regex',
      };
    }
  }

  // Step 5: Detect account from tokens
  let matchedAccount: Account | undefined;
  let remainingWords = [...words];

  if (words.length >= 2) {
    const lastTwo = `${words[words.length - 2]} ${words[words.length - 1]}`;
    const accLastTwo = findMatchingAccount(lastTwo, accounts);
    if (accLastTwo) {
      matchedAccount = accLastTwo;
      remainingWords = words.slice(0, -2);
    }
  }

  if (!matchedAccount && words.length >= 1) {
    const lastOne = words[words.length - 1];
    const accLastOne = findMatchingAccount(lastOne, accounts);
    if (accLastOne) {
      matchedAccount = accLastOne;
      remainingWords = words.slice(0, -1);
      if (
        remainingWords.length >= 2 &&
        /^(sa|at|in|on|via|from|to|with|using)$/i.test(
          remainingWords[remainingWords.length - 1]
        )
      ) {
        remainingWords = remainingWords.slice(0, -1);
      }
    }
  }

  if (!matchedAccount && words.length >= 1) {
    const firstOne = words[0];
    const accFirstOne = findMatchingAccount(firstOne, accounts);
    if (accFirstOne) {
      matchedAccount = accFirstOne;
      remainingWords = words.slice(1);
    }
  }

  const finalAccount = matchedAccount || fallbackAccount;
  if (!finalAccount) return null;

  const fxRes = resolveForeignConversion(
    rawAmount,
    matchedCurrencyToken,
    finalAccount
  );

  const descLower = remainingWords.join(' ').toLowerCase();
  const noteText =
    remainingWords.length > 0
      ? remainingWords
          .map((w, i) => (i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w))
          .join(' ')
      : '';

  // Step 6: Check if Income (explicit "+" OR income keyword match)
  let detectedIncomeCat: string | undefined;
  for (const [kw, incCategory] of Object.entries(INCOME_KEYWORD_MAP)) {
    if (
      descLower === kw ||
      descLower.split(/\s+/).includes(kw) ||
      words.some((w) => w.toLowerCase() === kw)
    ) {
      detectedIncomeCat = incCategory;
      break;
    }
  }

  if (plusPrefix || detectedIncomeCat) {
    return {
      amount: fxRes.amount,
      type: 'income',
      category: detectedIncomeCat || 'Other Income',
      sourceAccountId: finalAccount.id,
      sourceAccountName: finalAccount.name,
      note: noteText || detectedIncomeCat || 'Income',
      dateIso,
      dateLabel,
      tags: tags.length ? tags : undefined,
      foreignCurrency: fxRes.foreignCurrency,
      foreignAmount: fxRes.foreignAmount,
      confidence: matchedAccount ? 'high' : 'medium',
      parsedBy: 'regex',
    };
  }

  // Step 7: Expense category matching
  let detectedCategory = 'Food & Dining';
  let foundCategoryKeyword = false;

  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (keywords.some((kw) => matchesCategoryKeyword(descLower, kw))) {
      detectedCategory = category;
      foundCategoryKeyword = true;
      break;
    }
  }

  if (!foundCategoryKeyword) {
    detectedCategory = remainingWords.length > 0 ? 'Shopping' : 'General';
  }

  if (remainingWords.length === 0 && !matchedAccount) {
    return null;
  }

  return {
    amount: fxRes.amount,
    type: 'expense',
    category: detectedCategory,
    sourceAccountId: finalAccount.id,
    sourceAccountName: finalAccount.name,
    note: noteText || detectedCategory,
    dateIso,
    dateLabel,
    tags: tags.length ? tags : undefined,
    foreignCurrency: fxRes.foreignCurrency,
    foreignAmount: fxRes.foreignAmount,
    confidence: matchedAccount && foundCategoryKeyword ? 'high' : 'medium',
    parsedBy: 'regex',
  };
}

/**
 * Tier 2: Free Gemini Flash Parser (Optional Fallback)
 */
export async function parseWithGemini(
  rawInput: string,
  accounts: Account[],
  apiKey: string
): Promise<ParsedQuickEntry | null> {
  if (!apiKey.trim() || !rawInput.trim()) return null;

  const accountNames = accounts.map((a) => `${a.id} (${a.name})`).join(', ');
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const prompt = `You are a financial transaction parser for a Philippine personal finance app. Today is ${todayStr}.
Available accounts: ${accountNames}
Allowed expense categories: Food & Dining, Transportation, Utilities, Subscriptions, Loan & OLA, Shopping, Health, Investments, General
Allowed income categories: Salary, Freelance, Dividends & Yield, Bonus & Gift, Other Income

Parse the user input into strict JSON with this exact shape:
{
  "amount": number (converted to PHP if foreign currency was written),
  "type": "expense" | "income" | "transfer",
  "category": string,
  "sourceAccount": string (use the closest account id from Available accounts, default to "gcash"),
  "targetAccount": string | null (account id if transfer, else null),
  "note": string,
  "date": string | null (YYYY-MM-DD if a date is mentioned, else null),
  "tags": string[] (without # prefix)
}

User input: "${rawInput}"`;

  try {
    const text = await callGeminiFlash(apiKey, [{ text: prompt }]);
    if (!text) return null;

    const parsed = JSON.parse(text) as {
      amount: number;
      type: 'expense' | 'income' | 'transfer';
      category: string;
      sourceAccount: string;
      targetAccount: string | null;
      note: string;
      date?: string | null;
      tags?: string[];
    };

    if (!parsed || typeof parsed.amount !== 'number' || parsed.amount <= 0) {
      return null;
    }

    const src =
      findMatchingAccount(parsed.sourceAccount || 'gcash', accounts) ||
      accounts[0];
    const dst = parsed.targetAccount
      ? findMatchingAccount(parsed.targetAccount, accounts)
      : undefined;

    let dateIso: string | undefined;
    let dateLabel: string | undefined;
    if (parsed.date) {
      const m = parsed.date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (m) {
        const d = toSafeNoonDate(
          parseInt(m[1], 10),
          parseInt(m[2], 10) - 1,
          parseInt(m[3], 10)
        );
        dateIso = d.toISOString();
        dateLabel = formatParsedDateLabel(d);
      }
    }

    return {
      amount: parsed.amount,
      type: parsed.type || 'expense',
      category:
        parsed.type === 'transfer'
          ? 'Internal Transfer'
          : parsed.category || 'General',
      sourceAccountId: src.id,
      sourceAccountName: src.name,
      targetAccountId: dst?.id,
      targetAccountName: dst?.name,
      note: parsed.note || rawInput.trim(),
      dateIso,
      dateLabel,
      tags: Array.isArray(parsed.tags) && parsed.tags.length ? parsed.tags : undefined,
      confidence: 'high',
      parsedBy: 'gemini',
    };
  } catch {
    return null;
  }
}

/**
 * Receipt OCR via Gemini Multimodal Vision (when user supplies optional Gemini API key)
 */
export async function scanReceiptWithGemini(
  imageBase64: string,
  mimeType: string,
  accounts: Account[],
  apiKey: string
): Promise<ParsedQuickEntry | null> {
  if (!apiKey.trim() || !imageBase64) return null;

  const accountNames = accounts.map((a) => `${a.id} (${a.name})`).join(', ');
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const prompt = `Read this receipt image for a personal finance tracker. Today is ${todayStr}.
Available accounts: ${accountNames}
Allowed expense categories: Food & Dining, Transportation, Utilities, Subscriptions, Loan & OLA, Shopping, Health, Investments, General

Extract the transaction into strict JSON:
{
  "amount": number (grand total paid on the receipt),
  "category": string (closest allowed category),
  "sourceAccount": string (closest account id if mentioned e.g. gcash/card/cash, else "gotyme"),
  "note": string (merchant or short item summary),
  "date": string | null (YYYY-MM-DD printed on receipt, or null)
}`;

  try {
    const text = await callGeminiFlash(apiKey, [
      { text: prompt },
      { inlineData: { mimeType, data: imageBase64 } },
    ]);
    if (!text) return null;

    const parsed = JSON.parse(text) as {
      amount: number;
      category: string;
      sourceAccount?: string;
      note?: string;
      date?: string | null;
    };

    if (!parsed || typeof parsed.amount !== 'number' || parsed.amount <= 0) {
      return null;
    }

    const src =
      findMatchingAccount(parsed.sourceAccount || 'gotyme', accounts) ||
      accounts[0];

    let dateIso: string | undefined;
    let dateLabel: string | undefined;
    if (parsed.date) {
      const m = parsed.date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (m) {
        const d = toSafeNoonDate(
          parseInt(m[1], 10),
          parseInt(m[2], 10) - 1,
          parseInt(m[3], 10)
        );
        dateIso = d.toISOString();
        dateLabel = formatParsedDateLabel(d);
      }
    }

    return {
      amount: parsed.amount,
      type: 'expense',
      category: parsed.category || 'Shopping',
      sourceAccountId: src.id,
      sourceAccountName: src.name,
      note: parsed.note || 'Scanned Receipt',
      dateIso,
      dateLabel,
      confidence: 'high',
      parsedBy: 'gemini',
    };
  } catch {
    return null;
  }
}
