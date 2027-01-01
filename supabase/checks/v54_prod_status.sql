-- v54 の前とあとに流す（読むだけ・企業名は出さない）
select (select string_agg(id || ':' || status || ':' || coalesce(price_yen::text, '-'), ' ' order by sort) from public.service_menu) as menu,
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'intel_contracts' and column_name in ('company_name', 'yearly_yen')) as cols,
  (select is_nullable from information_schema.columns where table_schema = 'public' and table_name = 'intel_contracts' and column_name = 'project_id') as pid_null,
  (select (pg_get_functiondef('public.notice_contracts_check()'::regprocedure) like '%30社まで%')) as cap30,
  (select prosecdef from pg_proc where oid = 'public.notice_contracts_check()'::regprocedure) as definer,
  (select count(*) from public.intel_contracts) as intel, (select count(*) from public.notice_contracts) as notices, (select count(*) from public.research_records) as records;
