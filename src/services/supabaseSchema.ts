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
