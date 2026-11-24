import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Account, type Transaction } from '../db';
import { deriveDisplayName } from '../domain/authUrl';
import { isPartnerOwned } from '../domain/ownership';

export interface HouseholdState {
  userId?: string;
  userName: string;
  userEmail: string;
  partnerName: string;
  partnerEmail: string;
  activeActor: 'user' | 'partner';
  autoSyncEnabled: boolean;
}

const HOUSEHOLD_SETTING_KEYS = [
  'user_id',
  'user_display_name',
  'user_email',
  'partner_name',
  'partner_email',
  'active_actor',
  'auto_sync_enabled',
] as const;

/**
 * Reactive Household identity hook backed by Dexie `settings`.
 * Guarantees consistent display name, partner label, and ownership checks across all UI views.
 */
export function useHousehold(): HouseholdState {
  const rows = useLiveQuery(
    () =>
      db.settings.bulkGet([
        ...HOUSEHOLD_SETTING_KEYS,
      ]),
    []
  );

  return useMemo(() => {
    const map = new Map<string, unknown>();
    if (rows) {
      HOUSEHOLD_SETTING_KEYS.forEach((key, idx) => {
        const record = rows[idx];
        if (record) {
          map.set(key, record.value);
        }
      });
    }

    const userEmail = (map.get('user_email') as string) || '';
    const savedName = map.get('user_display_name') as string | undefined;
    const rawUserId = map.get('user_id') as string | undefined;

    return {
      userId: rawUserId || undefined,
      userName: deriveDisplayName({ savedName, email: userEmail }),
      userEmail,
      partnerName: (map.get('partner_name') as string) || 'Partner',
      partnerEmail: (map.get('partner_email') as string) || '',
      activeActor: map.get('active_actor') === 'partner' ? 'partner' : 'user',
      autoSyncEnabled: Boolean(map.get('auto_sync_enabled')),
    };
  }, [rows]);
}

export function resolvePartnerAccountOwnerLabel(
  account: Pick<Account, 'ownerEmail'>,
  partnerName: string
): string {
  if (partnerName && partnerName !== 'Partner') {
    return partnerName;
  }
  return account.ownerEmail?.split('@')[0] || 'Partner';
}

export function isPartnerTransactionAttribution(
  tx: Pick<Transaction, 'createdBy' | 'createdByEmail'>,
  household: Pick<HouseholdState, 'userName' | 'userEmail' | 'partnerName' | 'partnerEmail'>
): boolean {
  if (tx.createdByEmail && household.userEmail) {
    return (
      tx.createdByEmail.trim().toLowerCase() !==
      household.userEmail.trim().toLowerCase()
    );
  }
  if (tx.createdByEmail && household.partnerEmail) {
    if (
      tx.createdByEmail.trim().toLowerCase() ===
      household.partnerEmail.trim().toLowerCase()
    ) {
      return true;
    }
  }
  const actor = tx.createdBy?.trim();
  if (!actor || actor === 'You') return false;
  if (actor.toLowerCase() === household.userName.trim().toLowerCase()) return false;
  return true;
}

export function isAccountOwnedByPartner(
  account: Pick<Account, 'id' | 'ownerId'> | undefined | null,
  household: Pick<HouseholdState, 'userId'>
): boolean {
  return isPartnerOwned(account, household.userId);
}
