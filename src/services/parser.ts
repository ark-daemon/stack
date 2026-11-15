import { type Account } from '../db';
import { PRESET_ACCOUNTS } from '../db/seed';

export interface ParsedQuickEntry {
  amount: number;
  type: 'expense' | 'income' | 'transfer';
  category: string;
  sourceAccountId: string;
  sourceAccountName: string;
  targetAccountId?: string;
  targetAccountName?: string;
  note: string;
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
    'samgyup',
    'resto',
    'eat',
    'drinks',
    'boba',
    'milktea',
  ],
  Transportation: [
    'grab',
    'grabcar',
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

function findMatchingAccount(
  token: string,
  accounts: Account[]
): Account | undefined {
  const clean = token.trim().toLowerCase();
  if (!clean) return undefined;

  // 1. Direct match on live DB accounts (including user-created Pockets!)
  for (const acc of accounts) {
    const accName = acc.name.toLowerCase();
    const accId = acc.id.toLowerCase();
    if (accId === clean || accName === clean || accName.includes(clean)) {
      return acc;
    }
  }

  // 2. Match via preset aliases
  for (const preset of PRESET_ACCOUNTS) {
    if (
      preset.id === clean ||
      preset.aliases.some((a) => a === clean || clean.includes(a))
    ) {
      return accounts.find((a) => a.id === preset.id);
    }
  }

  return undefined;
}

/**
 * Tier 1: Instant Client-Side Regex Parser (0ms Latency, Offline)
 * Parses natural phrases:
 * - "150 lunch gcash" -> Expense 150, Food & Dining, GCash
 * - "450 grab gotyme" -> Expense 450, Transportation, GoTyme
 * - "transfer 1000 bpi to gotyme" -> Transfer 1000, BPI -> GoTyme
 * - "bpi to gcash 500" -> Transfer 500, BPI -> GCash
 * - "salary 35000 bpi" -> Income 35000, Salary, BPI
 */
export function parseWithRegex(
  rawInput: string,
  accounts: Account[]
): ParsedQuickEntry | null {
  const input = rawInput.trim();
  if (!input) return null;

  const fallbackAccount =
    accounts.find((a) => a.id === 'gcash') ||
    accounts.find((a) => !a.isPocket) ||
    accounts[0];

  // Pattern A: Transfer with "to"
  // e.g. "transfer 1000 bpi to gotyme" OR "bpi to gcash 500" OR "move 2000 gotyme to emergency fund"
  const transferPattern1 =
    /^(?:transfer|move|send|instapay|pesonet)?\s*₱?\$?([\d,]+(?:\.\d{1,2})?)\s+(?:from\s+)?([a-zA-Z0-9\s]+?)\s+to\s+([a-zA-Z0-9\s]+)$/i;
  const transferPattern2 =
    /^(?:transfer|move|send)?\s*(?:from\s+)?([a-zA-Z0-9\s]+?)\s+to\s+([a-zA-Z0-9\s]+?)\s+₱?\$?([\d,]+(?:\.\d{1,2})?)$/i;

  const tm1 = input.match(transferPattern1);
  const tm2 = !tm1 ? input.match(transferPattern2) : null;

  if (tm1 || tm2) {
    const rawAmt = tm1 ? tm1[1] : tm2![3];
    const rawSrc = tm1 ? tm1[2] : tm2![1];
    const rawDst = tm1 ? tm1[3] : tm2![2];
    const amount = parseFloat(rawAmt.replace(/,/g, ''));

    if (Number.isFinite(amount) && amount > 0) {
      const srcAcc = findMatchingAccount(rawSrc, accounts);
      const dstAcc = findMatchingAccount(rawDst, accounts);
      if (srcAcc && dstAcc && srcAcc.id !== dstAcc.id) {
        return {
          amount,
          type: 'transfer',
          category: 'Internal Transfer',
          sourceAccountId: srcAcc.id,
          sourceAccountName: srcAcc.name,
          targetAccountId: dstAcc.id,
          targetAccountName: dstAcc.name,
          note: `Transfer from ${srcAcc.name} to ${dstAcc.name}`,
          confidence: 'high',
          parsedBy: 'regex',
        };
      }
    }
  }

  // Extract amount anywhere in the string
  const amountMatch = input.match(/(?:^|\s)[₱$₮]?([\d,]+(?:\.\d{1,2})?)(?=\s|$)/);
  if (!amountMatch) return null;

  const amount = parseFloat(amountMatch[1].replace(/,/g, ''));
  if (!Number.isFinite(amount) || amount <= 0) return null;

  // Remove the matched amount token to inspect remaining words
  const withoutAmount = (
    input.slice(0, amountMatch.index!) +
    ' ' +
    input.slice(amountMatch.index! + amountMatch[0].length)
  )
    .replace(/\s+/g, ' ')
    .trim();

  const words = withoutAmount.split(' ').filter(Boolean);
  if (words.length === 0) return null;

  // Detect account from tokens (check 2-word combinations at end or start, then single words)
  let matchedAccount: Account | undefined;
  let remainingWords = [...words];

  // Try matching last 2 words or last 1 word as account first (e.g. "150 lunch gcash", "salary 35000 bpi")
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

  const descLower = remainingWords.join(' ').toLowerCase();
  const noteText =
    remainingWords.length > 0
      ? remainingWords
          .map((w, i) => (i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w))
          .join(' ')
      : '';

  // Check if Income
  for (const [kw, incCategory] of Object.entries(INCOME_KEYWORD_MAP)) {
    if (
      descLower === kw ||
      descLower.split(/\s+/).includes(kw) ||
      words.some((w) => w.toLowerCase() === kw)
    ) {
      return {
        amount,
        type: 'income',
        category: incCategory,
        sourceAccountId: finalAccount.id,
        sourceAccountName: finalAccount.name,
        note: noteText || incCategory,
        confidence: matchedAccount ? 'high' : 'medium',
        parsedBy: 'regex',
      };
    }
  }

  // Otherwise Expense: infer category from keywords
  let detectedCategory = 'Food & Dining';
  let foundCategoryKeyword = false;

  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (
      keywords.some(
        (kw) =>
          descLower === kw ||
          descLower.split(/\s+/).includes(kw) ||
          descLower.includes(kw)
      )
    ) {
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
    amount,
    type: 'expense',
    category: detectedCategory,
    sourceAccountId: finalAccount.id,
    sourceAccountName: finalAccount.name,
    note: noteText || detectedCategory,
    confidence: matchedAccount && foundCategoryKeyword ? 'high' : 'medium',
    parsedBy: 'regex',
  };
}

/**
 * Tier 2: Free Gemini 1.5 Flash Parser (Optional Fallback)
 */
export async function parseWithGemini(
  rawInput: string,
  accounts: Account[],
  apiKey: string
): Promise<ParsedQuickEntry | null> {
  if (!apiKey.trim() || !rawInput.trim()) return null;

  const accountNames = accounts.map((a) => `${a.id} (${a.name})`).join(', ');
  const prompt = `You are a financial transaction parser for a Philippine personal finance app.
Available accounts: ${accountNames}
Allowed expense categories: Food & Dining, Transportation, Utilities, Subscriptions, Loan & OLA, Shopping, Health, Investments, General
Allowed income categories: Salary, Freelance, Dividends & Yield, Bonus & Gift, Other Income

Parse the user input into strict JSON with this exact shape:
{
  "amount": number,
  "type": "expense" | "income" | "transfer",
  "category": string,
  "sourceAccount": string (use the closest account id from Available accounts, default to "gcash"),
  "targetAccount": string | null (account id if transfer, else null),
  "note": string
}

User input: "${rawInput}"`;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${encodeURIComponent(
        apiKey.trim()
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.1,
          },
        }),
      }
    );

    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return null;

    const parsed = JSON.parse(text) as {
      amount: number;
      type: 'expense' | 'income' | 'transfer';
      category: string;
      sourceAccount: string;
      targetAccount: string | null;
      note: string;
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
      confidence: 'high',
      parsedBy: 'gemini',
    };
  } catch {
    return null;
  }
}
