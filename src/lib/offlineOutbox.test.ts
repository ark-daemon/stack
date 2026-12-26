import test from 'node:test';
import assert from 'node:assert/strict';
import {
  coalesceOutboxQueue,
  enqueueOutboxMutation,
  enqueueOutboxMutationsBatch,
  flushOfflineOutbox,
  getOutboxRetryBackoffMs,
  getOutboxStatus,
  getPendingOutboxCount,
  isRetryableNetworkError,
  OUTBOX_MAX_ATTEMPTS,
  resetOutboxForTesting,
  retryPausedOutboxMutations,
  type OutboxMutation,
} from './offlineOutbox';

interface MockStorageEnv {
  lsSetCalls: number;
  lsRemoveCalls: number;
  idbOpenCalls: number;
  idbCloseCalls: number;
  idbTxCalls: number;
  idbPutCalls: number;
  triggerClose: () => void;
  triggerVersionChange: () => void;
  failNextOpen: boolean;
  readLocalStorage: () => OutboxMutation[];
  restore: () => void;
}

function installMockStorage(): MockStorageEnv {
  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevIndexedDB = (globalThis as Record<string, unknown>).indexedDB;
  const lsMap = new Map<string, string>();
  const idbRows = new Map<string, OutboxMutation>();

  const env: MockStorageEnv = {
    lsSetCalls: 0,
    lsRemoveCalls: 0,
    idbOpenCalls: 0,
    idbCloseCalls: 0,
    idbTxCalls: 0,
    idbPutCalls: 0,
    failNextOpen: false,
    triggerClose: () => {},
    triggerVersionChange: () => {},
    readLocalStorage: () => {
      const raw = lsMap.get('stakd_offline_outbox_fallback_v1');
      return raw ? (JSON.parse(raw) as OutboxMutation[]) : [];
    },
    restore: () => {
      if (prevWindow === undefined) {
        delete (globalThis as Record<string, unknown>).window;
      } else {
        (globalThis as Record<string, unknown>).window = prevWindow;
      }
      if (prevIndexedDB === undefined) {
        delete (globalThis as Record<string, unknown>).indexedDB;
      } else {
        (globalThis as Record<string, unknown>).indexedDB = prevIndexedDB;
      }
    },
  };

  (globalThis as Record<string, unknown>).window = {
    localStorage: {
      getItem: (key: string) => lsMap.get(key) ?? null,
      setItem: (key: string, value: string) => {
        env.lsSetCalls += 1;
        lsMap.set(key, value);
      },
      removeItem: (key: string) => {
        env.lsRemoveCalls += 1;
        lsMap.delete(key);
      },
    },
  };

  (globalThis as Record<string, unknown>).indexedDB = {
    open: () => {
      env.idbOpenCalls += 1;
      const req: Record<string, unknown> = {};
      if (env.failNextOpen) {
        env.failNextOpen = false;
        queueMicrotask(() => {
          const onerror = req.onerror as (() => void) | undefined;
          onerror?.();
        });
        return req;
      }

      const db: Record<string, unknown> = {
        objectStoreNames: {contains: () => true},
        createObjectStore: () => {},
        transaction: () => {
          env.idbTxCalls += 1;
          const tx: Record<string, unknown> = {
            error: null,
            objectStore: () => ({
              clear: () => {
                idbRows.clear();
              },
              put: (item: OutboxMutation) => {
                env.idbPutCalls += 1;
                idbRows.set(item.path, item);
              },
              getAll: () => {
                const getAllReq: Record<string, unknown> = {
                  result: Array.from(idbRows.values()),
                };
                queueMicrotask(() => {
                  const onsuccess = getAllReq.onsuccess as (() => void) | undefined;
                  onsuccess?.();
                });
                return getAllReq;
              },
            }),
          };
          queueMicrotask(() => {
            const oncomplete = tx.oncomplete as (() => void) | undefined;
            oncomplete?.();
          });
          return tx;
        },
        close: () => {
          env.idbCloseCalls += 1;
        },
      };

      env.triggerClose = () => {
        const onclose = db.onclose as (() => void) | undefined;
        onclose?.();
      };
      env.triggerVersionChange = () => {
        const onversionchange = db.onversionchange as (() => void) | undefined;
        onversionchange?.();
      };

      req.result = db;
      queueMicrotask(() => {
        const onsuccess = req.onsuccess as (() => void) | undefined;
        onsuccess?.();
      });
      return req;
    },
  };

  return env;
}

async function flushMicrotasks(turns = 10): Promise<void> {
  for (let i = 0; i < turns; i += 1) {
    await Promise.resolve();
  }
}

test('coalesceOutboxQueue merges set + update into single set with newest timestamp', () => {
  const first: OutboxMutation = {
    id: '1',
    path: 'users/u1/transactions/tx1',
    op: 'set',
    data: {amount: 100, note: 'coffee'},
    updatedAt: '2026-12-24T10:00:00.000Z',
    createdAt: 1000,
    attempts: 0,
  };
  const second: OutboxMutation = {
    id: '2',
    path: 'users/u1/transactions/tx1',
    op: 'update',
    data: {note: 'iced latte'},
    updatedAt: '2026-12-24T10:01:00.000Z',
    createdAt: 2000,
    attempts: 0,
  };
  const result = coalesceOutboxQueue([first], second);
  assert.equal(result.length, 1);
  assert.equal(result[0].op, 'set');
  assert.deepEqual(result[0].data, {amount: 100, note: 'iced latte'});
  assert.equal(result[0].updatedAt, '2026-12-24T10:01:00.000Z');
});

test('coalesceOutboxQueue ensures deletes win over prior edits', () => {
  const edit: OutboxMutation = {
    id: '1',
    path: 'users/u1/accounts/a1',
    op: 'update',
    data: {balance: 500},
    updatedAt: '2026-12-24T10:00:00.000Z',
    createdAt: 1000,
    attempts: 0,
  };
  const del: OutboxMutation = {
    id: '2',
    path: 'users/u1/accounts/a1',
    op: 'delete',
    updatedAt: '2026-12-24T10:00:05.000Z',
    createdAt: 1500,
    attempts: 0,
  };
  const result = coalesceOutboxQueue([edit], del);
  assert.equal(result.length, 1);
  assert.equal(result[0].op, 'delete');
});

test('coalesceOutboxQueue preserves distinct paths in order', () => {
  const a: OutboxMutation = {
    id: '1',
    path: 'users/u1/transactions/tx1',
    op: 'set',
    data: {amount: 100},
    updatedAt: '2026-12-24T10:00:00.000Z',
    createdAt: 1000,
    attempts: 0,
  };
  const b: OutboxMutation = {
    id: '2',
    path: 'users/u1/transactions/tx2',
    op: 'set',
    data: {amount: 200},
    updatedAt: '2026-12-24T10:00:01.000Z',
    createdAt: 1001,
    attempts: 0,
  };
  const result = coalesceOutboxQueue([a], b);
  assert.equal(result.length, 2);
  assert.equal(result[0].path, 'users/u1/transactions/tx1');
  assert.equal(result[1].path, 'users/u1/transactions/tx2');
});

test('coalesceOutboxQueue clears paused and nextRetryAt on newer mutation', () => {
  const paused: OutboxMutation = {
    id: '1',
    path: 'users/u1/transactions/tx1',
    op: 'set',
    data: {amount: 100},
    updatedAt: '2026-12-24T10:00:00.000Z',
    createdAt: 1000,
    attempts: OUTBOX_MAX_ATTEMPTS,
    paused: true,
    nextRetryAt: 999999,
    lastError: 'Failed to fetch',
  };
  const fresher: OutboxMutation = {
    id: '2',
    path: 'users/u1/transactions/tx1',
    op: 'update',
    data: {note: 'fixed'},
    updatedAt: '2026-12-24T10:02:00.000Z',
    createdAt: 2000,
    attempts: 0,
  };
  const result = coalesceOutboxQueue([paused], fresher);
  assert.equal(result.length, 1);
  assert.equal(result[0].attempts, 0);
  assert.equal(result[0].paused, undefined);
  assert.equal(result[0].nextRetryAt, undefined);
  assert.equal(result[0].lastError, undefined);
});

test('isRetryableNetworkError distinguishes transient network failures from RLS/schema errors', () => {
  assert.equal(isRetryableNetworkError(new TypeError('Failed to fetch')), true);
  assert.equal(isRetryableNetworkError(new TypeError('Load failed')), true);
  assert.equal(isRetryableNetworkError({status: 503, message: 'Service Unavailable'}), true);
  assert.equal(isRetryableNetworkError({status: 429, message: 'Too Many Requests'}), true);
  assert.equal(isRetryableNetworkError({code: '42501', message: 'permission denied'}), false);
  assert.equal(isRetryableNetworkError({code: '22P02', message: 'invalid input syntax'}), false);
  assert.equal(isRetryableNetworkError({status: 400, message: 'Bad request'}), false);
});

test('flushOfflineOutbox delivers queued mutations once and retains retryable failures', async () => {
  resetOutboxForTesting();
  enqueueOutboxMutation({
    path: 'users/u1/transactions/ok',
    op: 'set',
    data: {amount: 180},
  });
  enqueueOutboxMutation({
    path: 'users/u1/transactions/retry',
    op: 'set',
    data: {amount: 420},
  });
  assert.equal(getPendingOutboxCount(), 2);

  const delivered: string[] = [];
  const res = await flushOfflineOutbox(async (mutation) => {
    if (mutation.path.endsWith('/retry')) {
      throw new TypeError('Failed to fetch');
    }
    delivered.push(mutation.path);
  });

  assert.deepEqual(delivered, ['users/u1/transactions/ok']);
  assert.equal(res.flushed, 1);
  assert.equal(res.remaining, 1);
  assert.equal(getPendingOutboxCount(), 1);
  resetOutboxForTesting();
});

test('flushOfflineOutbox applies exponential backoff and pauses (without dropping) at MAX_ATTEMPTS', async () => {
  const storage = installMockStorage();
  try {
    resetOutboxForTesting();
    enqueueOutboxMutation({
      path: 'users/u1/transactions/precious',
      op: 'set',
      data: {amount: 12500},
    });
    await flushMicrotasks();

    let now = 1_000_000;
    let execCalls = 0;
    const failingExecutor = async () => {
      execCalls += 1;
      throw new TypeError('Failed to fetch');
    };

    for (let attempt = 0; attempt < OUTBOX_MAX_ATTEMPTS; attempt += 1) {
      // Auto-flush right after previous failure should skip due to backoff
      if (attempt > 0) {
        const beforeBackoff = await flushOfflineOutbox(failingExecutor, {now: now - 1});
        assert.equal(beforeBackoff.flushed, 0);
        assert.equal(beforeBackoff.remaining, 1);
        assert.equal(execCalls, attempt, `should skip attempt ${attempt + 1} before backoff elapses`);
      }

      const res = await flushOfflineOutbox(failingExecutor, {now});
      assert.equal(res.flushed, 0);
      assert.equal(res.remaining, 1);
      assert.equal(execCalls, attempt + 1);

      const persisted = storage.readLocalStorage();
      assert.equal(persisted.length, 1);
      assert.equal(persisted[0].attempts, attempt + 1);
      assert.equal(persisted[0].lastError, 'Failed to fetch');

      if (attempt + 1 < OUTBOX_MAX_ATTEMPTS) {
        const expectedDelay = getOutboxRetryBackoffMs(attempt);
        assert.equal(persisted[0].paused, false);
        assert.equal(persisted[0].nextRetryAt, now + expectedDelay);
        now += expectedDelay;
      } else {
        assert.equal(persisted[0].paused, true);
        assert.equal(persisted[0].nextRetryAt, undefined);
      }
    }

    // Subsequent automatic flushes (even hours later) must skip the paused mutation and avoid storage writes
    const lsBefore = storage.lsSetCalls;
    const txBefore = storage.idbTxCalls;
    for (let i = 0; i < 5; i += 1) {
      const skipped = await flushOfflineOutbox(failingExecutor, {now: now + 3_600_000 * (i + 1)});
      assert.equal(skipped.flushed, 0);
      assert.equal(skipped.remaining, 1);
    }
    assert.equal(execCalls, OUTBOX_MAX_ATTEMPTS);
    assert.equal(storage.lsSetCalls, lsBefore);
    assert.equal(storage.idbTxCalls, txBefore);
    assert.equal(getOutboxStatus().lastError, 'Failed to fetch');

    // Explicit manual retry via includePaused delivers the paused mutation
    const delivered: string[] = [];
    const manual = await flushOfflineOutbox(
      async (m) => {
        delivered.push(m.path);
      },
      {includePaused: true, now: now + 10_000}
    );
    assert.equal(manual.flushed, 1);
    assert.equal(manual.remaining, 0);
    assert.deepEqual(delivered, ['users/u1/transactions/precious']);
  } finally {
    resetOutboxForTesting();
    storage.restore();
  }
});

test('retryPausedOutboxMutations unpauses quarantined items and resets attempts', async () => {
  const storage = installMockStorage();
  try {
    resetOutboxForTesting();
    enqueueOutboxMutation({
      path: 'users/u1/transactions/q1',
      op: 'set',
      data: {amount: 500},
    });
    await flushMicrotasks();

    let now = 2_000_000;
    for (let i = 0; i < OUTBOX_MAX_ATTEMPTS; i += 1) {
      await flushOfflineOutbox(
        async () => {
          throw new TypeError('Failed to fetch');
        },
        {now, forceRetry: true}
      );
      now += 1000;
    }
    assert.equal(storage.readLocalStorage()[0].paused, true);

    const resumed = retryPausedOutboxMutations();
    assert.equal(resumed, 1);
    assert.equal(retryPausedOutboxMutations(), 0);
    const afterResume = storage.readLocalStorage()[0];
    assert.equal(afterResume.paused, undefined);
    assert.equal(afterResume.attempts, 0);

    const res = await flushOfflineOutbox(async () => {}, {now: now + 1000});
    assert.equal(res.flushed, 1);
    assert.equal(res.remaining, 0);
  } finally {
    resetOutboxForTesting();
    storage.restore();
  }
});

test('enqueueOutboxMutationsBatch coalesces in memory and persists exactly once', async () => {
  const storage = installMockStorage();
  try {
    resetOutboxForTesting();

    // Empty batch is a no-op
    assert.deepEqual(enqueueOutboxMutationsBatch([]), []);
    await flushMicrotasks();
    assert.equal(storage.lsSetCalls, 0);
    assert.equal(storage.idbTxCalls, 0);

    const items = Array.from({length: 20}, (_, i) => ({
      path: `users/u1/transactions/tx${i}`,
      op: 'set' as const,
      data: {amount: i},
    }));
    enqueueOutboxMutationsBatch(items);
    await flushMicrotasks();

    assert.equal(getPendingOutboxCount(), 20);
    assert.equal(storage.lsSetCalls, 1);
    assert.equal(storage.idbOpenCalls, 1);
    assert.equal(storage.idbCloseCalls, 0);
    assert.equal(storage.idbTxCalls, 1);
    assert.equal(storage.idbPutCalls, 20);

    // Coalescing same-path ops within a single batch still persists once
    storage.lsSetCalls = 0;
    storage.idbTxCalls = 0;
    storage.idbPutCalls = 0;
    enqueueOutboxMutationsBatch([
      {path: 'users/u1/transactions/tx0', op: 'update', data: {note: 'first'}},
      {path: 'users/u1/transactions/tx0', op: 'update', data: {note: 'second'}},
    ]);
    await flushMicrotasks();

    assert.equal(getPendingOutboxCount(), 20);
    assert.equal(storage.lsSetCalls, 1);
    assert.equal(storage.idbOpenCalls, 1, 'cached IDB handle must be reused');
    assert.equal(storage.idbTxCalls, 1);
    const tx0 = storage.readLocalStorage().find((m) => m.path.endsWith('/tx0'));
    assert.equal(tx0?.data?.note, 'second');
  } finally {
    resetOutboxForTesting();
    storage.restore();
  }
});

test('cached IDBDatabase handle clears on close, versionchange, and failed open', async () => {
  const storage = installMockStorage();
  try {
    resetOutboxForTesting();

    // First open fails -> cache must clear so next write retries opening
    storage.failNextOpen = true;
    enqueueOutboxMutation({path: 'users/u1/transactions/a', op: 'set', data: {amount: 1}});
    await flushMicrotasks();
    assert.equal(storage.idbOpenCalls, 1);

    // Second write succeeds and caches the handle
    enqueueOutboxMutation({path: 'users/u1/transactions/b', op: 'set', data: {amount: 2}});
    await flushMicrotasks();
    assert.equal(storage.idbOpenCalls, 2);

    // Third write reuses cached handle
    enqueueOutboxMutation({path: 'users/u1/transactions/c', op: 'set', data: {amount: 3}});
    await flushMicrotasks();
    assert.equal(storage.idbOpenCalls, 2);
    assert.equal(storage.idbCloseCalls, 0);

    // Unexpected close clears cache
    storage.triggerClose();
    enqueueOutboxMutation({path: 'users/u1/transactions/d', op: 'set', data: {amount: 4}});
    await flushMicrotasks();
    assert.equal(storage.idbOpenCalls, 3);

    // versionchange closes handle and clears cache
    storage.triggerVersionChange();
    assert.equal(storage.idbCloseCalls, 1);
    enqueueOutboxMutation({path: 'users/u1/transactions/e', op: 'set', data: {amount: 5}});
    await flushMicrotasks();
    assert.equal(storage.idbOpenCalls, 4);
  } finally {
    resetOutboxForTesting();
    storage.restore();
  }
});

test('flushOfflineOutbox supports executeBatch and falls back per-item on failure', async () => {
  const storage = installMockStorage();
  try {
    resetOutboxForTesting();
    enqueueOutboxMutationsBatch([
      {path: 'users/u1/transactions/b1', op: 'set', data: {amount: 10}},
      {path: 'users/u1/transactions/b2', op: 'set', data: {amount: 20}},
    ]);
    await flushMicrotasks();

    let batchCalls = 0;
    let itemCalls = 0;
    const res1 = await flushOfflineOutbox(
      async () => {
        itemCalls += 1;
      },
      {
        executeBatch: async (batch) => {
          batchCalls += 1;
          assert.equal(batch.length, 2);
        },
      }
    );
    assert.equal(res1.flushed, 2);
    assert.equal(res1.remaining, 0);
    assert.equal(batchCalls, 1);
    assert.equal(itemCalls, 0);

    // When executeBatch throws, per-item fallback delivers valid mutations and isolates bad ones
    enqueueOutboxMutationsBatch([
      {path: 'users/u1/transactions/good', op: 'set', data: {amount: 30}},
      {path: 'users/u1/transactions/bad-perm', op: 'set', data: {amount: 40}},
      {path: 'users/u1/transactions/bad-net', op: 'set', data: {amount: 50}},
    ]);
    await flushMicrotasks();

    const delivered: string[] = [];
    const res2 = await flushOfflineOutbox(
      async (m) => {
        if (m.path.endsWith('/bad-perm')) {
          throw Object.assign(new Error('permission denied'), {code: '42501'});
        }
        if (m.path.endsWith('/bad-net')) {
          throw new TypeError('Failed to fetch');
        }
        delivered.push(m.path);
      },
      {
        executeBatch: async () => {
          throw new Error('batch failed');
        },
      }
    );

    assert.deepEqual(delivered, ['users/u1/transactions/good']);
    assert.equal(res2.flushed, 1);
    assert.equal(res2.remaining, 1);
    assert.equal(storage.readLocalStorage()[0].path, 'users/u1/transactions/bad-net');
  } finally {
    resetOutboxForTesting();
    storage.restore();
  }
});
