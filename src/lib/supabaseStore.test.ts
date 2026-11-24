import test from 'node:test';
import assert from 'node:assert/strict';
import type {User} from '@supabase/supabase-js';
import {mapSupabaseUser} from './supabase';
import {
  buildSpacePatchRow,
  parseStorePath,
  serverTimestamp,
  spaceDocToRow,
  spaceRowToDoc,
  stripServerTimestamps,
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
