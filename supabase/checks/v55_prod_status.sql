-- v55 の前と後に流す（読むだけ・人のメールは出さない）。1行の結果
select jsonb_build_object(
  'v55', to_regclass('public.mfa_rules') is not null,
  'my_role が6桁を見る', pg_get_functiondef('public.my_role()'::regprocedure) like '%mfa_ok%',
  'is_internal が my_role を通る', pg_get_functiondef('public.is_internal()'::regprocedure) like '%my_role()%',
  '利用中の運営', (select count(*) from public.members where role = 'admin' and active),
  '利用中の協力会社', (select count(*) from public.members where role = 'partner' and active),
  '利用中なのにアカウントがまだ無い人', (select count(*) from public.members m where m.role <> 'student' and m.active and not exists (select 1 from auth.users u where lower(u.email) = lower(m.email))),
  '二段階認証を登録した運営・協力会社', (select count(distinct f.user_id) from auth.mfa_factors f join auth.users u on u.id = f.user_id join public.members m on lower(m.email) = lower(u.email) where f.status::text = 'verified' and m.role <> 'student'),
  '外す権限', has_table_privilege('auth.mfa_factors', 'delete') and has_table_privilege('auth.sessions', 'delete'),
  '学生', (select count(*) from public.members where role = 'student' and active),
  '記録', (select count(*) from public.research_records)
) as status;
