-- READ ONLY: number of rows per table. Run before and after and compare. Needs 0001-0014.
select 'auth.users' as "الجدول", count(*) as "العدد" from auth.users
union all select 'profiles', count(*) from public.profiles
union all select 'user_preferences', count(*) from public.user_preferences
union all select 'tasks', count(*) from public.tasks
union all select 'expenses', count(*) from public.expenses
union all select 'income_sources', count(*) from public.income_sources
union all select 'income_transactions', count(*) from public.income_transactions
union all select 'budgets', count(*) from public.budgets
union all select 'debts', count(*) from public.debts
union all select 'debt_payments', count(*) from public.debt_payments
union all select 'savings_goals', count(*) from public.savings_goals
union all select 'savings_contributions', count(*) from public.savings_contributions
union all select 'commitments', count(*) from public.commitments
union all select 'commitment_payments', count(*) from public.commitment_payments
union all select 'planned_expenses', count(*) from public.planned_expenses
union all select 'family_members', count(*) from public.family_members
union all select 'household_tasks', count(*) from public.household_tasks
union all select 'contacts', count(*) from public.contacts
union all select 'contact_logs', count(*) from public.contact_logs
union all select 'day_tags', count(*) from public.day_tags
union all select 'change_log', count(*) from public.change_log
order by 1;
