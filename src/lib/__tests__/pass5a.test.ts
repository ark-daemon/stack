import assert from 'node:assert/strict';
import test from 'node:test';
import {
  containsEmbeddedImagePayload,
  createDebouncedStorageWriter,
  isSafeLocalStorageValue,
  type LifecycleDocumentLike,
  type LifecycleWindowLike,
  type SafeStorageLike,
} from '../debouncedStorage';
import type {LocalBlobMeta} from '../localReceipts';
import {
  formatStorageBytes,
  planStorageCleanup,
  runStorageJanitor,
} from '../storageJanitor';
import type {Account, Transaction} from '../../types/finance';

function makeTx(overrides: Partial<Transaction>): Transaction {
  return {
    id: overrides.id ?? 'tx_1',
    ownerId: 'u1',
    type: 'expense',
    amount: 120,
    categoryId: 'cat_food',
    categoryName: 'Food',
    merchant: 'Jollibee',
    note: '',
    date: '2026-12-10',
    monthKey: '2026-12',
    currency: 'PHP',
    ...overrides,
  };
}

function makeAcc(overrides: Partial<Account>): Pick<Account, 'id' | 'qrPath'> {
  return {
    id: overrides.id ?? 'acc_1',
    qrPath: overrides.qrPath,
  };
}

function makeBlob(overrides: Partial<LocalBlobMeta> & {path: string}): LocalBlobMeta {
  return {
    path: overrides.path,
    bytes: overrides.bytes ?? 100_000,
    kind: overrides.kind ?? (overrides.path.includes('/wallet-qr/') ? 'wallet_qr' : 'receipt'),
    synced: overrides.synced ?? false,
    createdAt: overrides.createdAt ?? 1_000,
    lastAccessedAt: overrides.lastAccessedAt ?? 1_000,
  };
}

test('Pass 5A: storage janitor purges >30d expired soft-deleted items and orphaned receipt/QR blobs while preserving active, <30d trash, and active QR Ph blobs', () => {
  const nowMs = Date.parse('2026-12-20T12:00:00.000Z');
  const recentDeletedAt = new Date(nowMs - 5 * 86_400_000).toISOString(); // 5 days ago (<30d)
  const expiredDeletedAt = new Date(nowMs - 35 * 86_400_000).toISOString(); // 35 days ago (>30d)

  const activeTransactions = [
    makeTx({id: 'tx_active', receiptPath: 'u1/tx_active.webp'}),
  ];
  const deletedTransactions = [
    makeTx({id: 'tx_trash_recent', receiptPath: 'u1/tx_trash_recent.webp', deletedAt: recentDeletedAt}),
    makeTx({id: 'tx_trash_expired', receiptPath: 'u1/tx_trash_expired.webp', deletedAt: expiredDeletedAt}),
  ];
  const accounts = [
    makeAcc({id: 'acc_gcash', qrPath: 'u1/wallet-qr/acc_gcash-1.webp'}),
  ];

  const localBlobs: LocalBlobMeta[] = [
    makeBlob({path: 'u1/tx_active.webp', bytes: 200_000, synced: false}),
    makeBlob({path: 'u1/tx_trash_recent.webp', bytes: 150_000, synced: false}),
    makeBlob({path: 'u1/tx_trash_expired.webp', bytes: 180_000, synced: false}),
    makeBlob({path: 'u1/tx_orphan_receipt.webp', bytes: 220_000, synced: false}),
    makeBlob({path: 'u1/wallet-qr/acc_gcash-1.webp', bytes: 95_000, kind: 'wallet_qr', synced: false}),
    makeBlob({path: 'u1/wallet-qr/acc_deleted_wallet-9.webp', bytes: 110_000, kind: 'wallet_qr', synced: true}),
  ];

  const plan = planStorageCleanup({
    activeTransactions,
    deletedTransactions,
    accounts,
    localBlobs,
    nowMs,
  });

  // Expired (>30d) soft-deleted transaction purged; <30d kept
  assert.deepEqual(plan.expiredDeletedIds, ['tx_trash_expired']);
  assert.deepEqual(
    plan.keptDeletedTransactions.map((t) => t.id),
    ['tx_trash_recent']
  );

  // Orphaned blobs (expired trash receipt, missing tx receipt, missing wallet QR) swept
  assert.deepEqual(plan.orphanBlobPaths.sort(), [
    'u1/tx_orphan_receipt.webp',
    'u1/tx_trash_expired.webp',
    'u1/wallet-qr/acc_deleted_wallet-9.webp',
  ]);

  // Active receipt, <30d trash receipt, and active offline QR Ph blob are NEVER removed
  assert.ok(!plan.allRemovableBlobPaths.includes('u1/tx_active.webp'));
  assert.ok(!plan.allRemovableBlobPaths.includes('u1/tx_trash_recent.webp'));
  assert.ok(!plan.allRemovableBlobPaths.includes('u1/wallet-qr/acc_gcash-1.webp'));
  assert.equal(plan.bytesToFree, 180_000 + 220_000 + 110_000);
});

test('Pass 5A: LRU cache eviction enforces byte budget on synced remote caches only and never evicts unsynced receipts or active offline QR Ph images', () => {
  const activeTransactions = [
    makeTx({id: 'tx_unsynced', receiptPath: 'u1/unsynced.webp'}),
    makeTx({id: 'tx_cached_old', receiptPath: 'u1/cached_old.webp'}),
    makeTx({id: 'tx_cached_mid', receiptPath: 'u1/cached_mid.webp'}),
    makeTx({id: 'tx_cached_new', receiptPath: 'u1/cached_new.webp'}),
  ];
  const accounts = [
    makeAcc({id: 'acc_gotyme', qrPath: 'u1/wallet-qr/acc_gotyme-1.webp'}),
  ];

  const MB = 1024 * 1024;
  const localBlobs: LocalBlobMeta[] = [
    // Huge unsynced local-only receipt (25 MB) — MUST NEVER be evicted
    makeBlob({path: 'u1/unsynced.webp', bytes: 25 * MB, synced: false, lastAccessedAt: 100}),
    // Active synced offline QR Ph image (10 MB) — MUST NEVER be evicted even when synced
    makeBlob({path: 'u1/wallet-qr/acc_gotyme-1.webp', bytes: 10 * MB, kind: 'wallet_qr', synced: true, lastAccessedAt: 50}),
    // Re-fetchable synced remote receipt caches totaling 36 MB (over 20 MB budget)
    makeBlob({path: 'u1/cached_old.webp', bytes: 12 * MB, synced: true, lastAccessedAt: 1_000}),
    makeBlob({path: 'u1/cached_mid.webp', bytes: 12 * MB, synced: true, lastAccessedAt: 2_000}),
    makeBlob({path: 'u1/cached_new.webp', bytes: 12 * MB, synced: true, lastAccessedAt: 3_000}),
  ];

  // Budget = 20 MB -> must evict oldest two synced caches (old + mid = 24 MB) to drop to 12 MB <= 20 MB
  const lruPlan = planStorageCleanup({
    activeTransactions,
    deletedTransactions: [],
    accounts,
    localBlobs,
    maxCachedBytes: 20 * MB,
  });

  assert.deepEqual(lruPlan.orphanBlobPaths, []);
  assert.deepEqual(lruPlan.lruEvictedBlobPaths, ['u1/cached_old.webp', 'u1/cached_mid.webp']);
  assert.ok(!lruPlan.allRemovableBlobPaths.includes('u1/unsynced.webp'));
  assert.ok(!lruPlan.allRemovableBlobPaths.includes('u1/wallet-qr/acc_gotyme-1.webp'));
  assert.ok(!lruPlan.allRemovableBlobPaths.includes('u1/cached_new.webp'));
  assert.equal(lruPlan.bytesToFree, 24 * MB);

  // Settings "Clear cached images" (aggressiveClearCached: true) clears all synced receipt caches,
  // while STILL protecting unsynced local receipts and active offline QR Ph blobs!
  const aggressivePlan = planStorageCleanup({
    activeTransactions,
    deletedTransactions: [],
    accounts,
    localBlobs,
    aggressiveClearCached: true,
  });

  assert.deepEqual(aggressivePlan.lruEvictedBlobPaths.sort(), [
    'u1/cached_mid.webp',
    'u1/cached_new.webp',
    'u1/cached_old.webp',
  ]);
  assert.ok(!aggressivePlan.allRemovableBlobPaths.includes('u1/unsynced.webp'));
  assert.ok(!aggressivePlan.allRemovableBlobPaths.includes('u1/wallet-qr/acc_gotyme-1.webp'));
  assert.equal(aggressivePlan.bytesToFree, 36 * MB);
});

test('Pass 5A: runStorageJanitor cleans stale legacy keys and embedded image payloads while protecting active localStorage', async () => {
  const store = new Map<string, string>([
    ['stakd_theme_pref', 'dark'],
    ['vela_theme_pref', 'light'], // stale migrated key -> should be removed
    ['stakd_bad_blob_key', '{"img":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA"}'], // invalid embedded image -> removed
    ['sb-project-auth-token', '{"access_token":"keep"}'], // auth key -> untouched
  ]);
  const mockLs = {
    get length() {
      return store.size;
    },
    key(i: number) {
      return Array.from(store.keys())[i] ?? null;
    },
    getItem(k: string) {
      return store.get(k) ?? null;
    },
    removeItem(k: string) {
      store.delete(k);
    },
  };

  const deletedPaths: string[] = [];
  const evictedUrls: string[] = [];
  let purgedKeptCount = -1;
  const nowMs = Date.parse('2026-12-20T12:00:00.000Z');

  const result = await runStorageJanitor({
    userId: 'u1',
    activeTransactions: [],
    deletedTransactions: [
      makeTx({id: 'tx_old', deletedAt: new Date(nowMs - 40 * 86_400_000).toISOString()}),
    ],
    accounts: [],
    nowMs,
    localStorage: mockLs,
    listBlobs: async () => [makeBlob({path: 'u1/orphan.webp', bytes: 64_000})],
    deleteBlobs: async (paths) => {
      deletedPaths.push(...paths);
    },
    evictUrl: (path) => {
      evictedUrls.push(path);
    },
    onPurgeExpiredDeleted: (kept) => {
      purgedKeptCount = kept.length;
    },
  });

  assert.equal(result.expiredDeletedCount, 1);
  assert.equal(purgedKeptCount, 0);
  assert.deepEqual(deletedPaths, ['u1/orphan.webp']);
  assert.deepEqual(evictedUrls, ['u1/orphan.webp']);
  assert.equal(result.freedBytes, 64_000);
  assert.deepEqual(result.removedLocalStorageKeys.sort(), [
    'stakd_bad_blob_key',
    'vela_theme_pref',
  ]);
  assert.equal(store.get('stakd_theme_pref'), 'dark');
  assert.equal(store.get('sb-project-auth-token'), '{"access_token":"keep"}');
  assert.equal(formatStorageBytes(2_516_582), '2.4 MB');
});

test('Pass 5A: debounced storage writer coalesces rapid writes, rejects image payloads, and flushes cleanly on pagehide and visibilitychange', () => {
  const backing = new Map<string, string>();
  let setCount = 0;
  const storage: SafeStorageLike = {
    getItem: (k) => backing.get(k) ?? null,
    setItem: (k, v) => {
      setCount += 1;
      backing.set(k, v);
    },
    removeItem: (k) => {
      backing.delete(k);
    },
  };

  let nextTimerId = 1;
  const timers = new Map<number, () => void>();
  const winListeners = new Map<string, Set<() => void>>();
  const docListeners = new Map<string, Set<() => void>>();

  const win: LifecycleWindowLike = {
    setTimeout(cb) {
      const id = nextTimerId++;
      timers.set(id, cb);
      return id as unknown as ReturnType<typeof setTimeout>;
    },
    clearTimeout(id) {
      timers.delete(id as unknown as number);
    },
    addEventListener(type, fn) {
      const set = winListeners.get(type) ?? new Set();
      set.add(fn);
      winListeners.set(type, set);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    },
  };

  const doc: LifecycleDocumentLike = {
    visibilityState: 'visible',
    addEventListener(type, fn) {
      const set = docListeners.get(type) ?? new Set();
      set.add(fn);
      docListeners.set(type, set);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
  };

  const writer = createDebouncedStorageWriter({
    delayMs: 500,
    storage,
    windowTarget: win,
    documentTarget: doc,
  });

  // 1. Rapid writes coalesce into a single setItem when timer fires
  let serializeCalls = 0;
  writer.schedule('stakd_ws_cache_v1_u1', () => {
    serializeCalls += 1;
    return JSON.stringify({step: 1});
  });
  writer.schedule('stakd_ws_cache_v1_u1', () => {
    serializeCalls += 1;
    return JSON.stringify({step: 2});
  });
  writer.schedule('stakd_ws_cache_v1_u1', () => {
    serializeCalls += 1;
    return JSON.stringify({step: 3});
  });

  assert.equal(setCount, 0);
  assert.equal(serializeCalls, 0);
  assert.equal(writer.hasPending('stakd_ws_cache_v1_u1'), true);
  assert.equal(timers.size, 1);

  for (const fn of Array.from(timers.values())) fn();
  timers.clear();

  assert.equal(serializeCalls, 1);
  assert.equal(setCount, 1);
  assert.equal(backing.get('stakd_ws_cache_v1_u1'), '{"step":3}');

  // 2. pagehide flushes queued writes immediately before tab close
  writer.schedule('stakd_order', JSON.stringify({a: 1}));
  assert.equal(writer.hasPending('stakd_order'), true);
  for (const fn of winListeners.get('pagehide') ?? []) fn();
  assert.equal(writer.hasPending('stakd_order'), false);
  assert.equal(backing.get('stakd_order'), '{"a":1}');

  // 3. visibilitychange to 'hidden' flushes queued writes; 'visible' does not
  writer.schedule('stakd_trash', JSON.stringify([{id: 'tx1'}]));
  doc.visibilityState = 'visible';
  for (const fn of docListeners.get('visibilitychange') ?? []) fn();
  assert.equal(writer.hasPending('stakd_trash'), true);

  doc.visibilityState = 'hidden';
  for (const fn of docListeners.get('visibilitychange') ?? []) fn();
  assert.equal(writer.hasPending('stakd_trash'), false);
  assert.equal(backing.get('stakd_trash'), '[{"id":"tx1"}]');

  // 4. Embedded image data URIs are strictly blocked from landing in localStorage
  const badPayload = '{"qr":"data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA="}';
  assert.equal(containsEmbeddedImagePayload(badPayload), true);
  assert.equal(isSafeLocalStorageValue(badPayload), false);
  writer.schedule('stakd_blocked', badPayload);
  writer.flush();
  assert.equal(backing.has('stakd_blocked'), false);

  // 5. cancel() prevents stale cache writes after sign-out
  writer.schedule('stakd_after_signout', '{"stale":true}');
  writer.cancel();
  assert.equal(writer.hasPending(), false);
  assert.equal(timers.size, 0);

  writer.destroy();
  assert.equal(winListeners.get('pagehide')?.size ?? 0, 0);
  assert.equal(docListeners.get('visibilitychange')?.size ?? 0, 0);
});
