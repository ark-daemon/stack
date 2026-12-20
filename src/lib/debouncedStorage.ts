export interface SafeStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LifecycleWindowLike {
  setTimeout(cb: () => void, ms: number): ReturnType<typeof setTimeout>;
  clearTimeout(id: ReturnType<typeof setTimeout>): void;
  addEventListener?(type: string, listener: () => void): void;
  removeEventListener?(type: string, listener: () => void): void;
}

export interface LifecycleDocumentLike {
  visibilityState?: string;
  addEventListener?(type: string, listener: () => void): void;
  removeEventListener?(type: string, listener: () => void): void;
}

export interface DebouncedStorageWriterOptions {
  /** Debounce delay in ms before coalesced writes hit localStorage. Defaults to 600ms. */
  delayMs?: number;
  /** Maximum serialized string length allowed for a single key (default 4.5 MB). */
  maxValueLength?: number;
  storage?: SafeStorageLike | null;
  windowTarget?: LifecycleWindowLike | null;
  documentTarget?: LifecycleDocumentLike | null;
}

export interface DebouncedStorageWriter {
  /** Schedules a debounced write. Pass a string or lazy serializer so JSON.stringify only runs once per batch. */
  schedule(key: string, valueOrSerializer: string | (() => string | null)): void;
  /** Cancels any pending write for `key` and removes it immediately. */
  remove(key: string): void;
  /** Synchronously flushes one pending key or all pending keys. */
  flush(key?: string): number;
  /** Cancels pending writes without flushing them to storage. */
  cancel(key?: string): void;
  /** Returns true when at least one write (or the specified key) is queued. */
  hasPending(key?: string): boolean;
  /** Detaches lifecycle listeners and cancels pending timers. */
  destroy(): void;
}

const DEFAULT_DELAY_MS = 600;
const DEFAULT_MAX_VALUE_LENGTH = 4_500_000;
const EMBEDDED_IMAGE_DATA_URI_RE = /data:image\/[a-z0-9.+-]+;base64,/i;

/**
 * Guardrail preventing receipt photos, QR Ph screenshots, or other embedded binary
 * data URIs from ever landing in synchronous localStorage.
 */
export function containsEmbeddedImagePayload(value: string): boolean {
  if (!value || value.length < 32) return false;
  return EMBEDDED_IMAGE_DATA_URI_RE.test(value);
}

export function isSafeLocalStorageValue(
  value: string,
  maxValueLength: number = DEFAULT_MAX_VALUE_LENGTH
): boolean {
  if (typeof value !== 'string') return false;
  if (value.length > maxValueLength) return false;
  if (containsEmbeddedImagePayload(value)) return false;
  return true;
}

export function createDebouncedStorageWriter(
  options: DebouncedStorageWriterOptions = {}
): DebouncedStorageWriter {
  const delayMs = options.delayMs ?? DEFAULT_DELAY_MS;
  const maxValueLength = options.maxValueLength ?? DEFAULT_MAX_VALUE_LENGTH;

  const getStorage = (): SafeStorageLike | null => {
    if ('storage' in options) return options.storage ?? null;
    if (typeof window === 'undefined') return null;
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  };

  const win: LifecycleWindowLike | null =
    'windowTarget' in options
      ? (options.windowTarget ?? null)
      : typeof window !== 'undefined'
        ? (window as unknown as LifecycleWindowLike)
        : null;

  const doc: LifecycleDocumentLike | null =
    'documentTarget' in options
      ? (options.documentTarget ?? null)
      : typeof document !== 'undefined'
        ? (document as unknown as LifecycleDocumentLike)
        : null;

  const pending = new Map<string, string | (() => string | null)>();
  let timerId: ReturnType<typeof setTimeout> | null = null;
  let listenersAttached = false;

  const clearTimer = () => {
    if (timerId !== null) {
      if (win) {
        win.clearTimeout(timerId);
      } else {
        clearTimeout(timerId);
      }
      timerId = null;
    }
  };

  const commitKey = (key: string, entry: string | (() => string | null)): boolean => {
    const storage = getStorage();
    if (!storage) return false;
    try {
      const serialized = typeof entry === 'function' ? entry() : entry;
      if (serialized === null) {
        storage.removeItem(key);
        return true;
      }
      if (!isSafeLocalStorageValue(serialized, maxValueLength)) {
        return false;
      }
      storage.setItem(key, serialized);
      return true;
    } catch {
      // Ignore quota exceeded / private-browsing storage errors
      return false;
    }
  };

  const flush = (key?: string): number => {
    if (key !== undefined) {
      const entry = pending.get(key);
      if (entry === undefined) return 0;
      pending.delete(key);
      if (pending.size === 0) clearTimer();
      return commitKey(key, entry) ? 1 : 0;
    }

    clearTimer();
    if (pending.size === 0) return 0;
    const entries = Array.from(pending.entries());
    pending.clear();
    let written = 0;
    for (const [k, v] of entries) {
      if (commitKey(k, v)) written += 1;
    }
    return written;
  };

  const handlePageHide = () => {
    flush();
  };

  const handleVisibilityChange = () => {
    if (!doc || doc.visibilityState === 'hidden') {
      flush();
    }
  };

  const ensureLifecycleListeners = () => {
    if (listenersAttached) return;
    listenersAttached = true;
    win?.addEventListener?.('pagehide', handlePageHide);
    doc?.addEventListener?.('visibilitychange', handleVisibilityChange);
  };

  const schedule = (key: string, valueOrSerializer: string | (() => string | null)): void => {
    if (!key) return;
    ensureLifecycleListeners();
    pending.set(key, valueOrSerializer);
    clearTimer();
    const setTimer = win ? win.setTimeout.bind(win) : setTimeout;
    timerId = setTimer(() => {
      timerId = null;
      flush();
    }, delayMs);
  };

  const cancel = (key?: string): void => {
    if (key !== undefined) {
      pending.delete(key);
      if (pending.size === 0) clearTimer();
      return;
    }
    pending.clear();
    clearTimer();
  };

  const remove = (key: string): void => {
    cancel(key);
    const storage = getStorage();
    if (!storage) return;
    try {
      storage.removeItem(key);
    } catch {
      // ignore storage errors
    }
  };

  const hasPending = (key?: string): boolean => {
    if (key !== undefined) return pending.has(key);
    return pending.size > 0;
  };

  const destroy = (): void => {
    cancel();
    if (!listenersAttached) return;
    listenersAttached = false;
    win?.removeEventListener?.('pagehide', handlePageHide);
    doc?.removeEventListener?.('visibilitychange', handleVisibilityChange);
  };

  return {schedule, remove, flush, cancel, hasPending, destroy};
}

export const sharedDebouncedStorageWriter = createDebouncedStorageWriter({delayMs: 500});
