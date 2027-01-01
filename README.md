# DAFTER | دَفتر
Phase 1 (foundation, in progress). See docs/ARCHITECTURE.md.

## Run the tests
- Parser (Node 22.18+): `node --test tests/parse-entry.test.ts`
- Database (Postgres 16): create a DB, then run in order:
  `supabase/tests/00_stub_auth.sql`, `supabase/migrations/0001_init.sql`,
  grant privileges to `authenticated` (Supabase does this for you), then `supabase/tests/01_rls_and_money.sql`.

## Visual identity
- Brand book: `docs/BRAND.md`. Tokens (single source): `src/theme/tokens.json`.
- Generate CSS variables + Tailwind preset: `node scripts/gen-theme.mjs` → `src/theme/tokens.css`, `tailwind.preset.ts`.
- Logo: `public/brand/dafter-mark.svg` (light backgrounds), `dafter-mark-on-dark.svg` (dark).
- Switch theme with `<html data-theme="light|dark">`; RTL with `<html dir="rtl" lang="ar">`.

## Web app (no-build) — status (honest)

**Stack:** plain JS in `app/` (no build step), hash router, hand-written `app/app.css`. Works from `file://` and GitHub Pages. React/Vite is NOT done yet (needs Node on a dev machine).

**Before live use, run in Supabase SQL Editor:** `supabase/migrations/0004_onboarding_setup.sql` then `0005_finance_restructure.sql` (both are safe to re-run; 0005 is additive only and has NOT been run against the real project yet).

**Working (tested in preview mode with a headless browser, 390px and 1280px, light and dark):**
- Sign-up/sign-in, onboarding, customizable home (max 4 cards by default), tasks, income, variable expenses.
- Recurring commitments (actual payments), planned expenses, budgets, with the finance engine `app/finance.js` (docs/FINANCE.md).
- Calendar `#/calendar`: monthly heatmap, dots for tasks/income/due commitments, bottom day-sheet with inline entry, edit, two-tap delete.
- Smart entry bar on home: variable expense, commitment payment, planned expense, income, task (`app/smart.js`).
- "Safe to spend today" and a rule-based weekly summary (Fri/Sat), both pure functions in `app/finance.js`.

**Tests:** `node tests/finance.test.js` (49 checks) and `node tests/smart.test.js` (17 checks). The parser tests (`tests/parse-entry.test.ts`) need vitest and were not re-run in this environment; the parser itself is unchanged.

**Not verified:** the live Supabase connection from the browser with the new tables, real phones (iOS/Android), offline mode.
**Not built:** AI assistant, debts UI, savings, habits, reports, English UI, React migration.

## DAFTER SCAN — تصوير الفواتير (المرحلة 1)
- الزر "تصوير فاتورة" بالصفحة المالية، الإضافة السريعة، والصفحة الرئيسية → `#/scan`.
- الخطوات: كاميرا/رفع صور (عدة صفحات) → تحسين محلي (تباين + تعديل الميلان) → قراءة OCR محلية (Tesseract.js من CDN، عربي+إنجليزي) → شاشة مراجعة → حفظ كمصروف عادي بجدول `expenses` (يدخل بالتقارير والتقويم تلقائياً).
- المبالغ تتحقق بالكود (`app/receipt.js`)، مو بالذكاء الاصطناعي. التكرار: نفس الملف/الصورة/رقم الفاتورة يُمنع إلا بتأكيد صريح.
- الخصوصية: الصورة ما تنرسل لأي جهة خارجية. تنحفظ بباكت خاص `receipts` بمجلد المستخدم (RLS). تكدر تحذف الصورة من تفاصيل المصروف.
- **لازم تشغّل `0006_receipts.sql`** (موجود بنهاية DAFTER-supabase-run-this.sql).
- اختبارات: `node tests/receipt.test.js` (35). اختبار المتصفح مع OCR وهمي نجح (موبايل + سطح مكتب).
- **غير مُختبر**: دقة OCR الحقيقية، الكاميرا على الموبايلات، رفع Storage الفعلي مع Supabase. الـ OCR السحابي (المرحلة 2) غير مفعّل.

## الدفعة 1 (إضافات فقط، ما غيّرنا شي موجود)
- **نسيت كلمة المرور:** زر بشاشة الدخول + "تغيير كلمة المرور" بحسابي. شاشة كلمة مرور جديدة تظهر عند فتح الرابط من الإيميل. (اختُبرت واجهتها بعميل Supabase وهمي؛ إرسال الإيميل الفعلي لازم تجربه بنفسك بعد ضبط Site URL و Redirect URLs.)
- **الخصوصية:** صفحة `#/privacy` من شاشة الدخول ومن حسابي، بصياغة صريحة.
- **الأهداف:** `#/goals` (ادخار: مبلغ، موعد، إضافة وسحب، سجل). تستخدم جداول `savings_goals` و `savings_contributions` الموجودة أصلاً، فما كو SQL جديد لها. الادخار منفصل عن حسابات المصروف والدخل.
- **تاريخ:** كل حقول التاريخ صارت يوم + اسم الشهر + سنة بدل حقل المتصفح (12/03 كان يلخبط).
- **أخطاء أوضح:** رسائل بالعربي البسيط، وشريط "ما كو إنترنت". التطبيق لا يحفظ تعديلات أوفلاين بعد، والشريط يقول هذا صراحة.
- اختبارات: `node tests/finance.test.js` (57)، `python3 tests/e2e_batch1.py`، `python3 tests/e2e_auth_stub.py`، `python3 tests/e2e_scan.py`.

## الدفعة 2 (تصميم)
- زر صغير بالهيدر بالموبايل (قمر/شمس) يبدّل الفاتح/الداكن بلمسة وحدة ويحفظ الاختيار. بالكمبيوتر يبقى الزر بالقائمة الجانبية.
- ألوان لها معنى: أقسام الرئيسية لها أيقونة ملونة (اليوم أزرق، الأهداف بنفسجي، الملخص أصفر…)، والبطاقات الملونة لها حافة سفلية بلونها تعطي إحساس البروز.
- أزرار رئيسية بشكل "مفتاح" يتضغط للأسفل، وحركات صغيرة (تدوير أيقونة الوضع، نبضة عند إكمال مهمة). كلها تحترم "تقليل الحركة".
- اختبار: `python3 tests/e2e_theme.py`.

## عائلتي (Family) — Batch 3
- Role picker (أب / أم / أخ / أخت / أعيش لحالي) saved in `user_preferences.setup.family`. Home gets an optional "عائلتي" card (dismissable; no role = invite only).
- Parents: kids (nickname encouraged) → per-child profile: stage/age, interests, subjects with level (ضعيف/وسط/قوي), exam dates, weekly focus.
- Brother/sister/solo: own status (school/uni/work/none); school/uni → own subjects profile; work → points to Money.
- Household responsibilities: ~100 OPTIONAL templates in 11 groups (`app/household.js` → `GROUPS`, plain editable data). Nothing is inserted unless the user ticks it. Tick-to-done logs `household_logs` with undo. A never-done task with cycle > 14 days is first due 7 days after adding.
- Weekly review: opens Thursday 18:00 (Asia/Baghdad) through Friday; records focus outcome (improved/same/worse), sets next week's focus, shows household done/late counts.
- Phase 3 (needs `0017_family_profiles.sql`): six life stages, family calendar `#/family/calendar`, children's money `#/family/money`, majors list `data/edu-iq.json`. Details: `DEVELOPMENT_PLAN.md`, steps: `docs/SUPABASE_0017.md`.
- Phase 4 (needs `0018_career.sql`): duty rota `#/duty`, career file with raise/promotion dates `#/career`. Details: `DEVELOPMENT_PLAN.md`, steps: `docs/SUPABASE_0018.md`.
- Phase 5 (needs `0019_work_expense.sql`): own study `#/study`, own work `#/work`, work costs kept apart from personal ones. Steps: `docs/SUPABASE_0019.md`.
- DB: `supabase/migrations/0007_family.sql` (additive; RLS, audit, export_my_data updated). Tests: `tests/household.test.js` (252), `tests/e2e_family.py` (50, preview mode).
- Limits: no notifications/reminders yet (tasks only show inside the app); every user manages their own account (siblings do not share data); the ~100 template list is a proposal.

## Notifications (Web Push)
See `docs/NOTIFICATIONS.md`. Tests: `tests/digest.test.js` (418, includes parity with `household.js`), `tests/e2e_push.py` (15). Real delivery to phones is untested from the build environment.

## Design v5 (brand layer)
- New leaf mark (`public/brand/dafter-mark.svg`, drawn from the owner's concept board; old mark kept as `dafter-mark-v1.svg`); PNG app icons regenerated.
- Home: today's-tasks ring (hidden when no tasks are scheduled, never a fake 0%). Money: spending donut (paid commitments / variable / paid planned / debt payments; percentages always add to 100).
- Phone bottom bar = 5 sections: الرئيسية، العائلة، التقويم، الأهداف، المزيد. Quick-add button floats above the bar. «المزيد» holds يومي، ماليتي، تخصيص الرئيسية، التنبيهات، الخصوصية، حسابي (it stays highlighted while inside them). Desktop sidebar lists all six sections.
- Tests: `tests/e2e_design.py` (40), `tests/finance.test.js` (66, includes dayProgress/shares).
- Not built (by choice): shopping list, offers/partners screen, sponsor logos.
- Font picker (المزيد → شكل الخط): IBM Plex (original), Cairo, Tajawal, Almarai, Noto Kufi. Saved per device in localStorage (`dafter-font`), loaded from Google Fonts on demand. Fonts could not be rendered in the build sandbox (no access to Google Fonts): only the switching logic is tested, not how each font looks.
