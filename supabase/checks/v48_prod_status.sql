-- v48 が本番に入っているか（読むだけ）。流す前と後に実行する
select '1枚のまとめの列（2のはず）' as "見るもの", (select count(*)::text from information_schema.columns where table_schema = 'public' and table_name = 'subsidies' and column_name in ('sheet', 'sheet_on')) as "結果"
union all select '補助金の件数', (select count(*)::text from public.subsidies)
union all select 'ポリシー（5のはず）', (select count(*)::text from pg_policies where schemaname = 'public' and tablename in ('subsidies', 'subsidy_runs'));
