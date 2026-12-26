-- v38 が本番に入っているか（読むだけ）。流す前と後に実行する
select '表 ' || t as "見るもの", case when to_regclass('public.' || t) is null then 'まだない' else 'ある・RLS ' || (select case when relrowsecurity then 'on' else 'off（NG）' end from pg_class where oid = to_regclass('public.' || t)) end as "結果"
from unnest(array['month_notes', 'delivery_checks']) t
union all select '決まり（ポリシー）の数', (select count(*)::text from pg_policies where schemaname = 'public' and tablename in ('month_notes', 'delivery_checks'))
union all select 'ログインなしの権限', coalesce((select string_agg(distinct privilege_type, '・') from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public' and table_name in ('month_notes', 'delivery_checks')), 'なし')
union all select '参加企業の調査の件数', (select count(*)::text from public.projects);
