-- v45：企業概要の1枚・企業との毎月の打ち合わせ・最終報告会の日・名刺（2026-12-28）
-- なぜ：打ち合わせの日が決まらず、5〜7月に予定が遅れた（12/27 の打ち合わせ）。企業のことを1枚で読めるようにする
-- 見せる相手：企業概要・打ち合わせ＝運営（admin）と日本エージェンシー（partner）。名刺＝運営だけ（v10 の company_contacts を使う）。学生とログインなしには出さない
-- 企業概要と打ち合わせには、氏名・電話・メールを入れない。名刺の写真は残さない（読み取ったら捨てる）
-- v42 のあとに流す。何度流しても同じになる。今ある行は変えない
begin;

------------------------------------------------------------
-- 1. 企業概要（1社に1つ）。ホームページから AI が下書きを作り、人が確かめる
------------------------------------------------------------
create or replace function public.company_profile_ok(b jsonb) returns boolean language plpgsql stable set search_path = public as $$
declare k text; x jsonb; begin
  if b is null or jsonb_typeof(b) <> 'object' or length(b::text) > 8000 or not public.ec_no_contacts(regexp_replace(b::text, 'https?://[^"\\ ]+', '', 'g')) then return false; end if;
  for k in select jsonb_object_keys(b) loop if k not in ('business', 'lead', 'strength', 'place', 'founded', 'staff', 'points', 'goods', 'rows') then return false; end if; end loop;
  foreach k in array array['business', 'lead', 'strength', 'place', 'founded', 'staff'] loop if b ? k and (jsonb_typeof(b->k) <> 'string' or length(b->>k) > 80) then return false; end if; end loop;
  foreach k in array array['points', 'goods', 'rows'] loop if b ? k and (jsonb_typeof(b->k) <> 'array' or jsonb_array_length(b->k) > 6) then return false; end if; end loop;
  for x in select * from jsonb_array_elements(coalesce(b->'points', '[]')) loop if jsonb_typeof(x) <> 'string' or length(x #>> '{}') > 80 then return false; end if; end loop;
  for x in select * from jsonb_array_elements(coalesce(b->'goods', '[]')) loop
    if jsonb_typeof(x) <> 'object' or jsonb_typeof(x->'name') is distinct from 'string' or length(x->>'name') > 40 or coalesce(jsonb_typeof(x->'n'), 'null') not in ('number', 'null') then return false; end if; end loop;
  for x in select * from jsonb_array_elements(coalesce(b->'rows', '[]')) loop
    if jsonb_typeof(x) <> 'object' or jsonb_typeof(x->'item') is distinct from 'string' or length(x->>'item') > 20 or jsonb_typeof(x->'text') is distinct from 'string' or length(x->>'text') > 160 or length(coalesce(x->>'src', '')) > 300 or coalesce(x->>'src', '') !~ '^(https?://.+)?$' then return false; end if; end loop;
  return true; end $$;

create table if not exists public.company_profiles (
  company_id  text primary key references public.companies(id) on delete cascade,
  body        jsonb not null default '{}'::jsonb check (public.company_profile_ok(body)),
  source_url  text not null default '' check (length(source_url) <= 300 and source_url ~ '^(https?://.+)?$'),
  fetched_on  date,                                   -- ホームページを読んだ日
  status      text not null default '下書き' check (status in ('下書き', '確認済み')),
  checked_by  text not null default '',
  checked_at  timestamptz,
  updated_at  timestamptz not null default now()
);
-- 確かめた人と時刻は DB が入れる。中身を直したら「下書き」に戻る（確かめていない文が、確認済みのまま残らないように）
create or replace function public.company_profile_touch() returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := clock_timestamp();
  if tg_op = 'INSERT' or new.body is distinct from old.body then new.status := '下書き'; end if;
  if new.status = '確認済み' then
    if tg_op = 'UPDATE' and old.status = '確認済み' then new.checked_by := old.checked_by; new.checked_at := old.checked_at;
    else new.checked_by := lower(coalesce(auth.jwt() ->> 'email', '')); new.checked_at := now(); end if;
  else new.checked_by := ''; new.checked_at := null; end if;
  return new;
end $$;
drop trigger if exists trg_company_profiles_touch on public.company_profiles;
create trigger trg_company_profiles_touch before insert or update on public.company_profiles for each row execute function public.company_profile_touch();

------------------------------------------------------------
-- 2. 毎月の打ち合わせの枠と、最終報告会の日（調査に1つ）
------------------------------------------------------------
create or replace function public.meet_moved_ok(j jsonb) returns boolean language plpgsql immutable set search_path = public as $$
declare k text; v jsonb; begin
  if j is null or jsonb_typeof(j) <> 'object' or length(j::text) > 3000 then return false; end if;
  for k, v in select * from jsonb_each(j) loop if k !~ '^\d{4}-\d{2}$' or jsonb_typeof(v) <> 'string' or (v #>> '{}') !~ '^\d{4}-\d{2}-\d{2}$' then return false; end if; end loop;
  return true; end $$;
create table if not exists public.project_meets (
  project_id  text primary key references public.projects(id) on delete cascade,
  wk          int  check (wk between 1 and 4),        -- 第○
  wd          int  check (wd between 1 and 5),        -- 1＝月 … 5＝金
  tm          text not null default '' check (tm ~ '^([01]\d|2[0-3]):[0-5]\d$' or tm = ''),
  moved       jsonb not null default '{}'::jsonb check (public.meet_moved_ok(moved)),   -- 日を変えた月だけ {"2027-08":"2027-08-27"}
  final_on    date,                                   -- 最終報告会の日
  updated_at  timestamptz not null default now(),
  check ((wk is null) = (wd is null))
);

------------------------------------------------------------
-- 3. 打ち合わせの記録：決まったこと（だれが・何を・いつまでに）
------------------------------------------------------------
create or replace function public.meet_decisions_ok(j jsonb) returns boolean language plpgsql stable set search_path = public as $$
declare x jsonb; begin
  if j is null or jsonb_typeof(j) <> 'array' or jsonb_array_length(j) > 12 then return false; end if;
  for x in select * from jsonb_array_elements(j) loop
    if jsonb_typeof(x) <> 'object' or coalesce(x->>'who', '') not in ('企業', 'SandBox', '日本エージェンシー') or jsonb_typeof(x->'done') is distinct from 'boolean' then return false; end if;
    if length(btrim(coalesce(x->>'what', ''))) not between 1 and 200 or not public.ec_no_contacts(x->>'what') or coalesce(x->>'due', '') !~ '^(\d{4}-\d{2}-\d{2})?$' then return false; end if;
  end loop; return true; end $$;
create table if not exists public.company_meetings (
  id          uuid primary key default gen_random_uuid(),
  project_id  text not null references public.projects(id) on delete cascade,
  met_on      date not null,
  agenda      text not null default '' check (length(agenda) <= 3000 and public.ec_no_contacts(agenda)),
  decisions   jsonb not null default '[]'::jsonb check (public.meet_decisions_ok(decisions)),
  next_on     date check (next_on is null or next_on > met_on),
  created_by  text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (project_id, met_on)
);
create or replace function public.company_meet_touch() returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := clock_timestamp();
  if tg_table_name = 'company_meetings' then
    if tg_op = 'INSERT' then new.created_by := lower(coalesce(auth.jwt() ->> 'email', '')); new.created_at := now();
    else new.created_by := old.created_by; new.created_at := old.created_at; new.project_id := old.project_id; end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_project_meets_touch on public.project_meets;
create trigger trg_project_meets_touch before insert or update on public.project_meets for each row execute function public.company_meet_touch();
drop trigger if exists trg_company_meetings_touch on public.company_meetings;
create trigger trg_company_meetings_touch before insert or update on public.company_meetings for each row execute function public.company_meet_touch();

------------------------------------------------------------
-- 4. 名刺：v10 の company_contacts に、部署・交換した日・主な窓口を足す（見えるのは運営だけのまま）
------------------------------------------------------------
alter table public.company_contacts add column if not exists dept    text not null default '';
alter table public.company_contacts add column if not exists met_on  date;
alter table public.company_contacts add column if not exists is_main boolean not null default false;
-- 本番で見つけた余分な権限を外す（12/28）。読み書きは今までも運営だけだったが、名刺を入れる前に、ログインなしの権限を無くし、使わない権限（表を空にする など）も外す
revoke all on public.company_contacts from anon;
revoke truncate, references, trigger on public.company_contacts from authenticated;

------------------------------------------------------------
-- 5. 権限
------------------------------------------------------------
alter table public.company_profiles enable row level security; alter table public.project_meets enable row level security; alter table public.company_meetings enable row level security;
revoke all on public.company_profiles, public.project_meets, public.company_meetings from anon, authenticated;
grant select, insert, update on public.company_profiles, public.project_meets, public.company_meetings to authenticated;
drop policy if exists company_profiles_read on public.company_profiles;
create policy company_profiles_read on public.company_profiles for select to authenticated using (public.is_member());
drop policy if exists company_profiles_insert on public.company_profiles;
create policy company_profiles_insert on public.company_profiles for insert to authenticated with check (public.is_internal());
drop policy if exists company_profiles_update on public.company_profiles;
create policy company_profiles_update on public.company_profiles for update to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists project_meets_member on public.project_meets;
create policy project_meets_member on public.project_meets for all to authenticated using (public.is_member()) with check (public.is_member());
drop policy if exists company_meetings_member on public.company_meetings;
create policy company_meetings_member on public.company_meetings for all to authenticated using (public.is_member()) with check (public.is_member());

commit;
notify pgrst, 'reload schema';
