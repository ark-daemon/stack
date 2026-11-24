import { db } from '../db';
import {
  deriveDisplayName,
  parseInviteSearchParam,
  stripOAuthCallbackSearchParams,
} from '../domain/authUrl';
import { resolveCloudAdapter, type CloudUser } from './cloudPort';
import { savePartnerProfile } from './household';
import { syncWithSupabase } from './sync';

export async function signInWithGoogle(
  supabaseUrl?: string,
  supabaseAnonKey?: string
): Promise<{ status: 'success' | 'error'; message: string }> {
  const adapter = await resolveCloudAdapter(supabaseUrl, supabaseAnonKey);
  if (!adapter) {
    return {
      status: 'error',
      message: 'Configure your Supabase URL and Anon Key in Settings first.',
    };
  }

  try {
    const redirectTo = `${window.location.origin}${window.location.pathname}`;
    const { errorMessage } = await adapter.auth.signInWithOAuth('google', {
      redirectTo,
      queryParams: {
        access_type: 'offline',
        prompt: 'select_account',
      },
    });

    if (errorMessage) {
      return { status: 'error', message: errorMessage };
    }

    return {
      status: 'success',
      message: 'Opening Google sign-in...',
    };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Could not start Google login.';
    return {
      status: 'error',
      message,
    };
  }
}

export async function signInWithSupabaseEmail(
  supabaseUrl: string,
  supabaseAnonKey: string,
  email: string,
  password: string
): Promise<{ status: 'success' | 'error'; message: string }> {
  const adapter = await resolveCloudAdapter(supabaseUrl, supabaseAnonKey);
  if (!adapter) {
    return {
      status: 'error',
      message: 'Configure your Supabase URL and Anon Key in Settings first.',
    };
  }

  const { user, errorMessage } = await adapter.auth.signInWithPassword(
    email.trim(),
    password
  );

  if (errorMessage || !user) {
    return { status: 'error', message: errorMessage || 'Sign in failed.' };
  }

  const metaName = user.userMetadata?.display_name as string | undefined;
  const metaPartner = user.userMetadata?.partner_email as string | undefined;
  const existingPartner = await db.settings.get('partner_email');

  await savePartnerProfile(
    {
      userId: user.id,
      userEmail: user.email || email.trim(),
      ...(metaName ? { userName: metaName } : {}),
      ...(!existingPartner?.value && metaPartner
        ? { partnerEmail: metaPartner }
        : {}),
      autoSyncEnabled: true,
    },
    supabaseUrl,
    supabaseAnonKey
  );

  return {
    status: 'success',
    message: `Signed in as ${user.email || email.trim()}. Auto-sync enabled.`,
  };
}

export async function signUpWithSupabaseEmail(
  supabaseUrl: string,
  supabaseAnonKey: string,
  email: string,
  password: string,
  displayName: string,
  partnerEmail?: string
): Promise<{ status: 'success' | 'error'; message: string }> {
  const adapter = await resolveCloudAdapter(supabaseUrl, supabaseAnonKey);
  if (!adapter) {
    return {
      status: 'error',
      message: 'Configure your Supabase URL and Anon Key in Settings first.',
    };
  }

  const cleanName = deriveDisplayName({
    savedName: displayName,
    email: email.trim(),
  });
  const cleanPartnerEmail = partnerEmail?.trim() || '';

  const { user, hasSession, errorMessage } = await adapter.auth.signUp({
    email: email.trim(),
    password,
    data: {
      display_name: cleanName,
      partner_email: cleanPartnerEmail,
    },
  });

  if (errorMessage) {
    return { status: 'error', message: errorMessage };
  }

  await savePartnerProfile(
    {
      ...(user?.id ? { userId: user.id } : {}),
      userName: cleanName,
      userEmail: user?.email || email.trim(),
      partnerEmail: cleanPartnerEmail,
      autoSyncEnabled: hasSession,
    },
    supabaseUrl,
    supabaseAnonKey
  );

  if (!hasSession) {
    return {
      status: 'success',
      message: `Account created for ${email.trim()}. Check your inbox to confirm your email, then Sign In.`,
    };
  }

  return {
    status: 'success',
    message: `Welcome, ${cleanName}! Account created and signed in.`,
  };
}

export async function signOutSupabase(
  supabaseUrl?: string,
  supabaseAnonKey?: string
): Promise<void> {
  const adapter = await resolveCloudAdapter(supabaseUrl, supabaseAnonKey);
  if (adapter) {
    await adapter.auth.signOut();
  }
  await savePartnerProfile({ autoSyncEnabled: false }, supabaseUrl, supabaseAnonKey);
}

/**
 * Bootstraps `?partner=` invite capture and OAuth / session state sync.
 */
export async function initSupabaseAuthAndInviteSync(callbacks?: {
  onSignedIn?: (email: string) => void;
  onPartnerInviteParam?: (inviterEmail: string) => void;
}): Promise<() => void> {
  let cleanUp: () => void = () => {};

  try {
    if (typeof window !== 'undefined') {
      const { partnerEmail, cleanedSearch } = parseInviteSearchParam(
        window.location.search
      );
      if (partnerEmail) {
        const existing = await db.settings.get('partner_email');
        if (!existing?.value) {
          await db.settings.put({ key: 'partner_email', value: partnerEmail });
        }
        window.history.replaceState(
          {},
          '',
          `${window.location.pathname}${cleanedSearch}${window.location.hash}`
        );
        callbacks?.onPartnerInviteParam?.(partnerEmail);
      }
    }

    const adapter = await resolveCloudAdapter();
    if (!adapter) return cleanUp;

    const handleSessionUser = async (user: CloudUser) => {
      const existingName = await db.settings.get('user_display_name');
      const metaName =
        (user.userMetadata?.full_name as string | undefined) ||
        (user.userMetadata?.name as string | undefined) ||
        (user.userMetadata?.display_name as string | undefined);

      const chosenName = deriveDisplayName({
        savedName: existingName?.value as string | undefined,
        metadataName: metaName,
        email: user.email,
      });

      await savePartnerProfile({
        userId: user.id,
        userName: chosenName,
        userEmail: user.email || '',
        autoSyncEnabled: true,
      });

      if (typeof window !== 'undefined') {
        const stripped = stripOAuthCallbackSearchParams(window.location.search);
        if (stripped.changed) {
          window.history.replaceState(
            {},
            '',
            `${window.location.pathname}${stripped.cleanedSearch}${window.location.hash}`
          );
        }
      }

      if (user.email) {
        callbacks?.onSignedIn?.(user.email);
      }
    };

    const initialUser = await adapter.auth.getSessionUser();
    if (initialUser) {
      await handleSessionUser(initialUser);
    }

    cleanUp = adapter.auth.onAuthStateChange(async (event, sessionUser) => {
      if (
        (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') &&
        sessionUser
      ) {
        await handleSessionUser(sessionUser);
        if (event === 'SIGNED_IN') {
          await syncWithSupabase();
        }
      }
    });
  } catch {
    // Offline or non-browser environment
  }

  return cleanUp;
}
