-- v36：調査の型（売り込み型・現地化型・見極め型）と、最初の確認の答え（2026-12-26 日本エージェンシーとの打ち合わせから）
-- ねらい：企業の目的から型を選ぶと、調べること・聞き方・まとめ方・報告書の結論がそろう
-- しくみ
--   projects.survey_type：調査の型。空＝未定
--   projects.type_check ：最初の確認5つの答え。{"product":"yes","go":"no",…}。決まったキーと yes／no だけ（自由に書く欄は作らない）
--   型の中身（計画・聞き方・まとめ方）は表に入れず、app/mkt_types.js に書く
-- 権限は projects と同じ（メンバーが読み書き・学生とログインなしは見られない）。新しい表はない（形を確かめる小さな関数が1つ）
-- 何度流しても同じ結果になる

create or replace function public.type_check_ok(j jsonb) returns boolean
language sql immutable set search_path = public as $$
  select case when jsonb_typeof(j) is distinct from 'object' then false
    else not exists (select 1 from jsonb_each(j) e where e.key not in ('product', 'go', 'fit', 'rule', 'owner') or e.value not in ('"yes"'::jsonb, '"no"'::jsonb)) end
$$;
revoke all on function public.type_check_ok(jsonb) from public, anon;
grant execute on function public.type_check_ok(jsonb) to authenticated, service_role;

alter table public.projects add column if not exists survey_type text  not null default '';
alter table public.projects add column if not exists type_check  jsonb not null default '{}'::jsonb;
alter table public.projects drop constraint if exists projects_survey_type_check;
alter table public.projects add constraint projects_survey_type_check check (survey_type in ('', '売り込み型', '現地化型', '見極め型'));
alter table public.projects drop constraint if exists projects_type_check_ok;
alter table public.projects add constraint projects_type_check_ok check (public.type_check_ok(type_check));

notify pgrst, 'reload schema';
