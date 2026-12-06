-- DAFTER | 0005 — finance restructuring. ADDITIVE ONLY: no existing table or row is changed or deleted.
-- New entities: commitments (recurring fixed), commitment_payments (actual payments), planned_expenses (irregular, planned), change_log (audit).
-- Existing: expenses = variable spending, income_* = income, budgets = limits, debts/debt_payments = debts (principal is NOT consumer spending).

create table if not exists public.commitments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  name text not null,
  kind text not null default 'other' check (kind in ('rent','generator','internet','phone','installment','subscription','family','utility','other')),
  expected_amount numeric(18,2) not null check (expected_amount >= 0),
  amount_type text not null default 'fixed' check (amount_type in ('fixed','variable')),
  frequency text not null default 'monthly' check (frequency in ('weekly','monthly','yearly','custom')),
  interval_days int check (interval_days is null or interval_days > 0),
  due_day smallint check (due_day between 1 and 31),
  start_date date,
  end_date date,
  is_active boolean not null default true,
  category_id uuid,
  note text,
  currency text not null default 'IQD',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  check (end_date is null or start_date is null or end_date >= start_date),
  check (frequency <> 'custom' or interval_days is not null)
);

-- One row per (commitment, due date). Money leaves the balance ONLY when status='paid' (actual_amount, paid_on).
create table if not exists public.commitment_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  commitment_id uuid not null,
  due_date date not null,
  status text not null default 'paid' check (status in ('paid','skipped')),
  actual_amount numeric(18,2) check (actual_amount is null or actual_amount >= 0),
  paid_on date,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (commitment_id, user_id) references public.commitments(id, user_id) on delete cascade,
  check (status <> 'paid' or (actual_amount is not null and paid_on is not null))
);
create unique index if not exists commitment_payments_one_per_due on public.commitment_payments (commitment_id, due_date) where deleted_at is null;

-- Irregular but expected expenses. Not deducted from the real balance until status='paid'.
create table if not exists public.planned_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  name text not null,
  kind text not null default 'other' check (kind in ('car','device','travel','seasonal_clothes','furniture','study','occasion','other')),
  target_amount numeric(18,2) not null check (target_amount >= 0),
  budget_amount numeric(18,2) check (budget_amount is null or budget_amount >= 0),
  expected_date date,
  status text not null default 'planned' check (status in ('planned','paid','cancelled')),
  paid_amount numeric(18,2) check (paid_amount is null or paid_amount >= 0),
  paid_on date,
  note text,
  currency text not null default 'IQD',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  check (status <> 'paid' or (paid_amount is not null and paid_on is not null))
);

-- Audit trail of changes and payments for the finance tables.
create table if not exists public.change_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  table_name text not null,
  row_id uuid,
  action text not null check (action in ('INSERT','UPDATE','DELETE')),
  old_row jsonb,
  new_row jsonb,
  changed_at timestamptz not null default now()
);
create index if not exists change_log_user_time on public.change_log (user_id, changed_at desc);

create or replace function public.log_change() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  insert into public.change_log (user_id, table_name, row_id, action, old_row, new_row)
  values (coalesce(new.user_id, old.user_id), tg_table_name, coalesce(new.id, old.id), tg_op,
          case when tg_op = 'INSERT' then null else to_jsonb(old) end,
          case when tg_op = 'DELETE' then null else to_jsonb(new) end);
  return coalesce(new, old);
end $$;
revoke all on function public.log_change() from public, anon;

do $$
declare t text;
begin
  for t in select unnest(array['commitments','commitment_payments','planned_expenses','change_log']) loop
    if t <> 'change_log' then
      execute format('create unique index if not exists %I on public.%I (user_id, client_id) where client_id is not null', t || '_client_id_uq', t);
      execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
      execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_touch', t);
    end if;
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_owner', t);
    execute format('create policy %I on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t || '_owner', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
  for t in select unnest(array['commitments','commitment_payments','planned_expenses','budgets']) loop
    execute format('drop trigger if exists %I on public.%I', t || '_audit', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.log_change()', t || '_audit', t);
  end loop;
end $$;

-- include the new tables in the data export
create or replace function public.export_my_data() returns jsonb
language plpgsql stable security invoker as $$
declare t text; out jsonb := '{}'::jsonb; r jsonb;
begin
  for t in select unnest(array[
    'profiles','user_preferences','income_sources','income_transactions','expense_categories','expenses','budgets',
    'debts','debt_payments','savings_goals','savings_contributions','tasks','subtasks','task_history','goals',
    'goal_milestones','habits','habit_logs','calendar_events','daily_reviews','reports','behavioral_insights',
    'ai_conversations','notifications','commitments','commitment_payments','planned_expenses','change_log'])
  loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t) into r;
    out := out || jsonb_build_object(t, r);
  end loop;
  return out;
end $$;
