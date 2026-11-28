-- v2：全ページをメンバー限定にし、海外展示会・海外インポーターのテーブルを追加する。
-- schema.sql / seed.sql のあとに一度だけ実行する。続けて fairs_seed.sql と importers_seed.sql を実行する。

-- 1) 国内自治体案件：閲覧もメンバーだけ
revoke select on public.cases from anon;
drop policy if exists cases_read on public.cases;
create policy cases_read on public.cases for select to authenticated using (public.is_member());

-- 2) 海外展示会・商談会
create table if not exists public.fairs (
  id            text primary key default ('u' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  name          text not null,
  kind          text not null default '展示会',   -- 展示会 / 商談会 / ミッション / 販促・テスト販売 / 支援プログラム
  cats          text[] not null default '{}',      -- ジェトロの産業分類
  country       text default '',
  city          text default '',
  region        text default '',
  iso           integer,
  lat           double precision,
  lng           double precision,
  start_date    text,                               -- YYYY-MM-DD または YYYY-MM
  end_date      text,
  recruit       text default '',
  status        text default '',                    -- 受付中 / 受付開始予定 / 受付終了
  jetro         text default '' check (jetro = '' or jetro like 'https://%'),
  url           text default '' check (url = '' or url like 'https://%' or url like 'http://%'),
  tags          text[] not null default '{}',
  note          text default '',
  market        text default '',                    -- 国内開催の商談会で対象となる国・地域
  market_region text default '',
  contact       text default '',
  src           text default '',
  created_by    text,
  created_at    timestamptz default now(),
  updated_at    timestamptz default now()
);

-- 3) 海外インポーター
create table if not exists public.importers (
  id          text primary key default ('u' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  name        text not null,
  country     text not null default '',
  city        text default '',
  region      text default '',
  lat         double precision,
  lng         double precision,
  category    text default '食品・飲料',
  buyer_types text[] not null default '{}',          -- 商社・卸売業 / 小売業 / 外食 / 食品加工業 / EC など
  interests   text[] not null default '{}',          -- 関心品目（優先順）
  detail      text default '',
  url         text default '' check (url = '' or url like 'https://%' or url like 'http://%'),
  source      text default '',
  source_url  text default '',
  origin      text default '追加',                    -- ジェトロ / 追加
  created_by  text,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

-- インポーターごとの社内メモ（状況・担当・メモ）
create table if not exists public.importer_tracking (
  importer_id text primary key references public.importers(id) on delete cascade,
  status      text not null default '未接触' check (status in ('未接触','候補','連絡済み','商談中','取引中','見送り')),
  owner_name  text default '',
  memo        text default '',
  updated_at  timestamptz default now(),
  updated_by  text
);

grant select, insert, update, delete on public.fairs, public.importers, public.importer_tracking to authenticated;
alter table public.fairs             enable row level security;
alter table public.importers         enable row level security;
alter table public.importer_tracking enable row level security;

drop policy if exists fairs_all on public.fairs;
create policy fairs_all on public.fairs for all to authenticated using (public.is_member()) with check (public.is_member());
drop policy if exists importers_all on public.importers;
create policy importers_all on public.importers for all to authenticated using (public.is_member()) with check (public.is_member());
drop policy if exists itrack_all on public.importer_tracking;
create policy itrack_all on public.importer_tracking for all to authenticated using (public.is_member()) with check (public.is_member());
