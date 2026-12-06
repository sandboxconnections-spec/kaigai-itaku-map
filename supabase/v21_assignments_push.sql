-- v21：担当学生への課題の配信（期限つき）と、学生アプリへのプッシュ通知（Web プッシュ）
-- ねらい：報告書の空の項目を、担当学生に「いつまでに」で出し、通知で気づいてもらう。期限を過ぎて記録が無ければ運営の「今日の確認」に出す
-- しくみ
--   task_assignments：1人の学生に出した課題（調査計画の1行・期限・ひとこと）。出すのは運営（is_internal）だけ。学生は自分の分だけ読める
--   web_push_subs：学生の端末の通知の宛先（ブラウザが作る）。テーブルは誰も直接読めない。学生は登録と取り消しの関数だけ使える
--     宛先は、決まった通知サービス（Google・Apple・Mozilla・Microsoft）のアドレスだけ受け付ける（よそのサーバーに送らせないため）
--   通知の本文に企業名や課題の中身は載せない（「運営から新しい課題が届きました」だけ。ロック画面に出るため）
-- 何度流しても同じ結果になる

create table if not exists public.task_assignments (
  id            text primary key default ('ta' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  project_id    text not null references public.projects(id) on delete cascade,
  plan_item_id  text not null references public.research_plan_items(id) on delete cascade,
  student_id    text not null references public.students(id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 200),   -- 課題の名前（計画の「調べること」を写す）
  note          text not null default '' check (char_length(note) <= 300),   -- 運営からのひとこと
  due_on        date not null,
  status        text not null default '出した' check (status in ('出した', '完了', '取り下げ')),
  created_by    text not null default '',
  created_at    timestamptz not null default now(),
  seen_at       timestamptz,          -- 学生がアプリで見た
  notified_at   timestamptz,          -- 通知を送った（届いたかは分からない）
  notify_result text not null default '' check (char_length(notify_result) <= 40)
);
create index if not exists task_assignments_student on public.task_assignments(student_id, status, due_on);
create index if not exists task_assignments_item on public.task_assignments(plan_item_id);
grant select, insert, update, delete on public.task_assignments to authenticated;
alter table public.task_assignments enable row level security;
drop policy if exists task_assignments_staff on public.task_assignments;
create policy task_assignments_staff on public.task_assignments for all to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists task_assignments_self on public.task_assignments;
create policy task_assignments_self on public.task_assignments for select to authenticated using (student_id = public.my_student_id());

-- 出す相手はその企業の担当学生だけ・計画の行はその企業のもの
create or replace function public.task_assignments_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.project_students ps where ps.project_id = new.project_id and ps.student_id = new.student_id) then
    raise exception 'この学生は、この企業の担当ではありません';
  end if;
  if not exists (select 1 from public.research_plan_items pi where pi.id = new.plan_item_id and pi.project_id = new.project_id) then
    raise exception '調査計画の行が、この企業のものではありません';
  end if;
  if tg_op = 'INSERT' then new.created_at := now(); new.seen_at := null; new.notified_at := null; new.notify_result := ''; end if;
  return new;
end $$;
drop trigger if exists task_assignments_guard on public.task_assignments;
create trigger task_assignments_guard before insert or update of project_id, plan_item_id, student_id on public.task_assignments
  for each row execute function public.task_assignments_guard();

-- 出してから付いた記録の数（その学生・その計画の行。写真の記録も数える・差し戻しは数えない）
create or replace function public.assignment_rec_count(a public.task_assignments) returns int
language sql stable security definer set search_path = public as $$
  select ((select count(*) from public.research_records r where r.student_id = a.student_id and r.plan_item_id = a.plan_item_id and r.created_at >= a.created_at and r.status <> '差し戻し')
        + (select count(*) from public.field_observations o where o.student_id = a.student_id and o.plan_item_id = a.plan_item_id and o.created_at >= a.created_at and coalesce(o.review_status, '未確認') <> '差し戻し'))::int;
$$;
revoke execute on function public.assignment_rec_count(public.task_assignments) from public, anon;

-- 学生：自分に出た課題（取り下げは出さない）
create or replace function public.my_assignments()
returns table (id text, project_id text, client_name text, plan_item_id text, title text, note text, due_on date, status text, created_at timestamptz, seen_at timestamptz, rec_count int)
language sql stable security definer set search_path = public as $$
  select a.id, a.project_id, p.client_name, a.plan_item_id, a.title, a.note, a.due_on, a.status, a.created_at, a.seen_at, public.assignment_rec_count(a)
  from public.task_assignments a join public.projects p on p.id = a.project_id
  where a.student_id = public.my_student_id() and a.status <> '取り下げ'
  order by a.due_on, a.created_at;
$$;
grant execute on function public.my_assignments() to authenticated;

-- 学生：見た印（自分の分だけ）
create or replace function public.mark_assignments_seen() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.task_assignments set seen_at = now() where student_id = public.my_student_id() and seen_at is null and status = '出した';
  get diagnostics n = row_count; return n;
end $$;
grant execute on function public.mark_assignments_seen() to authenticated;

-- 運営：課題ごとの進み（記録の数・期限切れ）
create or replace function public.assignment_progress()
returns table (id text, rec_count int, overdue boolean)
language sql stable security definer set search_path = public as $$
  select a.id, public.assignment_rec_count(a), (a.status = '出した' and a.due_on < (now() at time zone coalesce(s.timezone, 'Asia/Tokyo'))::date and public.assignment_rec_count(a) = 0)
  from public.task_assignments a join public.students s on s.id = a.student_id
  where public.is_internal();
$$;
grant execute on function public.assignment_progress() to authenticated;

-- ---- 通知の宛先 ----
create table if not exists public.web_push_subs (
  endpoint    text primary key check (char_length(endpoint) <= 1000
                and endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/'),
  student_id  text not null references public.students(id) on delete cascade,
  p256dh      text not null check (char_length(p256dh) between 20 and 200),
  auth        text not null check (char_length(auth) between 8 and 100),
  created_at  timestamptz not null default now(),
  last_ok_at  timestamptz,
  fails       int not null default 0
);
create index if not exists web_push_subs_student on public.web_push_subs(student_id);
alter table public.web_push_subs enable row level security;   -- 方針を置かない＝誰も直接は読めない・書けない
revoke all on public.web_push_subs from anon, authenticated;

create or replace function public.register_web_push(p_endpoint text, p_p256dh text, p_auth text) returns boolean
language plpgsql security definer set search_path = public as $$
declare sid text := public.my_student_id();
begin
  if sid is null then raise exception '学生のログインが必要です'; end if;
  insert into public.web_push_subs (endpoint, student_id, p256dh, auth) values (p_endpoint, sid, p_p256dh, p_auth)
  on conflict (endpoint) do update set student_id = excluded.student_id, p256dh = excluded.p256dh, auth = excluded.auth, fails = 0;
  -- 1人で多くの端末を登録しない（新しい5台まで）
  delete from public.web_push_subs w where w.student_id = sid and w.endpoint in (select endpoint from public.web_push_subs where student_id = sid order by created_at desc offset 5);
  return true;
end $$;
grant execute on function public.register_web_push(text, text, text) to authenticated;

create or replace function public.unregister_web_push(p_endpoint text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  delete from public.web_push_subs where endpoint = p_endpoint and student_id = public.my_student_id();
  return found;
end $$;
grant execute on function public.unregister_web_push(text) to authenticated;

-- 運営：通知を受け取れる学生（端末の数だけ。宛先は見せない）
create or replace function public.push_ready_students()
returns table (student_id text, devices int)
language sql stable security definer set search_path = public as $$
  select w.student_id, count(*)::int from public.web_push_subs w where public.is_internal() group by w.student_id;
$$;
grant execute on function public.push_ready_students() to authenticated;

-- 送る関数（web-push）だけが使う：出した課題の宛先。呼んだ人が運営でなければ断る。送った印も付ける
create or replace function public.push_targets(p_assignment_ids text[])
returns table (assignment_id text, student_id text, endpoint text)
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.is_internal(), false) then raise exception '通知は運営だけが送れます'; end if;
  if coalesce(array_length(p_assignment_ids, 1), 0) > 50 then raise exception '一度に送れるのは50件まで'; end if;
  update public.task_assignments a set notified_at = now() where a.id = any(p_assignment_ids) and a.status = '出した';
  return query
    select a.id, a.student_id, w.endpoint from public.task_assignments a left join public.web_push_subs w on w.student_id = a.student_id
    where a.id = any(p_assignment_ids) and a.status = '出した';
end $$;
grant execute on function public.push_targets(text[]) to authenticated;

-- 送った結果：届いた宛先の印・もう無い宛先（410 など）を消す・課題ごとの結果の一言
create or replace function public.push_report(p_ok text[], p_gone text[], p_results jsonb default '{}'::jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare k text; v text;
begin
  if not coalesce(public.is_internal(), false) then raise exception '通知は運営だけが送れます'; end if;
  update public.web_push_subs set last_ok_at = now(), fails = 0 where endpoint = any(coalesce(p_ok, '{}'));
  delete from public.web_push_subs where endpoint = any(coalesce(p_gone, '{}'));
  for k, v in select * from jsonb_each_text(coalesce(p_results, '{}'::jsonb)) loop
    update public.task_assignments set notify_result = left(v, 40) where id = k;
  end loop;
  return true;
end $$;
grant execute on function public.push_report(text[], text[], jsonb) to authenticated;
