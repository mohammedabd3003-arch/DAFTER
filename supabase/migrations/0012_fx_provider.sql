-- 0012: remember who supplied an automatic rate, so the app can credit the source. Additive only.
alter table public.fx_rates add column if not exists provider text;
