-- v41 が本番に入っているか（読むだけ）。流す前と後に実行する
select 'まとめた記録の表' as "見るもの", case when to_regclass('public.plan_merges') is null then 'まだない' else 'ある・RLS ' || (select case when relrowsecurity then 'on' else 'off（NG）' end from pg_class where oid = to_regclass('public.plan_merges')) end as "結果"
union all select '決まり（ポリシー）の数（1 のはず）', (select count(*)::text from pg_policies where schemaname = 'public' and tablename = 'plan_merges')
union all select 'まとめる関数', case when to_regprocedure('public.merge_plan_items(text,text[],integer)') is null then 'まだない' else 'ある' end
union all select '戻す関数', case when to_regprocedure('public.undo_plan_merge(bigint)') is null then 'まだない' else 'ある' end
union all select '表を直接書ける権限（なしのはず）', coalesce((select string_agg(distinct grantee || ':' || privilege_type, '・') from information_schema.role_table_grants where table_schema = 'public' and table_name = 'plan_merges' and privilege_type <> 'SELECT' and grantee in ('anon', 'authenticated')), 'なし')
union all select 'ログインなしで関数を使える（なしのはず）', coalesce((select string_agg(p.proname, '・') from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('merge_plan_items', 'undo_plan_merge') and has_function_privilege('anon', p.oid, 'execute')), 'なし')
union all select '調査計画の課題の数（変わらないはず）', (select count(*)::text from public.research_plan_items)
union all select '学生に出した課題の数（変わらないはず）', (select count(*)::text from public.task_assignments)
union all select '課題が付いた記録の数（変わらないはず）', (select count(*)::text from public.research_records where plan_item_id is not null);
