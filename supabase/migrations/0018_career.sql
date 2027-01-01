-- 0018 | phase 4: career file, its log, raise/promotion tracker, duty rota and its exceptions.
-- ADD ONLY: five new empty tables and the export function. No existing row, column or policy is changed or removed.
-- Needs 0001..0017. Safe to run twice. Everything is one transaction: an error leaves the database exactly as it was.
-- Private data: each row is visible to its owner only. The reminder service may read the raise/promotion dates, nothing else.
begin;
set local lock_timeout = '5s';
do $$ begin
  if to_regclass('public.member_events') is null then raise exception 'STOP: run 0017 first.'; end if;
  if to_regprocedure('public.account_exists(uuid)') is null then raise exception 'STOP: run 0016 first.'; end if;
end $$;

create table if not exists public.career_profile (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object' and length(details::text) <= 6000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (user_id)
);

create table if not exists public.career_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  kind text not null check (kind in ('thanks','leave','course','order','raise','promotion','case')),
  title text not null check (char_length(title) between 1 and 120),
  on_date date not null,
  to_date date,
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (to_date is null or to_date >= on_date)
);

-- dates are typed by the person; the database never works out an entitlement
create table if not exists public.career_tracks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  kind text not null check (kind in ('raise','promotion')),
  last_date date,
  next_date date,
  remind_days int[] not null default '{90,30,7}' check (cardinality(remind_days) <= 6 and 1 <= all (remind_days) and 365 >= all (remind_days)),
  status text not null default 'none' check (status in ('none','papers','submitted','follow','ordered','done')),
  checklist jsonb not null default '[]'::jsonb check (jsonb_typeof(checklist) = 'array' and jsonb_array_length(checklist) <= 30 and length(checklist::text) <= 6000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (user_id, kind),
  check (last_date is null or next_date is null or next_date > last_date)
);

-- a rota holds from valid_from on. A row with valid_to is for that closed period only and never touches the months around it
create table if not exists public.work_patterns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  preset text not null default 'custom' check (preset ~ '^[a-z0-9_]{2,12}$'),
  mode text not null check (mode in ('week','cycle','manual')),
  weekdays int[] check (weekdays is null or (cardinality(weekdays) between 1 and 7 and 0 <= all (weekdays) and 6 >= all (weekdays))),   -- 0 = Sunday
  work_days smallint check (work_days is null or work_days between 1 and 60),
  rest_days smallint check (rest_days is null or rest_days between 0 and 60),
  anchor date,
  start_time time not null default '08:00',
  end_time time not null default '15:00',          -- at or before the start = the next day; the same hour = 24 hours
  valid_from date not null,
  valid_to date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (valid_to is null or valid_to >= valid_from),
  check (mode <> 'week' or weekdays is not null),
  check (mode <> 'cycle' or (work_days is not null and rest_days is not null and anchor is not null))
);

create table if not exists public.work_overrides (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  day date not null,
  kind text not null check (kind in ('work','off','leave')),
  start_time time,
  end_time time,
  note text check (note is null or char_length(note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create unique index if not exists work_overrides_day_uq on public.work_overrides (user_id, day) where deleted_at is null;
create index if not exists work_patterns_from on public.work_patterns (user_id, valid_from desc) where deleted_at is null;
create index if not exists career_records_day on public.career_records (user_id, on_date desc) where deleted_at is null;

do $$
declare t text;
begin
  for t in select unnest(array['career_profile','career_records','career_tracks','work_patterns','work_overrides']) loop
    execute format('create unique index if not exists %I on public.%I (user_id, client_id) where client_id is not null', t || '_client_id_uq', t);
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_touch', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_owner', t);
    execute format('create policy %I on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t || '_owner', t);
    execute format('revoke all on public.%I from public, anon, service_role', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
-- the existing morning message: raise and promotion dates only. No salary, no employer, no log, no rota
grant select (id, user_id, kind, next_date, remind_days, status, deleted_at) on public.career_tracks to service_role;

-- export: same list as 0017 + the five new tables
create or replace function public.export_my_data() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare t text; out jsonb := '{}'::jsonb; r jsonb;
begin
  for t in select unnest(array[
    'profiles','user_preferences','income_sources','income_transactions','expense_categories','expenses','budgets',
    'debts','debt_payments','savings_goals','savings_contributions','tasks','subtasks','task_history','goals',
    'goal_milestones','habits','habit_logs','calendar_events','daily_reviews','reports','behavioral_insights',
    'ai_conversations','notifications','commitments','commitment_payments','planned_expenses','change_log',
    'family_members','member_subjects','member_focus','household_tasks','household_logs',
    'contacts','contact_logs','day_tags',
    'member_events','edu_schedule','edu_grades','member_measures','member_photos',
    'career_profile','career_records','career_tracks','work_patterns','work_overrides'])
  loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t) into r;
    out := out || jsonb_build_object(t, r);
  end loop;
  return out;
end $$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
notify pgrst, 'reload schema';
commit;

-- Undo: supabase/ops/rollback_0018.sql (stops by itself if career data was already saved).
