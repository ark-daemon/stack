import {useEffect, useRef, useState} from 'react';
import type {CurrencyCode} from '../types/finance';

export type FxRatesMap = Record<string, number>;

// Fallback USD-base exchange rates for instant offline rendering across major global currencies
export const FALLBACK_USD_RATES: FxRatesMap = {
  USD: 1,
  USDT: 1,
  PHP: 58.4,
  SGD: 1.34,
  JPY: 154.2,
  EUR: 0.92,
  GBP: 0.79,
  KRW: 1390,
  THB: 34.8,
  VND: 25350,
  MYR: 4.44,
  HKD: 7.78,
  TWD: 32.4,
  AUD: 1.54,
  CAD: 1.39,
  CNY: 7.23,
  IDR: 15850,
  INR: 84.4,
  AED: 3.6725,
  SAR: 3.75,
  CHF: 0.88,
  NZD: 1.69,
  BRL: 5.78,
  MXN: 20.3,
  ZAR: 18.1,
  SEK: 10.85,
  NOK: 11.02,
  DKK: 6.86,
  PLN: 4.05,
  CZK: 23.3,
  HUF: 382,
  TRY: 34.4,
  ILS: 3.73,
  QAR: 3.64,
  KWD: 0.307,
  BHD: 0.376,
  OMR: 0.385,
  PKR: 277.8,
  BDT: 119.5,
  LKR: 292.5,
  NPR: 135.0,
  CLP: 970,
  COP: 4410,
  PEN: 3.78,
  ARS: 1002,
  EGP: 49.3,
  NGN: 1660,
  KES: 129,
  MAD: 9.95,
  UAH: 41.3,
  RON: 4.58,
};

const FX_CACHE_KEY = 'stakd_fx_rates_v2';
const FX_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

let inFlightFxFetch: Promise<{rates: FxRatesMap; fetchedAt: number} | null> | null = null;

function fetchLatestFxDeduped(): Promise<{rates: FxRatesMap; fetchedAt: number} | null> {
  if (inFlightFxFetch) return inFlightFxFetch;

  inFlightFxFetch = (async () => {
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/USD');
      if (!res.ok) return null;
      const json = (await res.json()) as {rates?: Record<string, number>};
      if (!json?.rates) return null;

      const next: FxRatesMap = {...FALLBACK_USD_RATES, USDT: 1};
      for (const [code, val] of Object.entries(json.rates)) {
        if (/^[A-Z]{3}$/.test(code) && typeof val === 'number' && Number.isFinite(val) && val > 0) {
          next[code] = val;
        }
      }
      next.USDT = 1;

      const now = Date.now();
      try {
        window.localStorage.setItem(FX_CACHE_KEY, JSON.stringify({rates: next, fetchedAt: now}));
      } catch {
        // ignore quota errors
      }
      return {rates: next, fetchedAt: now};
    } catch {
      return null;
    } finally {
      inFlightFxFetch = null;
    }
  })();

  return inFlightFxFetch;
}

interface CachedFx {
  rates: FxRatesMap;
  fetchedAt: number;
}

function readCachedFx(): CachedFx | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(FX_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedFx;
    if (parsed && parsed.rates && typeof parsed.fetchedAt === 'number') {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

export function getPairRate(
  from: CurrencyCode,
  to: CurrencyCode,
  usdRates: FxRatesMap
): number {
  if (from === to) return 1;
  const fromPerUsd = usdRates[from] || FALLBACK_USD_RATES[from] || 1;
  const toPerUsd = usdRates[to] || FALLBACK_USD_RATES[to] || 1;
  return toPerUsd / fromPerUsd;
}

export function convertAmount(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  usdRates: FxRatesMap
): number {
  if (!Number.isFinite(amount)) return 0;
  if (from === to) return amount;
  return amount * getPairRate(from, to, usdRates);
}

export interface UseLiveFxRatesOptions {
  enabled?: boolean;
}

interface FxState {
  rates: FxRatesMap;
  updatedAt: number | null;
  isLive: boolean;
}

export function useLiveFxRates(options?: UseLiveFxRatesOptions) {
  const enabled = options?.enabled ?? true;
  const [fx, setFx] = useState<FxState>(() => {
    const cached = typeof window === 'undefined' ? null : readCachedFx();
    return {
      rates: cached?.rates ? {...FALLBACK_USD_RATES, ...cached.rates} : FALLBACK_USD_RATES,
      updatedAt: cached?.fetchedAt ?? null,
      isLive: Boolean(cached),
    };
  });
  const updatedAtRef = useRef<number | null>(fx.updatedAt);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    if (updatedAtRef.current !== null && Date.now() - updatedAtRef.current < FX_TTL_MS) {
      return;
    }

    let cancelled = false;

    async function fetchRates() {
      const result = await fetchLatestFxDeduped();
      if (!result || cancelled) return;
      updatedAtRef.current = result.fetchedAt;
      setFx({
        rates: result.rates,
        updatedAt: result.fetchedAt,
        isLive: true,
      });
    }

    fetchRates();
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return {
    rates: fx.rates,
    usdToPhp: getPairRate('USD', 'PHP', fx.rates),
    updatedAt: fx.updatedAt,
    isLive: fx.isLive,
  };
}
