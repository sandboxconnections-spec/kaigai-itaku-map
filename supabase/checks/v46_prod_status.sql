-- v46 が本番に入っているか（読むだけ）。流す前と後に実行する
select '受け入れシートの新しい列（4のはず）' as "見るもの", (select count(*)::text from information_schema.columns where table_schema = 'public' and table_name = 'project_intake' and column_name in ('years', 'exp', 'fair_wish', 'road')) as "結果"
union all select '受け入れシートの行', (select count(*)::text from public.project_intake)
union all select '足した展示会（9のはず）', (select count(*)::text from public.fairs where id like 'm\_%')
union all select '展示会の全部の件数', (select count(*)::text from public.fairs)
union all select '受け入れシートのポリシー', (select count(*)::text from pg_policies where schemaname = 'public' and tablename = 'project_intake')
union all select 'ログインなしの権限', coalesce((select string_agg(distinct privilege_type, '・') from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public' and table_name = 'project_intake'), 'なし');
