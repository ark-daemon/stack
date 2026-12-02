import type {CategoryInput, TransactionInput} from '../context/FinanceContext';
import {
  CURRENCY_CODES,
  LIMITS,
  type Account,
  type BudgetCategory,
  type CategoryColor,
  type CategoryIconKey,
  type CreditCard,
  type CurrencyCode,
  type Transaction,
  type TransactionType,
} from '../types/finance';
import {clampNumber, clampString, getTodayISO} from './format';

export const MAX_CSV_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 2500;

export type CsvAppPresetId =
  | 'auto'
  | 'stakd'
  | 'spendee'
  | 'wallet'
  | 'money_manager'
  | 'cashew'
  | 'monarch'
  | 'ynab'
  | 'generic';

export type ResolvedCsvPresetId = Exclude<CsvAppPresetId, 'auto'>;
export type DateFormatPreference = 'auto' | 'mdy' | 'dmy' | 'ymd';
export type AmountSignMode = 'auto' | 'negative_expense' | 'positive_expense';

export interface CsvColumnMapping {
  date: string;
  amount: string;
  outflow: string;
  inflow: string;
  type: string;
  merchant: string;
  category: string;
  account: string;
  toAccount: string;
  currency: string;
  fee: string;
  tags: string;
  note: string;
  scope: string;
}

export interface ParsedCsvTable {
  headers: string[];
  rows: string[][];
  delimiter: ',' | ';' | '\t';
  truncated: boolean;
  detectedStakdCombined: boolean;
}

export interface CsvPreviewRow {
  rowIndex: number;
  sourceLine: number;
  status: 'ready' | 'duplicate' | 'error';
  errorReason?: string;
  input?: TransactionInput;
  rawCategoryName?: string;
  matchedExistingCategory: boolean;
  rawAccountName?: string;
  matchedAccountName?: string;
}

export interface CsvImportPreviewResult {
  rows: CsvPreviewRow[];
  readyCount: number;
  duplicateCount: number;
  errorCount: number;
  unmatchedCategories: string[];
  dateRange: {min: string; max: string} | null;
  totalsByCurrency: Record<string, {income: number; expense: number; transfer: number}>;
}

export interface CsvPresetMeta {
  id: ResolvedCsvPresetId;
  label: string;
  shortLabel: string;
  description: string;
  defaultDateFormat: DateFormatPreference;
  defaultSignMode: AmountSignMode;
  usesSplitAmount: boolean;
}

export const CSV_APP_PRESETS: CsvPresetMeta[] = [
  {
    id: 'stakd',
    label: 'stakd Export',
    shortLabel: 'stakd',
    description: 'Native stakd transactions or combined CSV export',
    defaultDateFormat: 'ymd',
    defaultSignMode: 'negative_expense',
    usesSplitAmount: false,
  },
  {
    id: 'spendee',
    label: 'Spendee',
    shortLabel: 'Spendee',
    description: 'Spendee wallet export (Date, Wallet, Type, Category name, Amount)',
    defaultDateFormat: 'auto',
    defaultSignMode: 'negative_expense',
    usesSplitAmount: false,
  },
  {
    id: 'wallet',
    label: 'Wallet by BudgetBakers',
    shortLabel: 'Wallet',
    description: 'BudgetBakers Wallet CSV (account, category, currency, amount, type, date)',
    defaultDateFormat: 'auto',
    defaultSignMode: 'negative_expense',
    usesSplitAmount: false,
  },
  {
    id: 'money_manager',
    label: 'Money Manager',
    shortLabel: 'Money Manager',
    description: 'Realbyte Money Manager CSV (Date, Account, Category, Note, Income/Expense)',
    defaultDateFormat: 'auto',
    defaultSignMode: 'positive_expense',
    usesSplitAmount: false,
  },
  {
    id: 'cashew',
    label: 'Cashew',
    shortLabel: 'Cashew',
    description: 'Cashew budget export (account, amount, title, category name, income, date)',
    defaultDateFormat: 'auto',
    defaultSignMode: 'negative_expense',
    usesSplitAmount: false,
  },
  {
    id: 'monarch',
    label: 'Monarch Money',
    shortLabel: 'Monarch',
    description: 'Monarch CSV (Date, Merchant, Category, Account, Original Statement, Amount)',
    defaultDateFormat: 'auto',
    defaultSignMode: 'negative_expense',
    usesSplitAmount: false,
  },
  {
    id: 'ynab',
    label: 'YNAB / Bank Split Columns',
    shortLabel: 'YNAB',
    description: 'Split Outflow & Inflow columns (YNAB, Mint, or bank debit/credit)',
    defaultDateFormat: 'auto',
    defaultSignMode: 'negative_expense',
    usesSplitAmount: true,
  },
  {
    id: 'generic',
    label: 'Other / Bank CSV',
    shortLabel: 'Any Bank CSV',
    description: 'Flexible column matching for bank statements and custom spreadsheets',
    defaultDateFormat: 'auto',
    defaultSignMode: 'negative_expense',
    usesSplitAmount: false,
  },
];

const CURRENCY_CODE_SET = new Set<string>(CURRENCY_CODES);

const SYMBOL_TO_CURRENCY: Record<string, CurrencyCode> = {
  '₱': 'PHP',
  '€': 'EUR',
  '£': 'GBP',
  '¥': 'JPY',
  '₩': 'KRW',
  '₹': 'INR',
  '฿': 'THB',
  '₫': 'VND',
  'S$': 'SGD',
  'HK$': 'HKD',
  'A$': 'AUD',
  'C$': 'CAD',
  'NT$': 'TWD',
  'RM': 'MYR',
  'Rp': 'IDR',
  'CHF': 'CHF',
};

const EMPTY_MAPPING: CsvColumnMapping = {
  date: '',
  amount: '',
  outflow: '',
  inflow: '',
  type: '',
  merchant: '',
  category: '',
  account: '',
  toAccount: '',
  currency: '',
  fee: '',
  tags: '',
  note: '',
  scope: '',
};

const FORMULA_ESCAPE_RE = /^'(?=[=+\-@])/;
const BOM_RE = /^\uFEFF/;

function unescapeCell(raw: string): string {
  return raw.trim().replace(FORMULA_ESCAPE_RE, '');
}

function splitFirstNonEmptyLines(text: string, limit: number): string[] {
  const lines: string[] = [];
  let inQuotes = false;
  let current = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        current += '""';
        i += 1;
        continue;
      }
      inQuotes = !inQuotes;
      current += ch;
      continue;
    }
    if (!inQuotes && ch === '\n') {
      const trimmed = current.trim();
      if (trimmed && trimmed.toUpperCase() !== 'TRANSACTIONS') {
        lines.push(current);
        if (lines.length >= limit) break;
      }
      current = '';
      continue;
    }
    current += ch;
  }
  if (lines.length < limit) {
    const trimmed = current.trim();
    if (trimmed && trimmed.toUpperCase() !== 'TRANSACTIONS') {
      lines.push(current);
    }
  }
  return lines;
}

function countUnquotedDelimiter(line: string, delimiter: ',' | ';' | '\t'): number {
  let count = 0;
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        i += 1;
        continue;
      }
      inQuotes = !inQuotes;
    } else if (!inQuotes && ch === delimiter) {
      count += 1;
    }
  }
  return count;
}

function detectDelimiter(text: string): ',' | ';' | '\t' {
  const sampleLines = splitFirstNonEmptyLines(text, 10);
  if (sampleLines.length === 0) return ',';
  const candidates: Array<',' | ';' | '\t'> = [',', ';', '\t'];
  let best: ',' | ';' | '\t' = ',';
  let bestScore = -1;

  for (const sep of candidates) {
    const counts = sampleLines.map((l) => countUnquotedDelimiter(l, sep));
    const total = counts.reduce((s, n) => s + n, 0);
    if (total === 0) continue;
    const base = counts[0];
    const consistent = counts.filter((c) => c === base && c > 0).length;
    const score = consistent * 100 + total;
    if (score > bestScore) {
      bestScore = score;
      best = sep;
    }
  }
  return best;
}

function parseRawRows(text: string, delimiter: ',' | ';' | '\t'): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(unescapeCell(cell));
      cell = '';
    } else if (ch === '\n') {
      row.push(unescapeCell(cell));
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(unescapeCell(cell));
    rows.push(row);
  }

  return rows;
}

function isRowEmpty(row: string[]): boolean {
  return row.every((cell) => cell.trim() === '');
}

function isSingleMarkerRow(row: string[], marker: string): boolean {
  const nonEmpty = row.filter((c) => c.trim() !== '');
  return nonEmpty.length === 1 && nonEmpty[0].trim().toUpperCase() === marker;
}

/**
 * Parses CSV/TSV text with BOM stripping, auto delimiter detection, RFC 4180 quotes,
 * formula-prefix unescaping, and native stakd combined-export section handling.
 */
export function parseCsvText(rawText: string): ParsedCsvTable {
  const normalized = rawText.replace(BOM_RE, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const delimiter = detectDelimiter(normalized);
  const rawRows = parseRawRows(normalized, delimiter);
  const nonEmptyRows = rawRows.filter((r) => !isRowEmpty(r));

  if (nonEmptyRows.length === 0) {
    return {
      headers: [],
      rows: [],
      delimiter,
      truncated: false,
      detectedStakdCombined: false,
    };
  }

  let cursor = 0;
  let detectedStakdCombined = false;
  if (isSingleMarkerRow(nonEmptyRows[0], 'TRANSACTIONS')) {
    detectedStakdCombined = true;
    cursor = 1;
  }

  if (cursor >= nonEmptyRows.length) {
    return {
      headers: [],
      rows: [],
      delimiter,
      truncated: false,
      detectedStakdCombined,
    };
  }

  const rawHeaders = nonEmptyRows[cursor];
  const seenCounts = new Map<string, number>();
  const headers = rawHeaders.map((h, idx) => {
    const base = h.trim() || `Column ${idx + 1}`;
    const count = seenCounts.get(base.toLowerCase()) ?? 0;
    seenCounts.set(base.toLowerCase(), count + 1);
    return count === 0 ? base : `${base} (${count + 1})`;
  });

  const dataRows: string[][] = [];
  let truncated = false;

  for (let i = cursor + 1; i < nonEmptyRows.length; i++) {
    const r = nonEmptyRows[i];
    if (isSingleMarkerRow(r, 'PORTFOLIO HOLDINGS')) {
      detectedStakdCombined = true;
      break;
    }
    if (dataRows.length >= MAX_IMPORT_ROWS) {
      truncated = true;
      break;
    }
    const padded = headers.map((_, colIdx) => (r[colIdx] ?? '').trim());
    if (!isRowEmpty(padded)) {
      dataRows.push(padded);
    }
  }

  return {
    headers,
    rows: dataRows,
    delimiter,
    truncated,
    detectedStakdCombined,
  };
}

function normHeader(h: string): string {
  return h.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Detects the source money app or spreadsheet format from normalized header names.
 */
export function detectCsvPreset(headers: string[]): ResolvedCsvPresetId {
  const lower = headers.map(normHeader);
  const has = (name: string) => lower.includes(name);
  const hasSome = (...names: string[]) => names.some((n) => lower.includes(n));

  // Native stakd transactions export
  if (
    has('date') &&
    has('type') &&
    has('merchant') &&
    has('category') &&
    has('amount') &&
    (has('to account') || has('logged by') || has('scope'))
  ) {
    return 'stakd';
  }

  // YNAB / Mint split Outflow + Inflow
  if (hasSome('outflow', 'debit', 'withdrawal') && hasSome('inflow', 'credit', 'deposit')) {
    return 'ynab';
  }

  // Cashew: Income boolean column + Title/Account/Category name
  if (
    has('income') &&
    has('amount') &&
    hasSome('category name', 'category', 'title', 'account')
  ) {
    return 'cashew';
  }

  // Money Manager (Realbyte): Income/Expense + Subcategory/Accounts/INR|USD|PHP
  if (
    hasSome('income/expense', 'income / expense') ||
    (has('subcategory') && hasSome('accounts', 'account') && has('amount'))
  ) {
    return 'money_manager';
  }

  // Wallet by BudgetBakers
  if (
    has('ref_currency_amount') ||
    has('payment_type') ||
    (has('account') &&
      has('category') &&
      has('currency') &&
      has('amount') &&
      has('type') &&
      has('date') &&
      !has('merchant'))
  ) {
    return 'wallet';
  }

  // Spendee
  if (
    (has('wallet') && hasSome('category name', 'category') && has('amount')) ||
    (has('labels') && has('category name') && has('amount'))
  ) {
    return 'spendee';
  }

  // Monarch Money
  if (
    has('original statement') ||
    (has('date') &&
      has('merchant') &&
      has('category') &&
      has('account') &&
      has('amount') &&
      has('tags'))
  ) {
    return 'monarch';
  }

  return 'generic';
}

const PRESET_ALIASES: Record<ResolvedCsvPresetId, Partial<Record<keyof CsvColumnMapping, string[]>>> = {
  stakd: {
    date: ['date'],
    scope: ['scope'],
    type: ['type'],
    merchant: ['merchant'],
    category: ['category'],
    account: ['account'],
    toAccount: ['to account'],
    amount: ['amount'],
    fee: ['fee'],
    currency: ['currency'],
    tags: ['tags'],
    note: ['note'],
  },
  spendee: {
    date: ['date'],
    account: ['wallet', 'account'],
    type: ['type'],
    category: ['category name', 'category'],
    amount: ['amount'],
    currency: ['currency'],
    note: ['note'],
    tags: ['labels', 'tags'],
    merchant: ['merchant', 'note', 'labels'],
  },
  wallet: {
    date: ['date'],
    account: ['account'],
    category: ['category'],
    currency: ['currency'],
    amount: ['amount', 'ref_currency_amount'],
    type: ['type'],
    merchant: ['payee', 'note'],
    note: ['note'],
    tags: ['labels', 'tags'],
  },
  money_manager: {
    date: ['date'],
    account: ['accounts', 'account'],
    category: ['category'],
    note: ['note', 'description'],
    merchant: ['note', 'subcategory', 'description'],
    amount: ['php', 'usd', 'inr', 'eur', 'gbp', 'amount'],
    type: ['income/expense', 'income / expense', 'type'],
    currency: ['currency'],
  },
  cashew: {
    date: ['date'],
    account: ['account'],
    amount: ['amount'],
    currency: ['currency'],
    merchant: ['title', 'note'],
    note: ['note'],
    category: ['category name', 'subcategory name', 'category'],
    type: ['income'],
  },
  monarch: {
    date: ['date'],
    merchant: ['merchant', 'original statement'],
    category: ['category'],
    account: ['account'],
    note: ['notes', 'original statement', 'note'],
    amount: ['amount'],
    tags: ['tags'],
  },
  ynab: {
    date: ['date'],
    account: ['account'],
    merchant: ['payee', 'merchant', 'description'],
    category: ['category', 'category group/category', 'category group'],
    note: ['memo', 'note', 'notes'],
    outflow: ['outflow', 'debit', 'withdrawal'],
    inflow: ['inflow', 'credit', 'deposit'],
    amount: ['amount'],
    tags: ['flag', 'tags'],
  },
  generic: {},
};

const GENERIC_ALIASES: Record<keyof CsvColumnMapping, string[]> = {
  date: ['date', 'transaction date', 'posted date', 'trans date', 'value date', 'time', 'created at'],
  amount: ['amount', 'value', 'total', 'net amount', 'php', 'usd', 'eur', 'sgd'],
  outflow: ['outflow', 'debit', 'withdrawal', 'expense', 'paid out', 'money out'],
  inflow: ['inflow', 'credit', 'deposit', 'income', 'paid in', 'money in'],
  type: ['type', 'transaction type', 'income/expense', 'income / expense', 'dr/cr', 'kind', 'income'],
  merchant: ['merchant', 'payee', 'description', 'title', 'name', 'original statement', 'counterparty', 'particulars'],
  category: ['category', 'category name', 'subcategory', 'category group/category', 'group'],
  account: ['account', 'accounts', 'wallet', 'source account', 'card', 'bank'],
  toAccount: ['to account', 'destination account', 'transfer to', 'target account'],
  currency: ['currency', 'curr', 'ccy', 'currency code'],
  fee: ['fee', 'transfer fee', 'service fee', 'charge'],
  tags: ['tags', 'labels', 'tag', 'label'],
  note: ['note', 'notes', 'memo', 'details', 'remarks', 'comment'],
  scope: ['scope', 'space', 'visibility'],
};

function findHeaderByCandidates(headers: string[], candidates: string[], used: Set<string>): string {
  const lowerMap = new Map<string, string>();
  for (const h of headers) {
    const key = normHeader(h);
    if (!lowerMap.has(key)) lowerMap.set(key, h);
  }
  for (const cand of candidates) {
    const exact = lowerMap.get(cand);
    if (exact && !used.has(exact)) {
      return exact;
    }
  }
  for (const cand of candidates) {
    const partial = headers.find(
      (h) => !used.has(h) && normHeader(h).includes(cand)
    );
    if (partial) return partial;
  }
  return '';
}

/**
 * Maps CSV headers onto stakd fields for a given app preset with fuzzy fallback aliases.
 */
export function buildColumnMappingForPreset(
  headers: string[],
  preset: ResolvedCsvPresetId
): CsvColumnMapping {
  const next: CsvColumnMapping = {...EMPTY_MAPPING};
  const used = new Set<string>();
  const presetRules = PRESET_ALIASES[preset] ?? {};

  const order: Array<keyof CsvColumnMapping> = [
    'date',
    'outflow',
    'inflow',
    'amount',
    'type',
    'merchant',
    'category',
    'account',
    'toAccount',
    'currency',
    'fee',
    'tags',
    'note',
    'scope',
  ];

  // Allow merchant & note to intentionally share when Spendee/Money Manager uses Note as merchant label
  const allowSharedWith = new Set<keyof CsvColumnMapping>(['merchant', 'note']);

  // Pass 1: exact & partial matches defined by the active app preset
  for (const field of order) {
    const presetCandidates = presetRules[field] ?? [];
    if (presetCandidates.length === 0) continue;
    const match = findHeaderByCandidates(
      headers,
      presetCandidates,
      allowSharedWith.has(field) ? new Set() : used
    );
    if (match) {
      next[field] = match;
      if (!allowSharedWith.has(field)) {
        used.add(match);
      }
    }
  }

  // Pass 2: fill any still-unmapped fields via generic fuzzy aliases
  for (const field of order) {
    if (next[field]) continue;
    // Avoid hijacking a boolean "Income" or "Expense" column as split inflow/outflow when Amount is present
    if ((field === 'outflow' || field === 'inflow') && next.amount && preset !== 'ynab') {
      continue;
    }
    const match = findHeaderByCandidates(
      headers,
      GENERIC_ALIASES[field],
      allowSharedWith.has(field) ? new Set() : used
    );
    if (match) {
      next[field] = match;
      if (!allowSharedWith.has(field)) {
        used.add(match);
      }
    }
  }

  // If Money Manager or YNAB found both outflow & inflow, clear ambiguous single amount unless absent
  if (preset === 'ynab' && next.outflow && next.inflow) {
    next.amount = '';
  }

  return next;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function expandTwoDigitYear(yy: number): number {
  return yy <= 69 ? 2000 + yy : 1900 + yy;
}

function toIsoDate(year: number, month: number, day: number): string | null {
  if (!isValidCalendarDate(year, month, day)) return null;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Infers whether slash/dash numeric dates across a column look DMY or MDY.
 */
export function inferSlashDateOrder(values: string[]): 'mdy' | 'dmy' {
  let dmyVotes = 0;
  let mdyVotes = 0;
  const limit = Math.min(values.length, 250);

  for (let i = 0; i < limit; i++) {
    const raw = values[i]?.trim();
    if (!raw) continue;
    const stripped = raw.split(/[T\s]+/)[0] ?? '';
    const m = stripped.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})$/);
    if (!m) continue;
    const first = Number(m[1]);
    const second = Number(m[2]);
    if (first > 12 && second <= 12) dmyVotes += 1;
    else if (second > 12 && first <= 12) mdyVotes += 1;
  }

  return dmyVotes > mdyVotes ? 'dmy' : 'mdy';
}

const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

/**
 * Parses common bank & finance-app date formats into canonical YYYY-MM-DD.
 */
export function parseCsvDate(
  raw: string,
  pref: DateFormatPreference = 'auto',
  inferredSlashOrder: 'mdy' | 'dmy' = 'mdy'
): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // ISO YYYY-MM-DD or YYYY/MM/DD or YYYY.MM.DD with optional time component
  const isoMatch = trimmed.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s,].*)?$/);
  if (isoMatch) {
    return toIsoDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  // Named month formats: "Nov 30, 2026" or "30 Nov 2026" (with optional time)
  const monthFirstMatch = trimmed.match(
    /^([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{2,4})(?:\s+.*)?$/
  );
  if (monthFirstMatch) {
    const m = MONTH_MAP[monthFirstMatch[1].toLowerCase()];
    if (m) {
      const yNum =
        monthFirstMatch[3].length === 2
          ? expandTwoDigitYear(Number(monthFirstMatch[3]))
          : Number(monthFirstMatch[3]);
      return toIsoDate(yNum, m, Number(monthFirstMatch[2]));
    }
  }

  const dayFirstNamedMatch = trimmed.match(
    /^(\d{1,2})[\s\-/.]([A-Za-z]+)\.?[\s\-/.,]+(\d{2,4})(?:\s+.*)?$/
  );
  if (dayFirstNamedMatch) {
    const m = MONTH_MAP[dayFirstNamedMatch[2].toLowerCase()];
    if (m) {
      const yNum =
        dayFirstNamedMatch[3].length === 2
          ? expandTwoDigitYear(Number(dayFirstNamedMatch[3]))
          : Number(dayFirstNamedMatch[3]);
      return toIsoDate(yNum, m, Number(dayFirstNamedMatch[1]));
    }
  }

  // Numeric M/D/Y or D/M/Y (slash, dash, or dot, ignoring trailing time)
  const head = trimmed.split(/[T\s]+/)[0] ?? '';
  const numMatch = head.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})$/);
  if (numMatch) {
    const a = Number(numMatch[1]);
    const b = Number(numMatch[2]);
    const y = numMatch[3].length === 2 ? expandTwoDigitYear(Number(numMatch[3])) : Number(numMatch[3]);

    if (pref === 'ymd') return null;
    if (pref === 'mdy') return toIsoDate(y, a, b);
    if (pref === 'dmy') return toIsoDate(y, b, a);

    // Auto mode: unambiguous values win before falling back to column inference
    if (a > 12 && b <= 12) return toIsoDate(y, b, a);
    if (b > 12 && a <= 12) return toIsoDate(y, a, b);
    return inferredSlashOrder === 'dmy' ? toIsoDate(y, b, a) : toIsoDate(y, a, b);
  }

  return null;
}

/**
 * Parses numbers with currency symbols, accounting negatives `(1,250.50)`, and US/EU separators.
 */
export function parseCsvNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let negative = false;
  let cleaned = trimmed;

  // Accounting parentheses e.g. ($1,250.50) or (₱450.00)
  if (/^\(.*\)$/.test(cleaned)) {
    negative = true;
    cleaned = cleaned.slice(1, -1).trim();
  }

  // Leading sign
  if (cleaned.startsWith('-')) {
    negative = true;
    cleaned = cleaned.slice(1).trim();
  } else if (cleaned.startsWith('+')) {
    cleaned = cleaned.slice(1).trim();
  }

  // Strip currency codes/symbols and spaces/NBSP
  cleaned = cleaned
    .replace(/[\u00A0\s]/g, '')
    .replace(/[₱$€£¥₩₹฿₫]/g, '')
    .replace(/^[A-Za-z]{2,4}/, '')
    .replace(/[A-Za-z]{2,4}$/, '');

  if (cleaned.startsWith('-')) {
    negative = !negative;
    cleaned = cleaned.slice(1);
  }

  if (!cleaned || !/\d/.test(cleaned)) return null;
  if (!/^[\d.,]+$/.test(cleaned)) return null;

  const hasDot = cleaned.includes('.');
  const hasComma = cleaned.includes(',');

  let normalized = cleaned;
  if (hasDot && hasComma) {
    // Whichever separator appears last is the decimal separator
    const lastDot = cleaned.lastIndexOf('.');
    const lastComma = cleaned.lastIndexOf(',');
    if (lastComma > lastDot) {
      // European: 1.234,56
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // US: 1,234.56
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (hasComma && !hasDot) {
    // European decimal if a single comma has 1-2 trailing digits (e.g. "1234,56" or "45,5")
    const commaParts = cleaned.split(',');
    if (commaParts.length === 2 && commaParts[1].length >= 1 && commaParts[1].length <= 2) {
      normalized = `${commaParts[0]}.${commaParts[1]}`;
    } else {
      // US thousands separator (e.g. "1,250" or "1,250,000")
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (hasDot && !hasComma) {
    const dotParts = cleaned.split('.');
    if (dotParts.length > 2) {
      // European thousands like 1.234.567
      normalized = cleaned.replace(/\./g, '');
    }
  }

  const num = Number(normalized);
  if (!Number.isFinite(num)) return null;
  return negative ? -Math.abs(num) : num;
}

function resolveRowCurrency(raw: string, fallback: CurrencyCode): CurrencyCode {
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  const upper = trimmed.toUpperCase();
  if (CURRENCY_CODE_SET.has(upper)) {
    return upper as CurrencyCode;
  }
  if (trimmed in SYMBOL_TO_CURRENCY) {
    return SYMBOL_TO_CURRENCY[trimmed];
  }
  return fallback;
}

function parseTagsCell(raw: string): string[] {
  if (!raw.trim()) return [];
  const parts = raw
    .split(/[\s,;]+/)
    .map((t) => t.replace(/^#/, '').trim())
    .filter(Boolean);
  return Array.from(new Set(parts)).slice(0, LIMITS.MAX_TAGS);
}

function matchAccountOrCard(
  rawName: string,
  accounts: Account[],
  creditCards: CreditCard[]
): {id: string; name: string; currency: CurrencyCode; scope?: 'mine' | 'together'} | null {
  const needle = rawName.trim().toLowerCase();
  if (!needle) return null;

  for (const acc of accounts) {
    if (acc.name.trim().toLowerCase() === needle) {
      return {id: acc.id, name: acc.name, currency: acc.currency, scope: acc.scope};
    }
  }
  for (const card of creditCards) {
    if (card.name.trim().toLowerCase() === needle) {
      return {id: card.id, name: card.name, currency: card.currency, scope: 'mine'};
    }
  }

  for (const acc of accounts) {
    const hay = `${acc.name} ${acc.institution}`.toLowerCase();
    if (hay.includes(needle) || needle.includes(acc.name.trim().toLowerCase())) {
      return {id: acc.id, name: acc.name, currency: acc.currency, scope: acc.scope};
    }
  }
  for (const card of creditCards) {
    const hay = `${card.name} ${card.issuer}`.toLowerCase();
    if (hay.includes(needle) || needle.includes(card.name.trim().toLowerCase())) {
      return {id: card.id, name: card.name, currency: card.currency, scope: 'mine'};
    }
  }

  return null;
}

const CATEGORY_ALIAS_RULES: Array<{keywords: string[]; categoryHints: string[]}> = [
  {
    keywords: ['coffee', 'cafe', 'starbucks', 'milk tea', 'snack', 'bakery'],
    categoryHints: ['coffee', 'snack', 'cafe', 'dining', 'food'],
  },
  {
    keywords: ['grocer', 'supermarket', 'dining', 'restaurant', 'food', 'meal', 'lunch', 'dinner', 'breakfast'],
    categoryHints: ['food', 'grocer', 'dining'],
  },
  {
    keywords: ['grab', 'uber', 'taxi', 'transport', 'commute', 'transit', 'gas', 'fuel', 'parking', 'toll'],
    categoryHints: ['transport', 'commute', 'auto', 'travel'],
  },
  {
    keywords: ['rent', 'mortgage', 'housing', 'utility', 'utilities', 'electric', 'water', 'internet', 'bill', 'assoc'],
    categoryHints: ['housing', 'bill', 'utilities', 'home'],
  },
  {
    keywords: ['shop', 'clothes', 'apparel', 'retail', 'amazon', 'lazada', 'shopee', 'date', 'entertainment', 'gift'],
    categoryHints: ['shopping', 'personal', 'date', 'entertainment'],
  },
  {
    keywords: ['health', 'medical', 'pharmacy', 'doctor', 'hospital', 'gym', 'fitness', 'wellness'],
    categoryHints: ['health', 'fitness', 'medical'],
  },
  {
    keywords: ['travel', 'flight', 'hotel', 'vacation', 'airfare'],
    categoryHints: ['travel', 'getaway', 'vacation'],
  },
  {
    keywords: ['salary', 'payroll', 'paycheck', 'wage', 'bonus', 'freelance', 'dividend', 'interest'],
    categoryHints: ['salary', 'income', 'payroll', 'freelance'],
  },
];

function matchCategory(
  rawCategory: string,
  txType: TransactionType,
  categories: BudgetCategory[]
): {id: string; name: string; matchedExisting: boolean} {
  if (txType === 'transfer') {
    return {id: 'transfer', name: 'Transfer', matchedExisting: true};
  }

  const trimmed = clampString(rawCategory, LIMITS.CATEGORY_NAME_MAX);
  const pool = categories.filter((c) =>
    txType === 'income'
      ? c.categoryType === 'income' ||
        c.id === 'cat_salary' ||
        c.id === 'cat_freelance' ||
        /salary|income|payroll|freelance|bonus|dividend/i.test(c.name)
      : c.categoryType !== 'income'
  );
  const searchPool = pool.length > 0 ? pool : categories;

  if (trimmed) {
    const lower = trimmed.toLowerCase();
    // Exact name match
    const exact = searchPool.find((c) => c.name.trim().toLowerCase() === lower);
    if (exact) return {id: exact.id, name: exact.name, matchedExisting: true};

    // Substring match against user categories
    const sub = searchPool.find(
      (c) =>
        c.name.trim().toLowerCase().includes(lower) ||
        lower.includes(c.name.trim().toLowerCase())
    );
    if (sub) return {id: sub.id, name: sub.name, matchedExisting: true};

    // Keyword alias match
    for (const rule of CATEGORY_ALIAS_RULES) {
      if (rule.keywords.some((kw) => lower.includes(kw))) {
        for (const hint of rule.categoryHints) {
          const hit = searchPool.find((c) => c.name.toLowerCase().includes(hint));
          if (hit) return {id: hit.id, name: hit.name, matchedExisting: true};
        }
      }
    }

    // Preserve user's CSV category name even when unmatched so optional auto-create can pick it up
    return {
      id: txType === 'income' ? 'income' : 'general',
      name: trimmed,
      matchedExisting: false,
    };
  }

  if (txType === 'income') {
    const fallback = searchPool[0];
    return fallback
      ? {id: fallback.id, name: fallback.name, matchedExisting: true}
      : {id: 'income', name: 'Salary', matchedExisting: false};
  }
  const fallbackExpense = searchPool[0];
  return fallbackExpense
    ? {id: fallbackExpense.id, name: fallbackExpense.name, matchedExisting: true}
    : {id: 'general', name: 'General', matchedExisting: false};
}

function normalizeMerchantKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

function buildDupKeyMerchant(date: string, type: TransactionType, amount: number, merchant: string): string {
  return `${date}|${type}|${amount.toFixed(2)}|m:${normalizeMerchantKey(merchant)}`;
}

function buildDupKeyAccount(date: string, type: TransactionType, amount: number, accountName: string): string {
  return `${date}|${type}|${amount.toFixed(2)}|a:${normalizeMerchantKey(accountName)}`;
}

function buildDuplicateLedger(existing: Transaction[]): {
  merchantCounts: Map<string, number>;
  accountCounts: Map<string, number>;
} {
  const merchantCounts = new Map<string, number>();
  const accountCounts = new Map<string, number>();

  for (const tx of existing) {
    const amt = Math.abs(tx.amount);
    const mKey = buildDupKeyMerchant(tx.date, tx.type, amt, tx.merchant || '');
    merchantCounts.set(mKey, (merchantCounts.get(mKey) ?? 0) + 1);
    const aKey = buildDupKeyAccount(tx.date, tx.type, amt, tx.accountName || '');
    accountCounts.set(aKey, (accountCounts.get(aKey) ?? 0) + 1);
  }
  return {merchantCounts, accountCounts};
}

function resolveTypeAndAmount(params: {
  rawAmount: string;
  rawOutflow: string;
  rawInflow: string;
  rawType: string;
  signMode: AmountSignMode;
}):
  | {ok: true; type: TransactionType; amount: number; isReconciliation: boolean}
  | {ok: false; reason: string} {
  const {rawAmount, rawOutflow, rawInflow, rawType, signMode} = params;
  const typeText = rawType.trim().toLowerCase();

  const isReconciliation = typeText === 'adjustment' || typeText === 'reconciliation';
  const explicitTransfer =
    typeText.includes('transfer') || typeText === 'xfer' || typeText === 'move';
  const explicitIncome =
    typeText === 'income' ||
    typeText === 'true' ||
    typeText === '1' ||
    typeText === 'yes' ||
    typeText === 'credit' ||
    typeText === 'cr' ||
    typeText === 'deposit' ||
    typeText === 'inflow';
  const explicitExpense =
    typeText === 'expense' ||
    typeText === 'false' ||
    typeText === '0' ||
    typeText === 'no' ||
    typeText === 'debit' ||
    typeText === 'dr' ||
    typeText === 'withdrawal' ||
    typeText === 'outflow' ||
    typeText === 'payment';

  // Case 1: Split Outflow / Inflow columns
  if (rawOutflow.trim() !== '' || rawInflow.trim() !== '') {
    const outflowNum = rawOutflow.trim() ? parseCsvNumber(rawOutflow) : 0;
    const inflowNum = rawInflow.trim() ? parseCsvNumber(rawInflow) : 0;
    if (outflowNum === null || inflowNum === null) {
      return {ok: false, reason: 'Invalid outflow/inflow amount'};
    }
    const outAbs = Math.abs(outflowNum);
    const inAbs = Math.abs(inflowNum);
    if (outAbs === 0 && inAbs === 0) {
      return {ok: false, reason: 'Missing or zero amount'};
    }
    if (outAbs > 0 && inAbs > 0) {
      return {ok: false, reason: 'Both outflow and inflow are non-zero'};
    }
    const inferredType: TransactionType = explicitTransfer
      ? 'transfer'
      : inAbs > 0
        ? 'income'
        : 'expense';
    return {
      ok: true,
      type: inferredType,
      amount: clampNumber(Math.round((inAbs > 0 ? inAbs : outAbs) * 100) / 100, 0.01, LIMITS.AMOUNT_MAX),
      isReconciliation,
    };
  }

  // Case 2: Single Amount column
  const num = parseCsvNumber(rawAmount);
  if (num === null) {
    return {ok: false, reason: rawAmount.trim() ? 'Invalid amount' : 'Missing amount'};
  }
  const absAmount = Math.round(Math.abs(num) * 100) / 100;
  if (absAmount < 0.01) {
    return {ok: false, reason: 'Zero amount skipped'};
  }

  let resolvedType: TransactionType;
  if (isReconciliation) {
    resolvedType = num >= 0 ? 'income' : 'expense';
  } else if (explicitTransfer) {
    resolvedType = 'transfer';
  } else if (explicitIncome) {
    resolvedType = 'income';
  } else if (explicitExpense) {
    resolvedType = 'expense';
  } else if (signMode === 'positive_expense') {
    resolvedType = num < 0 ? 'income' : 'expense';
  } else {
    // auto / negative_expense
    resolvedType = num < 0 ? 'expense' : 'income';
  }

  return {
    ok: true,
    type: resolvedType,
    amount: clampNumber(absAmount, 0.01, LIMITS.AMOUNT_MAX),
    isReconciliation,
  };
}

export interface BuildCsvImportPreviewParams {
  table: ParsedCsvTable;
  mapping: CsvColumnMapping;
  preset: ResolvedCsvPresetId;
  dateFormat: DateFormatPreference;
  signMode: AmountSignMode;
  defaultAccountId: string;
  defaultScope: 'mine' | 'together';
  defaultCurrency: CurrencyCode;
  accounts: Account[];
  creditCards: CreditCard[];
  categories: BudgetCategory[];
  existingTransactions: Transaction[];
}

/**
 * Validates, normalizes, categorizes, and duplicate-checks every parsed CSV row before saving.
 */
export function buildCsvImportPreview(
  params: BuildCsvImportPreviewParams
): CsvImportPreviewResult {
  const {
    table,
    mapping,
    dateFormat,
    signMode,
    defaultAccountId,
    defaultScope,
    defaultCurrency,
    accounts,
    creditCards,
    categories,
    existingTransactions,
  } = params;

  const colIndex = new Map<string, number>();
  table.headers.forEach((h, idx) => colIndex.set(h, idx));
  const getCell = (row: string[], headerName: string): string => {
    if (!headerName) return '';
    const idx = colIndex.get(headerName);
    return idx !== undefined ? row[idx] ?? '' : '';
  };

  const dateValues = mapping.date ? table.rows.map((r) => getCell(r, mapping.date)) : [];
  const inferredOrder = inferSlashDateOrder(dateValues);
  const dupLedger = buildDuplicateLedger(existingTransactions);

  const defaultAccount =
    accounts.find((a) => a.id === defaultAccountId) ??
    creditCards.find((c) => c.id === defaultAccountId);
  const defaultAccountName = defaultAccount?.name ?? '';

  const rows: CsvPreviewRow[] = [];
  const unmatchedSet = new Map<string, string>();
  const totalsByCurrency: Record<string, {income: number; expense: number; transfer: number}> = {};
  let readyCount = 0;
  let duplicateCount = 0;
  let errorCount = 0;
  let minDate = '';
  let maxDate = '';

  const lineOffset = table.detectedStakdCombined ? 3 : 2;

  for (let i = 0; i < table.rows.length; i++) {
    const rawRow = table.rows[i];
    const sourceLine = i + lineOffset;

    if (!mapping.date) {
      errorCount += 1;
      rows.push({
        rowIndex: i,
        sourceLine,
        status: 'error',
        errorReason: 'Date column is not mapped',
        matchedExistingCategory: false,
      });
      continue;
    }

    const parsedDate = parseCsvDate(getCell(rawRow, mapping.date), dateFormat, inferredOrder);
    if (!parsedDate) {
      errorCount += 1;
      rows.push({
        rowIndex: i,
        sourceLine,
        status: 'error',
        errorReason: `Invalid date "${getCell(rawRow, mapping.date).trim() || '(empty)'}"`,
        matchedExistingCategory: false,
      });
      continue;
    }

    if (!mapping.amount && !mapping.outflow && !mapping.inflow) {
      errorCount += 1;
      rows.push({
        rowIndex: i,
        sourceLine,
        status: 'error',
        errorReason: 'Amount or Outflow/Inflow column is not mapped',
        matchedExistingCategory: false,
      });
      continue;
    }

    const resolvedAmt = resolveTypeAndAmount({
      rawAmount: getCell(rawRow, mapping.amount),
      rawOutflow: getCell(rawRow, mapping.outflow),
      rawInflow: getCell(rawRow, mapping.inflow),
      rawType: getCell(rawRow, mapping.type),
      signMode,
    });

    if (!resolvedAmt.ok) {
      errorCount += 1;
      rows.push({
        rowIndex: i,
        sourceLine,
        status: 'error',
        errorReason: resolvedAmt.reason,
        matchedExistingCategory: false,
      });
      continue;
    }

    const rawAccountName = getCell(rawRow, mapping.account).trim();
    const matchedAccount = matchAccountOrCard(rawAccountName, accounts, creditCards);
    const resolvedAccountId = matchedAccount?.id ?? defaultAccount?.id ?? undefined;
    const resolvedAccountName = matchedAccount?.name ?? (rawAccountName || defaultAccountName || undefined);

    const rawToAccountName = getCell(rawRow, mapping.toAccount).trim();
    const matchedToAccount = matchAccountOrCard(rawToAccountName, accounts, creditCards);

    const rowCurrency = resolveRowCurrency(
      getCell(rawRow, mapping.currency),
      matchedAccount?.currency ??
        (defaultAccount && 'currency' in defaultAccount ? defaultAccount.currency : undefined) ??
        defaultCurrency
    );

    const rawCategory = getCell(rawRow, mapping.category).trim();
    const matchedCat = matchCategory(rawCategory, resolvedAmt.type, categories);
    if (!matchedCat.matchedExisting && rawCategory && resolvedAmt.type !== 'transfer') {
      const lower = rawCategory.toLowerCase();
      if (!unmatchedSet.has(lower) && unmatchedSet.size < 25) {
        unmatchedSet.set(lower, clampString(rawCategory, LIMITS.CATEGORY_NAME_MAX));
      }
    }

    const rawMerchant = getCell(rawRow, mapping.merchant).trim();
    const rawNote = getCell(rawRow, mapping.note).trim();
    const noteText =
      rawMerchant && rawNote && rawNote.toLowerCase() === rawMerchant.toLowerCase()
        ? ''
        : clampString(rawNote, LIMITS.NOTE_MAX);

    const rawScope = getCell(rawRow, mapping.scope).trim().toLowerCase();
    const resolvedScope: 'mine' | 'together' =
      rawScope.includes('shared') || rawScope.includes('together')
        ? 'together'
        : rawScope.includes('mine') || rawScope.includes('personal')
          ? 'mine'
          : matchedAccount?.scope === 'together'
            ? 'together'
            : defaultScope;

    const rawFeeNum = mapping.fee ? parseCsvNumber(getCell(rawRow, mapping.fee)) : null;
    const feeAbs =
      rawFeeNum !== null && rawFeeNum > 0
        ? clampNumber(Math.round(rawFeeNum * 100) / 100, 0, LIMITS.AMOUNT_MAX)
        : undefined;

    const defaultMerchant =
      resolvedAmt.type === 'transfer'
        ? resolvedAccountName && (matchedToAccount?.name || rawToAccountName)
          ? `Transfer ${resolvedAccountName} → ${matchedToAccount?.name || rawToAccountName}`
          : 'Account Transfer'
        : resolvedAmt.type === 'income'
          ? rawCategory || 'Income Deposit'
          : rawCategory || 'Expense';

    const cleanMerchant = clampString(rawMerchant, LIMITS.MERCHANT_MAX) || defaultMerchant;

    const input: TransactionInput = {
      type: resolvedAmt.type,
      amount: resolvedAmt.amount,
      categoryId: matchedCat.id,
      categoryName: matchedCat.name,
      merchant: cleanMerchant,
      note: noteText,
      date: parsedDate,
      accountId: resolvedAccountId,
      accountName: resolvedAccountName,
      currency: rowCurrency,
      tags: parseTagsCell(getCell(rawRow, mapping.tags)),
      scope: resolvedScope,
      ...(resolvedAmt.isReconciliation ? {isReconciliation: true} : {}),
      ...(resolvedAmt.type === 'expense' && feeAbs ? {fee: feeAbs} : {}),
      ...(resolvedAmt.type === 'transfer'
        ? {
            toAccountId: matchedToAccount?.id,
            toAccountName: matchedToAccount?.name ?? (rawToAccountName || undefined),
            toCurrency: matchedToAccount?.currency ?? rowCurrency,
            ...(feeAbs ? {transferFee: feeAbs} : {}),
          }
        : {}),
    };

    // Count-aware duplicate detection
    let isDuplicate = false;
    const mKey = buildDupKeyMerchant(parsedDate, resolvedAmt.type, resolvedAmt.amount, cleanMerchant);
    const mCount = dupLedger.merchantCounts.get(mKey) ?? 0;
    if (mCount > 0) {
      isDuplicate = true;
      dupLedger.merchantCounts.set(mKey, mCount - 1);
    } else if (!rawMerchant && resolvedAccountName) {
      const aKey = buildDupKeyAccount(
        parsedDate,
        resolvedAmt.type,
        resolvedAmt.amount,
        resolvedAccountName
      );
      const aCount = dupLedger.accountCounts.get(aKey) ?? 0;
      if (aCount > 0) {
        isDuplicate = true;
        dupLedger.accountCounts.set(aKey, aCount - 1);
      }
    }

    if (!minDate || parsedDate < minDate) minDate = parsedDate;
    if (!maxDate || parsedDate > maxDate) maxDate = parsedDate;

    const curBucket = totalsByCurrency[rowCurrency] ?? {income: 0, expense: 0, transfer: 0};
    curBucket[resolvedAmt.type] += resolvedAmt.amount;
    totalsByCurrency[rowCurrency] = curBucket;

    if (isDuplicate) {
      duplicateCount += 1;
      rows.push({
        rowIndex: i,
        sourceLine,
        status: 'duplicate',
        input,
        rawCategoryName: rawCategory || undefined,
        matchedExistingCategory: matchedCat.matchedExisting,
        rawAccountName: rawAccountName || undefined,
        matchedAccountName: matchedAccount?.name,
      });
    } else {
      readyCount += 1;
      rows.push({
        rowIndex: i,
        sourceLine,
        status: 'ready',
        input,
        rawCategoryName: rawCategory || undefined,
        matchedExistingCategory: matchedCat.matchedExisting,
        rawAccountName: rawAccountName || undefined,
        matchedAccountName: matchedAccount?.name,
      });
    }
  }

  return {
    rows,
    readyCount,
    duplicateCount,
    errorCount,
    unmatchedCategories: Array.from(unmatchedSet.values()),
    dateRange: minDate && maxDate ? {min: minDate, max: maxDate} : null,
    totalsByCurrency,
  };
}

/**
 * Generates a small valid sample CSV template aligned with stakd's native columns.
 */
export function buildSampleCsvTemplate(currency: CurrencyCode): string {
  const today = getTodayISO();
  const rows = [
    ['Date', 'Type', 'Merchant', 'Category', 'Account', 'Amount', 'Currency', 'Tags', 'Note'],
    [today, 'expense', 'Specialty Coffee', 'Coffee & Snacks', 'GoTyme Bank', '-185', currency, '#coffee #treat', 'Iced latte'],
    [today, 'expense', 'Landers Groceries', 'Food & Groceries', 'BPI', '-2450.50', currency, '#groceries', 'Weekly pantry run'],
    [today, 'income', 'Client Retainer', 'Salary', 'BPI Payroll', '18500', currency, '#work', 'Milestone invoice'],
  ];
  return '\uFEFF' + rows.map((r) => r.join(',')).join('\r\n');
}

const AUTO_COLORS: CategoryColor[] = [
  'indigo',
  'sage',
  'amber',
  'sky',
  'rose',
  'teal',
  'plum',
  'coral',
  'emerald',
  'violet',
];

function guessIconForCategory(name: string, type: 'expense' | 'income'): CategoryIconKey {
  const lower = name.toLowerCase();
  if (type === 'income' || /salary|payroll|income|bonus/.test(lower)) return 'briefcase';
  if (/coffee|cafe|\btea\b/.test(lower)) return 'coffee';
  if (/food|grocer|dining|restaurant|meal/.test(lower)) return 'utensils';
  if (/grab|uber|\bcar\b|\bgas\b|\bfuel\b|transport|commute|\bbus\b/.test(lower)) return 'car';
  if (/home|rent|bill|electric|water|housing/.test(lower)) return 'home';
  if (/shop|retail|cloth/.test(lower)) return 'shopping-bag';
  if (/health|\bmed\b|\bgym\b|fitness|doctor/.test(lower)) return 'heart';
  if (/travel|flight|hotel/.test(lower)) return 'plane';
  if (/phone|internet|wifi|\bsub|\btv\b|stream/.test(lower)) return 'smartphone';
  if (/\bpet|\bdog\b|\bcat\b/.test(lower)) return 'paw-print';
  return 'layers';
}

/**
 * Builds a BudgetCategory creation payload for an unmatched imported category name.
 */
export function buildAutoCategoryInput(
  name: string,
  type: 'expense' | 'income',
  index: number
): CategoryInput {
  return {
    name: clampString(name, LIMITS.CATEGORY_NAME_MAX) || 'General',
    monthlyLimit: 0,
    color: AUTO_COLORS[index % AUTO_COLORS.length],
    icon: guessIconForCategory(name, type),
    categoryType: type,
  };
}
