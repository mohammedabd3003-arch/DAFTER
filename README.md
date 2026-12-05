# DAFTER | دَفتر
Phase 1 (foundation, in progress). See docs/ARCHITECTURE.md.

## Run the tests
- Parser (Node 22.18+): `node --test tests/parse-entry.test.ts`
- Database (Postgres 16): create a DB, then run in order:
  `supabase/tests/00_stub_auth.sql`, `supabase/migrations/0001_init.sql`,
  grant privileges to `authenticated` (Supabase does this for you), then `supabase/tests/01_rls_and_money.sql`.
