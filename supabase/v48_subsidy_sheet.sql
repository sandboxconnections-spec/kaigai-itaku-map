-- v48：補助金の「1枚のまとめ」（2026-12-30）。目的・概要・しくみ・上限と補助率の表・期間を、AI が元のページから拾って入れる
-- なぜ：中村さんの依頼（12/30）。国の予算資料のように、1つの制度を1枚で見たい
-- 権限は v47 のまま（入れる・直すのは運営だけ）。v47 のあとに流す。何度流しても同じになる。今ある行の中身は変えない
begin;
alter table public.subsidies add column if not exists sheet jsonb not null default '{}'::jsonb;
alter table public.subsidies add column if not exists sheet_on date;
alter table public.subsidies drop constraint if exists subsidies_sheet_check;
alter table public.subsidies add constraint subsidies_sheet_check check (jsonb_typeof(sheet) = 'object' and char_length(sheet::text) <= 8000);
alter table public.subsidy_runs drop constraint if exists subsidy_runs_kind_check;
alter table public.subsidy_runs add constraint subsidy_runs_kind_check check (kind in ('sync', 'ai', 'sheet'));
commit;
notify pgrst, 'reload schema';
