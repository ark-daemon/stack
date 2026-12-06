import {CURRENCIES, type CurrencyCode} from '../types/finance';

export interface CurrencyPickerItem {
  code: CurrencyCode;
  name: string;
  symbol: string;
  displaySymbol: string;
  flag: string;
  aliases: string;
  searchText: string;
}

export const QUICK_PICK_CURRENCIES: CurrencyCode[] = [
  'PHP',
  'USD',
  'JPY',
  'THB',
  'SGD',
  'EUR',
  'KRW',
];

const RECENT_CURRENCIES_STORAGE_KEY = 'stakd_recent_currencies_v1';

const SPECIAL_FLAGS: Partial<Record<CurrencyCode, string>> = {
  EUR: '🇪🇺',
  USD: '🇺🇸',
  GBP: '🇬🇧',
  AUD: '🇦🇺',
  CAD: '🇨🇦',
  NZD: '🇳🇿',
  CHF: '🇨🇭',
  PHP: '🇵🇭',
  THB: '🇹🇭',
  JPY: '🇯🇵',
  KRW: '🇰🇷',
  SGD: '🇸🇬',
  HKD: '🇭🇰',
  TWD: '🇹🇼',
  VND: '🇻🇳',
  MYR: '🇲🇾',
  IDR: '🇮🇩',
  CNY: '🇨🇳',
  INR: '🇮🇳',
  AED: '🇦🇪',
  SAR: '🇸🇦',
  USDT: '🪙',
  XAF: '🌍',
  XOF: '🌍',
  XCD: '🏝️',
  XPF: '🇵🇫',
  ANG: '🇨🇼',
  TVD: '🇹🇻',
  KID: '🇰🇮',
  FOK: '🇫🇴',
  IMP: '🇮🇲',
  GGP: '🇬🇬',
  JEP: '🇯🇪',
};

const DISPLAY_SYMBOL_OVERRIDES: Partial<Record<CurrencyCode, string>> = {
  CAD: 'C$',
  AED: 'د.إ',
  SAR: '﷼',
  USDT: '₮',
};

const CURRENCY_ALIASES: Partial<Record<CurrencyCode, string>> = {
  PHP: 'philippines philippine filipino ph pinoy peso pesos manila',
  USD: 'united states usa america american us dollar dollars bucks usd',
  THB: 'thailand thai bangkok baht bhat thb',
  JPY: 'japan japanese tokyo osaka kyoto yen jpy',
  KRW: 'south korea korean seoul won krw',
  SGD: 'singapore singaporean sg dollar sgd',
  EUR: 'europe european union eurozone euro euros france germany italy spain netherlands eur',
  GBP: 'united kingdom uk britain british england london scotland pound pounds sterling quid gbp',
  HKD: 'hong kong hk dollar hkd',
  TWD: 'taiwan taiwanese taipei new taiwan dollar nt twd',
  VND: 'vietnam vietnamese hanoi saigon ho chi minh dong vnd',
  MYR: 'malaysia malaysian kuala lumpur ringgit rm myr',
  IDR: 'indonesia indonesian bali jakarta rupiah rp idr',
  AUD: 'australia australian aussie sydney melbourne dollar aud',
  CAD: 'canada canadian toronto vancouver loonie dollar cad',
  CNY: 'china chinese beijing shanghai yuan renminbi rmb cny',
  CHF: 'switzerland swiss zurich geneva franc chf',
  INR: 'india indian delhi mumbai rupee rupees inr',
  AED: 'uae united arab emirates dubai abu dhabi dirham aed',
  SAR: 'saudi arabia riyadh jeddah riyal sar',
  NZD: 'new zealand kiwi auckland dollar nzd',
  BRL: 'brazil brazilian real reais brl',
  MXN: 'mexico mexican peso mxn',
  ZAR: 'south africa african rand zar',
  USDT: 'tether crypto stablecoin dollar usdt',
  QAR: 'qatar doha riyal qar',
  KWD: 'kuwait kuwaiti dinar kwd',
  BHD: 'bahrain bahraini dinar bhd',
  OMR: 'oman omani rial omr',
  TRY: 'turkey turkish istanbul lira try',
  PLN: 'poland polish zloty pln',
  SEK: 'sweden swedish krona sek',
  NOK: 'norway norwegian krone nok',
  DKK: 'denmark danish krone dkk',
  CZK: 'czech republic prague koruna czk',
  HUF: 'hungary hungarian budapest forint huf',
  ILS: 'israel israeli shekel ils',
  EGP: 'egypt egyptian cairo pound egp',
  PKR: 'pakistan pakistani rupee pkr',
  BDT: 'bangladesh bangladeshi taka bdt',
  LKR: 'sri lanka rupee lkr',
  MMK: 'myanmar burma kyat mmk',
  KHR: 'cambodia cambodian riel khr',
  LAK: 'laos laotian kip lak',
  BND: 'brunei dollar bnd',
  MOP: 'macau macanese pataca mop',
  ARS: 'argentina argentine peso ars',
  CLP: 'chile chilean peso clp',
  COP: 'colombia colombian peso cop',
  PEN: 'peru peruvian sol pen',
  RUB: 'russia russian ruble rub',
  UAH: 'ukraine ukrainian hryvnia uah',
  NGN: 'nigeria nigerian naira ngn',
  KES: 'kenya kenyan shilling kes',
};

function isoCountryToFlag(countryCode: string): string {
  const upper = countryCode.toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return '🌐';
  const base = 0x1f1e6;
  return String.fromCodePoint(
    base + (upper.charCodeAt(0) - 65),
    base + (upper.charCodeAt(1) - 65)
  );
}

export function getCurrencyFlag(code: CurrencyCode): string {
  const special = SPECIAL_FLAGS[code];
  if (special) return special;
  return isoCountryToFlag(code.slice(0, 2));
}

export const CURRENCY_PICKER_ITEMS: CurrencyPickerItem[] = CURRENCIES.map((c) => {
  const flag = getCurrencyFlag(c.code);
  const displaySymbol = (DISPLAY_SYMBOL_OVERRIDES[c.code] ?? c.symbol).trim();
  const aliases = CURRENCY_ALIASES[c.code] ?? '';
  const searchText = `${c.code} ${c.label} ${c.symbol} ${displaySymbol} ${aliases}`.toLowerCase();
  return {
    code: c.code,
    name: c.label,
    symbol: c.symbol.trim(),
    displaySymbol,
    flag,
    aliases,
    searchText,
  };
});

const CURRENCY_PICKER_MAP = new Map<CurrencyCode, CurrencyPickerItem>(
  CURRENCY_PICKER_ITEMS.map((item) => [item.code, item])
);

export function getCurrencyPickerItem(code: CurrencyCode): CurrencyPickerItem {
  return (
    CURRENCY_PICKER_MAP.get(code) ?? {
      code,
      name: code,
      symbol: code,
      displaySymbol: code,
      flag: getCurrencyFlag(code),
      aliases: '',
      searchText: code.toLowerCase(),
    }
  );
}

/**
 * Synchronous multi-field search across ISO code, full name, country/demonym aliases, and symbols.
 */
export function searchCurrencies(query: string): CurrencyPickerItem[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return CURRENCY_PICKER_ITEMS;

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const matches: {item: CurrencyPickerItem; rank: number; order: number}[] = [];

  for (let i = 0; i < CURRENCY_PICKER_ITEMS.length; i += 1) {
    const item = CURRENCY_PICKER_ITEMS[i];
    const allMatch = tokens.every((tok) => item.searchText.includes(tok));
    if (!allMatch) continue;

    const codeLower = item.code.toLowerCase();
    const nameLower = item.name.toLowerCase();
    const symLower = item.symbol.toLowerCase();
    const dispSymLower = item.displaySymbol.toLowerCase();

    let rank = 5;
    if (codeLower === trimmed || symLower === trimmed || dispSymLower === trimmed) {
      rank = 0;
    } else if (codeLower.startsWith(trimmed)) {
      rank = 1;
    } else if (
      nameLower.startsWith(trimmed) ||
      item.aliases.split(/\s+/).some((a) => a === trimmed)
    ) {
      rank = 2;
    } else if (
      nameLower.split(/\s+/).some((w) => w.startsWith(trimmed)) ||
      item.aliases.split(/\s+/).some((a) => a.startsWith(trimmed))
    ) {
      rank = 3;
    } else if (symLower.includes(trimmed) || dispSymLower.includes(trimmed)) {
      rank = 4;
    }

    matches.push({item, rank, order: i});
  }

  matches.sort((a, b) => a.rank - b.rank || a.order - b.order);
  return matches.map((m) => m.item);
}

export function getRecentCurrencies(): CurrencyCode[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_CURRENCIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (code): code is CurrencyCode => typeof code === 'string' && CURRENCY_PICKER_MAP.has(code as CurrencyCode)
    );
  } catch {
    return [];
  }
}

export function recordRecentCurrency(code: CurrencyCode): CurrencyCode[] {
  if (typeof window === 'undefined') return [];
  try {
    const existing = getRecentCurrencies().filter((c) => c !== code);
    const next = [code, ...existing].slice(0, 6);
    window.localStorage.setItem(RECENT_CURRENCIES_STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

export function buildQuickPickCurrencies(
  recent: CurrencyCode[],
  current?: CurrencyCode
): CurrencyCode[] {
  const ordered: CurrencyCode[] = [];
  const push = (c: CurrencyCode) => {
    if (!ordered.includes(c) && CURRENCY_PICKER_MAP.has(c)) {
      ordered.push(c);
    }
  };
  if (current) push(current);
  for (const c of recent) push(c);
  for (const c of QUICK_PICK_CURRENCIES) push(c);
  return ordered.slice(0, 10);
}
