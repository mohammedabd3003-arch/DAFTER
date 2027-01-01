-- READ ONLY: one SELECT. Changes nothing, shows no message, no name and no secret. Which reminder jobs exist and when they last ran.
with want(k, label, utc) as (values ('morning','رسالة الصباح (8 صباحاً)','0 5 * * *'), ('evening','رسالة المساء (8 مساءً)','0 17 * * *'), ('tick','تذكير المهام (كل 5 دقايق)','*/5 * * * *'), ('review','مراجعة الأسبوع (الخميس 6:30 مساءً)','30 15 * * 4')),
j as (select jobid, schedule, active, case when command ~ 'kind[^a-z]{1,8}(morning|evening|tick|review|test)' then substring(command from 'kind[^a-z]{1,8}(morning|evening|tick|review|test)') else 'morning' end as k from cron.job where command like '%send-reminders%')
select w.label as "الشي", case when j.jobid is null then '❌ ماكو موعد' when not j.active then '⏸️ موقّف' else '✅ شغّال' end as "الحالة", coalesce(j.schedule, 'المطلوب: ' || w.utc) as "التوقيت UTC",
  coalesce((select to_char(max(d.start_time) at time zone 'Asia/Baghdad', 'YYYY-MM-DD HH24:MI') from cron.job_run_details d where d.jobid = j.jobid), '—') as "آخر تشغيل (بغداد)"
from want w left join j on j.k = w.k
union all select 'الأجهزة المسجلة للتنبيهات', (select count(*)::text from public.push_subscriptions where deleted_at is null), '', '';
