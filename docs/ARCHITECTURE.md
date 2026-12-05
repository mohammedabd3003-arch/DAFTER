# DAFTER | دَفتر — Architecture Plan (v0.1)

## 1. Principles
1. **Iraqi-first, not translated**: IQD, Saturday week start, Asia/Baghdad, Iraqi categories (المولد الأهلي، الأقساط…), Iraqi dialect input.
2. **Money is never guessed**: expected ≠ due ≠ received. Only `received` income counts as money in hand. Debt repayments live only in `debt_payments`, never also in `expenses`.
3. **Never save a guess**: the quick-entry parser returns a draft; anything ambiguous (`needsConfirmation`) must be confirmed by the user.
4. **Privacy by construction**: Row Level Security forced on every table; AI gets personal data only after `user_preferences.ai_consent`; no keys in the client.
5. **Offline-safe**: every row has `client_id` (device-generated UUID) with a unique index per user, so a retried sync can never double-insert. Soft delete (`deleted_at`) lets deletions sync.

## 2. Stack
| Layer | Choice |
|---|---|
| UI | React + TypeScript + Tailwind (RTL-native using logical properties `ms-/me-/ps-/pe-`), Recharts |
| Fonts | IBM Plex Sans Arabic (primary), Tajawal fallback |
| Mobile | Capacitor (Android, iOS) from the same web build |
| Backend | Supabase: Postgres, Auth, Storage, Edge Functions |
| AI | Supabase Edge Function proxy → AI API (structured outputs + tool calling). Key lives only in function secrets |
| Offline | IndexedDB queue (outbox) → idempotent upsert by `(user_id, client_id)` → last-write-wins on `updated_at` |
| Push | Capacitor Push + scheduled Edge Function (reports, reminders) |

## 3. Repository layout
```
dafter/
  docs/ARCHITECTURE.md
  supabase/
    migrations/0001_init.sql        # 24 tables, indexes, RLS, triggers, export/delete functions
    tests/00_stub_auth.sql          # test-only auth stand-in
    tests/01_rls_and_money.sql      # isolation + money-correctness tests (real Postgres 16)
    functions/                      # (Phase 4) ai-assistant, weekly-report
  src/
    lib/parse-entry.ts              # Iraqi quick-entry parser (offline, deterministic)
    app/ features/{tasks,money,goals,habits,calendar,reports,assistant}/   # (Phases 1–4)
    i18n/ (ar default, ar-iq light tone, en)  theme/ (light/dark tokens)
  tests/parse-entry.test.ts
```

## 4. Data model (all user tables carry `user_id`, `client_id`, `created_at/updated_at/deleted_at`)
- **Identity**: `profiles`, `user_preferences` (currency, display mode digits/words, tone formal/iraqi_light/english, week_start=6, timezone, theme, ai_consent).
- **Income**: `income_sources` (kind, frequency, pay_day) → `income_transactions` (status expected/due/received/cancelled; `received` requires `received_date`).
- **Spending**: `expense_categories` (nature essential/optional/recurring_commitment; 25 Iraqi defaults seeded on signup) → `expenses`; `budgets` (overall or per category, one per month); `debts` → `debt_payments`; `savings_goals` → `savings_contributions`.
- **Productivity**: `tasks` (+`subtasks`, `task_history` for the end-of-day review: done/partial/not_done/postponed + reason), `goals` → `goal_milestones`, `habits` → `habit_logs`, `calendar_events`, `daily_reviews`.
- **Intelligence**: `reports` (JSON payload per period), `behavioral_insights` (stores confidence + analysed period + sample size), `ai_conversations`, `notifications`.
- **Cross-user safety**: child references are composite `(parent_id, user_id)` foreign keys, so a row can never point at another user's parent even if RLS were misconfigured.
- **Derived numbers** in SQL, not the client: `month_summary()` (SECURITY INVOKER, so RLS applies). `export_my_data()` and `delete_my_account()` cover export and deletion.

## 5. Quick entry & AI
1. `parse-entry` runs on-device first (amounts incl. ألف/آلاف/مليون/ونص/ربع, Arabic-Indic digits, باچر/امس, category keywords, appointment times).
2. If the draft is `high` confidence the UI shows a one-tap confirm card; otherwise it asks the specific missing/ambiguous field.
3. Free-form questions ("شكد صرفت هذا الأسبوع؟") go to the AI Edge Function only if `ai_consent = true`; the function receives aggregates computed in SQL, not raw rows, wherever possible, and answers from them. Insights below a minimum sample size are not generated.

## 6. Phases and gates
| Phase | Scope | Gate (must pass before next) |
|---|---|---|
| 1 | Identity/brand, auth, DB + RLS, dashboard shell | RLS + money SQL tests (done), auth flow e2e |
| 2 | Tasks, calendar, goals, habits | task review %, week-start Saturday tests |
| 3 | Income, expenses, budgets, savings, debts | acceptance list in §19 of the brief |
| 4 | Reports, analytics, AI assistant | report comparison tests, AI consent tests |
| 5 | Notifications, sync, offline | two-device sync + offline replay tests |
| 6 | Android/iOS, final tests, release prep | full acceptance run |

## 7. Needs from you (not faked)
- A Supabase project (URL + anon key) to run migrations and test Auth/sync end-to-end.
- An AI API key for Phase 4 (stored as an Edge Function secret only).
- Apple/Google developer accounts and a push provider for Phase 5–6.
- Payment method for Iraq (deferred, per the brief).
