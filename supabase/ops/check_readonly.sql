-- READ ONLY: one SELECT. Changes nothing and shows no user data. Safe to run at any time, before and after.
with m(item, label, ok) as (values
  ('0001', 'الجداول الأساسية', to_regclass('public.tasks') is not null and to_regclass('public.profiles') is not null and to_regclass('public.expenses') is not null),
  ('0002', 'صلاحيات الجداول', (select coalesce(bool_and(has_table_privilege('authenticated', to_regclass('public.tasks'), x)), false) from unnest(array['select','insert','update','delete']) x) and not coalesce(has_table_privilege('anon', to_regclass('public.tasks'), 'select'), false)),
  ('0003', 'تثبيت search_path', exists (select 1 from pg_proc where oid = to_regprocedure('public.month_summary(date)') and proconfig is not null)),
  ('0004', 'الإعداد والهوية (لازم للمرحلة 2)', exists (select 1 from information_schema.columns where table_schema='public' and table_name='user_preferences' and column_name='setup') and exists (select 1 from information_schema.columns where table_schema='public' and table_name='user_preferences' and column_name='setup_completed_at')),
  ('0005', 'الالتزامات وسجل التغييرات (لازم لـ 0016)', to_regclass('public.commitments') is not null and to_regclass('public.planned_expenses') is not null and to_regclass('public.change_log') is not null and to_regprocedure('public.log_change()') is not null),
  ('0006', 'صور الوصولات', exists (select 1 from information_schema.columns where table_schema='public' and table_name='expenses' and column_name='receipt_path') and exists (select 1 from storage.buckets where id = 'receipts')),
  ('0007', 'العائلة', to_regclass('public.family_members') is not null and to_regclass('public.household_tasks') is not null),
  ('0008', 'اشتراكات الإشعارات', to_regclass('public.push_subscriptions') is not null),
  ('0009', 'تذكيرات المهام (لازم للمرحلة 1)', exists (select 1 from information_schema.columns where table_schema='public' and table_name='tasks' and column_name='remind_at') and exists (select 1 from information_schema.columns where table_schema='public' and table_name='tasks' and column_name='remind_every_minutes')),
  ('0010', 'صلاحيات خدمة التذكير', coalesce(has_table_privilege('service_role', to_regclass('public.tasks'), 'update'), false)),
  ('0011', 'سعر الدولار', to_regclass('public.fx_rates') is not null and to_regclass('public.app_admins') is not null),
  ('0012', 'مزوّد السعر', exists (select 1 from information_schema.columns where table_schema='public' and table_name='fx_rates' and column_name='provider')),
  ('0013', 'مصادر السعر', to_regclass('public.fx_sources') is not null),
  ('0014', 'ناسي وأهلي', to_regclass('public.contacts') is not null and to_regclass('public.contact_logs') is not null and to_regclass('public.day_tags') is not null),
  ('0015', 'المهام المتكررة', exists (select 1 from information_schema.columns where table_schema='public' and table_name='tasks' and column_name='repeat_rule') and exists (select 1 from information_schema.columns where table_schema='public' and table_name='tasks' and column_name='repeat_day') and exists (select 1 from information_schema.columns where table_schema='public' and table_name='tasks' and column_name='series_id') and exists (select 1 from information_schema.columns where table_schema='public' and table_name='tasks' and column_name='remind_time') and exists (select 1 from pg_index where indexrelid = to_regclass('public.tasks_series_day_uq') and indisunique and indisvalid)),
  ('0016', 'إصلاح حذف الحساب', to_regprocedure('public.account_exists(uuid)') is not null and exists (select 1 from pg_proc where oid = to_regprocedure('public.log_change()') and prosrc like '%account_exists%')),
  ('0017', 'ملفات الأبناء والتقويم العائلي (لازم للمرحلة 3)', (select count(*) = 5 from unnest(array['member_events','edu_schedule','edu_grades','member_measures','member_photos']) x where to_regclass('public.' || x) is not null) and (select count(*) = 10 from information_schema.columns where table_schema='public' and ((table_name='contacts' and column_name in ('occasion','occasion_on')) or (table_name='family_members' and column_name in ('birth_date','life_stage','relation','color','details')) or (table_name in ('expenses','commitments','planned_expenses') and column_name='member_id'))) and exists (select 1 from pg_proc where oid = to_regprocedure('public.export_my_data()') and prosrc like '%member_events%')),
  ('0018', 'المسيرة الوظيفية والدوام (لازم للمرحلة 4)', (select count(*) = 5 from unnest(array['career_profile','career_records','career_tracks','work_patterns','work_overrides']) x where to_regclass('public.' || x) is not null) and to_regclass('public.work_overrides_day_uq') is not null and exists (select 1 from pg_proc where oid = to_regprocedure('public.export_my_data()') and prosrc like '%work_overrides%'))
), t as (
  select c.oid, c.relname::text as name, c.relrowsecurity as rls, (select count(*) from pg_policy p where p.polrelid = c.oid) as policies
  from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
)
select item as "البند", label as "الوصف", case when ok then '✅ منفّذ' else '❌ غير منفّذ' end as "الحالة" from m
union all select 'أمان 1', 'جداول بدون RLS (المطلوب: لا يوجد)', coalesce('⚠️ ' || string_agg(name, ', '), '✅ لا يوجد') from t where not rls
union all select 'أمان 2', 'جداول RLS بدون سياسة، أي مقفلة على المستخدمين (الطبيعي: fx_sources فقط)', coalesce(string_agg(name, ', '), 'لا يوجد') from t where rls and policies = 0
union all select 'أمان 3', 'جداول يوصلها زائر غير مسجّل (المطلوب: لا يوجد)', coalesce('⚠️ ' || string_agg(name, ', '), '✅ لا يوجد') from t where has_table_privilege('anon', oid, 'select, insert, update, delete')
union all select 'أمان 4', 'سياسات تشمل الزوار (المطلوب: لا يوجد)', coalesce('⚠️ ' || string_agg(tablename || '.' || policyname, ', '), '✅ لا يوجد') from pg_policies where schemaname = 'public' and roles && array['anon','public']::name[]
union all select 'أمان 5', 'سياسة جدول المهام', coalesce(string_agg(policyname || ': ' || coalesce(qual, '-') || ' / ' || coalesce(with_check, '-'), ' | '), '⚠️ لا توجد') from pg_policies where schemaname = 'public' and tablename = 'tasks'
order by 1;
