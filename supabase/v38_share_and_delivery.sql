-- v38：月1回の共有のメモと、納品前の確認（2026-12-26）
-- なぜ：企業との打ち合わせを SandBoxConnections が受け持つと、日本エージェンシーから状況が見えにくくなる。
--       月1回、各社の状況を同じ画面で見て、企業に出す前に両方で中身を確かめる（12/26 の打ち合わせ）
-- 見せる相手：admin（SBC）と partner（日本エージェンシー）。学生・登録だけの人・ログインなしには見せない
-- 納品前の確認は、自分の会社の欄だけを付け外しできる（相手の分を代わりに付けられない）
-- v35 のあとに流す（連絡先を断る ec_no_contacts を使う）。何度流しても同じになる。今ある表は変えない

begin;

-- 1. 月1回の共有のメモ（1つの調査・1か月に1行）
create table if not exists public.month_notes (
  project_id  text not null references public.projects(id) on delete cascade,
  month       text not null check (month ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'),
  issues      text not null default '' check (length(issues) <= 2000 and public.ec_no_contacts(issues)),     -- 見つかった課題（1行に1つ）
  decided     text not null default '' check (length(decided) <= 2000 and public.ec_no_contacts(decided)),   -- 会議で決まったこと（1行に1つ）
  updated_at  timestamptz not null default now(),
  primary key (project_id, month)
);

-- 2. 納品前の確認（1つの調査に、会社ごとに1行）
create or replace function public.delivery_items_ok(t text[]) returns boolean language sql immutable as $$
  select coalesce(t <@ array['answer', 'issue', 'source', 'terms', 'private'] and array_position(t, null) is null, false);
$$;
create table if not exists public.delivery_checks (
  project_id  text not null references public.projects(id) on delete cascade,
  side        text not null check (side in ('SandBoxConnections', '日本エージェンシー')),
  items       text[] not null default '{}' check (public.delivery_items_ok(items)),
  note        text not null default '' check (length(note) <= 1000 and public.ec_no_contacts(note)),
  updated_at  timestamptz not null default now(),
  primary key (project_id, side)
);

-- 直した時刻は DB が入れる（画面から送られた値は使わない）。同時に直したときに気づくためにも使う
create or replace function public.share_touch() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := clock_timestamp(); return new; end $$;
drop trigger if exists trg_month_notes_touch on public.month_notes;
create trigger trg_month_notes_touch before insert or update on public.month_notes for each row execute function public.share_touch();
drop trigger if exists trg_delivery_checks_touch on public.delivery_checks;
create trigger trg_delivery_checks_touch before insert or update on public.delivery_checks for each row execute function public.share_touch();

alter table public.month_notes     enable row level security;
alter table public.delivery_checks enable row level security;
revoke all on public.month_notes, public.delivery_checks from anon, authenticated;
grant select, insert, update on public.month_notes, public.delivery_checks to authenticated;
grant execute on function public.delivery_items_ok(text[]) to authenticated;

drop policy if exists month_notes_member on public.month_notes;
create policy month_notes_member on public.month_notes for all to authenticated using (public.is_member()) with check (public.is_member());

drop policy if exists delivery_read on public.delivery_checks;
create policy delivery_read on public.delivery_checks for select to authenticated using (public.is_member());
create or replace function public.my_delivery_side() returns text language sql stable security definer set search_path = public as $$
  select case when public.is_internal() then 'SandBoxConnections' when public.is_member() then '日本エージェンシー' end;
$$;
revoke execute on function public.my_delivery_side() from public, anon;
grant execute on function public.my_delivery_side() to authenticated;
drop policy if exists delivery_add on public.delivery_checks;
create policy delivery_add on public.delivery_checks for insert to authenticated with check (side = public.my_delivery_side());
drop policy if exists delivery_edit on public.delivery_checks;
create policy delivery_edit on public.delivery_checks for update to authenticated using (side = public.my_delivery_side()) with check (side = public.my_delivery_side());

commit;

notify pgrst, 'reload schema';
