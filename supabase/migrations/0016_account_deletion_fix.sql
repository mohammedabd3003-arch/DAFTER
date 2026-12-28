-- نرتّبها | 0016 — account deletion was failing since 0005 for anyone with audited rows (commitments and their payments, planned expenses, budgets, family, nasi).
-- Why: deleting the account cascades to those rows, the audit trigger then writes to change_log for a user who no longer exists,
--      the foreign key refuses it, and the whole deletion rolls back ("change_log_user_id_fkey").
-- Fix: when the owner is already gone, there is nobody to keep an audit for, so the trigger skips the write.
-- No table, row, policy or grant on user data changes. Ordinary inserts/updates/deletes are logged exactly as before.
-- account_exists: a signed-in user gets a true answer only about their own id (about anyone else it always says "true"), so it cannot be used to probe accounts.
begin;
set local lock_timeout = '5s';
do $$ begin
  if to_regclass('public.change_log') is null or to_regprocedure('public.log_change()') is null then raise exception 'STOP: change_log is missing. Run 0005 first.'; end if;
end $$;

create or replace function public.account_exists(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (auth.uid() is not null and auth.uid() is distinct from uid) or exists (select 1 from auth.users u where u.id = uid)
$$;
revoke all on function public.account_exists(uuid) from public, anon;
grant execute on function public.account_exists(uuid) to authenticated, service_role;

create or replace function public.log_change() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if tg_op = 'DELETE' and not public.account_exists(old.user_id) then return old; end if;
  insert into public.change_log (user_id, table_name, row_id, action, old_row, new_row)
  values (coalesce(new.user_id, old.user_id), tg_table_name, coalesce(new.id, old.id), tg_op,
          case when tg_op = 'INSERT' then null else to_jsonb(old) end,
          case when tg_op = 'DELETE' then null else to_jsonb(new) end);
  return coalesce(new, old);
end $$;
revoke all on function public.log_change() from public, anon;
notify pgrst, 'reload schema';
commit;

-- Undo: supabase/ops/rollback_0016.sql
