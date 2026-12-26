-- ============================================================================
-- stakd — RLS InitPlan Optimization, Set-Based space_records Policy & Index Cleanup
-- Idempotent forward migration: safe to apply via `supabase db push` or SQL Editor.
--
-- Scope (100% identical authorization semantics):
--   1. Wrap `auth.uid()` in `(select auth.uid())` across all 28 RLS policies on:
--        - public.user_profiles (4)
--        - public.user_records (4)
--        - public.spaces (4)
--        - public.space_records (4)
--        - public.push_subscriptions (4)
--        - public.reminder_preferences (4)
--        - storage.objects (4 — transaction-receipts bucket)
--      so Postgres evaluates `auth.uid()` once per statement via InitPlan
--      instead of per row.
--   2. Replace per-row `public.is_space_member(space_id)` calls on
--      `public.space_records` policies with a set-based membership subquery
--      using the GIN index `idx_spaces_member_ids`:
--        space_id in (select id from public.spaces where member_ids @> array[(select auth.uid())])
--      No RLS recursion: `public.spaces` policies only inspect `public.spaces`
--      columns and `(select auth.uid())`. `public.is_space_member(text)` is left
--      untouched in case external callers reference it.
--   3. Drop 3 redundant indexes (strict left-prefixes of PK / UNIQUE constraints):
--        - public.idx_user_records_owner_collection
--        - public.idx_space_records_space_collection
--        - public.idx_push_subscriptions_user_id
--   4. Drop 3 unused JSONB partial indexes from 20261213_pass_b_ledger_integrity.sql:
--        - public.idx_user_records_accounts_archived
--        - public.idx_user_records_tx_balance_adj
--        - public.idx_space_records_tx_balance_adj
--   5. Add 2 missing foreign-key indexes:
--        - public.idx_space_records_owner_id on public.space_records (owner_id)
--        - public.idx_spaces_created_by on public.spaces (created_by)
--   6. Keep active secondary indexes:
--        - public.idx_spaces_member_ids
--        - public.idx_user_records_tx_date
--        - public.idx_space_records_tx_date
--        - public.idx_reminder_preferences_enabled_slot
--
-- Note: Does NOT modify `public.guard_spaces_update()`, `supabase/schema.sql`,
-- or any prior migration file.
-- ============================================================================

begin;

-- 1. public.user_profiles (4 policies) ---------------------------------------
drop policy if exists "user_profiles_select_own" on public.user_profiles;
create policy "user_profiles_select_own"
  on public.user_profiles for select
  to authenticated
  using ((select auth.uid()) = uid);

drop policy if exists "user_profiles_insert_own" on public.user_profiles;
create policy "user_profiles_insert_own"
  on public.user_profiles for insert
  to authenticated
  with check ((select auth.uid()) = uid);

drop policy if exists "user_profiles_update_own" on public.user_profiles;
create policy "user_profiles_update_own"
  on public.user_profiles for update
  to authenticated
  using ((select auth.uid()) = uid)
  with check ((select auth.uid()) = uid);

drop policy if exists "user_profiles_delete_own" on public.user_profiles;
create policy "user_profiles_delete_own"
  on public.user_profiles for delete
  to authenticated
  using ((select auth.uid()) = uid);

-- 2. public.user_records (4 policies) ----------------------------------------
drop policy if exists "user_records_select_own" on public.user_records;
create policy "user_records_select_own"
  on public.user_records for select
  to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "user_records_insert_own" on public.user_records;
create policy "user_records_insert_own"
  on public.user_records for insert
  to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists "user_records_update_own" on public.user_records;
create policy "user_records_update_own"
  on public.user_records for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists "user_records_delete_own" on public.user_records;
create policy "user_records_delete_own"
  on public.user_records for delete
  to authenticated
  using ((select auth.uid()) = owner_id);

-- 3. public.spaces (4 policies) ----------------------------------------------
drop policy if exists "spaces_select_member" on public.spaces;
create policy "spaces_select_member"
  on public.spaces for select
  to authenticated
  using ((select auth.uid()) = any(member_ids));

drop policy if exists "spaces_insert_creator" on public.spaces;
create policy "spaces_insert_creator"
  on public.spaces for insert
  to authenticated
  with check (
    (select auth.uid()) = created_by
    and member_ids = array[(select auth.uid())]
  );

drop policy if exists "spaces_update_member" on public.spaces;
create policy "spaces_update_member"
  on public.spaces for update
  to authenticated
  using ((select auth.uid()) = any(member_ids))
  with check ((select auth.uid()) is not null);

drop policy if exists "spaces_delete_creator_only_member" on public.spaces;
create policy "spaces_delete_creator_only_member"
  on public.spaces for delete
  to authenticated
  using (
    (select auth.uid()) = created_by
    and coalesce(array_length(member_ids, 1), 0) = 1
  );

-- 4. public.space_records (4 policies — set-based GIN membership check) ------
drop policy if exists "space_records_select_member" on public.space_records;
create policy "space_records_select_member"
  on public.space_records for select
  to authenticated
  using (
    space_id in (
      select id
      from public.spaces
      where member_ids @> array[(select auth.uid())]
    )
  );

drop policy if exists "space_records_insert_member_owner" on public.space_records;
create policy "space_records_insert_member_owner"
  on public.space_records for insert
  to authenticated
  with check (
    space_id in (
      select id
      from public.spaces
      where member_ids @> array[(select auth.uid())]
    )
    and (select auth.uid()) = owner_id
  );

drop policy if exists "space_records_update_member" on public.space_records;
create policy "space_records_update_member"
  on public.space_records for update
  to authenticated
  using (
    space_id in (
      select id
      from public.spaces
      where member_ids @> array[(select auth.uid())]
    )
    and ((select auth.uid()) = owner_id or collection in ('recurringItems', 'goals'))
  )
  with check (
    space_id in (
      select id
      from public.spaces
      where member_ids @> array[(select auth.uid())]
    )
    and ((select auth.uid()) = owner_id or collection in ('recurringItems', 'goals'))
  );

drop policy if exists "space_records_delete_owner" on public.space_records;
create policy "space_records_delete_owner"
  on public.space_records for delete
  to authenticated
  using (
    space_id in (
      select id
      from public.spaces
      where member_ids @> array[(select auth.uid())]
    )
    and (select auth.uid()) = owner_id
  );

-- 5. public.push_subscriptions (4 policies) ----------------------------------
drop policy if exists "push_subscriptions_select_own" on public.push_subscriptions;
create policy "push_subscriptions_select_own"
  on public.push_subscriptions for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "push_subscriptions_insert_own" on public.push_subscriptions;
create policy "push_subscriptions_insert_own"
  on public.push_subscriptions for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "push_subscriptions_update_own" on public.push_subscriptions;
create policy "push_subscriptions_update_own"
  on public.push_subscriptions for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "push_subscriptions_delete_own" on public.push_subscriptions;
create policy "push_subscriptions_delete_own"
  on public.push_subscriptions for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 6. public.reminder_preferences (4 policies) --------------------------------
drop policy if exists "reminder_preferences_select_own" on public.reminder_preferences;
create policy "reminder_preferences_select_own"
  on public.reminder_preferences for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "reminder_preferences_insert_own" on public.reminder_preferences;
create policy "reminder_preferences_insert_own"
  on public.reminder_preferences for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "reminder_preferences_update_own" on public.reminder_preferences;
create policy "reminder_preferences_update_own"
  on public.reminder_preferences for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "reminder_preferences_delete_own" on public.reminder_preferences;
create policy "reminder_preferences_delete_own"
  on public.reminder_preferences for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 7. storage.objects — transaction-receipts bucket (4 policies) --------------
drop policy if exists "Receipts: read own or shared space" on storage.objects;
create policy "Receipts: read own or shared space"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'transaction-receipts'
    and (
      (
        split_part(name, '/', 1) = 'personal'
        and split_part(name, '/', 2) = (select auth.uid())::text
        and split_part(name, '/', 3) <> ''
      )
      or (
        split_part(name, '/', 1) = 'shared'
        and split_part(name, '/', 3) <> ''
        and exists (
          select 1
          from public.spaces s
          where s.id::text = split_part(name, '/', 2)
            and (select auth.uid()) = any(s.member_ids)
        )
      )
    )
  );

drop policy if exists "Receipts: upload own or shared space" on storage.objects;
create policy "Receipts: upload own or shared space"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'transaction-receipts'
    and (
      (
        split_part(name, '/', 1) = 'personal'
        and split_part(name, '/', 2) = (select auth.uid())::text
        and split_part(name, '/', 3) <> ''
      )
      or (
        split_part(name, '/', 1) = 'shared'
        and split_part(name, '/', 3) <> ''
        and exists (
          select 1
          from public.spaces s
          where s.id::text = split_part(name, '/', 2)
            and (select auth.uid()) = any(s.member_ids)
        )
      )
    )
  );

drop policy if exists "Receipts: update own or shared space" on storage.objects;
create policy "Receipts: update own or shared space"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'transaction-receipts'
    and (
      (
        split_part(name, '/', 1) = 'personal'
        and split_part(name, '/', 2) = (select auth.uid())::text
        and split_part(name, '/', 3) <> ''
      )
      or (
        split_part(name, '/', 1) = 'shared'
        and split_part(name, '/', 3) <> ''
        and exists (
          select 1
          from public.spaces s
          where s.id::text = split_part(name, '/', 2)
            and (select auth.uid()) = any(s.member_ids)
        )
      )
    )
  )
  with check (
    bucket_id = 'transaction-receipts'
    and (
      (
        split_part(name, '/', 1) = 'personal'
        and split_part(name, '/', 2) = (select auth.uid())::text
        and split_part(name, '/', 3) <> ''
      )
      or (
        split_part(name, '/', 1) = 'shared'
        and split_part(name, '/', 3) <> ''
        and exists (
          select 1
          from public.spaces s
          where s.id::text = split_part(name, '/', 2)
            and (select auth.uid()) = any(s.member_ids)
        )
      )
    )
  );

drop policy if exists "Receipts: delete own or shared space" on storage.objects;
create policy "Receipts: delete own or shared space"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'transaction-receipts'
    and (
      (
        split_part(name, '/', 1) = 'personal'
        and split_part(name, '/', 2) = (select auth.uid())::text
        and split_part(name, '/', 3) <> ''
      )
      or (
        split_part(name, '/', 1) = 'shared'
        and split_part(name, '/', 3) <> ''
        and exists (
          select 1
          from public.spaces s
          where s.id::text = split_part(name, '/', 2)
            and (select auth.uid()) = any(s.member_ids)
        )
      )
    )
  );

-- 8. Drop 3 redundant indexes (strict left-prefix of PK / UNIQUE) ------------
drop index if exists public.idx_user_records_owner_collection;
drop index if exists public.idx_space_records_space_collection;
drop index if exists public.idx_push_subscriptions_user_id;

-- 9. Drop 3 unused JSONB partial indexes -------------------------------------
drop index if exists public.idx_user_records_accounts_archived;
drop index if exists public.idx_user_records_tx_balance_adj;
drop index if exists public.idx_space_records_tx_balance_adj;

-- 10. Add 2 missing foreign-key indexes --------------------------------------
create index if not exists idx_space_records_owner_id
  on public.space_records (owner_id);

create index if not exists idx_spaces_created_by
  on public.spaces (created_by);

commit;
