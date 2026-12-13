-- ============================================================================
-- stakd — Security Hardening Migration (Pre-Launch Audit Pass)
-- Idempotent forward migration: safe to apply via `supabase db push` or SQL Editor.
-- Covers audit findings:
--   #2  Shared-space role escalation & invite tampering in guard_spaces_update()
--   #3  Server-side JSONB validation on user_records / space_records & non-owner edits
--   #4  CSPRNG 10-char invite codes + brute-force throttling on join_together_space()
--   #5  Web Push endpoint HTTPS/hostname allowlist + per-user device cap
--   #10 Schema alignment (receivables collection, push_subscriptions unique key & grants)
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Validation & CSPRNG Helper Functions ------------------------------------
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

create or replace function public.is_valid_push_endpoint(p_url text)
returns boolean
language plpgsql
immutable
as $$
declare
  v_host text;
begin
  if p_url is null
    or length(p_url) < 16
    or length(p_url) > 2048
    or p_url !~ '^https://[^/\s]+(/[^\s]*)?$'
    or p_url ~ '[[:cntrl:]]' then
    return false;
  end if;

  v_host := lower((regexp_match(p_url, '^https://([^/?#:]+)(?::\d+)?(?:/|$)'))[1]);
  if v_host is null or v_host = '' then
    return false;
  end if;

  return v_host in (
    'fcm.googleapis.com',
    'android.googleapis.com',
    'updates.push.services.mozilla.com',
    'web.push.apple.com'
  )
  or v_host like '%.push.apple.com'
  or v_host like '%.push.services.mozilla.com'
  or v_host like '%.notify.windows.com'
  or v_host like '%.push.opera.com';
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

-- 2. User Profiles Payload Cap & User Records Collection Alignment (#10) -----
alter table public.user_profiles
  drop constraint if exists user_profiles_data_size_check;
alter table public.user_profiles
  add constraint user_profiles_data_size_check
  check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 65536);

do $$
declare
  v_con record;
begin
  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.user_records'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%collection%'
  loop
    execute format('alter table public.user_records drop constraint %I', v_con.conname);
  end loop;
end;
$$;

alter table public.user_records
  add constraint user_records_collection_check check (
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
  );

-- 3. Server-Side JSONB Validation on user_records & space_records (#3) -------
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

  -- Strictly scope transaction-field validation to transactions collection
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

    -- Optional non-negative numeric fields (0 and null are valid on edits/resets)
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

drop trigger if exists trg_validate_space_records_data on public.space_records;
create trigger trg_validate_space_records_data
  before insert or update on public.space_records
  for each row
  execute function public.validate_financial_record_data();

-- 4. Hardened Spaces Insert & Update Guards (#2) -----------------------------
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
  v_is_owner boolean;
  v_expected_remaining uuid[];
begin
  -- Bypass guard only for trusted SECURITY DEFINER RPC calls
  if current_setting('stakd.joining_space', true) = '1' then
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

-- 5. Hardened Non-Owner Shared Space Record Updates (#3) ---------------------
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

drop trigger if exists trg_guard_space_records_update on public.space_records;
create trigger trg_guard_space_records_update
  before update on public.space_records
  for each row
  execute function public.guard_space_records_update();

-- 6. Brute-Force Rate Limiting & Server-Side CSPRNG Invites (#4) -------------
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

  -- Check per-space lockout and cross-space enumeration throttle BEFORE lookup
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

  -- Validate invite status & code BEFORE leaking member capacity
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
    -- Always generate cryptographically random code server-side (ignore client p_new_code)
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

-- 7. Web Push Endpoint Allowlist, Unique Constraint & Device Cap (#5, #10) ---
do $$
begin
  if to_regclass('public.push_subscriptions') is not null then
    -- Drop legacy single-column unique constraint if present from push_notifications.sql
    if exists (
      select 1 from pg_constraint
      where conrelid = 'public.push_subscriptions'::regclass
        and conname = 'push_subscriptions_endpoint_key'
    ) then
      alter table public.push_subscriptions drop constraint push_subscriptions_endpoint_key;
    end if;

    -- Ensure composite unique (user_id, endpoint) exists for upsert conflict target
    if not exists (
      select 1 from pg_constraint
      where conrelid = 'public.push_subscriptions'::regclass
        and conname = 'push_subscriptions_user_endpoint_unique'
    ) then
      alter table public.push_subscriptions
        add constraint push_subscriptions_user_endpoint_unique unique (user_id, endpoint);
    end if;

    -- Remove any malformed/non-push endpoints before adding check constraint
    delete from public.push_subscriptions
    where not public.is_valid_push_endpoint(endpoint);

    alter table public.push_subscriptions
      drop constraint if exists push_subscriptions_valid_endpoint;
    alter table public.push_subscriptions
      add constraint push_subscriptions_valid_endpoint
      check (public.is_valid_push_endpoint(endpoint));

    revoke all on public.push_subscriptions from anon, public;
    grant select, insert, update, delete on public.push_subscriptions to authenticated;
  end if;

  if to_regclass('public.reminder_preferences') is not null then
    revoke all on public.reminder_preferences from anon, public;
    grant select, insert, update, delete on public.reminder_preferences to authenticated;
  end if;
end;
$$;

create or replace function public.guard_push_subscriptions_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  -- Allow upserts updating an existing (user_id, endpoint)
  if exists (
    select 1
    from public.push_subscriptions
    where user_id = new.user_id and endpoint = new.endpoint
  ) then
    return new;
  end if;

  select count(*) into v_count
  from public.push_subscriptions
  where user_id = new.user_id;

  if v_count >= 10 then
    raise exception 'Maximum 10 push devices allowed per account';
  end if;

  return new;
end;
$$;

do $$
begin
  if to_regclass('public.push_subscriptions') is not null then
    drop trigger if exists trg_guard_push_subscriptions_limit on public.push_subscriptions;
    create trigger trg_guard_push_subscriptions_limit
      before insert on public.push_subscriptions
      for each row
      execute function public.guard_push_subscriptions_limit();
  end if;
end;
$$;
