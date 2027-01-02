-- v55：社内ツールの二段階認証（受付表 No.217・2027-01-01）
-- - 認証アプリ（iPhone の「パスワード」、Google Authenticator など）に出る6桁を、パスワードのあとに入れる。番号の作り方・確かめ方は Supabase Auth（TOTP）
-- - 登録した人は、6桁を入れるまで（aal2 になるまで）役割が空になり、データベースは何も見せない。画面だけで止めない
-- - 「必須」は役割ごとに入れる（mfa_rules）。流した直後はどちらも任意のまま＝今のメンバーの使い方は変わらない
-- - 学生（調査アプリ）は変えない
-- v54 のあとに流す。何度流しても同じになる。前後に checks/v55_prod_status.sql。戻し方は最後に書いた

begin;
-- ログインの仕組み（auth）の表に手が届くかを先に確かめる。届かなければここで止まる（入れたあとに全員が入れなくなるのを防ぐ）
do $$ begin
  perform count(*) from auth.mfa_factors; perform count(*) from auth.sessions; perform auth.jwt(); perform auth.uid();
  if not has_table_privilege('auth.mfa_factors', 'delete') or not has_table_privilege('auth.sessions', 'delete') then raise exception '二段階認証を外す権限がありません。流さずに、中村に知らせてください'; end if;
end $$;

------------------------------------------------------------
-- 1. 決まり（役割ごとに必須か）と、変えた・外した記録。表は直接読み書きできない（下の関数だけ）
------------------------------------------------------------
create table if not exists public.mfa_rules (
  role       text primary key check (role in ('admin', 'partner')),
  required   boolean not null default false,
  changed_at timestamptz,
  changed_by text
);
insert into public.mfa_rules (role) values ('admin'), ('partner') on conflict (role) do nothing;
create table if not exists public.mfa_log (
  id     bigint generated always as identity primary key,
  at     timestamptz not null default now(),
  actor  text not null,
  action text not null check (action in ('必須にした', '任意に戻した', 'メンバーの登録を外した')),
  target text not null
);
alter table public.mfa_rules enable row level security; alter table public.mfa_log enable row level security;
revoke all on public.mfa_rules, public.mfa_log from public, anon, authenticated;

------------------------------------------------------------
-- 2. 役割を見る関数に「6桁まで入れたか」を足す（is_member・is_student もここを通る）
------------------------------------------------------------
-- 6桁まで入れたログインなら true。登録していない人は、その役割が必須でなければ true
create or replace function public.mfa_ok(p_role text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or (not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status::text = 'verified')
          and not coalesce((select r.required from public.mfa_rules r where r.role = p_role), false));
$$;
revoke all on function public.mfa_ok(text) from public, anon, authenticated;

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select m.role from public.members m
  where lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', '')) and m.active
    and (m.role = 'student' or public.mfa_ok(m.role))
  limit 1;
$$;
create or replace function public.is_internal() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = 'admin', false);
$$;

------------------------------------------------------------
-- 3. 画面が使う関数
------------------------------------------------------------
-- 自分の今：メンバーか・登録したか・必須か・このログインで見られるか（6桁を入れる前でも呼べる。ほかの人のことは返さない）
create or replace function public.my_mfa() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((
    select jsonb_build_object('member', true, 'role', m.role,
      'registered', exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status::text = 'verified'),
      'required', coalesce((select r.required from public.mfa_rules r where r.role = m.role), false),
      'ok', public.mfa_ok(m.role))
    from public.members m
    where lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', '')) and m.active and m.role <> 'student' limit 1
  ), jsonb_build_object('member', false));
$$;

-- 運営だけ：だれが登録したか・どの役割が必須か
create or replace function public.mfa_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(public.is_internal(), false) then raise exception '管理者だけが見られます' using errcode = '42501'; end if;
  return jsonb_build_object(
    'rules', (select jsonb_object_agg(role, required) from public.mfa_rules),
    'registered', (select coalesce(jsonb_agg(distinct lower(u.email)), '[]'::jsonb) from auth.users u
                    join auth.mfa_factors f on f.user_id = u.id and f.status::text = 'verified'
                    join public.members m on lower(m.email) = lower(u.email) and m.role <> 'student'));
end $$;

-- 運営だけ（6桁まで入れた人）：必須にする・任意に戻す。運営を必須にできるのは、利用中の運営が2人以上いて、全員が登録したあと
create or replace function public.set_mfa_rule(p_role text, p_required boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int; done int;
begin
  if not coalesce(public.is_internal(), false) then raise exception '管理者だけが変えられます' using errcode = '42501'; end if;
  if coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then raise exception '先に、自分の二段階認証を登録してください' using errcode = '42501'; end if;
  if p_role not in ('admin', 'partner') or p_required is null then raise exception '役割と、必須かどうかを選んでください' using errcode = '22023'; end if;
  if p_role = 'admin' and p_required then
    select count(*), count(*) filter (where exists (select 1 from auth.users u join auth.mfa_factors f on f.user_id = u.id and f.status::text = 'verified' where lower(u.email) = lower(m.email)))
      into n, done from public.members m where m.role = 'admin' and m.active;
    if n < 2 then raise exception '運営が2人以上いるときだけ、必須にできます（スマホをなくしたときに、外す人が要るため）' using errcode = '22023'; end if;
    if done < n then raise exception 'まだ登録していない運営が%人います。全員が登録してから、必須にしてください', n - done using errcode = '22023'; end if;
  end if;
  update public.mfa_rules set required = p_required, changed_at = now(), changed_by = lower(auth.jwt() ->> 'email') where role = p_role and required <> p_required;
  if found then insert into public.mfa_log (actor, action, target) values (lower(auth.jwt() ->> 'email'), case when p_required then '必須にした' else '任意に戻した' end, p_role); end if;
  return p_required;
end $$;

-- 運営だけ（6桁まで入れた人）：スマホをなくした人の登録を外す。その人の今のログインも、全部の端末で切る
create or replace function public.reset_member_mfa(p_email text) returns boolean
language plpgsql security definer set search_path = public as $$
declare uid uuid; me text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if not coalesce(public.is_internal(), false) then raise exception '管理者だけが外せます' using errcode = '42501'; end if;
  if coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then raise exception '先に、自分の二段階認証を登録してください' using errcode = '42501'; end if;
  if lower(p_email) = me then raise exception '自分の登録は「ログインの設定」で外してください' using errcode = '42501'; end if;
  select u.id into uid from auth.users u join public.members m on lower(m.email) = lower(u.email) and m.role <> 'student' where lower(u.email) = lower(p_email);
  if uid is null then raise exception 'メンバーが見つかりません' using errcode = 'P0002'; end if;
  delete from auth.mfa_factors where user_id = uid; delete from auth.sessions where user_id = uid;
  insert into public.mfa_log (actor, action, target) values (me, 'メンバーの登録を外した', lower(p_email));
  return true;
end $$;

revoke all on function public.my_mfa(), public.mfa_status(), public.set_mfa_rule(text, boolean), public.reset_member_mfa(text) from public, anon;
grant execute on function public.my_mfa(), public.mfa_status(), public.set_mfa_rule(text, boolean), public.reset_member_mfa(text) to authenticated;
commit;

-- 【困ったとき】SQL エディタで流す（Supabase にログインできる人だけ）
-- 全員が入れなくなった：  update public.mfa_rules set required = false;
-- 運営が1人だけになり、その人がスマホをなくした：  delete from auth.mfa_factors where user_id = (select id from auth.users where lower(email) = lower('その人のメール'));
-- v55 を戻す：v28_self_signup.sql の「1.」の2つの関数（my_role・is_internal）を流し直す。表と、ほかの関数は残っていても何も起きない
