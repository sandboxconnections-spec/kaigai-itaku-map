-- v56 の前と後に流す（読むだけ・企業名とメールは出さない）。1行の結果
select jsonb_build_object(
  'v56', to_regclass('public.news_issues') is not null,
  'public_news', to_regprocedure('public.public_news(text)') is not null,
  'ログインなしで表が読めない', not coalesce(has_table_privilege('anon', to_regclass('public.news_issues'), 'select'), false) and not coalesce(has_table_privilege('anon', to_regclass('public.news_recipients'), 'select'), false),
  '企業', (select count(*) from public.companies),
  '調査をした企業（企業の番号あり）', (select count(distinct company_id) from public.projects where company_id is not null and stage in ('契約','STEP1','STEP2','STEP3','STEP4','STEP5','納品完了')),
  '調査をしたが企業の番号が無い行', (select count(*) from public.projects where company_id is null and stage in ('契約','STEP1','STEP2','STEP3','STEP4','STEP5','納品完了')),
  'そのうちメールの入った名刺がある企業', (select count(distinct p.company_id) from public.projects p join public.company_contacts c on c.company_id = p.company_id and c.email <> '' where p.stage in ('契約','STEP1','STEP2','STEP3','STEP4','STEP5','納品完了')),
  '名刺', (select count(*) from public.company_contacts)
) as status;
