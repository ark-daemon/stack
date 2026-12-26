-- ============================================================================
-- stakd — Allow trusted service_role updates in guard_spaces_update()
-- Forward idempotent migration: safe to apply via `supabase db push` or SQL Editor.
--
-- Fixes silent shared-space cascade deletion in `delete-account` Edge Function:
--   1. `delete-account` runs with the Supabase `service_role` client, where
--      `auth.uid()` is NULL and `stakd.joining_space` is unset.
--   2. Previously, `public.guard_spaces_update()` raised 'Authentication required'
--      for `service_role` updates, blocking `created_by` ownership transfer.
--   3. Combined with ignored `{ error }` in `delete-account/index.ts`, calling
--      `auth.admin.deleteUser(userId)` then ON DELETE CASCADE-deleted the entire
--      shared space and all partner `space_records`.
--
-- Security:
--   - Only bypasses the trigger for `stakd.joining_space = '1'` (trusted RPCs)
--     or verified JWT role claim `service_role`.
--   - Handles NULL, empty string, and malformed `request.jwt.claims` JSON safely.
--   - Preserves EVERY existing check for `anon` and `authenticated` callers.
--   - Preserves `SECURITY DEFINER` and `set search_path = public`.
-- ============================================================================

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
