import type { PartnerLinkRow, RemoteSyncTableName } from '../../domain/syncCore';
import type { CloudAdapter, CloudUser } from '../cloudPort';

interface StoredUserAccount extends CloudUser {
  password: string;
}

export interface MemoryCloudBackend {
  usersByEmail: Map<string, StoredUserAccount>;
  partnerLinks: Map<string, PartnerLinkRow>;
  tables: Record<RemoteSyncTableName, Map<string, Record<string, unknown>>>;
  beforeTableUpsert?: (
    table: RemoteSyncTableName,
    rows: Record<string, unknown>[],
    backend: MemoryCloudBackend
  ) => void | Promise<void>;
  failTableError?: Partial<Record<RemoteSyncTableName, string>>;
}

export function createMemoryCloudBackend(): MemoryCloudBackend {
  return {
    usersByEmail: new Map(),
    partnerLinks: new Map(),
    tables: {
      accounts: new Map(),
      transactions: new Map(),
      budgets: new Map(),
      recurring: new Map(),
      crypto_holdings: new Map(),
      stock_holdings: new Map(),
      loans: new Map(),
    },
  };
}

/**
 * Deterministic in-memory `CloudAdapter` enforcing mutual RLS semantics for
 * single-user, second-device, and two-partner household integration tests.
 */
export function createMemoryCloudAdapter(
  backend: MemoryCloudBackend = createMemoryCloudBackend(),
  initialUser: CloudUser | null = null
): CloudAdapter & {
  backend: MemoryCloudBackend;
  setSessionUser(user: CloudUser | null, emitEvent?: string): Promise<void>;
} {
  let currentUser: CloudUser | null = initialUser;
  const authListeners = new Set<
    (event: string, user: CloudUser | null) => void | Promise<void>
  >();

  const isConfirmedPartner = (myUid: string, targetOwnerId: unknown): boolean => {
    if (typeof targetOwnerId !== 'string') return false;
    const me = backend.partnerLinks.get(myUid);
    const them = backend.partnerLinks.get(targetOwnerId);
    if (!me?.partner_email || !them?.partner_email) return false;
    return (
      me.partner_email.trim().toLowerCase() === them.user_email.trim().toLowerCase() &&
      them.partner_email.trim().toLowerCase() === me.user_email.trim().toLowerCase()
    );
  };

  const canReadRow = (table: RemoteSyncTableName, row: Record<string, unknown>): boolean => {
    if (!currentUser) return false;
    if (row.owner_id === currentUser.id) return true;

    if (table === 'accounts') {
      return Boolean(row.isShared) && isConfirmedPartner(currentUser.id, row.owner_id);
    }

    if (table === 'transactions') {
      const srcId = String(row.sourceAccountId ?? '');
      const tgtId = row.targetAccountId ? String(row.targetAccountId) : '';
      const srcAcc = backend.tables.accounts.get(srcId);
      const tgtAcc = tgtId ? backend.tables.accounts.get(tgtId) : undefined;
      return [srcAcc, tgtAcc].some(
        (acc) =>
          acc &&
          Boolean(acc.isShared) &&
          isConfirmedPartner(currentUser!.id, acc.owner_id)
      );
    }

    return false;
  };

  return {
    backend,
    async setSessionUser(user, emitEvent) {
      currentUser = user;
      if (emitEvent) {
        for (const listener of authListeners) {
          await listener(emitEvent, currentUser);
        }
      }
    },
    auth: {
      async getSessionUser() {
        return currentUser;
      },
      async getVerifiedUser() {
        return { user: currentUser };
      },
      async signInWithOAuth() {
        return {};
      },
      async signInWithPassword(email, password) {
        const stored = backend.usersByEmail.get(email.trim().toLowerCase());
        if (!stored || stored.password !== password) {
          return { user: null, errorMessage: 'Invalid login credentials' };
        }
        const user: CloudUser = {
          id: stored.id,
          email: stored.email,
          provider: stored.provider,
          userMetadata: stored.userMetadata,
        };
        currentUser = user;
        for (const listener of authListeners) {
          await listener('SIGNED_IN', currentUser);
        }
        return { user };
      },
      async signUp({ email, password, data }) {
        const normalized = email.trim().toLowerCase();
        if (backend.usersByEmail.has(normalized)) {
          return {
            user: null,
            hasSession: false,
            errorMessage: 'User already registered',
          };
        }
        const newUser: StoredUserAccount = {
          id: `uid-${backend.usersByEmail.size + 1}-${normalized}`,
          email: normalized,
          password,
          provider: 'email',
          userMetadata: data,
        };
        backend.usersByEmail.set(normalized, newUser);
        const user: CloudUser = {
          id: newUser.id,
          email: newUser.email,
          provider: newUser.provider,
          userMetadata: newUser.userMetadata,
        };
        currentUser = user;
        for (const listener of authListeners) {
          await listener('SIGNED_IN', currentUser);
        }
        return { user, hasSession: true };
      },
      async signOut() {
        currentUser = null;
        for (const listener of authListeners) {
          await listener('SIGNED_OUT', null);
        }
      },
      onAuthStateChange(callback) {
        authListeners.add(callback);
        return () => {
          authListeners.delete(callback);
        };
      },
    },
    partnerLinks: {
      async upsertLink(row) {
        if (!currentUser || row.user_id !== currentUser.id) {
          return { errorMessage: 'RLS violation on partner_links' };
        }
        backend.partnerLinks.set(row.user_id, { ...row });
        return {};
      },
      async listLinks() {
        if (!currentUser) return { rows: [] };
        const myEmail = (currentUser.email || '').trim().toLowerCase();
        const visible = Array.from(backend.partnerLinks.values())
          .filter(
            (r) =>
              r.user_id === currentUser!.id ||
              (r.partner_email || '').trim().toLowerCase() === myEmail
          )
          .map((r) => ({ ...r }));
        return { rows: visible };
      },
    },
    tables: {
      async probeOwnAccounts(ownerUuid) {
        const tableError = backend.failTableError?.accounts;
        if (tableError) return { hasRows: false, errorMessage: tableError };
        const hasRows = Array.from(backend.tables.accounts.values()).some(
          (row) => row.owner_id === ownerUuid
        );
        return { hasRows };
      },
      async fetchTable(table) {
        const tableError = backend.failTableError?.[table];
        if (tableError) return { rows: [], errorMessage: tableError };
        const rows = Array.from(backend.tables[table].values())
          .filter((row) => canReadRow(table, row))
          .map((row) => ({ ...row }));
        return { rows };
      },
      async upsertRows(table, rows) {
        const tableError = backend.failTableError?.[table];
        if (tableError) return { errorMessage: tableError };
        if (!currentUser) return { errorMessage: 'Not authenticated' };
        if (backend.beforeTableUpsert) {
          await backend.beforeTableUpsert(table, rows, backend);
        }
        for (const row of rows) {
          if (row.owner_id !== currentUser.id) {
            return { errorMessage: `RLS violation writing ${table}` };
          }
          backend.tables[table].set(String(row.id), { ...row });
        }
        return {};
      },
      async updateRow(table, id, patch) {
        const tableError = backend.failTableError?.[table];
        if (tableError) return { errorMessage: tableError };
        if (!currentUser) return { errorMessage: 'Not authenticated' };
        const existing = backend.tables[table].get(id);
        if (!existing) return {};
        const allowed =
          existing.owner_id === currentUser.id ||
          (table === 'accounts' &&
            Boolean(existing.isShared) &&
            isConfirmedPartner(currentUser.id, existing.owner_id));
        if (!allowed) {
          return { errorMessage: `RLS violation updating ${table}` };
        }
        backend.tables[table].set(id, { ...existing, ...patch });
        return {};
      },
      async deleteOwnRows(table, ownerUuid, remoteIds) {
        const tableError = backend.failTableError?.[table];
        if (tableError) return { errorMessage: tableError };
        if (!currentUser || ownerUuid !== currentUser.id) {
          return { errorMessage: `RLS violation deleting ${table}` };
        }
        for (const id of remoteIds) {
          const existing = backend.tables[table].get(id);
          if (existing && existing.owner_id === ownerUuid) {
            backend.tables[table].delete(id);
          }
        }
        return {};
      },
    },
  };
}
