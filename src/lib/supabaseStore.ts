import type {RealtimeChannel} from '@supabase/supabase-js';
import {createDebouncedStorageWriter} from './debouncedStorage';
import {
  enqueueOutboxMutation,
  enqueueOutboxMutationsBatch,
  flushOfflineOutbox,
  hydrateOfflineOutbox,
  isDeviceOnline,
  isRetryableNetworkError,
  type OutboxMutation,
} from './offlineOutbox';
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
  invite_expires_at?: string | null;
  invite_revoked?: boolean | null;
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
    ...(row.invite_expires_at !== undefined ? {inviteExpiresAt: row.invite_expires_at} : {}),
    ...(row.invite_revoked !== undefined ? {inviteRevoked: Boolean(row.invite_revoked)} : {}),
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
    ...(data.inviteExpiresAt !== undefined
      ? {invite_expires_at: typeof data.inviteExpiresAt === 'string' ? data.inviteExpiresAt : null}
      : {}),
    ...(data.inviteRevoked !== undefined ? {invite_revoked: Boolean(data.inviteRevoked)} : {}),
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
  if ('inviteCode' in patch) row.invite_code = patch.inviteCode;
  if ('inviteExpiresAt' in patch) row.invite_expires_at = patch.inviteExpiresAt ?? null;
  if ('inviteRevoked' in patch) row.invite_revoked = Boolean(patch.inviteRevoked);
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

let supabaseClientOverride: typeof supabase = null;

function getClient() {
  return supabaseClientOverride ?? supabase;
}

export function setSupabaseClientForTesting(client: typeof supabase): void {
  supabaseClientOverride = client;
}

function requireClient() {
  const client = getClient();
  if (!client) {
    throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }
  return client;
}

export const POSTGREST_PAGE_SIZE = 1000;
export const DELETE_IN_CHUNK_SIZE = 100;

export function chunkArray<T>(items: readonly T[], size: number = DELETE_IN_CHUNK_SIZE): T[][] {
  if (items.length === 0) return [];
  const step = Math.max(1, size);
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += step) {
    chunks.push(items.slice(i, i + step));
  }
  return chunks;
}

export async function fetchAllRowsPaged<TRow>(
  buildQuery: (
    from: number,
    to: number
  ) => PromiseLike<{
    data: TRow[] | null;
    error: unknown;
  }>,
  pageSize: number = POSTGREST_PAGE_SIZE
): Promise<{data: TRow[]; error: unknown}> {
  const rows: TRow[] = [];
  let from = 0;

  while (true) {
    const to = from + pageSize - 1;
    const res = await buildQuery(from, to);
    if (res.error) {
      return {data: [], error: res.error};
    }
    const page = Array.isArray(res.data) ? res.data : [];
    rows.push(...page);
    if (page.length < pageSize) {
      return {data: rows, error: null};
    }
    from += pageSize;
  }
}

export function scopeKeyForTarget(target: ParsedStoreTarget): string {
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

export function getDocIdFromTarget(target: ParsedStoreTarget): string | null {
  switch (target.kind) {
    case 'user_profile':
      return target.uid;
    case 'user_doc':
      return target.id;
    case 'space_doc':
      return target.spaceId;
    case 'space_doc_record':
      return target.id;
    default:
      return null;
  }
}

export function collectionPathForTarget(target: ParsedStoreTarget): string | null {
  switch (target.kind) {
    case 'user_doc':
      return `users/${target.uid}/${target.col}`;
    case 'space_doc':
      return 'spaces';
    case 'space_doc_record':
      return `spaces/${target.spaceId}/${target.col}`;
    default:
      return null;
  }
}

export interface OptimisticCache {
  docs: Map<string, Record<string, unknown>>;
  collections: Map<string, Map<string, Record<string, unknown>>>;
}

export interface CacheMutationSnapshot {
  prevDoc: Record<string, unknown> | undefined;
  hadDoc: boolean;
  scopeKey: string;
  docId: string | null;
  prevColHadDoc: boolean;
  prevColDoc: Record<string, unknown> | undefined;
}

export function createOptimisticCache(): OptimisticCache {
  return {
    docs: new Map(),
    collections: new Map(),
  };
}

export function applyCacheSet(
  cache: OptimisticCache,
  docRef: DocRef,
  record: Record<string, unknown>
): CacheMutationSnapshot {
  const scopeKey = scopeKeyForTarget(docRef.target);
  const docId = getDocIdFromTarget(docRef.target);
  const colMap = cache.collections.get(scopeKey);
  const snapshot: CacheMutationSnapshot = {
    hadDoc: cache.docs.has(docRef.path),
    prevDoc: cache.docs.get(docRef.path),
    scopeKey,
    docId,
    prevColHadDoc: Boolean(docId && colMap?.has(docId)),
    prevColDoc: docId ? colMap?.get(docId) : undefined,
  };

  cache.docs.set(docRef.path, record);
  if (docId && docRef.target.kind !== 'user_profile') {
    const nextCol = colMap ?? new Map<string, Record<string, unknown>>();
    nextCol.set(docId, record);
    if (!colMap) cache.collections.set(scopeKey, nextCol);
  }
  return snapshot;
}

export function applyCacheDelete(
  cache: OptimisticCache,
  docRef: DocRef
): CacheMutationSnapshot {
  const scopeKey = scopeKeyForTarget(docRef.target);
  const docId = getDocIdFromTarget(docRef.target);
  const colMap = cache.collections.get(scopeKey);
  const snapshot: CacheMutationSnapshot = {
    hadDoc: cache.docs.has(docRef.path),
    prevDoc: cache.docs.get(docRef.path),
    scopeKey,
    docId,
    prevColHadDoc: Boolean(docId && colMap?.has(docId)),
    prevColDoc: docId ? colMap?.get(docId) : undefined,
  };

  cache.docs.delete(docRef.path);
  if (docId && colMap) {
    colMap.delete(docId);
  }
  return snapshot;
}

export function rollbackCacheMutation(
  cache: OptimisticCache,
  docRef: DocRef,
  snap: CacheMutationSnapshot
): void {
  if (snap.hadDoc && snap.prevDoc !== undefined) {
    cache.docs.set(docRef.path, snap.prevDoc);
  } else {
    cache.docs.delete(docRef.path);
  }

  if (snap.docId) {
    const colMap = cache.collections.get(snap.scopeKey);
    if (colMap) {
      if (snap.prevColHadDoc && snap.prevColDoc !== undefined) {
        colMap.set(snap.docId, snap.prevColDoc);
      } else {
        colMap.delete(snap.docId);
      }
    }
  }
}

const storeCache = createOptimisticCache();
const localWriteUntil = new Map<string, number>();
const hydratedWorkspaceUids = new Set<string>();
const hydratingWorkspaceUids = new Set<string>();
const ECHO_SUPPRESSION_MS = 2500;
const WS_CACHE_PREFIX = 'stakd_ws_cache_v1:';
const SENSITIVE_LOCAL_STORAGE_KEYS = [
  'stakd_daily_reminder_pref_v1',
  'stakd_active_space_id',
  'stakd_space_invite_meta_v1',
  'stakd_cat_group_order_v1',
  'stakd_cat_item_order_v1',
] as const;
const ALL_USER_COLLECTIONS = [
  'accounts',
  'pockets',
  'categoryGroups',
  'budgetCategories',
  'transactions',
  'recurringItems',
  'goals',
  'holdings',
  'snapshots',
  'savingsTargets',
  'creditCards',
  'loans',
  'receivables',
  'insurancePolicies',
  'forexPositions',
] as const;
const ALL_SPACE_COLLECTIONS = ['accounts', 'transactions', 'recurringItems', 'goals'] as const;
const localCacheWriter = createDebouncedStorageWriter({delayMs: 750});

interface ActiveListener {
  id: number;
  scopeKey: string;
  target: DocRef | CollectionRef | QueryRef;
  emitCached: () => boolean;
  refresh: () => Promise<void>;
  timer: number | null;
}

let nextListenerId = 1;
const activeListeners = new Map<number, ActiveListener>();
let realtimeChannel: RealtimeChannel | null = null;
let realtimeChannelKey: string | null = null;
let realtimeChannelSeq = 0;
let currentRealtimeUserId: string | null = null;

export interface RealtimePostgresPayload {
  eventType?: 'INSERT' | 'UPDATE' | 'DELETE' | string;
  new?: Record<string, unknown> | null;
  old?: Record<string, unknown> | null;
}

export interface RealtimeSubscriptionConfig {
  event: '*';
  schema: 'public';
  table: 'user_profiles' | 'user_records' | 'spaces' | 'space_records';
  filter?: string;
}

export type RealtimeEventResult = 'suppressed' | 'patched' | 'refresh' | 'ignored';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Extracts the relevant row from a Supabase Realtime `postgres_changes` payload.
 * On DELETE, `@supabase/supabase-js` v2 sets `payload.new = {}` (truthy!), so
 * we explicitly read `payload.old` for DELETE and fall back only when the
 * primary key field is missing.
 */
export function extractRealtimeRow(
  payload: RealtimePostgresPayload,
  primaryKey: 'uid' | 'owner_id' | 'space_id'
): Record<string, unknown> | null {
  const primary = payload.eventType === 'DELETE' ? payload.old : payload.new;
  const secondary = payload.eventType === 'DELETE' ? payload.new : payload.old;
  const hasPk = (obj: unknown): obj is Record<string, unknown> =>
    isPlainObject(obj) && typeof obj[primaryKey] === 'string' && obj[primaryKey].length > 0;
  if (hasPk(primary)) return primary;
  if (hasPk(secondary)) return secondary;
  return null;
}

export function buildRealtimeSubscriptionConfigs(
  uid: string | null,
  spaceIds: Iterable<string>
): RealtimeSubscriptionConfig[] {
  const configs: RealtimeSubscriptionConfig[] = [];
  if (uid) {
    configs.push({
      event: '*',
      schema: 'public',
      table: 'user_profiles',
      filter: `uid=eq.${uid}`,
    });
    configs.push({
      event: '*',
      schema: 'public',
      table: 'user_records',
      filter: `owner_id=eq.${uid}`,
    });
  }
  configs.push({
    event: '*',
    schema: 'public',
    table: 'spaces',
  });
  const uniqueSpaceIds = Array.from(new Set(spaceIds)).filter(Boolean).sort();
  for (const spaceId of uniqueSpaceIds) {
    // Filter shared space records by space_id (never owner_id), otherwise
    // partner edits and deletes would be missed.
    configs.push({
      event: '*',
      schema: 'public',
      table: 'space_records',
      filter: `space_id=eq.${spaceId}`,
    });
  }
  return configs;
}

function buildRecordFromRealtimeRow(
  row: Record<string, unknown>,
  data: Record<string, unknown>
): Record<string, unknown> {
  return {
    ...data,
    ...(typeof row.created_at === 'string' ? {createdAt: row.created_at} : {}),
    ...(typeof row.updated_at === 'string' ? {updatedAt: row.updated_at} : {}),
  };
}

function markLocalWrite(scopes: Iterable<string>): void {
  const until = Date.now() + ECHO_SUPPRESSION_MS;
  for (const scope of scopes) {
    localWriteUntil.set(scope, until);
  }
}

function isEchoSuppressed(scope: string): boolean {
  const until = localWriteUntil.get(scope) ?? 0;
  return Date.now() < until;
}

function emitScopesImmediately(scopes: Iterable<string>): void {
  const scopeSet = new Set(scopes);
  activeListeners.forEach((listener) => {
    if (
      scopeSet.has(listener.scopeKey) ||
      (scopeSet.has('user_records:*') && listener.scopeKey.startsWith('user_records:')) ||
      (scopeSet.has('space_records:*') && listener.scopeKey.startsWith('space_records:'))
    ) {
      const emitted = listener.emitCached();
      if (!emitted) {
        if (listener.timer !== null) {
          window.clearTimeout(listener.timer);
          listener.timer = null;
        }
        void listener.refresh();
      }
    }
  });
}

function scheduleRemoteRefresh(scopes: Iterable<string>): void {
  const scopeSet = new Set(scopes);
  activeListeners.forEach((listener) => {
    if (
      scopeSet.has(listener.scopeKey) ||
      (scopeSet.has('user_records:*') && listener.scopeKey.startsWith('user_records:')) ||
      (scopeSet.has('space_records:*') && listener.scopeKey.startsWith('space_records:'))
    ) {
      if (isEchoSuppressed(listener.scopeKey)) return;
      if (listener.timer !== null) {
        window.clearTimeout(listener.timer);
      }
      listener.timer = window.setTimeout(() => {
        listener.timer = null;
        void listener.refresh();
      }, 25);
    }
  });
}

export function handleRealtimeUserProfileEvent(
  payload: RealtimePostgresPayload
): RealtimeEventResult {
  const row = extractRealtimeRow(payload, 'uid');
  const uid = typeof row?.uid === 'string' && row.uid ? row.uid : null;
  if (!uid) return 'ignored';

  const scopeKey = `user_profiles:${uid}`;
  if (isEchoSuppressed(scopeKey)) return 'suppressed';

  if (payload.eventType === 'DELETE') {
    storeCache.docs.delete(`users/${uid}`);
    scheduleRemoteRefresh([scopeKey]);
    return 'refresh';
  }

  if (row && isPlainObject(row.data)) {
    const merged: Record<string, unknown> = {
      ...buildRecordFromRealtimeRow(row, row.data),
      uid,
    };
    storeCache.docs.set(`users/${uid}`, merged);
    emitScopesImmediately([scopeKey]);
    if (currentRealtimeUserId === uid) scheduleLocalCacheSave(uid);
    return 'patched';
  }

  scheduleRemoteRefresh([scopeKey]);
  return 'refresh';
}

export function handleRealtimeUserRecordEvent(
  payload: RealtimePostgresPayload
): RealtimeEventResult {
  const row = extractRealtimeRow(payload, 'owner_id');
  const ownerId = typeof row?.owner_id === 'string' && row.owner_id ? row.owner_id : null;
  const col = typeof row?.collection === 'string' && row.collection ? row.collection : null;
  const id = typeof row?.id === 'string' && row.id ? row.id : null;

  if (!ownerId || !col) {
    scheduleRemoteRefresh(['user_records:*']);
    return 'refresh';
  }

  const scopeKey = `user_records:${ownerId}:${col}`;
  if (isEchoSuppressed(scopeKey)) return 'suppressed';

  if (payload.eventType === 'DELETE') {
    if (id && storeCache.collections.has(scopeKey)) {
      applyCacheDelete(storeCache, doc(db, 'users', ownerId, col, id));
      emitScopesImmediately([scopeKey]);
      if (currentRealtimeUserId === ownerId) scheduleLocalCacheSave(ownerId);
      return 'patched';
    }
    scheduleRemoteRefresh([scopeKey]);
    return 'refresh';
  }

  if (id && row && isPlainObject(row.data) && storeCache.collections.has(scopeKey)) {
    const record = buildRecordFromRealtimeRow(row, row.data);
    applyCacheSet(storeCache, doc(db, 'users', ownerId, col, id), record);
    emitScopesImmediately([scopeKey]);
    if (currentRealtimeUserId === ownerId) scheduleLocalCacheSave(ownerId);
    return 'patched';
  }

  scheduleRemoteRefresh([scopeKey]);
  return 'refresh';
}

export function handleRealtimeSpaceRecordEvent(
  payload: RealtimePostgresPayload
): RealtimeEventResult {
  const row = extractRealtimeRow(payload, 'space_id');
  const spaceId = typeof row?.space_id === 'string' && row.space_id ? row.space_id : null;
  const col = typeof row?.collection === 'string' && row.collection ? row.collection : null;
  const id = typeof row?.id === 'string' && row.id ? row.id : null;

  if (!spaceId || !col) {
    scheduleRemoteRefresh(['space_records:*']);
    return 'refresh';
  }

  const scopeKey = `space_records:${spaceId}:${col}`;
  if (isEchoSuppressed(scopeKey)) return 'suppressed';

  if (payload.eventType === 'DELETE') {
    if (id && storeCache.collections.has(scopeKey)) {
      applyCacheDelete(storeCache, doc(db, 'spaces', spaceId, col, id));
      emitScopesImmediately([scopeKey]);
      return 'patched';
    }
    scheduleRemoteRefresh([scopeKey]);
    return 'refresh';
  }

  if (id && row && isPlainObject(row.data) && storeCache.collections.has(scopeKey)) {
    const record = buildRecordFromRealtimeRow(row, row.data);
    applyCacheSet(storeCache, doc(db, 'spaces', spaceId, col, id), record);
    emitScopesImmediately([scopeKey]);
    return 'patched';
  }

  scheduleRemoteRefresh([scopeKey]);
  return 'refresh';
}

function deriveRealtimeSubscriptionTarget(): {uid: string | null; spaceIds: string[]} {
  let uid: string | null = currentRealtimeUserId;
  const spaceIdSet = new Set<string>();

  activeListeners.forEach((listener) => {
    const parsed =
      listener.target.kind === 'query'
        ? listener.target.collectionRef.target
        : listener.target.target;
    if (
      !uid &&
      (parsed.kind === 'user_profile' ||
        parsed.kind === 'user_collection' ||
        parsed.kind === 'user_doc')
    ) {
      uid = parsed.uid;
    } else if (
      parsed.kind === 'space_collection' ||
      parsed.kind === 'space_doc_record'
    ) {
      spaceIdSet.add(parsed.spaceId);
    }
  });

  return {
    uid,
    spaceIds: Array.from(spaceIdSet).sort(),
  };
}

function ensureRealtimeSubscription(): void {
  if (!supabase || typeof window === 'undefined') return;
  if (activeListeners.size === 0) {
    if (realtimeChannel) {
      void supabase.removeChannel(realtimeChannel);
      realtimeChannel = null;
      realtimeChannelKey = null;
      currentRealtimeUserId = null;
    }
    return;
  }

  const {uid, spaceIds} = deriveRealtimeSubscriptionTarget();
  const nextKey = JSON.stringify({uid, spaceIds});
  if (realtimeChannel && realtimeChannelKey === nextKey) return;

  if (realtimeChannel) {
    void supabase.removeChannel(realtimeChannel);
    realtimeChannel = null;
    realtimeChannelKey = null;
  }

  const configs = buildRealtimeSubscriptionConfigs(uid, spaceIds);
  // Use a unique topic per rebuild because `removeChannel` unsubscribes asynchronously.
  const channel = supabase.channel(`stakd-live-sync-${++realtimeChannelSeq}`);
  for (const config of configs) {
    if (config.table === 'user_profiles') {
      channel.on('postgres_changes', config, (payload) => {
        handleRealtimeUserProfileEvent(payload);
      });
    } else if (config.table === 'user_records') {
      channel.on('postgres_changes', config, (payload) => {
        handleRealtimeUserRecordEvent(payload);
      });
    } else if (config.table === 'spaces') {
      channel.on('postgres_changes', config, () => {
        scheduleRemoteRefresh(['spaces']);
      });
    } else if (config.table === 'space_records') {
      channel.on('postgres_changes', config, (payload) => {
        handleRealtimeSpaceRecordEvent(payload);
      });
    }
  }

  realtimeChannelKey = nextKey;
  realtimeChannel = channel.subscribe();
}

export function clearLocalWorkspaceCache(storage?: Storage): void {
  const target =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!target) return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < target.length; i++) {
      const key = target.key(i);
      if (key && key.startsWith(WS_CACHE_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      target.removeItem(key);
    }
    for (const key of SENSITIVE_LOCAL_STORAGE_KEYS) {
      target.removeItem(key);
    }
  } catch {
    // Ignore restricted storage environments
  }
}

export function resetStoreCache(options?: {clearLocalStorage?: boolean}): void {
  storeCache.docs.clear();
  storeCache.collections.clear();
  localWriteUntil.clear();
  hydratedWorkspaceUids.clear();
  hydratingWorkspaceUids.clear();
  localCacheWriter.cancel();
  if (options?.clearLocalStorage) {
    clearLocalWorkspaceCache();
  }
  if (supabase && realtimeChannel) {
    void supabase.removeChannel(realtimeChannel);
  }
  realtimeChannel = null;
  realtimeChannelKey = null;
  currentRealtimeUserId = null;
}

function scheduleLocalCacheSave(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  localCacheWriter.schedule(`${WS_CACHE_PREFIX}${uid}`, () => {
    const profileDoc = storeCache.docs.get(`users/${uid}`) ?? null;
    const collections: Record<string, Record<string, Record<string, unknown>>> = {};
    for (const col of ALL_USER_COLLECTIONS) {
      const scopeKey = scopeKeyForTarget({kind: 'user_collection', uid, col});
      const map = storeCache.collections.get(scopeKey);
      if (map) {
        collections[col] = Object.fromEntries(map.entries());
      }
    }
    const spacesMap = storeCache.collections.get(scopeKeyForTarget({kind: 'spaces_collection'}));
    const payload = {
      v: 1,
      savedAt: Date.now(),
      profile: profileDoc,
      collections,
      spaces: spacesMap ? Object.fromEntries(spacesMap.entries()) : undefined,
    };
    return JSON.stringify(payload);
  });
}

/**
 * Synchronously hydrates in-memory storeCache from persistent localStorage SWR cache
 * so returning visits render immediately at 0ms before background Supabase reconciliation.
 */
export function hydrateStoreFromLocalCache(uid: string): boolean {
  if (typeof window === 'undefined' || !uid) return false;
  try {
    const raw = window.localStorage.getItem(`${WS_CACHE_PREFIX}${uid}`);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as {
      v?: number;
      profile?: Record<string, unknown> | null;
      collections?: Record<string, Record<string, Record<string, unknown>>>;
      spaces?: Record<string, Record<string, unknown>>;
    };
    if (!parsed || parsed.v !== 1 || !parsed.profile) return false;

    storeCache.docs.set(`users/${uid}`, parsed.profile);
    if (parsed.collections) {
      for (const [col, entries] of Object.entries(parsed.collections)) {
        const colPath = `users/${uid}/${col}`;
        const scopeKey = scopeKeyForTarget({kind: 'user_collection', uid, col});
        const map = new Map<string, Record<string, unknown>>();
        for (const [id, data] of Object.entries(entries)) {
          map.set(id, data);
          storeCache.docs.set(`${colPath}/${id}`, data);
        }
        storeCache.collections.set(scopeKey, map);
      }
    }
    if (parsed.spaces) {
      const spacesMap = new Map<string, Record<string, unknown>>();
      for (const [id, data] of Object.entries(parsed.spaces)) {
        spacesMap.set(id, data);
        storeCache.docs.set(`spaces/${id}`, data);
      }
      storeCache.collections.set(scopeKeyForTarget({kind: 'spaces_collection'}), spacesMap);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Single-wave parallel workspace hydration: collapses 22 sequential/fragmented queries
 * into 3–4 parallel Postgres reads (`user_profiles`, 1 `user_records` query, `spaces`,
 * and optionally 1 `space_records` query), populating storeCache and emitting immediately.
 */
export async function hydrateUserWorkspace(
  uid: string,
  cachedSpaceId?: string
): Promise<Record<string, unknown> | null> {
  const client = getClient();
  if (!client || !uid) return null;
  const spaceToPrefetch = cachedSpaceId && cachedSpaceId !== 'mine' ? cachedSpaceId : '';

  hydratingWorkspaceUids.add(uid);
  try {
    const [profileRes, recordsRes, spacesRes, spaceRecordsRes] = await Promise.all([
      client
        .from('user_profiles')
        .select('uid, data, created_at, updated_at')
        .eq('uid', uid)
        .maybeSingle(),
      fetchAllRowsPaged<{collection: string; id: string; data: Record<string, unknown>}>(
        (from, to) =>
          client
            .from('user_records')
            .select('collection, id, data')
            .eq('owner_id', uid)
            .order('collection', {ascending: true})
            .order('id', {ascending: true})
            .range(from, to)
      ),
      client
        .from('spaces')
        .select('*')
        .contains('member_ids', [uid]),
      spaceToPrefetch
        ? fetchAllRowsPaged<{collection: string; id: string; data: Record<string, unknown>}>(
            (from, to) =>
              client
                .from('space_records')
                .select('collection, id, data')
                .eq('space_id', spaceToPrefetch)
                .order('collection', {ascending: true})
                .order('id', {ascending: true})
                .range(from, to)
          )
        : Promise.resolve({data: null, error: null}),
    ]);

    let profileData: Record<string, unknown> | null = null;
    if (!profileRes.error && profileRes.data) {
      profileData = {
        ...((profileRes.data.data as Record<string, unknown>) ?? {}),
        uid: profileRes.data.uid,
      };
      storeCache.docs.set(`users/${uid}`, profileData);
    }

    if (!recordsRes.error && Array.isArray(recordsRes.data)) {
      const grouped = new Map<string, Map<string, Record<string, unknown>>>();
      for (const col of ALL_USER_COLLECTIONS) {
        grouped.set(col, new Map());
      }
      for (const row of recordsRes.data as Array<{
        collection: string;
        id: string;
        data: Record<string, unknown>;
      }>) {
        let colMap = grouped.get(row.collection);
        if (!colMap) {
          colMap = new Map();
          grouped.set(row.collection, colMap);
        }
        const cleanData = row.data ?? {};
        colMap.set(row.id, cleanData);
        storeCache.docs.set(`users/${uid}/${row.collection}/${row.id}`, cleanData);
      }
      for (const [col, colMap] of grouped.entries()) {
        storeCache.collections.set(scopeKeyForTarget({kind: 'user_collection', uid, col}), colMap);
      }
    }

    if (!spacesRes.error && Array.isArray(spacesRes.data)) {
      const spacesMap = new Map<string, Record<string, unknown>>();
      for (const row of spacesRes.data as SpaceRow[]) {
        const mapped = spaceRowToDoc(row);
        spacesMap.set(row.id, mapped);
        storeCache.docs.set(`spaces/${row.id}`, mapped);
      }
      storeCache.collections.set(scopeKeyForTarget({kind: 'spaces_collection'}), spacesMap);
    }

    if (spaceToPrefetch && !spaceRecordsRes.error && Array.isArray(spaceRecordsRes.data)) {
      const groupedSpace = new Map<string, Map<string, Record<string, unknown>>>();
      for (const col of ALL_SPACE_COLLECTIONS) {
        groupedSpace.set(col, new Map());
      }
      for (const row of spaceRecordsRes.data as Array<{
        collection: string;
        id: string;
        data: Record<string, unknown>;
      }>) {
        let colMap = groupedSpace.get(row.collection);
        if (!colMap) {
          colMap = new Map();
          groupedSpace.set(row.collection, colMap);
        }
        const cleanData = row.data ?? {};
        colMap.set(row.id, cleanData);
        storeCache.docs.set(`spaces/${spaceToPrefetch}/${row.collection}/${row.id}`, cleanData);
      }
      for (const [col, colMap] of groupedSpace.entries()) {
        storeCache.collections.set(
          scopeKeyForTarget({kind: 'space_collection', spaceId: spaceToPrefetch, col}),
          colMap
        );
      }
    }

    hydratedWorkspaceUids.add(uid);
    const scopes = [`user_profiles:${uid}`, 'user_records:*', 'spaces'];
    if (spaceToPrefetch) scopes.push('space_records:*');
    emitScopesImmediately(scopes);
    scheduleLocalCacheSave(uid);
    return profileData;
  } finally {
    hydratingWorkspaceUids.delete(uid);
  }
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
      storeCache.docs.delete(docRef.path);
      return {id: target.uid, ref: docRef, exists: () => false, data: () => undefined};
    }
    const merged = {
      ...((data.data as Record<string, unknown>) ?? {}),
      uid: data.uid,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
    storeCache.docs.set(docRef.path, merged);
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
      applyCacheDelete(storeCache, docRef);
      return {id: target.id, ref: docRef, exists: () => false, data: () => undefined};
    }
    const merged = {
      ...((data.data as Record<string, unknown>) ?? {}),
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
    storeCache.docs.set(docRef.path, merged);
    storeCache.collections.get(scopeKeyForTarget(target))?.set(target.id, merged);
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
      applyCacheDelete(storeCache, docRef);
      return {id: target.spaceId, ref: docRef, exists: () => false, data: () => undefined};
    }
    const mapped = spaceRowToDoc(data as SpaceRow);
    storeCache.docs.set(docRef.path, mapped);
    storeCache.collections.get(scopeKeyForTarget(target))?.set(target.spaceId, mapped);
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
      applyCacheDelete(storeCache, docRef);
      return {id: target.id, ref: docRef, exists: () => false, data: () => undefined};
    }
    const merged = {
      ...((data.data as Record<string, unknown>) ?? {}),
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
    storeCache.docs.set(docRef.path, merged);
    storeCache.collections.get(scopeKeyForTarget(target))?.set(target.id, merged);
    return {id: target.id, ref: docRef, exists: () => true, data: () => merged};
  }

  throw new Error(`getDoc requires a document reference, got ${docRef.path}`);
}

export async function getDocs(targetOrQuery: CollectionRef | QueryRef): Promise<QuerySnapshot> {
  const client = requireClient();
  const colRef = targetOrQuery.kind === 'query' ? targetOrQuery.collectionRef : targetOrQuery;
  const filters = targetOrQuery.kind === 'query' ? targetOrQuery.filters : [];
  const target = colRef.target;
  const scopeKey = scopeKeyForTarget(target);

  if (target.kind === 'user_collection') {
    const {data, error} = await fetchAllRowsPaged<{
      id: string;
      data: Record<string, unknown> | null;
      created_at?: string;
      updated_at?: string;
    }>((from, to) =>
      client
        .from('user_records')
        .select('id, data, created_at, updated_at')
        .eq('owner_id', target.uid)
        .eq('collection', target.col)
        .order('id', {ascending: true})
        .range(from, to)
    );
    if (error) throw error;

    const colMap = new Map<string, Record<string, unknown>>();
    const docs: QueryDocSnapshot[] = [];
    for (const row of data) {
      const record = {
        ...((row.data as Record<string, unknown>) ?? {}),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
      const itemRef = doc(db, 'users', target.uid, target.col, row.id);
      storeCache.docs.set(itemRef.path, record);
      colMap.set(row.id, record);
      if (matchesFilters(record, filters)) {
        docs.push({id: row.id, ref: itemRef, data: () => record});
      }
    }
    storeCache.collections.set(scopeKey, colMap);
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

    const colMap = new Map<string, Record<string, unknown>>();
    const docs: QueryDocSnapshot[] = [];
    for (const row of data ?? []) {
      const record = spaceRowToDoc(row as SpaceRow);
      const itemRef = doc(db, 'spaces', row.id);
      storeCache.docs.set(itemRef.path, record);
      colMap.set(row.id, record);
      if (matchesFilters(record, filters)) {
        docs.push({id: row.id, ref: itemRef, data: () => record});
      }
    }
    storeCache.collections.set(scopeKey, colMap);
    return {docs};
  }

  if (target.kind === 'space_collection') {
    const {data, error} = await fetchAllRowsPaged<{
      id: string;
      data: Record<string, unknown> | null;
      created_at?: string;
      updated_at?: string;
    }>((from, to) =>
      client
        .from('space_records')
        .select('id, data, created_at, updated_at')
        .eq('space_id', target.spaceId)
        .eq('collection', target.col)
        .order('id', {ascending: true})
        .range(from, to)
    );
    if (error) throw error;

    const colMap = new Map<string, Record<string, unknown>>();
    const docs: QueryDocSnapshot[] = [];
    for (const row of data) {
      const record = {
        ...((row.data as Record<string, unknown>) ?? {}),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
      const itemRef = doc(db, 'spaces', target.spaceId, target.col, row.id);
      storeCache.docs.set(itemRef.path, record);
      colMap.set(row.id, record);
      if (matchesFilters(record, filters)) {
        docs.push({id: row.id, ref: itemRef, data: () => record});
      }
    }
    storeCache.collections.set(scopeKey, colMap);
    return {docs};
  }

  throw new Error(`getDocs requires a collection or query, got ${colRef.path}`);
}

async function persistSetDoc(
  docRef: DocRef,
  clean: Record<string, unknown>,
  nowIso: string
): Promise<void> {
  const client = requireClient();
  const target = docRef.target;

  if (target.kind === 'user_profile') {
    const {error} = await client
      .from('user_profiles')
      .upsert({uid: target.uid, data: clean, updated_at: nowIso}, {onConflict: 'uid'});
    if (error) throw error;
    return;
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
    return;
  }

  if (target.kind === 'space_doc') {
    const row = spaceDocToRow(target.spaceId, clean);
    const {error} = await client
      .from('spaces')
      .upsert({...row, updated_at: nowIso}, {onConflict: 'id'});
    if (error) {
      // Graceful fallback before optional invite_expires_at / invite_revoked migration is applied
      const msg = String(error.message || '').toLowerCase();
      if (
        error.code === '42703' ||
        error.code === 'PGRST204' ||
        msg.includes('invite_expires_at') ||
        msg.includes('invite_revoked')
      ) {
        const {invite_expires_at: _e, invite_revoked: _r, ...legacyRow} = row;
        const retry = await client
          .from('spaces')
          .upsert({...legacyRow, updated_at: nowIso}, {onConflict: 'id'});
        if (retry.error) throw retry.error;
        return;
      }
      throw error;
    }
    return;
  }

  if (target.kind === 'space_doc_record') {
    const ownerId =
      typeof clean.ownerId === 'string' && clean.ownerId
        ? clean.ownerId
        : currentRealtimeUserId || (await client.auth.getSession()).data.session?.user?.id || '';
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
    return;
  }

  throw new Error(`setDoc requires a document reference, got ${docRef.path}`);
}

async function persistUpdateDoc(
  docRef: DocRef,
  cleanPatch: Record<string, unknown>,
  merged: Record<string, unknown>,
  nowIso: string
): Promise<void> {
  const client = requireClient();
  const target = docRef.target;

  if (target.kind === 'user_profile') {
    const {error} = await client
      .from('user_profiles')
      .update({data: merged, updated_at: nowIso})
      .eq('uid', target.uid);
    if (error) throw error;
    return;
  }

  if (target.kind === 'user_doc') {
    const {error} = await client
      .from('user_records')
      .update({data: merged, updated_at: nowIso})
      .eq('owner_id', target.uid)
      .eq('collection', target.col)
      .eq('id', target.id);
    if (error) throw error;
    return;
  }

  if (target.kind === 'space_doc') {
    const patchRow = buildSpacePatchRow(cleanPatch);
    const {error} = await client.from('spaces').update(patchRow).eq('id', target.spaceId);
    if (error) throw error;
    return;
  }

  if (target.kind === 'space_doc_record') {
    const {error} = await client
      .from('space_records')
      .update({data: merged, updated_at: nowIso})
      .eq('space_id', target.spaceId)
      .eq('collection', target.col)
      .eq('id', target.id);
    if (error) throw error;
    return;
  }

  throw new Error(`updateDoc requires a document reference, got ${docRef.path}`);
}

async function persistDeleteDoc(docRef: DocRef): Promise<void> {
  const client = requireClient();
  const target = docRef.target;

  if (target.kind === 'user_profile') {
    const {error} = await client.from('user_profiles').delete().eq('uid', target.uid);
    if (error) throw error;
    return;
  }

  if (target.kind === 'user_doc') {
    const {error} = await client
      .from('user_records')
      .delete()
      .eq('owner_id', target.uid)
      .eq('collection', target.col)
      .eq('id', target.id);
    if (error) throw error;
    return;
  }

  if (target.kind === 'space_doc') {
    const {error} = await client.from('spaces').delete().eq('id', target.spaceId);
    if (error) throw error;
    return;
  }

  if (target.kind === 'space_doc_record') {
    const {error} = await client
      .from('space_records')
      .delete()
      .eq('space_id', target.spaceId)
      .eq('collection', target.col)
      .eq('id', target.id);
    if (error) throw error;
    return;
  }

  throw new Error(`deleteDoc requires a document reference, got ${docRef.path}`);
}

export async function executeOutboxMutation(mutation: OutboxMutation): Promise<void> {
  const ref = doc(db, mutation.path);
  markLocalWrite([scopeKeyForTarget(ref.target)]);
  if (mutation.op === 'set') {
    await persistSetDoc(ref, mutation.data ?? {}, mutation.updatedAt);
  } else if (mutation.op === 'update') {
    const merged = mutation.merged ?? {
      ...(storeCache.docs.get(mutation.path) ?? {}),
      ...(mutation.data ?? {}),
    };
    await persistUpdateDoc(ref, mutation.data ?? {}, merged, mutation.updatedAt);
  } else {
    await persistDeleteDoc(ref);
  }
}

export async function flushPendingOfflineWrites(): Promise<{
  flushed: number;
  remaining: number;
}> {
  if (!getClient() || !isDeviceOnline()) {
    return {flushed: 0, remaining: 0};
  }
  return flushOfflineOutbox(executeOutboxMutation);
}

let outboxListenersRegistered = false;
function ensureOutboxListeners(): void {
  if (outboxListenersRegistered || typeof window === 'undefined') return;
  outboxListenersRegistered = true;
  const triggerFlush = () => {
    if (isDeviceOnline()) {
      void flushPendingOfflineWrites();
    }
  };
  window.addEventListener('online', triggerFlush);
  window.addEventListener('focus', triggerFlush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') triggerFlush();
  });
  void hydrateOfflineOutbox().then(() => {
    triggerFlush();
  });
}

export async function setDoc(docRef: DocRef, data: Record<string, unknown>): Promise<void> {
  ensureOutboxListeners();
  const nowIso = new Date().toISOString();
  const clean = stripServerTimestamps(data, nowIso);
  const optimisticRecord =
    docRef.target.kind === 'user_profile'
      ? {...clean, uid: docRef.target.uid}
      : clean;
  const scope = scopeKeyForTarget(docRef.target);
  const undoSnap = applyCacheSet(storeCache, docRef, optimisticRecord);

  markLocalWrite([scope]);
  emitScopesImmediately([scope]);
  if (currentRealtimeUserId) scheduleLocalCacheSave(currentRealtimeUserId);

  if (!isDeviceOnline()) {
    enqueueOutboxMutation({
      path: docRef.path,
      op: 'set',
      data: clean,
      updatedAt: nowIso,
    });
    return;
  }

  try {
    await persistSetDoc(docRef, clean, nowIso);
  } catch (error) {
    if (isRetryableNetworkError(error)) {
      enqueueOutboxMutation({
        path: docRef.path,
        op: 'set',
        data: clean,
        updatedAt: nowIso,
      });
      return;
    }
    rollbackCacheMutation(storeCache, docRef, undoSnap);
    emitScopesImmediately([scope]);
    throw error;
  }
}

export async function updateDoc(docRef: DocRef, patch: Record<string, unknown>): Promise<void> {
  ensureOutboxListeners();
  const nowIso = new Date().toISOString();
  const cleanPatch = stripServerTimestamps(patch, nowIso);
  let existing = storeCache.docs.get(docRef.path);
  if (!existing && isDeviceOnline()) {
    try {
      const fetched = await getDoc(docRef);
      existing = fetched.exists() ? fetched.data() : {};
    } catch {
      existing = {};
    }
  }
  const merged = {...(existing ?? {}), ...cleanPatch};
  const scope = scopeKeyForTarget(docRef.target);
  const undoSnap = applyCacheSet(storeCache, docRef, merged);

  markLocalWrite([scope]);
  emitScopesImmediately([scope]);
  if (currentRealtimeUserId) scheduleLocalCacheSave(currentRealtimeUserId);

  if (!isDeviceOnline()) {
    enqueueOutboxMutation({
      path: docRef.path,
      op: 'update',
      data: cleanPatch,
      merged,
      updatedAt: nowIso,
    });
    return;
  }

  try {
    await persistUpdateDoc(docRef, cleanPatch, merged, nowIso);
  } catch (error) {
    if (isRetryableNetworkError(error)) {
      enqueueOutboxMutation({
        path: docRef.path,
        op: 'update',
        data: cleanPatch,
        merged,
        updatedAt: nowIso,
      });
      return;
    }
    rollbackCacheMutation(storeCache, docRef, undoSnap);
    emitScopesImmediately([scope]);
    throw error;
  }
}

export async function deleteDoc(docRef: DocRef): Promise<void> {
  ensureOutboxListeners();
  const nowIso = new Date().toISOString();
  const scope = scopeKeyForTarget(docRef.target);
  const undoSnap = applyCacheDelete(storeCache, docRef);

  markLocalWrite([scope]);
  emitScopesImmediately([scope]);
  if (currentRealtimeUserId) scheduleLocalCacheSave(currentRealtimeUserId);

  if (!isDeviceOnline()) {
    enqueueOutboxMutation({
      path: docRef.path,
      op: 'delete',
      updatedAt: nowIso,
    });
    return;
  }

  try {
    await persistDeleteDoc(docRef);
  } catch (error) {
    if (isRetryableNetworkError(error)) {
      enqueueOutboxMutation({
        path: docRef.path,
        op: 'delete',
        updatedAt: nowIso,
      });
      return;
    }
    rollbackCacheMutation(storeCache, docRef, undoSnap);
    emitScopesImmediately([scope]);
    throw error;
  }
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
      ensureOutboxListeners();
      const nowIso = new Date().toISOString();
      const affectedScopes = new Set<string>();
      const undoStack: Array<{ref: DocRef; snap: CacheMutationSnapshot}> = [];

      const preparedOps: Array<
        | {type: 'set'; ref: DocRef; clean: Record<string, unknown>}
        | {
            type: 'update';
            ref: DocRef;
            cleanPatch: Record<string, unknown>;
            merged: Record<string, unknown>;
          }
        | {type: 'delete'; ref: DocRef}
      > = [];

      // Ensure any uncached update targets are loaded in parallel when online
      if (isDeviceOnline()) {
        const uncachedUpdateRefs = ops
          .filter((op) => op.type === 'update' && !storeCache.docs.has(op.ref.path))
          .map((op) => op.ref);
        if (uncachedUpdateRefs.length > 0) {
          await Promise.all(
            uncachedUpdateRefs.map((ref) => getDoc(ref).catch(() => null))
          );
        }
      }

      // Apply all optimistic cache mutations synchronously first
      for (const op of ops) {
        const scope = scopeKeyForTarget(op.ref.target);
        affectedScopes.add(scope);

        if (op.type === 'set') {
          const clean = stripServerTimestamps(op.data, nowIso);
          const optimisticRecord =
            op.ref.target.kind === 'user_profile'
              ? {...clean, uid: op.ref.target.uid}
              : clean;
          undoStack.push({ref: op.ref, snap: applyCacheSet(storeCache, op.ref, optimisticRecord)});
          preparedOps.push({type: 'set', ref: op.ref, clean});
        } else if (op.type === 'update') {
          const cleanPatch = stripServerTimestamps(op.data, nowIso);
          const existing = storeCache.docs.get(op.ref.path) ?? {};
          const merged = {...existing, ...cleanPatch};
          undoStack.push({ref: op.ref, snap: applyCacheSet(storeCache, op.ref, merged)});
          preparedOps.push({type: 'update', ref: op.ref, cleanPatch, merged});
        } else {
          undoStack.push({ref: op.ref, snap: applyCacheDelete(storeCache, op.ref)});
          preparedOps.push({type: 'delete', ref: op.ref});
        }
      }

      markLocalWrite(affectedScopes);
      emitScopesImmediately(affectedScopes);
      if (currentRealtimeUserId) scheduleLocalCacheSave(currentRealtimeUserId);

      const enqueueBatch = () => {
        enqueueOutboxMutationsBatch(
          preparedOps.map((op) =>
            op.type === 'set'
              ? {
                  path: op.ref.path,
                  op: 'set' as const,
                  data: op.clean,
                  updatedAt: nowIso,
                }
              : op.type === 'update'
                ? {
                    path: op.ref.path,
                    op: 'update' as const,
                    data: op.cleanPatch,
                    merged: op.merged,
                    updatedAt: nowIso,
                  }
                : {
                    path: op.ref.path,
                    op: 'delete' as const,
                    updatedAt: nowIso,
                  }
          )
        );
      };

      if (!isDeviceOnline()) {
        enqueueBatch();
        return;
      }

      const client = requireClient();

      try {
        // Key by PK so repeated ops on the same row collapse (last op wins) and Postgres
        // never throws 21000: ON CONFLICT DO UPDATE command cannot affect row a second time.
        const bulkUserUpsertMap = new Map<
          string,
          {
            owner_id: string;
            collection: string;
            id: string;
            data: Record<string, unknown>;
            updated_at: string;
          }
        >();
        const bulkSpaceUpsertMap = new Map<
          string,
          {
            space_id: string;
            collection: string;
            id: string;
            owner_id: string;
            data: Record<string, unknown>;
            updated_at: string;
          }
        >();
        const bulkUserDeletes = new Map<string, {uid: string; col: string; ids: Set<string>}>();
        const bulkSpaceDeletes = new Map<
          string,
          {spaceId: string; col: string; ids: Set<string>}
        >();
        const remainingOps: typeof preparedOps = [];
        let fallbackSpaceOwnerId: string | null = null;

        for (const op of preparedOps) {
          if ((op.type === 'set' || op.type === 'update') && op.ref.target.kind === 'user_doc') {
            const {uid, col, id} = op.ref.target;
            const pk = `${uid}\0${col}\0${id}`;
            const colKey = `${uid}\0${col}`;
            bulkUserDeletes.get(colKey)?.ids.delete(id);
            bulkUserUpsertMap.set(pk, {
              owner_id: uid,
              collection: col,
              id,
              data: op.type === 'set' ? op.clean : op.merged,
              updated_at: nowIso,
            });
          } else if (
            (op.type === 'set' || op.type === 'update') &&
            op.ref.target.kind === 'space_doc_record'
          ) {
            const {spaceId, col, id} = op.ref.target;
            const payload = op.type === 'set' ? op.clean : op.merged;
            let ownerId =
              typeof payload.ownerId === 'string' && payload.ownerId
                ? payload.ownerId
                : currentRealtimeUserId || '';
            if (!ownerId) {
              if (fallbackSpaceOwnerId === null) {
                fallbackSpaceOwnerId = (await client.auth.getSession()).data.session?.user?.id || '';
              }
              ownerId = fallbackSpaceOwnerId;
            }
            const pk = `${spaceId}\0${col}\0${id}`;
            const colKey = `${spaceId}\0${col}`;
            bulkSpaceDeletes.get(colKey)?.ids.delete(id);
            bulkSpaceUpsertMap.set(pk, {
              space_id: spaceId,
              collection: col,
              id,
              owner_id: ownerId,
              data: payload,
              updated_at: nowIso,
            });
          } else if (op.type === 'delete' && op.ref.target.kind === 'user_doc') {
            const {uid, col, id} = op.ref.target;
            const pk = `${uid}\0${col}\0${id}`;
            const colKey = `${uid}\0${col}`;
            bulkUserUpsertMap.delete(pk);
            const bucket = bulkUserDeletes.get(colKey) ?? {
              uid,
              col,
              ids: new Set<string>(),
            };
            bucket.ids.add(id);
            bulkUserDeletes.set(colKey, bucket);
          } else if (op.type === 'delete' && op.ref.target.kind === 'space_doc_record') {
            const {spaceId, col, id} = op.ref.target;
            const pk = `${spaceId}\0${col}\0${id}`;
            const colKey = `${spaceId}\0${col}`;
            bulkSpaceUpsertMap.delete(pk);
            const bucket = bulkSpaceDeletes.get(colKey) ?? {
              spaceId,
              col,
              ids: new Set<string>(),
            };
            bucket.ids.add(id);
            bulkSpaceDeletes.set(colKey, bucket);
          } else {
            remainingOps.push(op);
          }
        }

        const parallelTasks: Promise<void>[] = [];
        const bulkUserUpserts = Array.from(bulkUserUpsertMap.values());
        const bulkSpaceUpserts = Array.from(bulkSpaceUpsertMap.values());

        if (bulkUserUpserts.length > 0) {
          parallelTasks.push(
            (async () => {
              const {error} = await client
                .from('user_records')
                .upsert(bulkUserUpserts, {onConflict: 'owner_id,collection,id'});
              if (error) throw error;
            })()
          );
        }

        if (bulkSpaceUpserts.length > 0) {
          parallelTasks.push(
            (async () => {
              const {error} = await client
                .from('space_records')
                .upsert(bulkSpaceUpserts, {onConflict: 'space_id,collection,id'});
              if (error) throw error;
            })()
          );
        }

        for (const bucket of bulkUserDeletes.values()) {
          if (bucket.ids.size === 0) continue;
          for (const idChunk of chunkArray(Array.from(bucket.ids), DELETE_IN_CHUNK_SIZE)) {
            parallelTasks.push(
              (async () => {
                const {error} = await client
                  .from('user_records')
                  .delete()
                  .eq('owner_id', bucket.uid)
                  .eq('collection', bucket.col)
                  .in('id', idChunk);
                if (error) throw error;
              })()
            );
          }
        }

        for (const bucket of bulkSpaceDeletes.values()) {
          if (bucket.ids.size === 0) continue;
          for (const idChunk of chunkArray(Array.from(bucket.ids), DELETE_IN_CHUNK_SIZE)) {
            parallelTasks.push(
              (async () => {
                const {error} = await client
                  .from('space_records')
                  .delete()
                  .eq('space_id', bucket.spaceId)
                  .eq('collection', bucket.col)
                  .in('id', idChunk);
                if (error) throw error;
              })()
            );
          }
        }

        const nonProfileRemaining = remainingOps.filter((o) => o.ref.target.kind !== 'user_profile');
        const profileRemaining = remainingOps.filter((o) => o.ref.target.kind === 'user_profile');

        for (const op of nonProfileRemaining) {
          parallelTasks.push(
            op.type === 'set'
              ? persistSetDoc(op.ref, op.clean, nowIso)
              : op.type === 'update'
                ? persistUpdateDoc(op.ref, op.cleanPatch, op.merged, nowIso)
                : persistDeleteDoc(op.ref)
          );
        }

        if (profileRemaining.length > 0) {
          // Run profile ops concurrently with record/space ops (no FK dependency),
          // preserving order if multiple ops target the same profile row.
          parallelTasks.push(
            (async () => {
              for (const op of profileRemaining) {
                if (op.type === 'set') {
                  await persistSetDoc(op.ref, op.clean, nowIso);
                } else if (op.type === 'update') {
                  await persistUpdateDoc(op.ref, op.cleanPatch, op.merged, nowIso);
                } else {
                  await persistDeleteDoc(op.ref);
                }
              }
            })()
          );
        }

        if (parallelTasks.length > 0) {
          await Promise.all(parallelTasks);
        }
      } catch (error) {
        if (isRetryableNetworkError(error)) {
          enqueueBatch();
          return;
        }
        for (let i = undoStack.length - 1; i >= 0; i--) {
          rollbackCacheMutation(storeCache, undoStack[i].ref, undoStack[i].snap);
        }
        emitScopesImmediately(affectedScopes);
        throw error;
      }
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

  if (
    parsedTarget.kind === 'user_profile' ||
    parsedTarget.kind === 'user_collection' ||
    parsedTarget.kind === 'user_doc'
  ) {
    currentRealtimeUserId = parsedTarget.uid;
  }

  const emitCached = (): boolean => {
    if (cancelled) return true;
    if (target.kind === 'doc') {
      const cached = storeCache.docs.get(target.path);
      if (cached === undefined) return false;
      const id = getDocIdFromTarget(target.target) ?? target.path;
      (onNext as (s: DocSnapshot) => void)({
        id,
        ref: target,
        exists: () => true,
        data: () => cached,
      });
      return true;
    }

    const colMap = storeCache.collections.get(scopeKey);
    if (!colMap) return false;
    const colRef = target.kind === 'query' ? target.collectionRef : target;
    const filters = target.kind === 'query' ? target.filters : [];
    const colPath =
      colRef.target.kind === 'user_collection'
        ? ['users', colRef.target.uid, colRef.target.col]
        : colRef.target.kind === 'spaces_collection'
          ? ['spaces']
          : colRef.target.kind === 'space_collection'
            ? ['spaces', colRef.target.spaceId, colRef.target.col]
            : null;
    if (!colPath) return false;

    const docs: QueryDocSnapshot[] = [];
    for (const [id, record] of colMap.entries()) {
      if (matchesFilters(record, filters)) {
        const itemRef = doc(db, ...colPath, id);
        docs.push({id, ref: itemRef, data: () => record});
      }
    }
    (onNext as (s: QuerySnapshot) => void)({docs});
    return true;
  };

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
    target,
    emitCached,
    refresh,
    timer: null,
  });

  ensureRealtimeSubscription();
  // Local-first SWR: emit immediately from warm storeCache (hydrated from localStorage or single-wave fetch)
  // before reconciling in the background so returning visits paint in 0ms!
  const hadWarmCache = emitCached();
  const activeUid = currentRealtimeUserId ?? '';
  if (
    !hadWarmCache ||
    (!hydratedWorkspaceUids.has(activeUid) && !hydratingWorkspaceUids.has(activeUid))
  ) {
    void refresh();
  }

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
    // Force fresh fetch since RPC mutated rows server-side
    for (const scope of scopes) {
      localWriteUntil.delete(scope);
    }
    activeListeners.forEach((listener) => {
      if (scopes.includes(listener.scopeKey)) {
        void listener.refresh();
      }
    });
  }

  return {
    ok: Boolean(result.ok),
    error: result.error,
  };
}

export async function manageSpaceInviteRpc(params: {
  spaceId: string;
  action: 'regenerate' | 'revoke';
  newCode?: string;
  expiresAt?: string | null;
}): Promise<{ok: boolean; usedFallback?: boolean; inviteCode?: string; inviteExpiresAt?: string | null; inviteRevoked?: boolean; error?: string}> {
  const client = requireClient();
  const {data, error} = await client.rpc('manage_space_invite', {
    p_space_id: params.spaceId,
    p_action: params.action,
    p_new_code: params.newCode ?? null,
    p_expires_at: params.expiresAt ?? null,
  });

  if (error) {
    const msg = String(error.message || '').toLowerCase();
    if (
      error.code === '42883' ||
      error.code === 'PGRST202' ||
      msg.includes('manage_space_invite') ||
      msg.includes('does not exist')
    ) {
      return {ok: false, usedFallback: true, error: error.message};
    }
    throw error;
  }

  const result = (data ?? {ok: false}) as {
    ok?: boolean;
    inviteCode?: string;
    inviteExpiresAt?: string | null;
    inviteRevoked?: boolean;
    error?: string;
  };

  if (result.ok) {
    const spacesMap = storeCache.collections.get('spaces');
    const existingSpace = spacesMap?.get(params.spaceId);
    if (existingSpace) {
      const patched: Record<string, unknown> = {
        ...existingSpace,
        ...(result.inviteCode !== undefined ? {inviteCode: result.inviteCode} : {}),
        ...(result.inviteExpiresAt !== undefined
          ? {inviteExpiresAt: result.inviteExpiresAt}
          : {}),
        ...(result.inviteRevoked !== undefined
          ? {inviteRevoked: Boolean(result.inviteRevoked)}
          : {}),
        updatedAt: new Date().toISOString(),
      };
      applyCacheSet(storeCache, doc(db, 'spaces', params.spaceId), patched);
      markLocalWrite(['spaces']);
      emitScopesImmediately(['spaces']);
      if (currentRealtimeUserId) scheduleLocalCacheSave(currentRealtimeUserId);
    } else {
      markLocalWrite(['spaces']);
      activeListeners.forEach((listener) => {
        if (listener.scopeKey === 'spaces') {
          void listener.refresh();
        }
      });
    }
  }

  return {
    ok: Boolean(result.ok),
    inviteCode: result.inviteCode,
    inviteExpiresAt: result.inviteExpiresAt ?? null,
    inviteRevoked: Boolean(result.inviteRevoked),
    error: result.error,
  };
}

export async function deleteMyAccountRpc(): Promise<{
  ok: boolean;
  usedFallback?: boolean;
  deletedReceipts?: number;
  error?: string;
}> {
  const client = requireClient();

  // 1. Primary path: hardened `delete-account` Edge Function (wipes Storage receipts + DB + Auth user)
  try {
    const {data: fnData, error: fnError} = await client.functions.invoke('delete-account', {
      method: 'POST',
    });
    if (!fnError) {
      const parsed = (fnData ?? {ok: true}) as {
        ok?: boolean;
        deletedReceipts?: number;
        error?: string;
      };
      if (parsed.ok !== false) {
        return {ok: true, deletedReceipts: parsed.deletedReceipts ?? 0};
      }
      return {ok: false, error: parsed.error || 'Could not delete account right now.'};
    }
    const fnMsg = String(fnError.message || '').toLowerCase();
    const fnMissing =
      fnMsg.includes('not found') ||
      fnMsg.includes('404') ||
      fnMsg.includes('failed to send a request to the edge function');
    if (!fnMissing) {
      return {ok: false, error: fnError.message || 'Could not delete account right now.'};
    }
  } catch {
    // Fall through to legacy SQL RPC / client cleanup if Edge Function is not yet deployed
  }

  // 2. Fallback path: legacy SQL RPC `delete_my_account`
  const {data, error} = await client.rpc('delete_my_account');
  if (error) {
    const msg = String(error.message || '').toLowerCase();
    if (
      error.code === '42883' ||
      error.code === 'PGRST202' ||
      msg.includes('delete_my_account') ||
      msg.includes('does not exist')
    ) {
      return {ok: false, usedFallback: true, error: error.message};
    }
    throw error;
  }
  const result = (data ?? {ok: true}) as {ok?: boolean; error?: string};
  return {
    ok: result.ok !== false,
    error: result.error,
  };
}
