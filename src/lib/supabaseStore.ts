import type {RealtimeChannel} from '@supabase/supabase-js';
import {supabase} from './supabase';

export const db = {kind: 'supabase-store'} as const;
export type StoreDb = typeof db;

const SERVER_TIMESTAMP_SENTINEL = {__stakdServerTimestamp: true} as const;

export function serverTimestamp(): string {
  return SERVER_TIMESTAMP_SENTINEL as unknown as string;
}

export function isServerTimestampSentinel(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    '__stakdServerTimestamp' in value &&
    (value as {__stakdServerTimestamp?: unknown}).__stakdServerTimestamp === true
  );
}

export function stripServerTimestamps<T>(
  input: T,
  nowIso: string = new Date().toISOString()
): T {
  if (isServerTimestampSentinel(input)) {
    return nowIso as unknown as T;
  }
  if (Array.isArray(input)) {
    return input.map((item) => stripServerTimestamps(item, nowIso)) as unknown as T;
  }
  if (typeof input === 'object' && input !== null) {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input)) {
      if (val === undefined) continue;
      out[key] = stripServerTimestamps(val, nowIso);
    }
    return out as T;
  }
  return input;
}

export type ParsedStoreTarget =
  | {kind: 'user_profile'; uid: string}
  | {kind: 'user_collection'; uid: string; col: string}
  | {kind: 'user_doc'; uid: string; col: string; id: string}
  | {kind: 'spaces_collection'}
  | {kind: 'space_doc'; spaceId: string}
  | {kind: 'space_collection'; spaceId: string; col: string}
  | {kind: 'space_doc_record'; spaceId: string; col: string; id: string};

export function normalizeSegments(parts: string[]): string[] {
  return parts
    .flatMap((part) => String(part).split('/'))
    .map((seg) => seg.trim())
    .filter(Boolean);
}

export function parseStorePath(rawSegments: string[]): ParsedStoreTarget {
  const segs = normalizeSegments(rawSegments);
  if (segs[0] === 'users') {
    if (segs.length === 2) return {kind: 'user_profile', uid: segs[1]};
    if (segs.length === 3) return {kind: 'user_collection', uid: segs[1], col: segs[2]};
    if (segs.length === 4) {
      return {kind: 'user_doc', uid: segs[1], col: segs[2], id: segs[3]};
    }
  }
  if (segs[0] === 'spaces') {
    if (segs.length === 1) return {kind: 'spaces_collection'};
    if (segs.length === 2) return {kind: 'space_doc', spaceId: segs[1]};
    if (segs.length === 3) return {kind: 'space_collection', spaceId: segs[1], col: segs[2]};
    if (segs.length === 4) {
      return {kind: 'space_doc_record', spaceId: segs[1], col: segs[2], id: segs[3]};
    }
  }
  throw new Error(`Unsupported store path: ${segs.join('/')}`);
}

export interface SpaceRow {
  id: string;
  name: string;
  created_by: string;
  member_ids: string[];
  member_names?: Record<string, string> | null;
  member_roles?: Record<string, string> | null;
  primary_currency?: string | null;
  invite_code: string;
  status: string;
  created_at?: string;
  updated_at?: string;
}

export function spaceRowToDoc(row: SpaceRow): Record<string, unknown> {
  return {
    name: row.name,
    createdBy: row.created_by,
    memberIds: Array.isArray(row.member_ids) ? row.member_ids : [],
    memberNames: row.member_names ?? {},
    memberRoles: row.member_roles ?? {},
    primaryCurrency: row.primary_currency ?? 'PHP',
    inviteCode: row.invite_code,
    status: row.status === 'pending' ? 'pending' : 'active',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function spaceDocToRow(
  spaceId: string,
  data: Record<string, unknown>
): Omit<SpaceRow, 'created_at' | 'updated_at'> {
  return {
    id: spaceId,
    name: String(data.name ?? 'Shared Space'),
    created_by: String(data.createdBy ?? ''),
    member_ids: Array.isArray(data.memberIds) ? data.memberIds.map(String) : [],
    member_names: (data.memberNames as Record<string, string>) ?? {},
    member_roles: (data.memberRoles as Record<string, string>) ?? {},
    primary_currency: typeof data.primaryCurrency === 'string' ? data.primaryCurrency : 'PHP',
    invite_code: String(data.inviteCode ?? ''),
    status: data.status === 'pending' ? 'pending' : 'active',
  };
}

export function buildSpacePatchRow(patch: Record<string, unknown>): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  if ('name' in patch) row.name = patch.name;
  if ('memberIds' in patch) row.member_ids = patch.memberIds;
  if ('memberNames' in patch) row.member_names = patch.memberNames;
  if ('memberRoles' in patch) row.member_roles = patch.memberRoles;
  if ('primaryCurrency' in patch) row.primary_currency = patch.primaryCurrency;
  if ('status' in patch) row.status = patch.status;
  row.updated_at = new Date().toISOString();
  return row;
}

export interface DocRef {
  kind: 'doc';
  path: string;
  target: ParsedStoreTarget;
}

export interface CollectionRef {
  kind: 'collection';
  path: string;
  target: ParsedStoreTarget;
}

export interface WhereFilter {
  field: string;
  op: '==' | 'array-contains';
  value: unknown;
}

export interface QueryRef {
  kind: 'query';
  collectionRef: CollectionRef;
  filters: WhereFilter[];
}

export interface DocSnapshot {
  id: string;
  ref: DocRef;
  exists: () => boolean;
  data: () => Record<string, unknown> | undefined;
}

export interface QueryDocSnapshot {
  id: string;
  ref: DocRef;
  data: () => Record<string, unknown>;
}

export interface QuerySnapshot {
  docs: QueryDocSnapshot[];
}

export function doc(_db: StoreDb, ...segments: string[]): DocRef {
  const normalized = normalizeSegments(segments);
  const path = normalized.join('/');
  return {
    kind: 'doc',
    path,
    target: parseStorePath(normalized),
  };
}

export function collection(_db: StoreDb, ...segments: string[]): CollectionRef {
  const normalized = normalizeSegments(segments);
  const path = normalized.join('/');
  return {
    kind: 'collection',
    path,
    target: parseStorePath(normalized),
  };
}

export function where(
  field: string,
  op: '==' | 'array-contains',
  value: unknown
): WhereFilter {
  return {field, op, value};
}

export function query(collectionRef: CollectionRef, ...filters: WhereFilter[]): QueryRef {
  return {
    kind: 'query',
    collectionRef,
    filters,
  };
}

function matchesFilters(
  record: Record<string, unknown>,
  filters: WhereFilter[]
): boolean {
  for (const filter of filters) {
    const val = record[filter.field];
    if (filter.op === '==') {
      if (val !== filter.value) return false;
    } else if (filter.op === 'array-contains') {
      if (!Array.isArray(val) || !val.includes(filter.value)) return false;
    }
  }
  return true;
}

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }
  return supabase;
}

const docCache = new Map<string, Record<string, unknown>>();

interface ActiveListener {
  id: number;
  scopeKey: string;
  refresh: () => Promise<void>;
  timer: number | null;
}

let nextListenerId = 1;
const activeListeners = new Map<number, ActiveListener>();
let realtimeChannel: RealtimeChannel | null = null;
let currentRealtimeUserId: string | null = null;

function scopeKeyForTarget(target: ParsedStoreTarget): string {
  switch (target.kind) {
    case 'user_profile':
      return `user_profiles:${target.uid}`;
    case 'user_collection':
    case 'user_doc':
      return `user_records:${target.uid}:${target.col}`;
    case 'spaces_collection':
    case 'space_doc':
      return 'spaces';
    case 'space_collection':
    case 'space_doc_record':
      return `space_records:${target.spaceId}:${target.col}`;
  }
}

function notifyScopes(scopes: Iterable<string>): void {
  const scopeSet = new Set(scopes);
  activeListeners.forEach((listener) => {
    if (
      scopeSet.has(listener.scopeKey) ||
      (scopeSet.has('user_records:*') && listener.scopeKey.startsWith('user_records:')) ||
      (scopeSet.has('space_records:*') && listener.scopeKey.startsWith('space_records:'))
    ) {
      if (listener.timer !== null) {
        window.clearTimeout(listener.timer);
      }
      listener.timer = window.setTimeout(() => {
        listener.timer = null;
        void listener.refresh();
      }, 15);
    }
  });
}

function ensureRealtimeSubscription(): void {
  if (!supabase || typeof window === 'undefined') return;
  if (activeListeners.size === 0) {
    if (realtimeChannel) {
      void supabase.removeChannel(realtimeChannel);
      realtimeChannel = null;
      currentRealtimeUserId = null;
    }
    return;
  }

  if (realtimeChannel) return;

  realtimeChannel = supabase
    .channel('stakd-live-sync')
    .on(
      'postgres_changes',
      {event: '*', schema: 'public', table: 'user_profiles'},
      (payload) => {
        const uid =
          (payload.new as {uid?: string} | null)?.uid ??
          (payload.old as {uid?: string} | null)?.uid;
        if (uid) notifyScopes([`user_profiles:${uid}`]);
      }
    )
    .on(
      'postgres_changes',
      {event: '*', schema: 'public', table: 'user_records'},
      (payload) => {
        const row = (payload.new || payload.old) as
          | {owner_id?: string; collection?: string}
          | null;
        if (row?.owner_id && row?.collection) {
          notifyScopes([`user_records:${row.owner_id}:${row.collection}`]);
        } else {
          notifyScopes(['user_records:*']);
        }
      }
    )
    .on('postgres_changes', {event: '*', schema: 'public', table: 'spaces'}, () => {
      notifyScopes(['spaces']);
    })
    .on(
      'postgres_changes',
      {event: '*', schema: 'public', table: 'space_records'},
      (payload) => {
        const row = (payload.new || payload.old) as
          | {space_id?: string; collection?: string}
          | null;
        if (row?.space_id && row?.collection) {
          notifyScopes([`space_records:${row.space_id}:${row.collection}`]);
        } else {
          notifyScopes(['space_records:*']);
        }
      }
    )
    .subscribe();
}

export function resetStoreCache(): void {
  docCache.clear();
  if (supabase && realtimeChannel) {
    void supabase.removeChannel(realtimeChannel);
  }
  realtimeChannel = null;
  currentRealtimeUserId = null;
}

export async function getDoc(docRef: DocRef): Promise<DocSnapshot> {
  const client = requireClient();
  const target = docRef.target;

  if (target.kind === 'user_profile') {
    const {data, error} = await client
      .from('user_profiles')
      .select('uid, data, created_at, updated_at')
      .eq('uid', target.uid)
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      docCache.delete(docRef.path);
      return {id: target.uid, ref: docRef, exists: () => false, data: () => undefined};
    }
    const merged = {
      ...((data.data as Record<string, unknown>) ?? {}),
      uid: data.uid,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
    docCache.set(docRef.path, merged);
    return {id: target.uid, ref: docRef, exists: () => true, data: () => merged};
  }

  if (target.kind === 'user_doc') {
    const {data, error} = await client
      .from('user_records')
      .select('id, data, created_at, updated_at')
      .eq('owner_id', target.uid)
      .eq('collection', target.col)
      .eq('id', target.id)
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      docCache.delete(docRef.path);
      return {id: target.id, ref: docRef, exists: () => false, data: () => undefined};
    }
    const merged = {
      ...((data.data as Record<string, unknown>) ?? {}),
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
    docCache.set(docRef.path, merged);
    return {id: target.id, ref: docRef, exists: () => true, data: () => merged};
  }

  if (target.kind === 'space_doc') {
    const {data, error} = await client
      .from('spaces')
      .select('*')
      .eq('id', target.spaceId)
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      docCache.delete(docRef.path);
      return {id: target.spaceId, ref: docRef, exists: () => false, data: () => undefined};
    }
    const mapped = spaceRowToDoc(data as SpaceRow);
    docCache.set(docRef.path, mapped);
    return {id: target.spaceId, ref: docRef, exists: () => true, data: () => mapped};
  }

  if (target.kind === 'space_doc_record') {
    const {data, error} = await client
      .from('space_records')
      .select('id, data, created_at, updated_at')
      .eq('space_id', target.spaceId)
      .eq('collection', target.col)
      .eq('id', target.id)
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      docCache.delete(docRef.path);
      return {id: target.id, ref: docRef, exists: () => false, data: () => undefined};
    }
    const merged = {
      ...((data.data as Record<string, unknown>) ?? {}),
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
    docCache.set(docRef.path, merged);
    return {id: target.id, ref: docRef, exists: () => true, data: () => merged};
  }

  throw new Error(`getDoc requires a document reference, got ${docRef.path}`);
}

export async function getDocs(targetOrQuery: CollectionRef | QueryRef): Promise<QuerySnapshot> {
  const client = requireClient();
  const colRef = targetOrQuery.kind === 'query' ? targetOrQuery.collectionRef : targetOrQuery;
  const filters = targetOrQuery.kind === 'query' ? targetOrQuery.filters : [];
  const target = colRef.target;

  if (target.kind === 'user_collection') {
    const {data, error} = await client
      .from('user_records')
      .select('id, data, created_at, updated_at')
      .eq('owner_id', target.uid)
      .eq('collection', target.col);
    if (error) throw error;

    const docs: QueryDocSnapshot[] = [];
    for (const row of data ?? []) {
      const record = {
        ...((row.data as Record<string, unknown>) ?? {}),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
      const itemRef = doc(db, 'users', target.uid, target.col, row.id);
      docCache.set(itemRef.path, record);
      if (matchesFilters(record, filters)) {
        docs.push({id: row.id, ref: itemRef, data: () => record});
      }
    }
    return {docs};
  }

  if (target.kind === 'spaces_collection') {
    let q = client.from('spaces').select('*');
    const memberFilter = filters.find(
      (f) => f.field === 'memberIds' && f.op === 'array-contains' && typeof f.value === 'string'
    );
    if (memberFilter) {
      q = q.contains('member_ids', [memberFilter.value as string]);
    }
    const {data, error} = await q;
    if (error) throw error;

    const docs: QueryDocSnapshot[] = [];
    for (const row of data ?? []) {
      const record = spaceRowToDoc(row as SpaceRow);
      const itemRef = doc(db, 'spaces', row.id);
      docCache.set(itemRef.path, record);
      if (matchesFilters(record, filters)) {
        docs.push({id: row.id, ref: itemRef, data: () => record});
      }
    }
    return {docs};
  }

  if (target.kind === 'space_collection') {
    const {data, error} = await client
      .from('space_records')
      .select('id, data, created_at, updated_at')
      .eq('space_id', target.spaceId)
      .eq('collection', target.col);
    if (error) throw error;

    const docs: QueryDocSnapshot[] = [];
    for (const row of data ?? []) {
      const record = {
        ...((row.data as Record<string, unknown>) ?? {}),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
      const itemRef = doc(db, 'spaces', target.spaceId, target.col, row.id);
      docCache.set(itemRef.path, record);
      if (matchesFilters(record, filters)) {
        docs.push({id: row.id, ref: itemRef, data: () => record});
      }
    }
    return {docs};
  }

  throw new Error(`getDocs requires a collection or query, got ${colRef.path}`);
}

async function applySetDoc(
  docRef: DocRef,
  rawData: Record<string, unknown>
): Promise<string> {
  const client = requireClient();
  const clean = stripServerTimestamps(rawData);
  const nowIso = new Date().toISOString();
  const target = docRef.target;

  if (target.kind === 'user_profile') {
    const {error} = await client
      .from('user_profiles')
      .upsert({uid: target.uid, data: clean, updated_at: nowIso}, {onConflict: 'uid'});
    if (error) throw error;
    docCache.set(docRef.path, {...clean, uid: target.uid});
    return scopeKeyForTarget(target);
  }

  if (target.kind === 'user_doc') {
    const {error} = await client.from('user_records').upsert(
      {
        owner_id: target.uid,
        collection: target.col,
        id: target.id,
        data: clean,
        updated_at: nowIso,
      },
      {onConflict: 'owner_id,collection,id'}
    );
    if (error) throw error;
    docCache.set(docRef.path, clean);
    return scopeKeyForTarget(target);
  }

  if (target.kind === 'space_doc') {
    const row = spaceDocToRow(target.spaceId, clean);
    const {error} = await client.from('spaces').upsert({...row, updated_at: nowIso}, {onConflict: 'id'});
    if (error) throw error;
    docCache.set(docRef.path, clean);
    return scopeKeyForTarget(target);
  }

  if (target.kind === 'space_doc_record') {
    const ownerId =
      typeof clean.ownerId === 'string' && clean.ownerId
        ? clean.ownerId
        : currentRealtimeUserId || (await client.auth.getUser()).data.user?.id || '';
    const {error} = await client.from('space_records').upsert(
      {
        space_id: target.spaceId,
        collection: target.col,
        id: target.id,
        owner_id: ownerId,
        data: clean,
        updated_at: nowIso,
      },
      {onConflict: 'space_id,collection,id'}
    );
    if (error) throw error;
    docCache.set(docRef.path, clean);
    return scopeKeyForTarget(target);
  }

  throw new Error(`setDoc requires a document reference, got ${docRef.path}`);
}

async function applyUpdateDoc(
  docRef: DocRef,
  rawPatch: Record<string, unknown>
): Promise<string> {
  const client = requireClient();
  const cleanPatch = stripServerTimestamps(rawPatch);
  const nowIso = new Date().toISOString();
  const target = docRef.target;

  let existing = docCache.get(docRef.path);
  if (!existing) {
    const snap = await getDoc(docRef);
    existing = snap.exists() ? snap.data() : {};
  }
  const merged = {...(existing ?? {}), ...cleanPatch};

  if (target.kind === 'user_profile') {
    const {error} = await client
      .from('user_profiles')
      .update({data: merged, updated_at: nowIso})
      .eq('uid', target.uid);
    if (error) throw error;
    docCache.set(docRef.path, merged);
    return scopeKeyForTarget(target);
  }

  if (target.kind === 'user_doc') {
    const {error} = await client
      .from('user_records')
      .update({data: merged, updated_at: nowIso})
      .eq('owner_id', target.uid)
      .eq('collection', target.col)
      .eq('id', target.id);
    if (error) throw error;
    docCache.set(docRef.path, merged);
    return scopeKeyForTarget(target);
  }

  if (target.kind === 'space_doc') {
    const patchRow = buildSpacePatchRow(cleanPatch);
    const {error} = await client.from('spaces').update(patchRow).eq('id', target.spaceId);
    if (error) throw error;
    docCache.set(docRef.path, merged);
    return scopeKeyForTarget(target);
  }

  if (target.kind === 'space_doc_record') {
    const {error} = await client
      .from('space_records')
      .update({data: merged, updated_at: nowIso})
      .eq('space_id', target.spaceId)
      .eq('collection', target.col)
      .eq('id', target.id);
    if (error) throw error;
    docCache.set(docRef.path, merged);
    return scopeKeyForTarget(target);
  }

  throw new Error(`updateDoc requires a document reference, got ${docRef.path}`);
}

async function applyDeleteDoc(docRef: DocRef): Promise<string> {
  const client = requireClient();
  const target = docRef.target;

  if (target.kind === 'user_profile') {
    const {error} = await client.from('user_profiles').delete().eq('uid', target.uid);
    if (error) throw error;
    docCache.delete(docRef.path);
    return scopeKeyForTarget(target);
  }

  if (target.kind === 'user_doc') {
    const {error} = await client
      .from('user_records')
      .delete()
      .eq('owner_id', target.uid)
      .eq('collection', target.col)
      .eq('id', target.id);
    if (error) throw error;
    docCache.delete(docRef.path);
    return scopeKeyForTarget(target);
  }

  if (target.kind === 'space_doc') {
    const {error} = await client.from('spaces').delete().eq('id', target.spaceId);
    if (error) throw error;
    docCache.delete(docRef.path);
    return scopeKeyForTarget(target);
  }

  if (target.kind === 'space_doc_record') {
    const {error} = await client
      .from('space_records')
      .delete()
      .eq('space_id', target.spaceId)
      .eq('collection', target.col)
      .eq('id', target.id);
    if (error) throw error;
    docCache.delete(docRef.path);
    return scopeKeyForTarget(target);
  }

  throw new Error(`deleteDoc requires a document reference, got ${docRef.path}`);
}

export async function setDoc(docRef: DocRef, data: Record<string, unknown>): Promise<void> {
  const scope = await applySetDoc(docRef, data);
  notifyScopes([scope]);
}

export async function updateDoc(docRef: DocRef, patch: Record<string, unknown>): Promise<void> {
  const scope = await applyUpdateDoc(docRef, patch);
  notifyScopes([scope]);
}

export async function deleteDoc(docRef: DocRef): Promise<void> {
  const scope = await applyDeleteDoc(docRef);
  notifyScopes([scope]);
}

type BatchOp =
  | {type: 'set'; ref: DocRef; data: Record<string, unknown>}
  | {type: 'update'; ref: DocRef; data: Record<string, unknown>}
  | {type: 'delete'; ref: DocRef};

export interface StoreWriteBatch {
  set: (ref: DocRef, data: Record<string, unknown>) => void;
  update: (ref: DocRef, data: Record<string, unknown>) => void;
  delete: (ref: DocRef) => void;
  commit: () => Promise<void>;
}

export function writeBatch(_db: StoreDb): StoreWriteBatch {
  const ops: BatchOp[] = [];

  return {
    set(ref, data) {
      ops.push({type: 'set', ref, data});
    },
    update(ref, data) {
      ops.push({type: 'update', ref, data});
    },
    delete(ref) {
      ops.push({type: 'delete', ref});
    },
    async commit() {
      if (ops.length === 0) return;
      const client = requireClient();
      const nowIso = new Date().toISOString();
      const affectedScopes = new Set<string>();

      const bulkUserUpserts: Array<{
        owner_id: string;
        collection: string;
        id: string;
        data: Record<string, unknown>;
        updated_at: string;
      }> = [];
      const bulkUserDeletes = new Map<string, {uid: string; col: string; ids: string[]}>();
      const remainingOps: BatchOp[] = [];

      for (const op of ops) {
        if (op.type === 'set' && op.ref.target.kind === 'user_doc') {
          const clean = stripServerTimestamps(op.data);
          bulkUserUpserts.push({
            owner_id: op.ref.target.uid,
            collection: op.ref.target.col,
            id: op.ref.target.id,
            data: clean,
            updated_at: nowIso,
          });
          docCache.set(op.ref.path, clean);
          affectedScopes.add(scopeKeyForTarget(op.ref.target));
        } else if (op.type === 'delete' && op.ref.target.kind === 'user_doc') {
          const key = `${op.ref.target.uid}:${op.ref.target.col}`;
          const bucket = bulkUserDeletes.get(key) ?? {
            uid: op.ref.target.uid,
            col: op.ref.target.col,
            ids: [],
          };
          bucket.ids.push(op.ref.target.id);
          bulkUserDeletes.set(key, bucket);
          docCache.delete(op.ref.path);
          affectedScopes.add(scopeKeyForTarget(op.ref.target));
        } else {
          remainingOps.push(op);
        }
      }

      if (bulkUserUpserts.length > 0) {
        const {error} = await client
          .from('user_records')
          .upsert(bulkUserUpserts, {onConflict: 'owner_id,collection,id'});
        if (error) throw error;
      }

      for (const bucket of bulkUserDeletes.values()) {
        const {error} = await client
          .from('user_records')
          .delete()
          .eq('owner_id', bucket.uid)
          .eq('collection', bucket.col)
          .in('id', bucket.ids);
        if (error) throw error;
      }

      // Run space creates/deletes before profile updates if mixed in one batch
      const orderedRemaining = [
        ...remainingOps.filter((o) => o.ref.target.kind !== 'user_profile'),
        ...remainingOps.filter((o) => o.ref.target.kind === 'user_profile'),
      ];

      for (const op of orderedRemaining) {
        if (op.type === 'set') {
          affectedScopes.add(await applySetDoc(op.ref, op.data));
        } else if (op.type === 'update') {
          affectedScopes.add(await applyUpdateDoc(op.ref, op.data));
        } else {
          affectedScopes.add(await applyDeleteDoc(op.ref));
        }
      }

      notifyScopes(affectedScopes);
    },
  };
}

export function onSnapshot(
  target: DocRef,
  onNext: (snap: DocSnapshot) => void,
  onError?: (err: unknown) => void
): () => void;
export function onSnapshot(
  target: CollectionRef | QueryRef,
  onNext: (snap: QuerySnapshot) => void,
  onError?: (err: unknown) => void
): () => void;
export function onSnapshot(
  target: DocRef | CollectionRef | QueryRef,
  onNext: ((snap: DocSnapshot) => void) | ((snap: QuerySnapshot) => void),
  onError?: (err: unknown) => void
): () => void {
  let cancelled = false;
  const parsedTarget =
    target.kind === 'query' ? target.collectionRef.target : target.target;
  const scopeKey = scopeKeyForTarget(parsedTarget);

  if (parsedTarget.kind === 'user_profile' || parsedTarget.kind === 'user_collection') {
    currentRealtimeUserId = parsedTarget.uid;
  }

  const refresh = async () => {
    if (cancelled) return;
    try {
      if (target.kind === 'doc') {
        const snap = await getDoc(target);
        if (!cancelled) (onNext as (s: DocSnapshot) => void)(snap);
      } else {
        const snap = await getDocs(target);
        if (!cancelled) (onNext as (s: QuerySnapshot) => void)(snap);
      }
    } catch (err) {
      if (!cancelled && onError) onError(err);
    }
  };

  const listenerId = nextListenerId++;
  activeListeners.set(listenerId, {
    id: listenerId,
    scopeKey,
    refresh,
    timer: null,
  });

  ensureRealtimeSubscription();
  void refresh();

  return () => {
    cancelled = true;
    const entry = activeListeners.get(listenerId);
    if (entry && entry.timer !== null) {
      window.clearTimeout(entry.timer);
    }
    activeListeners.delete(listenerId);
    ensureRealtimeSubscription();
  };
}

export async function joinTogetherSpaceRpc(
  spaceId: string,
  inviteCode: string,
  memberName: string,
  uid?: string
): Promise<{ok: boolean; error?: string}> {
  const client = requireClient();
  const {data, error} = await client.rpc('join_together_space', {
    p_space_id: spaceId,
    p_invite_code: inviteCode,
    p_member_name: memberName,
  });

  if (error) {
    throw error;
  }

  const result = (data ?? {ok: false, error: 'Could not join this shared space.'}) as {
    ok?: boolean;
    error?: string;
  };

  if (result.ok) {
    const scopes = ['spaces'];
    if (uid) scopes.push(`user_profiles:${uid}`);
    notifyScopes(scopes);
  }

  return {
    ok: Boolean(result.ok),
    error: result.error,
  };
}
