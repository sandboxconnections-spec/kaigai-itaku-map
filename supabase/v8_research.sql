-- v8：調査計画と調査の記録
-- v7 のあとに一度だけ実行する。
-- ・調査計画（STEP2）：何を・誰に・何件調べるか。参加企業ごとに行を持つ。
-- ・調査の記録（STEP1・3・4）：インタビュー／店頭調査／机上調査 の3種類だけ。
--   学生は PASSAGE で入力し、同期で入る（source='PASSAGE'）。社内メンバーは画面から手入力もできる。
--   取材相手・学生の氏名や連絡先は入れない（欄を作らない）。相手は「属性」で書く。

create table if not exists public.research_plan_items (
  id          text primary key default ('rp' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  project_id  text not null references public.projects(id) on delete cascade,
  step        int check (step between 1 and 5),
  kind        text not null check (kind in ('インタビュー', '店頭調査', '机上調査')),
  target      text not null default '',     -- 相手：消費者／小売店・バイヤー／輸入業者・卸／飲食店・ホテル／企業・団体／行政・公的機関
  topic       text not null default '',     -- 調べること・確かめる仮説
  goal        int  not null default 1 check (goal >= 0),
  sort        int  not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists research_plan_items_project on public.research_plan_items(project_id);

create table if not exists public.research_records (
  id            text primary key default ('rr' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  project_id    text not null references public.projects(id) on delete cascade,
  plan_item_id  text references public.research_plan_items(id) on delete set null,
  kind          text not null check (kind in ('インタビュー', '店頭調査', '机上調査')),
  target        text not null default '',
  recorded_on   date,
  country       text not null default '',
  city          text not null default '',
  place         text not null default '',   -- 店舗・機関・会場の名前（個人名は入れない）
  respondent    text not null default '',   -- 相手の属性（例：30代女性・会社員／輸入業者の購買担当）
  findings      text not null default '',   -- 分かったこと
  quotes        text not null default '',   -- 印象に残った発言（原文のまま）
  product       text not null default '',   -- 店頭調査：商品名・ブランド
  price         numeric,
  currency      text not null default '',
  deck_section  text not null default '' check (deck_section in ('', '国の概況', '使用シーン', 'ペルソナ', 'ターゲット市場', '競合・価格', '販路・取扱条件', '展示会', '規制・法律')),
  photo_url     text not null default '',
  audio_url     text not null default '',
  source        text not null default '手入力' check (source in ('手入力', 'PASSAGE')),
  passage_id    text unique,
  passage_author text not null default '',  -- PASSAGE 側の匿名ID（氏名は入れない）
  status        text not null default '未確認' check (status in ('未確認', '確認済み', '差し戻し')),
  review_note   text not null default '',
  reviewed_by   text not null default '',
  reviewed_at   timestamptz,
  created_by    text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists research_records_project on public.research_records(project_id);

grant select, insert, update, delete on public.research_plan_items, public.research_records to authenticated;
alter table public.research_plan_items enable row level security;
alter table public.research_records    enable row level security;
drop policy if exists rplan_all on public.research_plan_items;
create policy rplan_all on public.research_plan_items for all to authenticated using (public.is_member()) with check (public.is_member());
drop policy if exists rrec_all on public.research_records;
create policy rrec_all on public.research_records for all to authenticated using (public.is_member()) with check (public.is_member());
