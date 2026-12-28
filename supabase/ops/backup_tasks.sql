-- Optional safety copy of the tasks table, before 0015. Adds one new table in a private schema the app cannot reach; changes nothing existing.
-- It holds users' private tasks and is NOT removed when someone deletes their account, so remove it once everything is confirmed (last line).
begin;
create schema if not exists backup_private;
revoke all on schema backup_private from public, anon, authenticated;
create table backup_private.tasks_before_0015 as table public.tasks;
alter table backup_private.tasks_before_0015 enable row level security;
revoke all on backup_private.tasks_before_0015 from public, anon, authenticated;
commit;
select (select count(*) from public.tasks) as "الأصل", (select count(*) from backup_private.tasks_before_0015) as "النسخة";

-- Later, when everything is confirmed:  drop table backup_private.tasks_before_0015;
