-- v40：EC の在庫（在庫の一覧・入荷と出荷・棚卸・変わった履歴）
-- v35 のあとに一度だけ実行する。足すだけ（今ある表・行は変えない）。何度流しても同じ結果になる
--
-- だれが使うか：運営（admin・SandBoxConnections）だけ。partner・学生・ログインなしは何も見えない（v35 と同じ）
-- 決まり
--   - 在庫の数は、画面から直接は書き換えられない（列の権限が無い）。必ず ec_stock_apply() を通り、理由と履歴が残る
--   - 履歴（ec_stock_moves）は、直すことも消すこともできない
--   - 数を「この数にする」とき（訂正・棚卸）は、画面で見ていた数（was）と今の数が違えば断る。2人が同時に直して片方が消えるのを防ぐ
--   - 在庫は0より少なくならない。買った人の名前・住所・電話は持たない（メモにメール・電話は入れられない）
--   - 在庫の記録がある商品は消せない（履歴ごと消えるのを防ぐ）。扱わなくなった商品は managed を false にする
begin;

create table if not exists public.ec_stock (
  id          text primary key default ('es' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
  product_id  text not null references public.products(id) on delete restrict,
  variant     text not null default '' check (char_length(variant) <= 60),            -- 色・サイズなど。1種類だけなら空
  code        text not null default '' check (char_length(code) <= 40),               -- 品番
  barcode     text not null default '' check (barcode ~ '^[0-9A-Za-z-]{0,48}$'),      -- JAN など
  qty         integer not null default 0 check (qty between 0 and 100000),
  managed     boolean not null default true,                                          -- 在庫を数える商品か
  alert_on    boolean not null default true,                                          -- 少なくなったら知らせる
  alert_at    integer not null default 3 check (alert_at between 0 and 100000),       -- この数以下で「少ない」
  counted_at  timestamptz,                                                            -- 最後に棚卸をした時刻
  updated_by  text not null default '',
  updated_at  timestamptz not null default now(),
  unique (product_id, variant),
  check (public.ec_no_contacts(variant))
);
create unique index if not exists ec_stock_barcode_one on public.ec_stock (barcode) where barcode <> '';

create table if not exists public.ec_stock_moves (
  id         bigint generated always as identity primary key,
  stock_id   text not null references public.ec_stock(id) on delete restrict,
  kind       text not null check (kind in ('初めの数', '入荷', '返品', '販売', '見本・贈り物', '破損・廃棄', '棚卸', '訂正')),
  delta      integer not null,
  qty_after  integer not null check (qty_after >= 0),
  note       text not null default '' check (char_length(note) <= 200 and public.ec_no_contacts(note)),
  made_by    text not null default '',
  made_at    timestamptz not null default now(),
  check (kind not in ('入荷', '返品') or delta > 0),
  check (kind not in ('販売', '見本・贈り物', '破損・廃棄') or delta < 0),
  check (kind = '棚卸' or kind = '初めの数' or delta <> 0)
);
create index if not exists ec_stock_moves_idx on public.ec_stock_moves (stock_id, id desc);

-- だれがいつ直したかは DB が入れる。商品は付け替えられない
create or replace function public.ec_stock_stamp() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.product_id <> old.product_id then raise exception '在庫の商品は付け替えられません' using errcode = 'check_violation'; end if;
  new.updated_by := lower(coalesce(auth.jwt() ->> 'email', '')); new.updated_at := now();
  return new;
end $$;
drop trigger if exists ec_stock_stamp on public.ec_stock;
create trigger ec_stock_stamp before insert or update on public.ec_stock for each row execute function public.ec_stock_stamp();

-- 数を変える。1件でも決まりに合わなければ、全部を元に戻す
-- p_rows：[{"id":"…","delta":-2}] か [{"id":"…","qty":10,"was":12}]（was＝画面で見ていた数）。500件まで
create or replace function public.ec_stock_apply(p_kind text, p_rows jsonb, p_note text default '') returns setof public.ec_stock
language plpgsql security definer set search_path = public as $$
declare r jsonb; s public.ec_stock; d integer; who text := lower(coalesce(auth.jwt() ->> 'email', '')); ids text[] := '{}';
begin
  if not coalesce(public.is_internal(), false) then raise exception 'この操作は運営だけができます' using errcode = 'insufficient_privilege'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) not between 1 and 500 then raise exception '在庫の行は1〜500件にしてください' using errcode = 'check_violation'; end if;
  for r in select x from jsonb_array_elements(p_rows) x order by x ->> 'id' loop
    select * into s from public.ec_stock where id = r ->> 'id' for update;
    if s.id is null then raise exception '在庫の行が見つかりません' using errcode = 'check_violation'; end if;
    if (r ? 'qty') = (r ? 'delta') then raise exception '数の入れ方がちがいます' using errcode = 'check_violation'; end if;
    if r ? 'qty' then
      if (r ->> 'was') is null or (r ->> 'was')::integer <> s.qty then raise exception 'ほかの人が先に在庫を変えました。読み込み直してください' using errcode = 'check_violation'; end if;
      d := (r ->> 'qty')::integer - s.qty;
    else d := (r ->> 'delta')::integer; end if;
    if d is null then raise exception '数を入れてください' using errcode = 'check_violation'; end if;
    if s.qty + d < 0 then raise exception '在庫が足りません（今 % 個）', s.qty using errcode = 'check_violation'; end if;
    update public.ec_stock set qty = s.qty + d, counted_at = case when p_kind = '棚卸' then now() else counted_at end where id = s.id;
    insert into public.ec_stock_moves (stock_id, kind, delta, qty_after, note, made_by) values (s.id, p_kind, d, s.qty + d, trim(coalesce(p_note, '')), who);
    ids := ids || s.id;
  end loop;
  return query select * from public.ec_stock where id = any(ids);
end $$;
revoke execute on function public.ec_stock_apply(text, jsonb, text) from public, anon;
grant execute on function public.ec_stock_apply(text, jsonb, text) to authenticated;

-- 権限：運営（admin）だけ。qty・counted_at の列には書く権限を付けない
revoke all on public.ec_stock, public.ec_stock_moves from anon, authenticated;
grant select on public.ec_stock, public.ec_stock_moves to authenticated;
grant insert (product_id, variant, code, barcode, managed, alert_on, alert_at) on public.ec_stock to authenticated;
grant update (variant, code, barcode, managed, alert_on, alert_at) on public.ec_stock to authenticated;
alter table public.ec_stock       enable row level security;
alter table public.ec_stock_moves enable row level security;
drop policy if exists ec_stock_internal on public.ec_stock;
create policy ec_stock_internal on public.ec_stock for all to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists ec_stock_moves_internal on public.ec_stock_moves;
create policy ec_stock_moves_internal on public.ec_stock_moves for select to authenticated using (public.is_internal());

commit;

notify pgrst, 'reload schema';
