-- LAST RESORT. The column harms nothing, so normally leave it and only go back to the old app version.
-- It stops by itself if anyone already marked a work expense. No expense is deleted.
begin;
set local lock_timeout = '5s';
do $$
declare n bigint;
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'expenses' and column_name = 'is_business') then
    execute 'select count(*) from public.expenses where is_business' into n;
    if n > 0 then raise exception 'STOP: % work expenses are marked. Nothing was changed.', n; end if;
  end if;
end $$;
drop index if exists public.expenses_business_day;
alter table public.expenses drop column if exists is_business;
revoke select (id, user_id, member_id, day, start_time, title, deleted_at) on public.edu_schedule from service_role;
notify pgrst, 'reload schema';
commit;
