import type {Account, Transaction} from '../types/finance';
import {containsEmbeddedImagePayload} from './debouncedStorage';
import {
  deleteLocalReceiptBlobs,
  listLocalReceiptEntries,
  type LocalBlobMeta,
} from './localReceipts';
import {evictCachedReceiptUrl} from './receiptStorage';
import {
  persistRecentlyDeleted,
  pruneExpiredTombstonesWithExpired,
} from './recentlyDeleted';

/** Default 30 MB LRU budget strictly for safely re-fetchable remote image caches. */
export const DEFAULT_CACHED_IMAGE_BUDGET_BYTES = 30 * 1024 * 1024;

/** Legacy pre-rebrand localStorage keys safe to clean once their modern stakd_* counterpart exists. */
const LEGACY_MIGRATED_KEY_PAIRS: ReadonlyArray<readonly [legacyKey: string, modernKey: string]> = [
  ['vela_theme_pref', 'stakd_theme_pref'],
  ['vela_cashflow_palette', 'stakd_cashflow_palette_v1'],
  ['vela_accent_color', 'stakd_accent_color_v1'],
  ['vela_privacy_pref', 'stakd_privacy_pref'],
];

/** Stale keys from retired prototypes that are always safe to purge. */
const ALWAYS_STALE_LOCAL_KEYS = new Set<string>([
  'stakd_debug_dump',
  'vela_debug_dump',
]);

export function formatStorageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb >= 100 ? Math.round(kb) : kb.toFixed(1).replace(/\.0$/, '')} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb >= 100 ? Math.round(mb) : mb.toFixed(1).replace(/\.0$/, '')} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2).replace(/\.?0+$/, '')} GB`;
}

export function isWalletQrBlobPath(path: string): boolean {
  return path.includes('/wallet-qr/');
}

export interface StorageCleanupPlanInput {
  activeTransactions: ReadonlyArray<Pick<Transaction, 'id' | 'receiptPath'>>;
  deletedTransactions: ReadonlyArray<Transaction>;
  accounts: ReadonlyArray<Pick<Account, 'id' | 'qrPath'>>;
  localBlobs: ReadonlyArray<LocalBlobMeta>;
  localStorageEntries?: ReadonlyArray<{key: string; value: string}>;
  nowMs?: number;
  maxCachedBytes?: number;
  /**
   * When true (Settings -> "Clear cached images"), clears all safely re-fetchable
   * synced receipt caches plus all orphaned blobs, while preserving active offline
   * QR Ph files and all unsynced local-only receipts.
   */
  aggressiveClearCached?: boolean;
}

export interface StorageCleanupPlan {
  keptDeletedTransactions: Transaction[];
  expiredDeletedTransactions: Transaction[];
  expiredDeletedIds: string[];
  orphanBlobPaths: string[];
  lruEvictedBlobPaths: string[];
  allRemovableBlobPaths: string[];
  staleLocalStorageKeys: string[];
  bytesToFree: number;
}

export function findStaleLocalStorageKeys(
  entries: ReadonlyArray<{key: string; value: string}>
): string[] {
  const keySet = new Set(entries.map((e) => e.key));
  const removable = new Set<string>();

  for (const [legacyKey, modernKey] of LEGACY_MIGRATED_KEY_PAIRS) {
    if (keySet.has(legacyKey) && keySet.has(modernKey)) {
      removable.add(legacyKey);
    }
  }

  for (const entry of entries) {
    if (ALWAYS_STALE_LOCAL_KEYS.has(entry.key)) {
      removable.add(entry.key);
      continue;
    }
    // Never touch Supabase auth keys; guard only Stakd/Vela keys from embedded image data URIs
    const isAppKey = entry.key.startsWith('stakd_') || entry.key.startsWith('vela_');
    if (isAppKey && containsEmbeddedImagePayload(entry.value)) {
      removable.add(entry.key);
    }
  }

  return Array.from(removable);
}

/**
 * Pure, deterministic planner for automatic idle cleanup and manual Settings cache clearing.
 *
 * Safety invariants:
 * 1. Never evicts blobs referenced by active transactions or <30-day Recently Deleted items
 *    unless the blob is already synced to Supabase Storage AND not an active offline QR Ph file.
 * 2. Never evicts unsynced local-only receipts (`synced === false`).
 * 3. Never evicts active offline QR Ph blobs (`kind === 'wallet_qr'` or `/wallet-qr/` path).
 * 4. Always sweeps orphaned blobs whose parent transaction or wallet no longer exists.
 */
export function planStorageCleanup(input: StorageCleanupPlanInput): StorageCleanupPlan {
  const nowMs = input.nowMs ?? Date.now();
  const maxCachedBytes = Math.max(0, input.maxCachedBytes ?? DEFAULT_CACHED_IMAGE_BUDGET_BYTES);
  const aggressiveClearCached = Boolean(input.aggressiveClearCached);

  // 1. Purge soft-deleted transactions older than 30 days
  const {kept: keptDeletedTransactions, expired: expiredDeletedTransactions} =
    pruneExpiredTombstonesWithExpired([...input.deletedTransactions], nowMs);
  const expiredDeletedIds = expiredDeletedTransactions.map((tx) => tx.id);

  // 2. Build protected path set from active transactions, kept (<30d) deleted items, and active wallets
  const protectedPaths = new Set<string>();
  for (const tx of input.activeTransactions) {
    if (tx.receiptPath) protectedPaths.add(tx.receiptPath);
  }
  for (const tx of keptDeletedTransactions) {
    if (tx.receiptPath) protectedPaths.add(tx.receiptPath);
  }
  for (const acc of input.accounts) {
    if (acc.qrPath) protectedPaths.add(acc.qrPath);
  }

  // 3. Classify local IndexedDB blobs into orphans vs. active blobs
  const orphanBlobPaths: string[] = [];
  const eligibleCacheBlobs: LocalBlobMeta[] = [];
  let bytesToFree = 0;

  for (const blob of input.localBlobs) {
    if (!blob.path) continue;
    const isProtected = protectedPaths.has(blob.path);
    if (!isProtected) {
      orphanBlobPaths.push(blob.path);
      bytesToFree += Math.max(0, blob.bytes);
      continue;
    }

    const isQr = blob.kind === 'wallet_qr' || isWalletQrBlobPath(blob.path);
    // Strict data safety: only already-synced, non-QR receipt caches are eligible for LRU/cache clear
    if (blob.synced && !isQr) {
      eligibleCacheBlobs.push(blob);
    }
  }

  // 4. Enforce LRU budget (or clear all safely re-fetchable caches when requested from Settings)
  const lruEvictedBlobPaths: string[] = [];
  if (aggressiveClearCached) {
    for (const blob of eligibleCacheBlobs) {
      lruEvictedBlobPaths.push(blob.path);
      bytesToFree += Math.max(0, blob.bytes);
    }
  } else {
    let totalEligibleBytes = eligibleCacheBlobs.reduce(
      (sum, b) => sum + Math.max(0, b.bytes),
      0
    );
    if (totalEligibleBytes > maxCachedBytes) {
      const oldestFirst = [...eligibleCacheBlobs].sort(
        (a, b) => a.lastAccessedAt - b.lastAccessedAt || a.createdAt - b.createdAt
      );
      for (const blob of oldestFirst) {
        if (totalEligibleBytes <= maxCachedBytes) break;
        lruEvictedBlobPaths.push(blob.path);
        const size = Math.max(0, blob.bytes);
        totalEligibleBytes -= size;
        bytesToFree += size;
      }
    }
  }

  // 5. Stale / invalid localStorage keys
  const staleLocalStorageKeys = input.localStorageEntries
    ? findStaleLocalStorageKeys(input.localStorageEntries)
    : [];

  return {
    keptDeletedTransactions,
    expiredDeletedTransactions,
    expiredDeletedIds,
    orphanBlobPaths,
    lruEvictedBlobPaths,
    allRemovableBlobPaths: [...orphanBlobPaths, ...lruEvictedBlobPaths],
    staleLocalStorageKeys,
    bytesToFree,
  };
}

export interface StorageJanitorResult {
  expiredDeletedCount: number;
  keptDeletedTransactions: Transaction[];
  orphanBlobCount: number;
  lruEvictedBlobCount: number;
  removedBlobCount: number;
  freedBytes: number;
  removedLocalStorageKeys: string[];
}

export interface RunStorageJanitorDeps {
  userId?: string | null;
  activeTransactions: ReadonlyArray<Pick<Transaction, 'id' | 'receiptPath'>>;
  deletedTransactions: ReadonlyArray<Transaction>;
  accounts: ReadonlyArray<Pick<Account, 'id' | 'qrPath'>>;
  nowMs?: number;
  maxCachedBytes?: number;
  aggressiveClearCached?: boolean;
  listBlobs?: () => Promise<LocalBlobMeta[]>;
  deleteBlobs?: (paths: string[]) => Promise<void>;
  evictUrl?: (path: string) => void;
  localStorage?: Pick<Storage, 'length' | 'key' | 'getItem' | 'removeItem'> | null;
  onPurgeExpiredDeleted?: (kept: Transaction[]) => void;
}

function readAllLocalStorageEntries(
  storage: Pick<Storage, 'length' | 'key' | 'getItem'> | null | undefined
): Array<{key: string; value: string}> {
  if (!storage) return [];
  const entries: Array<{key: string; value: string}> = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key) continue;
      const value = storage.getItem(key);
      if (typeof value === 'string') {
        entries.push({key, value});
      }
    }
  } catch {
    // ignore storage access errors
  }
  return entries;
}

export async function runStorageJanitor(
  deps: RunStorageJanitorDeps
): Promise<StorageJanitorResult> {
  const ls =
    'localStorage' in deps
      ? deps.localStorage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;

  const listBlobsFn = deps.listBlobs ?? listLocalReceiptEntries;
  const deleteBlobsFn = deps.deleteBlobs ?? deleteLocalReceiptBlobs;
  const evictUrlFn = deps.evictUrl ?? evictCachedReceiptUrl;

  const localBlobs = await listBlobsFn().catch(() => [] as LocalBlobMeta[]);
  const localStorageEntries = readAllLocalStorageEntries(ls);

  const plan = planStorageCleanup({
    activeTransactions: deps.activeTransactions,
    deletedTransactions: deps.deletedTransactions,
    accounts: deps.accounts,
    localBlobs,
    localStorageEntries,
    nowMs: deps.nowMs,
    maxCachedBytes: deps.maxCachedBytes,
    aggressiveClearCached: deps.aggressiveClearCached,
  });

  if (plan.allRemovableBlobPaths.length > 0) {
    for (const p of plan.allRemovableBlobPaths) {
      try {
        evictUrlFn(p);
      } catch {
        // non-fatal
      }
    }
    await deleteBlobsFn(plan.allRemovableBlobPaths).catch(() => undefined);
  }

  if (plan.expiredDeletedTransactions.length > 0) {
    if (deps.onPurgeExpiredDeleted) {
      deps.onPurgeExpiredDeleted(plan.keptDeletedTransactions);
    } else if (deps.userId) {
      persistRecentlyDeleted(deps.userId, plan.keptDeletedTransactions);
    }
  }

  const removedLocalStorageKeys: string[] = [];
  if (ls && plan.staleLocalStorageKeys.length > 0) {
    for (const key of plan.staleLocalStorageKeys) {
      try {
        ls.removeItem(key);
        removedLocalStorageKeys.push(key);
      } catch {
        // ignore storage errors
      }
    }
  }

  return {
    expiredDeletedCount: plan.expiredDeletedTransactions.length,
    keptDeletedTransactions: plan.keptDeletedTransactions,
    orphanBlobCount: plan.orphanBlobPaths.length,
    lruEvictedBlobCount: plan.lruEvictedBlobPaths.length,
    removedBlobCount: plan.allRemovableBlobPaths.length,
    freedBytes: plan.bytesToFree,
    removedLocalStorageKeys,
  };
}

/**
 * Schedules the automatic once-per-session janitor inside `requestIdleCallback`
 * (with a 2500ms `setTimeout` fallback) so startup and first paint are never delayed.
 */
export function scheduleIdleStorageJanitor(
  runFn: () => void | Promise<unknown>,
  options?: {fallbackDelayMs?: number; idleTimeoutMs?: number}
): () => void {
  const fallbackDelayMs = options?.fallbackDelayMs ?? 2500;
  const idleTimeoutMs = options?.idleTimeoutMs ?? 4000;

  if (typeof window === 'undefined') {
    return () => {};
  }

  let cancelled = false;
  const invoke = () => {
    if (cancelled) return;
    void Promise.resolve(runFn()).catch(() => undefined);
  };

  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: {timeout: number}) => number;
    cancelIdleCallback?: (id: number) => void;
  };

  if (typeof win.requestIdleCallback === 'function') {
    const idleId = win.requestIdleCallback(invoke, {timeout: idleTimeoutMs});
    return () => {
      cancelled = true;
      win.cancelIdleCallback?.(idleId);
    };
  }

  const timerId = window.setTimeout(invoke, fallbackDelayMs);
  return () => {
    cancelled = true;
    window.clearTimeout(timerId);
  };
}

export interface DeviceStorageSnapshot {
  estimateSupported: boolean;
  usageBytes: number | null;
  quotaBytes: number | null;
  localBlobCount: number;
  localBlobBytes: number;
  qrBlobCount: number;
  clearableCacheCount: number;
  clearableCacheBytes: number;
}

export async function getDeviceStorageSnapshot(options?: {
  activeTransactions?: ReadonlyArray<Pick<Transaction, 'id' | 'receiptPath'>>;
  deletedTransactions?: ReadonlyArray<Transaction>;
  accounts?: ReadonlyArray<Pick<Account, 'id' | 'qrPath'>>;
  listBlobs?: () => Promise<LocalBlobMeta[]>;
  estimate?: () => Promise<{usage?: number; quota?: number}>;
}): Promise<DeviceStorageSnapshot> {
  const estimateFn =
    options?.estimate ??
    (typeof navigator !== 'undefined' &&
    navigator.storage &&
    typeof navigator.storage.estimate === 'function'
      ? () => navigator.storage.estimate()
      : null);

  let estimateSupported = false;
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;

  if (estimateFn) {
    try {
      const est = await estimateFn();
      if (typeof est?.usage === 'number' && Number.isFinite(est.usage)) {
        estimateSupported = true;
        usageBytes = est.usage;
        quotaBytes =
          typeof est.quota === 'number' && Number.isFinite(est.quota) ? est.quota : null;
      }
    } catch {
      estimateSupported = false;
    }
  }

  const blobs = await (options?.listBlobs ?? listLocalReceiptEntries)().catch(
    () => [] as LocalBlobMeta[]
  );

  let localBlobBytes = 0;
  let qrBlobCount = 0;
  for (const b of blobs) {
    localBlobBytes += Math.max(0, b.bytes);
    if (b.kind === 'wallet_qr' || isWalletQrBlobPath(b.path)) {
      qrBlobCount += 1;
    }
  }

  const clearPlan = planStorageCleanup({
    activeTransactions: options?.activeTransactions ?? [],
    deletedTransactions: options?.deletedTransactions ?? [],
    accounts: options?.accounts ?? [],
    localBlobs: blobs,
    aggressiveClearCached: true,
  });

  return {
    estimateSupported,
    usageBytes,
    quotaBytes,
    localBlobCount: blobs.length,
    localBlobBytes,
    qrBlobCount,
    clearableCacheCount: clearPlan.allRemovableBlobPaths.length,
    clearableCacheBytes: clearPlan.bytesToFree,
  };
}
