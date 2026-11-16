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
import { resetToZero } from '../db/seed';

export const SUPABASE_SETUP_SQL = `-- Run this in your Supabase Dashboard -> SQL Editor to enable 8-table stakd Cloud Sync, Partner Pairing & Row-Level Security (RLS)
create table if not exists partner_links (
  user_id uuid primary key default auth.uid(),
  user_email text not null,
  partner_email text,
  display_name text,
  updated_at timestamptz not null default now()
);

create table if not exists accounts (
  id text primary key,
  owner_id uuid not null default auth.uid(),
  "ownerId" text,
  "ownerEmail" text,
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
  "sharedWithPartner" text
);

create table if not exists transactions (
  id text primary key,
  owner_id uuid not null default auth.uid(),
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

create table if not exists budgets (
  id text primary key,
  owner_id uuid not null default auth.uid(),
  category text not null,
  "limitAmount" double precision not null,
  period text not null
);

create table if not exists recurring (
  id text primary key,
  owner_id uuid not null default auth.uid(),
  name text not null,
  amount double precision not null,
  "accountId" text not null,
  category text not null,
  recurrence text not null,
  "nextDueDate" text not null
);

create table if not exists crypto_holdings (
  id text primary key,
  owner_id uuid not null default auth.uid(),
  symbol text not null,
  name text,
  amount double precision not null,
  "costBasisUsd" double precision,
  "lastPriceUsd" double precision not null,
  "updatedAt" text not null
);

create table if not exists stock_holdings (
  id text primary key,
  owner_id uuid not null default auth.uid(),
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
  owner_id uuid not null default auth.uid(),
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
);

-- Safely upgrade existing stakd Supabase tables if created before RLS/tags update
alter table accounts add column if not exists owner_id uuid default auth.uid();
alter table accounts add column if not exists "ownerId" text;
alter table accounts add column if not exists "isShared" boolean default false;
alter table accounts add column if not exists "sharedWithPartner" text;
alter table accounts add column if not exists "ownerEmail" text;
alter table transactions add column if not exists owner_id uuid default auth.uid();
alter table transactions add column if not exists tags jsonb;
alter table transactions add column if not exists "createdBy" text;
alter table transactions add column if not exists "createdByEmail" text;
alter table budgets add column if not exists owner_id uuid default auth.uid();
alter table recurring add column if not exists owner_id uuid default auth.uid();
alter table crypto_holdings add column if not exists owner_id uuid default auth.uid();
alter table stock_holdings add column if not exists owner_id uuid default auth.uid();
alter table loans add column if not exists owner_id uuid default auth.uid();

-- Mutual Partner Confirmation check (prevents one-sided email guessing)
create or replace function public.is_confirmed_partner(target_owner_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.partner_links me
    join public.partner_links them on them.user_id = target_owner_id
    where me.user_id = auth.uid()
      and coalesce(trim(me.partner_email), '') <> ''
      and coalesce(trim(them.partner_email), '') <> ''
      and lower(trim(me.partner_email)) = lower(trim(them.user_email))
      and lower(trim(them.partner_email)) = lower(trim(me.user_email))
  );
$$;

-- Enable Row-Level Security (RLS) on every table
alter table partner_links enable row level security;
alter table accounts enable row level security;
alter table transactions enable row level security;
alter table budgets enable row level security;
alter table recurring enable row level security;
alter table crypto_holdings enable row level security;
alter table stock_holdings enable row level security;
alter table loans enable row level security;

-- Partner links policies (email must match signed-in JWT email)
drop policy if exists partner_links_select on partner_links;
create policy partner_links_select on partner_links
  for select using (
    user_id = auth.uid()
    or lower(coalesce(partner_email, '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

drop policy if exists partner_links_insert on partner_links;
create policy partner_links_insert on partner_links
  for insert with check (
    user_id = auth.uid()
    and lower(trim(user_email)) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

drop policy if exists partner_links_update on partner_links;
create policy partner_links_update on partner_links
  for update
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and lower(trim(user_email)) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

drop policy if exists partner_links_delete on partner_links;
create policy partner_links_delete on partner_links
  for delete using (user_id = auth.uid());

-- Accounts policies (private by default; shared wallets readable & balance-updatable by confirmed partner)
drop policy if exists accounts_select on accounts;
create policy accounts_select on accounts
  for select using (
    owner_id = auth.uid()
    or (coalesce("isShared", false) = true and public.is_confirmed_partner(owner_id))
  );

drop policy if exists accounts_insert on accounts;
create policy accounts_insert on accounts
  for insert with check (owner_id = auth.uid());

drop policy if exists accounts_update on accounts;
create policy accounts_update on accounts
  for update
  using (
    owner_id = auth.uid()
    or (coalesce("isShared", false) = true and public.is_confirmed_partner(owner_id))
  )
  with check (
    owner_id = auth.uid()
    or (coalesce("isShared", false) = true and public.is_confirmed_partner(owner_id))
  );

drop policy if exists accounts_delete on accounts;
create policy accounts_delete on accounts
  for delete using (owner_id = auth.uid());

-- Transactions policies (private + transactions touching a partner's Shared wallet)
drop policy if exists transactions_select on transactions;
create policy transactions_select on transactions
  for select using (
    owner_id = auth.uid()
    or exists (
      select 1 from public.accounts a
      where a.id in (transactions."sourceAccountId", coalesce(transactions."targetAccountId", ''))
        and coalesce(a."isShared", false) = true
        and public.is_confirmed_partner(a.owner_id)
    )
  );

drop policy if exists transactions_insert on transactions;
create policy transactions_insert on transactions
  for insert with check (owner_id = auth.uid());

drop policy if exists transactions_update on transactions;
create policy transactions_update on transactions
  for update using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists transactions_delete on transactions;
create policy transactions_delete on transactions
  for delete using (owner_id = auth.uid());

-- Strictly private per-user policies for Budgets, Recurring, Crypto, Stocks, and OLA Loans
drop policy if exists budgets_owner_all on budgets;
create policy budgets_owner_all on budgets
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists recurring_owner_all on recurring;
create policy recurring_owner_all on recurring
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists crypto_holdings_owner_all on crypto_holdings;
create policy crypto_holdings_owner_all on crypto_holdings
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists stock_holdings_owner_all on stock_holdings;
create policy stock_holdings_owner_all on stock_holdings
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists loans_owner_all on loans;
create policy loans_owner_all on loans
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());`;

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

export type SyncTableName =
  | 'accounts'
  | 'transactions'
  | 'budgets'
  | 'recurring'
  | 'crypto_holdings'
  | 'stock_holdings'
  | 'loans';

const PENDING_DELETES_KEY = 'pending_remote_deletes_v1';
const LAST_SYNCED_BALANCES_KEY = 'last_synced_account_balances_v1';
const ID_NS_SEP = '::';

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
    'stakd_transactions_export.csv',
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
    `stakd_backup_${datePart}.json`,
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

export interface IncomingPartnerInvite {
  email: string;
  displayName?: string;
}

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
  incomingPartnerInvite?: IncomingPartnerInvite | null;
}

interface PartnerLinkRow {
  user_id: string;
  user_email: string;
  partner_email?: string | null;
  display_name?: string | null;
  updated_at?: string;
}

let cachedClientKey = '';
let cachedSupabaseClient: SupabaseClient | null = null;
let autoSyncTimer: ReturnType<typeof setTimeout> | null = null;

function toRemoteId(localOrRemoteId: string, ownerUid: string): string {
  if (!localOrRemoteId) return localOrRemoteId;
  if (localOrRemoteId.includes(ID_NS_SEP)) return localOrRemoteId;
  return `${ownerUid}${ID_NS_SEP}${localOrRemoteId}`;
}

function toLocalId(remoteId: string, myUid: string): string {
  if (!remoteId) return remoteId;
  const prefix = `${myUid}${ID_NS_SEP}`;
  return remoteId.startsWith(prefix) ? remoteId.slice(prefix.length) : remoteId;
}

export function isPartnerOwnedId(id: string | undefined, myUid?: string): boolean {
  if (!id || !id.includes(ID_NS_SEP)) return false;
  if (myUid && id.startsWith(`${myUid}${ID_NS_SEP}`)) return false;
  return true;
}

export async function queuePendingRemoteDelete(
  table: SyncTableName,
  id: string
): Promise<void> {
  if (!id || id.includes(ID_NS_SEP)) return;
  try {
    const existing = await db.settings.get(PENDING_DELETES_KEY);
    const list: Array<{ table: SyncTableName; id: string }> = Array.isArray(existing?.value)
      ? existing.value
      : [];
    if (!list.some((item) => item.table === table && item.id === id)) {
      list.push({ table, id });
      await db.settings.put({ key: PENDING_DELETES_KEY, value: list });
    }
  } catch {
    // Non-fatal offline queue error
  }
}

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

  cachedSupabaseClient = createClient(url, anonKey, {
    auth: {
      detectSessionInUrl: true,
      persistSession: true,
      autoRefreshToken: true,
    },
  });
  cachedClientKey = cacheKey;
  return cachedSupabaseClient;
}

async function upsertAndCheckPartnerLink(
  supabase: SupabaseClient,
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
      await supabase.from('partner_links').upsert(
        {
          user_id: params.userId,
          user_email: myEmailLower,
          partner_email: partnerEmailLower || null,
          display_name: params.userName.trim() || 'You',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
    }

    const { data, error } = await supabase.from('partner_links').select('*');
    if (error || !Array.isArray(data)) {
      return { partnerConfirmed: false, incomingInvite: null };
    }

    const rows = data as PartnerLinkRow[];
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

    const incoming = rows.find(
      (r) =>
        r.user_id !== params.userId &&
        r.partner_email?.trim().toLowerCase() === myEmailLower &&
        r.user_email?.trim().toLowerCase() !== partnerEmailLower
    );

    return {
      partnerConfirmed: false,
      incomingInvite: incoming
        ? {
            email: incoming.user_email,
            displayName: incoming.display_name || undefined,
          }
        : null,
    };
  } catch {
    return { partnerConfirmed: false, incomingInvite: null };
  }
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
  let userId: string | undefined;
  let authProvider: string | undefined;
  let sessionEmail = (userEmailSet?.value as string) || '';
  let sessionName = (userNameSet?.value as string) || 'You';
  const storedPartnerName = (partnerNameSet?.value as string) || 'Partner';
  const storedPartnerEmail = (partnerEmailSet?.value as string) || '';

  let partnerConfirmed = false;
  let incomingPartnerInvite: IncomingPartnerInvite | null = null;

  if (client) {
    try {
      const { data } = await client.auth.getSession();
      const user = data.session?.user;
      if (user) {
        isAuthenticated = true;
        userId = user.id;
        authProvider = (user.app_metadata?.provider as string | undefined) || 'email';
        sessionEmail = user.email || sessionEmail;
        const metaFullName =
          (user.user_metadata?.full_name as string | undefined) ||
          (user.user_metadata?.name as string | undefined) ||
          (user.user_metadata?.display_name as string | undefined);
        if (sessionName === 'You' && metaFullName) {
          sessionName = metaFullName.split(' ')[0];
        }

        const linkState = await upsertAndCheckPartnerLink(client, {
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
      // Offline or unconfigured Supabase session check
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

  // Reflect partner link update to Supabase if signed in
  if (
    patch.userName !== undefined ||
    patch.partnerEmail !== undefined ||
    patch.userEmail !== undefined
  ) {
    const client = await getSupabaseClient();
    if (client) {
      try {
        const { data } = await client.auth.getSession();
        const user = data.session?.user;
        if (user?.email) {
          const [nameSet, partnerEmailSet] = await Promise.all([
            db.settings.get('user_display_name'),
            db.settings.get('partner_email'),
          ]);
          await upsertAndCheckPartnerLink(client, {
            userId: user.id,
            userEmail: user.email,
            userName: (nameSet?.value as string) || 'You',
            partnerEmail: (partnerEmailSet?.value as string) || '',
            syncOwnLink: true,
          });
        }
      } catch {
        // Retry on next sync if offline
      }
    }
  }

  return getPartnerProfile();
}

export async function acceptPartnerInvite(
  inviterEmail: string,
  inviterName?: string,
  supabaseUrl?: string,
  supabaseAnonKey?: string
): Promise<{ status: 'success' | 'error'; message: string }> {
  const cleanEmail = inviterEmail.trim().toLowerCase();
  if (!cleanEmail) {
    return { status: 'error', message: 'Partner email is missing.' };
  }

  const patch: Partial<PartnerProfile> = { partnerEmail: cleanEmail };
  if (inviterName?.trim()) {
    const currentPartner = await db.settings.get('partner_name');
    if (!currentPartner?.value || currentPartner.value === 'Partner') {
      patch.partnerName = inviterName.trim();
    }
  }

  await savePartnerProfile(patch);
  const res = await syncWithSupabase(supabaseUrl, supabaseAnonKey);
  if (res.status === 'error') {
    return res;
  }

  return {
    status: 'success',
    message: `Paired with ${inviterName ? `${inviterName} (${cleanEmail})` : cleanEmail}! Shared wallets synced.`,
  };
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

export async function signInWithGoogle(
  supabaseUrl?: string,
  supabaseAnonKey?: string
): Promise<{ status: 'success' | 'error'; message: string }> {
  const client = await getSupabaseClient(supabaseUrl, supabaseAnonKey);
  if (!client) {
    return {
      status: 'error',
      message: 'Configure your Supabase URL and Anon Key in Settings first.',
    };
  }

  try {
    const redirectTo = `${window.location.origin}${window.location.pathname}`;
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account',
        },
      },
    });

    if (error) {
      return { status: 'error', message: error.message };
    }

    return {
      status: 'success',
      message: 'Opening Google sign-in...',
    };
  } catch (err: any) {
    return {
      status: 'error',
      message: err?.message || 'Could not start Google login.',
    };
  }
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
  const existingPartner = await db.settings.get('partner_email');

  await savePartnerProfile({
    userEmail: data.user?.email || email.trim(),
    ...(metaName ? { userName: metaName } : {}),
    ...(!existingPartner?.value && metaPartner ? { partnerEmail: metaPartner } : {}),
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

/**
 * Bootstraps ?partner= invite capture + Supabase OAuth callback / auth state changes.
 * Returns any captured partner invite email + an unsubscribe callback.
 */
export async function initSupabaseAuthAndInviteSync(callbacks?: {
  onSignedIn?: (email: string) => void;
  onPartnerInviteParam?: (inviterEmail: string) => void;
}): Promise<() => void> {
  let cleanUp: () => void = () => {};

  try {
    const url = new URL(window.location.href);
    const partnerParam = url.searchParams.get('partner')?.trim().toLowerCase();
    if (partnerParam && partnerParam.includes('@')) {
      const existing = await db.settings.get('partner_email');
      if (!existing?.value) {
        await db.settings.put({ key: 'partner_email', value: partnerParam });
      }
      url.searchParams.delete('partner');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      callbacks?.onPartnerInviteParam?.(partnerParam);
    }

    const client = await getSupabaseClient();
    if (!client) return cleanUp;

    const handleSessionUser = async (user: NonNullable<Awaited<ReturnType<typeof client.auth.getUser>>['data']['user']>) => {
      const existingName = await db.settings.get('user_display_name');
      const metaName =
        (user.user_metadata?.full_name as string | undefined) ||
        (user.user_metadata?.name as string | undefined) ||
        (user.user_metadata?.display_name as string | undefined);
      const chosenName =
        !existingName?.value || existingName.value === 'You'
          ? metaName?.split(' ')[0] || user.email?.split('@')[0] || 'You'
          : (existingName.value as string);

      await savePartnerProfile({
        userName: chosenName,
        userEmail: user.email || '',
        autoSyncEnabled: true,
      });

      // Clean PKCE ?code= query parameter once session is established
      const current = new URL(window.location.href);
      if (current.searchParams.has('code') || current.searchParams.has('state')) {
        current.searchParams.delete('code');
        current.searchParams.delete('state');
        window.history.replaceState({}, '', `${current.pathname}${current.search}${current.hash}`);
      }

      if (user.email) {
        callbacks?.onSignedIn?.(user.email);
      }
    };

    const { data: initialSession } = await client.auth.getSession();
    if (initialSession.session?.user) {
      await handleSessionUser(initialSession.session.user);
    }

    const { data: authListener } = client.auth.onAuthStateChange(async (event, session) => {
      if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && session?.user) {
        await handleSessionUser(session.user);
        if (event === 'SIGNED_IN') {
          await syncWithSupabase();
        }
      }
    });

    cleanUp = () => authListener.subscription.unsubscribe();
  } catch {
    // Offline or non-browser environment
  }

  return cleanUp;
}

function sanitizeAccountForPush(acc: Account, myUid: string, ownerEmail: string) {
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

function sanitizeTransactionForPush(tx: Transaction, myUid: string) {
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

function sanitizeBudgetForPush(b: Budget, myUid: string) {
  return {
    id: toRemoteId(b.id, myUid),
    owner_id: myUid,
    category: b.category,
    limitAmount: b.limitAmount,
    period: b.period,
  };
}

function sanitizeRecurringForPush(r: RecurringBill, myUid: string) {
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

function sanitizeCryptoForPush(c: CryptoHolding, myUid: string) {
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

function sanitizeStockForPush(s: StockHolding, myUid: string) {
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

function sanitizeLoanForPush(l: OlaLoan, myUid: string) {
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

function stripUndefined<T extends Record<string, any>>(row: T): T {
  const { owner_id: _dropped, ...rest } = row;
  return rest as T;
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

    const { data: userRes, error: authErr } = await supabase.auth.getUser();
    const authUser = userRes?.user;
    if (authErr || !authUser) {
      return {
        status: 'error',
        message: 'Sign in with Google or Email first so cloud sync protects your data.',
      };
    }

    const myUid = authUser.id;
    const myEmail = (authUser.email || '').trim();
    const profile = await getPartnerProfile();

    // Register / refresh mutual partner link on cloud
    const linkState = await upsertAndCheckPartnerLink(supabase, {
      userId: myUid,
      userEmail: myEmail || profile.userEmail,
      userName: profile.userName,
      partnerEmail: profile.partnerEmail,
      syncOwnLink: true,
    });

    if (linkState.confirmedPartnerName && profile.partnerName === 'Partner') {
      await db.settings.put({ key: 'partner_name', value: linkState.confirmedPartnerName });
    }

    // Check if local DB still holds untouched sample demo data so we NEVER leak fake balances to cloud
    const isDemoSetting = await db.settings.get('is_demo_data');
    let isUntouchedDemo = Boolean(isDemoSetting?.value);

    // 1. Flush pending deletes for own rows first
    const pendingDeletesSet = await db.settings.get(PENDING_DELETES_KEY);
    const pendingDeletes: Array<{ table: SyncTableName; id: string }> = Array.isArray(
      pendingDeletesSet?.value
    )
      ? pendingDeletesSet.value
      : [];

    if (pendingDeletes.length > 0 && !isUntouchedDemo) {
      const grouped = new Map<SyncTableName, string[]>();
      pendingDeletes.forEach((d) => {
        const list = grouped.get(d.table) || [];
        list.push(toRemoteId(d.id, myUid));
        grouped.set(d.table, list);
      });

      for (const [table, remoteIds] of grouped.entries()) {
        await supabase
          .from(table)
          .delete()
          .eq('owner_id', myUid)
          .in('id', remoteIds);
      }
      await db.settings.put({ key: PENDING_DELETES_KEY, value: [] });
    }

    // 2. If sample demo data is still loaded, pull remote first before deciding whether to initialize clean slate
    if (isUntouchedDemo) {
      const { data: existingRemoteAccounts, error: probeErr } = await supabase
        .from('accounts')
        .select('id, owner_id')
        .eq('owner_id', myUid)
        .limit(1);

      if (probeErr) {
        throw new Error(`accounts probe: ${probeErr.message}`);
      }

      if (existingRemoteAccounts && existingRemoteAccounts.length > 0) {
        // Clear sample demo data cleanly before hydrating real cloud data
        await Promise.all([
          db.accounts.clear(),
          db.transactions.clear(),
          db.budgets.clear(),
          db.recurring.clear(),
          db.cryptoHoldings.clear(),
          db.stockHoldings.clear(),
          db.loans.clear(),
        ]);
        await db.settings.put({ key: 'is_demo_data', value: false });
      } else {
        // Brand new cloud user: switch demo balances cleanly to ₱0.00 private starter wallets
        await resetToZero();
      }
      isUntouchedDemo = false;
    }

    const [
      rawLocalAccounts,
      rawLocalTransactions,
      rawLocalBudgets,
      rawLocalRecurring,
      rawLocalCrypto,
      rawLocalStocks,
      rawLocalLoans,
      lastBalancesSet,
    ] = await Promise.all([
      db.accounts.toArray(),
      db.transactions.toArray(),
      db.budgets.toArray(),
      db.recurring.toArray(),
      db.cryptoHoldings.toArray(),
      db.stockHoldings.toArray(),
      db.loans.toArray(),
      db.settings.get(LAST_SYNCED_BALANCES_KEY),
    ]);

    const lastSyncedBalances: Record<string, number> =
      lastBalancesSet?.value && typeof lastBalancesSet.value === 'object'
        ? { ...lastBalancesSet.value }
        : {};

    const pullTable = async <T extends Record<string, any>>(
      tableName: SyncTableName
    ): Promise<T[]> => {
      const { data, error: pullErr } = await supabase.from(tableName).select('*');
      if (pullErr) throw new Error(`${tableName} pull: ${pullErr.message}`);
      return (data as T[] | null) ?? [];
    };

    // Pull accounts first so shared account balances reconcile delta-safely before pushing
    const remoteAccountsPre = await pullTable<any>('accounts');
    const remoteAccountMap = new Map<string, any>(
      remoteAccountsPre.map((raw) => [raw.id, raw])
    );

    const ownLocalAccounts = rawLocalAccounts
      .filter((a) => !isPartnerOwnedId(a.id, myUid) && (!a.ownerId || a.ownerId === myUid))
      .map((acc) => {
        const remoteId = toRemoteId(acc.id, myUid);
        const remote = remoteAccountMap.get(remoteId);
        if (!remote) return acc;

        const prevSynced = lastSyncedBalances[acc.id];
        if (prevSynced === undefined) {
          // Signing in on a second device with fresh ₱0 accounts should adopt cloud balance if non-zero
          return acc.balance === 0 && Number.isFinite(remote.balance)
            ? { ...acc, balance: remote.balance }
            : acc;
        }
        const localDelta = Math.round((acc.balance - prevSynced) * 100) / 100;
        const reconciled = Math.round((remote.balance + localDelta) * 100) / 100;
        return reconciled !== acc.balance ? { ...acc, balance: reconciled } : acc;
      });

    // Update any partner-owned Shared accounts whose balance changed locally since last sync
    for (const acc of rawLocalAccounts) {
      if (!isPartnerOwnedId(acc.id, myUid)) continue;
      const remote = remoteAccountMap.get(acc.id);
      if (!remote) continue;
      const prevSynced = lastSyncedBalances[acc.id];
      if (prevSynced === undefined) continue;
      const localDelta = Math.round((acc.balance - prevSynced) * 100) / 100;
      if (localDelta !== 0) {
        const reconciled = Math.round((remote.balance + localDelta) * 100) / 100;
        await supabase.from('accounts').update({ balance: reconciled }).eq('id', acc.id);
      }
    }

    const ownLocalTransactions = rawLocalTransactions.filter(
      (tx) => !isPartnerOwnedId(tx.id, myUid)
    );
    const ownLocalBudgets = rawLocalBudgets.filter((b) => !isPartnerOwnedId(b.id, myUid));
    const ownLocalRecurring = rawLocalRecurring.filter((r) => !isPartnerOwnedId(r.id, myUid));
    const ownLocalCrypto = rawLocalCrypto.filter((c) => !isPartnerOwnedId(c.id, myUid));
    const ownLocalStocks = rawLocalStocks.filter((s) => !isPartnerOwnedId(s.id, myUid));
    const ownLocalLoans = rawLocalLoans.filter((l) => !isPartnerOwnedId(l.id, myUid));

    const pushOwnTable = async (tableName: SyncTableName, rows: Record<string, any>[]) => {
      if (rows.length === 0) return;
      const { error: pushErr } = await supabase
        .from(tableName)
        .upsert(rows, { onConflict: 'id' });
      if (pushErr) throw new Error(`${tableName} sync: ${pushErr.message}`);
    };

    await Promise.all([
      pushOwnTable(
        'accounts',
        ownLocalAccounts.map((a) => sanitizeAccountForPush(a, myUid, myEmail || profile.userEmail))
      ),
      pushOwnTable(
        'transactions',
        ownLocalTransactions.map((tx) => sanitizeTransactionForPush(tx, myUid))
      ),
      pushOwnTable(
        'budgets',
        ownLocalBudgets.map((b) => sanitizeBudgetForPush(b, myUid))
      ),
      pushOwnTable(
        'recurring',
        ownLocalRecurring.map((r) => sanitizeRecurringForPush(r, myUid))
      ),
      pushOwnTable(
        'crypto_holdings',
        ownLocalCrypto.map((c) => sanitizeCryptoForPush(c, myUid))
      ),
      pushOwnTable(
        'stock_holdings',
        ownLocalStocks.map((s) => sanitizeStockForPush(s, myUid))
      ),
      pushOwnTable(
        'loans',
        ownLocalLoans.map((l) => sanitizeLoanForPush(l, myUid))
      ),
    ]);

    const [
      remoteAccountsRaw,
      remoteTransactionsRaw,
      remoteBudgetsRaw,
      remoteRecurringRaw,
      remoteCryptoRaw,
      remoteStocksRaw,
      remoteLoansRaw,
    ] = await Promise.all([
      pullTable<any>('accounts'),
      pullTable<any>('transactions'),
      pullTable<any>('budgets'),
      pullTable<any>('recurring'),
      pullTable<any>('crypto_holdings'),
      pullTable<any>('stock_holdings'),
      pullTable<any>('loans'),
    ]);

    const mappedAccounts: Account[] = [];
    const nextSyncedBalances: Record<string, number> = {};
    for (const raw of remoteAccountsRaw) {
      const isMine = !raw.owner_id || raw.owner_id === myUid;
      const base = stripUndefined(raw) as Account;
      base.ownerId = raw.owner_id || raw.ownerId || (isMine ? myUid : undefined);

      if (isMine) {
        base.id = toLocalId(raw.id, myUid);
        if (base.parentAccountId) {
          base.parentAccountId = toLocalId(base.parentAccountId, myUid);
        }
      }
      nextSyncedBalances[base.id] = base.balance;
      mappedAccounts.push(base);
    }

    await db.settings.put({ key: LAST_SYNCED_BALANCES_KEY, value: nextSyncedBalances });

    const mappedTransactions: Transaction[] = remoteTransactionsRaw.map((raw) => {
      const isMine = !raw.owner_id || raw.owner_id === myUid;
      const clean = stripUndefined(raw) as Transaction;
      clean.id = isMine ? toLocalId(raw.id, myUid) : raw.id;
      clean.sourceAccountId = toLocalId(raw.sourceAccountId, myUid);
      if (clean.targetAccountId) {
        clean.targetAccountId = toLocalId(clean.targetAccountId, myUid);
      }
      clean.tags = Array.isArray(raw.tags) ? raw.tags : undefined;
      return clean;
    });

    const mappedBudgets: Budget[] = remoteBudgetsRaw
      .filter((r) => !r.owner_id || r.owner_id === myUid)
      .map((r) => {
        const clean = stripUndefined(r) as Budget;
        clean.id = toLocalId(r.id, myUid);
        return clean;
      });

    const mappedRecurring: RecurringBill[] = remoteRecurringRaw
      .filter((r) => !r.owner_id || r.owner_id === myUid)
      .map((r) => {
        const clean = stripUndefined(r) as RecurringBill;
        clean.id = toLocalId(r.id, myUid);
        clean.accountId = toLocalId(r.accountId, myUid);
        return clean;
      });

    const mappedCrypto: CryptoHolding[] = remoteCryptoRaw
      .filter((r) => !r.owner_id || r.owner_id === myUid)
      .map((r) => {
        const clean = stripUndefined(r) as CryptoHolding;
        clean.id = toLocalId(r.id, myUid);
        return clean;
      });

    const mappedStocks: StockHolding[] = remoteStocksRaw
      .filter((r) => !r.owner_id || r.owner_id === myUid)
      .map((r) => {
        const clean = stripUndefined(r) as StockHolding;
        clean.id = toLocalId(r.id, myUid);
        return clean;
      });

    const mappedLoans: OlaLoan[] = remoteLoansRaw
      .filter((r) => !r.owner_id || r.owner_id === myUid)
      .map((r) => {
        const clean = stripUndefined(r) as OlaLoan;
        clean.id = toLocalId(r.id, myUid);
        clean.paymentAccountId = toLocalId(r.paymentAccountId, myUid);
        return clean;
      });

    const applyRemote = async <T>(table: Table<T>, rows: T[]) => {
      if (rows.length > 0) await table.bulkPut(rows);
    };

    // Merge pulled cloud state + prune stale partner-shared items that partner unshared or deleted
    const remoteIdsSet = {
      accounts: new Set(mappedAccounts.map((a) => a.id)),
      transactions: new Set(mappedTransactions.map((t) => t.id)),
    };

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
        // Remove partner-owned accounts/transactions that partner revoked/unshared or deleted
        const stalePartnerAccs = rawLocalAccounts
          .filter((a) => isPartnerOwnedId(a.id, myUid) && !remoteIdsSet.accounts.has(a.id))
          .map((a) => a.id);
        const stalePartnerTxs = rawLocalTransactions
          .filter((t) => isPartnerOwnedId(t.id, myUid) && !remoteIdsSet.transactions.has(t.id))
          .map((t) => t.id);

        if (stalePartnerAccs.length > 0) await db.accounts.bulkDelete(stalePartnerAccs);
        if (stalePartnerTxs.length > 0) await db.transactions.bulkDelete(stalePartnerTxs);

        await Promise.all([
          applyRemote(db.accounts, mappedAccounts),
          applyRemote(db.transactions, mappedTransactions),
          applyRemote(db.budgets, mappedBudgets),
          applyRemote(db.recurring, mappedRecurring),
          applyRemote(db.cryptoHoldings, mappedCrypto),
          applyRemote(db.stockHoldings, mappedStocks),
          applyRemote(db.loans, mappedLoans),
        ]);
      }
    );

    const syncedAt = new Date().toISOString();
    await db.settings.put({ key: 'last_supabase_sync', value: syncedAt });

    return {
      status: 'success',
      message: `Synced securely (${mappedAccounts.length} accounts, ${mappedTransactions.length} transactions).`,
      syncedAt,
    };
  } catch (err: any) {
    return {
      status: 'error',
      message:
        err?.message ||
        'Could not reach Supabase. Run the SQL Setup script in your Supabase SQL Editor first.',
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
      const [autoSyncSet, isDemoSet, creds] = await Promise.all([
        db.settings.get('auto_sync_enabled'),
        db.settings.get('is_demo_data'),
        resolveSupabaseCreds(),
      ]);
      if (!autoSyncSet?.value || isDemoSet?.value || !creds.url || !creds.anonKey) return;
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
