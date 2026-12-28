-- v44：学生の面談の記録と、面談の型（2026-12-28）
-- なぜ：月1回の面談を、だれがしても同じ質にする。聞いたこと・次の約束・次回の日を残し、次の面談の前に見返す（12/27 の打ち合わせ）
-- 型の中身（見出しと聞くこと）はコードに書かない。運営が画面で貼る。直すたびに新しい版として足し、古い版は消さない
-- 見えるのは運営（admin）だけ。日本エージェンシー・学生・ログインなしには出さない。連絡先は入れない
-- v35 のあとに流す。何度流しても同じになる。今ある表と行は変えない
begin;

-- 型：[{"h":"見出し","q":"聞くこと"}]／記録：[{"h":"見出し","t":"聞いたこと"}]
create or replace function public.meeting_items_ok(j jsonb, k text, n int, len int) returns boolean language plpgsql stable set search_path = public as $$
declare x jsonb; begin
  if j is null or jsonb_typeof(j) <> 'array' or jsonb_array_length(j) > n then return false; end if;
  for x in select * from jsonb_array_elements(j) loop
    if jsonb_typeof(x) <> 'object' or jsonb_typeof(x->'h') is distinct from 'string' or jsonb_typeof(x->k) is distinct from 'string' then return false; end if;
    if length(btrim(x->>'h')) not between 1 and 60 or length(x->>k) > len or not public.ec_no_contacts(x->>'h') or not public.ec_no_contacts(x->>k) then return false; end if;
  end loop; return true; end $$;
-- 次の約束：[{"who":"学生","what":"…","due":"2027-05-01","done":false}]
create or replace function public.meeting_actions_ok(j jsonb) returns boolean language plpgsql stable set search_path = public as $$
declare x jsonb; begin
  if j is null or jsonb_typeof(j) <> 'array' or jsonb_array_length(j) > 6 then return false; end if;
  for x in select * from jsonb_array_elements(j) loop
    if jsonb_typeof(x) <> 'object' or coalesce(x->>'who', '') not in ('学生', '運営') or jsonb_typeof(x->'done') is distinct from 'boolean' then return false; end if;
    if length(btrim(coalesce(x->>'what', ''))) not between 1 and 200 or not public.ec_no_contacts(x->>'what') then return false; end if;
    if coalesce(x->>'due', '') !~ '^(\d{4}-\d{2}-\d{2})?$' then return false; end if;
  end loop; return true; end $$;

create table if not exists public.meeting_form (
  id          bigint generated always as identity primary key,      -- いちばん新しい行が、いまの型
  items       jsonb not null check (public.meeting_items_ok(items, 'q', 12, 300)),
  created_at  timestamptz not null default now(),
  created_by  text not null default ''
);
create table if not exists public.student_meetings (
  id          uuid primary key default gen_random_uuid(),
  student_id  text not null references public.students(id) on delete cascade,
  met_on      date not null,
  answers     jsonb not null default '[]'::jsonb check (public.meeting_items_ok(answers, 't', 12, 1000)),   -- 見出しも一緒に残す（型を変えても、前の記録は変わらない）
  actions     jsonb not null default '[]'::jsonb check (public.meeting_actions_ok(actions)),
  next_on     date check (next_on is null or next_on >= met_on),
  created_at  timestamptz not null default now(),
  created_by  text not null default '',
  updated_at  timestamptz not null default now()
);
create index if not exists student_meetings_student on public.student_meetings (student_id, met_on desc);

create or replace function public.meeting_touch() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.created_by := lower(coalesce(auth.jwt() ->> 'email', '')); new.created_at := now();
  else new.created_by := old.created_by; new.created_at := old.created_at; new.student_id := old.student_id; end if;
  if tg_table_name = 'student_meetings' then new.updated_at := clock_timestamp(); end if;
  return new;
end $$;
drop trigger if exists trg_meeting_form on public.meeting_form;
create trigger trg_meeting_form before insert on public.meeting_form for each row execute function public.meeting_touch();
drop trigger if exists trg_student_meetings on public.student_meetings;
create trigger trg_student_meetings before insert or update on public.student_meetings for each row execute function public.meeting_touch();

alter table public.meeting_form enable row level security; alter table public.student_meetings enable row level security;
revoke all on public.meeting_form, public.student_meetings from anon, authenticated;
grant select, insert on public.meeting_form to authenticated;
grant select, insert, update on public.student_meetings to authenticated;
drop policy if exists meeting_form_internal on public.meeting_form;
create policy meeting_form_internal on public.meeting_form for all to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists student_meetings_internal on public.student_meetings;
create policy student_meetings_internal on public.student_meetings for all to authenticated using (public.is_internal()) with check (public.is_internal());

commit;
notify pgrst, 'reload schema';
