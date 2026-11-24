import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { PartnerLinkRow, RemoteSyncTableName } from '../../domain/syncCore';
import type { CloudAdapter, CloudCreds, CloudUser } from '../cloudPort';

let cachedClient: SupabaseClient | null = null;
let cachedCredKey = '';

function toCloudUser(user: User | null | undefined): CloudUser | null {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email ?? undefined,
    provider: (user.app_metadata?.provider as string | undefined) || 'email',
    userMetadata: (user.user_metadata as Record<string, unknown> | undefined) ?? {},
  };
}

export function getSupabaseClient(creds: CloudCreds): SupabaseClient | null {
  const cleanUrl = creds.url.trim();
  const cleanKey = creds.anonKey.trim();
  if (!cleanUrl || !cleanKey) return null;

  const cacheKey = `${cleanUrl}::${cleanKey}`;
  if (cachedClient && cachedCredKey === cacheKey) {
    return cachedClient;
  }

  cachedCredKey = cacheKey;
  cachedClient = createClient(cleanUrl, cleanKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return cachedClient;
}

export function createSupabaseCloudAdapter(creds: CloudCreds): CloudAdapter | null {
  const supabase = getSupabaseClient(creds);
  if (!supabase) return null;

  return {
    auth: {
      async getSessionUser() {
        const { data } = await supabase.auth.getSession();
        return toCloudUser(data.session?.user);
      },
      async getVerifiedUser() {
        const { data, error } = await supabase.auth.getUser();
        return {
          user: toCloudUser(data?.user),
          errorMessage: error?.message,
        };
      },
      async signInWithOAuth(provider, options) {
        const { error } = await supabase.auth.signInWithOAuth({
          provider,
          options,
        });
        return { errorMessage: error?.message };
      },
      async signInWithPassword(email, password) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        return {
          user: toCloudUser(data?.user),
          errorMessage: error?.message,
        };
      },
      async signUp(params) {
        const { data, error } = await supabase.auth.signUp({
          email: params.email,
          password: params.password,
          options: {
            data: params.data,
          },
        });
        return {
          user: toCloudUser(data?.user),
          hasSession: Boolean(data?.session),
          errorMessage: error?.message,
        };
      },
      async signOut() {
        await supabase.auth.signOut();
      },
      onAuthStateChange(callback) {
        const { data } = supabase.auth.onAuthStateChange(async (event, session) => {
          await callback(event, toCloudUser(session?.user));
        });
        return () => data.subscription.unsubscribe();
      },
    },
    partnerLinks: {
      async upsertLink(row: PartnerLinkRow) {
        const { error } = await supabase
          .from('partner_links')
          .upsert(row, { onConflict: 'user_id' });
        return { errorMessage: error?.message };
      },
      async listLinks() {
        const { data, error } = await supabase.from('partner_links').select('*');
        if (error || !Array.isArray(data)) {
          return { rows: [], errorMessage: error?.message };
        }
        return { rows: data as PartnerLinkRow[] };
      },
    },
    tables: {
      async probeOwnAccounts(ownerUuid) {
        const { data, error } = await supabase
          .from('accounts')
          .select('id, owner_id')
          .eq('owner_id', ownerUuid)
          .limit(1);
        return {
          hasRows: Boolean(data && data.length > 0),
          errorMessage: error?.message,
        };
      },
      async fetchTable(table: RemoteSyncTableName) {
        const { data, error } = await supabase.from(table).select('*');
        return {
          rows: (data as Record<string, unknown>[] | null) ?? [],
          errorMessage: error?.message,
        };
      },
      async upsertRows(table: RemoteSyncTableName, rows) {
        if (rows.length === 0) return {};
        const { error } = await supabase
          .from(table)
          .upsert(rows, { onConflict: 'id' });
        return { errorMessage: error?.message };
      },
      async updateRow(table: RemoteSyncTableName, id, patch) {
        const { error } = await supabase.from(table).update(patch).eq('id', id);
        return { errorMessage: error?.message };
      },
      async deleteOwnRows(table: RemoteSyncTableName, ownerUuid, remoteIds) {
        if (remoteIds.length === 0) return {};
        const { error } = await supabase
          .from(table)
          .delete()
          .eq('owner_id', ownerUuid)
          .in('id', remoteIds);
        return { errorMessage: error?.message };
      },
    },
  };
}
