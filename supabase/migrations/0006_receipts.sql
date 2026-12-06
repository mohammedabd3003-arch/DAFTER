-- DAFTER | 0006 — DAFTER SCAN. ADDITIVE ONLY. Receipts are attached to the existing `expenses` table (no separate expense system).
alter table public.expenses
  add column if not exists receipt_path text,          -- storage path of page 1 inside bucket 'receipts'
  add column if not exists receipt_hash text,          -- 64-bit average hash of the image (near-duplicate detection)
  add column if not exists receipt_text text,          -- OCR text, only if the user chose to keep it
  add column if not exists receipt_meta jsonb;         -- store, serial, subtotal, discount, tax, items, pages[], fileHash, confidence
create index if not exists expenses_receipt_hash_idx on public.expenses (user_id, receipt_hash) where receipt_hash is not null and deleted_at is null;

-- private bucket, 8 MB per image, images only
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- each user can only touch files under their own folder: <user_id>/...
drop policy if exists receipts_owner_select on storage.objects;
drop policy if exists receipts_owner_insert on storage.objects;
drop policy if exists receipts_owner_update on storage.objects;
drop policy if exists receipts_owner_delete on storage.objects;
create policy receipts_owner_select on storage.objects for select to authenticated using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
create policy receipts_owner_insert on storage.objects for insert to authenticated with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
create policy receipts_owner_update on storage.objects for update to authenticated using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
create policy receipts_owner_delete on storage.objects for delete to authenticated using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
