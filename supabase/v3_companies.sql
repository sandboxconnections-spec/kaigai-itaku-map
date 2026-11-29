-- v3：関連企業・商品（PASSAGEから同期）と、現地調査（学生がPASSAGEで撮った写真）の受け皿
-- v2 のあとに一度だけ実行する。閲覧・編集はメンバーだけ。書き込みは主に同期処理（サービスキー）が行う。

-- 関連企業（2×2インターンシップ・丸ごと海外事業部で扱う日本の企業）
create table if not exists public.companies (
  id              text primary key default ('c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  passage_id      text unique,                     -- PASSAGE の suppliers.id
  name            text not null,
  name_norm       text not null default '',        -- 照合用（株式会社などを除いた小文字）
  address         text default '',
  prefecture      text default '',
  factory_address text default '',
  sales_channels  text default '',
  description     text default '',
  url             text default '' check (url = '' or url like 'http%'),
  origin          text not null default '追加',    -- PASSAGE / 現地調査 / 追加
  verified        boolean not null default true,   -- 現地調査で自動作成したものは false（要確認）
  created_at      timestamptz default now(),
  updated_at      timestamptz default now()
);

-- 商品
create table if not exists public.products (
  id              text primary key default ('p' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  passage_id      text unique,                     -- PASSAGE の products.id
  company_id      text references public.companies(id) on delete set null,
  name_ja         text not null default '',
  name_en         text default '',
  category        text default '',
  description     text default '',
  story           text default '',
  usage           text default '',
  jan_code        text default '',
  hs_code         text default '',
  certifications  text default '',
  export_history  text default '',
  retail_price    numeric,
  wholesale_price numeric,
  currency        text default 'JPY',
  min_order_qty   text default '',
  lead_time       text default '',
  status          text default '',
  image_urls      text[] not null default '{}',
  origin          text not null default '追加',
  created_at      timestamptz default now(),
  updated_at      timestamptz default now()
);

-- 現地調査（学生がPASSAGEの「現地調査モード」で撮影 → 読み取り → 同期）
create table if not exists public.field_observations (
  id                   text primary key default ('o' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  passage_id           text unique,                -- PASSAGE の field_observations.id
  product_name         text default '',
  brand                text default '',
  manufacturer_name    text default '',
  manufacturer_address text default '',
  importer_name        text default '',
  importer_address     text default '',
  importer_country     text default '',
  country              text default '',            -- 撮影した国
  city                 text default '',
  store                text default '',
  price                numeric,
  currency             text default '',
  barcode              text default '',
  photo_url            text default '',
  captured_by          text default '',            -- 学生の表示名（メールアドレスは持たない）
  captured_at          timestamptz,
  company_id           text references public.companies(id) on delete set null,
  product_id           text references public.products(id) on delete set null,
  importer_id          text references public.importers(id) on delete set null,
  status               text not null default '自動分類' check (status in ('自動分類','確認済み','要確認','対象外')),
  note                 text default '',
  raw                  jsonb,
  created_at           timestamptz default now(),
  updated_at           timestamptz default now()
);

-- 同期の記録
create table if not exists public.sync_runs (
  id         bigint generated always as identity primary key,
  source     text not null,
  ran_at     timestamptz default now(),
  summary    text default ''
);

-- インポーターにも照合用の列を足す
alter table public.importers add column if not exists name_norm text not null default '';

grant select, insert, update, delete on public.companies, public.products, public.field_observations to authenticated;
grant select on public.sync_runs to authenticated;
alter table public.companies          enable row level security;
alter table public.products           enable row level security;
alter table public.field_observations enable row level security;
alter table public.sync_runs          enable row level security;

drop policy if exists companies_all on public.companies;
create policy companies_all on public.companies for all to authenticated using (public.is_member()) with check (public.is_member());
drop policy if exists products_all on public.products;
create policy products_all on public.products for all to authenticated using (public.is_member()) with check (public.is_member());
drop policy if exists observations_all on public.field_observations;
create policy observations_all on public.field_observations for all to authenticated using (public.is_member()) with check (public.is_member());
drop policy if exists sync_runs_read on public.sync_runs;
create policy sync_runs_read on public.sync_runs for select to authenticated using (public.is_member());

create index if not exists products_company_idx on public.products(company_id);
create index if not exists obs_company_idx on public.field_observations(company_id);
create index if not exists obs_importer_idx on public.field_observations(importer_id);
