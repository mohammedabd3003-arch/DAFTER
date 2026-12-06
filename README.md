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

## Web app (no-build) — status

Run: open `index.html` (preview mode if `app/config.js` keys are empty) or serve the folder (GitHub Pages).
**Before the live app works, run `supabase/migrations/0004_onboarding_setup.sql` in the Supabase SQL Editor.**

Implemented: welcome → sign-up/in → 6-step onboarding (autosave, skip, back, finish later) → personalized home
(sections appear only when data exists; hide/reorder in "customize") → hash-routed pages with back button:
`#/daily` (tasks: list/filter/search/new/detail/partial progress), `#/money` (summary, by category),
`#/money/expenses` (search/filter/sort/pagination table; detail/edit/delete), `#/money/income` (sources, record received), `#/account`.

Tested: parser unit tests (17); browser E2E in preview mode (desktop+mobile, light/dark); live code paths against a
**fake** Supabase client. NOT yet tested against the real Supabase from a browser. Not built yet: budgets, debts, savings,
goals/habits, calendar, reports, AI assistant, offline sync, English UI, React/Capacitor migration.
