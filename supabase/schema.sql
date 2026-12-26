-- ============================================================================
-- stakd — Supabase Postgres Schema, Hardened RLS & Atomic Together Spaces RPC
-- Idempotent: safe to run multiple times in Supabase Dashboard -> SQL Editor.
-- ============================================================================

create extension if not exists pgcrypto;

-- 0. Shared Validation & CSPRNG Helpers --------------------------------------
create or replace function public.is_valid_iso_date(p_val text)
returns boolean
language plpgsql
immutable
as $$
declare
  v_y int;
  v_m int;
  v_d int;
  v_dt date;
begin
  if p_val is null or p_val !~ '^\d{4}-\d{2}-\d{2}$' then
    return false;
  end if;

  v_y := substring(p_val from 1 for 4)::int;
  v_m := substring(p_val from 6 for 2)::int;
  v_d := substring(p_val from 9 for 2)::int;

  if v_y < 1900 or v_y > 2200 or v_m < 1 or v_m > 12 or v_d < 1 or v_d > 31 then
    return false;
  end if;

  v_dt := make_date(v_y, v_m, v_d);
  return to_char(v_dt, 'YYYY-MM-DD') = p_val;
exception
  when datetime_field_overflow or invalid_datetime_format then
    return false;
end;
$$;

create or replace function public.generate_space_invite_code()
returns text
language plpgsql
volatile
set search_path = public, extensions
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea := gen_random_bytes(10);
  v_out text := '';
  v_i int;
  v_idx int;
begin
  for v_i in 0..9 loop
    v_idx := (get_byte(v_bytes, v_i) % 32) + 1;
    v_out := v_out || substr(v_alphabet, v_idx, 1);
  end loop;
  return v_out;
end;
$$;

revoke all on function public.generate_space_invite_code() from public;
grant execute on function public.generate_space_invite_code() to authenticated;

-- 1. Personal User Profiles ---------------------------------------------------
create table if not exists public.user_profiles (
  uid uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb
    constraint user_profiles_data_size_check
    check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 65536),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_profiles enable row level security;

drop policy if exists "user_profiles_select_own" on public.user_profiles;
create policy "user_profiles_select_own"
  on public.user_profiles for select
  to authenticated
  using (auth.uid() = uid);

drop policy if exists "user_profiles_insert_own" on public.user_profiles;
create policy "user_profiles_insert_own"
  on public.user_profiles for insert
  to authenticated
  with check (auth.uid() = uid);

drop policy if exists "user_profiles_update_own" on public.user_profiles;
create policy "user_profiles_update_own"
  on public.user_profiles for update
  to authenticated
  using (auth.uid() = uid)
  with check (auth.uid() = uid);

drop policy if exists "user_profiles_delete_own" on public.user_profiles;
create policy "user_profiles_delete_own"
  on public.user_profiles for delete
  to authenticated
  using (auth.uid() = uid);

-- 2. Personal Finance Records (15 collections) --------------------------------
create table if not exists public.user_records (
  owner_id uuid not null references auth.users(id) on delete cascade,
  collection text not null constraint user_records_collection_check check (
    collection in (
      'accounts',
      'pockets',
      'categoryGroups',
      'budgetCategories',
      'transactions',
      'recurringItems',
      'goals',
      'holdings',
      'snapshots',
      'savingsTargets',
      'creditCards',
      'loans',
      'receivables',
      'insurancePolicies',
      'forexPositions'
    )
  ),
  id text not null check (id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id, collection, id)
);

create or replace function public.validate_financial_record_data()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_type text;
  v_amount numeric;
  v_max_amount numeric;
  v_is_adj boolean;
  v_num numeric;
  v_date text;
  v_opt_key text;
begin
  if new.data is null or jsonb_typeof(new.data) <> 'object' then
    raise exception 'Record data must be a JSON object';
  end if;

  if pg_column_size(new.data) > 32768 then
    raise exception 'Record payload exceeds maximum size (32 KB)';
  end if;

  if new.collection = 'transactions' then
    v_type := new.data->>'type';
    if v_type is null or v_type not in ('income', 'expense', 'transfer') then
      raise exception 'Invalid transaction type';
    end if;

    if not (new.data ? 'amount') or jsonb_typeof(new.data->'amount') <> 'number' then
      raise exception 'Transaction amount must be a number';
    end if;

    v_is_adj := (
      jsonb_typeof(new.data->'isBalanceAdjustment') = 'boolean'
      and (new.data->>'isBalanceAdjustment')::boolean
    ) or (
      jsonb_typeof(new.data->'isReconciliation') = 'boolean'
      and (new.data->>'isReconciliation')::boolean
    );
    v_max_amount := case when v_is_adj then 2000000000000::numeric else 100000000::numeric end;

    begin
      v_amount := (new.data->>'amount')::numeric;
    exception when others then
      raise exception 'Transaction amount must be a finite number';
    end;

    if v_amount is null or v_amount <= 0 or v_amount > v_max_amount then
      raise exception 'Transaction amount out of allowed range';
    end if;

    foreach v_opt_key in array array['fee', 'transferFee', 'cashback', 'toAmount'] loop
      if (new.data ? v_opt_key) and jsonb_typeof(new.data->v_opt_key) <> 'null' then
        if jsonb_typeof(new.data->v_opt_key) <> 'number' then
          raise exception 'Transaction field % must be a number', v_opt_key;
        end if;
        begin
          v_num := (new.data->>v_opt_key)::numeric;
        exception when others then
          raise exception 'Transaction field % must be finite', v_opt_key;
        end;
        if v_num < 0 or v_num > 100000000::numeric then
          raise exception 'Transaction field % out of allowed range', v_opt_key;
        end if;
      end if;
    end loop;

    if (new.data ? 'fxRateAtTx') and jsonb_typeof(new.data->'fxRateAtTx') <> 'null' then
      if jsonb_typeof(new.data->'fxRateAtTx') <> 'number' then
        raise exception 'fxRateAtTx must be a number';
      end if;
      begin
        v_num := (new.data->>'fxRateAtTx')::numeric;
      exception when others then
        raise exception 'fxRateAtTx must be finite';
      end;
      if v_num <= 0 or v_num > 10000000::numeric then
        raise exception 'fxRateAtTx out of allowed range';
      end if;
    end if;

    if (new.data ? 'baseAmountSnapshot') and jsonb_typeof(new.data->'baseAmountSnapshot') <> 'null' then
      if jsonb_typeof(new.data->'baseAmountSnapshot') <> 'number' then
        raise exception 'baseAmountSnapshot must be a number';
      end if;
      begin
        v_num := (new.data->>'baseAmountSnapshot')::numeric;
      exception when others then
        raise exception 'baseAmountSnapshot must be finite';
      end;
      if v_num < 0 or v_num > 2000000000000::numeric then
        raise exception 'baseAmountSnapshot out of allowed range';
      end if;
    end if;

    if not (new.data ? 'date') or jsonb_typeof(new.data->'date') <> 'string' then
      raise exception 'Transaction date must be a YYYY-MM-DD string';
    end if;
    v_date := new.data->>'date';
    if not public.is_valid_iso_date(v_date) then
      raise exception 'Transaction date is not a valid calendar date';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_user_records_data on public.user_records;
create trigger trg_validate_user_records_data
  before insert or update on public.user_records
  for each row
  execute function public.validate_financial_record_data();

create index if not exists idx_user_records_owner_collection
  on public.user_records (owner_id, collection);

alter table public.user_records enable row level security;

drop policy if exists "user_records_select_own" on public.user_records;
create policy "user_records_select_own"
  on public.user_records for select
  to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "user_records_insert_own" on public.user_records;
create policy "user_records_insert_own"
  on public.user_records for insert
  to authenticated
  with check (auth.uid() = owner_id);

drop policy if exists "user_records_update_own" on public.user_records;
create policy "user_records_update_own"
  on public.user_records for update
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "user_records_delete_own" on public.user_records;
create policy "user_records_delete_own"
  on public.user_records for delete
  to authenticated
  using (auth.uid() = owner_id);

-- 3. Shared "Together" Spaces -------------------------------------------------
create table if not exists public.spaces (
  id text primary key check (id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  name text not null check (char_length(name) between 1 and 80),
  created_by uuid not null references auth.users(id) on delete cascade,
  member_ids uuid[] not null check (coalesce(array_length(member_ids, 1), 0) between 1 and 20),
  member_names jsonb not null default '{}'::jsonb,
  member_roles jsonb not null default '{}'::jsonb,
  primary_currency text not null default 'PHP',
  invite_code text not null,
  invite_expires_at timestamptz,
  invite_revoked boolean not null default false,
  status text not null default 'active' check (status in ('pending', 'active')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.spaces add column if not exists invite_expires_at timestamptz;
alter table public.spaces add column if not exists invite_revoked boolean not null default false;

create index if not exists idx_spaces_member_ids
  on public.spaces using gin (member_ids);

alter table public.spaces enable row level security;

drop policy if exists "spaces_select_member" on public.spaces;
create policy "spaces_select_member"
  on public.spaces for select
  to authenticated
  using (auth.uid() = any(member_ids));

drop policy if exists "spaces_insert_creator" on public.spaces;
create policy "spaces_insert_creator"
  on public.spaces for insert
  to authenticated
  with check (
    auth.uid() = created_by
    and member_ids = array[auth.uid()]
  );

drop policy if exists "spaces_update_member" on public.spaces;
create policy "spaces_update_member"
  on public.spaces for update
  to authenticated
  using (auth.uid() = any(member_ids))
  with check (auth.uid() is not null);

drop policy if exists "spaces_delete_creator_only_member" on public.spaces;
create policy "spaces_delete_creator_only_member"
  on public.spaces for delete
  to authenticated
  using (
    auth.uid() = created_by
    and coalesce(array_length(member_ids, 1), 0) = 1
  );

create or replace function public.guard_spaces_insert()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is not null then
    new.member_roles := jsonb_build_object(v_uid::text, 'owner');
  end if;

  if new.invite_code is null or length(trim(new.invite_code)) < 8 then
    new.invite_code := public.generate_space_invite_code();
  else
    new.invite_code := upper(trim(new.invite_code));
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_spaces_insert on public.spaces;
create trigger trg_guard_spaces_insert
  before insert on public.spaces
  for each row
  execute function public.guard_spaces_insert();

create or replace function public.guard_spaces_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_jwt_role text;
  v_claims_raw text;
  v_is_owner boolean;
  v_expected_remaining uuid[];
begin
  -- Bypass guard only for trusted SECURITY DEFINER RPC calls
  if current_setting('stakd.joining_space', true) = '1' then
    new.updated_at := now();
    return new;
  end if;

  -- Bypass guard for trusted Supabase service_role callers (e.g. delete-account Edge Function)
  v_jwt_role := nullif(current_setting('request.jwt.claim.role', true), '');
  if v_jwt_role is null then
    v_claims_raw := nullif(current_setting('request.jwt.claims', true), '');
    if v_claims_raw is not null then
      begin
        v_jwt_role := nullif(v_claims_raw::jsonb->>'role', '');
      exception when others then
        v_jwt_role := null;
      end;
    end if;
  end if;
  if v_jwt_role is null then
    begin
      v_jwt_role := nullif(auth.role(), '');
    exception when others then
      v_jwt_role := null;
    end;
  end if;

  if v_jwt_role = 'service_role' then
    new.updated_at := now();
    return new;
  end if;

  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if new.id <> old.id
    or new.created_by <> old.created_by
    or new.invite_code <> old.invite_code
    or new.invite_expires_at is distinct from old.invite_expires_at
    or new.invite_revoked <> old.invite_revoked then
    raise exception 'Immutable space metadata cannot be changed';
  end if;

  if not (v_uid = any(old.member_ids)) then
    raise exception 'Only space members may update this space';
  end if;

  v_is_owner := (
    v_uid = old.created_by
    or coalesce(old.member_roles->>v_uid::text, '') = 'owner'
  );

  -- Action A: Member updates allowed space metadata without changing membership/roles
  if new.member_ids = old.member_ids and new.member_roles = old.member_roles then
    if new.status <> old.status then
      raise exception 'Space status cannot be modified directly';
    end if;

    if not v_is_owner then
      if new.name <> old.name or new.primary_currency <> old.primary_currency then
        raise exception 'Only the space owner can rename or change space settings';
      end if;
      if (coalesce(new.member_names, '{}'::jsonb) - v_uid::text)
        <> (coalesce(old.member_names, '{}'::jsonb) - v_uid::text) then
        raise exception 'Members may only update their own display name';
      end if;
    end if;

    new.updated_at := now();
    return new;
  end if;

  -- Action B: Non-creator member leaves the space (removes only themselves and nothing else)
  v_expected_remaining := array_remove(old.member_ids, v_uid);
  if old.created_by <> v_uid
    and (v_uid = any(old.member_ids))
    and not (v_uid = any(new.member_ids))
    and new.member_ids = v_expected_remaining
    and coalesce(new.member_roles, '{}'::jsonb) = (coalesce(old.member_roles, '{}'::jsonb) - v_uid::text)
    and coalesce(new.member_names, '{}'::jsonb) = (coalesce(old.member_names, '{}'::jsonb) - v_uid::text)
    and new.name = old.name
    and new.primary_currency = old.primary_currency
    and new.status = old.status then
    new.updated_at := now();
    return new;
  end if;

  raise exception 'Invalid space membership mutation';
end;
$$;

drop trigger if exists trg_guard_spaces_update on public.spaces;
create trigger trg_guard_spaces_update
  before update on public.spaces
  for each row
  execute function public.guard_spaces_update();

-- 4. Shared Space Records (accounts, transactions, recurringItems, goals) -----
create table if not exists public.space_records (
  space_id text not null references public.spaces(id) on delete cascade,
  collection text not null check (
    collection in ('accounts', 'transactions', 'recurringItems', 'goals')
  ),
  id text not null check (id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  owner_id uuid not null references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (space_id, collection, id)
);

create index if not exists idx_space_records_space_collection
  on public.space_records (space_id, collection);

create or replace function public.is_space_member(p_space_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.spaces s
    where s.id = p_space_id
      and auth.uid() = any(s.member_ids)
  );
$$;

alter table public.space_records enable row level security;

drop policy if exists "space_records_select_member" on public.space_records;
create policy "space_records_select_member"
  on public.space_records for select
  to authenticated
  using (public.is_space_member(space_id));

drop policy if exists "space_records_insert_member_owner" on public.space_records;
create policy "space_records_insert_member_owner"
  on public.space_records for insert
  to authenticated
  with check (
    public.is_space_member(space_id)
    and auth.uid() = owner_id
  );

drop policy if exists "space_records_update_member" on public.space_records;
create policy "space_records_update_member"
  on public.space_records for update
  to authenticated
  using (
    public.is_space_member(space_id)
    and (auth.uid() = owner_id or collection in ('recurringItems', 'goals'))
  )
  with check (
    public.is_space_member(space_id)
    and (auth.uid() = owner_id or collection in ('recurringItems', 'goals'))
  );

drop policy if exists "space_records_delete_owner" on public.space_records;
create policy "space_records_delete_owner"
  on public.space_records for delete
  to authenticated
  using (
    public.is_space_member(space_id)
    and auth.uid() = owner_id
  );

create or replace function public.guard_space_records_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_allowed jsonb;
  v_next_due text;
  v_last_paid text;
  v_status text;
  v_num numeric;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if new.space_id <> old.space_id
    or new.collection <> old.collection
    or new.id <> old.id
    or new.owner_id <> old.owner_id then
    raise exception 'Immutable record key fields cannot be changed';
  end if;

  if v_uid = old.owner_id then
    new.updated_at := now();
    return new;
  end if;

  -- Non-owner space members may only mark recurring items paid or update goal progress
  if old.collection = 'recurringItems' then
    v_allowed := old.data;

    if (new.data ? 'nextDueDate') and (new.data->'nextDueDate' is distinct from old.data->'nextDueDate') then
      if jsonb_typeof(new.data->'nextDueDate') <> 'string'
        or not public.is_valid_iso_date(new.data->>'nextDueDate') then
        raise exception 'Invalid nextDueDate';
      end if;
      v_next_due := new.data->>'nextDueDate';
      v_allowed := v_allowed || jsonb_build_object('nextDueDate', v_next_due);
    end if;

    if (new.data ? 'lastPaidDate') and (new.data->'lastPaidDate' is distinct from old.data->'lastPaidDate') then
      if jsonb_typeof(new.data->'lastPaidDate') = 'null' or coalesce(new.data->>'lastPaidDate', '') = '' then
        v_allowed := v_allowed || jsonb_build_object('lastPaidDate', new.data->'lastPaidDate');
      else
        if jsonb_typeof(new.data->'lastPaidDate') <> 'string'
          or not public.is_valid_iso_date(new.data->>'lastPaidDate') then
          raise exception 'Invalid lastPaidDate';
        end if;
        v_last_paid := new.data->>'lastPaidDate';
        v_allowed := v_allowed || jsonb_build_object('lastPaidDate', v_last_paid);
      end if;
    end if;

    if (new.data ? 'completedPayments') and (new.data->'completedPayments' is distinct from old.data->'completedPayments') then
      if jsonb_typeof(new.data->'completedPayments') <> 'number' then
        raise exception 'Invalid completedPayments';
      end if;
      v_num := (new.data->>'completedPayments')::numeric;
      if v_num < 0 or v_num > 100000 then
        raise exception 'completedPayments out of allowed range';
      end if;
      v_allowed := v_allowed || jsonb_build_object('completedPayments', new.data->'completedPayments');
    end if;

    if (new.data ? 'completedTotalAmount') and (new.data->'completedTotalAmount' is distinct from old.data->'completedTotalAmount') then
      if jsonb_typeof(new.data->'completedTotalAmount') <> 'number' then
        raise exception 'Invalid completedTotalAmount';
      end if;
      v_num := (new.data->>'completedTotalAmount')::numeric;
      if v_num < 0 or v_num > 100000000000::numeric then
        raise exception 'completedTotalAmount out of allowed range';
      end if;
      v_allowed := v_allowed || jsonb_build_object('completedTotalAmount', new.data->'completedTotalAmount');
    end if;

    if (new.data ? 'status') and (new.data->'status' is distinct from old.data->'status') then
      v_status := new.data->>'status';
      if jsonb_typeof(new.data->'status') <> 'string'
        or v_status not in ('active', 'paused', 'completed') then
        raise exception 'Invalid recurring status';
      end if;
      v_allowed := v_allowed || jsonb_build_object('status', v_status);
    end if;

    if (new.data ? 'updatedAt') and jsonb_typeof(new.data->'updatedAt') = 'string' then
      v_allowed := v_allowed || jsonb_build_object('updatedAt', new.data->'updatedAt');
    end if;

    new.data := v_allowed;
    new.updated_at := now();
    return new;
  elsif old.collection = 'goals' then
    v_allowed := old.data;

    if (new.data ? 'currentAmount') and (new.data->'currentAmount' is distinct from old.data->'currentAmount') then
      if jsonb_typeof(new.data->'currentAmount') <> 'number' then
        raise exception 'Goal currentAmount must be a number';
      end if;
      v_num := (new.data->>'currentAmount')::numeric;
      if v_num < 0 or v_num > 1000000000000::numeric then
        raise exception 'Goal currentAmount out of allowed range';
      end if;
      v_allowed := v_allowed || jsonb_build_object('currentAmount', new.data->'currentAmount');
    end if;

    if (new.data ? 'status') and (new.data->'status' is distinct from old.data->'status') then
      v_status := new.data->>'status';
      if jsonb_typeof(new.data->'status') <> 'string'
        or v_status not in ('active', 'completed', 'archived') then
        raise exception 'Invalid goal status';
      end if;
      v_allowed := v_allowed || jsonb_build_object('status', v_status);
    end if;

    if (new.data ? 'updatedAt') and jsonb_typeof(new.data->'updatedAt') = 'string' then
      v_allowed := v_allowed || jsonb_build_object('updatedAt', new.data->'updatedAt');
    end if;

    new.data := v_allowed;
    new.updated_at := now();
    return new;
  end if;

  raise exception 'Only the record owner can modify this shared item';
end;
$$;

drop trigger if exists trg_validate_space_records_data on public.space_records;
create trigger trg_validate_space_records_data
  before insert or update on public.space_records
  for each row
  execute function public.validate_financial_record_data();

drop trigger if exists trg_guard_space_records_update on public.space_records;
create trigger trg_guard_space_records_update
  before update on public.space_records
  for each row
  execute function public.guard_space_records_update();

-- 5. Atomic Join Space RPC (rate-limited, prevents invite scraping) ----------
create table if not exists public.space_join_attempts (
  user_id uuid not null references auth.users(id) on delete cascade,
  space_id text not null,
  failed_attempts integer not null default 0,
  window_started_at timestamptz not null default now(),
  locked_until timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, space_id)
);

alter table public.space_join_attempts enable row level security;
revoke all on public.space_join_attempts from anon, authenticated, public;

create or replace function public.record_failed_space_join(
  p_uid uuid,
  p_space_id text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.space_join_attempts%rowtype;
  v_next_count int;
  v_locked timestamptz;
begin
  select * into v_row
  from public.space_join_attempts
  where user_id = p_uid and space_id = p_space_id
  for update;

  if not found or v_row.window_started_at < now() - interval '15 minutes' then
    insert into public.space_join_attempts (user_id, space_id, failed_attempts, window_started_at, locked_until, updated_at)
    values (p_uid, p_space_id, 1, now(), null, now())
    on conflict (user_id, space_id) do update
      set failed_attempts = 1,
          window_started_at = now(),
          locked_until = null,
          updated_at = now();
    return;
  end if;

  v_next_count := v_row.failed_attempts + 1;
  v_locked := case when v_next_count >= 5 then now() + interval '15 minutes' else null end;

  update public.space_join_attempts
  set failed_attempts = v_next_count,
      locked_until = coalesce(v_locked, locked_until),
      updated_at = now()
  where user_id = p_uid and space_id = p_space_id;
end;
$$;

revoke all on function public.record_failed_space_join(uuid, text) from public, anon, authenticated;

create or replace function public.join_together_space(
  p_space_id text,
  p_invite_code text,
  p_member_name text default 'Member'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_space public.spaces%rowtype;
  v_clean_space_id text := trim(coalesce(p_space_id, ''));
  v_clean_code text := upper(trim(coalesce(p_invite_code, '')));
  v_clean_name text := left(coalesce(nullif(trim(p_member_name), ''), 'Member'), 100);
  v_profile jsonb;
  v_existing_joined_json jsonb;
  v_joined text[];
  v_new_joined jsonb;
  v_locked_until timestamptz;
  v_global_failures int;
  v_generic_error constant text := 'This invite link is invalid, expired, or no longer available.';
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Please sign in first.');
  end if;

  if v_clean_space_id = '' or v_clean_space_id !~ '^[a-zA-Z0-9_-]{1,128}$' then
    return jsonb_build_object('ok', false, 'error', 'Enter a valid Space ID.');
  end if;

  if length(v_clean_code) < 6 or length(v_clean_code) > 32 then
    return jsonb_build_object('ok', false, 'error', 'Enter a valid invite code.');
  end if;

  select locked_until into v_locked_until
  from public.space_join_attempts
  where user_id = v_uid and space_id = v_clean_space_id;

  if v_locked_until is not null and v_locked_until > now() then
    return jsonb_build_object(
      'ok', false,
      'error', 'Too many invalid invite attempts. Please wait 15 minutes and try again.'
    );
  end if;

  select coalesce(sum(failed_attempts), 0) into v_global_failures
  from public.space_join_attempts
  where user_id = v_uid
    and window_started_at >= now() - interval '15 minutes';

  if v_global_failures >= 15 then
    return jsonb_build_object(
      'ok', false,
      'error', 'Too many invalid invite attempts. Please wait 15 minutes and try again.'
    );
  end if;

  select * into v_space
  from public.spaces
  where id = v_clean_space_id
  for update;

  if not found then
    perform public.record_failed_space_join(v_uid, v_clean_space_id);
    return jsonb_build_object('ok', false, 'error', v_generic_error);
  end if;

  select data into v_profile
  from public.user_profiles
  where uid = v_uid
  for update;

  v_profile := coalesce(v_profile, '{}'::jsonb);
  v_existing_joined_json := case
    when jsonb_typeof(v_profile->'joinedSpaceIds') = 'array' then v_profile->'joinedSpaceIds'
    else '[]'::jsonb
  end;

  select coalesce(array_agg(elem), array[]::text[])
  into v_joined
  from (
    select distinct elem
    from (
      select jsonb_array_elements_text(v_existing_joined_json) as elem
      union all
      select v_clean_space_id
    ) combined
    where elem <> ''
    limit 10
  ) sub;

  v_new_joined := to_jsonb(v_joined);

  if v_uid = any(v_space.member_ids) then
    delete from public.space_join_attempts where user_id = v_uid and space_id = v_clean_space_id;

    insert into public.user_profiles (uid, data)
    values (
      v_uid,
      v_profile || jsonb_build_object(
        'joinedSpaceIds', v_new_joined,
        'activeSpaceId', v_clean_space_id,
        'togetherSpaceId', v_clean_space_id
      )
    )
    on conflict (uid) do update
      set data = public.user_profiles.data || jsonb_build_object(
        'joinedSpaceIds', v_new_joined,
        'activeSpaceId', v_clean_space_id,
        'togetherSpaceId', v_clean_space_id
      ),
      updated_at = now();

    return jsonb_build_object('ok', true);
  end if;

  if v_space.invite_revoked
    or coalesce(trim(v_space.invite_code), '') = ''
    or (v_space.invite_expires_at is not null and v_space.invite_expires_at <= now())
    or upper(v_space.invite_code) <> v_clean_code then
    perform public.record_failed_space_join(v_uid, v_clean_space_id);
    return jsonb_build_object('ok', false, 'error', v_generic_error);
  end if;

  if coalesce(array_length(v_space.member_ids, 1), 0) >= 20 then
    return jsonb_build_object('ok', false, 'error', 'This space has reached the 20-member limit.');
  end if;

  if jsonb_array_length(v_existing_joined_json) >= 10 then
    return jsonb_build_object('ok', false, 'error', 'You can join up to 10 shared spaces.');
  end if;

  delete from public.space_join_attempts where user_id = v_uid and space_id = v_clean_space_id;

  perform set_config('stakd.joining_space', '1', true);

  update public.spaces
  set
    member_ids = array_append(member_ids, v_uid),
    member_names = coalesce(member_names, '{}'::jsonb) || jsonb_build_object(v_uid::text, v_clean_name),
    member_roles = coalesce(member_roles, jsonb_build_object(created_by::text, 'owner')) || jsonb_build_object(v_uid::text, 'member'),
    status = 'active',
    updated_at = now()
  where id = v_clean_space_id;

  insert into public.user_profiles (uid, data)
  values (
    v_uid,
    v_profile || jsonb_build_object(
      'joinedSpaceIds', v_new_joined,
      'activeSpaceId', v_clean_space_id,
      'togetherSpaceId', v_clean_space_id
    )
  )
  on conflict (uid) do update
    set data = public.user_profiles.data || jsonb_build_object(
      'joinedSpaceIds', v_new_joined,
      'activeSpaceId', v_clean_space_id,
      'togetherSpaceId', v_clean_space_id
    ),
    updated_at = now();

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.join_together_space(text, text, text) from public;
grant execute on function public.join_together_space(text, text, text) to authenticated;

-- 5b. Manage Space Invite RPC (owner regenerate with expiry or revoke) --------
create or replace function public.manage_space_invite(
  p_space_id text,
  p_action text,
  p_new_code text default null,
  p_expires_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_space public.spaces%rowtype;
  v_clean_code text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Please sign in first.');
  end if;

  select * into v_space
  from public.spaces
  where id = trim(coalesce(p_space_id, ''))
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Shared space not found.');
  end if;

  if v_space.created_by <> v_uid
    and coalesce(v_space.member_roles->>v_uid::text, '') <> 'owner' then
    return jsonb_build_object('ok', false, 'error', 'Only the space owner can manage invite links.');
  end if;

  perform set_config('stakd.joining_space', '1', true);

  if p_action = 'revoke' then
    update public.spaces
    set
      invite_code = '',
      invite_expires_at = null,
      invite_revoked = true,
      updated_at = now()
    where id = v_space.id;

    return jsonb_build_object(
      'ok', true,
      'inviteCode', '',
      'inviteExpiresAt', null,
      'inviteRevoked', true
    );
  elsif p_action = 'regenerate' then
    v_clean_code := public.generate_space_invite_code();

    update public.spaces
    set
      invite_code = v_clean_code,
      invite_expires_at = p_expires_at,
      invite_revoked = false,
      updated_at = now()
    where id = v_space.id;

    return jsonb_build_object(
      'ok', true,
      'inviteCode', v_clean_code,
      'inviteExpiresAt', p_expires_at,
      'inviteRevoked', false
    );
  end if;

  return jsonb_build_object('ok', false, 'error', 'Unknown invite action.');
end;
$$;

revoke all on function public.manage_space_invite(text, text, text, timestamptz) from public;
grant execute on function public.manage_space_invite(text, text, text, timestamptz) to authenticated;

-- 5c. Delete Account RPC (Danger Zone permanent cleanup) ----------------------
create or replace function public.delete_my_account()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Authentication required.');
  end if;

  perform set_config('stakd.joining_space', '1', true);

  -- Remove user from multi-member spaces (preserving other members' space)
  update public.spaces
  set
    member_ids = array_remove(member_ids, v_uid),
    member_names = coalesce(member_names, '{}'::jsonb) - v_uid::text,
    member_roles = coalesce(member_roles, '{}'::jsonb) - v_uid::text,
    updated_at = now()
  where v_uid = any(member_ids)
    and created_by <> v_uid;

  -- Delete spaces created by this user (cascades space_records)
  delete from public.spaces where created_by = v_uid;

  -- Delete all user-owned records and profile
  delete from public.user_records where owner_id = v_uid;
  delete from public.user_profiles where uid = v_uid;

  -- Permanently delete the auth user (cascades any remaining linked rows)
  delete from auth.users where id = v_uid;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;

-- 6. Supabase Realtime Publication --------------------------------------------
do $$
declare
  v_table text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach v_table in array array['user_profiles', 'user_records', 'spaces', 'space_records'] loop
      if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = v_table
      ) then
        execute format('alter publication supabase_realtime add table public.%I', v_table);
      end if;
    end loop;
  end if;
end;
$$;

-- 7. Explicit Table & Schema Privileges (works even with auto-grant off) ----
grant usage on schema public to authenticated;
revoke all on public.user_profiles, public.user_records, public.spaces, public.space_records from anon, public;
grant select, insert, update, delete on public.user_profiles, public.user_records, public.spaces, public.space_records to authenticated;

-- 8. JSONB Document Field Contract (no SQL column migration required) ---------
-- All application attributes below are stored inside existing `data jsonb`
-- columns (`user_profiles.data`, `user_records.data`, `space_records.data`):
--   user_profiles.data:
--     - paydaySchedule?: { preset: '15_30' | '1_15' | 'monthly', dayOfMonth?: number }
--     - enabledModules?: ('investments' | 'credit_cards' | 'loans' | 'insurance' | 'forex')[]
--     - disabledModules?: ('investments' | 'credit_cards' | 'loans' | 'insurance' | 'forex')[]
--   accounts (`user_records` / `space_records` data):
--     - liquidityTier?: 'liquid' | 'marketable' | 'locked' | null
--   holdings (`user_records` data):
--     - liquidityTier?: 'liquid' | 'marketable' | 'locked' | null
--   transactions (`user_records` / `space_records` data):
--     - isReconciliation?: boolean   -- excluded from cashflow & budget sums
--     - fee?: number                 -- separate expense surcharge (ATM/platform/FX)
