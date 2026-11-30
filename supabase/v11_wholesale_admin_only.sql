-- v11：商品の卸値を admin だけが見る・書ける表へ分ける（指示書 v1.1 2章の1・段階1-2）
-- v10 のあとに一度だけ実行する。何度流しても同じ結果になる。
--
-- なぜ表を分けるか：行ごとの権限（RLS）は「行」を隠す仕組みで、「列」は隠せない。
-- products は partner（日本エージェンシー）も読むので、卸値を同じ表に置いたままでは API から見えてしまう。
-- そこで卸値だけを product_wholesale（admin だけ）へ移し、products からは列を外す。
--
-- 控え：列を外す前に、卸値の入っている行を backup スキーマへ写す（backup は API に出ない）。

create schema if not exists backup;
revoke all on schema backup from anon, authenticated;

create table if not exists public.product_wholesale (
  product_id      text primary key references public.products(id) on delete cascade,
  wholesale_price numeric check (wholesale_price is null or wholesale_price >= 0),
  updated_at      timestamptz not null default now()
);

do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'products' and column_name = 'wholesale_price') then
    -- 控え（何度流しても上書きしない）
    execute 'create table if not exists backup.products_wholesale_20261130 as
             select id, wholesale_price, now() as copied_at from public.products where wholesale_price is not null';
    -- 移す
    execute 'insert into public.product_wholesale (product_id, wholesale_price)
             select id, wholesale_price from public.products where wholesale_price is not null
             on conflict (product_id) do update set wholesale_price = excluded.wholesale_price, updated_at = now()';
    -- 外す
    execute 'alter table public.products drop column wholesale_price';
  end if;
end $$;

grant select, insert, update, delete on public.product_wholesale to authenticated;
alter table public.product_wholesale enable row level security;
drop policy if exists product_wholesale_internal on public.product_wholesale;
create policy product_wholesale_internal on public.product_wholesale for all to authenticated
  using (public.is_internal()) with check (public.is_internal());
