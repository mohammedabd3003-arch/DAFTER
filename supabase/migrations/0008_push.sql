-- DAFTER | 0008 — phone notifications (Web Push). ADDITIVE ONLY.
-- One row per browser/phone the user turned notifications on for. The browser creates it; the reminders Edge Function reads it with the service role.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  unique (user_id, endpoint)
);
create index if not exists push_subscriptions_user on public.push_subscriptions (user_id);
do $$
declare t text := 'push_subscriptions';
begin
  execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
  execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_touch', t);
  execute format('alter table public.%I enable row level security', t);
  execute format('alter table public.%I force row level security', t);
  execute format('drop policy if exists %I on public.%I', t || '_owner', t);
  execute format('create policy %I on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t || '_owner', t);
  execute format('grant select, insert, update, delete on public.%I to authenticated', t);
end $$;
-- keys inside this table are device tokens, not personal content: left out of export_my_data on purpose.
