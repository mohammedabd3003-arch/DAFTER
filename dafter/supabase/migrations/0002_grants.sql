-- DAFTER | Phase 1 — explicit API grants.
-- The project is created with "Grant API access to new tables automatically" OFF, so nothing is exposed
-- until we say so. Only signed-in users (role authenticated) get access; anon gets none.
-- Row Level Security (migration 0001) still restricts every row to its owner.

grant usage on schema public to authenticated;
revoke all on all tables in schema public from anon;

grant select, insert, update, delete on all tables in schema public to authenticated;

-- functions: PostgreSQL grants EXECUTE to PUBLIC by default; close that, then open only what the app needs
revoke execute on all functions in schema public from public, anon;
grant execute on function public.month_summary(date) to authenticated;
grant execute on function public.export_my_data() to authenticated;
grant execute on function public.delete_my_account() to authenticated;
-- set_updated_at / handle_new_user are trigger functions and seed_default_categories is internal: no direct grants.
