-- v53 の前とあとに流す（読むだけ・中身は出さない）
select (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('fx_monthly', 'student_expenses')) as tables,
  (select count(*) from pg_policies where schemaname = 'public' and tablename in ('fx_monthly', 'student_expenses')) as policies,
  (select count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relname = 'student_expenses' and not t.tgisinternal) as triggers,
  (to_regprocedure('public.review_expense(text,text,text)') is not null)::int + (to_regprocedure('public.pay_expenses(text[],date)') is not null)::int as functions,
  (select count(*) from public.students) as students, (select count(*) from public.research_records) as records;
