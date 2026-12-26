-- v36（調査の型）を本番に流す前と後に、SQL エディタで流して見る（読むだけ・何も変えない）
-- 前：1 が「ない」×2、2 が今の件数。後：1 が「ある」×2、2 の件数が同じ、3 が 2、4 は「未定」だけ
select '1 列 ' || c as k, case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'projects' and column_name = c) then 'ある' else 'ない' end as v from unnest(array['survey_type', 'type_check']) c
union all select '2 調査の件数', count(*)::text from public.projects
union all select '3 決まり（check）の数', count(*)::text from pg_constraint where conrelid = 'public.projects'::regclass and conname in ('projects_survey_type_check', 'projects_type_check_ok')
union all select '4 型ごとの件数 ' || t, n::text from (select coalesce(nullif(to_jsonb(p) ->> 'survey_type', ''), '未定') as t, count(*) as n from public.projects p group by 1) x
order by 1;
