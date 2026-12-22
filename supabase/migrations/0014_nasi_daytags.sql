-- نرتّبها | 0014 — «ناسي وأهلي» (keeping in touch) + day tags on the main calendar. ADDITIVE ONLY: nothing existing is changed or deleted.
-- contacts:      the people the user wants to keep in touch with (أهل / أقارب / أصدقاء) and how often.
-- contact_logs:  each call / visit / message (or a postponement with its reason). Notes are optional.
-- day_tags:      what kind of day a date was (travel, doctor, monthly allowance…), once or repeating monthly/yearly.
-- debts:         the existing table gets an optional link to a contact + a note + the date it started.

create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  name text not null check (char_length(name) between 1 and 60),
  circle text not null default 'relatives' check (circle in ('family','relatives','friends')),
  relation text check (relation is null or char_length(relation) <= 30),
  every_days smallint check (every_days is null or every_days between 1 and 365),   -- null = occasions only
  channel text not null default 'call' check (channel in ('call','visit','message')),
  phone text check (phone is null or phone ~ '^\+?[0-9]{6,15}$'),
  birthday date,
  note text check (note is null or char_length(note) <= 500),
  paused boolean not null default false,
  pause_reason text check (pause_reason is null or pause_reason in ('travel','upset','deceased','other')),
  snooze_until date,
  last_contact_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id)
);

create table if not exists public.contact_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  contact_id uuid not null,
  kind text not null default 'call' check (kind in ('call','visit','message','postpone')),
  logged_on date not null,
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (contact_id, user_id) references public.contacts(id, user_id) on delete cascade
);

create table if not exists public.day_tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  tag_date date not null,
  kind text not null check (kind ~ '^[a-z_]{2,20}$'),
  label text check (label is null or char_length(label) between 1 and 40),
  repeat text not null default 'none' check (repeat in ('none','monthly','yearly')),
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id)
);

alter table public.debts add column if not exists contact_id uuid;
alter table public.debts add column if not exists note text;
alter table public.debts add column if not exists opened_on date;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'debts_contact_fk') then
    alter table public.debts add constraint debts_contact_fk foreign key (contact_id, user_id)
      references public.contacts(id, user_id) on delete set null (contact_id);
  end if;
end $$;

create index if not exists contacts_user on public.contacts (user_id) where deleted_at is null;
create index if not exists contact_logs_contact on public.contact_logs (user_id, contact_id, logged_on desc);
create index if not exists contact_logs_day on public.contact_logs (user_id, logged_on);
create index if not exists day_tags_user_date on public.day_tags (user_id, tag_date) where deleted_at is null;
create index if not exists debts_contact on public.debts (user_id, contact_id) where contact_id is not null;

do $$
declare t text;
begin
  for t in select unnest(array['contacts','contact_logs','day_tags']) loop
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

-- export now includes the new tables (same list as 0007 + three new ones)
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
    'contacts','contact_logs','day_tags'])
  loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t) into r;
    out := out || jsonb_build_object(t, r);
  end loop;
  return out;
end $$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
