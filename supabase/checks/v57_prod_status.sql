-- v57 の前と後に流す（読むだけ）。1行の結果
select jsonb_build_object('v57', to_regclass('public.news_items') is not null, 'v56', to_regclass('public.news_issues') is not null,
  'ログインなしで読めない', not coalesce(has_table_privilege('anon', to_regclass('public.news_items'), 'select'), false),
  '消せない', not coalesce(has_table_privilege('authenticated', to_regclass('public.news_items'), 'delete'), false),
  '決まりの数', (select count(*) from pg_policies where schemaname = 'public' and tablename = 'news_items')) as status;
