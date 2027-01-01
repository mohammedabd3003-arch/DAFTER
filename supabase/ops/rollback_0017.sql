-- LAST RESORT. The new tables and columns harm nothing, so normally leave them and only go back to the old app version.
-- It stops by itself if anyone already saved new family data. Nothing old is touched: names, subjects, expenses and commitments stay.
begin;
set local lock_timeout = '5s';
do $$
declare t text; n bigint;
begin
  foreach t in array array['member_events','edu_schedule','edu_grades','member_measures','member_photos'] loop
    if to_regclass('public.' || t) is not null then execute format('select count(*) from public.%I', t) into n; if n > 0 then raise exception 'STOP: % has saved data. Nothing was changed.', t; end if; end if;
  end loop;
  foreach t in array array['expenses','commitments','planned_expenses'] loop
    execute format('select count(*) from public.%I where member_id is not null', t) into n; if n > 0 then raise exception 'STOP: % is linked to a child. Nothing was changed.', t; end if;
  end loop;
  if exists (select 1 from public.contacts where occasion is not null or occasion_on is not null) then raise exception 'STOP: occasions were saved. Nothing was changed.'; end if;
  if exists (select 1 from public.family_members where birth_date is not null or life_stage is not null or relation is not null or color is not null or details <> '{}'::jsonb) then raise exception 'STOP: profiles have new details. Nothing was changed.'; end if;
end $$;
revoke select (id, user_id, name, birthday, occasion, occasion_on, paused, deleted_at) on public.contacts from service_role;
alter table public.contacts drop column if exists occasion, drop column if exists occasion_on;
revoke select (id, user_id, member_id, name, expected_date, status, deleted_at) on public.planned_expenses from service_role;
drop table if exists public.member_photos, public.member_measures, public.edu_grades, public.edu_schedule, public.member_events;
alter table public.expenses drop column if exists member_id;
alter table public.commitments drop column if exists member_id;
alter table public.planned_expenses drop column if exists member_id;
alter table public.family_members drop column if exists birth_date, drop column if exists life_stage, drop column if exists relation, drop column if exists color, drop column if exists details;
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
notify pgrst, 'reload schema';
commit;
