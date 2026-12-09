-- v30：国内自治体案件（公募の一覧）を、日本エージェンシーなどの partner にも見せる（2026-12-09・中村の決定）
-- なぜ：自治体案件への応募を、日本エージェンシー様と一緒に選ぶため
-- 見せるもの：公募の一覧（cases）と、社内の状況・担当（case_tracking の status・owner_name）
-- 見せないもの：社内のメモ・担当のメールアドレス、新着候補（candidates）
-- 直せるのは今までどおり admin（SBC）だけ。学生・登録だけの人・停止中の人には見えない（is_member）
-- 何度流しても同じになる

begin;

drop policy if exists cases_read on public.cases;
create policy cases_read on public.cases for select to authenticated using (public.is_member());

-- 社内の状況と担当だけを返す（メモ・メールは返さない）
create or replace function public.case_status_shared() returns table (case_id text, status text, owner_name text)
language sql stable security definer set search_path = public as $$
  select t.case_id, t.status, t.owner_name from public.case_tracking t where public.is_member();
$$;
revoke execute on function public.case_status_shared() from public, anon;
grant execute on function public.case_status_shared() to authenticated;

commit;
