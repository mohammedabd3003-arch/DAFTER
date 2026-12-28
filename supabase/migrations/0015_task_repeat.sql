-- نرتّبها | 0015 — repeating tasks. ADDITIVE ONLY: four nullable columns + one partial unique index. Existing rows are untouched (all NULL = does not repeat).
-- repeat_rule: how often. repeat_day: the anchor (weekday 0-6 for weekly, day 1-31 for monthly), so a one-off postponement does not shift the series.
-- series_id:   links the occurrences of one repeating task. Only the next occurrence exists at any time (created when the current one is ticked).
-- remind_time: the reminder's local time of day, copied to the next occurrence. Sending still goes through the existing remind_at + send-reminders.
-- RLS, grants, audit, export and account deletion already cover public.tasks, so nothing else is needed.
-- All or nothing: any error cancels everything. lock_timeout: if the table is busy it gives up after 5 seconds instead of making users wait.
begin;
set local lock_timeout = '5s';
do $$ begin
  if to_regclass('public.tasks') is null then raise exception 'STOP: public.tasks is missing. Run the earlier migrations first (0001).'; end if;
end $$;

alter table public.tasks add column if not exists repeat_rule text check (repeat_rule is null or repeat_rule in ('daily','weekdays','weekly','monthly'));
alter table public.tasks add column if not exists repeat_day smallint check (repeat_day is null or repeat_day between 0 and 31);
alter table public.tasks add column if not exists series_id uuid;
alter table public.tasks add column if not exists remind_time time;
-- the same occurrence can never be created twice (two tabs, double tap)
create unique index if not exists tasks_series_day_uq on public.tasks (user_id, series_id, scheduled_date) where series_id is not null and deleted_at is null and status in ('todo','in_progress');
notify pgrst, 'reload schema';   -- the API sees the new columns right away
commit;

-- Undo: supabase/ops/rollback_0015.sql (deletes the repeat settings users saved, so read its header first).
