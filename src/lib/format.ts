import {
  CURRENCIES,
  LIMITS,
  type Account,
  type BudgetCategory,
  type CreditCard,
  type CurrencyCode,
  type DateFormatPreference,
  type ForexPosition,
  type Goal,
  type Holding,
  type InsurancePolicy,
  type Loan,
  type Pocket,
  type RecurringCadence,
  type RecurringItem,
  type SavingsTarget,
  type SavingsTargetMode,
  type Transaction,
  getHoldingMarketValue,
} from '../types/finance';

export const LOCAL_DATE_FORMAT_KEY = 'stakd_date_format_v1';

export const DATE_FORMAT_OPTIONS: {
  key: DateFormatPreference;
  label: string;
  description: string;
}[] = [
  {key: 'words', label: 'Words', description: 'e.g. Dec 6, 2026'},
  {key: 'dmy', label: 'International (DD/MM/YYYY)', description: 'e.g. 06/12/2026'},
  {key: 'mdy', label: 'US (MM/DD/YYYY)', description: 'e.g. 12/06/2026'},
  {key: 'iso', label: 'ISO (YYYY-MM-DD)', description: 'e.g. 2026-12-06'},
];

function readStoredDateFormat(): DateFormatPreference {
  if (typeof window === 'undefined') return 'words';
  try {
    const raw = window.localStorage.getItem(LOCAL_DATE_FORMAT_KEY);
    if (raw === 'words' || raw === 'dmy' || raw === 'mdy' || raw === 'iso') return raw;
  } catch {
    // ignore storage errors
  }
  return 'words';
}

let activeDateFormat: DateFormatPreference = readStoredDateFormat();

export function getActiveDateFormat(): DateFormatPreference {
  return activeDateFormat;
}

export function setActiveDateFormat(next: DateFormatPreference): void {
  activeDateFormat = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LOCAL_DATE_FORMAT_KEY, next);
    } catch {
      // ignore storage errors
    }
  }
}

export function isValidIsoDate(isoDate: unknown): isoDate is string {
  if (typeof isoDate !== 'string') return false;
  const clean = isoDate.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return false;
  const [y, m, d] = clean.split('-').map(Number);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
  if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const date = new Date(y, m - 1, d);
  return (
    !Number.isNaN(date.getTime()) &&
    date.getFullYear() === y &&
    date.getMonth() === m - 1 &&
    date.getDate() === d
  );
}

export function formatAppDate(
  isoDate: string,
  opts?: {
    format?: DateFormatPreference;
    style?: 'full' | 'short' | 'weekday' | 'today';
  }
): string {
  const clean = typeof isoDate === 'string' ? isoDate.slice(0, 10) : '';
  if (!isValidIsoDate(clean)) return typeof isoDate === 'string' ? isoDate : '';
  const [y, m, d] = clean.split('-').map(Number);

  const fmt = opts?.format ?? activeDateFormat;
  const style = opts?.style ?? 'full';
  const date = new Date(y, m - 1, d);
  if (Number.isNaN(date.getTime())) return isoDate;
  const dd = String(d).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  const yyyy = String(y);

  if (style === 'today') {
    if (fmt === 'words') {
      return new Intl.DateTimeFormat('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      }).format(date);
    }
    const weekday = new Intl.DateTimeFormat('en-US', {weekday: 'long'}).format(date);
    const numeric =
      fmt === 'dmy' ? `${dd}/${mm}/${yyyy}` : fmt === 'mdy' ? `${mm}/${dd}/${yyyy}` : `${yyyy}-${mm}-${dd}`;
    return `${weekday} · ${numeric}`;
  }

  if (style === 'weekday') {
    if (fmt === 'words') {
      return new Intl.DateTimeFormat('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }).format(date);
    }
    const weekday = new Intl.DateTimeFormat('en-US', {weekday: 'short'}).format(date);
    const numeric =
      fmt === 'dmy' ? `${dd}/${mm}/${yyyy}` : fmt === 'mdy' ? `${mm}/${dd}/${yyyy}` : `${yyyy}-${mm}-${dd}`;
    return `${weekday}, ${numeric}`;
  }

  if (style === 'short') {
    if (fmt === 'words') {
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
      }).format(date);
    }
    if (fmt === 'dmy') return `${dd}/${mm}/${yyyy}`;
    if (fmt === 'mdy') return `${mm}/${dd}/${yyyy}`;
    return `${yyyy}-${mm}-${dd}`;
  }

  // style === 'full'
  if (fmt === 'words') {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(date);
  }
  if (fmt === 'dmy') return `${dd}/${mm}/${yyyy}`;
  if (fmt === 'mdy') return `${mm}/${dd}/${yyyy}`;
  return `${yyyy}-${mm}-${dd}`;
}

export function formatCurrency(
  value: number,
  currency: CurrencyCode = 'PHP',
  opts?: {compact?: boolean; compactDecimals?: number; signed?: boolean; masked?: boolean; whole?: boolean}
): string {
  if (opts?.masked) {
    return '••••';
  }
  const safeVal = Number.isFinite(value) ? value : 0;
  const meta = CURRENCIES.find((c) => c.code === currency);
  const zeroDec = Boolean((meta && 'zeroDecimal' in meta && meta.zeroDecimal) || opts?.whole);
  const maxDecimals = zeroDec ? 0 : opts?.compact ? (opts?.compactDecimals ?? 1) : 2;
  const minDecimals = zeroDec ? 0 : opts?.compact ? 0 : 2;

  let formatted: string;
  if (currency === 'USDT') {
    const num = new Intl.NumberFormat('en-US', {
      notation: opts?.compact ? 'compact' : 'standard',
      maximumFractionDigits: maxDecimals,
      minimumFractionDigits: minDecimals,
    }).format(Math.abs(safeVal));
    formatted = `USDT ${num}`;
  } else if (currency === 'PHP') {
    const num = new Intl.NumberFormat('en-US', {
      notation: opts?.compact ? 'compact' : 'standard',
      maximumFractionDigits: maxDecimals,
      minimumFractionDigits: minDecimals,
    }).format(Math.abs(safeVal));
    formatted = `₱${num}`;
  } else {
    try {
      formatted = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency,
        currencyDisplay: 'narrowSymbol',
        notation: opts?.compact ? 'compact' : 'standard',
        maximumFractionDigits: maxDecimals,
        minimumFractionDigits: minDecimals,
      }).format(Math.abs(safeVal));
    } catch {
      const num = new Intl.NumberFormat('en-US', {
        notation: opts?.compact ? 'compact' : 'standard',
        maximumFractionDigits: maxDecimals,
        minimumFractionDigits: minDecimals,
      }).format(Math.abs(safeVal));
      const sym = meta?.symbol?.trim() || currency;
      formatted = `${sym} ${num}`;
    }
  }

  if (safeVal < 0) return `-${formatted}`;
  if (opts?.signed && safeVal > 0) return `+${formatted}`;
  return formatted;
}

/** Formats tight compact labels (e.g. +₱16M, -₱12M, -₱49k) for narrow calendar cells. */
export function formatCalendarCompact(
  value: number,
  currency: CurrencyCode = 'PHP',
  opts?: {signed?: boolean; masked?: boolean}
): string {
  if (opts?.masked) {
    return '•••';
  }
  const safeVal = Number.isFinite(value) ? value : 0;
  const absVal = Math.abs(safeVal);
  const meta = CURRENCIES.find((c) => c.code === currency);
  const zeroDec = Boolean(meta && 'zeroDecimal' in meta && meta.zeroDecimal);
  const maxDecimals = zeroDec
    ? 0
    : absVal > 0 && absVal < 1
      ? 2
      : absVal >= 10_000_000 || (absVal >= 10_000 && absVal < 1_000_000) || absVal < 1_000
        ? 0
        : 1;

  const minDecimals = !zeroDec && absVal > 0 && absVal < 1 ? 2 : 0;

  let formatted: string;
  if (currency === 'USDT') {
    const num = new Intl.NumberFormat('en-US', {
      notation: absVal >= 1_000 ? 'compact' : 'standard',
      maximumFractionDigits: maxDecimals,
      minimumFractionDigits: minDecimals,
    }).format(absVal);
    formatted = `${num}U`;
  } else if (currency === 'PHP') {
    const num = new Intl.NumberFormat('en-US', {
      notation: absVal >= 1_000 ? 'compact' : 'standard',
      maximumFractionDigits: maxDecimals,
      minimumFractionDigits: minDecimals,
    }).format(absVal);
    formatted = `₱${num}`;
  } else {
    try {
      formatted = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency,
        currencyDisplay: 'narrowSymbol',
        notation: absVal >= 1_000 ? 'compact' : 'standard',
        maximumFractionDigits: maxDecimals,
        minimumFractionDigits: minDecimals,
      }).format(absVal);
    } catch {
      const num = new Intl.NumberFormat('en-US', {
        notation: absVal >= 1_000 ? 'compact' : 'standard',
        maximumFractionDigits: maxDecimals,
        minimumFractionDigits: minDecimals,
      }).format(absVal);
      const sym = meta?.symbol?.trim() || currency;
      formatted = `${sym}${num}`;
    }
  }

  if (safeVal < 0) return `-${formatted}`;
  if (opts?.signed && safeVal > 0) return `+${formatted}`;
  return formatted;
}

export function formatPercent(value: number, signed = false): string {
  const safe = Number.isFinite(value) ? value : 0;
  const prefix = signed && safe > 0 ? '+' : '';
  return `${prefix}${safe.toFixed(1)}%`;
}

/** Formats a numeric input string with thousand separators while preserving decimals and optional leading minus. */
export function formatNumericInput(raw: string | number, opts?: {allowNegative?: boolean}): string {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return '';
    return new Intl.NumberFormat('en-US', {maximumFractionDigits: 6}).format(raw);
  }
  const trimmed = raw.replace(/,/g, '').replace(/\s+/g, '');
  if (!trimmed) return '';
  const isNeg = Boolean(opts?.allowNegative && trimmed.startsWith('-'));
  const unsigned = trimmed.replace(/-/g, '');
  const hasDot = unsigned.includes('.');
  const [intRaw, ...fracParts] = unsigned.split('.');
  const intDigits = intRaw.replace(/\D/g, '');
  const fracDigits = fracParts.join('').replace(/\D/g, '');
  if (!intDigits && !hasDot) return isNeg ? '-' : '';
  const formattedInt = intDigits
    ? intDigits.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    : '0';
  return `${isNeg ? '-' : ''}${formattedInt}${hasDot ? `.${fracDigits}` : ''}`;
}

/** Parses a comma-formatted numeric input string into a finite number (or NaN when empty/invalid). */
export function parseNumericInput(raw: string): number {
  const clean = (raw ?? '').replace(/,/g, '').trim();
  if (!clean || clean === '-' || clean === '.') return Number.NaN;
  return parseFloat(clean);
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentTimeHHMM(now = new Date()): string {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatTimeLabel(time?: string, fallbackIso?: string): string {
  let hours: number | null = null;
  let minutes: number | null = null;
  if (time && /^\d{1,2}:\d{2}$/.test(time.trim())) {
    const [h, m] = time.trim().split(':').map(Number);
    if (Number.isFinite(h) && Number.isFinite(m) && h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      hours = h;
      minutes = m;
    }
  } else if (fallbackIso) {
    const parsed = new Date(fallbackIso);
    if (!Number.isNaN(parsed.getTime())) {
      hours = parsed.getHours();
      minutes = parsed.getMinutes();
    }
  }
  if (hours === null || minutes === null) return '';
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const h12 = hours % 12 || 12;
  return `${h12}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y || new Date().getFullYear(), (m || 1) - 1, (d || 1) + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function getCurrentMonthKey(): string {
  return getTodayISO().slice(0, 7);
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const date = new Date(Number(yStr), Number(mStr) - 1 + deltaMonths, 1);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatMonthLabel(monthKey: string, short = false): string {
  if (typeof monthKey !== 'string' || !/^\d{4}-\d{2}$/.test(monthKey)) {
    return typeof monthKey === 'string' ? monthKey : '';
  }
  const [yStr, mStr] = monthKey.split('-');
  const m = Number(mStr);
  if (m < 1 || m > 12) return monthKey;
  const date = new Date(Number(yStr), m - 1, 1);
  if (Number.isNaN(date.getTime())) return monthKey;
  return new Intl.DateTimeFormat('en-US', {
    month: short ? 'short' : 'long',
    year: 'numeric',
  }).format(date);
}

/** Formats YYYY-MM as unambiguous short month + 4-digit year (e.g. "Dec 2026") so it is never misread as a calendar day. */
export function formatShortMonthYear(monthKey: string): string {
  if (typeof monthKey !== 'string' || !/^\d{4}-\d{2}$/.test(monthKey)) {
    return typeof monthKey === 'string' ? monthKey : '';
  }
  const [yStr, mStr] = monthKey.split('-');
  const m = Number(mStr);
  if (m < 1 || m > 12) return monthKey;
  const date = new Date(Number(yStr), m - 1, 1);
  if (Number.isNaN(date.getTime())) return monthKey;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatShortDate(isoDate: string, format?: DateFormatPreference): string {
  return formatAppDate(isoDate, {format, style: 'short'});
}

export function formatLongDate(isoDate: string, format?: DateFormatPreference): string {
  return formatAppDate(isoDate, {format, style: 'full'});
}

export function formatRelativeDate(isoDate: string, format?: DateFormatPreference): string {
  const clean = typeof isoDate === 'string' ? isoDate.slice(0, 10) : '';
  if (!isValidIsoDate(clean)) return typeof isoDate === 'string' ? isoDate : '';
  const [y, m, d] = clean.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  if (Number.isNaN(target.getTime())) return isoDate;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'Today';
  if (diffDays === -1) return 'Yesterday';
  if (diffDays === 1) return 'Tomorrow';
  if (diffDays < 0 && diffDays >= -30) return `${Math.abs(diffDays)}d ago`;
  if (diffDays > 0 && diffDays <= 30) return `In ${diffDays}d`;
  const style = target.getFullYear() !== today.getFullYear() ? 'full' : 'short';
  return formatAppDate(isoDate, {format, style});
}

export function formatDayHeading(isoDate: string, format?: DateFormatPreference): string {
  return formatAppDate(isoDate, {format, style: 'weekday'});
}

export function formatFullTodayLabel(format?: DateFormatPreference): string {
  return formatAppDate(getTodayISO(), {format, style: 'today'});
}

export function advanceDateByCadence(isoDate: string, cadence: RecurringCadence): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const base = new Date(y || new Date().getFullYear(), (m || 1) - 1, d || 1);
  switch (cadence) {
    case 'daily':
      base.setDate(base.getDate() + 1);
      break;
    case 'weekly':
      base.setDate(base.getDate() + 7);
      break;
    case 'biweekly':
      base.setDate(base.getDate() + 14);
      break;
    case 'twice_monthly':
      base.setDate(base.getDate() + 15);
      break;
    case 'monthly':
      base.setMonth(base.getMonth() + 1);
      break;
    case 'quarterly':
      base.setMonth(base.getMonth() + 3);
      break;
    case 'semiannual':
      base.setMonth(base.getMonth() + 6);
      break;
    case 'yearly':
      base.setFullYear(base.getFullYear() + 1);
      break;
  }
  const ny = base.getFullYear();
  const nm = String(base.getMonth() + 1).padStart(2, '0');
  const nd = String(base.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

const SUFFIX_TOKEN_RE = /^(jr|sr|ii|iii|iv|v|phd|md)\.?$/i;
const LETTER_OR_DIGIT_RE = /[\p{L}\p{N}]/u;

function firstGrapheme(word: string): string {
  const IntlWithSegmenter = Intl as typeof Intl & {
    Segmenter?: new (
      locale?: string,
      options?: {granularity: 'grapheme' | 'word' | 'sentence'}
    ) => {segment: (input: string) => Iterable<{segment: string}>};
  };
  if (typeof IntlWithSegmenter.Segmenter === 'function') {
    const segmenter = new IntlWithSegmenter.Segmenter(undefined, {granularity: 'grapheme'});
    for (const seg of segmenter.segment(word)) {
      return seg.segment;
    }
  }
  return Array.from(word)[0] ?? '';
}

export function getInitials(name?: string): string {
  const clean = (name || 'Y').trim();
  if (!clean) return 'Y';

  const parts = clean.split(/\s+/).filter(Boolean);
  while (parts.length > 1 && SUFFIX_TOKEN_RE.test(parts[parts.length - 1])) {
    parts.pop();
  }

  const letterWords = parts.filter((w) => LETTER_OR_DIGIT_RE.test(w));
  if (letterWords.length >= 2) {
    return (
      firstGrapheme(letterWords[0]) + firstGrapheme(letterWords[letterWords.length - 1])
    ).toLocaleUpperCase();
  }
  if (letterWords.length === 1) {
    return firstGrapheme(letterWords[0]).toLocaleUpperCase();
  }
  return firstGrapheme(parts[0] ?? 'Y') || 'Y';
}

/** Collapses repeated internal and outer whitespace for clean user-name display. */
export function collapseWhitespace(value?: string): string {
  return (value ?? '').trim().replace(/\s+/g, ' ');
}

/** Extracts a clean first name, skipping leading emoji or symbol-only tokens. */
export function getFirstName(name?: string, fallback = 'there'): string {
  const words = collapseWhitespace(name).split(' ').filter(Boolean);
  if (words.length === 0) return fallback;
  return words.find((w) => LETTER_OR_DIGIT_RE.test(w)) ?? words[0] ?? fallback;
}

/** Builds a clean possessive short label ("Sam's", "Fox's") from a member name. */
export function formatPossessiveName(name?: string): string {
  const first = getFirstName(name, 'Member');
  return `${first}'s`;
}

/** Formats FX exchange rates cleanly even for tiny ratios such as VND/USD. */
export function formatFxRate(rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) return '0';
  if (rate >= 1) return rate.toFixed(2);
  if (rate >= 0.01) return rate.toFixed(4);
  const decimals = Math.min(8, Math.max(4, -Math.floor(Math.log10(rate)) + 3));
  return rate.toFixed(decimals).replace(/0+$/, '').replace(/\.$/, '');
}

export function getGreeting(now = new Date(), opts?: {isPayday?: boolean}): string {
  if (opts?.isPayday) return 'Payday mode';
  const hour = now.getHours();
  const day = now.getDate();
  if (hour < 5) return 'Late night';
  if (hour < 12) return day % 3 === 0 ? 'Fresh start' : 'Good morning';
  if (hour < 18) return 'Good afternoon';
  if (hour < 22) return 'Good evening';
  return 'Late night';
}

export function getContextualGreeting(
  name: string,
  now = new Date(),
  opts?: {isExactPayday?: boolean; isPaydayTomorrow?: boolean}
): string {
  const safeName = name.trim() || 'there';

  // Strict contextual overrides (payday -> payday tomorrow -> Friday -> weekend)
  if (opts?.isExactPayday) return `Happy payday, ${safeName}`;
  if (opts?.isPaydayTomorrow) return `Payday tomorrow, ${safeName}`;

  const dow = now.getDay(); // 0 = Sun, 5 = Fri, 6 = Sat
  const hour = now.getHours();
  const daySeed = now.getFullYear() * 372 + now.getMonth() * 31 + now.getDate();

  if (dow === 5 && hour >= 7 && hour < 22) {
    return `Happy Friday, ${safeName}`;
  }
  if ((dow === 0 || dow === 6) && hour >= 7 && hour < 22) {
    return `Easy weekend, ${safeName}`;
  }

  // Deterministic time-of-day pools (stable per day & slot — zero reload flicker)
  if (hour >= 5 && hour < 12) {
    const pool = [
      `Good morning, ${safeName}`,
      `Fresh start, ${safeName}`,
      `Morning check-in, ${safeName}`,
    ];
    return pool[daySeed % pool.length];
  }
  if (hour >= 12 && hour < 18) {
    const pool = [
      `Good afternoon, ${safeName}`,
      `Hey ${safeName}`,
      `Midday check-in, ${safeName}`,
    ];
    return pool[(daySeed + 1) % pool.length];
  }
  if (hour >= 18 && hour < 22) {
    const pool = [
      `Good evening, ${safeName}`,
      `Winding down, ${safeName}`,
      `Evening check-in, ${safeName}`,
    ];
    return pool[(daySeed + 2) % pool.length];
  }
  const latePool = [
    `Late night, ${safeName}`,
    `Still up, ${safeName}?`,
    `Quiet night, ${safeName}`,
  ];
  return latePool[(daySeed + 3) % latePool.length];
}

export function formatGlanceableTodaySubline(
  now = new Date(),
  opts?: {daysUntilPayday?: number; isExactPayday?: boolean; isPaydayTomorrow?: boolean}
): string {
  const datePart = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(now);

  if (opts?.isExactPayday) return `${datePart} · Payday today`;
  if (opts?.isPaydayTomorrow) return `${datePart} · Payday tomorrow`;
  if (typeof opts?.daysUntilPayday === 'number' && opts.daysUntilPayday > 0) {
    return `${datePart} · Payday in ${opts.daysUntilPayday}d`;
  }
  return datePart;
}

const AVATAR_PALETTE = [
  'bg-[#E6E2FF] text-[#2B2166] dark:bg-[#2A2644] dark:text-[#DDD8FF]',
  'bg-[#DDE7FF] text-[#223B7A] dark:bg-[#1E2A45] dark:text-[#B9D0FF]',
  'bg-[#E2E4EC] text-[#353746] dark:bg-[#25262E] dark:text-[#D8DAE6]',
  'bg-[#F3DFEA] text-[#6B2D52] dark:bg-[#35202E] dark:text-[#F0BBD8]',
  'bg-[#D8F0EA] text-[#1A5A4E] dark:bg-[#18332E] dark:text-[#9BE3D2]',
  'bg-[#EBE5FA] text-[#453478] dark:bg-[#2A2242] dark:text-[#D9CEFA]',
];

export function getAvatarColorClass(seed?: string): string {
  const key = (seed || 'member').trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

export function clampString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value * 1000000) / 1000000));
}

export function makeSafeDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 14);
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'doc';
  return `${cleanPrefix}_${rand}`.slice(0, LIMITS.ID_MAX);
}

export function makeInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const len = 10;
  let out = '';
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const bytes = new Uint8Array(len);
    globalThis.crypto.getRandomValues(bytes);
    for (let i = 0; i < len; i++) {
      out += chars[bytes[i] % chars.length];
    }
    return out;
  }
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], {type: mime});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Delay revocation so iOS Safari / standalone PWA finishes consuming the blob URL
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function escapeCsvCell(val: string | number): string {
  const raw = String(val ?? '');
  const safe = typeof val === 'string' && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function buildTransactionsCsvRows(
  transactions: Transaction[],
  currency: CurrencyCode,
  dateFormat?: DateFormatPreference
): (string | number)[][] {
  const header = [
    'Date',
    'Time',
    'Scope',
    'Type',
    'Merchant',
    'Category',
    'Account',
    'To Account',
    'Amount',
    'Fee',
    'Cashback',
    'Currency',
    'Tags',
    'Logged By',
    'Note',
  ];
  const rows = transactions.map((t) => [
    formatAppDate(t.date, {format: dateFormat, style: 'full'}),
    t.time || '',
    t.scope === 'together' ? 'Shared Space' : 'Mine',
    t.isReconciliation ? 'adjustment' : t.type,
    t.merchant,
    t.categoryName,
    t.accountName || '',
    t.toAccountName || '',
    t.type === 'expense' ? -t.amount : t.amount,
    t.type === 'expense'
      ? t.fee && t.fee > 0
        ? t.fee
        : ''
      : t.type === 'transfer'
        ? t.transferFee && t.transferFee > 0
          ? t.transferFee
          : ''
        : '',
    t.type === 'expense' && t.cashback && t.cashback > 0 ? t.cashback : '',
    t.currency || currency,
    (t.tags || []).map((tag) => `#${tag}`).join(' '),
    t.loggedByName || '',
    t.note,
  ]);
  return [header, ...rows];
}

function buildPortfolioCsvRows(
  holdings: Holding[],
  currency: CurrencyCode
): (string | number)[][] {
  const header = [
    'Asset Class',
    'Name',
    'Symbol',
    'Institution',
    'Quantity',
    'Unit Price / Value',
    'Market Value',
    'Cost Basis',
    'APR %',
    'Currency',
    'Note',
  ];
  const rows = holdings.map((h) => [
    h.assetClass,
    h.name,
    h.symbol,
    h.institution,
    h.quantity,
    h.unitPrice,
    getHoldingMarketValue(h),
    h.costBasis,
    h.apr,
    h.currency || currency,
    h.note,
  ]);
  return [header, ...rows];
}

export interface CsvExportProgress {
  percent: number;
  stage: string;
}

function waitTick(ms = 110): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function serializeCsvRowsChunked(
  rows: (string | number)[][],
  onProgress: ((p: CsvExportProgress) => void) | undefined,
  stage: string,
  startPercent: number,
  endPercent: number
): Promise<string[]> {
  const CHUNK_SIZE = 250;
  const total = Math.max(rows.length, 1);
  const lines: string[] = [];

  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const end = Math.min(i + CHUNK_SIZE, rows.length);
    for (let j = i; j < end; j++) {
      lines.push(rows[j].map(escapeCsvCell).join(','));
    }
    const ratio = end / total;
    const percent = Math.round(startPercent + (endPercent - startPercent) * ratio);
    onProgress?.({percent, stage});
    if (end < rows.length) {
      await waitTick(16);
    }
  }

  return lines;
}

export async function exportTransactionsCsvAsync(
  transactions: Transaction[],
  currency: CurrencyCode,
  onProgress?: (progress: CsvExportProgress) => void,
  dateFormat?: DateFormatPreference
): Promise<void> {
  onProgress?.({percent: 15, stage: 'Preparing transactions…'});
  await waitTick(110);

  const txRows = buildTransactionsCsvRows(transactions, currency, dateFormat);
  const lines = await serializeCsvRowsChunked(
    txRows,
    onProgress,
    'Formatting transactions…',
    25,
    85
  );
  await waitTick(120);

  onProgress?.({percent: 95, stage: 'Building CSV file…'});
  await waitTick(90);

  const csv = '\uFEFF' + lines.join('\r\n');
  triggerDownload(`stakd-transactions-${getTodayISO()}.csv`, csv, 'text/csv;charset=utf-8;');
  onProgress?.({percent: 100, stage: 'CSV ready, download started'});
}

export async function exportPortfolioCsvAsync(
  holdings: Holding[],
  currency: CurrencyCode,
  onProgress?: (progress: CsvExportProgress) => void
): Promise<void> {
  onProgress?.({percent: 15, stage: 'Preparing portfolio holdings…'});
  await waitTick(110);

  const holdingRows = buildPortfolioCsvRows(holdings, currency);
  const lines = await serializeCsvRowsChunked(
    holdingRows,
    onProgress,
    'Formatting portfolio holdings…',
    25,
    85
  );
  await waitTick(120);

  onProgress?.({percent: 95, stage: 'Building CSV file…'});
  await waitTick(90);

  const csv = '\uFEFF' + lines.join('\r\n');
  triggerDownload(`stakd-portfolio-${getTodayISO()}.csv`, csv, 'text/csv;charset=utf-8;');
  onProgress?.({percent: 100, stage: 'CSV ready, download started'});
}

export async function exportCombinedDataCsvAsync(
  transactions: Transaction[],
  holdings: Holding[],
  currency: CurrencyCode,
  onProgress?: (progress: CsvExportProgress) => void,
  dateFormat?: DateFormatPreference
): Promise<void> {
  onProgress?.({percent: 12, stage: 'Preparing workspace data…'});
  await waitTick(110);

  const txRows: (string | number)[][] = [
    ['TRANSACTIONS'],
    ...buildTransactionsCsvRows(transactions, currency, dateFormat),
  ];
  const txLines = await serializeCsvRowsChunked(
    txRows,
    onProgress,
    'Formatting transactions…',
    20,
    55
  );
  await waitTick(120);

  const holdingRows: (string | number)[][] = [
    [],
    ['PORTFOLIO HOLDINGS'],
    ...buildPortfolioCsvRows(holdings, currency),
  ];
  const holdingLines = await serializeCsvRowsChunked(
    holdingRows,
    onProgress,
    'Formatting portfolio holdings…',
    60,
    88
  );
  await waitTick(120);

  onProgress?.({percent: 96, stage: 'Building CSV file…'});
  await waitTick(90);

  const csv = '\uFEFF' + [...txLines, ...holdingLines].join('\r\n');
  triggerDownload(`stakd-export-${getTodayISO()}.csv`, csv, 'text/csv;charset=utf-8;');
  onProgress?.({percent: 100, stage: 'CSV ready, download started'});
}

export function exportFullBackupJson(data: {
  currency: CurrencyCode;
  accounts?: Account[];
  pockets?: Pocket[];
  categories: BudgetCategory[];
  transactions: Transaction[];
  recurringItems?: RecurringItem[];
  goals?: Goal[];
  holdings: Holding[];
  creditCards?: CreditCard[];
  loans?: Loan[];
  insurancePolicies?: InsurancePolicy[];
  forexPositions?: ForexPosition[];
  defaultSavingsTarget?: {mode: SavingsTargetMode; value: number} | null;
  savingsTargets?: SavingsTarget[];
}) {
  const strip = <T extends {createdAt?: unknown; updatedAt?: unknown}>(arr?: T[]) =>
    (arr ?? []).map(({createdAt: _c, updatedAt: _u, ...rest}) => rest);

  const payload = {
    exportedAt: new Date().toISOString(),
    app: 'stakd',
    currency: data.currency,
    defaultSavingsTarget: data.defaultSavingsTarget ?? null,
    accounts: strip(data.accounts),
    pockets: strip(data.pockets),
    budgetCategories: strip(data.categories),
    savingsTargets: strip(data.savingsTargets),
    transactions: strip(data.transactions),
    recurringItems: strip(data.recurringItems),
    goals: strip(data.goals),
    holdings: strip(data.holdings),
    creditCards: strip(data.creditCards),
    loans: strip(data.loans),
    insurancePolicies: strip(data.insurancePolicies),
    forexPositions: strip(data.forexPositions),
  };
  triggerDownload(
    `stakd-backup-${getTodayISO()}.json`,
    JSON.stringify(payload, null, 2),
    'application/json'
  );
}
