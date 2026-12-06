-- DAFTER | دَفتر — Phase 1 schema
-- Every user-owned table: user_id default auth.uid(), RLS on, soft-delete (deleted_at) for sync,
-- client_id (idempotency key from the device) so a retried offline sync can never insert twice.
-- Money is stored as numeric(18,2) in the row's currency (default IQD).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- helpers
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------- profiles / preferences
create table public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  occupation   text check (occupation in ('gov_employee','private_employee','medical','student','business_owner',
                                          'freelancer','homemaker','multi_income','daily_income','other')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.user_preferences (
  user_id        uuid primary key references auth.users(id) on delete cascade,
  currency       text not null default 'IQD',
  amount_display text not null default 'digits' check (amount_display in ('digits','words')),
  language_style text not null default 'formal' check (language_style in ('formal','iraqi_light','english')),
  week_start     smallint not null default 6 check (week_start between 0 and 6), -- 6 = Saturday
  timezone       text not null default 'Asia/Baghdad',
  show_hijri     boolean not null default false,
  theme          text not null default 'system' check (theme in ('light','dark','system')),
  ai_consent     boolean not null default false,   -- no personal/financial data goes to AI without this
  ai_consent_at  timestamptz,
  notif_settings jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------- money: income
create table public.income_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  name text not null,
  kind text not null check (kind in ('gov_salary','private_salary','clinic','freelance','business','daily',
                                     'weekly','monthly','seasonal','irregular','family_support','other')),
  frequency text not null check (frequency in ('daily','weekly','monthly','seasonal','irregular','once')),
  expected_amount numeric(18,2) check (expected_amount is null or expected_amount >= 0),
  currency text not null default 'IQD',
  pay_day smallint check (pay_day between 1 and 31),    -- for monthly
  pay_weekday smallint check (pay_weekday between 0 and 6), -- for weekly
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id)
);

-- expected / due / received are separate states. Only status='received' counts as money in hand.
create table public.income_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  source_id uuid,
  amount numeric(18,2) not null check (amount > 0),
  currency text not null default 'IQD',
  status text not null default 'expected' check (status in ('expected','due','received','cancelled')),
  expected_date date,
  received_date date,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (source_id, user_id) references public.income_sources(id, user_id) on delete set null (source_id),
  check (status <> 'received' or received_date is not null)
);

-- ---------------------------------------------------------------- money: expenses
create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  name text not null,
  nature text not null default 'optional' check (nature in ('essential','optional','recurring_commitment')),
  icon text,
  is_default boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id)
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  category_id uuid,
  amount numeric(18,2) not null check (amount > 0),
  currency text not null default 'IQD',
  description text,
  spent_on date not null default current_date,
  spent_time time,
  payment_method text check (payment_method in ('cash','card','transfer','wallet','other')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (category_id, user_id) references public.expense_categories(id, user_id) on delete set null (category_id)
);

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  category_id uuid,                 -- null = overall monthly budget
  month date not null check (month = date_trunc('month', month)::date),
  limit_amount numeric(18,2) not null check (limit_amount >= 0),
  currency text not null default 'IQD',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (category_id, user_id) references public.expense_categories(id, user_id) on delete cascade
);
create unique index budgets_one_per_cat_month on public.budgets
  (user_id, coalesce(category_id, '00000000-0000-0000-0000-000000000000'::uuid), month) where deleted_at is null;

-- Debts: repayments live ONLY in debt_payments, never also in expenses (reports sum both separately).
create table public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  name text not null,
  direction text not null default 'i_owe' check (direction in ('i_owe','owed_to_me')),
  kind text not null default 'debt' check (kind in ('debt','installment','rent','other')),
  principal numeric(18,2) not null check (principal > 0),
  currency text not null default 'IQD',
  installment_amount numeric(18,2) check (installment_amount is null or installment_amount > 0),
  due_day smallint check (due_day between 1 and 31),
  due_date date,
  is_closed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id)
);

create table public.debt_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  debt_id uuid not null,
  amount numeric(18,2) not null check (amount > 0),
  paid_on date not null default current_date,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (debt_id, user_id) references public.debts(id, user_id) on delete cascade
);

create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  name text not null,
  target_amount numeric(18,2) not null check (target_amount > 0),
  currency text not null default 'IQD',
  monthly_target numeric(18,2) check (monthly_target is null or monthly_target >= 0),
  start_date date not null default current_date,
  target_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id)
);

create table public.savings_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  savings_goal_id uuid not null,
  amount numeric(18,2) not null check (amount <> 0),   -- negative = withdrawal
  contributed_on date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (savings_goal_id, user_id) references public.savings_goals(id, user_id) on delete cascade
);

-- ---------------------------------------------------------------- tasks
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  title text not null,
  description text,
  category text not null default 'personal' check (category in ('work','study','home','family','health','projects','personal')),
  priority smallint not null default 2 check (priority between 1 and 4),
  scheduled_date date,
  scheduled_time time,
  deadline timestamptz,
  estimated_minutes int check (estimated_minutes is null or estimated_minutes > 0),
  status text not null default 'todo' check (status in ('todo','in_progress','done','postponed','dropped')),
  completion_pct smallint not null default 0 check (completion_pct between 0 and 100),
  goal_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id)
);

create table public.subtasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  task_id uuid not null,
  title text not null,
  is_done boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (task_id, user_id) references public.tasks(id, user_id) on delete cascade
);

-- one row per end-of-day review of a task
create table public.task_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  task_id uuid not null,
  review_date date not null default current_date,
  outcome text not null check (outcome in ('done','partial','not_done','postponed')),
  completion_pct smallint not null check (completion_pct between 0 and 100),
  postponed_to date,
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (task_id, user_id) references public.tasks(id, user_id) on delete cascade
);

-- ---------------------------------------------------------------- goals / habits
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  title text not null,
  kind text not null default 'result' check (kind in ('money','result')),
  target_amount numeric(18,2),
  currency text not null default 'IQD',
  start_date date not null default current_date,
  target_date date,
  progress_pct smallint not null default 0 check (progress_pct between 0 and 100),
  status text not null default 'active' check (status in ('active','done','paused','dropped')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id)
);

alter table public.tasks add constraint tasks_goal_fk
  foreign key (goal_id, user_id) references public.goals(id, user_id) on delete set null (goal_id);

create table public.goal_milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  goal_id uuid not null,
  title text not null,
  due_date date,
  is_done boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (goal_id, user_id) references public.goals(id, user_id) on delete cascade
);

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  name text not null,
  frequency text not null default 'daily' check (frequency in ('daily','weekly')),
  target_per_week smallint not null default 7 check (target_per_week between 1 and 7),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id)
);

create table public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  habit_id uuid not null,
  log_date date not null default current_date,
  done boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  unique (habit_id, log_date),
  foreign key (habit_id, user_id) references public.habits(id, user_id) on delete cascade
);

-- ---------------------------------------------------------------- calendar / reviews / reports / AI
create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  title text not null,
  kind text not null default 'appointment' check (kind in ('appointment','commitment','occasion','work_hours','study_hours','other')),
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  check (ends_at is null or ends_at >= starts_at)
);

create table public.daily_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  review_date date not null default current_date,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  unique (user_id, review_date)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  period text not null check (period in ('daily','weekly','monthly')),
  period_start date not null,
  period_end date not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  unique (user_id, period, period_start)
);

create table public.behavioral_insights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  insight_type text not null,
  body text not null,
  confidence text not null check (confidence in ('low','medium','high')),
  based_on_from date not null,       -- period the analysis relied on
  based_on_to date not null,
  sample_size int not null check (sample_size >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id)
);

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  role text not null check (role in ('user','assistant')),
  content text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  kind text not null,
  title text not null,
  body text,
  fire_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id)
);

-- ---------------------------------------------------------------- indexes
create index on public.income_transactions (user_id, status, received_date);
create index on public.income_transactions (user_id, expected_date);
create index on public.expenses (user_id, spent_on) where deleted_at is null;
create index on public.expenses (user_id, category_id, spent_on) where deleted_at is null;
create index on public.debt_payments (user_id, debt_id, paid_on);
create index on public.tasks (user_id, scheduled_date) where deleted_at is null;
create index on public.tasks (user_id, status) where deleted_at is null;
create index on public.task_history (user_id, review_date);
create index on public.habit_logs (user_id, log_date);
create index on public.calendar_events (user_id, starts_at) where deleted_at is null;
create index on public.notifications (user_id, fire_at) where read_at is null;
create index on public.ai_conversations (user_id, created_at);

-- ---------------------------------------------------------------- generic: updated_at, client_id idempotency, RLS
do $$
declare t text;
begin
  -- tables keyed by user_id + id
  for t in select unnest(array[
    'income_sources','income_transactions','expense_categories','expenses','budgets','debts','debt_payments',
    'savings_goals','savings_contributions','tasks','subtasks','task_history','goals','goal_milestones','habits',
    'habit_logs','calendar_events','daily_reviews','reports','behavioral_insights','ai_conversations','notifications'])
  loop
    execute format('create unique index %I on public.%I (user_id, client_id) where client_id is not null',
                   t || '_client_id_uq', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
                   t || '_touch', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('create policy %I on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())',
                   t || '_owner', t);
  end loop;

  -- profiles (id) and user_preferences (user_id)
  execute 'create trigger profiles_touch before update on public.profiles for each row execute function public.set_updated_at()';
  execute 'create trigger prefs_touch before update on public.user_preferences for each row execute function public.set_updated_at()';
  execute 'alter table public.profiles enable row level security';
  execute 'alter table public.profiles force row level security';
  execute 'create policy profiles_owner on public.profiles for all to authenticated using (id = auth.uid()) with check (id = auth.uid())';
  execute 'alter table public.user_preferences enable row level security';
  execute 'alter table public.user_preferences force row level security';
  execute 'create policy prefs_owner on public.user_preferences for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())';
end $$;

-- ---------------------------------------------------------------- default Iraqi categories + new-user bootstrap
create or replace function public.seed_default_categories(p_user uuid) returns void
language sql security definer set search_path = public as $$
  insert into public.expense_categories (user_id, name, nature, is_default, sort_order)
  select p_user, name, nature, true, ord from (values
    ('مصروف البيت','essential',1),('المواد الغذائية','essential',2),('المطاعم','optional',3),
    ('الشاي والقهوة','optional',4),('المواصلات','essential',5),('البنزين','essential',6),
    ('صيانة السيارة','optional',7),('الكهرباء','recurring_commitment',8),('المولد الأهلي','recurring_commitment',9),
    ('الإنترنت','recurring_commitment',10),('الهاتف','recurring_commitment',11),('الإيجار','recurring_commitment',12),
    ('الماء','recurring_commitment',13),('العلاج والأدوية','essential',14),('الدراسة والجامعة','essential',15),
    ('الملابس','optional',16),('التسوق','optional',17),('المناسبات الاجتماعية','optional',18),
    ('الضيافة','optional',19),('التزامات العائلة','recurring_commitment',20),('الأقساط','recurring_commitment',21),
    ('الديون','recurring_commitment',22),('الترفيه','optional',23),('السفر','optional',24),
    ('مصاريف أخرى','optional',25)
  ) as v(name, nature, ord)
$$;
revoke all on function public.seed_default_categories(uuid) from public, anon, authenticated;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name) values (new.id, new.raw_user_meta_data ->> 'display_name');
  insert into public.user_preferences (user_id) values (new.id);
  perform public.seed_default_categories(new.id);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- derived numbers (SECURITY INVOKER: RLS applies)
-- Month summary. Only RECEIVED income counts; debt payments are NOT part of expenses (no double counting).
create or replace function public.month_summary(p_month date default date_trunc('month', current_date)::date)
returns table (income_received numeric, income_pending numeric, expenses_total numeric,
               debt_paid numeric, savings_added numeric, remaining numeric)
language sql stable security invoker as $$
  with m as (select date_trunc('month', p_month)::date as s, (date_trunc('month', p_month) + interval '1 month')::date as e)
  select
    coalesce((select sum(amount) from income_transactions, m where status='received' and deleted_at is null and received_date >= m.s and received_date < m.e),0),
    coalesce((select sum(amount) from income_transactions, m where status in ('expected','due') and deleted_at is null and coalesce(expected_date, current_date) >= m.s and coalesce(expected_date, current_date) < m.e),0),
    coalesce((select sum(amount) from expenses, m where deleted_at is null and spent_on >= m.s and spent_on < m.e),0),
    coalesce((select sum(amount) from debt_payments, m where deleted_at is null and paid_on >= m.s and paid_on < m.e),0),
    coalesce((select sum(amount) from savings_contributions, m where deleted_at is null and contributed_on >= m.s and contributed_on < m.e),0),
    coalesce((select sum(amount) from income_transactions, m where status='received' and deleted_at is null and received_date >= m.s and received_date < m.e),0)
    - coalesce((select sum(amount) from expenses, m where deleted_at is null and spent_on >= m.s and spent_on < m.e),0)
    - coalesce((select sum(amount) from debt_payments, m where deleted_at is null and paid_on >= m.s and paid_on < m.e),0)
    - coalesce((select sum(amount) from savings_contributions, m where deleted_at is null and contributed_on >= m.s and contributed_on < m.e),0)
$$;

-- Full export of the caller's data (RLS limits every table to the caller).
create or replace function public.export_my_data() returns jsonb
language plpgsql stable security invoker as $$
declare t text; out jsonb := '{}'::jsonb; r jsonb;
begin
  for t in select unnest(array[
    'profiles','user_preferences','income_sources','income_transactions','expense_categories','expenses','budgets',
    'debts','debt_payments','savings_goals','savings_contributions','tasks','subtasks','task_history','goals',
    'goal_milestones','habits','habit_logs','calendar_events','daily_reviews','reports','behavioral_insights',
    'ai_conversations','notifications'])
  loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t) into r;
    out := out || jsonb_build_object(t, r);
  end loop;
  return out;
end $$;

-- Account deletion: removes the auth user; every table cascades.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
