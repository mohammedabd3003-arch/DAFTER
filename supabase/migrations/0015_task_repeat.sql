-- نرتّبها | 0015 — repeating tasks. ADDITIVE ONLY: four nullable columns + one partial unique index. Existing rows are untouched (all NULL = does not repeat).
-- repeat_rule: how often. repeat_day: the anchor (weekday 0-6 for weekly, day 1-31 for monthly), so a one-off postponement does not shift the series.
-- series_id:   links the occurrences of one repeating task. Only the next occurrence exists at any time (created when the current one is ticked).
-- remind_time: the reminder's local time of day, copied to the next occurrence. Sending still goes through the existing remind_at + send-reminders.
-- RLS, grants, audit, export and account deletion already cover public.tasks, so nothing else is needed.
alter table public.tasks add column if not exists repeat_rule text check (repeat_rule is null or repeat_rule in ('daily','weekdays','weekly','monthly'));
alter table public.tasks add column if not exists repeat_day smallint check (repeat_day is null or repeat_day between 0 and 31);
alter table public.tasks add column if not exists series_id uuid;
alter table public.tasks add column if not exists remind_time time;
-- the same occurrence can never be created twice (two tabs, double tap)
create unique index if not exists tasks_series_day_uq on public.tasks (user_id, series_id, scheduled_date) where series_id is not null and deleted_at is null and status in ('todo','in_progress');

-- Undo, if ever needed (removes only what this file added):
--   drop index if exists public.tasks_series_day_uq;
--   alter table public.tasks drop column if exists repeat_rule, drop column if exists repeat_day, drop column if exists series_id, drop column if exists remind_time;
