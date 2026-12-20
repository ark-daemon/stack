import type {Transaction} from '../types/finance';
import {sharedDebouncedStorageWriter} from './debouncedStorage';

export const RECENTLY_DELETED_TTL_DAYS = 30;
export const RECENTLY_DELETED_TTL_MS = RECENTLY_DELETED_TTL_DAYS * 86_400_000;

export function getRecentlyDeletedStorageKey(userId: string): string {
  return `stakd_recently_deleted_v1:${userId}`;
}

export function stampSoftDelete(tx: Transaction, nowIso: string = new Date().toISOString()): Transaction {
  return {
    ...tx,
    deletedAt: nowIso,
  };
}

export function stripDeletedTombstone(tx: Transaction): Transaction {
  const {deletedAt: _omit, ...rest} = tx;
  void _omit;
  return rest;
}

export function getDaysRemainingInTrash(
  deletedAt: string | undefined,
  nowMs: number = Date.now()
): number {
  if (!deletedAt) return 0;
  const deletedMs = Date.parse(deletedAt);
  if (!Number.isFinite(deletedMs)) return 0;
  const remainingMs = RECENTLY_DELETED_TTL_MS - Math.max(0, nowMs - deletedMs);
  if (remainingMs <= 0) return 0;
  return Math.min(RECENTLY_DELETED_TTL_DAYS, Math.ceil(remainingMs / 86_400_000));
}

export function pruneExpiredTombstonesWithExpired(
  items: Transaction[],
  nowMs: number = Date.now()
): {kept: Transaction[]; expired: Transaction[]; expiredReceiptPaths: string[]} {
  const seen = new Set<string>();
  const kept: Transaction[] = [];
  const expired: Transaction[] = [];
  const expiredReceiptPaths: string[] = [];
  for (const item of items) {
    if (!item?.id || seen.has(item.id)) continue;
    if (!item.deletedAt) continue;
    const deletedMs = Date.parse(item.deletedAt);
    if (!Number.isFinite(deletedMs)) {
      expired.push(item);
      if (item.receiptPath) expiredReceiptPaths.push(item.receiptPath);
      continue;
    }
    if (nowMs - deletedMs >= RECENTLY_DELETED_TTL_MS) {
      expired.push(item);
      if (item.receiptPath) expiredReceiptPaths.push(item.receiptPath);
      continue;
    }
    seen.add(item.id);
    kept.push(item);
  }
  kept.sort((a, b) => (b.deletedAt ?? '').localeCompare(a.deletedAt ?? ''));
  return {kept, expired, expiredReceiptPaths};
}

export function pruneExpiredTombstones(
  items: Transaction[],
  nowMs: number = Date.now()
): Transaction[] {
  return pruneExpiredTombstonesWithExpired(items, nowMs).kept;
}

export function loadRecentlyDeletedWithPruned(
  userId: string,
  nowMs: number = Date.now()
): {kept: Transaction[]; expiredReceiptPaths: string[]} {
  if (typeof window === 'undefined' || !userId) return {kept: [], expiredReceiptPaths: []};
  try {
    const key = getRecentlyDeletedStorageKey(userId);
    const raw = window.localStorage.getItem(key);
    if (!raw) return {kept: [], expiredReceiptPaths: []};
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return {kept: [], expiredReceiptPaths: []};
    const {kept, expiredReceiptPaths} = pruneExpiredTombstonesWithExpired(
      parsed as Transaction[],
      nowMs
    );
    if (kept.length !== parsed.length) {
      window.localStorage.setItem(key, JSON.stringify(kept));
    }
    return {kept, expiredReceiptPaths};
  } catch {
    return {kept: [], expiredReceiptPaths: []};
  }
}

export function loadRecentlyDeleted(userId: string, nowMs: number = Date.now()): Transaction[] {
  return loadRecentlyDeletedWithPruned(userId, nowMs).kept;
}

export function persistRecentlyDeleted(userId: string, items: Transaction[]): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    const key = getRecentlyDeletedStorageKey(userId);
    const pruned = pruneExpiredTombstones(items);
    if (pruned.length === 0) {
      sharedDebouncedStorageWriter.remove(key);
    } else {
      const snapshot = pruned.slice(0, 200);
      sharedDebouncedStorageWriter.schedule(key, () => JSON.stringify(snapshot));
    }
  } catch {
    // Ignore storage quota / private-browsing errors
  }
}
