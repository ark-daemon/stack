import { db } from '../db';
import { deriveDisplayName } from '../domain/authUrl';
import {
  evaluatePartnerLinkRows,
  type IncomingPartnerInvite,
} from '../domain/syncCore';
import { resolveCloudAdapter, type CloudAdapter } from './cloudPort';

export type { IncomingPartnerInvite } from '../domain/syncCore';

export interface PartnerProfile {
  userId?: string;
  userName: string;
  userEmail: string;
  partnerName: string;
  partnerEmail: string;
  activeActor: 'user' | 'partner';
  autoSyncEnabled: boolean;
  isAuthenticated: boolean;
  authProvider?: string;
  partnerConfirmed: boolean;
  incomingPartnerInvite: IncomingPartnerInvite | null;
}

export interface ActorIdentity {
  name: string;
  email?: string;
}

/**
 * Registers or inspects the mutual `partner_links` handshake in cloud storage.
 */
export async function upsertAndCheckPartnerLink(
  adapter: CloudAdapter,
  params: {
    userId: string;
    userEmail: string;
    userName: string;
    partnerEmail: string;
    syncOwnLink?: boolean;
  }
): Promise<{
  partnerConfirmed: boolean;
  incomingInvite: IncomingPartnerInvite | null;
  confirmedPartnerName?: string;
}> {
  const myEmailLower = params.userEmail.trim().toLowerCase();
  const partnerEmailLower = params.partnerEmail.trim().toLowerCase();

  try {
    if (params.syncOwnLink && myEmailLower) {
      await adapter.partnerLinks.upsertLink({
        user_id: params.userId,
        user_email: myEmailLower,
        partner_email: partnerEmailLower || null,
        display_name: params.userName.trim() || 'You',
        updated_at: new Date().toISOString(),
      });
    }

    const { rows, errorMessage } = await adapter.partnerLinks.listLinks();
    if (errorMessage) {
      return { partnerConfirmed: false, incomingInvite: null };
    }

    return evaluatePartnerLinkRows(rows, {
      userId: params.userId,
      userEmail: myEmailLower,
      partnerEmail: partnerEmailLower,
    });
  } catch {
    return { partnerConfirmed: false, incomingInvite: null };
  }
}

/**
 * Loads Household identity, active actor toggle, and live cloud Partner confirmation state.
 */
export async function getPartnerProfile(
  supabaseUrl?: string,
  supabaseAnonKey?: string
): Promise<PartnerProfile> {
  const [
    userIdSet,
    userNameSet,
    userEmailSet,
    partnerNameSet,
    partnerEmailSet,
    activeActorSet,
    autoSyncSet,
    adapter,
  ] = await Promise.all([
    db.settings.get('user_id'),
    db.settings.get('user_display_name'),
    db.settings.get('user_email'),
    db.settings.get('partner_name'),
    db.settings.get('partner_email'),
    db.settings.get('active_actor'),
    db.settings.get('auto_sync_enabled'),
    resolveCloudAdapter(supabaseUrl, supabaseAnonKey),
  ]);

  let isAuthenticated = false;
  let userId =
    typeof userIdSet?.value === 'string' && userIdSet.value
      ? userIdSet.value
      : undefined;
  let authProvider: string | undefined;
  let sessionEmail = (userEmailSet?.value as string) || '';
  const savedName = userNameSet?.value as string | undefined;
  let sessionName = deriveDisplayName({ savedName, email: sessionEmail });
  const storedPartnerName = (partnerNameSet?.value as string) || 'Partner';
  const storedPartnerEmail = (partnerEmailSet?.value as string) || '';

  let partnerConfirmed = false;
  let incomingPartnerInvite: IncomingPartnerInvite | null = null;

  if (adapter) {
    try {
      const user = await adapter.auth.getSessionUser();
      if (user) {
        isAuthenticated = true;
        userId = user.id;
        authProvider = user.provider || 'email';
        sessionEmail = user.email || sessionEmail;
        const metaFullName =
          (user.userMetadata?.full_name as string | undefined) ||
          (user.userMetadata?.name as string | undefined) ||
          (user.userMetadata?.display_name as string | undefined);

        sessionName = deriveDisplayName({
          savedName,
          metadataName: metaFullName,
          email: sessionEmail,
        });

        if (userIdSet?.value !== user.id) {
          await db.settings.put({ key: 'user_id', value: user.id });
        }

        const linkState = await upsertAndCheckPartnerLink(adapter, {
          userId: user.id,
          userEmail: sessionEmail,
          userName: sessionName,
          partnerEmail: storedPartnerEmail,
          syncOwnLink: false,
        });
        partnerConfirmed = linkState.partnerConfirmed;
        incomingPartnerInvite = linkState.incomingInvite;
      }
    } catch {
      // Offline or unconfigured cloud session check
    }
  }

  return {
    userId,
    userName: sessionName,
    userEmail: sessionEmail,
    partnerName: storedPartnerName,
    partnerEmail: storedPartnerEmail,
    activeActor: activeActorSet?.value === 'partner' ? 'partner' : 'user',
    autoSyncEnabled: Boolean(autoSyncSet?.value),
    isAuthenticated,
    authProvider,
    partnerConfirmed,
    incomingPartnerInvite,
  };
}

/**
 * Persists Household display names, partner email link, active actor, or auto-sync preference,
 * and mirrors identity link changes to cloud storage if signed in.
 */
export async function savePartnerProfile(
  patch: Partial<PartnerProfile>,
  supabaseUrl?: string,
  supabaseAnonKey?: string
): Promise<PartnerProfile> {
  const puts: Promise<unknown>[] = [];
  if (patch.userId !== undefined) {
    puts.push(db.settings.put({ key: 'user_id', value: patch.userId }));
  }
  if (patch.userName !== undefined) {
    puts.push(
      db.settings.put({
        key: 'user_display_name',
        value: patch.userName.trim() || 'You',
      })
    );
  }
  if (patch.userEmail !== undefined) {
    puts.push(
      db.settings.put({ key: 'user_email', value: patch.userEmail.trim() })
    );
  }
  if (patch.partnerName !== undefined) {
    puts.push(
      db.settings.put({
        key: 'partner_name',
        value: patch.partnerName.trim() || 'Partner',
      })
    );
  }
  if (patch.partnerEmail !== undefined) {
    puts.push(
      db.settings.put({
        key: 'partner_email',
        value: patch.partnerEmail.trim(),
      })
    );
  }
  if (patch.activeActor !== undefined) {
    puts.push(db.settings.put({ key: 'active_actor', value: patch.activeActor }));
  }
  if (patch.autoSyncEnabled !== undefined) {
    puts.push(
      db.settings.put({
        key: 'auto_sync_enabled',
        value: patch.autoSyncEnabled,
      })
    );
  }
  await Promise.all(puts);

  if (
    patch.userName !== undefined ||
    patch.partnerEmail !== undefined ||
    patch.userEmail !== undefined
  ) {
    const adapter = await resolveCloudAdapter(supabaseUrl, supabaseAnonKey);
    if (adapter) {
      try {
        const user = await adapter.auth.getSessionUser();
        if (user?.email) {
          const [nameSet, partnerEmailSet] = await Promise.all([
            db.settings.get('user_display_name'),
            db.settings.get('partner_email'),
          ]);
          const resolvedName = deriveDisplayName({
            savedName: nameSet?.value as string | undefined,
            email: user.email,
          });
          await upsertAndCheckPartnerLink(adapter, {
            userId: user.id,
            userEmail: user.email,
            userName: resolvedName,
            partnerEmail: (partnerEmailSet?.value as string) || '',
            syncOwnLink: true,
          });
        }
      } catch {
        // Retry on next sync if offline
      }
    }
  }

  return getPartnerProfile(supabaseUrl, supabaseAnonKey);
}

/**
 * Confirms an incoming partner invite by saving their email and updating cloud link state.
 */
export async function acceptPartnerInvite(
  inviterEmail: string,
  inviterDisplayName?: string,
  supabaseUrl?: string,
  supabaseAnonKey?: string
): Promise<{ status: 'success' | 'error'; message: string }> {
  const cleanEmail = inviterEmail.trim().toLowerCase();
  if (!cleanEmail) {
    return { status: 'error', message: 'Invalid partner invite email.' };
  }

  const currentPartner = await db.settings.get('partner_name');
  await savePartnerProfile(
    {
      partnerEmail: cleanEmail,
      ...(inviterDisplayName &&
      (!currentPartner?.value || currentPartner.value === 'Partner')
        ? { partnerName: inviterDisplayName }
        : {}),
    },
    supabaseUrl,
    supabaseAnonKey
  );

  return {
    status: 'success',
    message: `Partner link confirmed with ${inviterDisplayName || cleanEmail}!`,
  };
}

/**
 * Resolves the active Household member identity stamping new transactions in the Ledger.
 */
export async function resolveActiveActorIdentity(): Promise<ActorIdentity> {
  const [userNameSet, partnerNameSet, userEmailSet, partnerEmailSet, activeActorSet] =
    await Promise.all([
      db.settings.get('user_display_name'),
      db.settings.get('partner_name'),
      db.settings.get('user_email'),
      db.settings.get('partner_email'),
      db.settings.get('active_actor'),
    ]);

  const isPartner = activeActorSet?.value === 'partner';
  if (isPartner) {
    return {
      name: (partnerNameSet?.value as string) || 'Partner',
      email: (partnerEmailSet?.value as string) || undefined,
    };
  }

  const email = (userEmailSet?.value as string) || undefined;
  return {
    name: deriveDisplayName({
      savedName: userNameSet?.value as string | undefined,
      email,
    }),
    email,
  };
}
