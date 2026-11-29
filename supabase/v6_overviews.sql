-- v6：参加企業の業界分類と、業界の概況一覧（調査報告書から抽出した市場・産業の概況）
-- v5 のあとに一度だけ実行する。概況の中身は公開リポジトリに置かず、SQLエディタから直接入れる。
alter table public.projects add column if not exists industry text default '';

create table if not exists public.market_overviews (
  id           text primary key default ('mo' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  fiscal_year  int,
  level        text not null default '企業別の市場動向',   -- 国の産業概況 / 企業別の市場動向
  country      text not null default '',
  industry     text not null default '',
  market       text not null default '',                  -- 市場・産業の名前
  body         text not null default '',                  -- 概況（机上調査）
  field_notes  text not null default '',                  -- 現地で分かったこと
  company      text not null default '',
  product      text not null default '',
  project_id   text references public.projects(id) on delete set null,
  source       text not null default '',
  source_url   text not null default '' check (source_url = '' or source_url like 'http%'),
  created_at   timestamptz default now(),
  updated_at   timestamptz default now()
);
grant select, insert, update, delete on public.market_overviews to authenticated;
alter table public.market_overviews enable row level security;
drop policy if exists overviews_all on public.market_overviews;
create policy overviews_all on public.market_overviews for all to authenticated using (public.is_member()) with check (public.is_member());
create index if not exists overviews_country_idx on public.market_overviews(country, industry);
