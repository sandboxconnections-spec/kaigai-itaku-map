-- v9：1社あたりの調査コストと成果
-- v8 のあとに一度だけ実行する。
-- ・費用の明細（project_costs）は SandBoxConnections（admin）だけが見られる。
-- ・渡航日数・外部委託の目安・その後の成果は参加企業（projects）に持たせ、日本エージェンシーとも共有する。

create table if not exists public.project_costs (
  id          text primary key default ('pc' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  project_id  text not null references public.projects(id) on delete cascade,
  category    text not null check (category in ('学生への謝礼・日当', '現地の交通費', '宿泊費', '通訳・翻訳', 'サンプル・送料', '社内の人件費', '日本エージェンシーへの配分', 'その他')),
  amount_yen  numeric not null default 0 check (amount_yen >= 0),
  hours       numeric check (hours >= 0),            -- 社内の作業時間（人件費の根拠。任意）
  spent_on    date,
  note        text not null default '',
  created_by  text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists project_costs_project on public.project_costs(project_id);
grant select, insert, update, delete on public.project_costs to authenticated;
alter table public.project_costs enable row level security;
drop policy if exists pcosts_internal on public.project_costs;
create policy pcosts_internal on public.project_costs for all to authenticated using (public.is_internal()) with check (public.is_internal());

alter table public.projects add column if not exists travel_days      int check (travel_days >= 0);        -- 現地での調査日数
alter table public.projects add column if not exists benchmark_man    numeric check (benchmark_man >= 0);  -- 同じ調査を外部の調査会社に頼んだ場合の目安（万円・税別）
alter table public.projects add column if not exists outcome_next     text not null default '';             -- その後の展開
alter table public.projects add column if not exists outcome_meetings int check (outcome_meetings >= 0);   -- 調査後の商談件数
alter table public.projects add column if not exists outcome_trade_man numeric check (outcome_trade_man >= 0); -- 調査後の取引額（万円）
alter table public.projects add column if not exists outcome_note     text not null default '';
