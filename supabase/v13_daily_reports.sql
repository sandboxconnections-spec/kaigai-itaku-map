-- v13：毎朝の活動報告（C-1）と、録音の置き場（指示書 v1.1 段階3 C2・2章の8）
-- v12 のあとに一度だけ実行する。何度流しても同じ結果になる。既存の行は消さない・書き換えない。
--
-- 見られる人の決まり（2026-11-30 中村が決定）
--   録音・毎朝の報告・位置情報 … 運営（admin）だけ。partner は見られない
--   学生がまとめた調査記録の本文 … partner も見られる（C3 で作る）
--   学生 … 自分の報告を出す・読む・文字を直す。録音は上げるだけ（あとから聞き直す・消すのは運営だけ）
--
-- 録音の保存期間：初期値は「調査が終わってから1年」（2章の8）。消す仕組みは、最初の調査が終わる前に作る。
-- 容量：無料枠の Storage は 1GB。1分の録音は約0.5MB（音声用の圧縮）。足りなくなったら圧縮・期間・有料化を中村が決める。

------------------------------------------------------------
-- 1. 学生の現地の日付（日付は現地時間で区切る）
------------------------------------------------------------
create or replace function public.student_local_date(sid text) returns date
language sql stable security definer set search_path = public as $$
  select (now() at time zone coalesce((select s.timezone from public.students s where s.id = sid), 'Asia/Bangkok'))::date;
$$;
grant execute on function public.student_local_date(text) to authenticated;

------------------------------------------------------------
-- 2. 毎朝の活動報告（1人1日1件。送ったあとも文字は直せる）
------------------------------------------------------------
create table if not exists public.daily_reports (
  id              text primary key default ('dr' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  student_id      text not null references public.students(id) on delete cascade,
  report_date     date not null,                                    -- 学生の現地の日付（自動で入る）
  body            text not null default '' check (char_length(body) <= 8000),  -- 話した内容を文字にしたもの
  is_off          boolean not null default false,                   -- 本日は休み
  audio_path      text not null default '',                         -- バケット student-audio の中の場所
  audio_seconds   integer check (audio_seconds is null or audio_seconds between 0 and 900),
  transcribed_by  text not null default '' check (transcribed_by in ('', '端末の音声入力', '文字で入力')),
  masked          boolean not null default false,                   -- メール・電話らしい文字を伏せた
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (student_id, report_date),
  check (body <> '' or audio_path <> '')
);
create index if not exists daily_reports_date_idx on public.daily_reports(report_date desc);

-- 日付・持ち主は学生が変えられない。録音の場所は自分の置き場だけ。文字は伏せ字にしてから保存
create or replace function public.daily_reports_guard() returns trigger
language plpgsql as $$
declare m text;
begin
  if tg_op = 'INSERT' then
    if new.report_date is null or public.is_student() then new.report_date := public.student_local_date(new.student_id); end if;
  else
    new.student_id := old.student_id; new.report_date := old.report_date; new.created_at := old.created_at;
  end if;
  if public.is_student() and new.audio_path <> '' and new.audio_path not like new.student_id || '/%' then
    raise exception '録音の置き場が正しくありません';
  end if;
  m := public.mask_contacts(new.body);
  if m is distinct from new.body then new.body := m; new.masked := true; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists daily_reports_guard on public.daily_reports;
create trigger daily_reports_guard before insert or update on public.daily_reports
  for each row execute function public.daily_reports_guard();

------------------------------------------------------------
-- 3. 運営の画面：本日の報告済み・未報告（学生ごとに現地の日付で数える）
------------------------------------------------------------
create or replace function public.student_report_today()
returns table (student_id text, local_date date, reported boolean)
language sql stable security definer set search_path = public as $$
  select s.id, public.student_local_date(s.id),
         exists (select 1 from public.daily_reports d where d.student_id = s.id and d.report_date = public.student_local_date(s.id))
  from public.students s
  where s.active and public.is_internal()
  order by s.login_no;
$$;
grant execute on function public.student_report_today() to authenticated;

------------------------------------------------------------
-- 4. 権限
------------------------------------------------------------
grant select, insert, update, delete on public.daily_reports to authenticated;
alter table public.daily_reports enable row level security;

drop policy if exists dreports_admin on public.daily_reports;
create policy dreports_admin on public.daily_reports for all to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists dreports_self_read on public.daily_reports;
create policy dreports_self_read on public.daily_reports for select to authenticated using (student_id = public.my_student_id());
drop policy if exists dreports_self_insert on public.daily_reports;
create policy dreports_self_insert on public.daily_reports for insert to authenticated with check (student_id = public.my_student_id());
drop policy if exists dreports_self_update on public.daily_reports;
create policy dreports_self_update on public.daily_reports for update to authenticated
  using (student_id = public.my_student_id()) with check (student_id = public.my_student_id());
-- 学生は消せない（消すのは運営だけ）

------------------------------------------------------------
-- 5. 録音の置き場（非公開。聞けるのは運営だけ。学生は自分の場所へ上げるだけ）
--    場所の形：{学生のid}/daily/{日付}-{乱数}.webm など
------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('student-audio', 'student-audio', false, 10485760,
        array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/aac', 'audio/wav', 'audio/x-m4a'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists student_audio_upload on storage.objects;
create policy student_audio_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'student-audio' and (storage.foldername(name))[1] = public.my_student_id());
drop policy if exists student_audio_admin_read on storage.objects;
create policy student_audio_admin_read on storage.objects for select to authenticated
  using (bucket_id = 'student-audio' and public.is_internal());
drop policy if exists student_audio_admin_delete on storage.objects;
create policy student_audio_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'student-audio' and public.is_internal());
