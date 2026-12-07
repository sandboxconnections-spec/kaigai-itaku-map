-- v28：社内ツールの登録を「メール＋パスワードで自分で登録 → 運営（admin）が承認・停止」にする（2026-12-07）
-- - 登録した人は、承認されるまで何も見えない（メンバーの表 members に無いので is_member() が false のまま）
-- - 承認すると members に行ができる。停止すると members.active = false になり、すぐに何も見えなくなる
-- - いまのメンバーは、同じメールアドレスで登録すれば、承認なしでこれまでどおり使える
-- - 学生（role = student）のログインは変えない
-- v27 のあとに一度だけ流す。流したあと、Authentication → Sign In / Providers → Email の「Confirm email」を切る

------------------------------------------------------------
-- 1. メンバーに「使える／停止中」を持たせる
------------------------------------------------------------
alter table public.members add column if not exists active boolean not null default true;
alter table public.members add column if not exists approved_at timestamptz;
alter table public.members add column if not exists approved_by text;

-- 停止中のメンバーは、役割が無いのと同じにする（is_member・is_student もここを通る）
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select m.role from public.members m
  where lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', '')) and m.active
  limit 1;
$$;

create or replace function public.is_internal() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.members m
    where lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', '')) and m.role = 'admin' and m.active
  );
$$;

------------------------------------------------------------
-- 2. 利用の申し込み（登録した人が名前と所属を書く）
------------------------------------------------------------
create table if not exists public.member_requests (
  user_id     uuid primary key default auth.uid(),
  email       text not null,
  name        text not null check (char_length(name) between 1 and 40),
  org         text not null default '' check (char_length(org) <= 60),
  note        text not null default '' check (char_length(note) <= 200),
  status      text not null default '申請中' check (status in ('申請中', '承認', '停止')),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  text
);
create unique index if not exists member_requests_email_key on public.member_requests (lower(email));

alter table public.member_requests enable row level security;
grant select, insert on public.member_requests to authenticated;

-- 本人は自分の申し込みだけ見られる。admin は全部
drop policy if exists mreq_read on public.member_requests;
create policy mreq_read on public.member_requests for select to authenticated
  using (user_id = auth.uid() or public.is_internal());

-- 本人が自分のメールアドレスで1回だけ出せる。状態は「申請中」から
drop policy if exists mreq_insert on public.member_requests;
create policy mreq_insert on public.member_requests for insert to authenticated
  with check (
    user_id = auth.uid()
    and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    and status = '申請中' and decided_at is null and decided_by is null
  );
-- 変える・消すのは下の関数だけ（表に update・delete の権限を渡さない）

------------------------------------------------------------
-- 3. admin が使う関数（自分の役割を必ず確かめる）
------------------------------------------------------------
-- 申し込みを承認する（role は admin＝SandBoxConnections／partner＝日本エージェンシーなど）か、停止にする
create or replace function public.decide_member_request(p_user uuid, p_decision text, p_role text default 'partner')
returns text language plpgsql security definer set search_path = public as $$
declare
  r public.member_requests;
  me text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if not coalesce(public.is_internal(), false) then raise exception '管理者だけが決められます' using errcode = '42501'; end if;
  if p_decision not in ('承認', '停止') then raise exception '決め方は 承認 か 停止 です' using errcode = '22023'; end if;
  select * into r from public.member_requests where user_id = p_user for update;
  if not found then raise exception '申し込みが見つかりません' using errcode = 'P0002'; end if;
  if lower(r.email) = me then raise exception '自分の申し込みは決められません' using errcode = '42501'; end if;

  if p_decision = '承認' then
    if p_role not in ('admin', 'partner') then raise exception '役割は admin か partner です' using errcode = '22023'; end if;
    insert into public.members (email, name, org, role, active, approved_at, approved_by)
    values (lower(r.email), r.name, r.org, p_role, true, now(), me)
    on conflict (email) do update
      set role = excluded.role, active = true, approved_at = now(), approved_by = me
      where public.members.role <> 'student';          -- 学生の行は書き換えない
  else
    update public.members set active = false where lower(email) = lower(r.email) and role <> 'student';
  end if;
  update public.member_requests set status = p_decision, decided_at = now(), decided_by = me where user_id = p_user;
  return p_decision;
end $$;

-- メンバーを停止する・使えるように戻す（申し込みの無い、前からのメンバーにも使う）
create or replace function public.set_member_active(p_email text, p_active boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  me text := lower(coalesce(auth.jwt() ->> 'email', ''));
  m public.members;
begin
  if not coalesce(public.is_internal(), false) then raise exception '管理者だけが変えられます' using errcode = '42501'; end if;
  if p_active is null then raise exception '使える／停止を選んでください' using errcode = '22023'; end if;
  if lower(p_email) = me then raise exception '自分は停止できません' using errcode = '42501'; end if;
  select * into m from public.members where lower(email) = lower(p_email) for update;
  if not found then raise exception 'メンバーが見つかりません' using errcode = 'P0002'; end if;
  if m.role = 'student' then raise exception '学生は「学生」のタブで扱います' using errcode = '42501'; end if;
  update public.members set active = p_active where email = m.email;
  update public.member_requests set status = case when p_active then '承認' else '停止' end,
         decided_at = now(), decided_by = me
   where lower(email) = lower(m.email);
  return p_active;
end $$;

revoke all on function public.decide_member_request(uuid, text, text) from public, anon;
revoke all on function public.set_member_active(text, boolean) from public, anon;
grant execute on function public.decide_member_request(uuid, text, text) to authenticated;
grant execute on function public.set_member_active(text, boolean) to authenticated;
