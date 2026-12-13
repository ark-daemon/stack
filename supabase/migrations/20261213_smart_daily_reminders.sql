-- ============================================================================
-- stakd — Step 4: Smart Daily Log Reminders (Web Push + Reminder Preferences)
-- Idempotent: safe to run multiple times in Supabase Dashboard -> SQL Editor.
-- ============================================================================

-- 1. Web Push Subscriptions ---------------------------------------------------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint push_subscriptions_user_endpoint_unique unique (user_id, endpoint)
);

create index if not exists idx_push_subscriptions_user_id
  on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "push_subscriptions_select_own" on public.push_subscriptions;
create policy "push_subscriptions_select_own"
  on public.push_subscriptions for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "push_subscriptions_insert_own" on public.push_subscriptions;
create policy "push_subscriptions_insert_own"
  on public.push_subscriptions for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "push_subscriptions_update_own" on public.push_subscriptions;
create policy "push_subscriptions_update_own"
  on public.push_subscriptions for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "push_subscriptions_delete_own" on public.push_subscriptions;
create policy "push_subscriptions_delete_own"
  on public.push_subscriptions for delete
  to authenticated
  using (auth.uid() = user_id);

-- 2. Daily Reminder Preferences -----------------------------------------------
create table if not exists public.reminder_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  reminder_hour smallint not null default 20 check (reminder_hour between 0 and 23),
  reminder_minute smallint not null default 0 check (reminder_minute in (0, 30)),
  timezone text not null default 'Asia/Manila',
  last_reminded_local_date text check (
    last_reminded_local_date is null
    or last_reminded_local_date ~ '^\d{4}-\d{2}-\d{2}$'
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_reminder_preferences_enabled_slot
  on public.reminder_preferences (reminder_hour, reminder_minute)
  where enabled = true;

alter table public.reminder_preferences enable row level security;

drop policy if exists "reminder_preferences_select_own" on public.reminder_preferences;
create policy "reminder_preferences_select_own"
  on public.reminder_preferences for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "reminder_preferences_insert_own" on public.reminder_preferences;
create policy "reminder_preferences_insert_own"
  on public.reminder_preferences for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "reminder_preferences_update_own" on public.reminder_preferences;
create policy "reminder_preferences_update_own"
  on public.reminder_preferences for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "reminder_preferences_delete_own" on public.reminder_preferences;
create policy "reminder_preferences_delete_own"
  on public.reminder_preferences for delete
  to authenticated
  using (auth.uid() = user_id);

-- 3. Performance Index for Same-Day Transaction Smart-Skip Check --------------
create index if not exists idx_user_records_tx_date
  on public.user_records (owner_id, (data->>'date'))
  where collection = 'transactions';

create index if not exists idx_space_records_tx_date
  on public.space_records (owner_id, (data->>'date'))
  where collection = 'transactions';

-- 4. Explicit Grants ----------------------------------------------------------
revoke all on public.push_subscriptions, public.reminder_preferences from anon, public;
grant select, insert, update, delete on public.push_subscriptions, public.reminder_preferences to authenticated;

-- 5. Optional pg_cron + pg_net Schedule (Every 30 Minutes) --------------------
-- Run once in Supabase SQL Editor after deploying `send-daily-reminders` and
-- setting CRON_SECRET, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT:
--
-- create extension if not exists pg_cron;
-- create extension if not exists pg_net;
--
-- select cron.unschedule('stakd-smart-daily-reminders')
-- where exists (
--   select 1 from cron.job where jobname = 'stakd-smart-daily-reminders'
-- );
--
-- select cron.schedule(
--   'stakd-smart-daily-reminders',
--   '*/30 * * * *',
--   $$
--   select net.http_post(
--     url := 'https://<YOUR_PROJECT_REF>.supabase.co/functions/v1/send-daily-reminders',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'x-cron-secret', '<YOUR_CRON_SECRET>'
--     ),
--     body := '{}'::jsonb
--   );
--   $$
-- );
