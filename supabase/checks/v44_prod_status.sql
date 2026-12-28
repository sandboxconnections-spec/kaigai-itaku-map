-- v44 が本番に入っているか（読むだけ）。流す前と後に実行する
select '表 student_meetings' as "見るもの", case when to_regclass('public.student_meetings') is null then 'まだない' else 'ある・RLS ' || (select case when relrowsecurity then 'on' else 'off（NG）' end from pg_class where oid = to_regclass('public.student_meetings')) end as "結果"
union all select '表 meeting_form', case when to_regclass('public.meeting_form') is null then 'まだない' else 'ある・RLS ' || (select case when relrowsecurity then 'on' else 'off（NG）' end from pg_class where oid = to_regclass('public.meeting_form')) end
union all select '決まり（ポリシー）の数（2つ）', (select count(*)::text from pg_policies where schemaname = 'public' and tablename in ('student_meetings', 'meeting_form'))
union all select 'ログインなしの権限', coalesce((select string_agg(distinct privilege_type, '・') from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public' and table_name in ('student_meetings', 'meeting_form')), 'なし')
union all select '学生の人数', (select count(*)::text from public.students);
