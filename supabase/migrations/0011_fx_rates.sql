-- 0011: dollar rate (Al-Kifah exchange, Baghdad) shown at the top of the app.
-- Additive only. Everyone signed in can READ the latest rate; only app admins can ADD one.
-- A future automatic feed (Edge Function with service_role) can write to the same table.

create table if not exists public.app_admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.app_admins enable row level security;
drop policy if exists "admins can see themselves" on public.app_admins;
create policy "admins can see themselves" on public.app_admins
  for select to authenticated using (user_id = auth.uid());

create table if not exists public.fx_rates (
  id           uuid primary key default gen_random_uuid(),
  market       text not null default 'kifah' check (market in ('kifah')),
  per_100_usd  integer not null check (per_100_usd between 50000 and 500000), -- dinars for 100 dollars
  observed_at  timestamptz not null default now(),                           -- when the market showed this price
  source       text not null default 'manual' check (source in ('manual', 'auto')),
  created_by   uuid references auth.users(id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now()
);
create index if not exists fx_rates_latest on public.fx_rates (market, observed_at desc);
alter table public.fx_rates enable row level security;

drop policy if exists "signed-in users read rates" on public.fx_rates;
create policy "signed-in users read rates" on public.fx_rates
  for select to authenticated using (true);

drop policy if exists "admins add rates" on public.fx_rates;
create policy "admins add rates" on public.fx_rates
  for insert to authenticated
  with check (exists (select 1 from public.app_admins a where a.user_id = auth.uid()));

grant select on public.app_admins to authenticated;
grant select, insert on public.fx_rates to authenticated;
grant all on public.app_admins, public.fx_rates to service_role;
