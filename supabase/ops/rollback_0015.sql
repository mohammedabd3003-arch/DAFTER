-- LAST RESORT. The extra columns harm nothing, so normally leave them and only go back to the old app version.
-- WARNING: this deletes the repeat settings users saved (rule, day, series, reminder time). The tasks themselves stay.
-- It stops by itself if anyone already saved a repeating task. Only after deciding to lose those settings, remove the "do" block.
begin;
set local lock_timeout = '5s';
do $$ begin
  if exists (select 1 from public.tasks where repeat_rule is not null or series_id is not null or remind_time is not null) then
    raise exception 'STOP: repeating tasks exist. Nothing was changed.';
  end if;
end $$;
drop index if exists public.tasks_series_day_uq;
alter table public.tasks drop column if exists repeat_rule, drop column if exists repeat_day, drop column if exists series_id, drop column if exists remind_time;
notify pgrst, 'reload schema';
commit;
