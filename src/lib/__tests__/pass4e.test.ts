import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isTerminalAuthRevocationError,
  requestPersistentStorage,
  shouldPreserveActiveSession,
  signOutWithScope,
  type SignOutScope,
} from '../sessionHardening';
import {
  isStakdManagedStorageKey,
  wipeLocalDeviceData,
  type StorageLike,
} from '../accountCleanup';
import {
  clearAllLocalReceipts,
  getLocalReceiptBlob,
  putLocalReceiptBlob,
} from '../localReceipts';

function createMemoryStorage(initial: Record<string, string>): StorageLike & {
  snapshot: () => Record<string, string>;
} {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return store.size;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    snapshot() {
      return Object.fromEntries(store.entries());
    },
  };
}

test('signOutWithScope dispatches local scope by default and global scope only when requested', async () => {
  const calls: Array<SignOutScope | undefined> = [];
  const mockAuth = {
    async signOut(options?: {scope?: SignOutScope}) {
      calls.push(options?.scope);
      return {};
    },
  };

  await signOutWithScope(mockAuth);
  await signOutWithScope(mockAuth, 'local');
  await signOutWithScope(mockAuth, 'global');

  assert.deepEqual(calls, ['local', 'local', 'global']);
});

test('shouldPreserveActiveSession protects mobile PWAs on offline wake-up and transient refresh hiccups', () => {
  // Offline wake-up with null session (or spurious SIGNED_OUT) preserves active UI
  assert.equal(
    shouldPreserveActiveSession({
      event: 'TOKEN_REFRESHED',
      hasSessionUser: false,
      hasActiveUser: true,
      isOnline: false,
    }),
    true
  );
  assert.equal(
    shouldPreserveActiveSession({
      event: 'SIGNED_OUT',
      hasSessionUser: false,
      hasActiveUser: true,
      isOnline: false,
      explicitSignOutInProgress: false,
    }),
    true
  );

  // Explicit user sign-out ALWAYS clears session even if offline
  assert.equal(
    shouldPreserveActiveSession({
      event: 'SIGNED_OUT',
      hasSessionUser: false,
      hasActiveUser: true,
      isOnline: false,
      explicitSignOutInProgress: true,
    }),
    false
  );

  // Genuine online SIGNED_OUT clears auth cleanly
  assert.equal(
    shouldPreserveActiveSession({
      event: 'SIGNED_OUT',
      hasSessionUser: false,
      hasActiveUser: true,
      isOnline: true,
    }),
    false
  );

  // Online transient null TOKEN_REFRESHED while active preserves session
  assert.equal(
    shouldPreserveActiveSession({
      event: 'TOKEN_REFRESHED',
      hasSessionUser: false,
      hasActiveUser: true,
      isOnline: true,
    }),
    true
  );
});

test('isTerminalAuthRevocationError distinguishes network failures from revoked sessions', () => {
  assert.equal(isTerminalAuthRevocationError(new TypeError('Failed to fetch')), false);
  assert.equal(isTerminalAuthRevocationError({message: 'NetworkError when attempting to fetch'}), false);
  assert.equal(isTerminalAuthRevocationError({message: 'Load failed'}), false);
  assert.equal(isTerminalAuthRevocationError({code: 'session_not_found', message: 'Session missing'}), true);
  assert.equal(isTerminalAuthRevocationError({code: 'refresh_token_already_used'}), true);
  assert.equal(isTerminalAuthRevocationError({message: 'Invalid Refresh Token: Already Used'}), true);
});

test('requestPersistentStorage handles supported, already-persisted, unsupported, and throwing browsers safely', async () => {
  // Unsupported browser (no navigator.storage.persist)
  assert.equal(await requestPersistentStorage({}), false);
  assert.equal(await requestPersistentStorage(null), false);

  // Already persisted -> skips redundant persist() call
  let persistCalls = 0;
  assert.equal(
    await requestPersistentStorage({
      storage: {
        persisted: async () => true,
        persist: async () => {
          persistCalls += 1;
          return true;
        },
      },
    }),
    true
  );
  assert.equal(persistCalls, 0);

  // Calls persist() when not yet persisted
  assert.equal(
    await requestPersistentStorage({
      storage: {
        persisted: async () => false,
        persist: async () => {
          persistCalls += 1;
          return true;
        },
      },
    }),
    true
  );
  assert.equal(persistCalls, 1);

  // Throwing storage API never crashes startup
  assert.equal(
    await requestPersistentStorage({
      storage: {
        persist: async () => {
          throw new Error('Blocked');
        },
      },
    }),
    false
  );
});

test('wipeLocalDeviceData erases Stakd/Supabase storage keys, stakd_receipts blobs, push sub, and cache', async () => {
  const local = createMemoryStorage({
    stakd_theme_v1: 'dark',
    stakd_recently_deleted_v1: '[]',
    vela_legacy_flag: '1',
    'sb-proj-auth-token': '{"access_token":"secret"}',
    unrelated_site_pref: 'keep_me',
  });
  const session = createMemoryStorage({
    stakd_pending_invite_v1: '{"spaceId":"s1"}',
    other_session_key: 'keep_session',
  });

  // Seed local receipt fallback store and verify wipeLocalDeviceData clears it
  const samplePath = 'personal/u_wipe/tx_1.webp';
  await putLocalReceiptBlob(samplePath, new Blob([new Uint8Array(64)], {type: 'image/webp'}));
  assert.ok(await getLocalReceiptBlob(samplePath));

  let pushUnregistered = false;
  let cacheReset = false;

  const res = await wipeLocalDeviceData({
    localStorage: local,
    sessionStorage: session,
    clearReceipts: clearAllLocalReceipts,
    unregisterPush: async () => {
      pushUnregistered = true;
      return true;
    },
    resetCache: () => {
      cacheReset = true;
    },
  });

  assert.equal(isStakdManagedStorageKey('stakd_theme_v1'), true);
  assert.equal(isStakdManagedStorageKey('sb-abc-auth-token'), true);
  assert.equal(isStakdManagedStorageKey('unrelated_site_pref'), false);

  assert.deepEqual(local.snapshot(), {unrelated_site_pref: 'keep_me'});
  assert.deepEqual(session.snapshot(), {other_session_key: 'keep_session'});
  assert.equal(await getLocalReceiptBlob(samplePath), null);
  assert.equal(res.clearedReceipts, true);
  assert.equal(res.unregisteredPush, true);
  assert.equal(pushUnregistered, true);
  assert.equal(cacheReset, true);
});
