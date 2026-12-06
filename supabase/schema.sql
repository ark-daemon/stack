-- ============================================================================
-- stakd — Supabase Postgres Schema, Hardened RLS & Atomic Together Spaces RPC
-- Idempotent: safe to run multiple times in Supabase Dashboard -> SQL Editor.
-- ============================================================================

-- 1. Personal User Profiles ---------------------------------------------------
create table if not exists public.user_profiles (
  uid uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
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

-- 2. Personal Finance Records (14 collections) --------------------------------
create table if not exists public.user_records (
  owner_id uuid not null references auth.users(id) on delete cascade,
  collection text not null check (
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

create or replace function public.guard_spaces_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_expected_remaining uuid[];
begin
  -- Bypass guard for trusted SECURITY DEFINER RPC calls where auth.uid() may still be present
  if current_setting('stakd.joining_space', true) = '1' then
    new.updated_at := now();
    return new;
  end if;

  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if new.id <> old.id or new.created_by <> old.created_by or new.invite_code <> old.invite_code then
    raise exception 'Immutable space metadata cannot be changed';
  end if;

  if not (v_uid = any(old.member_ids)) then
    raise exception 'Only space members may update this space';
  end if;

  -- Action A: Member updates space name or member display names without changing membership
  if new.member_ids = old.member_ids and new.member_roles = old.member_roles then
    new.updated_at := now();
    return new;
  end if;

  -- Action B: Non-creator member leaves the space (removes only themselves)
  v_expected_remaining := array_remove(old.member_ids, v_uid);
  if old.created_by <> v_uid
    and (v_uid = any(old.member_ids))
    and not (v_uid = any(new.member_ids))
    and new.member_ids = v_expected_remaining then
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
    v_allowed := old.data
      || jsonb_build_object(
        'nextDueDate', coalesce(new.data->'nextDueDate', old.data->'nextDueDate'),
        'lastPaidDate', coalesce(new.data->'lastPaidDate', old.data->'lastPaidDate'),
        'updatedAt', coalesce(new.data->'updatedAt', old.data->'updatedAt')
      );
    new.data := v_allowed;
    new.updated_at := now();
    return new;
  elsif old.collection = 'goals' then
    v_allowed := old.data
      || jsonb_build_object(
        'currentAmount', coalesce(new.data->'currentAmount', old.data->'currentAmount'),
        'status', coalesce(new.data->'status', old.data->'status'),
        'updatedAt', coalesce(new.data->'updatedAt', old.data->'updatedAt')
      );
    new.data := v_allowed;
    new.updated_at := now();
    return new;
  end if;

  raise exception 'Only the record owner can modify this shared item';
end;
$$;

drop trigger if exists trg_guard_space_records_update on public.space_records;
create trigger trg_guard_space_records_update
  before update on public.space_records
  for each row
  execute function public.guard_space_records_update();

-- 5. Atomic Join Space RPC (prevents scraping invite codes via SELECT) --------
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
  v_joined text[];
  v_new_joined jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Please sign in first.');
  end if;

  if v_clean_space_id = '' or v_clean_space_id !~ '^[a-zA-Z0-9_-]{1,128}$' then
    return jsonb_build_object('ok', false, 'error', 'Enter a valid Space ID.');
  end if;

  if length(v_clean_code) < 6 then
    return jsonb_build_object('ok', false, 'error', 'Enter the 6-character invite code.');
  end if;

  select * into v_space
  from public.spaces
  where id = v_clean_space_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Invite not found or space was closed.');
  end if;

  select data into v_profile
  from public.user_profiles
  where uid = v_uid
  for update;

  v_profile := coalesce(v_profile, '{}'::jsonb);
  select coalesce(array_agg(elem), array[]::text[])
  into v_joined
  from (
    select distinct elem
    from (
      select jsonb_array_elements_text(coalesce(v_profile->'joinedSpaceIds', '[]'::jsonb)) as elem
      union all
      select v_clean_space_id
    ) combined
    where elem <> ''
    limit 10
  ) sub;

  v_new_joined := to_jsonb(v_joined);

  if v_uid = any(v_space.member_ids) then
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

  if coalesce(array_length(v_space.member_ids, 1), 0) >= 20 then
    return jsonb_build_object('ok', false, 'error', 'This space has reached the 20-member limit.');
  end if;

  if jsonb_array_length(coalesce(v_profile->'joinedSpaceIds', '[]'::jsonb)) >= 10 then
    return jsonb_build_object('ok', false, 'error', 'You can join up to 10 shared spaces.');
  end if;

  if v_space.invite_revoked
    or coalesce(trim(v_space.invite_code), '') = ''
    or (v_space.invite_expires_at is not null and v_space.invite_expires_at <= now()) then
    return jsonb_build_object(
      'ok', false,
      'error', 'This invite link has expired or was revoked. Ask the space owner for a new one.'
    );
  end if;

  if upper(v_space.invite_code) <> v_clean_code then
    return jsonb_build_object(
      'ok', false,
      'error', 'This invite link has expired or was revoked. Ask the space owner for a new one.'
    );
  end if;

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
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_space public.spaces%rowtype;
  v_clean_code text := upper(trim(coalesce(p_new_code, '')));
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
    if length(v_clean_code) < 6 or length(v_clean_code) > 12 then
      v_clean_code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    end if;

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
