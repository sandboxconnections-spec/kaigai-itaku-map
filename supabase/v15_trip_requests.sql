-- v15：出張の申請（C-4）（指示書 v1.1 段階3 C4）
-- v14 のあとに一度だけ実行する。何度流しても同じ結果になる。既存の行は消さない・書き換えない。
--
-- 書式は仮（2章の17。正式な書式が届くまで）：行き先・日付・費用の内訳と合計・目的・進む課題
-- 見られる人：admin と、申請した学生本人だけ（partner は見られない。行き先と日付は学生の位置にあたるため）
-- 流れ：学生が朝の報告の中で話す → アプリが下書きを作り、足りない項目だけ尋ねる → 学生が「この内容で申請」
--       → 運営が承認または差し戻し（理由付き）→ 結果を学生の画面の一番上に出す
--       → 承認された出張の日に学生が入れた記録（C-7）に、この申請を自動でひも付ける

create table if not exists public.trip_requests (
  id              text primary key default ('tr' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  student_id      text not null references public.students(id) on delete cascade,
  daily_report_id text references public.daily_reports(id) on delete set null,   -- 元になった朝の報告
  destination     text not null check (char_length(destination) between 1 and 100),
  trip_date       date not null,
  trip_date_end   date,
  costs           jsonb not null default '[]'::jsonb check (jsonb_typeof(costs) = 'array'),  -- [{item, amount}]
  total           numeric not null check (total >= 0),
  currency        text not null check (currency ~ '^[A-Z]{3}$'),
  purpose         text not null check (char_length(purpose) between 1 and 1000),
  task_key        text not null default '',     -- 進む課題（申請したときに取り組んでいた課題）
  task_label      text not null default '',
  status          text not null default '申請中' check (status in ('申請中', '承認', '差し戻し')),
  review_note     text not null default '',
  reviewed_by     text not null default '',
  reviewed_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (trip_date_end is null or trip_date_end >= trip_date)
);
create index if not exists trip_requests_student_idx on public.trip_requests(student_id, trip_date desc);
create index if not exists trip_requests_status_idx on public.trip_requests(status) where status = '申請中';

-- 学生が変えられるのは中身だけ。承認済みは直せない。直したら申請中に戻す。連絡先らしい文字は伏せる
create or replace function public.trip_requests_guard() returns trigger
language plpgsql as $$
begin
  if public.is_student() then
    if tg_op = 'INSERT' then
      new.status := '申請中'; new.review_note := ''; new.reviewed_by := ''; new.reviewed_at := null;
    else
      if old.status = '承認' then raise exception '承認された出張申請は直せません。運営にご連絡ください'; end if;
      new.student_id := old.student_id; new.created_at := old.created_at;
      new.review_note := old.review_note; new.reviewed_by := old.reviewed_by; new.reviewed_at := old.reviewed_at;
      new.status := '申請中';
    end if;
  end if;
  new.destination := public.mask_contacts(new.destination);
  new.purpose := public.mask_contacts(new.purpose);
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists trip_requests_guard on public.trip_requests;
create trigger trip_requests_guard before insert or update on public.trip_requests
  for each row execute function public.trip_requests_guard();

------------------------------------------------------------
-- 出張の日の記録を、承認された申請にひも付ける（学生が入れた記録だけ）
------------------------------------------------------------
alter table public.research_records   add column if not exists trip_id text references public.trip_requests(id) on delete set null;
alter table public.field_observations add column if not exists trip_id text references public.trip_requests(id) on delete set null;

create or replace function public.link_trip() returns trigger
language plpgsql security definer set search_path = public as $$
declare d date;
begin
  if new.student_id is null or not public.is_student() then return new; end if;
  d := public.student_local_date(new.student_id);
  select t.id into new.trip_id from public.trip_requests t
   where t.student_id = new.student_id and t.status = '承認'
     and d between t.trip_date and coalesce(t.trip_date_end, t.trip_date)
   order by t.trip_date desc limit 1;
  return new;
end $$;
-- 名前の順でガード（*_student_guard）のあとに動く
drop trigger if exists research_records_trip_link on public.research_records;
create trigger research_records_trip_link before insert on public.research_records
  for each row execute function public.link_trip();
drop trigger if exists field_observations_trip_link on public.field_observations;
create trigger field_observations_trip_link before insert on public.field_observations
  for each row execute function public.link_trip();

------------------------------------------------------------
-- 権限
------------------------------------------------------------
grant select, insert, update, delete on public.trip_requests to authenticated;
alter table public.trip_requests enable row level security;
drop policy if exists trips_admin on public.trip_requests;
create policy trips_admin on public.trip_requests for all to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists trips_self_read on public.trip_requests;
create policy trips_self_read on public.trip_requests for select to authenticated using (student_id = public.my_student_id());
drop policy if exists trips_self_insert on public.trip_requests;
create policy trips_self_insert on public.trip_requests for insert to authenticated with check (student_id = public.my_student_id());
drop policy if exists trips_self_update on public.trip_requests;
create policy trips_self_update on public.trip_requests for update to authenticated
  using (student_id = public.my_student_id()) with check (student_id = public.my_student_id());
-- 学生は消せない（取り下げは運営に連絡）
