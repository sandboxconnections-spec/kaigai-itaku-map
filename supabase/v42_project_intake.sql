-- v42：企業の受け入れシート（目的・担当者・時期・国・商品・進め方）を調査ごとに持つ（2026-12-28）
-- なぜ：2025年度の振り返りで、企業側の担当者と時期が決まらないまま始めた調査が止まりやすかった（12/27 の打ち合わせ）
-- 見せる相手：admin（SBC）と partner（日本エージェンシー）。学生とログインなしには出さない
-- 担当の人の氏名・電話・メールは入れない（部署・役職だけ）
-- v39 のあとに流す。何度流しても同じになる。今ある表と行は変えない
begin;

create table if not exists public.project_intake (
  project_id  text primary key references public.projects(id) on delete cascade,
  aim         text not null default '' check (aim in ('', '売り込み型', '現地化型', '見極め型', '学生との交流', '新規事業づくり')),
  why         text not null default '' check (length(why) <= 300 and public.ec_no_contacts(why)),               -- 海外で実現したいこと
  owner_state text not null default '' check (owner_state in ('', 'いる', 'まだ')),
  owner_role  text not null default '' check (length(owner_role) <= 40 and public.ec_no_contacts(owner_role)),   -- 部署・役職（氏名は入れない）
  when_state  text not null default '' check (when_state in ('', '進出する日', '判断する日', 'まだ')),
  when_on     date,
  where_note  text not null default '' check (length(where_note) <= 200 and public.ec_no_contacts(where_note)),  -- その国での取引・出展の経験
  what_state  text not null default '' check (what_state in ('', '今のまま売る', '直して売る', 'サービス・技術', 'これからつくる')),
  how_state   text not null default '' check (how_state in ('', '自社で売る', '輸入業者に任せる', 'まだ')),
  budget      text not null default '' check (budget in ('', 'ある', 'これから', 'ない')),                        -- 調査のあとに進める予算
  meet_slot   text not null default '' check (length(meet_slot) <= 60 and public.ec_no_contacts(meet_slot)),     -- 毎月の打ち合わせの枠
  updated_at  timestamptz not null default now()
);
create or replace function public.intake_touch() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := clock_timestamp(); return new; end $$;
drop trigger if exists trg_project_intake_touch on public.project_intake;
create trigger trg_project_intake_touch before insert or update on public.project_intake for each row execute function public.intake_touch();

alter table public.project_intake enable row level security;
revoke all on public.project_intake from anon, authenticated;
grant select, insert, update on public.project_intake to authenticated;
drop policy if exists project_intake_member on public.project_intake;
create policy project_intake_member on public.project_intake for all to authenticated using (public.is_member()) with check (public.is_member());

commit;
notify pgrst, 'reload schema';
