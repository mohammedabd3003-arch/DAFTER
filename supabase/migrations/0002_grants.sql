-- DAFTER | Phase 1 — explicit API grants.
grant usage on schema public to authenticated;
revoke all on all tables in schema public from anon;

grant select, insert, update, delete on all tables in schema public to authenticated;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.month_summary(date) to authenticated;
grant execute on function public.export_my_data() to authenticated;
grant execute on function public.delete_my_account() to authenticated;
