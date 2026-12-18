-- =============================================================================
-- Stakd Pass 4D: Private Transaction Receipt Storage Bucket & Space-Scoped RLS
-- =============================================================================
-- Transaction receipt metadata (`receiptPath`, `receiptBytes`, `receiptMime`)
-- lives inside existing JSONB payloads in `public.user_records` and
-- `public.space_records` (collection = 'transactions'), which already pass
-- `public.validate_financial_record_data()`.
--
-- Storage path layout (enforced by RLS below):
--   Personal: personal/{user_id}/{tx_id}.{webp|jpg}
--   Shared:   shared/{space_id}/{tx_id}.{webp|jpg}
-- =============================================================================

-- 1. Create or update private bucket `transaction-receipts` (500 KB max, WebP/JPEG only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'transaction-receipts',
  'transaction-receipts',
  false,
  524288,
  array['image/webp', 'image/jpeg']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 2. Strict path-scoped RLS policies on storage.objects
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
        and split_part(name, '/', 2) = auth.uid()::text
        and split_part(name, '/', 3) <> ''
      )
      or (
        split_part(name, '/', 1) = 'shared'
        and split_part(name, '/', 3) <> ''
        and exists (
          select 1
          from public.spaces s
          where s.id::text = split_part(name, '/', 2)
            and auth.uid() = any(s.member_ids)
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
        and split_part(name, '/', 2) = auth.uid()::text
        and split_part(name, '/', 3) <> ''
      )
      or (
        split_part(name, '/', 1) = 'shared'
        and split_part(name, '/', 3) <> ''
        and exists (
          select 1
          from public.spaces s
          where s.id::text = split_part(name, '/', 2)
            and auth.uid() = any(s.member_ids)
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
        and split_part(name, '/', 2) = auth.uid()::text
        and split_part(name, '/', 3) <> ''
      )
      or (
        split_part(name, '/', 1) = 'shared'
        and split_part(name, '/', 3) <> ''
        and exists (
          select 1
          from public.spaces s
          where s.id::text = split_part(name, '/', 2)
            and auth.uid() = any(s.member_ids)
        )
      )
    )
  )
  with check (
    bucket_id = 'transaction-receipts'
    and (
      (
        split_part(name, '/', 1) = 'personal'
        and split_part(name, '/', 2) = auth.uid()::text
        and split_part(name, '/', 3) <> ''
      )
      or (
        split_part(name, '/', 1) = 'shared'
        and split_part(name, '/', 3) <> ''
        and exists (
          select 1
          from public.spaces s
          where s.id::text = split_part(name, '/', 2)
            and auth.uid() = any(s.member_ids)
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
        and split_part(name, '/', 2) = auth.uid()::text
        and split_part(name, '/', 3) <> ''
      )
      or (
        split_part(name, '/', 1) = 'shared'
        and split_part(name, '/', 3) <> ''
        and exists (
          select 1
          from public.spaces s
          where s.id::text = split_part(name, '/', 2)
            and auth.uid() = any(s.member_ids)
        )
      )
    )
  );
