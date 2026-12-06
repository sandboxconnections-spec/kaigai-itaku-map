-- v26：企業からのお知らせ（採用・インターンの案内／イベント・説明会の告知／企業・商品の紹介）
-- 載せられる企業（2つだけ）
--   参加企業（特典）：丸ごと海外事業部に参加している企業。無料。参加企業（projects）に結びつける
--   年間契約：それ以外の企業。1年30万円の契約（notice_contracts）を結び、契約の期間の中だけ出せる
-- 登録するのは運営だけ（社内ツール「学生」→「企業からのお知らせ」）。見せるのは学生：調査アプリ（survey）と留学アプリ（study）
-- 決まり
--   企業の案内なので、画面に必ず「PR」と出す（参加企業／協賛企業も出す。広告であることを分かるようにする）
--   学生の情報は集めない。押された回数だけを数える（誰が押したかは持たない）
--   留学アプリは、ログインなしで読める public_notices('study') だけを使う（学生の情報は送らない・表は直接読めない）
--   リンクは https だけ。期間（開始日〜終了日）の外は出さない。年間契約は、契約が「契約中」で期間の中のときだけ出す
-- 何度流しても同じ結果になる

-- 年間契約（参加企業以外）
create table if not exists public.notice_contracts (
  id          text primary key default ('nc' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  company     text not null check (char_length(company) between 1 and 60),
  amount_yen  int  not null default 300000 check (amount_yen between 0 and 10000000),   -- 1年30万円（税の扱いは要確認）
  starts_on   date not null default current_date,
  ends_on     date not null default (current_date + interval '1 year' - interval '1 day')::date,
  status      text not null default '契約中' check (status in ('契約中', '終了', '取り消し')),
  note        text not null default '' check (char_length(note) <= 200),   -- 請求・入金のメモ（請求書は別に作る）
  created_by  text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (ends_on >= starts_on and ends_on <= starts_on + 400)
);
grant select, insert, update, delete on public.notice_contracts to authenticated;
alter table public.notice_contracts enable row level security;
drop policy if exists notice_contracts_staff on public.notice_contracts;
create policy notice_contracts_staff on public.notice_contracts for all to authenticated using (public.is_internal()) with check (public.is_internal());

create table if not exists public.notices (
  id          text primary key default ('nt' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  payer       text not null check (payer in ('参加企業', '年間契約')),
  project_id  text references public.projects(id) on delete set null,            -- 参加企業のとき
  contract_id text references public.notice_contracts(id) on delete set null,    -- 年間契約のとき
  kind        text not null check (kind in ('採用・インターン', 'イベント・説明会', '企業・商品の紹介')),
  company     text not null check (char_length(company) between 1 and 60),
  title       text not null check (char_length(title) between 1 and 80),
  body        text not null default '' check (char_length(body) <= 400),
  url         text not null default '' check (url = '' or (url ~ '^https://[^\s]+$' and char_length(url) <= 500)),
  link_label  text not null default '' check (char_length(link_label) <= 20),
  starts_on   date not null default current_date,
  ends_on     date not null default (current_date + 30),
  apps        text[] not null default '{survey,study}' check (apps <@ array['survey', 'study']::text[] and cardinality(apps) >= 1),
  sort        int not null default 0,
  status      text not null default '下書き' check (status in ('下書き', '公開', '終了')),
  clicks      int not null default 0,
  created_by  text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (ends_on >= starts_on and ends_on <= starts_on + 366),
  check ((payer = '参加企業' and project_id is not null) or (payer = '年間契約' and contract_id is not null))
);
grant select, insert, update, delete on public.notices to authenticated;
alter table public.notices enable row level security;
drop policy if exists notices_staff on public.notices;
create policy notices_staff on public.notices for all to authenticated using (public.is_internal()) with check (public.is_internal());

-- 年間契約のお知らせは、契約の期間の中に収める
create or replace function public.notices_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare c public.notice_contracts;
begin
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
drop trigger if exists notices_check on public.notices;
create trigger notices_check before insert or update on public.notices for each row execute function public.notices_check();

-- 今出しているお知らせ（アプリごと）。ログインなしでも読める（中身は公開の案内だけ）
create or replace function public.public_notices(p_app text) returns table (id text, payer text, kind text, company text, title text, body text, url text, link_label text, ends_on date)
language sql stable security definer set search_path = public as $$
  select n.id, n.payer, n.kind, n.company, n.title, n.body, n.url, n.link_label, n.ends_on from public.notices n
  left join public.notice_contracts c on c.id = n.contract_id
  where n.status = '公開' and p_app = any(n.apps) and (now() at time zone 'Asia/Tokyo')::date between n.starts_on and n.ends_on
    and (n.payer = '参加企業' or (c.status = '契約中' and (now() at time zone 'Asia/Tokyo')::date between c.starts_on and c.ends_on))
  order by n.sort desc, n.starts_on desc limit 20;
$$;
revoke execute on function public.public_notices(text) from public;
grant execute on function public.public_notices(text) to anon, authenticated;

-- 押された回数（誰が押したかは残さない）
create or replace function public.notice_click(p_id text) returns void
language sql volatile security definer set search_path = public as $$
  update public.notices set clicks = clicks + 1 where id = p_id and status = '公開';
$$;
revoke execute on function public.notice_click(text) from public;
grant execute on function public.notice_click(text) to anon, authenticated;
