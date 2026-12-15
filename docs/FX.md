# Dollar rate (Baghdad parallel market)

How it works
- `fx-refresh` (Edge Function) is called by Supabase Cron every 3 hours. It CHECKS the source; it saves a row in
  `fx_rates` only when the price is valid (50,000–500,000 per 100$), NEWER than the stored one, and not a jump >15%.
- The app reads only `fx_rates` (one Supabase query per user, cached 10 min). Users never call the source.
- The time shown is the price's own date/time (`observed_at`), never the check time. A daily source has `precision = day`,
  so the app shows the date only.
- Older than `stale_after_hours` (48h by default) → the app keeps the last price and shows «السعر غير محدّث».
- `fx_status` keeps the last check result (admins only; shown in حسابي).

Default source: Iraq Parallel Exchange Rate — https://github.com/HusseinKh90/Iraq-parallel-exchange-rate
(CC BY 4.0; `data/daily_fx.csv`; IQD per 1 USD; one row per day; updated once a day ~18:00 Baghdad).
The credit line + license link are stored with each row and shown under the price.

Switch / add a source (no app update): Table Editor → `fx_sources`
- disable a row: `enabled = false`; order: lower `priority` is tried first, the next is tried if it fails.
- kinds: `csv_city_daily` (columns `date`, `<city>_open`, `<city>_close`), `json_parallel` (`data.parallel.sell|buy` + `publishedAt`).
- fill `attribution_text`, `attribution_url`, `license`, `license_url` as the source's terms require.

Manual fallback: حسابي → «سعر الدولار» (admins in `app_admins` only).

Before launch, check
1. Run the function once (Cron → Run, or Edge Functions → Test with header x-cron-secret). Response `saved: true`.
2. Compare the stored price with 2 public quotes for the same day (e.g. a news site and an exchange channel).
3. Run it again: response `not newer than stored price` and NO new row (date does not move).
4. Set the source `url` to a wrong address, run: `fx_status.ok = false`, last price still shown. Put the url back.
5. In the app: price, «بغداد · سعر <date>», credit and CC BY 4.0 links visible.
