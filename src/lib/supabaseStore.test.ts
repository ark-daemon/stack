import test from 'node:test';
import assert from 'node:assert/strict';
import type {User} from '@supabase/supabase-js';
import {mapSupabaseUser} from './supabase';
import {
  applyCacheDelete,
  applyCacheSet,
  buildSpacePatchRow,
  collection,
  createOptimisticCache,
  db,
  doc,
  hydrateStoreFromLocalCache,
  onSnapshot,
  parseStorePath,
  query,
  resetStoreCache,
  rollbackCacheMutation,
  scopeKeyForTarget,
  serverTimestamp,
  setDoc,
  spaceDocToRow,
  spaceRowToDoc,
  stripServerTimestamps,
  where,
} from './supabaseStore';

test('parseStorePath maps personal profiles, personal collections, spaces, and shared collections', () => {
  assert.deepEqual(parseStorePath(['users', 'u1']), {kind: 'user_profile', uid: 'u1'});
  assert.deepEqual(parseStorePath(['users/u1/accounts']), {
    kind: 'user_collection',
    uid: 'u1',
    col: 'accounts',
  });
  assert.deepEqual(parseStorePath(['users', 'u1', 'transactions', 'tx_1']), {
    kind: 'user_doc',
    uid: 'u1',
    col: 'transactions',
    id: 'tx_1',
  });
  assert.deepEqual(parseStorePath(['spaces']), {kind: 'spaces_collection'});
  assert.deepEqual(parseStorePath(['spaces', 'spc_1']), {kind: 'space_doc', spaceId: 'spc_1'});
  assert.deepEqual(parseStorePath(['spaces/spc_1/goals']), {
    kind: 'space_collection',
    spaceId: 'spc_1',
    col: 'goals',
  });
  assert.deepEqual(parseStorePath(['spaces', 'spc_1', 'accounts', 'acc_9']), {
    kind: 'space_doc_record',
    spaceId: 'spc_1',
    col: 'accounts',
    id: 'acc_9',
  });
  assert.throws(() => parseStorePath(['unknown', '123']), /Unsupported store path/);
});

test('spaceRowToDoc and spaceDocToRow round-trip TogetherSpace fields accurately', () => {
  const row = {
    id: 'spc_123',
    name: 'Home Budget',
    created_by: 'u1',
    member_ids: ['u1', 'u2'],
    member_names: {u1: 'Alex', u2: 'Sam'},
    member_roles: {u1: 'owner', u2: 'member'},
    primary_currency: 'PHP',
    invite_code: 'AB12CD',
    status: 'active',
    created_at: '2026-11-25T00:00:00.000Z',
    updated_at: '2026-11-25T01:00:00.000Z',
  };

  const doc = spaceRowToDoc(row);
  assert.equal(doc.name, 'Home Budget');
  assert.equal(doc.createdBy, 'u1');
  assert.deepEqual(doc.memberIds, ['u1', 'u2']);
  assert.equal(doc.inviteCode, 'AB12CD');
  assert.equal(doc.primaryCurrency, 'PHP');

  const roundTrip = spaceDocToRow('spc_123', doc);
  assert.deepEqual(roundTrip, {
    id: 'spc_123',
    name: 'Home Budget',
    created_by: 'u1',
    member_ids: ['u1', 'u2'],
    member_names: {u1: 'Alex', u2: 'Sam'},
    member_roles: {u1: 'owner', u2: 'member'},
    primary_currency: 'PHP',
    invite_code: 'AB12CD',
    status: 'active',
  });
});

test('buildSpacePatchRow maps only provided camelCase fields to Postgres columns', () => {
  const patch = buildSpacePatchRow({
    name: 'Trip Fund',
    memberNames: {u1: 'Alex'},
  });
  assert.equal(patch.name, 'Trip Fund');
  assert.deepEqual(patch.member_names, {u1: 'Alex'});
  assert.equal('created_by' in patch, false);
  assert.equal('invite_code' in patch, false);
  assert.equal(typeof patch.updated_at, 'string');
});

test('stripServerTimestamps replaces sentinel objects and drops undefined values', () => {
  const fixedNow = '2026-11-25T07:00:00.000Z';
  const cleaned = stripServerTimestamps(
    {
      merchant: 'Coffee',
      note: undefined,
      createdAt: serverTimestamp(),
      nested: [{updatedAt: serverTimestamp()}],
    },
    fixedNow
  );

  assert.deepEqual(cleaned, {
    merchant: 'Coffee',
    createdAt: fixedNow,
    nested: [{updatedAt: fixedNow}],
  });
});

test('mapSupabaseUser extracts uid, email, displayName, and photoURL', () => {
  const fakeUser = {
    id: 'uuid-123',
    email: 'alex@example.com',
    user_metadata: {
      full_name: 'Alex Rivera',
      avatar_url: 'https://example.com/avatar.png',
    },
  } as unknown as User;

  assert.deepEqual(mapSupabaseUser(fakeUser), {
    uid: 'uuid-123',
    email: 'alex@example.com',
    displayName: 'Alex Rivera',
    photoURL: 'https://example.com/avatar.png',
  });
  assert.equal(mapSupabaseUser(null), null);
});

test('optimistic cache set, delete, and rollback preserve docs and collection state', () => {
  const cache = createOptimisticCache();
  const txRef = doc(db, 'users', 'u1', 'transactions', 'tx_1');
  const scopeKey = scopeKeyForTarget(collection(db, 'users/u1/transactions').target);

  const setSnap = applyCacheSet(cache, txRef, {merchant: 'Coffee', amount: 180});
  assert.equal(cache.docs.get(txRef.path)?.merchant, 'Coffee');
  assert.equal(cache.collections.get(scopeKey)?.get('tx_1')?.amount, 180);

  const updateSnap = applyCacheSet(cache, txRef, {merchant: 'Matcha', amount: 220});
  assert.equal(cache.collections.get(scopeKey)?.get('tx_1')?.merchant, 'Matcha');

  // Simulate rollback on failed network write
  rollbackCacheMutation(cache, txRef, updateSnap);
  assert.equal(cache.docs.get(txRef.path)?.merchant, 'Coffee');
  assert.equal(cache.collections.get(scopeKey)?.get('tx_1')?.amount, 180);

  const deleteSnap = applyCacheDelete(cache, txRef);
  assert.equal(cache.docs.has(txRef.path), false);
  assert.equal(cache.collections.get(scopeKey)?.has('tx_1'), false);

  rollbackCacheMutation(cache, txRef, deleteSnap);
  assert.equal(cache.docs.get(txRef.path)?.merchant, 'Coffee');

  rollbackCacheMutation(cache, txRef, setSnap);
  assert.equal(cache.docs.has(txRef.path), false);
});

function withMockBrowserEnv(
  initialStorage: Record<string, string> = {},
  options?: {online?: boolean}
) {
  const map = new Map<string, string>(Object.entries(initialStorage));
  const storage: Storage = {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };

  const prevWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const prevDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const prevNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: storage,
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
      addEventListener() {},
      removeEventListener() {},
    },
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      visibilityState: 'visible',
      addEventListener() {},
      removeEventListener() {},
    },
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {onLine: options?.online ?? false},
  });

  return {
    storage,
    restore() {
      if (prevWindow) Object.defineProperty(globalThis, 'window', prevWindow);
      else delete (globalThis as {window?: unknown}).window;
      if (prevDocument) Object.defineProperty(globalThis, 'document', prevDocument);
      else delete (globalThis as {document?: unknown}).document;
      if (prevNavigator) Object.defineProperty(globalThis, 'navigator', prevNavigator);
      else delete (globalThis as {navigator?: unknown}).navigator;
    },
  };
}

test('hydrateStoreFromLocalCache populates scopeKeyForTarget() keys for synchronous onSnapshot warm hits', () => {
  const uid = 'u_swr_hit';
  const v1Payload = {
    v: 1,
    savedAt: Date.now(),
    profile: {uid, displayName: 'Alex'},
    collections: {
      accounts: {
        acc_1: {ownerId: uid, name: 'BPI', balance: 12000},
      },
      transactions: {
        tx_1: {ownerId: uid, merchant: 'Coffee', amount: 180},
      },
    },
    spaces: {
      spc_1: {name: 'Home', memberIds: [uid], createdBy: uid, inviteCode: 'AB12CD', status: 'active'},
    },
  };
  const env = withMockBrowserEnv({
    [`stakd_ws_cache_v1:${uid}`]: JSON.stringify(v1Payload),
  });

  const unsubs: Array<() => void> = [];
  try {
    resetStoreCache();
    assert.equal(hydrateStoreFromLocalCache(uid), true);

    let profileSnapData: Record<string, unknown> | undefined;
    let accountNames: string[] = [];
    let txMerchants: string[] = [];
    let spaceNames: string[] = [];

    unsubs.push(
      onSnapshot(doc(db, 'users', uid), (snap) => {
        if (snap.exists()) profileSnapData = snap.data();
      })
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, `users/${uid}/accounts`), where('ownerId', '==', uid)),
        (snap) => {
          accountNames = snap.docs.map((d) => String(d.data().name));
        }
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, `users/${uid}/transactions`), where('ownerId', '==', uid)),
        (snap) => {
          txMerchants = snap.docs.map((d) => String(d.data().merchant));
        }
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'spaces'), where('memberIds', 'array-contains', uid)),
        (snap) => {
          spaceNames = snap.docs.map((d) => String(d.data().name));
        }
      )
    );

    assert.equal(profileSnapData?.displayName, 'Alex');
    assert.deepEqual(accountNames, ['BPI']);
    assert.deepEqual(txMerchants, ['Coffee']);
    assert.deepEqual(spaceNames, ['Home']);

    // Existing v1 JSON schema in localStorage remains untouched
    const persisted = JSON.parse(env.storage.getItem(`stakd_ws_cache_v1:${uid}`)!);
    assert.equal(persisted.v, 1);
    assert.equal(persisted.collections.accounts.acc_1.name, 'BPI');
    assert.equal(persisted.collections.transactions.tx_1.merchant, 'Coffee');
    assert.equal('user_records:u_swr_hit:accounts' in persisted.collections, false);
  } finally {
    unsubs.forEach((u) => u());
    resetStoreCache();
    env.restore();
  }
});

test('emitCached returns false for missing doc targets so profile refresh can retry', async () => {
  const env = withMockBrowserEnv({}, {online: true});
  let unsub: (() => void) | undefined;
  try {
    resetStoreCache();
    let syncEmitted = false;
    let refreshAttempted = false;

    unsub = onSnapshot(
      doc(db, 'users', 'u_missing_profile'),
      () => {
        syncEmitted = true;
      },
      () => {
        // supabase is null in unit tests, so a refresh attempt invokes onError
        refreshAttempted = true;
      }
    );

    assert.equal(syncEmitted, false);
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(refreshAttempted, true);
  } finally {
    unsub?.();
    resetStoreCache();
    env.restore();
  }
});

test('scheduleLocalCacheSave reads user_records:${uid}:${col} keys populated by applyCacheSet and preserves v1 JSON schema', async () => {
  const uid = 'u_swr_save';
  const env = withMockBrowserEnv({}, {online: false});
  let unsub: (() => void) | undefined;
  try {
    resetStoreCache();
    // Attach profile listener so currentRealtimeUserId is set to uid
    unsub = onSnapshot(doc(db, 'users', uid), () => {});

    await setDoc(doc(db, 'users', uid), {uid, displayName: 'Sam'});
    await setDoc(doc(db, 'users', uid, 'accounts', 'acc_9'), {ownerId: uid, name: 'Maya'});
    await setDoc(doc(db, 'users', uid, 'transactions', 'tx_9'), {
      ownerId: uid,
      merchant: 'Groceries',
      amount: 450,
    });
    await setDoc(doc(db, 'spaces', 'spc_9'), {
      name: 'Family',
      memberIds: [uid],
      createdBy: uid,
      inviteCode: 'ZZ99YY',
      status: 'active',
    });

    // Wait for localCacheWriter's 750ms debounce to flush to localStorage
    await new Promise((r) => setTimeout(r, 850));

    const raw = env.storage.getItem(`stakd_ws_cache_v1:${uid}`);
    assert.ok(raw, 'expected local cache entry to be persisted');
    const saved = JSON.parse(raw) as {
      v: number;
      profile: Record<string, unknown>;
      collections: Record<string, Record<string, Record<string, unknown>>>;
      spaces: Record<string, Record<string, unknown>>;
    };

    assert.equal(saved.v, 1);
    assert.equal(saved.profile.displayName, 'Sam');
    assert.equal(saved.collections.accounts.acc_9.name, 'Maya');
    assert.equal(saved.collections.transactions.tx_9.merchant, 'Groceries');
    assert.equal(saved.spaces.spc_9.name, 'Family');
    assert.equal(`user_records:${uid}:accounts` in saved.collections, false);
  } finally {
    unsub?.();
    resetStoreCache();
    env.restore();
  }
});
