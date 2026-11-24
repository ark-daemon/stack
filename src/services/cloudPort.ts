import { db } from '../db';
import type { PartnerLinkRow, RemoteSyncTableName } from '../domain/syncCore';
import { createSupabaseCloudAdapter } from './adapters/supabaseCloudAdapter';

export interface CloudCreds {
  url: string;
  anonKey: string;
}

export interface CloudUser {
  id: string;
  email?: string;
  provider?: string;
  userMetadata?: Record<string, unknown>;
}

export interface CloudAdapter {
  auth: {
    getSessionUser(): Promise<CloudUser | null>;
    getVerifiedUser(): Promise<{ user: CloudUser | null; errorMessage?: string }>;
    signInWithOAuth(
      provider: 'google',
      options: { redirectTo: string; queryParams?: Record<string, string> }
    ): Promise<{ errorMessage?: string }>;
    signInWithPassword(
      email: string,
      password: string
    ): Promise<{ user: CloudUser | null; errorMessage?: string }>;
    signUp(params: {
      email: string;
      password: string;
      data?: Record<string, unknown>;
    }): Promise<{ user: CloudUser | null; hasSession: boolean; errorMessage?: string }>;
    signOut(): Promise<void>;
    onAuthStateChange(
      callback: (event: string, user: CloudUser | null) => void | Promise<void>
    ): () => void;
  };
  partnerLinks: {
    upsertLink(row: PartnerLinkRow): Promise<{ errorMessage?: string }>;
    listLinks(): Promise<{ rows: PartnerLinkRow[]; errorMessage?: string }>;
  };
  tables: {
    probeOwnAccounts(ownerUuid: string): Promise<{ hasRows: boolean; errorMessage?: string }>;
    fetchTable(
      table: RemoteSyncTableName
    ): Promise<{ rows: Record<string, unknown>[]; errorMessage?: string }>;
    upsertRows(
      table: RemoteSyncTableName,
      rows: Record<string, unknown>[]
    ): Promise<{ errorMessage?: string }>;
    updateRow(
      table: RemoteSyncTableName,
      id: string,
      patch: Record<string, unknown>
    ): Promise<{ errorMessage?: string }>;
    deleteOwnRows(
      table: RemoteSyncTableName,
      ownerUuid: string,
      remoteIds: string[]
    ): Promise<{ errorMessage?: string }>;
  };
}

const ENV_SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL?.trim() || '';
const ENV_SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '';

let overrideAdapterResolver:
  | ((overrideUrl?: string, overrideKey?: string) => Promise<CloudAdapter | null>)
  | null = null;

/**
 * Test seam allowing full offline integration tests to supply an in-memory cloud adapter
 * without patching module globals. Pass `null` to restore production behavior.
 */
export function configureCloudAdapterForTests(
  resolver: ((overrideUrl?: string, overrideKey?: string) => Promise<CloudAdapter | null>) | null
): void {
  overrideAdapterResolver = resolver;
}

/**
 * Resolves configured Supabase project URL and public Anon Key from explicit arguments,
 * persisted IndexedDB settings, or Vite environment defaults.
 */
export async function resolveSupabaseCreds(
  overrideUrl?: string,
  overrideKey?: string
): Promise<CloudCreds> {
  const [urlSetting, keySetting] = await Promise.all([
    db.settings.get('supabase_url'),
    db.settings.get('supabase_anon_key'),
  ]);

  const url =
    overrideUrl?.trim() ||
    (typeof urlSetting?.value === 'string' ? urlSetting.value.trim() : '') ||
    ENV_SUPABASE_URL;
  const anonKey =
    overrideKey?.trim() ||
    (typeof keySetting?.value === 'string' ? keySetting.value.trim() : '') ||
    ENV_SUPABASE_ANON_KEY;

  return { url, anonKey };
}

/**
 * Resolves an initialized cloud adapter when valid credentials (or a test adapter) are active.
 */
export async function resolveCloudAdapter(
  overrideUrl?: string,
  overrideKey?: string
): Promise<CloudAdapter | null> {
  if (overrideAdapterResolver) {
    return overrideAdapterResolver(overrideUrl, overrideKey);
  }
  const creds = await resolveSupabaseCreds(overrideUrl, overrideKey);
  if (!creds.url || !creds.anonKey) {
    return null;
  }
  return createSupabaseCloudAdapter(creds);
}

export async function hasCloudCreds(
  overrideUrl?: string,
  overrideKey?: string
): Promise<boolean> {
  if (overrideAdapterResolver) {
    return (await overrideAdapterResolver(overrideUrl, overrideKey)) !== null;
  }
  const creds = await resolveSupabaseCreds(overrideUrl, overrideKey);
  return Boolean(creds.url && creds.anonKey);
}
