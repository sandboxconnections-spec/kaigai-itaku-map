-- v19：毎朝の活動報告が途絶えた学生を、運営の「今日の確認」に出す（安否の早期発見）
-- 決まり
--   - 日付は学生ごとの現地の日付（student_local_date）で数える。「休み」の報告も報告に数える
--   - 「きのうと、おととい」の2日続けて報告が無い学生を出す（きょうの分は、朝まだ出していないだけかもしれないので数えない）
--   - 一度も報告していない学生は出さない（まだ渡航前のことが多い）。帰国日を過ぎた学生・止めた学生も出さない
--   - 見られるのは運営（is_internal）だけ。①②（留学アプリ）の個人情報は使わない
-- 何度流しても同じ結果になる
create or replace function public.student_report_gaps()
returns table (student_id text, local_date date, last_report date, missed_days int)
language sql stable security definer set search_path = public as $$
  with s as (
    select st.id, public.student_local_date(st.id) as d, st.return_date
      from public.students st
     where st.active and public.is_internal()
  ), last as (
    select s.id, s.d, s.return_date, max(r.report_date) filter (where r.report_date < s.d) as last_before_today,
           bool_or(r.report_date = s.d) as today_done
      from s left join public.daily_reports r on r.student_id = s.id
     group by s.id, s.d, s.return_date
  )
  select id, d, last_before_today, (d - 1 - last_before_today)::int
    from last
   where last_before_today is not null
     and not coalesce(today_done, false)
     and (return_date is null or return_date >= d)
     and d - 1 - last_before_today >= 2
   order by (d - 1 - last_before_today) desc, id;
$$;
revoke all on function public.student_report_gaps() from public, anon;
grant execute on function public.student_report_gaps() to authenticated;
