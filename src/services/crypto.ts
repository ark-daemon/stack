import { db } from '../db';
import { convertCurrency } from './fx';

const CRYPTO_CACHE_KEY = 'stack_crypto_prices_v1';
const CRYPTO_TTL_MS = 5 * 60 * 1000; // 5 minutes

interface CachedTickerMap {
  timestamp: number;
  prices: Record<string, number>;
}

export async function fetchBinancePriceUsd(symbol: string): Promise<number | null> {
  const clean = symbol.trim().toUpperCase();
  if (clean === 'USDT' || clean === 'USDC') return 1.0;

  try {
    const res = await fetch(
      `https://api.binance.com/api/v3/ticker/price?symbol=${encodeURIComponent(clean)}USDT`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const price = parseFloat(data?.price);
    return Number.isFinite(price) && price > 0 ? price : null;
  } catch {
    return null;
  }
}

export async function refreshCryptoPortfolioPrices(
  forceRefresh = false
): Promise<{ updatedCount: number; totalUsd: number }> {
  const holdings = await db.cryptoHoldings.toArray();
  if (holdings.length === 0) {
    await syncCryptoAccountTotal();
    return { updatedCount: 0, totalUsd: 0 };
  }

  let cachedPrices: Record<string, number> = {};
  let isCacheFresh = false;

  try {
    const raw = localStorage.getItem(CRYPTO_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CachedTickerMap;
      cachedPrices = parsed.prices || {};
      if (!forceRefresh && Date.now() - parsed.timestamp < CRYPTO_TTL_MS) {
        isCacheFresh = true;
      }
    }
  } catch {
    // Ignore cache parse error
  }

  let updatedCount = 0;
  const nowIso = new Date().toISOString();

  await Promise.all(
    holdings.map(async (item) => {
      const sym = item.symbol.toUpperCase();
      let livePrice: number | null = isCacheFresh ? cachedPrices[sym] ?? null : null;

      if (livePrice === null) {
        livePrice = await fetchBinancePriceUsd(sym);
      }

      if (livePrice !== null && livePrice > 0) {
        cachedPrices[sym] = livePrice;
        updatedCount += 1;
        await db.cryptoHoldings.update(item.id, {
          lastPriceUsd: livePrice,
          updatedAt: nowIso,
        });
      }
    })
  );

  try {
    localStorage.setItem(
      CRYPTO_CACHE_KEY,
      JSON.stringify({ timestamp: Date.now(), prices: cachedPrices })
    );
  } catch {
    // Ignore storage quota issues
  }

  const totalUsd = await syncCryptoAccountTotal();
  return { updatedCount, totalUsd };
}

export async function syncCryptoAccountTotal(): Promise<number> {
  const holdings = await db.cryptoHoldings.toArray();
  const totalUsd = holdings.reduce(
    (sum, h) => sum + h.amount * (h.lastPriceUsd || 0),
    0
  );
  const rounded = Math.round(totalUsd * 100) / 100;

  const cryptoAccount = await db.accounts.get('crypto');
  if (cryptoAccount && cryptoAccount.autoCalculateFromHoldings !== false) {
    await db.accounts.update('crypto', { balance: rounded });
  }
  return rounded;
}

export async function syncStockAccountTotal(usdToPhp: number): Promise<number> {
  const holdings = await db.stockHoldings.toArray();
  const totalPhp = holdings.reduce((sum, s) => {
    const rawVal = s.shares * s.currentPrice;
    const valPhp =
      s.currency === 'USD'
        ? convertCurrency(rawVal, 'USD', 'PHP', usdToPhp)
        : rawVal;
    return sum + valPhp;
  }, 0);
  const rounded = Math.round(totalPhp * 100) / 100;

  const stockAccount = await db.accounts.get('stocks');
  if (stockAccount && stockAccount.autoCalculateFromHoldings !== false) {
    await db.accounts.update('stocks', { balance: rounded });
  }
  return rounded;
}
