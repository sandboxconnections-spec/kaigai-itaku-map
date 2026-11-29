-- v10：PASSAGEの中身を本体へ移すための受け皿（段階1）
-- v9 のあとに一度だけ実行する。何度流しても同じ結果になる（if not exists / drop policy if exists）。
-- 既存の行は消さない・書き換えない。列を足す・表を作る・バケットを作るだけ。
-- 本番に流すのは管理者（SBC）の確認のあと。

------------------------------------------------------------
-- 1. 関連企業（PASSAGE の suppliers）
------------------------------------------------------------
alter table public.companies add column if not exists storage_address text not null default '';  -- 保管場所の住所
alter table public.companies add column if not exists order_contact   text not null default '';  -- 発注の担当窓口
alter table public.companies add column if not exists order_method    text not null default '';  -- 発注の方法（メール/FAX/その他）

-- 担当者の連絡先：admin だけが見る。partner と学生には見せない
create table if not exists public.company_contacts (
  id            text primary key default ('cc' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  company_id    text not null references public.companies(id) on delete cascade,
  passage_id    text unique,                 -- PASSAGE の suppliers.id（1社1行）
  contact_name  text not null default '',
  title         text not null default '',    -- 役職
  tel           text not null default '',
  mobile        text not null default '',
  email         text not null default '',
  fax           text not null default '',
  created_at    timestamptz default now(),
  updated_at    timestamptz default now()
);
create index if not exists company_contacts_company_idx on public.company_contacts(company_id);

------------------------------------------------------------
-- 2. 商品（PASSAGE の products）
------------------------------------------------------------
alter table public.products add column if not exists passage_category    text not null default ''
  check (passage_category in ('', 'food', 'cosmetic', 'cutlery', 'general'));               -- 元の区分（category は品目名のまま）
alter table public.products add column if not exists tax_basis           text not null default 'excl'
  check (tax_basis in ('excl', 'incl'));                                                      -- 税抜/税込
alter table public.products add column if not exists has_sds             boolean not null default false;
alter table public.products add column if not exists label_image_path    text not null default '';   -- バケット product-images でのパス
alter table public.products add column if not exists image_paths         text[] not null default '{}'; -- 同上（商品の写真）
alter table public.products add column if not exists units_per_case      integer;
alter table public.products add column if not exists units_per_case_note text not null default '';
alter table public.products add column if not exists case_width_mm       numeric;
alter table public.products add column if not exists case_height_mm      numeric;
alter table public.products add column if not exists case_depth_mm       numeric;
alter table public.products add column if not exists case_weight_g       numeric;
alter table public.products add column if not exists min_delivery_unit   text not null default '';
-- min_order_qty は text のまま（PASSAGE の整数は文字にして入れる。失われる値は無い）

-- 商品の素材（部位＋素材）。商品を消すと一緒に消える
create table if not exists public.product_materials (
  id          text primary key default ('pm' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  passage_id  text unique,
  product_id  text not null references public.products(id) on delete cascade,
  sort_order  integer not null default 0,
  part        text not null default '',
  material    text not null default '',
  created_at  timestamptz default now()
);
create index if not exists product_materials_product_idx on public.product_materials(product_id, sort_order);

-- 素材の入れ替え：「消す・入れる」を1回で（PASSAGE の replace_product_materials と同じ）
create or replace function public.replace_product_materials(p_product_id text, p_rows jsonb)
returns void language plpgsql security invoker set search_path = public as $$
begin
  delete from public.product_materials where product_id = p_product_id;
  insert into public.product_materials (product_id, sort_order, part, material)
  select p_product_id, (r.ord - 1)::int, coalesce(r.v->>'part', ''), coalesce(r.v->>'material', '')
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) with ordinality as r(v, ord);
end $$;

------------------------------------------------------------
-- 3. 輸出の参照データ（PASSAGE の countries / tariff_rates / required_field_defs / reg_rules）
--    読むのはメンバー、書けるのは admin だけ
------------------------------------------------------------
create table if not exists public.export_countries (
  code        text primary key,               -- 'IN','SG','TH','VN','JP' 等
  name_ja     text not null,
  name_en     text not null,
  flag        text,
  gateway     text not null,                  -- 'ICEGATE','NACCS' 等
  currency    text not null,
  fx_to_jpy   numeric not null,               -- 1円が現地通貨でいくらか（向きに注意）
  authority   text,
  fta_scheme  text,
  is_active   boolean not null default true,
  updated_at  timestamptz not null default now()
);

create table if not exists public.export_tariff_rates (
  id          text primary key default ('tr' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  passage_id  text unique,
  dest_code   text not null references public.export_countries(code),
  category    text not null check (category in ('food', 'cosmetic', 'cutlery', 'general')),
  rates       jsonb not null,                 -- 例(IN): {"bcd":0.30,"sws":0.10,"igst":0.12}
  note        text,
  is_estimate boolean not null default true,
  updated_at  timestamptz not null default now(),
  unique (dest_code, category)
);

create table if not exists public.export_required_fields (
  id          text primary key default ('rf' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  passage_id  text unique,
  dest_code   text references public.export_countries(code),   -- 空＝全仕向国共通
  category    text not null check (category in ('food', 'cosmetic', 'cutlery', 'general')),
  field_key   text not null,
  hint        text,
  is_critical boolean not null default true,
  sort_order  integer not null default 0
);

create table if not exists public.export_reg_rules (
  id          text primary key default ('rr' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  passage_id  text unique,
  dest_code   text not null references public.export_countries(code),
  category    text not null check (category in ('food', 'cosmetic', 'cutlery', 'general')),
  sev         text not null check (sev in ('high', 'med', 'low')),
  title       text not null,
  body        text not null,
  sort_order  integer not null default 0,
  source_url  text,
  updated_at  timestamptz not null default now()
);

------------------------------------------------------------
-- 4. 退避（置き場がまだ無い表を、元の行のまま持つ）。admin だけ
--    段階5（輸出の下準備）の表・使っていない表・組織・メンバー・招待
------------------------------------------------------------
create table if not exists public.passage_raw (
  table_name  text not null,
  passage_id  text not null,                  -- 元の主キー（複合でないもの）
  row         jsonb not null,                 -- 元の行（列名そのまま）
  copied_at   timestamptz not null default now(),
  primary key (table_name, passage_id)
);

------------------------------------------------------------
-- 5. 権限
------------------------------------------------------------
grant select, insert, update, delete on public.company_contacts, public.product_materials to authenticated;
grant select, insert, update, delete on public.export_countries, public.export_tariff_rates,
  public.export_required_fields, public.export_reg_rules to authenticated;
grant select on public.passage_raw to authenticated;
grant execute on function public.replace_product_materials(text, jsonb) to authenticated;

alter table public.company_contacts       enable row level security;
alter table public.product_materials      enable row level security;
alter table public.export_countries       enable row level security;
alter table public.export_tariff_rates    enable row level security;
alter table public.export_required_fields enable row level security;
alter table public.export_reg_rules       enable row level security;
alter table public.passage_raw            enable row level security;

drop policy if exists company_contacts_internal on public.company_contacts;
create policy company_contacts_internal on public.company_contacts for all to authenticated
  using (public.is_internal()) with check (public.is_internal());

drop policy if exists product_materials_all on public.product_materials;
create policy product_materials_all on public.product_materials for all to authenticated
  using (public.is_member()) with check (public.is_member());

do $$
declare t text;
begin
  foreach t in array array['export_countries', 'export_tariff_rates', 'export_required_fields', 'export_reg_rules'] loop
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_member())', t || '_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_write', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_internal()) with check (public.is_internal())', t || '_write', t);
  end loop;
end $$;

drop policy if exists passage_raw_internal on public.passage_raw;
create policy passage_raw_internal on public.passage_raw for select to authenticated using (public.is_internal());

------------------------------------------------------------
-- 6. 写真と書類のバケット（非公開。画面では署名付きURLで出す）
--    product-images  ：商品の写真。見るのはメンバー、上げ・消しは admin
--    passage-documents：輸出の下準備の添付書類（段階5まで保管）。admin だけ
------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('product-images', 'product-images', false)
  on conflict (id) do update set public = false;
insert into storage.buckets (id, name, public) values ('passage-documents', 'passage-documents', false)
  on conflict (id) do update set public = false;

drop policy if exists product_images_read on storage.objects;
create policy product_images_read on storage.objects for select to authenticated
  using (bucket_id = 'product-images' and public.is_member());
drop policy if exists product_images_write on storage.objects;
create policy product_images_write on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and public.is_internal());
drop policy if exists product_images_update on storage.objects;
create policy product_images_update on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and public.is_internal());
drop policy if exists product_images_delete on storage.objects;
create policy product_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and public.is_internal());
drop policy if exists passage_documents_internal on storage.objects;
create policy passage_documents_internal on storage.objects for select to authenticated
  using (bucket_id = 'passage-documents' and public.is_internal());
