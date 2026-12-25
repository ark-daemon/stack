import React from 'react';

const RELOAD_STORAGE_KEY = 'stakd_chunk_reload_at';
const RELOAD_COOLDOWN_MS = 15_000;
const RETRY_DELAY_MS = 250;
const CLEANUP_TIMEOUT_MS = 800;

/**
 * Detects dynamic ES module / Vite preload failures caused by a stale cached
 * index.html pointing at hashed chunks replaced by a newer deployment.
 */
export function isChunkLoadError(err: unknown): boolean {
  if (!err) return false;
  const name =
    typeof err === 'object' && 'name' in err && typeof err.name === 'string'
      ? err.name
      : '';
  const message =
    typeof err === 'string'
      ? err
      : typeof err === 'object' && 'message' in err && typeof err.message === 'string'
        ? err.message
        : '';

  if (name === 'ChunkLoadError') return true;
  if (!message) return false;

  return (
    /importing a module script failed/i.test(message) ||
    /failed to fetch dynamically imported module/i.test(message) ||
    /error loading dynamically imported module/i.test(message) ||
    /unable to preload css/i.test(message) ||
    /loading chunk\s+[\w-]+\s+failed/i.test(message)
  );
}

/**
 * Testable cooldown check so automatic chunk-failure reloads run at most once
 * within `cooldownMs` instead of looping endlessly.
 */
export function shouldAttemptChunkReload(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null,
  nowMs: number,
  force = false,
  cooldownMs = RELOAD_COOLDOWN_MS
): boolean {
  if (force) return true;
  if (!storage) return false;
  try {
    const raw = storage.getItem(RELOAD_STORAGE_KEY);
    if (raw) {
      const last = Number(raw);
      if (Number.isFinite(last) && nowMs - last < cooldownMs) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

function recordReloadTimestamp(nowMs: number) {
  try {
    window.sessionStorage.setItem(RELOAD_STORAGE_KEY, String(nowMs));
  } catch {
    // Ignore private-mode / restricted storage errors
  }
}

async function clearStalePwaCaches(): Promise<void> {
  const tasks: Promise<unknown>[] = [];

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    tasks.push(
      navigator.serviceWorker
        .getRegistrations()
        .then(async (regs) => {
          for (const reg of regs) {
            try {
              await reg.update();
            } catch {
              // Ignore offline / network update failures
            }
            if (reg.waiting) {
              reg.waiting.postMessage({type: 'SKIP_WAITING'});
            }
          }
        })
        .catch(() => {})
    );
  }

  if (typeof caches !== 'undefined') {
    tasks.push(
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter(
                (key) =>
                  key === 'lazy-feature-chunks' || key.startsWith('workbox-precache')
              )
              .map((key) => caches.delete(key).catch(() => false))
          )
        )
        .catch(() => {})
    );
  }

  if (tasks.length === 0) return;

  await Promise.race([
    Promise.allSettled(tasks),
    new Promise<void>((resolve) => {
      window.setTimeout(resolve, CLEANUP_TIMEOUT_MS);
    }),
  ]);
}

let inFlightRecovery = false;

/**
 * Updates the service worker, optionally clears stale Workbox precache & lazy
 * chunk caches (when `force === true`), and reloads the page once.
 * Returns `true` if a reload was initiated, `false` if skipped (offline or cooldown).
 */
export async function recoverFromStaleBuild(force = false): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (inFlightRecovery && !force) return true;
  if (!force && typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }

  let storage: Storage | null = null;
  try {
    storage = window.sessionStorage;
  } catch {
    storage = null;
  }

  const now = Date.now();
  if (!shouldAttemptChunkReload(storage, now, force)) {
    return false;
  }

  inFlightRecovery = true;
  recordReloadTimestamp(now);

  try {
    if (force) {
      await clearStalePwaCaches();
    } else if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      await Promise.race([
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) =>
            Promise.allSettled(
              regs.map((reg) => {
                if (reg.waiting) reg.waiting.postMessage({type: 'SKIP_WAITING'});
                return reg.update().catch(() => {});
              })
            )
          )
          .catch(() => {}),
        new Promise<void>((resolve) => window.setTimeout(resolve, CLEANUP_TIMEOUT_MS)),
      ]);
    }
  } finally {
    window.location.reload();
  }

  return true;
}

/**
 * Drop-in replacement for `React.lazy` that retries transient chunk fetch
 * failures once and triggers a single-shot reload when a deploy invalidated
 * an older cached bundle on iOS/desktop PWAs.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithRetry<T extends React.ComponentType<any>>(
  importer: () => Promise<{default: T}>
): React.LazyExoticComponent<T> {
  return React.lazy(async () => {
    try {
      return await importer();
    } catch (firstErr) {
      if (!isChunkLoadError(firstErr)) throw firstErr;

      // Absorb transient iOS wake-from-background network hiccups with one short retry
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));

      try {
        return await importer();
      } catch (secondErr) {
        if (isChunkLoadError(secondErr)) {
          const initiated = await recoverFromStaleBuild(false);
          if (initiated) {
            // Keep Suspense showing fallback while the reload swaps in the fresh build
            return new Promise<{default: T}>(() => {});
          }
        }
        throw secondErr;
      }
    }
  });
}
