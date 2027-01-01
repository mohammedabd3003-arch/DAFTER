-- LAST RESORT. The new tables harm nothing, so normally leave them and only go back to the old app version.
-- It stops by itself if anyone already saved career or duty data. Nothing older is touched.
begin;
set local lock_timeout = '5s';
do $$
declare t text; n bigint;
begin
  foreach t in array array['career_profile','career_records','career_tracks','work_patterns','work_overrides'] loop
    if to_regclass('public.' || t) is not null then execute format('select count(*) from public.%I', t) into n; if n > 0 then raise exception 'STOP: % has saved data. Nothing was changed.', t; end if; end if;
  end loop;
end $$;
drop table if exists public.work_overrides, public.work_patterns, public.career_tracks, public.career_records, public.career_profile;
-- export: back to the 0017 list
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
