const ID_NS_SEP = '::';

export interface OwnershipRecord {
  id?: string;
  ownerId?: string;
}

/**
 * Strips any legacy `ownerUid::` prefix to recover the base preset or local ID.
 */
export function getBaseAccountId(accountId: string): string {
  const sepIndex = accountId.indexOf(ID_NS_SEP);
  return sepIndex === -1 ? accountId : accountId.slice(sepIndex + ID_NS_SEP.length);
}

/**
 * Extracts the owner UID from a legacy `ownerUid::localId` record ID, if present.
 */
export function parseLegacyOwnerId(recordId: string | undefined): string | undefined {
  if (!recordId) return undefined;
  const sepIndex = recordId.indexOf(ID_NS_SEP);
  if (sepIndex <= 0) return undefined;
  return recordId.slice(0, sepIndex);
}

/**
 * Formats a globally unique primary key (`ownerUid::localId`) for multi-tenant cloud sync
 * so default preset IDs such as `gotyme` never collide across partners under RLS.
 */
export function toRemoteId(localOrRemoteId: string, ownerUid: string): string {
  if (localOrRemoteId.includes(ID_NS_SEP)) return localOrRemoteId;
  return `${ownerUid}${ID_NS_SEP}${localOrRemoteId}`;
}

/**
 * Strips `myUid::` from own rows returned by cloud sync while keeping partner prefixes intact.
 */
export function toLocalId(remoteId: string, myUid: string): string {
  const prefix = `${myUid}${ID_NS_SEP}`;
  return remoteId.startsWith(prefix) ? remoteId.slice(prefix.length) : remoteId;
}

/**
 * Determines whether a local record belongs to the linked Partner rather than the current user.
 * Prefers explicit `ownerId` comparisons and falls back cleanly for un-stamped legacy `::` IDs.
 */
export function isPartnerOwned(
  record: OwnershipRecord | undefined | null,
  myUid?: string
): boolean {
  if (!record) return false;

  if (record.ownerId) {
    if (myUid) {
      return record.ownerId !== myUid;
    }
    return Boolean(record.id && record.id.includes(ID_NS_SEP));
  }

  if (!record.id || !record.id.includes(ID_NS_SEP)) {
    return false;
  }

  if (myUid) {
    return !record.id.startsWith(`${myUid}${ID_NS_SEP}`);
  }

  return true;
}

/**
 * Backfills missing `ownerId` from legacy `uid::id` keys in place without changing IDs.
 */
export function withNormalizedOwnerId<T extends OwnershipRecord>(
  record: T,
  fallbackOwnUid?: string
): T & { ownerId?: string } {
  if (record.ownerId) return record;
  const legacyOwner = parseLegacyOwnerId(record.id);
  const resolved = legacyOwner || fallbackOwnUid;
  return resolved ? { ...record, ownerId: resolved } : record;
}
