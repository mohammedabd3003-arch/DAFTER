-- Personal setup answers (onboarding + dashboard layout). Additive only; existing rows/policies untouched.
-- RLS on user_preferences already restricts rows to their owner.
alter table public.user_preferences
  add column if not exists setup jsonb not null default '{}'::jsonb,
  add column if not exists setup_completed_at timestamptz;
