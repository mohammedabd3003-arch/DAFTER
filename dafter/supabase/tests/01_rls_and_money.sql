-- Run after 00_stub_auth.sql + migrations. Any failed assertion aborts with an exception.
\set ON_ERROR_STOP on
create or replace function pg_temp.expect_fail(sql text, label text) returns void language plpgsql as $$
begin
  begin execute sql; exception when others then raise notice 'PASS  %  (%)', label, sqlerrm; return; end;
  raise exception 'FAIL  % — statement succeeded but should have failed', label;
end $$;
grant execute on function pg_temp.expect_fail(text,text) to public;

insert into auth.users (id, raw_user_meta_data) values
 ('aaaaaaaa-0000-0000-0000-000000000001', '{"display_name":"A"}'),
 ('bbbbbbbb-0000-0000-0000-000000000002', '{"display_name":"B"}');

do $$ begin
  assert (select count(*) from public.profiles) = 2, 'profiles bootstrap';
  assert (select count(*) from public.user_preferences where currency='IQD' and week_start=6 and timezone='Asia/Baghdad' and ai_consent=false) = 2, 'prefs defaults';
  assert (select count(*) from public.expense_categories where user_id='aaaaaaaa-0000-0000-0000-000000000001') = 25, 'default categories';
  raise notice 'PASS  bootstrap: profile, prefs (IQD, Saturday, Baghdad, AI consent off), 25 categories';
end $$;

-- ---- act as user A
set role authenticated;
select set_config('request.jwt.sub','aaaaaaaa-0000-0000-0000-000000000001', false);

insert into public.income_sources (id, name, kind, frequency, expected_amount, pay_day)
 values ('a1000000-0000-0000-0000-000000000001','راتب حكومي','gov_salary','monthly',1000000,1);
insert into public.income_sources (id, name, kind, frequency, expected_amount)
 values ('a1000000-0000-0000-0000-000000000002','عمل إضافي','weekly','weekly',200000);

insert into public.income_transactions (source_id, amount, status, received_date)
 values ('a1000000-0000-0000-0000-000000000001', 1000000, 'received', current_date);
insert into public.income_transactions (source_id, amount, status, expected_date)
 values ('a1000000-0000-0000-0000-000000000002', 200000, 'expected', current_date);

insert into public.expenses (amount, description, category_id)
 select 15000, 'غداء', id from public.expense_categories where name='المطاعم';
insert into public.expenses (amount, description, category_id)
 select 10000, 'بنزين', id from public.expense_categories where name='البنزين';

insert into public.debts (id, name, kind, principal, installment_amount)
 values ('d1000000-0000-0000-0000-000000000001','قسط السيارة','installment',6000000,150000);
insert into public.debt_payments (debt_id, amount) values ('d1000000-0000-0000-0000-000000000001', 150000);

insert into public.savings_goals (id, name, target_amount) values ('e1000000-0000-0000-0000-000000000001','احتياطي',3000000);
insert into public.savings_contributions (savings_goal_id, amount) values ('e1000000-0000-0000-0000-000000000001', 50000);

do $$ declare s record; begin
  select * into s from public.month_summary();
  assert s.income_received = 1000000, 'received counts only received: '||s.income_received;
  assert s.income_pending  = 200000,  'expected income is NOT money in hand: '||s.income_pending;
  assert s.expenses_total  = 25000,   'expenses';
  assert s.debt_paid       = 150000,  'debt payment separate from expenses';
  assert s.savings_added   = 50000,   'savings';
  assert s.remaining       = 775000,  'remaining = 1,000,000 - 25,000 - 150,000 - 50,000 = '||s.remaining;
  raise notice 'PASS  month_summary: received 1,000,000 | pending 200,000 (not counted) | expenses 25,000 | debt 150,000 | savings 50,000 | remaining 775,000';
end $$;

-- received without a date is rejected; expected income cannot be silently "received"
select pg_temp.expect_fail($q$insert into public.income_transactions (amount,status) values (5,'received')$q$, 'received needs received_date');
-- non-positive amounts rejected
select pg_temp.expect_fail($q$insert into public.expenses (amount) values (0)$q$, 'expense amount must be > 0');
-- idempotent sync: same client_id twice is rejected, not duplicated
insert into public.expenses (client_id, amount, description) values ('c1000000-0000-0000-0000-000000000001', 5000, 'شاي');
select pg_temp.expect_fail($q$insert into public.expenses (client_id, amount, description) values ('c1000000-0000-0000-0000-000000000001', 5000, 'شاي')$q$, 'retry of same client_id is not double-counted');
-- budget uniqueness (overall budget per month)
insert into public.budgets (month, limit_amount) values (date_trunc('month', current_date)::date, 800000);
select pg_temp.expect_fail($q$insert into public.budgets (month, limit_amount) values (date_trunc('month', current_date)::date, 1)$q$, 'one overall budget per month');
select pg_temp.expect_fail($q$insert into public.tasks (title, completion_pct) values ('x', 101)$q$, 'completion_pct <= 100');

-- ---- act as user B
select set_config('request.jwt.sub','bbbbbbbb-0000-0000-0000-000000000002', false);
do $$ begin
  assert (select count(*) from public.expenses) = 0, 'B sees no expenses of A';
  assert (select count(*) from public.income_transactions) = 0, 'B sees no income of A';
  assert (select count(*) from public.debts) = 0, 'B sees no debts of A';
  assert (select count(*) from public.profiles) = 1, 'B sees only own profile';
  assert (select count(*) from public.expense_categories) = 25, 'B sees only own categories';
  raise notice 'PASS  B cannot read any of A''s rows';
end $$;

do $$ declare n int; begin
  update public.expenses set amount = 1 where true;      get diagnostics n = row_count; assert n = 0, 'B update touches nothing';
  delete from public.debts where true;                    get diagnostics n = row_count; assert n = 0, 'B delete touches nothing';
  raise notice 'PASS  B cannot update or delete A''s rows';
end $$;

select pg_temp.expect_fail($q$insert into public.expenses (user_id, amount) values ('aaaaaaaa-0000-0000-0000-000000000001', 1)$q$, 'B cannot insert rows owned by A');
select pg_temp.expect_fail($q$insert into public.profiles (id) values ('aaaaaaaa-0000-0000-0000-000000000001')$q$, 'B cannot create A''s profile');
-- B tries to attach own expense to A's category / A's debt
select pg_temp.expect_fail($q$insert into public.expenses (amount, category_id) select 1, id from (select id from public.expense_categories limit 1) x
   union all select 1, 'a1000000-0000-0000-0000-000000000001'$q$, 'cross-user category reference blocked');
select pg_temp.expect_fail($q$insert into public.debt_payments (debt_id, amount) values ('d1000000-0000-0000-0000-000000000001', 1)$q$, 'cross-user debt reference blocked');

do $$ declare j jsonb; begin
  j := public.export_my_data();
  assert jsonb_array_length(j->'expenses') = 0 and jsonb_array_length(j->'debts') = 0, 'B export has none of A''s data';
  assert jsonb_array_length(j->'expense_categories') = 25, 'B export has own categories';
  raise notice 'PASS  export_my_data returns only the caller''s data';
end $$;

-- anon has no access at all
reset role; set role anon;
select pg_temp.expect_fail($q$select count(*) from public.expenses$q$, 'anon cannot read tables');
reset role;

-- ---- A exports, then deletes the account: everything cascades
set role authenticated;
select set_config('request.jwt.sub','aaaaaaaa-0000-0000-0000-000000000001', false);
do $$ declare j jsonb; begin
  j := public.export_my_data();
  assert jsonb_array_length(j->'expenses') = 3 and jsonb_array_length(j->'debt_payments') = 1, 'A export complete';
  raise notice 'PASS  A export: 3 expenses, 1 debt payment';
end $$;
select public.delete_my_account();
reset role;
do $$ declare c bigint; begin
  select (select count(*) from public.expenses where user_id='aaaaaaaa-0000-0000-0000-000000000001')
       + (select count(*) from public.income_transactions where user_id='aaaaaaaa-0000-0000-0000-000000000001')
       + (select count(*) from public.expense_categories where user_id='aaaaaaaa-0000-0000-0000-000000000001')
       + (select count(*) from public.profiles where id='aaaaaaaa-0000-0000-0000-000000000001') into c;
  assert c = 0, 'account deletion leaves rows: '||c;
  assert (select count(*) from public.expenses) = 0 and (select count(*) from public.profiles) = 1, 'B untouched';
  raise notice 'PASS  delete_my_account removes all of A''s data; B untouched';
end $$;
select 'ALL RLS/MONEY TESTS PASSED' as result;
