-- v37：国内自治体案件の公募ページが無くなったことを記録する（2026-12-26）
-- なぜ：役所のページは年度替わりなどで消える。12/26 に確かめると、80件のうち22件が開けなかった
-- 記録するのは定期チェック（scripts/check_links.mjs・service_role）。画面は gone のときだけ「無くなっている」と出す
-- 列を足すだけ。見せる範囲・直せる人は変えない。何度流しても同じになる

begin;

alter table public.cases add column if not exists link_state text not null default '';
alter table public.cases add column if not exists link_checked_at timestamptz;
alter table public.cases drop constraint if exists cases_link_state_check;
alter table public.cases add constraint cases_link_state_check check (link_state in ('', 'ok', 'gone'));
comment on column public.cases.link_state is '公募ページの状態：空＝まだ確かめていない／ok＝開けた／gone＝無くなった（404・410）';

-- URL を入れ替えたら、前のページの状態は消す（次の定期チェックで確かめ直す）
create or replace function public.cases_link_reset() returns trigger language plpgsql set search_path = public as $$
begin
  if new.url is distinct from old.url then new.link_state := ''; new.link_checked_at := null; end if;
  return new;
end $$;
drop trigger if exists trg_cases_link_reset on public.cases;
create trigger trg_cases_link_reset before update on public.cases for each row execute function public.cases_link_reset();

-- 定期チェックの鍵には、この2列を書き換える権限だけを足す（ほかの列は書き換えられない）
grant update (link_state, link_checked_at) on public.cases to service_role;

commit;

notify pgrst, 'reload schema';
