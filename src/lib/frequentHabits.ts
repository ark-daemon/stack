import {formatCurrency, getTodayISO} from './format';
import type {CurrencyCode, RoutinePreset, Transaction, TransactionType} from '../types/finance';

export interface FrequentHabitChip {
  id: string;
  text: string;
  label: string;
  toLabel?: string;
  merchant: string;
  amount: number;
  currency: CurrencyCode;
  categoryId?: string;
  accountId?: string;
  toAccountId?: string;
  count: number;
  latestDate: string;
  score: number;
}

function normalizeHabitKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function daysBetweenISO(olderISO: string, newerISO: string): number {
  const older = Date.parse(`${olderISO}T00:00:00Z`);
  const newer = Date.parse(`${newerISO}T00:00:00Z`);
  if (!Number.isFinite(older) || !Number.isFinite(newer)) return 0;
  return Math.max(0, Math.round((newer - older) / 86_400_000));
}

/**
 * Deterministically ranks a user's top recurring historical entries weighted by
 * frequency + recency decay, deduplicated against saved 1-Tap Routines.
 */
export function rankFrequentHabits(opts: {
  transactions: Transaction[];
  routines?: RoutinePreset[];
  type: TransactionType;
  baseCurrency: CurrencyCode;
  todayISO?: string;
  limit?: number;
}): FrequentHabitChip[] {
  const {
    transactions,
    routines = [],
    type,
    baseCurrency,
    todayISO = getTodayISO(),
    limit = 5,
  } = opts;

  // Deduplicate against saved 1-Tap Routines (both routine title and single-leg merchant names)
  const routineKeys = new Set<string>();
  if (type === 'expense') {
    for (const r of routines) {
      const nameKey = normalizeHabitKey(r.name);
      if (nameKey) routineKeys.add(nameKey);
      if (r.legs.length === 1) {
        const legKey = normalizeHabitKey(r.legs[0].label);
        if (legKey) routineKeys.add(legKey);
      }
    }
  }

  interface Bucket {
    id: string;
    count: number;
    recencyWeight: number;
    latestDate: string;
    latestTx: Transaction;
    toLabel?: string;
  }

  const buckets = new Map<string, Bucket>();

  for (const tx of transactions) {
    if (tx.deletedAt) continue;
    if (tx.type !== type || tx.isReconciliation || tx.isBalanceAdjustment) continue;
    if (!Number.isFinite(tx.amount) || tx.amount <= 0) continue;

    let key = '';
    let toLabel: string | undefined;

    if (type === 'transfer') {
      if (!tx.accountName || !tx.toAccountName) continue;
      key = `transfer:${tx.accountId ?? normalizeHabitKey(tx.accountName)}->${tx.toAccountId ?? normalizeHabitKey(tx.toAccountName)}`;
      toLabel = tx.toAccountName;
    } else {
      const cleanMerchant = tx.merchant?.trim();
      if (!cleanMerchant) continue;
      const norm = normalizeHabitKey(cleanMerchant);
      if (!norm) continue;
      if (routineKeys.has(norm)) continue;
      key = `${type}:${norm}`;
    }

    const daysAgo = daysBetweenISO(tx.date, todayISO);
    // Smooth 21-day half-life recency decay so recent repeating habits float to the front
    const decay = 1 / (1 + daysAgo / 21);

    const prev = buckets.get(key);
    if (!prev) {
      buckets.set(key, {
        id: key,
        count: 1,
        recencyWeight: decay,
        latestDate: tx.date,
        latestTx: tx,
        toLabel,
      });
    } else {
      prev.count += 1;
      prev.recencyWeight += decay;
      if (tx.date > prev.latestDate || (tx.date === prev.latestDate && (tx.createdAt ?? '') > (prev.latestTx.createdAt ?? ''))) {
        prev.latestDate = tx.date;
        prev.latestTx = tx;
        prev.toLabel = toLabel;
      }
    }
  }

  const ranked: FrequentHabitChip[] = Array.from(buckets.values()).map((b) => {
    const tx = b.latestTx;
    const txCurrency = tx.currency ?? baseCurrency;
    const amtToken = Number.isInteger(tx.amount) ? String(tx.amount) : tx.amount.toFixed(2);
    const formattedAmt = formatCurrency(tx.amount, txCurrency, {whole: Number.isInteger(tx.amount)});
    const text =
      type === 'transfer'
        ? `${amtToken} transfer from ${tx.accountName ?? ''} to ${tx.toAccountName ?? ''}`.trim()
        : `${amtToken} ${tx.merchant.trim()}`;
    const label =
      type === 'transfer'
        ? `${formattedAmt} ${tx.accountName ?? ''}`.trim()
        : `${formattedAmt} ${tx.merchant.trim()}`;

    // Combine recency-decayed occurrences with a frequency repetition boost
    const score = Math.round((b.recencyWeight + Math.max(0, b.count - 1) * 0.45) * 1000) / 1000;

    return {
      id: b.id,
      text,
      label,
      toLabel: b.toLabel,
      merchant: tx.merchant.trim(),
      amount: tx.amount,
      currency: txCurrency,
      categoryId: tx.categoryId || undefined,
      accountId: tx.accountId || undefined,
      toAccountId: tx.toAccountId || undefined,
      count: b.count,
      latestDate: b.latestDate,
      score,
    };
  });

  ranked.sort(
    (a, b) =>
      b.score - a.score ||
      b.count - a.count ||
      b.latestDate.localeCompare(a.latestDate) ||
      a.merchant.localeCompare(b.merchant)
  );

  return ranked.slice(0, limit);
}
