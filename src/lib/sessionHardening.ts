export type SignOutScope = 'local' | 'global';

export interface AuthSignOutClient {
  signOut(options?: {scope?: SignOutScope}): Promise<{error?: unknown} | void>;
}

/**
 * Dispatches Supabase sign-out with explicit scope:
 * - `'local'` (default): signs out only this device so Windows/desktop sign-out never
 *   silently revokes an active iPhone or Android PWA session.
 * - `'global'`: explicitly revokes refresh tokens across every signed-in device.
 */
export async function signOutWithScope(
  auth: AuthSignOutClient | null | undefined,
  scope: SignOutScope = 'local'
): Promise<void> {
  if (!auth) return;
  await auth.signOut({scope});
}

export interface StoragePersistNavigator {
  storage?: {
    persisted?: () => Promise<boolean>;
    persist?: () => Promise<boolean>;
  };
}

/**
 * Silently asks the browser/OS to mark origin storage as persistent so iOS WebKit
 * and Android Chrome avoid evicting saved auth tokens and local caches after idle periods.
 * Strictly feature-detected and guaranteed never to throw.
 */
export async function requestPersistentStorage(
  nav: StoragePersistNavigator | null | undefined = typeof navigator !== 'undefined'
    ? (navigator as unknown as StoragePersistNavigator)
    : undefined
): Promise<boolean> {
  try {
    const storage = nav?.storage;
    if (!storage || typeof storage.persist !== 'function') {
      return false;
    }
    if (typeof storage.persisted === 'function') {
      const already = await storage.persisted();
      if (already) return true;
    }
    return Boolean(await storage.persist());
  } catch {
    return false;
  }
}

/**
 * Classifies whether an auth/session error represents a genuine terminal revocation
 * (where the user must re-authenticate) vs. a transient offline/network hiccup
 * (where the PWA should keep the user's active screen intact).
 */
export function isTerminalAuthRevocationError(error: unknown): boolean {
  if (!error) return false;
  const obj = error as {status?: unknown; code?: unknown; message?: unknown; name?: unknown};
  const code = typeof obj.code === 'string' ? obj.code.toLowerCase() : '';
  const msg =
    typeof obj.message === 'string'
      ? obj.message.toLowerCase()
      : error instanceof Error
        ? error.message.toLowerCase()
        : String(error).toLowerCase();

  // Explicitly transient network/offline failures are NEVER terminal revocations
  if (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('offline') ||
    msg.includes('timeout') ||
    msg.includes('aborted')
  ) {
    return false;
  }

  const terminalCodes = [
    'session_not_found',
    'session_expired',
    'refresh_token_already_used',
    'refresh_token_not_found',
    'invalid_grant',
    'user_not_found',
    'user_banned',
    'bad_jwt',
  ];
  if (terminalCodes.some((c) => code.includes(c) || msg.includes(c))) {
    return true;
  }

  if (
    msg.includes('invalid refresh token') ||
    msg.includes('refresh token revoked') ||
    msg.includes('session revoked') ||
    msg.includes('jwt expired') && !msg.includes('fetch')
  ) {
    return true;
  }

  return false;
}

/**
 * Decides whether an incoming `onAuthStateChange` callback with a null session should
 * preserve the currently active signed-in UI rather than kicking the user to Sign-In.
 *
 * - Genuine `SIGNED_OUT` events ALWAYS clear auth (returns `false`) unless we are offline
 *   and the event was NOT triggered by an explicit local/global sign-out.
 * - Transient wake-up/offline null sessions while already signed in preserve the active UI.
 */
export function shouldPreserveActiveSession(params: {
  event: string;
  hasSessionUser: boolean;
  hasActiveUser: boolean;
  isOnline: boolean;
  explicitSignOutInProgress?: boolean;
}): boolean {
  const {event, hasSessionUser, hasActiveUser, isOnline, explicitSignOutInProgress = false} = params;
  if (hasSessionUser) return false;
  if (!hasActiveUser) return false;
  if (explicitSignOutInProgress) return false;

  // Offline wake-ups on mobile PWAs can fail token refresh and emit null session or SIGNED_OUT
  if (!isOnline) {
    return true;
  }

  // Genuine online SIGNED_OUT event must sign out cleanly
  if (event === 'SIGNED_OUT') {
    return false;
  }

  // Online INITIAL_SESSION / TOKEN_REFRESHED with null session while already signed in:
  // preserve active UI rather than bouncing mid-session on transient refresh glitches
  if (event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') {
    return true;
  }

  return false;
}
