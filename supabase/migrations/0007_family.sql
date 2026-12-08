-- DAFTER | 0007 — "عائلتي" (family). ADDITIVE ONLY: nothing existing is changed or deleted.
-- family_members: kids (kind='child') or the user's own study profile (kind='self').
-- member_subjects: school subjects with a level. member_focus: a weekly focus + outcome from the Thursday review.
-- household_tasks / household_logs: recurring home responsibilities and when each was done.

create table if not exists public.family_members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  name text not null,
  kind text not null default 'child' check (kind in ('child','self')),
  stage text,
  age smallint check (age is null or age between 0 and 120),
  interests text,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id)
);

create table if not exists public.member_subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  member_id uuid not null,
  name text not null,
  level text not null default 'ok' check (level in ('weak','ok','strong')),
  exam_date date,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (member_id, user_id) references public.family_members (id, user_id) on delete cascade
);

create table if not exists public.member_focus (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  member_id uuid not null,
  subject_id uuid,
  text text not null,
  week_start date not null,
  outcome text check (outcome is null or outcome in ('improved','same','worse')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (member_id, user_id) references public.family_members (id, user_id) on delete cascade,
  foreign key (subject_id, user_id) references public.member_subjects (id, user_id) on delete set null (subject_id)
);

create table if not exists public.household_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  title text not null,
  section text,
  template_key text,
  every_days int not null default 7 check (every_days between 1 and 3660),
  is_active boolean not null default true,
  last_done_on date,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id)
);

create table if not exists public.household_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  task_id uuid not null,
  done_on date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (task_id, user_id) references public.household_tasks (id, user_id) on delete cascade
);

create index if not exists member_subjects_member on public.member_subjects (user_id, member_id);
create index if not exists member_focus_member_week on public.member_focus (user_id, member_id, week_start);
create index if not exists household_logs_task on public.household_logs (user_id, task_id, done_on desc);

do $$
declare t text;
begin
  for t in select unnest(array['family_members','member_subjects','member_focus','household_tasks','household_logs']) loop
    execute format('create unique index if not exists %I on public.%I (user_id, client_id) where client_id is not null', t || '_client_id_uq', t);
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_touch', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_owner', t);
    execute format('create policy %I on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t || '_owner', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop trigger if exists %I on public.%I', t || '_audit', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.log_change()', t || '_audit', t);
  end loop;
end $$;

create or replace function public.export_my_data() returns jsonb
language plpgsql stable security invoker as $$
declare t text; out jsonb := '{}'::jsonb; r jsonb;
begin
  for t in select unnest(array[
    'profiles','user_preferences','income_sources','income_transactions','expense_categories','expenses','budgets',
    'debts','debt_payments','savings_goals','savings_contributions','tasks','subtasks','task_history','goals',
    'goal_milestones','habits','habit_logs','calendar_events','daily_reviews','reports','behavioral_insights',
    'ai_conversations','notifications','commitments','commitment_payments','planned_expenses','change_log',
    'family_members','member_subjects','member_focus','household_tasks','household_logs'])
  loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t) into r;
    out := out || jsonb_build_object(t, r);
  end loop;
  return out;
end $$;
