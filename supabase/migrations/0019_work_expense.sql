-- 0019 | phase 5: «مصروف شغل» flag on an expense, and the timetable for the evening message.
-- ADD ONLY: one column with a default and one small index. Every existing expense stays personal, exactly as it was. Nothing is deleted.
-- The student part reuses the tables of 0017 (family_members kind = 'self'), and the earner's answers live in user_preferences.setup, so there is no new table.
-- RLS does not change: the column belongs to a table that is already visible to its owner only. export_my_data() copies whole rows, so it includes the column by itself.
-- Needs 0001..0018. Safe to run twice. Everything is one transaction.
begin;
set local lock_timeout = '5s';
do $$ begin
  if to_regclass('public.edu_schedule') is null then raise exception 'STOP: run 0017 first.'; end if;
  if to_regclass('public.career_profile') is null then raise exception 'STOP: run 0018 first.'; end if;
end $$;

alter table public.expenses add column if not exists is_business boolean not null default false;
comment on column public.expenses.is_business is 'true = spent for the user''s own work; kept out of personal spending';
create index if not exists expenses_business_day on public.expenses (user_id, spent_on) where is_business and deleted_at is null;

-- the existing evening message may name tomorrow's lectures of the account owner. No place, no grades
grant select (id, user_id, member_id, day, start_time, title, deleted_at) on public.edu_schedule to service_role;
notify pgrst, 'reload schema';
commit;

-- Undo: supabase/ops/rollback_0019.sql (stops by itself if someone already marked a work expense).
