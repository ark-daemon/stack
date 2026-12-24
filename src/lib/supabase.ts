import {createClient, type SupabaseClient, type User} from '@supabase/supabase-js';

export interface AppUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

const env = (import.meta as {env?: Record<string, string | undefined>}).env ?? {};
const supabaseUrl = (env.VITE_SUPABASE_URL ?? '').trim();
const supabaseAnonKey = (
  env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  env.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY ||
  env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();
export const googleClientId = (env.VITE_GOOGLE_CLIENT_ID ?? '').trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    })
  : null;

export function mapSupabaseUser(user: User | null | undefined): AppUser | null {
  if (!user) return null;
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const rawName =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    (user.email ? user.email.split('@')[0] : '') ||
    'stakd Member';
  const rawAvatar =
    (typeof meta.avatar_url === 'string' && meta.avatar_url) ||
    (typeof meta.picture === 'string' && meta.picture) ||
    null;

  return {
    uid: user.id,
    email: user.email ?? null,
    displayName: rawName,
    photoURL: rawAvatar,
  };
}

/**
 * Synchronously inspects Supabase's persisted localStorage session entry so returning
 * PWA users can paint their cached workspace immediately while token refresh runs in
 * the background (fixing slow cold starts after 1+ hour idle on iPhone).
 */
export function getCachedSupabaseUserSync(): AppUser | null {
  if (typeof window === 'undefined' || !isSupabaseConfigured || !supabaseUrl) return null;
  try {
    const projectRef = new URL(supabaseUrl).hostname.split('.')[0];
    if (!projectRef) return null;
    const raw = window.localStorage.getItem(`sb-${projectRef}-auth-token`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      user?: User | null;
      currentSession?: {user?: User | null};
    };
    const userObj = parsed?.user ?? parsed?.currentSession?.user ?? null;
    return mapSupabaseUser(userObj);
  } catch {
    return null;
  }
}

export const PENDING_INVITE_STORAGE_KEY = 'stakd_pending_invite_v1';

export function savePendingInvite(invite: {spaceId: string; code: string} | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!invite) {
      window.sessionStorage.removeItem(PENDING_INVITE_STORAGE_KEY);
      return;
    }
    window.sessionStorage.setItem(PENDING_INVITE_STORAGE_KEY, JSON.stringify(invite));
  } catch {
    // ignore storage restrictions
  }
}

export function loadAndClearPendingInvite(): {spaceId: string; code: string} | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_INVITE_STORAGE_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(PENDING_INVITE_STORAGE_KEY);
    const parsed = JSON.parse(raw) as {spaceId?: unknown; code?: unknown};
    if (
      typeof parsed.spaceId === 'string' &&
      parsed.spaceId.trim() &&
      typeof parsed.code === 'string' &&
      parsed.code.trim().length >= 6
    ) {
      return {
        spaceId: parsed.spaceId.trim(),
        code: parsed.code.trim().toUpperCase(),
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface CloudErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
}

export function handleCloudError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as {message?: unknown}).message ?? 'Unknown error')
        : String(error);

  const errInfo: CloudErrorInfo = {
    error: message,
    operationType,
    path,
  };
  console.error('Supabase Sync Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
