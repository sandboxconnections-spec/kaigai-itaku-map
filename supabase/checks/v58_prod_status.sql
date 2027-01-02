-- v58 の前と後に流す（読むだけ）。1行の結果
select jsonb_build_object('v57', to_regclass('public.news_items') is not null,
  'v58', coalesce(has_table_privilege('service_role', to_regclass('public.news_items'), 'insert'), false) and not coalesce(has_table_privilege('service_role', to_regclass('public.news_items'), 'update'), true),
  'ニュース', (select count(*) from public.news_items), '確認済み', (select count(*) from public.news_items where status = '確認済み')) as status;
