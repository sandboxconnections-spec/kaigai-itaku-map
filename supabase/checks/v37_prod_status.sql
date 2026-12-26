-- v37 が本番に入っているか（読むだけ）。流す前と後に実行して、案件の件数が同じことも見る
select '列 ' || c as "見るもの", case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cases' and column_name = c) then 'ある' else 'まだない' end as "結果"
from unnest(array['link_state', 'link_checked_at']) c
union all select 'URL を替えたら状態を消す仕組み', case when exists (select 1 from pg_trigger where tgname = 'trg_cases_link_reset') then 'ある' else 'まだない' end
union all select '案件の件数', (select count(*)::text from public.cases);
