/**
 * Persistent local-first mutation outbox for offline & flaky mobile connections.
 * Stores queued writes in IndexedDB (with localStorage fallback) so entries saved
 * offline survive app restarts and flush automatically once the device reconnects.
 */

export type OutboxOpKind = 'set' | 'update' | 'delete';

export interface OutboxMutation {
  id: string;
  path: string;
  op: OutboxOpKind;
  data?: Record<string, unknown>;
  /** Full merged doc snapshot used by update ops when falling back to upsert. */
  merged?: Record<string, unknown>;
  updatedAt: string;
  createdAt: number;
  attempts: number;
  lastError?: string;
  /** True when a retryable mutation exceeded MAX_ATTEMPTS and is paused from auto-flushes. */
  paused?: boolean;
  /** Epoch ms timestamp before which automatic flushes will skip this mutation. */
  nextRetryAt?: number;
}

export interface OutboxMutationInput {
  path: string;
  op: OutboxOpKind;
  data?: Record<string, unknown>;
  merged?: Record<string, unknown>;
  updatedAt?: string;
}

export interface FlushOutboxOptions {
  /** Also retry mutations paused after exceeding MAX_ATTEMPTS (ignores nextRetryAt). */
  includePaused?: boolean;
  /** Ignore nextRetryAt backoff timestamps for non-paused mutations. */
  forceRetry?: boolean;
  /** Optional bulk executor. If it throws, flush falls back to per-item `executor`. */
  executeBatch?: (mutations: OutboxMutation[]) => Promise<void>;
  /** Optional epoch ms clock override for deterministic tests. */
  now?: number;
}

export interface OutboxStatus {
  pendingCount: number;
  syncing: boolean;
  lastSyncedAt: number | null;
  lastError: string | null;
}

const DB_NAME = 'stakd_offline_outbox_v1';
const DB_VERSION = 1;
const STORE_NAME = 'mutations';
const FALLBACK_LS_KEY = 'stakd_offline_outbox_fallback_v1';
const MAX_ATTEMPTS = 8;

export const OUTBOX_MAX_ATTEMPTS = MAX_ATTEMPTS;

/**
 * Exponential backoff delay (capped at 60s) before retrying a failed mutation.
 */
export function getOutboxRetryBackoffMs(attemptsBeforeFailure: number): number {
  return Math.min(60_000, 1_000 * 2 ** Math.max(0, attemptsBeforeFailure));
}

type StatusListener = (status: OutboxStatus) => void;

let memoryQueue: OutboxMutation[] = [];
let hydrated = false;
let flushingPromise: Promise<{flushed: number; remaining: number}> | null = null;
let dbPromise: Promise<IDBDatabase | null> | null = null;
let statusState: OutboxStatus = {
  pendingCount: 0,
  syncing: false,
  lastSyncedAt: null,
  lastError: null,
};
const listeners = new Set<StatusListener>();

function emitStatus(): void {
  const snapshot: OutboxStatus = {
    pendingCount: memoryQueue.length,
    syncing: statusState.syncing,
    lastSyncedAt: statusState.lastSyncedAt,
    lastError: statusState.lastError,
  };
  statusState = snapshot;
  for (const listener of listeners) {
    try {
      listener(snapshot);
    } catch {
      // ignore subscriber errors
    }
  }
}

export function getOutboxStatus(): OutboxStatus {
  return statusState;
}

export function getPendingOutboxCount(): number {
  return memoryQueue.length;
}

export function subscribeOutboxStatus(listener: StatusListener): () => void {
  listeners.add(listener);
  listener(statusState);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Pure coalescing reducer: merges a new mutation into the existing queue while
 * keeping chronological order across distinct documents.
 *
 * Rules:
 * - Same path `set` + `update` -> single `set` with merged payload and newest updatedAt
 * - Same path `update` + `update` -> single `update` with merged patch and newest updatedAt
 * - Same path `set`/`update` + `delete` -> single `delete` (deletes win over edits)
 * - Same path `delete` + `set` -> single `set` (re-create after delete)
 * - Same path `set` + `set` -> newest `set`
 */
export function coalesceOutboxQueue(
  queue: readonly OutboxMutation[],
  incoming: OutboxMutation
): OutboxMutation[] {
  const next = queue.slice();
  const idx = next.findIndex((item) => item.path === incoming.path);
  if (idx === -1) {
    next.push(incoming);
    return next;
  }

  const prev = next[idx];
  const prevMs = Date.parse(prev.updatedAt) || prev.createdAt;
  const inMs = Date.parse(incoming.updatedAt) || incoming.createdAt;

  // If incoming is strictly older than queued mutation (rare clock/re-queue edge), keep newer
  if (inMs < prevMs && incoming.op !== 'delete') {
    return next;
  }

  if (incoming.op === 'delete') {
    next[idx] = {
      ...incoming,
      attempts: 0,
      lastError: undefined,
      paused: undefined,
      nextRetryAt: undefined,
    };
    return next;
  }

  if (incoming.op === 'set') {
    next[idx] = {
      ...incoming,
      attempts: 0,
      lastError: undefined,
      paused: undefined,
      nextRetryAt: undefined,
    };
    return next;
  }

  // incoming.op === 'update'
  if (prev.op === 'set') {
    next[idx] = {
      ...prev,
      op: 'set',
      data: {...(prev.data ?? {}), ...(incoming.data ?? {})},
      merged: incoming.merged ?? {...(prev.data ?? {}), ...(incoming.data ?? {})},
      updatedAt: incoming.updatedAt,
      attempts: 0,
      lastError: undefined,
      paused: undefined,
      nextRetryAt: undefined,
    };
    return next;
  }

  if (prev.op === 'update') {
    next[idx] = {
      ...prev,
      op: 'update',
      data: {...(prev.data ?? {}), ...(incoming.data ?? {})},
      merged: incoming.merged ?? {...(prev.merged ?? {}), ...(incoming.data ?? {})},
      updatedAt: incoming.updatedAt,
      attempts: 0,
      lastError: undefined,
      paused: undefined,
      nextRetryAt: undefined,
    };
    return next;
  }

  // prev.op === 'delete' followed by update -> treat as set using merged snapshot if available
  next[idx] = {
    ...incoming,
    op: incoming.merged ? 'set' : 'update',
    data: incoming.merged ?? incoming.data,
    attempts: 0,
    lastError: undefined,
    paused: undefined,
    nextRetryAt: undefined,
  };
  return next;
}

/**
 * Classifies errors into retryable offline/network/transient failures vs permanent
 * errors (e.g. RLS denial, invalid input schema).
 */
export function isRetryableNetworkError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  if (!error) return false;

  const message =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? error.message
        : typeof error === 'object' && 'message' in error
          ? String((error as {message?: unknown}).message ?? '')
          : '';
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as {code?: unknown}).code ?? '')
      : '';
  const status =
    typeof error === 'object' && error !== null && 'status' in error
      ? Number((error as {status?: unknown}).status)
      : NaN;

  // Permanent HTTP or Postgres errors should NOT loop forever
  if (code === '42501' || code === '22P02' || code === '23505' || code === 'PGRST301') {
    return false;
  }
  if (status === 400 || status === 401 || status === 403 || status === 404 || status === 422) {
    return false;
  }
  if (status === 408 || status === 429 || (status >= 500 && status <= 599)) {
    return true;
  }

  const lower = message.toLowerCase();
  return (
    lower.includes('failed to fetch') ||
    lower.includes('load failed') || // iOS Safari offline fetch error
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('network changed') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('aborterror') ||
    lower.includes('aborted') ||
    lower.includes('offline') ||
    lower.includes('connection')
  );
}

function clearCachedDb(target?: Promise<IDBDatabase | null>): void {
  if (!target || dbPromise === target) {
    dbPromise = null;
  }
}

function isInvalidStateError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as {name?: unknown}).name === 'InvalidStateError'
  );
}

function openOutboxDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  let failedSync = false;
  let current: Promise<IDBDatabase | null>;
  current = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, {keyPath: 'path'});
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => clearCachedDb(current);
        db.onversionchange = () => {
          try {
            db.close();
          } catch {
            // ignore close errors
          }
          clearCachedDb(current);
        };
        resolve(db);
      };
      req.onerror = () => {
        failedSync = true;
        clearCachedDb(current);
        resolve(null);
      };
      req.onblocked = () => {
        failedSync = true;
        clearCachedDb(current);
        resolve(null);
      };
    } catch {
      failedSync = true;
      resolve(null);
    }
  });

  if (!failedSync) {
    dbPromise = current;
  } else {
    dbPromise = null;
  }
  return current;
}

function readFallbackLocalStorage(): OutboxMutation[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FALLBACK_LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OutboxMutation[]) : [];
  } catch {
    return [];
  }
}

function writeFallbackLocalStorage(queue: readonly OutboxMutation[]): void {
  if (typeof window === 'undefined') return;
  try {
    if (queue.length === 0) {
      window.localStorage.removeItem(FALLBACK_LS_KEY);
    } else {
      window.localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(queue));
    }
  } catch {
    // ignore quota errors
  }
}

async function persistQueueToStorage(queue: readonly OutboxMutation[]): Promise<void> {
  writeFallbackLocalStorage(queue);
  const openPromise = dbPromise ?? openOutboxDb();
  const db = await openPromise;
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.clear();
      for (const item of queue) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => {
        if (isInvalidStateError(tx.error)) clearCachedDb(openPromise);
        resolve();
      };
      tx.onabort = () => {
        if (isInvalidStateError(tx.error)) clearCachedDb(openPromise);
        resolve();
      };
    } catch {
      clearCachedDb(openPromise);
      try {
        db.close();
      } catch {
        // ignore close errors
      }
      resolve();
    }
  });
}

export async function hydrateOfflineOutbox(): Promise<OutboxMutation[]> {
  if (hydrated) return memoryQueue;
  hydrated = true;

  const existingMemory = [...memoryQueue];
  const fallbackItems = readFallbackLocalStorage();
  const openPromise = dbPromise ?? openOutboxDb();
  const db = await openPromise;
  if (!db) {
    let combined: OutboxMutation[] = [];
    for (const item of [...fallbackItems, ...existingMemory]) {
      combined = coalesceOutboxQueue(combined, item);
    }
    combined.sort((a, b) => a.createdAt - b.createdAt);
    memoryQueue = combined;
    emitStatus();
    return memoryQueue;
  }

  const idbItems = await new Promise<OutboxMutation[]>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        resolve(Array.isArray(req.result) ? (req.result as OutboxMutation[]) : []);
      };
      req.onerror = () => {
        if (isInvalidStateError(req.error)) clearCachedDb(openPromise);
        resolve([]);
      };
    } catch {
      clearCachedDb(openPromise);
      try {
        db.close();
      } catch {
        // ignore close errors
      }
      resolve([]);
    }
  });

  // Merge all sources deterministically so no write is lost
  let combined: OutboxMutation[] = [];
  for (const item of [...idbItems, ...fallbackItems, ...existingMemory]) {
    combined = coalesceOutboxQueue(combined, item);
  }
  combined.sort((a, b) => a.createdAt - b.createdAt);
  memoryQueue = combined;
  emitStatus();
  return memoryQueue;
}

export function isDeviceOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

/**
 * Coalesces a batch of mutations in memory and persists once to storage
 * (O(1) IndexedDB transaction and O(1) localStorage write).
 */
export function enqueueOutboxMutationsBatch(
  items: readonly OutboxMutationInput[]
): OutboxMutation[] {
  if (items.length === 0) return [];
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const entries: OutboxMutation[] = [];
  let nextQueue = memoryQueue;

  for (let i = 0; i < items.length; i += 1) {
    const input = items[i];
    const entry: OutboxMutation = {
      id: `${now}-${i}-${Math.random().toString(36).slice(2, 8)}`,
      path: input.path,
      op: input.op,
      data: input.data,
      merged: input.merged,
      updatedAt: input.updatedAt ?? nowIso,
      createdAt: now,
      attempts: 0,
    };
    entries.push(entry);
    nextQueue = coalesceOutboxQueue(nextQueue, entry);
  }

  memoryQueue = nextQueue;
  emitStatus();
  void persistQueueToStorage(memoryQueue);
  return entries;
}

export function enqueueOutboxMutation(input: OutboxMutationInput): OutboxMutation {
  return enqueueOutboxMutationsBatch([input])[0];
}

/**
 * Clears paused/quarantined state and resets retry counters so mutations become
 * eligible for automatic flushes again. Returns the number of mutations resumed.
 */
export function retryPausedOutboxMutations(): number {
  let resumed = 0;
  const nextQueue = memoryQueue.map((item) => {
    if (!item.paused) return item;
    resumed += 1;
    const {paused: _paused, nextRetryAt: _nextRetryAt, ...rest} = item;
    return {
      ...rest,
      attempts: 0,
    };
  });
  if (resumed === 0) return 0;
  memoryQueue = nextQueue;
  emitStatus();
  void persistQueueToStorage(memoryQueue);
  return resumed;
}

export async function flushOfflineOutbox(
  executor: (mutation: OutboxMutation) => Promise<void>,
  options?: FlushOutboxOptions
): Promise<{flushed: number; remaining: number}> {
  if (flushingPromise) return flushingPromise;
  if (!isDeviceOnline()) {
    return {flushed: 0, remaining: memoryQueue.length};
  }

  flushingPromise = (async () => {
    await hydrateOfflineOutbox();
    if (memoryQueue.length === 0) {
      return {flushed: 0, remaining: 0};
    }

    const now = options?.now ?? Date.now();
    const includePaused = Boolean(options?.includePaused);
    const forceRetry = Boolean(options?.forceRetry);

    const snapshot = [...memoryQueue];
    const eligible: OutboxMutation[] = [];
    const stillPending: OutboxMutation[] = [];

    for (const item of snapshot) {
      if (item.paused && !includePaused) {
        stillPending.push(item);
        continue;
      }
      if (!forceRetry && !includePaused && item.nextRetryAt && item.nextRetryAt > now) {
        stillPending.push(item);
        continue;
      }
      eligible.push(item);
    }

    if (eligible.length === 0) {
      return {flushed: 0, remaining: memoryQueue.length};
    }

    statusState = {...statusState, syncing: true, lastError: null};
    emitStatus();

    let flushed = 0;
    let latestError: string | null = null;
    let remainingToProcess = eligible;

    if (options?.executeBatch && isDeviceOnline()) {
      try {
        await options.executeBatch(eligible);
        flushed += eligible.length;
        remainingToProcess = [];
      } catch {
        // Fall back to per-item execution so valid mutations succeed and bad items isolate
        remainingToProcess = eligible;
      }
    }

    for (const item of remainingToProcess) {
      if (!isDeviceOnline()) {
        stillPending.push(item);
        continue;
      }
      try {
        await executor(item);
        flushed += 1;
      } catch (error) {
        const msg =
          error instanceof Error ? error.message : String(error ?? 'Sync failed');
        latestError = msg;
        const retryable = isRetryableNetworkError(error);
        const nextAttempts = item.attempts + 1;
        if (!retryable) {
          // Drop permanent failures so they don't block the queue forever
          console.error('[offlineOutbox] Dropping non-retryable mutation:', item.path, msg);
        } else if (nextAttempts < MAX_ATTEMPTS) {
          stillPending.push({
            ...item,
            attempts: nextAttempts,
            lastError: msg,
            paused: false,
            nextRetryAt: now + getOutboxRetryBackoffMs(item.attempts),
          });
        } else {
          // Never silently drop financial mutations; pause them from auto-flushes instead
          console.warn(
            '[offlineOutbox] Pausing retryable mutation after max attempts:',
            item.path,
            msg
          );
          stillPending.push({
            ...item,
            attempts: nextAttempts,
            lastError: msg,
            paused: true,
            nextRetryAt: undefined,
          });
        }
      }
    }

    // Preserve any brand-new mutations enqueued while flushing was in progress
    const processedIds = new Set(snapshot.map((m) => m.id));
    const newlyAdded = memoryQueue.filter((m) => !processedIds.has(m.id));
    let mergedQueue = [...stillPending];
    for (const extra of newlyAdded) {
      mergedQueue = coalesceOutboxQueue(mergedQueue, extra);
    }

    memoryQueue = mergedQueue;
    await persistQueueToStorage(memoryQueue);

    statusState = {
      pendingCount: memoryQueue.length,
      syncing: false,
      lastSyncedAt: flushed > 0 ? now : statusState.lastSyncedAt,
      lastError:
        memoryQueue.length > 0
          ? (latestError ?? stillPending.find((m) => m.lastError)?.lastError ?? null)
          : null,
    };
    emitStatus();

    return {flushed, remaining: memoryQueue.length};
  })().finally(() => {
    flushingPromise = null;
  });

  return flushingPromise;
}

export function resetOutboxForTesting(): void {
  memoryQueue = [];
  hydrated = false;
  flushingPromise = null;
  dbPromise = null;
  statusState = {
    pendingCount: 0,
    syncing: false,
    lastSyncedAt: null,
    lastError: null,
  };
}
