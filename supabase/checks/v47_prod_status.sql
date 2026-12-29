-- v47 が本番に入っているか（読むだけ）。流す前と後に実行する
select '補助金の表（2のはず）' as "見るもの", (select count(*)::text from information_schema.tables where table_schema = 'public' and table_name in ('subsidies', 'subsidy_runs')) as "結果"
union all select 'ポリシー（5のはず）', (select count(*)::text from pg_policies where schemaname = 'public' and tablename in ('subsidies', 'subsidy_runs'))
union all select '行の守り（2のはず）', (select count(*)::text from pg_class where relrowsecurity and oid in (to_regclass('public.subsidies'), to_regclass('public.subsidy_runs')))
union all select 'ログインなしの権限', coalesce((select string_agg(distinct privilege_type, '・') from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public' and table_name in ('subsidies', 'subsidy_runs')), 'なし');
