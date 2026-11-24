import { db, type CurrencyCode } from '../db';

const FX_CACHE_KEY = 'stack_fx_usd_php_v1';
const FX_RATES_CACHE_KEY = 'stack_fx_rates_map_v1';
const FX_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const FALLBACK_USD_PHP = 57.85;

// Approximate USD-based fallback rates so travel/foreign currencies parse offline
const FALLBACK_USD_RATES: Record<string, number> = {
  USD: 1,
  USDT: 1,
  PHP: 57.85,
  SGD: 1.34,
  VND: 25400,
  JPY: 154,
  KRW: 1395,
  THB: 34.5,
  EUR: 0.94,
  GBP: 0.79,
  MYR: 4.46,
  HKD: 7.78,
  TWD: 32.4,
  AUD: 1.54,
  CAD: 1.4,
  CNY: 7.23,
  IDR: 15850,
};

export interface FxRateSnapshot {
  usdToPhp: number;
  updatedAt: string;
  source: 'live' | 'cache' | 'fallback';
}

export function getCachedFxRateSync(): FxRateSnapshot {
  try {
    const raw = localStorage.getItem(FX_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FxRateSnapshot & { timestamp: number };
      if (parsed && typeof parsed.usdToPhp === 'number') {
        return {
          usdToPhp: parsed.usdToPhp,
          updatedAt: parsed.updatedAt,
          source: 'cache',
        };
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return {
    usdToPhp: FALLBACK_USD_PHP,
    updatedAt: new Date().toISOString(),
    source: 'fallback',
  };
}

export async function fetchUsdPhpRate(forceRefresh = false): Promise<FxRateSnapshot> {
  try {
    const raw = localStorage.getItem(FX_CACHE_KEY);
    if (!forceRefresh && raw) {
      const cached = JSON.parse(raw) as FxRateSnapshot & { timestamp: number };
      if (cached && Date.now() - cached.timestamp < FX_TTL_MS) {
        return {
          usdToPhp: cached.usdToPhp,
          updatedAt: cached.updatedAt,
          source: 'cache',
        };
      }
    }
  } catch {
    // Continue to network fetch
  }

  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const phpRate = data?.rates?.PHP;

    if (typeof phpRate === 'number' && phpRate > 1) {
      const snapshot: FxRateSnapshot = {
        usdToPhp: Math.round(phpRate * 10000) / 10000,
        updatedAt: new Date().toISOString(),
        source: 'live',
      };
      localStorage.setItem(
        FX_CACHE_KEY,
        JSON.stringify({ ...snapshot, timestamp: Date.now() })
      );
      if (data?.rates && typeof data.rates === 'object') {
        localStorage.setItem(FX_RATES_CACHE_KEY, JSON.stringify(data.rates));
      }
      await db.settings.put({ key: FX_CACHE_KEY, value: snapshot });
      return snapshot;
    }
  } catch {
    // Offline or API unreachable: fall back to IndexedDB or localStorage
    try {
      const stored = await db.settings.get(FX_CACHE_KEY);
      if (stored?.value?.usdToPhp) {
        return {
          usdToPhp: stored.value.usdToPhp,
          updatedAt: stored.value.updatedAt,
          source: 'cache',
        };
      }
    } catch {
      // Ignore
    }
  }

  return getCachedFxRateSync();
}

export function convertCurrency(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  usdToPhp?: number
): number {
  const fromIso = (from || 'PHP').trim().toUpperCase();
  const toIso = (to || 'PHP').trim().toUpperCase();
  if (fromIso === toIso) return amount;
  if (
    (fromIso === 'USD' || fromIso === 'USDT') &&
    (toIso === 'USD' || toIso === 'USDT')
  ) {
    return amount;
  }

  const rates = getCachedCurrencyRates();
  const effectivePhpRate =
    usdToPhp === undefined
      ? rates.PHP || getCachedFxRateSync().usdToPhp || FALLBACK_USD_PHP
      : usdToPhp > 0
        ? usdToPhp
        : FALLBACK_USD_PHP;

  const fromRate =
    fromIso === 'PHP'
      ? effectivePhpRate
      : fromIso === 'USDT' || fromIso === 'USD'
        ? 1
        : rates[fromIso];
  const toRate =
    toIso === 'PHP'
      ? effectivePhpRate
      : toIso === 'USDT' || toIso === 'USD'
        ? 1
        : rates[toIso];

  if (!fromRate || fromRate <= 0 || !toRate || toRate <= 0) {
    return amount;
  }

  // Normalize to USD first (USD and USDT treated at 1:1 parity)
  const amountInUsd = amount / fromRate;
  return amountInUsd * toRate;
}

export function getCachedCurrencyRates(): Record<string, number> {
  try {
    const raw = localStorage.getItem(FX_RATES_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, number>;
      if (parsed && typeof parsed.PHP === 'number') {
        return { ...FALLBACK_USD_RATES, ...parsed };
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return FALLBACK_USD_RATES;
}

/**
 * Converts any ISO currency code (e.g. VND, SGD, JPY, USD, PHP) into any target currency
 * using live cached USD rates with sensible offline fallbacks.
 */
export function convertIsoCurrencyToAccount(
  amount: number,
  fromIso: string,
  toCurrency: CurrencyCode,
  usdToPhpOverride?: number
): number {
  const iso = fromIso.trim().toUpperCase();
  const target = (toCurrency || 'PHP').trim().toUpperCase();
  if (iso === target) return amount;
  if (
    (iso === 'USD' || iso === 'USDT') &&
    (target === 'USD' || target === 'USDT')
  ) {
    return amount;
  }

  const rates = getCachedCurrencyRates();
  const phpRate =
    usdToPhpOverride && usdToPhpOverride > 1
      ? usdToPhpOverride
      : rates.PHP || getCachedFxRateSync().usdToPhp;

  const fromRate = iso === 'PHP' ? phpRate : iso === 'USDT' || iso === 'USD' ? 1 : rates[iso];
  const toRate = target === 'PHP' ? phpRate : target === 'USDT' || target === 'USD' ? 1 : rates[target];
  if (!fromRate || fromRate <= 0 || !toRate || toRate <= 0) return amount;

  const converted = (amount / fromRate) * toRate;
  const zeroDecimals = target === 'JPY' || target === 'KRW' || target === 'VND' || target === 'IDR';
  return zeroDecimals ? Math.round(converted) : Math.round(converted * 100) / 100;
}
