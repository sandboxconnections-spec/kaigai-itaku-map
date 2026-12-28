-- v43：活動報告がまだの学生へ、1日1回だけ自動で知らせる（2026-12-28）
-- 決まり
--   - はじめは「オフ」。運営（admin）が社内ツールでオンにするまで、だれにも送らない
--   - 送るのは学生の現地の時刻で、決めた時刻（初期値 18時）から3時間のあいだ。1人に1日1回だけ
--   - 送る相手：これまでに1回でも報告した学生のうち、きょうの分がまだの人。「休み」の報告も報告に数える
--   - 送らない相手：一度も報告していない（渡航前のことが多い）・帰国日を過ぎた・止めた・7日以上続けて報告がない（人が連絡する）
--   - 通知の文に、名前・企業名・報告の中身を入れない（ロック画面に出るため）
-- 表は誰も直接読めない。運営は下の関数だけ、自動の実行（service_role）は送るための2つの関数だけを使う
-- v21 と v13 のあとに流す。何度流しても同じになる。今ある表と行は変えない
begin;

create table if not exists public.report_remind_settings (
  id          boolean primary key default true check (id),        -- 1行だけ
  enabled     boolean not null default false,
  hour        int not null default 18 check (hour between 8 and 20),
  updated_at  timestamptz not null default now(),
  updated_by  text not null default ''
);
insert into public.report_remind_settings (id) values (true) on conflict (id) do nothing;

create table if not exists public.report_reminders (
  student_id  text not null references public.students(id) on delete cascade,
  report_date date not null,                                      -- 学生の現地の日付
  kind        text not null check (kind in ('report', 'gap')),    -- report＝きょうの分／gap＝2日以上続けて無い
  sent_at     timestamptz not null default now(),
  result      text not null default '' check (length(result) <= 40),
  primary key (student_id, report_date)
);
alter table public.report_remind_settings enable row level security;
alter table public.report_reminders enable row level security;
revoke all on public.report_remind_settings, public.report_reminders from anon, authenticated;

-- 学生ごとの、いまの状態（送る側と画面が同じ決まりを使う。直接は呼べない）
create or replace function public.report_remind_base(p_now timestamptz)
returns table (student_id text, local_ts timestamp, d date, state text, missed int, devices int)
language sql stable security definer set search_path = public as $$
  with s as (
    select st.id, (p_now at time zone coalesce(st.timezone, 'Asia/Bangkok')) as lt, st.return_date from public.students st where st.active
  ), r as (
    select s.*, s.lt::date as d,
           (select max(x.report_date) from public.daily_reports x where x.student_id = s.id and x.report_date < s.lt::date) as last_rep,
           exists (select 1 from public.daily_reports x where x.student_id = s.id and x.report_date = s.lt::date) as done,
           (select count(*)::int from public.web_push_subs w where w.student_id = s.id) as dev
      from s
  )
  select id, lt, d,
         case when done then 'done' when return_date is not null and return_date < d then 'home' when last_rep is null then 'never'
              when d - 1 - last_rep >= 7 then 'stopped' when dev = 0 then 'nopush' else 'auto' end,
         case when done or last_rep is null then 0 else (d - 1 - last_rep)::int end, dev
    from r;
$$;
revoke all on function public.report_remind_base(timestamptz) from public, anon, authenticated;

-- 送る関数（web-push）だけ：いま知らせる学生の宛先。取り出したときに「送った」の行を先に作るので、同時に2回動いても1回しか送らない
create or replace function public.report_remind_take(p_now timestamptz default now())
returns table (student_id text, report_date date, kind text, endpoint text, p256dh text, auth text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  return query
  with cfg as (select * from public.report_remind_settings where enabled),
  t as (
    insert into public.report_reminders as rr (student_id, report_date, kind, sent_at, result)
    select b.student_id, b.d, case when b.missed >= 2 then 'gap' else 'report' end, p_now, '送っている'
      from public.report_remind_base(p_now) b, cfg
     where b.state = 'auto' and extract(hour from b.local_ts)::int between cfg.hour and cfg.hour + 2
    on conflict (student_id, report_date) do nothing
    returning rr.student_id, rr.report_date, rr.kind
  )
  select t.student_id, t.report_date, t.kind, w.endpoint, w.p256dh, w.auth from t join public.web_push_subs w on w.student_id = t.student_id;
end $$;
revoke all on function public.report_remind_take(timestamptz) from public, anon, authenticated;
grant execute on function public.report_remind_take(timestamptz) to service_role;

-- 送った結果：もう無い宛先を消し、学生ごとの一言を残す。p_results は [{"student_id","report_date","result"}]
create or replace function public.report_remind_done(p_ok text[], p_gone text[], p_results jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update public.web_push_subs set last_ok_at = now(), fails = 0 where endpoint = any(coalesce(p_ok, '{}'));
  delete from public.web_push_subs where endpoint = any(coalesce(p_gone, '{}'));
  update public.report_reminders r set result = left(x.result, 40)
    from jsonb_to_recordset(coalesce(p_results, '[]'::jsonb)) as x(student_id text, report_date date, result text)
   where r.student_id = x.student_id and r.report_date = x.report_date;
  return true;
end $$;
revoke all on function public.report_remind_done(text[], text[], jsonb) from public, anon, authenticated;
grant execute on function public.report_remind_done(text[], text[], jsonb) to service_role;

-- 運営の画面：設定・学生ごとの状態・この14日の効き目（知らせたあと、その日のうちに報告した数）
create or replace function public.report_remind_view() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(public.is_internal(), false) then raise exception '運営だけが見られます'; end if;
  return jsonb_build_object(
    'enabled', (select enabled from public.report_remind_settings), 'hour', (select hour from public.report_remind_settings),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('student_id', b.student_id, 'state', b.state, 'missed', b.missed, 'sent_at', r.sent_at, 'result', coalesce(r.result, '')) order by b.student_id)
                        from public.report_remind_base(now()) b left join public.report_reminders r on r.student_id = b.student_id and r.report_date = b.d), '[]'::jsonb),
    'sent14', (select count(*) from public.report_reminders where sent_at > now() - interval '14 days' and result like '%台に送った'),
    'back14', (select count(*) from public.report_reminders r join public.daily_reports d on d.student_id = r.student_id and d.report_date = r.report_date and d.created_at > r.sent_at
                where r.sent_at > now() - interval '14 days' and r.result like '%台に送った'));
end $$;
revoke all on function public.report_remind_view() from public, anon;
grant execute on function public.report_remind_view() to authenticated;

create or replace function public.set_report_remind(p_enabled boolean, p_hour int) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.is_internal(), false) then raise exception '運営だけが変えられます'; end if;
  if p_enabled is null or p_hour is null or p_hour not between 8 and 20 then raise exception '時刻は8時から20時まで'; end if;
  update public.report_remind_settings set enabled = p_enabled, hour = p_hour, updated_at = now(), updated_by = lower(coalesce(auth.jwt() ->> 'email', ''))
   where id;   -- 1行だけの表。本番の API は、WHERE の無い UPDATE を断るため必ず書く
  return p_enabled;
end $$;
revoke all on function public.set_report_remind(boolean, int) from public, anon;
grant execute on function public.set_report_remind(boolean, int) to authenticated;

commit;
notify pgrst, 'reload schema';
