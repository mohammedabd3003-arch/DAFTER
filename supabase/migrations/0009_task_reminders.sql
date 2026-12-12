-- DAFTER | 0009 — per-task phone reminders. ADDITIVE ONLY (three nullable columns + one partial index).
-- remind_at: when the next reminder is due (UTC). remind_every_minutes: optional repeat interval (30 min – 24 h).
-- remind_last_sent: bookkeeping for the server. Existing rows are untouched (all NULL = no reminder).
alter table public.tasks add column if not exists remind_at timestamptz;
alter table public.tasks add column if not exists remind_every_minutes int check (remind_every_minutes is null or remind_every_minutes between 30 and 1440);
alter table public.tasks add column if not exists remind_last_sent timestamptz;
create index if not exists tasks_remind_due on public.tasks (remind_at) where remind_at is not null and deleted_at is null;
