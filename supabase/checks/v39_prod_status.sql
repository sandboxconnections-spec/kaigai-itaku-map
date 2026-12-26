-- v39 が本番に入っているか（読むだけ）。流す前と後に実行する
select '表 project_goals' as "見るもの", case when to_regclass('public.project_goals') is null then 'まだない' else 'ある・RLS ' || (select case when relrowsecurity then 'on' else 'off（NG）' end from pg_class where oid = to_regclass('public.project_goals')) end as "結果"
union all select '決まり（ポリシー）の数', (select count(*)::text from pg_policies where schemaname = 'public' and tablename = 'project_goals')
union all select '学生に返す関数', case when to_regprocedure('public.my_research_purpose()') is null then 'まだない' else 'ある' end
union all select 'ログインなしの権限', coalesce((select string_agg(distinct privilege_type, '・') from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public' and table_name = 'project_goals'), 'なし')
union all select '参加企業の調査の件数', (select count(*)::text from public.projects);
