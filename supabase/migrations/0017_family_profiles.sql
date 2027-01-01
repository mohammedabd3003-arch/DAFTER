-- نرتّبها | 0017 — children's profiles by life stage, family calendar sources, and linking money to a child. ADDITIVE ONLY: nothing existing is changed or deleted.
-- family_members:   birth date, life stage, relation, colour and a small "details" object (school, university…). The old stage/age columns stay.
-- member_events:    check-ups, vaccines (dates chosen by the parent), exams, parents' meetings, courses, applications. The family calendar READS these; nothing is copied.
-- edu_schedule:     weekly timetable.  edu_grades: marks.  member_measures: weight and height.  (Phase 5 reuses the two edu_ tables for the user's own study: kind = 'self'.)
-- member_photos:    one small picture per person, kept in the database on purpose, so deleting the account deletes it too. Not copied to the change log.
-- contacts:         an optional occasion with its date.
-- member_id on expenses, commitments and planned_expenses: ONE money record with an optional reference to the child. Never a second record.
-- All or nothing: any error cancels everything. lock_timeout: if a table is busy it gives up after 5 seconds instead of making users wait.
begin;
set local lock_timeout = '5s';
do $$ begin
  if to_regclass('public.family_members') is null or to_regclass('public.member_subjects') is null then raise exception 'STOP: run 0007 first.'; end if;
  if to_regclass('public.commitments') is null or to_regclass('public.planned_expenses') is null then raise exception 'STOP: run 0005 first.'; end if;
  if to_regclass('public.contacts') is null then raise exception 'STOP: run 0014 first.'; end if;
  if to_regprocedure('public.account_exists(uuid)') is null then raise exception 'STOP: run 0016 first.'; end if;
end $$;

alter table public.family_members add column if not exists birth_date date check (birth_date is null or birth_date >= date '1900-01-01');
alter table public.family_members add column if not exists life_stage text check (life_stage is null or life_stage in ('baby','preschool','school','uni','grad','adult'));
alter table public.family_members add column if not exists relation text check (relation is null or relation in ('son','daughter'));
alter table public.family_members add column if not exists color text check (color is null or color ~ '^[a-z]{3,10}$');
alter table public.family_members add column if not exists details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object' and length(details::text) <= 8000);

-- «ناسي وأهلي» stays a separate section: one optional occasion per person (a wedding anniversary, for example) beside the birthday
alter table public.contacts add column if not exists occasion text check (occasion is null or char_length(occasion) between 1 and 40);
alter table public.contacts add column if not exists occasion_on date;

create table if not exists public.member_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  member_id uuid not null,
  subject_id uuid,
  kind text not null default 'other' check (kind in ('checkup','vaccine','exam','meeting','course','application','other')),
  title text not null check (char_length(title) between 1 and 120),
  event_date date not null,
  event_time time,
  place text check (place is null or char_length(place) <= 120),
  note text check (note is null or char_length(note) <= 500),
  done boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (member_id, user_id) references public.family_members (id, user_id) on delete cascade,
  foreign key (subject_id, user_id) references public.member_subjects (id, user_id) on delete set null (subject_id)
);

create table if not exists public.edu_schedule (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  member_id uuid not null,
  day smallint not null check (day between 0 and 6),   -- 0 = Sunday
  start_time time,
  end_time time,
  title text not null check (char_length(title) between 1 and 80),
  place text check (place is null or char_length(place) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (member_id, user_id) references public.family_members (id, user_id) on delete cascade
);

create table if not exists public.edu_grades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  member_id uuid not null,
  subject_id uuid,
  title text not null check (char_length(title) between 1 and 80),
  score numeric(6,2) not null check (score >= 0),
  max_score numeric(6,2) not null default 100 check (max_score > 0),
  graded_on date not null,
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  check (score <= max_score),
  foreign key (member_id, user_id) references public.family_members (id, user_id) on delete cascade,
  foreign key (subject_id, user_id) references public.member_subjects (id, user_id) on delete set null (subject_id)
);

create table if not exists public.member_measures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  member_id uuid not null,
  measured_on date not null,
  weight_kg numeric(5,2) check (weight_kg is null or weight_kg between 0.3 and 300),
  height_cm numeric(5,1) check (height_cm is null or height_cm between 20 and 250),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  check (weight_kg is not null or height_cm is not null),
  foreign key (member_id, user_id) references public.family_members (id, user_id) on delete cascade
);

create table if not exists public.member_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  member_id uuid not null,
  data text not null check (data ~ '^data:image/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$' and length(data) <= 60000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  unique (user_id, member_id),
  foreign key (member_id, user_id) references public.family_members (id, user_id) on delete cascade
);

-- one money record, optional reference to the child. Deleting the child keeps the money record.
do $$
declare t text;
begin
  for t in select unnest(array['expenses','commitments','planned_expenses']) loop
    execute format('alter table public.%I add column if not exists member_id uuid', t);
    if not exists (select 1 from pg_constraint where conname = t || '_member_fk') then
      execute format('alter table public.%I add constraint %I foreign key (member_id, user_id) references public.family_members (id, user_id) on delete set null (member_id)', t, t || '_member_fk');
    end if;
    execute format('create index if not exists %I on public.%I (user_id, member_id) where member_id is not null', t || '_member', t);
  end loop;
end $$;

create index if not exists member_events_day on public.member_events (user_id, event_date) where deleted_at is null;
create index if not exists member_events_member on public.member_events (user_id, member_id, event_date);
create index if not exists edu_schedule_member on public.edu_schedule (user_id, member_id, day);
create index if not exists edu_grades_member on public.edu_grades (user_id, member_id, graded_on desc);
create index if not exists member_measures_member on public.member_measures (user_id, member_id, measured_on desc);

do $$
declare t text;
begin
  for t in select unnest(array['member_events','edu_schedule','edu_grades','member_measures','member_photos']) loop
    execute format('create unique index if not exists %I on public.%I (user_id, client_id) where client_id is not null', t || '_client_id_uq', t);
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_touch', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_owner', t);
    execute format('create policy %I on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t || '_owner', t);
    execute format('revoke all on public.%I from public, anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    if t <> 'member_photos' then
      execute format('drop trigger if exists %I on public.%I', t || '_audit', t);
      execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.log_change()', t || '_audit', t);
    end if;
  end loop;
end $$;
-- the existing reminder function may read the dates: not photos, grades, measures, notes or any amount
grant select (id, user_id, member_id, subject_id, kind, title, event_date, event_time, done, deleted_at) on public.member_events to service_role;
grant select (id, user_id, member_id, name, expected_date, status, deleted_at) on public.planned_expenses to service_role;
grant select (id, user_id, name, birthday, occasion, occasion_on, paused, deleted_at) on public.contacts to service_role;      -- no phone, no notes

-- export: same list as 0014 + the five new tables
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
    'member_events','edu_schedule','edu_grades','member_measures','member_photos'])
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

-- Undo: supabase/ops/rollback_0017.sql (stops by itself if family data was already saved).
