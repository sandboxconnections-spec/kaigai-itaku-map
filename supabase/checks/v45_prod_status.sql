-- v45 が本番に入っているか（読むだけ）。流す前と後に実行する。氏名・連絡先の中身は出さない（件数だけ）
with t(n) as (values ('company_profiles'), ('project_meets'), ('company_meetings'))
select '表 ' || n as "見るもの", case when to_regclass('public.' || n) is null then 'まだない' else 'ある・RLS ' || (select case when relrowsecurity then 'on' else 'off（NG）' end from pg_class where oid = to_regclass('public.' || n)) end as "結果" from t
union all select '決まり（ポリシー）の数（5つ）', (select count(*)::text from pg_policies where schemaname = 'public' and tablename in ('company_profiles', 'project_meets', 'company_meetings'))
union all select 'ログインなしの権限', coalesce((select string_agg(distinct table_name || ' ' || privilege_type, '・') from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public' and table_name in ('company_profiles', 'project_meets', 'company_meetings', 'company_contacts')), 'なし')
union all select '名刺の列（3つ）', (select count(*)::text from information_schema.columns where table_schema = 'public' and table_name = 'company_contacts' and column_name in ('dept', 'met_on', 'is_main'))
union all select '名刺の表の決まり', coalesce((select string_agg(policyname || '：' || qual, '・') from pg_policies where schemaname = 'public' and tablename = 'company_contacts'), 'なし（NG）')
union all select '企業・調査・連絡先の件数', (select count(*) from public.companies) || '・' || (select count(*) from public.projects) || '・' || (select count(*) from public.company_contacts)
union all select '進行中の調査で、企業に URL がある', (select count(*) filter (where c.url <> '') || '／' || count(*) from public.projects p left join public.companies c on c.id = p.company_id where p.stage like 'STEP%');
