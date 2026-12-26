import test from 'node:test';
import assert from 'node:assert/strict';
import type {User} from '@supabase/supabase-js';
import {mapSupabaseUser} from './supabase';
import {
  applyCacheDelete,
  applyCacheSet,
  buildRealtimeSubscriptionConfigs,
  buildSpacePatchRow,
  collection,
  createOptimisticCache,
  db,
  doc,
  executeOutboxMutation,
  extractRealtimeRow,
  handleRealtimeSpaceRecordEvent,
  handleRealtimeUserProfileEvent,
  handleRealtimeUserRecordEvent,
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

