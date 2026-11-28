-- 海外展開 委託案件マップ：Supabase スキーマ
-- SQL Editor に貼り付けて一度だけ実行する。続けて seed.sql を実行する。

create extension if not exists pgcrypto;

-- 編集できるメンバー（SBC・日本エージェンシー）。ダッシュボードから行を足す。
create table if not exists public.members (
  email      text primary key,
  name       text not null,
  org        text default '',
  created_at timestamptz default now()
);

-- ログイン中のメールアドレスがメンバーかどうか
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.members m
    where lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- 案件（公開情報）。誰でも閲覧、メンバーだけ編集
create table if not exists public.cases (
  id         text primary key default ('u' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  pref       text not null check (pref ~ '^[0-9]{2}$'),          -- '00' = 国, '01'〜'47' = 都道府県
  org        text not null,
  title      text not null,
  cat        text not null,
  mkt        text default '',
  budget     integer check (budget is null or budget >= 0),         -- 委託上限（万円・税込）
  month      smallint check (month is null or month between 1 and 12), -- 公募が始まる月
  yr         text default '',
  fit        smallint default 2 check (fit between 1 and 3),       -- 相性 3高 2中 1低
  url        text check (url is null or url = '' or url like 'https://%'),
  note       text default '',
  winner     text default '',
  deadline   date,                                                  -- 今回の公募の締切日
  source     text default '追加',                                   -- 調査 / 追加 / 自動
  created_at timestamptz default now(),
  created_by text
);

-- 社内の状況・担当者・メモ（メンバーだけ閲覧・編集）
create table if not exists public.case_tracking (
  case_id     text primary key references public.cases(id) on delete cascade,
  status      text not null default '未検討'
              check (status in ('未検討','検討中','応募予定','応募済み','受託','見送り')),
  owner_name  text default '',
  owner_email text default '',
  memo        text default '',
  updated_at  timestamptz default now(),
  updated_by  text
);

-- 定期チェックで見つかった新着候補（メンバーだけ）
create table if not exists public.candidates (
  id           uuid primary key default gen_random_uuid(),
  link         text not null unique,
  title        text not null,
  source_label text default '',
  pref         text default '',
  found_at     timestamptz default now(),
  state        text not null default 'new' check (state in ('new','adopted','ignored'))
);

-- 締切通知の送信記録（自動処理だけが使う）
create table if not exists public.notify_log (
  case_id     text not null,
  days_before integer not null,
  sent_on     date not null default current_date,
  primary key (case_id, days_before, sent_on)
);

-- 画面（anon / authenticated）から使えるようにする。中身は下の RLS で絞る
grant usage on schema public to anon, authenticated;
grant select on public.cases to anon;
grant select, insert, update, delete on public.cases, public.case_tracking, public.candidates to authenticated;
grant select on public.members to authenticated;
grant execute on function public.is_member() to anon, authenticated;

alter table public.members       enable row level security;
alter table public.cases         enable row level security;
alter table public.case_tracking enable row level security;
alter table public.candidates    enable row level security;
alter table public.notify_log    enable row level security;

drop policy if exists members_read on public.members;
create policy members_read on public.members for select to authenticated using (public.is_member());

drop policy if exists cases_read on public.cases;
create policy cases_read on public.cases for select to anon, authenticated using (true);
drop policy if exists cases_insert on public.cases;
create policy cases_insert on public.cases for insert to authenticated with check (public.is_member());
drop policy if exists cases_update on public.cases;
create policy cases_update on public.cases for update to authenticated using (public.is_member()) with check (public.is_member());
drop policy if exists cases_delete on public.cases;
create policy cases_delete on public.cases for delete to authenticated using (public.is_member());

drop policy if exists tracking_all on public.case_tracking;
create policy tracking_all on public.case_tracking for all to authenticated using (public.is_member()) with check (public.is_member());

drop policy if exists candidates_all on public.candidates;
create policy candidates_all on public.candidates for all to authenticated using (public.is_member()) with check (public.is_member());
-- notify_log にはポリシーを作らない（サービスキーだけが読み書きする）

-- 最初のメンバー（メールアドレスを書き換えて実行する）
-- insert into public.members (email, name, org) values
--   ('you@example.com', '中村', 'SBC'),
--   ('partner@example.com', '担当者名', '日本エージェンシー');
