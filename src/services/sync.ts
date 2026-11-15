import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Table } from 'dexie';
import {
  db,
  type Account,
  type Transaction,
  type Budget,
  type RecurringBill,
  type CryptoHolding,
  type StockHolding,
  type OlaLoan,
} from '../db';

export const SUPABASE_SETUP_SQL = `-- Run this in your Supabase Dashboard -> SQL Editor to enable 7-table stackd Cloud Sync & Partner Sharing
create table if not exists accounts (
  id text primary key,
  name text not null,
  type text not null,
  balance double precision not null default 0,
  currency text not null default 'PHP',
  gradient text,
  "borderColor" text,
  "accentColor" text,
  "logoUrl" text,
  "isPocket" boolean default false,
  "parentAccountId" text,
  "targetAmount" double precision,
  "autoCalculateFromHoldings" boolean default false,
  "isShared" boolean default false,
  "sharedWithPartner" text,
  "ownerEmail" text
);

create table if not exists transactions (
  id text primary key,
  amount double precision not null,
  currency text not null,
  type text not null,
  category text not null,
  "sourceAccountId" text not null,
  "targetAccountId" text,
  date text not null,
  note text,
  tags jsonb,
  "createdBy" text,
  "createdByEmail" text
);

-- Upgrade existing stackd Supabase tables cleanly if already created earlier
alter table accounts add column if not exists "isShared" boolean default false;
alter table accounts add column if not exists "sharedWithPartner" text;
alter table accounts add column if not exists "ownerEmail" text;
alter table transactions add column if not exists "createdBy" text;
alter table transactions add column if not exists "createdByEmail" text;

create table if not exists budgets (
  id text primary key,
  category text not null,
  "limitAmount" double precision not null,
  period text not null
);

create table if not exists recurring (
  id text primary key,
  name text not null,
  amount double precision not null,
  "accountId" text not null,
  category text not null,
  recurrence text not null,
  "nextDueDate" text not null
);

create table if not exists crypto_holdings (
  id text primary key,
  symbol text not null,
  name text,
  amount double precision not null,
  "costBasisUsd" double precision,
  "lastPriceUsd" double precision not null,
  "updatedAt" text not null
);

create table if not exists stock_holdings (
  id text primary key,
  symbol text not null,
  name text not null,
  market text not null,
  shares double precision not null,
  "avgCost" double precision not null,
  "currentPrice" double precision not null,
  currency text not null,
  "updatedAt" text not null
);

create table if not exists loans (
  id text primary key,
  "appName" text not null,
  "loanLabel" text,
  "principalReceived" double precision not null,
  "installmentAmount" double precision not null,
  "totalInstallments" integer not null,
  "paidInstallments" integer not null default 0,
  frequency text not null,
  "nextDueDate" text not null,
  "paymentAccountId" text not null,
  "accentColor" text,
  status text not null,
  "createdAt" text not null
);`;

export interface StackBackupSnapshot {
  version: number;
  exportedAt: string;
  accounts: Account[];
  transactions: Transaction[];
  budgets: Budget[];
  recurring: RecurringBill[];
  cryptoHoldings: CryptoHolding[];
  stockHoldings: StockHolding[];
  loans?: OlaLoan[];
}

export async function exportTransactionsToCsv(): Promise<void> {
  const [transactions, accounts] = await Promise.all([
    db.transactions.orderBy('date').reverse().toArray(),
    db.accounts.toArray(),
  ]);

  const accountMap = new Map(accounts.map((a) => [a.id, a.name]));

  const headers = [
    'ID',
    'Date',
    'Type',
    'Category',
    'Amount',
    'Currency',
    'Source Account',
    'Target Account',
    'Note',
  ];

  const escapeCsv = (val: string | number | undefined) => {
    if (val === undefined || val === null) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = transactions.map((tx) => [
    tx.id,
    tx.date,
    tx.type,
    tx.category,
    tx.amount.toFixed(2),
    tx.currency,
    accountMap.get(tx.sourceAccountId) || tx.sourceAccountId,
    tx.targetAccountId
      ? accountMap.get(tx.targetAccountId) || tx.targetAccountId
      : '',
    tx.note || '',
  ]);

  const csvContent = [
    headers.join(','),
    ...rows.map((r) => r.map(escapeCsv).join(',')),
  ].join('\n');

  triggerFileDownload(
    csvContent,
    'stackd_transactions_export.csv',
    'text/csv;charset=utf-8;'
  );
}

export async function exportFullBackupJson(): Promise<void> {
  const [
    accounts,
    transactions,
    budgets,
    recurring,
    cryptoHoldings,
    stockHoldings,
    loans,
  ] = await Promise.all([
    db.accounts.toArray(),
    db.transactions.toArray(),
    db.budgets.toArray(),
    db.recurring.toArray(),
    db.cryptoHoldings.toArray(),
    db.stockHoldings.toArray(),
    db.loans.toArray(),
  ]);

  const snapshot: StackBackupSnapshot = {
    version: 2,
    exportedAt: new Date().toISOString(),
    accounts,
    transactions,
    budgets,
    recurring,
    cryptoHoldings,
    stockHoldings,
    loans,
  };

  const datePart = new Date().toISOString().slice(0, 10);
  triggerFileDownload(
    JSON.stringify(snapshot, null, 2),
    `stackd_backup_${datePart}.json`,
    'application/json'
  );
}

export async function importFullBackupJson(
  jsonString: string,
  mode: 'replace' | 'merge' = 'merge'
): Promise<{ accountsCount: number; transactionsCount: number }> {
  const parsed = JSON.parse(jsonString) as Partial<StackBackupSnapshot>;
  if (!parsed || !Array.isArray(parsed.accounts) || !Array.isArray(parsed.transactions)) {
    throw new Error('Invalid backup file format. Missing accounts or transactions array.');
  }

  await db.transaction(
    'rw',
    [
      db.accounts,
      db.transactions,
      db.budgets,
      db.recurring,
      db.cryptoHoldings,
      db.stockHoldings,
      db.loans,
    ],
    async () => {
      if (mode === 'replace') {
        await Promise.all([
          db.accounts.clear(),
          db.transactions.clear(),
          db.budgets.clear(),
          db.recurring.clear(),
          db.cryptoHoldings.clear(),
          db.stockHoldings.clear(),
          db.loans.clear(),
        ]);
      }

      if (parsed.accounts?.length) await db.accounts.bulkPut(parsed.accounts);
      if (parsed.transactions?.length)
        await db.transactions.bulkPut(parsed.transactions);
      if (parsed.budgets?.length) await db.budgets.bulkPut(parsed.budgets);
      if (parsed.recurring?.length) await db.recurring.bulkPut(parsed.recurring);
      if (parsed.cryptoHoldings?.length)
        await db.cryptoHoldings.bulkPut(parsed.cryptoHoldings);
      if (parsed.stockHoldings?.length)
        await db.stockHoldings.bulkPut(parsed.stockHoldings);
      if (parsed.loans?.length) await db.loans.bulkPut(parsed.loans);
    }
  );

  return {
    accountsCount: parsed.accounts.length,
    transactionsCount: parsed.transactions.length,
  };
}

export interface PartnerProfile {
  userName: string;
  userEmail: string;
  partnerName: string;
  partnerEmail: string;
  activeActor: 'user' | 'partner';
  autoSyncEnabled: boolean;
  isAuthenticated: boolean;
}

let cachedClientKey = '';
let cachedSupabaseClient: SupabaseClient | null = null;
let autoSyncTimer: ReturnType<typeof setTimeout> | null = null;

export async function resolveSupabaseCreds(
  explicitUrl?: string,
  explicitAnonKey?: string
): Promise<{ url: string; anonKey: string }> {
  const [storedUrl, storedKey] = await Promise.all([
    db.settings.get('supabase_url'),
    db.settings.get('supabase_anon_key'),
  ]);

  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || '';
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || '';

  return {
    url: (explicitUrl ?? storedUrl?.value ?? envUrl ?? '').trim(),
    anonKey: (explicitAnonKey ?? storedKey?.value ?? envKey ?? '').trim(),
  };
}

export async function getSupabaseClient(
  explicitUrl?: string,
  explicitAnonKey?: string
): Promise<SupabaseClient | null> {
  const { url, anonKey } = await resolveSupabaseCreds(explicitUrl, explicitAnonKey);
  if (!url || !anonKey) return null;

  const cacheKey = `${url}::${anonKey}`;
  if (cachedSupabaseClient && cachedClientKey === cacheKey) {
    return cachedSupabaseClient;
  }

  cachedSupabaseClient = createClient(url, anonKey);
  cachedClientKey = cacheKey;
  return cachedSupabaseClient;
}

export async function getPartnerProfile(): Promise<PartnerProfile> {
  const [
    userNameSet,
    userEmailSet,
    partnerNameSet,
    partnerEmailSet,
    activeActorSet,
    autoSyncSet,
    client,
  ] = await Promise.all([
    db.settings.get('user_display_name'),
    db.settings.get('user_email'),
    db.settings.get('partner_name'),
    db.settings.get('partner_email'),
    db.settings.get('active_actor'),
    db.settings.get('auto_sync_enabled'),
    getSupabaseClient(),
  ]);

  let isAuthenticated = false;
  let sessionEmail = (userEmailSet?.value as string) || '';

  if (client) {
    try {
      const { data } = await client.auth.getSession();
      if (data.session?.user) {
        isAuthenticated = true;
        sessionEmail = data.session.user.email || sessionEmail;
      }
    } catch {
      // Offline or unconfigured Supabase session check
    }
  }

  return {
    userName: (userNameSet?.value as string) || 'You',
    userEmail: sessionEmail,
    partnerName: (partnerNameSet?.value as string) || 'Partner',
    partnerEmail: (partnerEmailSet?.value as string) || '',
    activeActor: activeActorSet?.value === 'partner' ? 'partner' : 'user',
    autoSyncEnabled: Boolean(autoSyncSet?.value),
    isAuthenticated,
  };
}

export async function savePartnerProfile(
  patch: Partial<PartnerProfile>
): Promise<PartnerProfile> {
  const puts: Promise<unknown>[] = [];
  if (patch.userName !== undefined) {
    puts.push(db.settings.put({ key: 'user_display_name', value: patch.userName.trim() || 'You' }));
  }
  if (patch.userEmail !== undefined) {
    puts.push(db.settings.put({ key: 'user_email', value: patch.userEmail.trim() }));
  }
  if (patch.partnerName !== undefined) {
    puts.push(db.settings.put({ key: 'partner_name', value: patch.partnerName.trim() || 'Partner' }));
  }
  if (patch.partnerEmail !== undefined) {
    puts.push(db.settings.put({ key: 'partner_email', value: patch.partnerEmail.trim() }));
  }
  if (patch.activeActor !== undefined) {
    puts.push(db.settings.put({ key: 'active_actor', value: patch.activeActor }));
  }
  if (patch.autoSyncEnabled !== undefined) {
    puts.push(db.settings.put({ key: 'auto_sync_enabled', value: patch.autoSyncEnabled }));
  }
  await Promise.all(puts);
  return getPartnerProfile();
}

export async function resolveActiveActorIdentity(): Promise<{
  name: string;
  email?: string;
}> {
  const [userNameSet, partnerNameSet, userEmailSet, partnerEmailSet, activeActorSet] =
    await Promise.all([
      db.settings.get('user_display_name'),
      db.settings.get('partner_name'),
      db.settings.get('user_email'),
      db.settings.get('partner_email'),
      db.settings.get('active_actor'),
    ]);

  const isPartner = activeActorSet?.value === 'partner';
  const name = isPartner
    ? (partnerNameSet?.value as string) || 'Partner'
    : (userNameSet?.value as string) || 'You';
  const email = isPartner
    ? (partnerEmailSet?.value as string) || undefined
    : (userEmailSet?.value as string) || undefined;

  return { name, email };
}

export async function signInWithSupabaseEmail(
  supabaseUrl: string,
  supabaseAnonKey: string,
  email: string,
  password: string
): Promise<{ status: 'success' | 'error'; message: string }> {
  const client = await getSupabaseClient(supabaseUrl, supabaseAnonKey);
  if (!client) {
    return {
      status: 'error',
      message: 'Configure your Supabase URL and Anon Key in Settings first.',
    };
  }

  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error) {
    return { status: 'error', message: error.message };
  }

  const metaName = data.user?.user_metadata?.display_name as string | undefined;
  const metaPartner = data.user?.user_metadata?.partner_email as string | undefined;
  await savePartnerProfile({
    userEmail: data.user?.email || email.trim(),
    ...(metaName ? { userName: metaName } : {}),
    ...(metaPartner ? { partnerEmail: metaPartner } : {}),
    autoSyncEnabled: true,
  });

  return {
    status: 'success',
    message: `Signed in as ${data.user?.email || email.trim()}. Auto-sync enabled.`,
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
  const client = await getSupabaseClient(supabaseUrl, supabaseAnonKey);
  if (!client) {
    return {
      status: 'error',
      message: 'Configure your Supabase URL and Anon Key in Settings first.',
    };
  }

  const cleanName = displayName.trim() || 'You';
  const cleanPartnerEmail = partnerEmail?.trim() || '';

  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: {
        display_name: cleanName,
        partner_email: cleanPartnerEmail,
      },
    },
  });

  if (error) {
    return { status: 'error', message: error.message };
  }

  await savePartnerProfile({
    userName: cleanName,
    userEmail: data.user?.email || email.trim(),
    partnerEmail: cleanPartnerEmail,
    autoSyncEnabled: Boolean(data.session),
  });

  if (!data.session) {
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
  const client = await getSupabaseClient(supabaseUrl, supabaseAnonKey);
  if (client) {
    await client.auth.signOut();
  }
  await savePartnerProfile({ autoSyncEnabled: false });
}

export async function syncWithSupabase(
  supabaseUrl?: string,
  supabaseAnonKey?: string
): Promise<{ status: 'success' | 'error'; message: string; syncedAt?: string }> {
  const resolved = await resolveSupabaseCreds(supabaseUrl, supabaseAnonKey);
  if (!resolved.url || !resolved.anonKey) {
    return {
      status: 'error',
      message: 'Please enter both your Supabase Project URL and Anon Key.',
    };
  }

  try {
    const supabase = await getSupabaseClient(resolved.url, resolved.anonKey);
    if (!supabase) throw new Error('Supabase client unavailable.');

    const profile = await getPartnerProfile();
    const userEmailLower = profile.userEmail.trim().toLowerCase();
    const partnerEmailLower = profile.partnerEmail.trim().toLowerCase();

    const [
      rawLocalAccounts,
      localTransactions,
      localBudgets,
      localRecurring,
      localCrypto,
      localStocks,
      localLoans,
    ] = await Promise.all([
      db.accounts.toArray(),
      db.transactions.toArray(),
      db.budgets.toArray(),
      db.recurring.toArray(),
      db.cryptoHoldings.toArray(),
      db.stockHoldings.toArray(),
      db.loans.toArray(),
    ]);

    // Stamp ownerEmail cleanly when signed in or email configured
    const localAccounts: Account[] = userEmailLower
      ? rawLocalAccounts.map((a) =>
          a.ownerEmail ? a : { ...a, ownerEmail: profile.userEmail.trim() }
        )
      : rawLocalAccounts;

    const syncRemoteTable = async <T extends { id: string }>(
      tableName: string,
      localRows: T[]
    ): Promise<T[]> => {
      if (localRows.length > 0) {
        const { error: pushErr } = await supabase
          .from(tableName)
          .upsert(localRows, { onConflict: 'id' });
        if (pushErr) throw new Error(`${tableName} sync: ${pushErr.message}`);
      }

      const { data, error: pullErr } = await supabase.from(tableName).select('*');
      if (pullErr) throw new Error(`${tableName} pull: ${pullErr.message}`);
      return (data as T[] | null) ?? [];
    };

    const [
      remoteAccounts,
      remoteTransactions,
      remoteBudgets,
      remoteRecurring,
      remoteCrypto,
      remoteStocks,
      remoteLoans,
    ] = await Promise.all([
      syncRemoteTable<Account>('accounts', localAccounts),
      syncRemoteTable<Transaction>('transactions', localTransactions),
      syncRemoteTable<Budget>('budgets', localBudgets),
      syncRemoteTable<RecurringBill>('recurring', localRecurring),
      syncRemoteTable<CryptoHolding>('crypto_holdings', localCrypto),
      syncRemoteTable<StockHolding>('stock_holdings', localStocks),
      syncRemoteTable<OlaLoan>('loans', localLoans),
    ]);

    // Keep personal accounts private to owner, plus any shared/joint partner accounts
    const visibleAccounts = remoteAccounts.filter((acc) => {
      if (!userEmailLower) return true;
      const owner = (acc.ownerEmail || '').toLowerCase();
      if (!owner || owner === userEmailLower) return true;
      if (!acc.isShared) return false;
      const sharedTarget = (acc.sharedWithPartner || '').toLowerCase();
      return (
        !sharedTarget ||
        sharedTarget === 'partner' ||
        sharedTarget === userEmailLower ||
        (Boolean(partnerEmailLower) && owner === partnerEmailLower)
      );
    });

    const visibleAccountIds = new Set([
      ...visibleAccounts.map((a) => a.id),
      ...localAccounts.map((a) => a.id),
    ]);

    const visibleTransactions = remoteTransactions.filter((tx) => {
      if (!userEmailLower) return true;
      if (
        visibleAccountIds.has(tx.sourceAccountId) ||
        (tx.targetAccountId && visibleAccountIds.has(tx.targetAccountId))
      ) {
        return true;
      }
      const creator = (tx.createdByEmail || '').toLowerCase();
      return (
        !creator ||
        creator === userEmailLower ||
        (Boolean(partnerEmailLower) && creator === partnerEmailLower)
      );
    });

    const applyRemote = async <T>(table: Table<T>, rows: T[]) => {
      if (rows.length > 0) await table.bulkPut(rows);
    };

    // Merge all pulled rows into IndexedDB atomically
    await db.transaction(
      'rw',
      [
        db.accounts,
        db.transactions,
        db.budgets,
        db.recurring,
        db.cryptoHoldings,
        db.stockHoldings,
        db.loans,
      ],
      async () => {
        await Promise.all([
          applyRemote(db.accounts, visibleAccounts),
          applyRemote(db.transactions, visibleTransactions),
          applyRemote(db.budgets, remoteBudgets),
          applyRemote(db.recurring, remoteRecurring),
          applyRemote(db.cryptoHoldings, remoteCrypto),
          applyRemote(db.stockHoldings, remoteStocks),
          applyRemote(db.loans, remoteLoans),
        ]);
      }
    );

    const syncedAt = new Date().toISOString();
    await db.settings.put({ key: 'last_supabase_sync', value: syncedAt });

    return {
      status: 'success',
      message: `Synced all 7 tables (${visibleAccounts.length} accounts, ${visibleTransactions.length} transactions, ${remoteLoans.length} OLA loans) with Supabase.`,
      syncedAt,
    };
  } catch (err: any) {
    return {
      status: 'error',
      message:
        err?.message ||
        'Could not reach Supabase. Copy & run the 7-table Setup SQL in your Supabase SQL Editor first.',
    };
  }
}

/**
 * Debounced non-blocking background sync invoked after ledger or account updates.
 */
export function scheduleBackgroundAutoSync(): void {
  if (autoSyncTimer) {
    clearTimeout(autoSyncTimer);
  }

  autoSyncTimer = setTimeout(async () => {
    try {
      const [autoSyncSet, creds] = await Promise.all([
        db.settings.get('auto_sync_enabled'),
        resolveSupabaseCreds(),
      ]);
      if (!autoSyncSet?.value || !creds.url || !creds.anonKey) return;
      await syncWithSupabase(creds.url, creds.anonKey);
    } catch {
      // Background sync fails silently; local DB remains intact
    }
  }, 1200);
}

function triggerFileDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
