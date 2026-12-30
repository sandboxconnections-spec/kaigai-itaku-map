-- v50：出展までの逆算の予定（目標の展示会・申込と出展の日・済んだ準備）を調査ごとに持つ（2026-12-30）
-- なぜ：「1年目は調査、2年目に展示会」を、企業ごとの予定にする。準備の項目と期間は app/road.js の STEPS（案）
-- 見せる相手：admin（SBC）と partner（日本エージェンシー）。学生とログインなしには出さない。個人の情報は入れない（日付だけ）
-- v49 のあとに流す。何度流しても同じになる。今ある表と行は変えない
begin;
create or replace function public.road_dates_ok(j jsonb) returns boolean language plpgsql immutable set search_path = public as $$
declare k text; v text; begin
  if j is null or jsonb_typeof(j) <> 'object' then return false; end if;
  for k, v in select * from jsonb_each_text(j) loop
    if k not in ('survey', 'rule', 'price', 'team', 'deck') or v is null or v !~ '^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$' then return false; end if;
  end loop; return true; end $$;
create table if not exists public.fair_roads (
  project_id  text primary key references public.projects(id) on delete cascade,
  fair_name   text not null default '' check (length(fair_name) <= 200),   -- 空＝目標をやめた
  apply_on    date,                                                       -- 申込の締切（分からなければ、募集の始まりか、開催の6か月前）
  show_on     date,                                                       -- 出展する日
  est         boolean not null default true,                              -- 前の回からの目安か
  due         jsonb not null default '{}'::jsonb check (public.road_dates_ok(due)),    -- 期限を手で直した項目だけ
  done        jsonb not null default '{}'::jsonb check (public.road_dates_ok(done)),   -- 済んだ日
  updated_at  timestamptz not null default now(),
  check (fair_name = '' or (apply_on is not null and show_on is not null and show_on >= apply_on))
);
create or replace function public.fair_roads_touch() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := clock_timestamp(); return new; end $$;
drop trigger if exists trg_fair_roads_touch on public.fair_roads;
create trigger trg_fair_roads_touch before insert or update on public.fair_roads for each row execute function public.fair_roads_touch();
alter table public.fair_roads enable row level security;
revoke all on public.fair_roads from anon, authenticated;
grant select, insert, update on public.fair_roads to authenticated;
drop policy if exists fair_roads_member on public.fair_roads;
create policy fair_roads_member on public.fair_roads for all to authenticated using (public.is_member()) with check (public.is_member());
commit;
notify pgrst, 'reload schema';
