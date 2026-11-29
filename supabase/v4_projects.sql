-- v4：案件ボード・見込み客（日本エージェンシーと共同で見る）
-- v3 のあとに一度だけ実行する。何度実行しても壊れない。
--
-- 権限の考え方
--   members.role = 'admin'   … SandBoxConnections（すべてのタブ）。既存のメンバーは全員これになる。
--   members.role = 'partner' … 日本エージェンシーなど（案件・海外展示会・海外インポーター・関連企業。国内自治体案件と新着候補は見えない）
--   workspace …… 将来、別の会社に販売したときにデータを分けるための区切り。今は 'marugoto' 1つだけ。

alter table public.members add column if not exists role text not null default 'admin';
alter table public.members drop constraint if exists members_role_check;
alter table public.members add constraint members_role_check check (role in ('admin', 'partner'));

-- SandBox社内だけが見るもの（国内自治体案件・新着候補）の判定
create or replace function public.is_internal() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.members m
    where lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', '')) and m.role = 'admin'
  );
$$;
grant execute on function public.is_internal() to authenticated;

-- 既存の社内向けの表は admin だけに絞る（パートナーには見せない）
drop policy if exists cases_read on public.cases;
create policy cases_read on public.cases for select to authenticated using (public.is_internal());
drop policy if exists cases_insert on public.cases;
create policy cases_insert on public.cases for insert to authenticated with check (public.is_internal());
drop policy if exists cases_update on public.cases;
create policy cases_update on public.cases for update to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists cases_delete on public.cases;
create policy cases_delete on public.cases for delete to authenticated using (public.is_internal());
drop policy if exists tracking_all on public.case_tracking;
create policy tracking_all on public.case_tracking for all to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists candidates_all on public.candidates;
create policy candidates_all on public.candidates for all to authenticated using (public.is_internal()) with check (public.is_internal());
-- 関連企業・商品・現地調査（PASSAGE）はパートナーにも見せる（2026-11-29 決定）
drop policy if exists companies_all on public.companies;
create policy companies_all on public.companies for all to authenticated using (public.is_member()) with check (public.is_member());
drop policy if exists products_all on public.products;
create policy products_all on public.products for all to authenticated using (public.is_member()) with check (public.is_member());
drop policy if exists observations_all on public.field_observations;
create policy observations_all on public.field_observations for all to authenticated using (public.is_member()) with check (public.is_member());

-- 見込み客 〜 案件（1社1案件。段階で「見込み客」と「進行中の案件」に分かれて見える）
create table if not exists public.projects (
  id               text primary key default ('pj' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  workspace        text not null default 'marugoto',
  client_name      text not null,                  -- 企業名
  company_id       text references public.companies(id) on delete set null,
  product_name     text default '',                -- 対象の商品
  country          text default '',                -- タイ／ベトナム／インド…
  city             text default '',
  plan             text not null default '海外調査' check (plan in ('海外調査','展示会パッケージ','ビーガン商品づくり','アリババ掲載のみ','その他')),
  alibaba          text not null default 'なし' check (alibaba in ('なし','月払い','年払い','検討中')),
  amount_man       numeric,                         -- 金額（万円・税別）
  stage            text not null default '問い合わせ' check (stage in ('問い合わせ','個別相談','提案・見積','契約','STEP1','STEP2','STEP3','STEP4','STEP5','納品完了','保留','失注')),
  sales_org        text not null default 'SandBoxConnections',   -- 営業の窓口（SandBoxConnections／日本エージェンシー）
  sales_owner      text default '',
  research_owner   text default '',
  referral         text default '',                -- 紹介元
  contact_person   text default '',                -- 先方の担当者（役職・氏名）
  hypothesis       text default '',                -- 決定した仮説
  next_action      text default '',
  next_action_date date,
  start_date       date,
  note             text default '',
  created_by       text default '',
  created_at       timestamptz default now(),
  updated_at       timestamptz default now()
);

-- STEP1〜5 の日程と状況（報告書の「全体スケジュール」と同じ）
create table if not exists public.project_steps (
  project_id   text not null references public.projects(id) on delete cascade,
  step         int  not null check (step between 1 and 5),
  start_date   date,
  end_date     date,
  report_date  date,
  status       text not null default '未着手' check (status in ('未着手','進行中','報告済み','確定')),
  note         text default '',
  primary key (project_id, step)
);

-- 確認事項と担当（報告書の最後のページと同じ）
create table if not exists public.project_tasks (
  id          text primary key default ('t' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  project_id  text not null references public.projects(id) on delete cascade,
  step        int check (step between 1 and 5),
  title       text not null,
  side        text not null default '調査担当' check (side in ('企業様','調査担当','SandBoxConnections','日本エージェンシー')),
  owner_name  text default '',
  due         date,
  status      text not null default '要確認' check (status in ('要確認','対応中','完了')),
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

grant select, insert, update, delete on public.projects, public.project_steps, public.project_tasks to authenticated;
alter table public.projects      enable row level security;
alter table public.project_steps enable row level security;
alter table public.project_tasks enable row level security;
drop policy if exists projects_all on public.projects;
create policy projects_all on public.projects for all to authenticated using (public.is_member()) with check (public.is_member());
drop policy if exists psteps_all on public.project_steps;
create policy psteps_all on public.project_steps for all to authenticated using (public.is_member()) with check (public.is_member());
drop policy if exists ptasks_all on public.project_tasks;
create policy ptasks_all on public.project_tasks for all to authenticated using (public.is_member()) with check (public.is_member());

create index if not exists ptasks_project_idx on public.project_tasks(project_id);
create index if not exists ptasks_due_idx on public.project_tasks(due) where status <> '完了';

-- 日本エージェンシーの方を追加するとき（例。実行前にメールアドレスを書き換える）
-- insert into public.members (email, name, org, role) values ('someone@example.co.jp', '氏名', '日本エージェンシー', 'partner');
