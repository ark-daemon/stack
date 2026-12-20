import assert from 'node:assert/strict';
import test from 'node:test';
import {buildInstitutionSearchResults} from '../institutionSearch';
import {
  __getLocalReceiptFallbackSize,
  __resetLocalReceiptStateForTest,
  getLocalReceiptBlob,
  putLocalReceiptBlob,
} from '../localReceipts';
import {
  clearCachedReceiptUrls,
  evictCachedReceiptUrl,
  resolveReceiptUrl,
  uploadReceiptBlob,
} from '../receiptStorage';
import {computeKeyboardViewportMetrics} from '../triggerOrigin';
import {INSTITUTION_DIRECTORY} from '../../types/finance';

test('Pass 5B: bank search returns category-grouped sections when empty and a single flat unified list with category metadata when query is non-empty', () => {
  const emptyResult = buildInstitutionSearchResults(INSTITUTION_DIRECTORY, '   ');
  assert.equal(emptyResult.mode, 'grouped');
  assert.ok(emptyResult.sections.length > 1, 'Expected multiple category sections when query is empty');

  const cashResult = buildInstitutionSearchResults(INSTITUTION_DIRECTORY, 'cash');
  assert.equal(cashResult.mode, 'flat');
  assert.ok(cashResult.items.length >= 2, 'Expected multiple matches for "cash"');

  const names = cashResult.items.map((item) => item.name.toLowerCase());
  assert.ok(names.some((n) => n.includes('gcash')), 'Expected GCash in flat results');
  assert.ok(
    cashResult.items.every((item) => typeof item.group === 'string' && item.group.length > 0),
    'Every flat result must preserve its category group label'
  );
  // Confirm matches span multiple distinct categories yet are flattened into one list
  const distinctGroups = new Set(cashResult.items.map((item) => item.group));
  assert.ok(distinctGroups.size >= 2, 'Expected matches across multiple categories in one flat list');
});

test('Pass 5B: visualViewport keyboard offset handles normal state, iOS offsetTop keyboard open, Android keyboard open, and reset to 0', () => {
  // Normal state (no keyboard)
  const normal = computeKeyboardViewportMetrics({
    innerHeight: 932,
    viewportHeight: 932,
    viewportOffsetTop: 0,
  });
  assert.equal(normal.keyboardOffset, 0);
  assert.equal(normal.isKeyboardOpen, false);
  assert.equal(normal.maxHeightPx, null);

  // iOS Safari keyboard open with non-zero vv.offsetTop
  const iosOpen = computeKeyboardViewportMetrics({
    innerHeight: 932,
    viewportHeight: 540,
    viewportOffsetTop: 44,
  });
  assert.equal(iosOpen.keyboardOffset, 348);
  assert.equal(iosOpen.isKeyboardOpen, true);
  assert.equal(iosOpen.maxHeightPx, 524);

  // Android Chrome keyboard open with vv.offsetTop === 0
  const androidOpen = computeKeyboardViewportMetrics({
    innerHeight: 844,
    viewportHeight: 500,
    viewportOffsetTop: 0,
  });
  assert.equal(androidOpen.keyboardOffset, 344);
  assert.equal(androidOpen.isKeyboardOpen, true);
  assert.equal(androidOpen.maxHeightPx, 484);

  // Reset back to 0 when keyboard dismisses
  const dismissed = computeKeyboardViewportMetrics({
    innerHeight: 932,
    viewportHeight: 932,
    viewportOffsetTop: 0,
  });
  assert.equal(dismissed.keyboardOffset, 0);
  assert.equal(dismissed.isKeyboardOpen, false);
  assert.equal(dismissed.maxHeightPx, null);
});

test('Pass 5B: localReceipts skips memoryFallback when IndexedDB succeeds, and receiptUrlCache revokes objectURLs on replace, eviction, and clear', async () => {
  // 1. Mock healthy IndexedDB
  const blobStoreMap = new Map<string, unknown>();
  const metaStoreMap = new Map<string, unknown>();

  const makeStore = (map: Map<string, unknown>) => ({
    put(value: unknown, key: string) {
      map.set(key, value);
    },
    get(key: string) {
      const req: {result?: unknown; onsuccess?: () => void; onerror?: () => void} = {};
      queueMicrotask(() => {
        req.result = map.get(key);
        req.onsuccess?.();
      });
      return req;
    },
    delete(key: string) {
      map.delete(key);
    },
  });

  const fakeDb = {
    objectStoreNames: {
      contains: (name: string) => name === 'blobs' || name === 'meta',
    },
    transaction(storeNames: string | string[]) {
      const tx: {
        objectStore: (name: string) => ReturnType<typeof makeStore>;
        oncomplete?: () => void;
        onerror?: () => void;
      } = {
        objectStore(name: string) {
          return name === 'meta' ? makeStore(metaStoreMap) : makeStore(blobStoreMap);
        },
      };
      void storeNames;
      queueMicrotask(() => tx.oncomplete?.());
      return tx;
    },
  };

  const origIndexedDB = (globalThis as Record<string, unknown>).indexedDB;
  const origCreateObjectURL = URL.createObjectURL;
  const origRevokeObjectURL = URL.revokeObjectURL;
  const revokedUrls: string[] = [];
  let urlSeq = 0;

  try {
    __resetLocalReceiptStateForTest();
    clearCachedReceiptUrls();

    (globalThis as Record<string, unknown>).indexedDB = {
      open() {
        const req: {
          result?: unknown;
          onsuccess?: () => void;
          onerror?: () => void;
          onupgradeneeded?: () => void;
        } = {};
        queueMicrotask(() => {
          req.result = fakeDb;
          req.onsuccess?.();
        });
        return req;
      },
    };

    URL.createObjectURL = () => `blob:stakd-test-${++urlSeq}`;
    URL.revokeObjectURL = (url: string) => {
      revokedUrls.push(url);
    };

    const sampleBlob = new Blob(['receipt-bytes'], {type: 'image/webp'});
    await putLocalReceiptBlob('u1/tx_1.webp', sampleBlob, {synced: false});
    const fetched = await getLocalReceiptBlob('u1/tx_1.webp');
    assert.ok(fetched instanceof Blob);
    assert.equal(
      __getLocalReceiptFallbackSize(),
      0,
      'memoryFallback must stay empty when IndexedDB succeeds'
    );

    // 2. Test objectURL revocation on upload -> replace -> resolve -> evict -> clear
    const firstUpload = await uploadReceiptBlob({
      path: 'u1/tx_cache.webp',
      blob: sampleBlob,
      mime: 'image/webp',
      useSupabase: false,
    });
    assert.equal(firstUpload.ok, true);
    const firstUrl = firstUpload.ok ? firstUpload.previewUrl : '';

    // Replacing the same path must revoke the previous objectURL
    const secondUpload = await uploadReceiptBlob({
      path: 'u1/tx_cache.webp',
      blob: new Blob(['updated-bytes'], {type: 'image/webp'}),
      mime: 'image/webp',
      useSupabase: false,
    });
    assert.equal(secondUpload.ok, true);
    const secondUrl = secondUpload.ok ? secondUpload.previewUrl : '';
    assert.ok(revokedUrls.includes(firstUrl), 'Expected previous objectURL to be revoked on replace');

    // Explicit eviction must revoke the active objectURL
    evictCachedReceiptUrl('u1/tx_cache.webp');
    assert.ok(revokedUrls.includes(secondUrl), 'Expected objectURL to be revoked on evict');

    // Resolving from local IDB caches a fresh objectURL, and clearCachedReceiptUrls revokes it
    const resolvedUrl = await resolveReceiptUrl({
      path: 'u1/tx_1.webp',
      useSupabase: false,
      preferLocal: true,
    });
    assert.ok(resolvedUrl && resolvedUrl.startsWith('blob:stakd-test-'));
    clearCachedReceiptUrls();
    assert.ok(
      resolvedUrl !== null && revokedUrls.includes(resolvedUrl),
      'Expected objectURL to be revoked on clearCachedReceiptUrls'
    );
  } finally {
    clearCachedReceiptUrls();
    __resetLocalReceiptStateForTest();
    if (origIndexedDB === undefined) {
      delete (globalThis as Record<string, unknown>).indexedDB;
    } else {
      (globalThis as Record<string, unknown>).indexedDB = origIndexedDB;
    }
    URL.createObjectURL = origCreateObjectURL;
    URL.revokeObjectURL = origRevokeObjectURL;
  }
});
