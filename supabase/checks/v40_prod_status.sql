-- v40 が本番に入っているか（読むだけ）。流す前と後に実行する
select t as "見るもの", case when to_regclass('public.' || t) is null then 'まだない' else 'ある・RLS ' || (select case when relrowsecurity then 'on' else 'off（NG）' end from pg_class where oid = to_regclass('public.' || t)) end as "結果" from unnest(array['ec_stock', 'ec_stock_moves']) t
union all select '決まり（ポリシー）の数（2 のはず）', (select count(*)::text from pg_policies where schemaname = 'public' and tablename in ('ec_stock', 'ec_stock_moves'))
union all select '数を変える関数', case when to_regprocedure('public.ec_stock_apply(text,jsonb,text)') is null then 'まだない' else 'ある' end
union all select '在庫の数を直接書ける権限（なしのはず）', coalesce((select string_agg(distinct grantee || ':' || privilege_type, '・') from information_schema.column_privileges where table_schema = 'public' and table_name = 'ec_stock' and column_name = 'qty' and privilege_type in ('INSERT', 'UPDATE') and grantee in ('anon', 'authenticated')), 'なし')
union all select 'ログインなしの権限（なしのはず）', coalesce((select string_agg(distinct privilege_type, '・') from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public' and table_name in ('ec_stock', 'ec_stock_moves')), 'なし')
union all select '商品の件数', (select count(*)::text from public.products)
union all select 'EC に載せている商品の件数', (select count(*)::text from public.ec_items);
