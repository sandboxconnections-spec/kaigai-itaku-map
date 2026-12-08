-- v29：企業からのお知らせに「運営」（自社＝合同会社SandBoxConnections のお知らせ）を足す（2026-12-08）
-- なぜ：自社のお知らせを「年間契約 0円」で入れると、学生の画面に「PR・協賛企業」と出て、
--       年間契約の10社の枠を1年使い、契約の記録に実際には無い契約が混ざるため
-- 運営のお知らせ：契約なし・参加企業なし・枠を使わない・期間は最長1年（ほかと同じ）。学生の画面では「運営」と出し、「PR」は出さない
-- 何度流しても同じになる。流したあと、年間契約0円で入れた自社のお知らせを「運営」に移し、その契約を「取り消し」にする（運営の画面から）

begin;

-- 1) 載せる側の種類に「運営」を足す（v26 の列の制約と、表の制約を作り直す）
do $$
declare r record;
begin
  for r in select conname from pg_constraint
           where conrelid = 'public.notices'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%payer%'
  loop
    execute format('alter table public.notices drop constraint %I', r.conname);
  end loop;
end $$;
alter table public.notices add constraint notices_payer_kind check (payer in ('参加企業', '年間契約', '運営'));
alter table public.notices add constraint notices_payer_link check (
  (payer = '参加企業' and project_id is not null and contract_id is null)
  or (payer = '年間契約' and contract_id is not null and project_id is null)
  or (payer = '運営' and project_id is null and contract_id is null));

-- 2) 期間の決まり：運営は、参加企業・契約の期間に縛られない（最長1年は表の制約のまま）
create or replace function public.notices_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare c public.notice_contracts; fy int; r record;
begin
  if new.payer = '参加企業' then
    select fiscal_year into fy from public.projects where id = new.project_id;
    if fy is null then raise exception '参加企業の年度が未設定です（参加企業の画面で年度を入れてください）'; end if;
    r := public.fy_range(fy);
    if new.starts_on < r.f or new.ends_on > r.t then raise exception '参加企業の特典は参加している年度（% 〜 %）の中だけです', r.f, r.t; end if;
  end if;
  if new.payer = '年間契約' then
    select * into c from public.notice_contracts where id = new.contract_id;
    if c.id is null then raise exception '年間契約が見つかりません'; end if;
    if new.status = '公開' and c.status <> '契約中' then raise exception '契約が「契約中」ではないので公開できません'; end if;
    if new.starts_on < c.starts_on or new.ends_on > c.ends_on then raise exception 'お知らせの期間を、契約の期間（% 〜 %）の中にしてください', c.starts_on, c.ends_on; end if;
  end if;
  if tg_op = 'INSERT' then new.clicks := 0; end if;
  new.updated_at := now();
  return new;
end $$;

-- 3) 今出しているお知らせ：運営のお知らせも出す（公開・出す先・期間の中だけ）。返す列は v26 と同じ
create or replace function public.public_notices(p_app text) returns table (id text, payer text, kind text, company text, title text, body text, url text, link_label text, ends_on date)
language sql stable security definer set search_path = public as $$
  select n.id, n.payer, n.kind, n.company, n.title, n.body, n.url, n.link_label, n.ends_on from public.notices n
  left join public.notice_contracts c on c.id = n.contract_id
  where n.status = '公開' and p_app = any(n.apps) and (now() at time zone 'Asia/Tokyo')::date between n.starts_on and n.ends_on
    and (n.payer = '運営'
      or (n.payer = '参加企業' and exists (select 1 from public.projects p where p.id = n.project_id and p.fiscal_year is not null
            and (now() at time zone 'Asia/Tokyo')::date between make_date(p.fiscal_year, 4, 1) and make_date(p.fiscal_year + 1, 3, 31)))
      or (n.payer = '年間契約' and c.status = '契約中' and c.signed_on is not null and (now() at time zone 'Asia/Tokyo')::date between c.starts_on and c.ends_on))
  order by n.sort desc, n.starts_on desc limit 20;
$$;
revoke execute on function public.public_notices(text) from public;
grant execute on function public.public_notices(text) to anon, authenticated;

commit;
