-- Puts back the audit function exactly as 0005 defined it. No data is touched.
-- Account deletion goes back to failing for users with commitments, budgets, family or nasi data.
begin;
set local lock_timeout = '5s';
create or replace function public.log_change() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  insert into public.change_log (user_id, table_name, row_id, action, old_row, new_row)
  values (coalesce(new.user_id, old.user_id), tg_table_name, coalesce(new.id, old.id), tg_op,
          case when tg_op = 'INSERT' then null else to_jsonb(old) end,
          case when tg_op = 'DELETE' then null else to_jsonb(new) end);
  return coalesce(new, old);
end $$;
revoke all on function public.log_change() from public, anon;
drop function if exists public.account_exists(uuid);
notify pgrst, 'reload schema';
commit;
