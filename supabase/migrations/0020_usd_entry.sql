-- 0020 | dollar entry: the original dollars and the rate used, beside the amount in dinars.
-- ADD ONLY: two empty columns on expenses and two on income_transactions. Nothing existing is read, changed or deleted.
-- `amount` stays in dinars for every row, so every total in the app and in month_summary() is exactly what it was.
-- The pair is not tied to `amount` by a constraint on purpose: an old copy of the app that edits only `amount` must keep saving.
--   The app shows the dollars only while usd_amount * usd_rate / 100 still equals `amount`.
-- RLS does not change: the columns belong to tables already visible to their owner only. export_my_data() copies whole rows, so it includes them by itself.
-- Needs 0001..0019. Safe to run twice. Everything is one transaction.
begin;
set local lock_timeout = '5s';
do $$
declare t text;
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'expenses' and column_name = 'is_business') then raise exception 'STOP: run 0019 first.'; end if;
  foreach t in array array['expenses', 'income_transactions'] loop
    execute format('alter table public.%I add column if not exists usd_amount numeric(12,2), add column if not exists usd_rate integer', t);
    if not exists (select 1 from pg_constraint where conname = t || '_usd_pair' and conrelid = ('public.' || t)::regclass) then
      execute format('alter table public.%I add constraint %I check ((usd_amount is null and usd_rate is null) or (usd_amount is not null and usd_rate is not null and usd_amount > 0 and usd_rate between 50000 and 500000))', t, t || '_usd_pair');
    end if;
    execute format('comment on column public.%I.usd_amount is %L', t, 'what the person typed in dollars; amount holds the dinars');
    execute format('comment on column public.%I.usd_rate is %L', t, 'dinars for 100 dollars, fixed on the day it was saved');
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

-- Undo: supabase/ops/rollback_0020.sql (stops by itself if a dollar amount was already saved).
