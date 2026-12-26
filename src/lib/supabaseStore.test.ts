import test from 'node:test';
import assert from 'node:assert/strict';
import type {User} from '@supabase/supabase-js';
import {mapSupabaseUser} from './supabase';
import {resetOutboxForTesting} from './offlineOutbox';
import {
  applyCacheDelete,
  applyCacheSet,
  buildRealtimeSubscriptionConfigs,
  buildSpacePatchRow,
  chunkArray,
  collection,
  createOptimisticCache,
  db,
  DELETE_IN_CHUNK_SIZE,
  doc,
  executeOutboxMutation,
  extractRealtimeRow,
  fetchAllRowsPaged,
  getDocs,
  handleRealtimeSpaceRecordEvent,
  handleRealtimeUserProfileEvent,
  handleRealtimeUserRecordEvent,
  hydrateStoreFromLocalCache,
  hydrateUserWorkspace,
  manageSpaceInviteRpc,
  onSnapshot,
  parseStorePath,
  POSTGREST_PAGE_SIZE,
  query,
  resetStoreCache,
  rollbackCacheMutation,
  scopeKeyForTarget,
  serverTimestamp,
  setDoc,
  setSupabaseClientForTesting,
  spaceDocToRow,
  spaceRowToDoc,
  stripServerTimestamps,
  where,
  writeBatch,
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

test('extractRealtimeRow handles DELETE with empty truthy payload.new object', () => {
  const deleted = extractRealtimeRow(
    {
      eventType: 'DELETE',
      new: {},
      old: {owner_id: 'u1', collection: 'transactions', id: 'tx_1'},
    },
    'owner_id'
  );
  assert.deepEqual(deleted, {owner_id: 'u1', collection: 'transactions', id: 'tx_1'});

  const inserted = extractRealtimeRow(
    {
      eventType: 'INSERT',
      new: {owner_id: 'u1', collection: 'accounts', id: 'acc_1', data: {name: 'BPI'}},
      old: {},
    },
    'owner_id'
  );
  assert.equal(inserted?.collection, 'accounts');
  assert.equal(inserted?.id, 'acc_1');

  const empty = extractRealtimeRow({eventType: 'DELETE', new: {}, old: {}}, 'owner_id');
  assert.equal(empty, null);
});

test('buildRealtimeSubscriptionConfigs applies row-level filters and filters space_records by space_id (never owner_id)', () => {
  const personalOnly = buildRealtimeSubscriptionConfigs('u_123', []);
  assert.deepEqual(personalOnly, [
    {event: '*', schema: 'public', table: 'user_profiles', filter: 'uid=eq.u_123'},
    {event: '*', schema: 'public', table: 'user_records', filter: 'owner_id=eq.u_123'},
    {event: '*', schema: 'public', table: 'spaces'},
  ]);

  const withSpaces = buildRealtimeSubscriptionConfigs('u_123', ['spc_b', 'spc_a', 'spc_b']);
  assert.deepEqual(withSpaces, [
    {event: '*', schema: 'public', table: 'user_profiles', filter: 'uid=eq.u_123'},
    {event: '*', schema: 'public', table: 'user_records', filter: 'owner_id=eq.u_123'},
    {event: '*', schema: 'public', table: 'spaces'},
    {event: '*', schema: 'public', table: 'space_records', filter: 'space_id=eq.spc_a'},
    {event: '*', schema: 'public', table: 'space_records', filter: 'space_id=eq.spc_b'},
  ]);

  for (const cfg of withSpaces) {
    if (cfg.table === 'space_records') {
      assert.match(cfg.filter ?? '', /^space_id=eq\./);
      assert.equal(cfg.filter?.includes('owner_id'), false);
    }
    if (cfg.table === 'spaces') {
      assert.equal(cfg.filter, undefined);
    }
  }
});

test('DELETE with payload.new={} incrementally deletes only target doc (0 refreshes) and unhydrated DELETE refreshes only that collection', async () => {
  const uid = 'u_rt_delete';
  const v1Payload = {
    v: 1,
    savedAt: Date.now(),
    profile: {uid, displayName: 'Alex'},
    collections: {
      accounts: {acc_1: {ownerId: uid, name: 'BPI', balance: 5000}},
      transactions: {
        tx_1: {ownerId: uid, merchant: 'Coffee', amount: 180},
        tx_2: {ownerId: uid, merchant: 'Lunch', amount: 350},
      },
    },
  };
  const env = withMockBrowserEnv(
    {[`stakd_ws_cache_v1:${uid}`]: JSON.stringify(v1Payload)},
    {online: true}
  );
  const unsubs: Array<() => void> = [];
  try {
    resetStoreCache();
    assert.equal(hydrateStoreFromLocalCache(uid), true);

    let txIds: string[] = [];
    let txRefreshes = 0;
    let accRefreshes = 0;
    let accEmits = 0;
    let goalsRefreshes = 0;

    unsubs.push(
      onSnapshot(
        collection(db, `users/${uid}/transactions`),
        (snap) => {
          txIds = snap.docs.map((d) => d.id).sort();
        },
        () => {
          txRefreshes += 1;
        }
      )
    );
    unsubs.push(
      onSnapshot(
        collection(db, `users/${uid}/accounts`),
        () => {
          accEmits += 1;
        },
        () => {
          accRefreshes += 1;
        }
      )
    );
    unsubs.push(
      onSnapshot(
        collection(db, `users/${uid}/goals`),
        () => {},
        () => {
          goalsRefreshes += 1;
        }
      )
    );

    // Let initial unhydrated-workspace mount refreshes settle
    await new Promise((r) => setTimeout(r, 15));
    txRefreshes = 0;
    accRefreshes = 0;
    accEmits = 0;
    goalsRefreshes = 0;

    // 1. Hydrated DELETE with payload.new = {} -> 0 SELECTs, only transactions emits
    const deleteRes = handleRealtimeUserRecordEvent({
      eventType: 'DELETE',
      new: {},
      old: {owner_id: uid, collection: 'transactions', id: 'tx_1'},
    });
    assert.equal(deleteRes, 'patched');
    assert.deepEqual(txIds, ['tx_2']);
    assert.equal(accEmits, 0);

    await new Promise((r) => setTimeout(r, 50));
    assert.equal(txRefreshes, 0);
    assert.equal(accRefreshes, 0);
    assert.equal(goalsRefreshes, 0);

    // 2. Unhydrated DELETE with payload.new = {} -> refreshes ONLY goals (1 SELECT), 0 others
    const unhydratedRes = handleRealtimeUserRecordEvent({
      eventType: 'DELETE',
      new: {},
      old: {owner_id: uid, collection: 'goals', id: 'g_1'},
    });
    assert.equal(unhydratedRes, 'refresh');

    await new Promise((r) => setTimeout(r, 50));
    assert.equal(goalsRefreshes, 1);
    assert.equal(txRefreshes, 0);
    assert.equal(accRefreshes, 0);
  } finally {
    unsubs.forEach((u) => u());
    resetStoreCache();
    env.restore();
  }
});

test('INSERT/UPDATE with complete data patch cache with 0 refreshes; missing TOASTed data falls back to single-scope refresh', async () => {
  const uid = 'u_rt_patch';
  const spaceId = 'spc_rt_1';
  const v1Payload = {
    v: 1,
    savedAt: Date.now(),
    profile: {uid, displayName: 'Alex'},
    collections: {
      transactions: {
        tx_1: {ownerId: uid, merchant: 'Coffee', amount: 180},
      },
      accounts: {
        acc_1: {ownerId: uid, name: 'BPI', balance: 5000},
      },
    },
  };
  const env = withMockBrowserEnv(
    {[`stakd_ws_cache_v1:${uid}`]: JSON.stringify(v1Payload)},
    {online: true}
  );
  const unsubs: Array<() => void> = [];
  try {
    resetStoreCache();
    assert.equal(hydrateStoreFromLocalCache(uid), true);

    let profileName = '';
    let profileRefreshes = 0;
    let txDocs: Array<{id: string; merchant: string; amount: number}> = [];
    let txRefreshes = 0;
    let accRefreshes = 0;
    let spaceTxDocs: Array<{id: string; merchant: string}> = [];
    let spaceTxRefreshes = 0;

    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          if (snap.exists()) profileName = String(snap.data()?.displayName ?? '');
        },
        () => {
          profileRefreshes += 1;
        }
      )
    );
    unsubs.push(
      onSnapshot(
        collection(db, `users/${uid}/transactions`),
        (snap) => {
          txDocs = snap.docs
            .map((d) => ({
              id: d.id,
              merchant: String(d.data().merchant),
              amount: Number(d.data().amount),
            }))
            .sort((a, b) => a.id.localeCompare(b.id));
        },
        () => {
          txRefreshes += 1;
        }
      )
    );
    unsubs.push(
      onSnapshot(
        collection(db, `users/${uid}/accounts`),
        () => {},
        () => {
          accRefreshes += 1;
        }
      )
    );

    // Unhydrated space_records INSERT falls back to refresh
    assert.equal(
      handleRealtimeSpaceRecordEvent({
        eventType: 'INSERT',
        new: {space_id: spaceId, collection: 'transactions', id: 'stx_0', data: {merchant: 'Init'}},
        old: {},
      }),
      'refresh'
    );
    await new Promise((r) => setTimeout(r, 40));

    profileRefreshes = 0;
    txRefreshes = 0;
    accRefreshes = 0;

    // 1. user_profiles UPDATE with object data -> patched, 0 refreshes
    assert.equal(
      handleRealtimeUserProfileEvent({
        eventType: 'UPDATE',
        new: {
          uid,
          data: {displayName: 'Alex Updated'},
          updated_at: '2026-12-26T00:00:00.000Z',
        },
        old: {uid},
      }),
      'patched'
    );
    assert.equal(profileName, 'Alex Updated');

    // 2. user_records INSERT with object data -> patched, 0 refreshes
    assert.equal(
      handleRealtimeUserRecordEvent({
        eventType: 'INSERT',
        new: {
          owner_id: uid,
          collection: 'transactions',
          id: 'tx_2',
          data: {ownerId: uid, merchant: 'Matcha', amount: 220},
        },
        old: {},
      }),
      'patched'
    );
    assert.deepEqual(txDocs, [
      {id: 'tx_1', merchant: 'Coffee', amount: 180},
      {id: 'tx_2', merchant: 'Matcha', amount: 220},
    ]);

    // 3. user_records UPDATE with object data -> patched, 0 refreshes
    assert.equal(
      handleRealtimeUserRecordEvent({
        eventType: 'UPDATE',
        new: {
          owner_id: uid,
          collection: 'transactions',
          id: 'tx_1',
          data: {ownerId: uid, merchant: 'Espresso', amount: 150},
        },
        old: {owner_id: uid, collection: 'transactions', id: 'tx_1'},
      }),
      'patched'
    );
    assert.equal(txDocs[0].merchant, 'Espresso');

    await new Promise((r) => setTimeout(r, 50));
    assert.equal(profileRefreshes, 0);
    assert.equal(txRefreshes, 0);
    assert.equal(accRefreshes, 0);

    // 4. UPDATE missing TOASTed data -> preserves cached value, refreshes ONLY transactions
    assert.equal(
      handleRealtimeUserRecordEvent({
        eventType: 'UPDATE',
        new: {
          owner_id: uid,
          collection: 'transactions',
          id: 'tx_1',
        },
        old: {owner_id: uid, collection: 'transactions', id: 'tx_1'},
      }),
      'refresh'
    );
    assert.equal(txDocs[0].merchant, 'Espresso');

    await new Promise((r) => setTimeout(r, 50));
    assert.equal(txRefreshes, 1);
    assert.equal(accRefreshes, 0);
    assert.equal(profileRefreshes, 0);

    // 5. Space listener fallback refresh on missing TOASTed data
    unsubs.push(
      onSnapshot(
        collection(db, `spaces/${spaceId}/transactions`),
        (snap) => {
          spaceTxDocs = snap.docs.map((d) => ({
            id: d.id,
            merchant: String(d.data().merchant),
          }));
        },
        () => {
          spaceTxRefreshes += 1;
        }
      )
    );
    await new Promise((r) => setTimeout(r, 15));
    spaceTxRefreshes = 0;

    assert.equal(
      handleRealtimeSpaceRecordEvent({
        eventType: 'UPDATE',
        new: {space_id: spaceId, collection: 'transactions', id: 'stx_1'},
        old: {space_id: spaceId, collection: 'transactions', id: 'stx_1'},
      }),
      'refresh'
    );
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(spaceTxRefreshes, 1);
    assert.deepEqual(spaceTxDocs, []);
  } finally {
    unsubs.forEach((u) => u());
    resetStoreCache();
    env.restore();
  }
});

test('executeOutboxMutation suppresses Realtime echo for target scope via markLocalWrite', async () => {
  const uid = 'u_rt_echo';
  const v1Payload = {
    v: 1,
    savedAt: Date.now(),
    profile: {uid, displayName: 'Alex'},
    collections: {
      transactions: {tx_1: {ownerId: uid, merchant: 'Coffee', amount: 180}},
      accounts: {acc_1: {ownerId: uid, name: 'BPI', balance: 5000}},
    },
  };
  const env = withMockBrowserEnv(
    {[`stakd_ws_cache_v1:${uid}`]: JSON.stringify(v1Payload)},
    {online: true}
  );
  const unsubs: Array<() => void> = [];
  try {
    resetStoreCache();
    assert.equal(hydrateStoreFromLocalCache(uid), true);

    let txEmits = 0;
    let txRefreshes = 0;
    unsubs.push(
      onSnapshot(
        collection(db, `users/${uid}/transactions`),
        () => {
          txEmits += 1;
        },
        () => {
          txRefreshes += 1;
        }
      )
    );

    await new Promise((r) => setTimeout(r, 15));
    txEmits = 0;
    txRefreshes = 0;

    // executeOutboxMutation marks local write BEFORE persistSetDoc calls requireClient()
    await assert.rejects(
      executeOutboxMutation({
        id: 'mut_1',
        path: `users/${uid}/transactions/tx_1`,
        op: 'update',
        data: {merchant: 'Tea'},
        merged: {ownerId: uid, merchant: 'Tea', amount: 180},
        updatedAt: '2026-12-26T00:00:00.000Z',
        attempts: 0,
        createdAt: Date.now(),
      }),
      /Supabase is not configured/
    );

    // Incoming echo for the flushed transactions scope is suppressed (0 emits, 0 refreshes)
    assert.equal(
      handleRealtimeUserRecordEvent({
        eventType: 'UPDATE',
        new: {
          owner_id: uid,
          collection: 'transactions',
          id: 'tx_1',
          data: {ownerId: uid, merchant: 'Tea', amount: 180},
        },
        old: {owner_id: uid, collection: 'transactions', id: 'tx_1'},
      }),
      'suppressed'
    );
    assert.equal(
      handleRealtimeUserRecordEvent({
        eventType: 'DELETE',
        new: {},
        old: {owner_id: uid, collection: 'transactions', id: 'tx_1'},
      }),
      'suppressed'
    );

    // Unrelated collection is NOT suppressed
    assert.equal(
      handleRealtimeUserRecordEvent({
        eventType: 'UPDATE',
        new: {
          owner_id: uid,
          collection: 'accounts',
          id: 'acc_1',
          data: {ownerId: uid, name: 'Maya', balance: 6000},
        },
        old: {owner_id: uid, collection: 'accounts', id: 'acc_1'},
      }),
      'patched'
    );

    await new Promise((r) => setTimeout(r, 50));
    assert.equal(txEmits, 0);
    assert.equal(txRefreshes, 0);

    // Also verify space_records echo suppression
    await assert.rejects(
      executeOutboxMutation({
        id: 'mut_2',
        path: 'spaces/spc_echo/goals/g_1',
        op: 'delete',
        updatedAt: '2026-12-26T00:00:00.000Z',
        attempts: 0,
        createdAt: Date.now(),
      }),
      /Supabase is not configured/
    );
    assert.equal(
      handleRealtimeSpaceRecordEvent({
        eventType: 'DELETE',
        new: {},
        old: {space_id: 'spc_echo', collection: 'goals', id: 'g_1'},
      }),
      'suppressed'
    );
  } finally {
    unsubs.forEach((u) => u());
    resetStoreCache();
    env.restore();
  }
});

test('hydrated space_records INSERT/UPDATE/DELETE patch cache with 0 refreshes and never fan out to other space collections', async () => {
  const spaceId = 'spc_rt_hydrated';
  const env = withMockBrowserEnv({}, {online: false});
  const realDateNow = Date.now;
  const unsubs: Array<() => void> = [];
  try {
    resetStoreCache();

    // Seed space_records cache offline (sets echo suppression for 2.5s)
    await setDoc(doc(db, 'spaces', spaceId, 'transactions', 'stx_1'), {
      ownerId: 'u_partner',
      merchant: 'Groceries',
      amount: 900,
    });
    await setDoc(doc(db, 'spaces', spaceId, 'accounts', 'sacc_1'), {
      ownerId: 'u_me',
      name: 'Joint',
      balance: 20000,
    });

    // Advance past the 2.5s local echo suppression window
    Date.now = () => realDateNow() + 3000;

    let txDocs: Array<{id: string; merchant: string}> = [];
    let txRefreshes = 0;
    let accEmits = 0;
    let accRefreshes = 0;
    let recRefreshes = 0;
    let goalRefreshes = 0;

    unsubs.push(
      onSnapshot(
        collection(db, `spaces/${spaceId}/transactions`),
        (snap) => {
          txDocs = snap.docs
            .map((d) => ({id: d.id, merchant: String(d.data().merchant)}))
            .sort((a, b) => a.id.localeCompare(b.id));
        },
        () => {
          txRefreshes += 1;
        }
      )
    );
    unsubs.push(
      onSnapshot(
        collection(db, `spaces/${spaceId}/accounts`),
        () => {
          accEmits += 1;
        },
        () => {
          accRefreshes += 1;
        }
      )
    );
    unsubs.push(
      onSnapshot(
        collection(db, `spaces/${spaceId}/recurringItems`),
        () => {},
        () => {
          recRefreshes += 1;
        }
      )
    );
    unsubs.push(
      onSnapshot(
        collection(db, `spaces/${spaceId}/goals`),
        () => {},
        () => {
          goalRefreshes += 1;
        }
      )
    );

    await new Promise((r) => setTimeout(r, 15));
    txRefreshes = 0;
    accEmits = 0;
    accRefreshes = 0;
    recRefreshes = 0;
    goalRefreshes = 0;

    // Partner INSERT -> patched incrementally, 0 refreshes, 0 emits on other space collections
    assert.equal(
      handleRealtimeSpaceRecordEvent({
        eventType: 'INSERT',
        new: {
          space_id: spaceId,
          collection: 'transactions',
          id: 'stx_2',
          owner_id: 'u_partner',
          data: {ownerId: 'u_partner', merchant: 'Utilities', amount: 1200},
        },
        old: {},
      }),
      'patched'
    );
    assert.deepEqual(txDocs, [
      {id: 'stx_1', merchant: 'Groceries'},
      {id: 'stx_2', merchant: 'Utilities'},
    ]);

    // Partner UPDATE -> patched incrementally, 0 refreshes
    assert.equal(
      handleRealtimeSpaceRecordEvent({
        eventType: 'UPDATE',
        new: {
          space_id: spaceId,
          collection: 'transactions',
          id: 'stx_1',
          owner_id: 'u_partner',
          data: {ownerId: 'u_partner', merchant: 'Market', amount: 950},
        },
        old: {space_id: spaceId, collection: 'transactions', id: 'stx_1'},
      }),
      'patched'
    );
    assert.equal(txDocs[0].merchant, 'Market');

    // Partner DELETE with payload.new = {} -> patched incrementally, 0 refreshes
    assert.equal(
      handleRealtimeSpaceRecordEvent({
        eventType: 'DELETE',
        new: {},
        old: {space_id: spaceId, collection: 'transactions', id: 'stx_2'},
      }),
      'patched'
    );
    assert.deepEqual(txDocs, [{id: 'stx_1', merchant: 'Market'}]);
    assert.equal(accEmits, 0);

    await new Promise((r) => setTimeout(r, 50));
    assert.equal(txRefreshes, 0);
    assert.equal(accRefreshes, 0);
    assert.equal(recRefreshes, 0);
    assert.equal(goalRefreshes, 0);

    // Unhydrated space collection DELETE with payload.new = {} -> refreshes ONLY goals (1, not 4)
    assert.equal(
      handleRealtimeSpaceRecordEvent({
        eventType: 'DELETE',
        new: {},
        old: {space_id: spaceId, collection: 'goals', id: 'sg_1'},
      }),
      'refresh'
    );
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(goalRefreshes, 1);
    assert.equal(txRefreshes, 0);
    assert.equal(accRefreshes, 0);
    assert.equal(recRefreshes, 0);
  } finally {
    Date.now = realDateNow;
    unsubs.forEach((u) => u());
    resetStoreCache();
    env.restore();
  }
});

test('fetchAllRowsPaged, hydrateUserWorkspace, and getDocs paginate past 1,000 rows with deterministic ordering', async () => {
  const uid = 'u_paged';
  const spaceId = 'spc_paged';
  const totalRows = 1250;

  assert.equal(POSTGREST_PAGE_SIZE, 1000);
  assert.equal(DELETE_IN_CHUNK_SIZE, 100);
  assert.deepEqual(chunkArray([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(chunkArray([], 100), []);

  const allUserRows = Array.from({length: totalRows}, (_, i) => ({
    collection: 'transactions',
    id: `tx_${String(i).padStart(4, '0')}`,
    data: {ownerId: uid, amount: i + 1},
    created_at: '2026-12-26T00:00:00.000Z',
    updated_at: '2026-12-26T00:00:00.000Z',
  }));
  const smallSpaceRows = Array.from({length: 50}, (_, i) => ({
    collection: 'transactions',
    id: `stx_${String(i).padStart(4, '0')}`,
    data: {ownerId: uid, amount: i + 1},
    created_at: '2026-12-26T00:00:00.000Z',
    updated_at: '2026-12-26T00:00:00.000Z',
  }));

  const calls: Array<{
    table: string;
    orders: Array<[string, boolean]>;
    range: [number, number] | null;
  }> = [];

  const mockClient = {
    from(table: string) {
      const record = {
        table,
        orders: [] as Array<[string, boolean]>,
        range: null as [number, number] | null,
      };
      calls.push(record);
      const builder = {
        select() {
          return builder;
        },
        eq() {
          return builder;
        },
        contains() {
          return builder;
        },
        order(col: string, opts?: {ascending?: boolean}) {
          record.orders.push([col, opts?.ascending !== false]);
          return builder;
        },
        maybeSingle: async () => ({
          data: table === 'user_profiles' ? {uid, data: {displayName: 'Power User'}} : null,
          error: null,
        }),
        range: async (from: number, to: number) => {
          record.range = [from, to];
          if (table === 'user_records') {
            return {data: allUserRows.slice(from, to + 1), error: null};
          }
          if (table === 'space_records') {
            return {data: smallSpaceRows.slice(from, to + 1), error: null};
          }
          return {data: [], error: null};
        },
        then(onFulfilled: (v: {data: unknown[]; error: null}) => unknown) {
          return Promise.resolve({data: [], error: null}).then(onFulfilled);
        },
      };
      return builder;
    },
  };

  const env = withMockBrowserEnv({}, {online: true});
  try {
    resetStoreCache();
    setSupabaseClientForTesting(mockClient as never);

    // 1. hydrateUserWorkspace loads all 1,250 user_records across 2 pages & 50 space_records in 1 page
    await hydrateUserWorkspace(uid, spaceId);

    const userHydrateCalls = calls.filter((c) => c.table === 'user_records');
    assert.equal(userHydrateCalls.length, 2);
    assert.deepEqual(userHydrateCalls[0].orders, [
      ['collection', true],
      ['id', true],
    ]);
    assert.deepEqual(userHydrateCalls[0].range, [0, 999]);
    assert.deepEqual(userHydrateCalls[1].range, [1000, 1999]);

    const spaceHydrateCalls = calls.filter((c) => c.table === 'space_records');
    assert.equal(spaceHydrateCalls.length, 1);
    assert.deepEqual(spaceHydrateCalls[0].orders, [
      ['collection', true],
      ['id', true],
    ]);

    let hydratedCount = 0;
    const unsub = onSnapshot(collection(db, `users/${uid}/transactions`), (snap) => {
      hydratedCount = snap.docs.length;
    });
    unsub();
    assert.equal(hydratedCount, totalRows);

    // 2. getDocs paginates user_collection across 2 pages with deterministic .order('id', asc)
    calls.length = 0;
    const userSnap = await getDocs(collection(db, `users/${uid}/transactions`));
    assert.equal(userSnap.docs.length, totalRows);
    const getDocsUserCalls = calls.filter((c) => c.table === 'user_records');
    assert.equal(getDocsUserCalls.length, 2);
    assert.deepEqual(getDocsUserCalls[0].orders, [['id', true]]);
    assert.deepEqual(getDocsUserCalls[0].range, [0, 999]);
    assert.deepEqual(getDocsUserCalls[1].range, [1000, 1999]);

    // 2b. getDocs on <1,000-row space_collection takes 1 request with deterministic .order('id', asc)
    calls.length = 0;
    const spaceSnap = await getDocs(collection(db, `spaces/${spaceId}/transactions`));
    assert.equal(spaceSnap.docs.length, 50);
    const getDocsSpaceCalls = calls.filter((c) => c.table === 'space_records');
    assert.equal(getDocsSpaceCalls.length, 1);
    assert.deepEqual(getDocsSpaceCalls[0].orders, [['id', true]]);
    assert.deepEqual(getDocsSpaceCalls[0].range, [0, 999]);

    // 3. fetchAllRowsPaged aborts cleanly without returning partial rows on error
    const errRes = await fetchAllRowsPaged(async (from) => {
      if (from === 0) return {data: [{id: '1'}, {id: '2'}], error: null};
      return {data: null, error: {message: 'network failure'}};
    }, 2);
    assert.equal(errRes.data.length, 0);
    assert.deepEqual(errRes.error, {message: 'network failure'});
  } finally {
    setSupabaseClientForTesting(null);
    resetStoreCache();
    env.restore();
  }
});

test('writeBatch.commit batches space_doc_record deletes, chunks >100 IDs, deduplicates same-PK upserts, and runs profileRemaining concurrently', async () => {
  const uid = 'u_batch';
  const spaceId = 'spc_batch';

  const userUpserts: Array<Array<Record<string, unknown>>> = [];
  const spaceUpserts: Array<Array<Record<string, unknown>>> = [];
  const userDeletes: Array<{eqs: Record<string, unknown>; ids: string[]}> = [];
  const spaceDeletes: Array<{eqs: Record<string, unknown>; ids: string[]}> = [];

  let releaseUserUpsert!: () => void;
  const userUpsertGate = new Promise<void>((resolve) => {
    releaseUserUpsert = resolve;
  });
  let profileStartedBeforeUserResolved = false;
  let userResolved = false;

  const mockClient = {
    auth: {
      getSession: async () => ({data: {session: {user: {id: uid}}}}),
    },
    from(table: string) {
      return {
        select() {
          const selBuilder = {
            eq() {
              return selBuilder;
            },
            maybeSingle: async () => ({data: null, error: null}),
          };
          return selBuilder;
        },
        upsert: async (rows: unknown) => {
          if (table === 'user_records') {
            userUpserts.push(rows as Array<Record<string, unknown>>);
            await userUpsertGate;
            userResolved = true;
          } else if (table === 'space_records') {
            spaceUpserts.push(rows as Array<Record<string, unknown>>);
          } else if (table === 'user_profiles') {
            if (!userResolved) {
              profileStartedBeforeUserResolved = true;
            }
            // Unblock user_records once profile write has started concurrently!
            releaseUserUpsert();
          }
          return {error: null};
        },
        delete() {
          const eqs: Record<string, unknown> = {};
          const delBuilder = {
            eq(col: string, val: unknown) {
              eqs[col] = val;
              return delBuilder;
            },
            in: async (_col: string, ids: string[]) => {
              if (table === 'user_records') {
                userDeletes.push({eqs, ids});
              } else if (table === 'space_records') {
                spaceDeletes.push({eqs, ids});
              }
              return {error: null};
            },
          };
          return delBuilder;
        },
      };
    },
  };

  const env = withMockBrowserEnv({}, {online: true});
  try {
    resetStoreCache();
    setSupabaseClientForTesting(mockClient as never);

    const batch = writeBatch(db);

    // Duplicate PK upserts: set + update on tx_same -> single row with final merged payload
    batch.set(doc(db, `users/${uid}/transactions/tx_same`), {amount: 100, note: 'init'});
    batch.update(doc(db, `users/${uid}/transactions/tx_same`), {amount: 250});

    // Upsert then delete same PK -> only delete runs (no upsert+delete race)
    batch.set(doc(db, `users/${uid}/transactions/tx_gone`), {amount: 50});
    batch.delete(doc(db, `users/${uid}/transactions/tx_gone`));

    // Delete then set same PK -> only upsert runs
    batch.delete(doc(db, `users/${uid}/transactions/tx_reborn`));
    batch.set(doc(db, `users/${uid}/transactions/tx_reborn`), {amount: 75});

    // 5 shared space_doc_record deletes in same (spaceId, col) -> 1 batched .in() query
    for (let i = 0; i < 5; i += 1) {
      batch.delete(doc(db, `spaces/${spaceId}/transactions/stx_${i}`));
    }

    // 250 user_doc deletes -> 3 chunked .in() queries (100, 100, 50)
    for (let i = 0; i < 250; i += 1) {
      batch.delete(doc(db, `users/${uid}/pockets/pk_${i}`));
    }

    // Mixed user_profile op -> runs concurrently with user_records upsert
    batch.set(doc(db, `users/${uid}`), {displayName: 'Alex'});

    await batch.commit();

    assert.equal(profileStartedBeforeUserResolved, true);

    assert.equal(userUpserts.length, 1);
    const upsertedById = new Map(userUpserts[0].map((r) => [String(r.id), r]));
    assert.deepEqual(Array.from(upsertedById.keys()).sort(), ['tx_reborn', 'tx_same']);
    assert.equal((upsertedById.get('tx_same')?.data as {amount: number; note: string}).amount, 250);
    assert.equal((upsertedById.get('tx_same')?.data as {amount: number; note: string}).note, 'init');

    assert.equal(spaceUpserts.length, 0);
    assert.equal(spaceDeletes.length, 1);
    assert.deepEqual(spaceDeletes[0].eqs, {space_id: spaceId, collection: 'transactions'});
    assert.deepEqual(spaceDeletes[0].ids, ['stx_0', 'stx_1', 'stx_2', 'stx_3', 'stx_4']);

    const pocketChunks = userDeletes
      .filter((d) => d.eqs.collection === 'pockets')
      .map((d) => d.ids.length)
      .sort((a, b) => b - a);
    assert.deepEqual(pocketChunks, [100, 100, 50]);

    const txDeletes = userDeletes.filter((d) => d.eqs.collection === 'transactions');
    assert.equal(txDeletes.length, 1);
    assert.deepEqual(txDeletes[0].ids, ['tx_gone']);
  } finally {
    setSupabaseClientForTesting(null);
    resetStoreCache();
    env.restore();
  }
});

test('manageSpaceInviteRpc patches cached space with 0 SELECT refetches and falls back to 1 refresh when uncached', async () => {
  const spaceId = 'spc_invite_patch';
  let selectCalls = 0;

  const mockClient = {
    rpc: async (name: string) => {
      assert.equal(name, 'manage_space_invite');
      return {
        data: {
          ok: true,
          inviteCode: 'NEW999',
          inviteExpiresAt: '2027-01-01T00:00:00.000Z',
          inviteRevoked: false,
        },
        error: null,
      };
    },
    from(table: string) {
      return {
        select() {
          selectCalls += 1;
          const builder = {
            contains() {
              return builder;
            },
            then(onFulfilled: (v: {data: unknown[]; error: null}) => unknown) {
              return Promise.resolve({
                data:
                  table === 'spaces'
                    ? [
                        {
                          id: spaceId,
                          name: 'Home',
                          created_by: 'u1',
                          member_ids: ['u1'],
                          invite_code: 'OLD111',
                          status: 'active',
                        },
                      ]
                    : [],
                error: null,
              }).then(onFulfilled);
            },
          };
          return builder;
        },
      };
    },
  };

  const env = withMockBrowserEnv({}, {online: true});
  const unsubs: Array<() => void> = [];
  try {
    resetStoreCache();
    setSupabaseClientForTesting(mockClient as never);

    // 1. Cached path: populate spaces cache via hydrateUserWorkspace, then call manageSpaceInviteRpc
    const wsPayload = {
      v: 1,
      savedAt: Date.now(),
      profile: {uid: 'u1', displayName: 'Alex'},
      collections: {},
      spaces: {
        [spaceId]: {
          name: 'Home',
          createdBy: 'u1',
          memberIds: ['u1'],
          inviteCode: 'OLD111',
          inviteRevoked: true,
          status: 'active',
        },
      },
    };
    window.localStorage.setItem('stakd_ws_cache_v1:u1', JSON.stringify(wsPayload));
    assert.equal(hydrateStoreFromLocalCache('u1'), true);

    let latestInviteCode = '';
    let latestRevoked: boolean | undefined;
    unsubs.push(
      onSnapshot(collection(db, 'spaces'), (snap) => {
        const hit = snap.docs.find((d) => d.id === spaceId);
        if (hit) {
          latestInviteCode = String(hit.data().inviteCode);
          latestRevoked = Boolean(hit.data().inviteRevoked);
        }
      })
    );

    await new Promise((r) => setTimeout(r, 15));
    selectCalls = 0;

    const res = await manageSpaceInviteRpc({
      spaceId,
      action: 'regenerate',
      newCode: 'NEW999',
      expiresAt: '2027-01-01T00:00:00.000Z',
    });
    assert.equal(res.ok, true);
    assert.equal(latestInviteCode, 'NEW999');
    assert.equal(latestRevoked, false);
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(selectCalls, 0);

    // 2. Uncached path: clear cache and verify exactly 1 fallback SELECT refresh
    unsubs.splice(0).forEach((u) => u());
    resetStoreCache();
    unsubs.push(onSnapshot(collection(db, 'spaces'), () => {}));
    await new Promise((r) => setTimeout(r, 15));
    resetStoreCache();
    selectCalls = 0;

    const uncachedRes = await manageSpaceInviteRpc({
      spaceId: 'spc_missing',
      action: 'regenerate',
      newCode: 'NEW999',
    });
    assert.equal(uncachedRes.ok, true);
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(selectCalls, 1);
  } finally {
    unsubs.forEach((u) => u());
    setSupabaseClientForTesting(null);
    resetStoreCache();
    env.restore();
  }
});

test('offline writeBatch.commit calls enqueueOutboxMutationsBatch once (1 localStorage write for 20 ops)', async () => {
  const uid = 'u_offline_batch';
  let fallbackWrites = 0;
  const env = withMockBrowserEnv({}, {online: false});
  const origSetItem = window.localStorage.setItem.bind(window.localStorage);
  window.localStorage.setItem = (key: string, value: string) => {
    if (key === 'stakd_offline_outbox_fallback_v1') {
      fallbackWrites += 1;
    }
    origSetItem(key, value);
  };

  try {
    resetStoreCache();
    resetOutboxForTesting();

    const batch = writeBatch(db);
    for (let i = 0; i < 20; i += 1) {
      batch.set(doc(db, `users/${uid}/transactions/tx_${i}`), {amount: i + 1});
    }
    await batch.commit();

    assert.equal(fallbackWrites, 1);
    const saved = JSON.parse(
      window.localStorage.getItem('stakd_offline_outbox_fallback_v1') ?? '[]'
    ) as Array<{path: string}>;
    assert.equal(saved.length, 20);
  } finally {
    resetOutboxForTesting();
    resetStoreCache();
    env.restore();
  }
});


