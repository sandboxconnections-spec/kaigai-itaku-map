-- v51 の前とあとに流す（読むだけ・本文は出さない）
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'daily_reports' and column_name = 'written_at') as col,
  (select prosrc like '%7日より前の報告%' from pg_proc where oid = to_regprocedure('public.daily_reports_guard()')) as guard_new,
  (select count(*) from pg_trigger where tgrelid = 'public.daily_reports'::regclass and not tgisinternal) as trg,
  (select count(*) from pg_policies where tablename = 'daily_reports') as pol,
  (select count(*) from public.daily_reports) as reports,
  (select max(report_date) from public.daily_reports) as last_day;
