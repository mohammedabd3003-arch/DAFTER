# DAFTER phone notifications (Web Push)
Parts: `sw.js` (receives pushes), `app/push.js` + page `#/notifications` (turn on/off, preferences), table `push_subscriptions` (migration 0008), Edge Function `supabase/functions/send-reminders`, key tool `tools/make-vapid-keys.html`.
Messages: **morning** (daily 08:00 Baghdad = 05:00 UTC): late/due household tasks, today's tasks, exams within 3 days; after migration 0017 also the children's appointments and instalments within 3 days (never an amount) and birthdays/occasions on the day; sent only if there is something to say. Before 0017 the new parts are simply empty. **review** (Thursday 18:30 Baghdad = 15:30 UTC). **test**.
Secrets (Supabase → Edge Functions → Secrets): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:…), CRON_SECRET. Public key also in `app/config.js`.
Function must have "Verify JWT" OFF; requests need header `x-cron-secret`.
Cron (UTC): `0 5 * * *` → `?kind=morning`; `30 15 * * 4` → `?kind=review`; one-off `?kind=test`.
Limits: iPhone needs "Add to Home Screen" (iOS 16.4+); delivery depends on the phone/browser and Google/Apple push services; not tested on real devices or real Supabase from the build environment; no duplicate-send protection if a cron job is run twice.
