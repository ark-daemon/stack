import type {
  Account,
  Budget,
  CryptoHolding,
  OlaLoan,
  RecurringBill,
  StockHolding,
  Transaction,
} from '../db';
import { isPartnerOwned, toLocalId, toRemoteId } from './ownership';

export type RemoteSyncTableName =
  | 'accounts'
  | 'transactions'
  | 'budgets'
  | 'recurring'
  | 'crypto_holdings'
  | 'stock_holdings'
  | 'loans';

export type LocalSyncTableName =
  | 'accounts'
  | 'transactions'
  | 'budgets'
  | 'recurring'
  | 'cryptoHoldings'
  | 'stockHoldings'
  | 'loans';

export interface SyncTableDescriptor {
  remoteName: RemoteSyncTableName;
  localName: LocalSyncTableName;
  sharedWithPartnerCapable: boolean;
}

export const SYNC_TABLE_DESCRIPTORS: readonly SyncTableDescriptor[] = [
  { remoteName: 'accounts', localName: 'accounts', sharedWithPartnerCapable: true },
  {
    remoteName: 'transactions',
    localName: 'transactions',
    sharedWithPartnerCapable: true,
  },
  { remoteName: 'budgets', localName: 'budgets', sharedWithPartnerCapable: false },
  {
    remoteName: 'recurring',
    localName: 'recurring',
    sharedWithPartnerCapable: false,
  },
  {
    remoteName: 'crypto_holdings',
    localName: 'cryptoHoldings',
    sharedWithPartnerCapable: false,
  },
  {
    remoteName: 'stock_holdings',
    localName: 'stockHoldings',
    sharedWithPartnerCapable: false,
  },
  { remoteName: 'loans', localName: 'loans', sharedWithPartnerCapable: false },
] as const;

const REMOTE_BY_LOCAL = new Map<LocalSyncTableName, RemoteSyncTableName>(
  SYNC_TABLE_DESCRIPTORS.map((d) => [d.localName, d.remoteName])
);

const LOCAL_BY_ANY = new Map<string, LocalSyncTableName>(
  SYNC_TABLE_DESCRIPTORS.flatMap((d) => [
    [d.localName, d.localName],
    [d.remoteName, d.localName],
  ])
);

export function toRemoteTableName(localName: LocalSyncTableName): RemoteSyncTableName {
  return REMOTE_BY_LOCAL.get(localName) ?? (localName as RemoteSyncTableName);
}

export function normalizeLocalSyncTableName(name: string): LocalSyncTableName | null {
  return LOCAL_BY_ANY.get(name) ?? null;
}

export interface PartnerLinkRow {
  user_id: string;
  user_email: string;
  partner_email: string | null;
  display_name: string | null;
  updated_at?: string;
}

export interface IncomingPartnerInvite {
  email: string;
  displayName?: string;
}

/**
 * Evaluates mutual Household partner confirmation and incoming invite detection
 * from cloud `partner_links` rows.
 */
export function evaluatePartnerLinkRows(
  rows: PartnerLinkRow[],
  params: {
    userId: string;
    userEmail: string;
    partnerEmail: string;
  }
): {
  partnerConfirmed: boolean;
  incomingInvite: IncomingPartnerInvite | null;
  confirmedPartnerName?: string;
} {
  const myEmailLower = params.userEmail.trim().toLowerCase();
  const partnerEmailLower = params.partnerEmail.trim().toLowerCase();

  const confirmedPartner = partnerEmailLower
    ? rows.find(
        (r) =>
          r.user_id !== params.userId &&
          r.user_email?.trim().toLowerCase() === partnerEmailLower &&
          r.partner_email?.trim().toLowerCase() === myEmailLower
      )
    : undefined;

  if (confirmedPartner) {
    return {
      partnerConfirmed: true,
      incomingInvite: null,
      confirmedPartnerName: confirmedPartner.display_name || undefined,
    };
  }

  const incoming = myEmailLower
    ? rows.find(
        (r) =>
          r.user_id !== params.userId &&
          r.partner_email?.trim().toLowerCase() === myEmailLower &&
          r.user_email?.trim().toLowerCase() !== partnerEmailLower
      )
    : undefined;

  return {
    partnerConfirmed: false,
    incomingInvite: incoming
      ? {
          email: incoming.user_email,
          displayName: incoming.display_name || undefined,
        }
      : null,
  };
}

function stripRemoteMetadata<T extends Record<string, unknown>>(row: T): Omit<T, 'owner_id'> {
  const { owner_id: _dropped, ...rest } = row;
  return rest;
}

export function sanitizeAccountForPush(
  acc: Account,
  myUid: string,
  ownerEmail: string
): Record<string, unknown> {
  return {
    id: toRemoteId(acc.id, myUid),
    owner_id: myUid,
    ownerId: myUid,
    ownerEmail: acc.ownerEmail || ownerEmail || null,
    name: acc.name,
    type: acc.type,
    balance: acc.balance,
    currency: acc.currency,
    gradient: acc.gradient || null,
    borderColor: acc.borderColor || null,
    accentColor: acc.accentColor || null,
    logoUrl: acc.logoUrl || null,
    isPocket: Boolean(acc.isPocket),
    parentAccountId: acc.parentAccountId ? toRemoteId(acc.parentAccountId, myUid) : null,
    targetAmount: acc.targetAmount ?? null,
    autoCalculateFromHoldings: acc.autoCalculateFromHoldings ?? false,
    isShared: Boolean(acc.isShared),
    sharedWithPartner: acc.sharedWithPartner || null,
  };
}

export function sanitizeTransactionForPush(
  tx: Transaction,
  myUid: string
): Record<string, unknown> {
  return {
    id: toRemoteId(tx.id, myUid),
    owner_id: myUid,
    amount: tx.amount,
    currency: tx.currency,
    type: tx.type,
    category: tx.category,
    sourceAccountId: toRemoteId(tx.sourceAccountId, myUid),
    targetAccountId: tx.targetAccountId ? toRemoteId(tx.targetAccountId, myUid) : null,
    date: tx.date,
    note: tx.note || null,
    tags: tx.tags ?? null,
    createdBy: tx.createdBy || null,
    createdByEmail: tx.createdByEmail || null,
  };
}

export function sanitizeBudgetForPush(b: Budget, myUid: string): Record<string, unknown> {
  return {
    id: toRemoteId(b.id, myUid),
    owner_id: myUid,
    category: b.category,
    limitAmount: b.limitAmount,
    period: b.period,
  };
}

export function sanitizeRecurringForPush(
  r: RecurringBill,
  myUid: string
): Record<string, unknown> {
  return {
    id: toRemoteId(r.id, myUid),
    owner_id: myUid,
    name: r.name,
    amount: r.amount,
    accountId: toRemoteId(r.accountId, myUid),
    category: r.category,
    recurrence: r.recurrence,
    nextDueDate: r.nextDueDate,
  };
}

export function sanitizeCryptoForPush(
  c: CryptoHolding,
  myUid: string
): Record<string, unknown> {
  return {
    id: toRemoteId(c.id, myUid),
    owner_id: myUid,
    symbol: c.symbol,
    name: c.name || null,
    amount: c.amount,
    costBasisUsd: c.costBasisUsd ?? null,
    lastPriceUsd: c.lastPriceUsd,
    updatedAt: c.updatedAt,
  };
}

export function sanitizeStockForPush(
  s: StockHolding,
  myUid: string
): Record<string, unknown> {
  return {
    id: toRemoteId(s.id, myUid),
    owner_id: myUid,
    symbol: s.symbol,
    name: s.name,
    market: s.market,
    shares: s.shares,
    avgCost: s.avgCost,
    currentPrice: s.currentPrice,
    currency: s.currency,
    updatedAt: s.updatedAt,
  };
}

export function sanitizeLoanForPush(l: OlaLoan, myUid: string): Record<string, unknown> {
  return {
    id: toRemoteId(l.id, myUid),
    owner_id: myUid,
    appName: l.appName,
    loanLabel: l.loanLabel || null,
    principalReceived: l.principalReceived,
    installmentAmount: l.installmentAmount,
    totalInstallments: l.totalInstallments,
    paidInstallments: l.paidInstallments,
    frequency: l.frequency,
    nextDueDate: l.nextDueDate,
    paymentAccountId: toRemoteId(l.paymentAccountId, myUid),
    accentColor: l.accentColor || null,
    status: l.status,
    createdAt: l.createdAt,
  };
}

/**
 * Reconciles own account balances against cloud balances using delta tracking so
 * concurrent partner charges and second-device sign-ins preserve accurate totals.
 */
export function reconcileOwnAccountBalances(
  ownAccounts: Account[],
  remoteAccountMap: ReadonlyMap<string, Record<string, unknown>>,
  lastSyncedBalances: Readonly<Record<string, number>>,
  myUid: string
): Account[] {
  return ownAccounts.map((acc) => {
    const remoteId = toRemoteId(acc.id, myUid);
    const remote = remoteAccountMap.get(remoteId);
    if (!remote) return acc;

    const remoteBalance = Number(remote.balance);
    const prevSynced = lastSyncedBalances[acc.id];
    if (prevSynced === undefined) {
      return acc.balance === 0 && Number.isFinite(remoteBalance)
        ? { ...acc, balance: remoteBalance }
        : acc;
    }

    const localDelta = Math.round((acc.balance - prevSynced) * 100) / 100;
    const reconciled = Math.round((remoteBalance + localDelta) * 100) / 100;
    return reconciled !== acc.balance ? { ...acc, balance: reconciled } : acc;
  });
}

/**
 * Computes balance-only patches for Partner-owned Shared accounts edited locally since last sync.
 */
export function buildPartnerSharedBalancePatches(
  localAccounts: Account[],
  remoteAccountMap: ReadonlyMap<string, Record<string, unknown>>,
  lastSyncedBalances: Readonly<Record<string, number>>,
  myUid: string
): Array<{ id: string; balance: number }> {
  const patches: Array<{ id: string; balance: number }> = [];
  for (const acc of localAccounts) {
    if (!isPartnerOwned(acc, myUid)) continue;
    const remote = remoteAccountMap.get(acc.id);
    if (!remote) continue;
    const prevSynced = lastSyncedBalances[acc.id];
    if (prevSynced === undefined) continue;
    const localDelta = Math.round((acc.balance - prevSynced) * 100) / 100;
    if (localDelta === 0) continue;
    const remoteBalance = Number(remote.balance);
    if (!Number.isFinite(remoteBalance)) continue;
    patches.push({
      id: acc.id,
      balance: Math.round((remoteBalance + localDelta) * 100) / 100,
    });
  }
  return patches;
}

export interface PulledCloudSnapshotRaw {
  accounts: Record<string, unknown>[];
  transactions: Record<string, unknown>[];
  budgets: Record<string, unknown>[];
  recurring: Record<string, unknown>[];
  cryptoHoldings: Record<string, unknown>[];
  stockHoldings: Record<string, unknown>[];
  loans: Record<string, unknown>[];
}

export interface MappedPulledCloudSnapshot {
  accounts: Account[];
  transactions: Transaction[];
  budgets: Budget[];
  recurring: RecurringBill[];
  cryptoHoldings: CryptoHolding[];
  stockHoldings: StockHolding[];
  loans: OlaLoan[];
  nextSyncedBalances: Record<string, number>;
}

/**
 * Normalizes pulled Supabase rows into local IndexedDB entities with explicit `ownerId`
 * and local IDs for own rows while keeping Partner IDs isolated.
 */
export function mapPulledCloudSnapshot(
  raw: PulledCloudSnapshotRaw,
  myUid: string
): MappedPulledCloudSnapshot {
  const accounts: Account[] = [];
  const nextSyncedBalances: Record<string, number> = {};

  for (const item of raw.accounts) {
    const ownerUuid = typeof item.owner_id === 'string' ? item.owner_id : undefined;
    const isMine = !ownerUuid || ownerUuid === myUid;
    const base = stripRemoteMetadata(item) as unknown as Account;
    base.ownerId = ownerUuid || base.ownerId || (isMine ? myUid : undefined);

    if (isMine) {
      base.id = toLocalId(base.id, myUid);
      if (base.parentAccountId) {
        base.parentAccountId = toLocalId(base.parentAccountId, myUid);
      }
    }
    nextSyncedBalances[base.id] = base.balance;
    accounts.push(base);
  }

  const transactions: Transaction[] = raw.transactions.map((item) => {
    const ownerUuid = typeof item.owner_id === 'string' ? item.owner_id : undefined;
    const isMine = !ownerUuid || ownerUuid === myUid;
    const clean = stripRemoteMetadata(item) as unknown as Transaction;
    clean.ownerId = ownerUuid || (isMine ? myUid : undefined);
    clean.id = isMine ? toLocalId(clean.id, myUid) : clean.id;
    clean.sourceAccountId = toLocalId(clean.sourceAccountId, myUid);
    if (clean.targetAccountId) {
      clean.targetAccountId = toLocalId(clean.targetAccountId, myUid);
    }
    clean.tags = Array.isArray(item.tags) ? (item.tags as string[]) : undefined;
    return clean;
  });

  const isOwnRow = (item: Record<string, unknown>) =>
    !item.owner_id || item.owner_id === myUid;

  const budgets: Budget[] = raw.budgets.filter(isOwnRow).map((item) => {
    const clean = stripRemoteMetadata(item) as unknown as Budget;
    clean.id = toLocalId(clean.id, myUid);
    return clean;
  });

  const recurring: RecurringBill[] = raw.recurring.filter(isOwnRow).map((item) => {
    const clean = stripRemoteMetadata(item) as unknown as RecurringBill;
    clean.id = toLocalId(clean.id, myUid);
    clean.accountId = toLocalId(clean.accountId, myUid);
    return clean;
  });

  const cryptoHoldings: CryptoHolding[] = raw.cryptoHoldings
    .filter(isOwnRow)
    .map((item) => {
      const clean = stripRemoteMetadata(item) as unknown as CryptoHolding;
      clean.id = toLocalId(clean.id, myUid);
      return clean;
    });

  const stockHoldings: StockHolding[] = raw.stockHoldings
    .filter(isOwnRow)
    .map((item) => {
      const clean = stripRemoteMetadata(item) as unknown as StockHolding;
      clean.id = toLocalId(clean.id, myUid);
      return clean;
    });

  const loans: OlaLoan[] = raw.loans.filter(isOwnRow).map((item) => {
    const clean = stripRemoteMetadata(item) as unknown as OlaLoan;
    clean.id = toLocalId(clean.id, myUid);
    clean.paymentAccountId = toLocalId(clean.paymentAccountId, myUid);
    return clean;
  });

  return {
    accounts,
    transactions,
    budgets,
    recurring,
    cryptoHoldings,
    stockHoldings,
    loans,
    nextSyncedBalances,
  };
}

export function findStalePartnerIds<T extends { id: string; ownerId?: string }>(
  localRows: T[],
  remoteIds: ReadonlySet<string>,
  myUid: string
): string[] {
  return localRows
    .filter((row) => isPartnerOwned(row, myUid) && !remoteIds.has(row.id))
    .map((row) => row.id);
}
