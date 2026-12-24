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

type StatusListener = (status: OutboxStatus) => void;

let memoryQueue: OutboxMutation[] = [];
let hydrated = false;
let flushingPromise: Promise<{flushed: number; remaining: number}> | null = null;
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
    next[idx] = {...incoming, attempts: 0, lastError: undefined};
    return next;
  }

  if (incoming.op === 'set') {
    next[idx] = {...incoming, attempts: 0, lastError: undefined};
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

function openOutboxDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, {keyPath: 'path'});
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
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
  const db = await openOutboxDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.clear();
      for (const item of queue) {
        store.put(item);
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function hydrateOfflineOutbox(): Promise<OutboxMutation[]> {
  if (hydrated) return memoryQueue;
  hydrated = true;

  const existingMemory = [...memoryQueue];
  const fallbackItems = readFallbackLocalStorage();
  const db = await openOutboxDb();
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
        db.close();
        resolve(Array.isArray(req.result) ? (req.result as OutboxMutation[]) : []);
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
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

export function enqueueOutboxMutation(input: {
  path: string;
  op: OutboxOpKind;
  data?: Record<string, unknown>;
  merged?: Record<string, unknown>;
  updatedAt?: string;
}): OutboxMutation {
  const now = Date.now();
  const entry: OutboxMutation = {
    id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
    path: input.path,
    op: input.op,
    data: input.data,
    merged: input.merged,
    updatedAt: input.updatedAt ?? new Date(now).toISOString(),
    createdAt: now,
    attempts: 0,
  };
  memoryQueue = coalesceOutboxQueue(memoryQueue, entry);
  emitStatus();
  void persistQueueToStorage(memoryQueue);
  return entry;
}

export async function flushOfflineOutbox(
  executor: (mutation: OutboxMutation) => Promise<void>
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

    statusState = {...statusState, syncing: true, lastError: null};
    emitStatus();

    const snapshot = [...memoryQueue];
    let flushed = 0;
    const stillPending: OutboxMutation[] = [];
    let latestError: string | null = null;

    for (const item of snapshot) {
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
        if (isRetryableNetworkError(error) && item.attempts + 1 < MAX_ATTEMPTS) {
          stillPending.push({...item, attempts: item.attempts + 1, lastError: msg});
        } else if (!isRetryableNetworkError(error)) {
          // Drop permanent failures so they don't block the queue forever
          console.error('[offlineOutbox] Dropping non-retryable mutation:', item.path, msg);
        } else {
          stillPending.push({...item, attempts: item.attempts + 1, lastError: msg});
        }
      }
    }

    // Preserve any brand-new mutations enqueued while flushing was in progress
    const processedPaths = new Set(snapshot.map((m) => m.id));
    const newlyAdded = memoryQueue.filter((m) => !processedPaths.has(m.id));
    let mergedQueue = [...stillPending];
    for (const extra of newlyAdded) {
      mergedQueue = coalesceOutboxQueue(mergedQueue, extra);
    }

    memoryQueue = mergedQueue;
    await persistQueueToStorage(memoryQueue);

    statusState = {
      pendingCount: memoryQueue.length,
      syncing: false,
      lastSyncedAt: flushed > 0 ? Date.now() : statusState.lastSyncedAt,
      lastError: memoryQueue.length > 0 ? latestError : null,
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
  statusState = {
    pendingCount: 0,
    syncing: false,
    lastSyncedAt: null,
    lastError: null,
  };
}
