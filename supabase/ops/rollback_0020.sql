-- LAST RESORT. The columns harm nothing, so normally leave them and only go back to the old app version.
-- It stops by itself if anyone already saved a dollar amount. No expense and no income is deleted.
begin;
set local lock_timeout = '5s';
do $$
declare n bigint; t text;
begin
  foreach t in array array['expenses', 'income_transactions'] loop
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t and column_name = 'usd_amount') then
      execute format('select count(*) from public.%I where usd_amount is not null', t) into n;
      if n > 0 then raise exception 'STOP: % rows in % have a dollar amount. Nothing was changed.', n, t; end if;
    end if;
  end loop;
end $$;
alter table public.expenses drop constraint if exists expenses_usd_pair, drop column if exists usd_amount, drop column if exists usd_rate;
alter table public.income_transactions drop constraint if exists income_transactions_usd_pair, drop column if exists usd_amount, drop column if exists usd_rate;
notify pgrst, 'reload schema';
commit;
