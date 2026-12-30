-- v49：定期チェック（scripts/fair_status.mjs・service_role）が、展示会の受付の状況と、新着候補の題名の印を書き直せるようにする（2026-12-30）
-- 表も列も増やさない。直せるのは下の列だけ。何度流してもよい。画面の人の権限は変えない
begin;
grant select on public.fairs to service_role;
grant update (status, recruit, jetro, updated_at) on public.fairs to service_role;
grant update (title) on public.candidates to service_role;
commit;
-- 戻すとき：revoke update (status, recruit, jetro, updated_at) on public.fairs from service_role; revoke update (title) on public.candidates from service_role;
