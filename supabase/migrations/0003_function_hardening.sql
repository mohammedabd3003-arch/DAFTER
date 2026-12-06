-- DAFTER | Phase 1 — pin search_path on functions (fixes Security Advisor "Function Search Path Mutable").
-- A fixed search_path stops a malicious schema/object from hijacking unqualified names inside a function.

alter function public.set_updated_at() set search_path = '';
alter function public.export_my_data() set search_path = '';        -- all table names inside are schema-qualified
alter function public.month_summary(date) set search_path = public; -- uses unqualified table names, so pin to public

-- Not changed on purpose:
-- public.delete_my_account() is SECURITY DEFINER and callable by signed-in users: that IS the "delete my account"
-- feature. It only ever deletes auth.uid() and refuses when not signed in.
