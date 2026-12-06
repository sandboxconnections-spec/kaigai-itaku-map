-- v24：学生の「わたしの活動」（就活に使える活動のまとめ）
-- ねらい：調査アプリでの活動を、数字と自分の言葉で残し、エントリーシートや面接で使えるようにする
-- 載せるもの：国・都市・期間、活動した日数、毎日の報告の日数、調査の種類ごとの件数（運営が確かめた数も）、値札の写真、聞き取り票の回答、
--             運営から出た課題と期限内に終えた数、担当した企業の「業種・商品分野」
-- 載せないもの：企業名（初期値で伏せる。企業の了承があれば別に考える）、調査の中身（分かったこと・価格）、位置、録音、写真そのもの
-- 振り返り（状況・課題・行動・結果）は学生本人だけが読み書きできる。運営にも見えない
-- 何度流しても同じ結果になる

create table if not exists public.student_reflections (
  student_id text primary key references public.students(id) on delete cascade,
  situation  text not null default '' check (char_length(situation) <= 400),   -- 状況：どこで・何をしたか
  task       text not null default '' check (char_length(task) <= 400),        -- 課題：何が難しかったか・目標
  action     text not null default '' check (char_length(action) <= 600),      -- 行動：自分が工夫したこと
  result     text not null default '' check (char_length(result) <= 400),      -- 結果：数字・学んだこと
  updated_at timestamptz not null default now()
);
alter table public.student_reflections enable row level security;
revoke all on public.student_reflections from anon, authenticated;   -- 直接は触れない。下の関数だけ

create or replace function public.my_reflection() returns public.student_reflections
language sql stable security definer set search_path = public as $$
  select * from public.student_reflections where student_id = public.my_student_id();
$$;
grant execute on function public.my_reflection() to authenticated;

create or replace function public.save_my_reflection(p_situation text, p_task text, p_action text, p_result text) returns boolean
language plpgsql security definer set search_path = public as $$
declare sid text := public.my_student_id();
  mask text := '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+|\+?\d[\d\s().-]{8,}\d';
begin
  if sid is null then raise exception '学生のログインが必要です'; end if;
  insert into public.student_reflections (student_id, situation, task, action, result, updated_at)
  values (sid, regexp_replace(coalesce(p_situation, ''), mask, '［伏せ字］', 'g'), regexp_replace(coalesce(p_task, ''), mask, '［伏せ字］', 'g'),
          regexp_replace(coalesce(p_action, ''), mask, '［伏せ字］', 'g'), regexp_replace(coalesce(p_result, ''), mask, '［伏せ字］', 'g'), now())
  on conflict (student_id) do update set situation = excluded.situation, task = excluded.task, action = excluded.action, result = excluded.result, updated_at = now();
  return true;
end $$;
grant execute on function public.save_my_reflection(text, text, text, text) to authenticated;

-- 自分の活動の数字（本人だけ）
create or replace function public.my_activity() returns jsonb
language sql stable security definer set search_path = public as $$
  with me as (select s.* from public.students s where s.id = public.my_student_id()),
  pj as (select p.* from public.projects p join public.project_students ps on ps.project_id = p.id join me on me.id = ps.student_id),
  rr as (select r.* from public.research_records r join me on me.id = r.student_id),
  ob as (select o.* from public.field_observations o join me on me.id = o.student_id),
  dr as (select d.* from public.daily_reports d join me on me.id = d.student_id),
  sv as (select x.* from public.survey_responses x join me on me.id = x.student_id),
  ta as (select a.*, (select min(t) from (select min(r.created_at) t from public.research_records r where r.student_id = a.student_id and r.plan_item_id = a.plan_item_id and r.created_at >= a.created_at
                                           union all select min(o.created_at) from public.field_observations o where o.student_id = a.student_id and o.plan_item_id = a.plan_item_id and o.created_at >= a.created_at) z) as first_at
         from public.task_assignments a join me on me.id = a.student_id where a.status <> '取り下げ'),
  days as (select (r.created_at at time zone coalesce((select timezone from me), 'Asia/Tokyo'))::date d from rr r
           union select (o.created_at at time zone coalesce((select timezone from me), 'Asia/Tokyo'))::date from ob o
           union select d.report_date from dr d where not d.is_off
           union select (x.created_at at time zone coalesce((select timezone from me), 'Asia/Tokyo'))::date from sv x)
  select case when not exists (select 1 from me) then null else jsonb_build_object(
    'display_name', (select display_name from me),
    'countries', coalesce((select jsonb_agg(distinct p.country) from pj p where coalesce(p.country, '') <> ''), '[]'::jsonb),
    'cities', coalesce((select jsonb_agg(distinct p.city) from pj p where coalesce(p.city, '') <> ''), '[]'::jsonb),
    'industries', coalesce((select jsonb_agg(distinct coalesce(nullif(p.industry, ''), '業種の記載なし')) from pj p), '[]'::jsonb),
    'companies', (select count(*) from pj),
    'first_day', (select min(d) from days), 'last_day', (select max(d) from days),
    'active_days', (select count(*) from days),
    'reports', (select count(*) from dr where not is_off),
    'records', (select coalesce(jsonb_object_agg(kind, jsonb_build_object('all', n, 'ok', ok)), '{}'::jsonb)
                from (select kind, count(*) n, count(*) filter (where status = '確認済み') ok from rr where status <> '差し戻し' group by kind) k),
    'photos', (select jsonb_build_object('all', count(*), 'ok', count(*) filter (where review_status = '確認済み')) from ob where coalesce(review_status, '未確認') <> '差し戻し'),
    'stores', (select count(distinct nullif(btrim(store), '')) from ob),
    'survey_answers', (select count(*) from sv),
    'assignments', (select jsonb_build_object('all', count(*), 'done', count(*) filter (where first_at is not null),
                      'on_time', count(*) filter (where first_at is not null and (first_at at time zone coalesce((select timezone from me), 'Asia/Tokyo'))::date <= due_on)) from ta)
  ) end;
$$;
grant execute on function public.my_activity() to authenticated;
