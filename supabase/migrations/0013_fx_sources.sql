-- 0013: switchable dollar-rate sources + honest dates + source credit. Additive only.
-- Users read ONLY fx_rates (the stored price). Source settings and check status are hidden from them.

-- 1) richer rate rows (safe to run even if 0012 was skipped)
alter table public.fx_rates
  add column if not exists provider          text,
  add column if not exists city              text not null default 'baghdad',
  add column if not exists precision         text not null default 'time',   -- 'time' = exact clock time known, 'day' = only the date
  add column if not exists stale_after_hours integer not null default 48,    -- after this, the app shows «السعر غير محدّث»
  add column if not exists attribution_text  text,
  add column if not exists attribution_url   text,
  add column if not exists license           text,
  add column if not exists license_url       text,
  add column if not exists source_id         uuid,
  add column if not exists fetched_at        timestamptz;
do $$ begin
  alter table public.fx_rates add constraint fx_rates_precision_chk check (precision in ('time', 'day'));
exception when duplicate_object then null; end $$;
create index if not exists fx_rates_latest_city on public.fx_rates (market, city, observed_at desc);

-- 2) where automatic prices come from. Change the source here (Table Editor) without updating the app.
create table if not exists public.fx_sources (
  id                uuid primary key default gen_random_uuid(),
  name              text not null unique,
  kind              text not null check (kind in ('csv_city_daily', 'json_parallel')),
  url               text not null,
  city              text not null default 'baghdad',
  priority          integer not null default 100,          -- lower runs first; the next one is tried if it fails
  enabled           boolean not null default true,
  stale_after_hours integer not null default 48,
  attribution_text  text not null,
  attribution_url   text not null,
  license           text,
  license_url       text,
  created_at        timestamptz not null default now()
);
alter table public.fx_sources enable row level security;      -- no policies: only the server (service_role) can read it
grant all on public.fx_sources to service_role;

insert into public.fx_sources (name, kind, url, city, priority, stale_after_hours, attribution_text, attribution_url, license, license_url)
values ('iraq-parallel-exchange-rate', 'csv_city_daily',
        'https://raw.githubusercontent.com/HusseinKh90/Iraq-parallel-exchange-rate/main/data/daily_fx.csv',
        'baghdad', 10, 48,
        'Iraq Parallel Exchange Rate — H. Khalid',
        'https://github.com/HusseinKh90/Iraq-parallel-exchange-rate',
        'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/')
on conflict (name) do nothing;

-- 3) last automatic check (admins only), so a stopped source is visible
create table if not exists public.fx_status (
  market       text primary key,
  checked_at   timestamptz not null default now(),
  ok           boolean not null,
  message      text,
  source_name  text
);
alter table public.fx_status enable row level security;
drop policy if exists "admins read fx status" on public.fx_status;
create policy "admins read fx status" on public.fx_status
  for select to authenticated using (exists (select 1 from public.app_admins a where a.user_id = auth.uid()));
grant select on public.fx_status to authenticated;
grant all on public.fx_status to service_role;
