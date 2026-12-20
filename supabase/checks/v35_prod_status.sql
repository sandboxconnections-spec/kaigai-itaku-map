-- v35（EC の部屋）を本番に流す前と後に、SQL エディタで流して見る（読むだけ・何も変えない）
-- 前：1〜2 が「ある」、3〜6 が「ない／0」なら流してよい
-- 後：すべて「ある」・RLS on・決まり3つ・authenticated に読み書き・anon は無し
select '1 v34 の mask_contacts' as k, case when to_regprocedure('public.mask_contacts(text)') is null then 'ない（先に v34 を流す）' else 'ある' end as v
union all select '2 is_internal()', case when to_regprocedure('public.is_internal()') is null then 'ない' else 'ある' end
union all select '3 表 ' || t, case when to_regclass('public.' || t) is null then 'ない' else 'ある・RLS ' || (select case when relrowsecurity then 'on' else 'OFF' end from pg_class where oid = to_regclass('public.' || t)) end
  from unnest(array['ec_items', 'ec_copies', 'ec_fields']) t
union all select '4 決まり（policy）の数', count(*)::text from pg_policies where schemaname = 'public' and tablename in ('ec_items', 'ec_copies', 'ec_fields')
union all select '5 authenticated の権限', coalesce(string_agg(distinct privilege_type, ',' order by privilege_type), 'なし') from information_schema.role_table_grants where table_schema = 'public' and table_name in ('ec_items', 'ec_copies', 'ec_fields') and grantee = 'authenticated'
union all select '6 anon の権限（無しが正しい）', coalesce(string_agg(distinct privilege_type, ','), 'なし') from information_schema.role_table_grants where table_schema = 'public' and table_name in ('ec_items', 'ec_copies', 'ec_fields') and grantee = 'anon'
union all select '7 行の数（流した直後は 0・0・0）', case when to_regclass('public.ec_fields') is null then '表がまだない' else
  (select string_agg((xpath('/row/c/text()', query_to_xml('select count(*) as c from public.' || t, false, true, '')))[1]::text, '・' order by o)
     from unnest(array['ec_items', 'ec_copies', 'ec_fields']) with ordinality u(t, o)) end;
