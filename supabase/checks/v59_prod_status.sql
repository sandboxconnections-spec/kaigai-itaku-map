-- v59 の前と後に流す（読むだけ）。1行の結果
select jsonb_build_object('v58', coalesce(has_table_privilege('service_role', to_regclass('public.news_items'), 'insert'), false),
  'v59', to_regclass('public.case_sheets') is not null and to_regclass('public.bid_profile') is not null and to_regclass('public.importer_skips') is not null,
  '足した列', (select count(*) from information_schema.columns where table_schema = 'public' and (table_name, column_name) in (('case_tracking','go'),('importers','address'),('importers','reg_nos'),('projects','outcome_samples'),('projects','outcome_quotes'),('projects','outcome_deals'),('projects','cite'))),
  'ログインなしで読めない', not coalesce(has_table_privilege('anon', to_regclass('public.case_sheets'), 'select'), false) and not coalesce(has_table_privilege('anon', to_regclass('public.bid_profile'), 'select'), false) and not coalesce(has_table_privilege('anon', to_regclass('public.importer_skips'), 'select'), false),
  '決まりの数', (select count(*) from pg_policies where schemaname = 'public' and tablename in ('case_sheets','bid_profile','importer_skips')),
  '案件', (select count(*) from public.cases), '名簿', (select count(*) from public.importers), 'ラベルの記録', (select count(*) from public.field_observations)) as status;
