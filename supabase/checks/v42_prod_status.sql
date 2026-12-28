-- v42 が本番に入っているか（読むだけ）。流す前と後に実行する
select '表 project_intake' as "見るもの", case when to_regclass('public.project_intake') is null then 'まだない' else 'ある・RLS ' || (select case when relrowsecurity then 'on' else 'off（NG）' end from pg_class where oid = to_regclass('public.project_intake')) end as "結果"
union all select '決まり（ポリシー）の数', (select count(*)::text from pg_policies where schemaname = 'public' and tablename = 'project_intake')
union all select 'ログインなしの権限', coalesce((select string_agg(distinct privilege_type, '・') from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public' and table_name = 'project_intake'), 'なし')
union all select '参加企業の調査の件数', (select count(*)::text from public.projects);
