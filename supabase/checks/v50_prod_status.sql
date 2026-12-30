-- v50 の前とあとに流す（読むだけ）
select to_regclass('public.fair_roads') is not null as tbl,
  (select count(*) from pg_policies where tablename = 'fair_roads') as pol,
  coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.fair_roads')), false) as rls,
  (select count(*) from information_schema.role_table_grants where table_schema = 'public' and table_name = 'fair_roads' and grantee = 'anon') as anon,
  (select string_agg(privilege_type, ',' order by privilege_type) from information_schema.role_table_grants where table_schema = 'public' and table_name = 'fair_roads' and grantee = 'authenticated') as auth,
  (select count(*) from public.projects) as projects;
