-- DAFTER | 0010 — let the reminder Edge Function (role service_role) read/write only what it needs.
-- ADDITIVE ONLY: the project was created with "auto grants" OFF, so service_role had no table privileges.
-- Without this the function answers 500 "permission denied for table push_subscriptions".
grant usage on schema public to service_role;
grant select, delete on public.push_subscriptions to service_role;
grant select, update on public.tasks to service_role;
grant select on public.user_preferences to service_role;
grant select on public.household_tasks to service_role;
grant select on public.member_subjects to service_role;
grant select on public.family_members to service_role;
