-- v5：過去案件（2023〜2025年度の2×2インターンシップ等）を案件に入れるための列
-- v4 のあとに一度だけ実行する。データそのものは公開リポジトリに置かず、SQLエディタから直接入れる。
alter table public.projects add column if not exists fiscal_year int;
alter table public.projects add column if not exists program text default '';
alter table public.projects add column if not exists report_url text default '' check (report_url = '' or report_url like 'http%');
alter table public.projects add column if not exists summary text default '';
create index if not exists projects_fy_idx on public.projects(fiscal_year);
