import { db, type CurrencyCode } from '../db';

const FX_CACHE_KEY = 'stack_fx_usd_php_v1';
const FX_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const FALLBACK_USD_PHP = 57.85;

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
  usdToPhp: number = FALLBACK_USD_PHP
): number {
  if (from === to) return amount;
  const safeRate = usdToPhp > 0 ? usdToPhp : FALLBACK_USD_PHP;

  // Normalize to USD first (USD and USDT treated at 1:1 parity)
  const amountInUsd = from === 'PHP' ? amount / safeRate : amount;

  // Convert from USD to target
  if (to === 'PHP') {
    return amountInUsd * safeRate;
  }
  return amountInUsd;
}
