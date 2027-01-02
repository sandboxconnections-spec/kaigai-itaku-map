-- v59：自治体の公募に応募する道具と、棚で見つけた輸入者（2027-01-03）
--   1) 公募の1枚（case_sheets）…… 公募要領から読み取った、条件・配点・提出物・日程。公開の情報だけなので、応募する側の日本エージェンシーも読める
--   2) 出せるかの確かめ（case_tracking.go）・応募する会社の情報（bid_profile）…… 運営だけ
--   3) 棚で見つけた輸入者 …… 名簿に住所と番号の欄を足す。対象外にした会社の印（importer_skips）
--   4) 実績の数字（projects）…… 見本・見積もり・成約の件数と、「実績として書いてよいか」
-- v58 のあとに流す。何度流しても同じになる。今ある行は変えない
-- 戻すとき：drop table public.case_sheets, public.bid_profile, public.importer_skips; 足した列は残しても害はない
begin;

-- 1) 公募の1枚
create or replace function public.case_sheet_ok(j jsonb) returns boolean language sql stable set search_path = public as $$
  select j is not null and jsonb_typeof(j) = 'object' and length(j::text) <= 24000 and public.ec_no_contacts(j::text)
    and not exists (select 1 from unnest(array['days', 'quals', 'points', 'docs', 'cautions', 'work']) k where j ? k and jsonb_typeof(j -> k) <> 'array')
$$;
create table if not exists public.case_sheets (
  case_id  text primary key references public.cases(id) on delete cascade,
  sheet    jsonb not null check (public.case_sheet_ok(sheet)),
  files    text not null default '' check (length(files) <= 300),
  made_at  timestamptz not null default now()
);
revoke all on public.case_sheets from anon, authenticated;
grant select, insert, update, delete on public.case_sheets to authenticated, service_role;
alter table public.case_sheets enable row level security;
drop policy if exists case_sheets_read on public.case_sheets;
create policy case_sheets_read on public.case_sheets for select to authenticated using (public.is_member());
drop policy if exists case_sheets_add on public.case_sheets;
create policy case_sheets_add on public.case_sheets for insert to authenticated with check (public.is_internal());
drop policy if exists case_sheets_edit on public.case_sheets;
create policy case_sheets_edit on public.case_sheets for update to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists case_sheets_del on public.case_sheets;
create policy case_sheets_del on public.case_sheets for delete to authenticated using (public.is_internal());

-- 2) 出せるかの確かめ：社内の状況・メモと同じ表（運営だけ・v4）
alter table public.case_tracking add column if not exists go jsonb not null default '{}'::jsonb;
do $$ begin if not exists (select 1 from pg_constraint where conname = 'case_tracking_go_ok') then
  alter table public.case_tracking add constraint case_tracking_go_ok check (jsonb_typeof(go) = 'object' and length(go::text) <= 8000); end if; end $$;
-- 応募する会社の情報（名簿・拠点・受託の実績・書類の日付）。1行だけ
create table if not exists public.bid_profile (
  id          int primary key default 1 check (id = 1),
  body        jsonb not null default '{}'::jsonb check (jsonb_typeof(body) = 'object' and length(body::text) <= 12000 and public.ec_no_contacts(body::text)),
  updated_at  timestamptz not null default now(),
  updated_by  text not null default ''
);
create or replace function public.bid_profile_touch() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); new.updated_by := lower(coalesce(auth.jwt() ->> 'email', '')); return new; end $$;
drop trigger if exists bid_profile_touch on public.bid_profile;
create trigger bid_profile_touch before insert or update on public.bid_profile for each row execute function public.bid_profile_touch();
revoke all on public.bid_profile from anon, authenticated;
grant select, insert, update on public.bid_profile to authenticated, service_role;
alter table public.bid_profile enable row level security;
drop policy if exists bid_profile_all on public.bid_profile;
create policy bid_profile_all on public.bid_profile for all to authenticated using (public.is_internal()) with check (public.is_internal());

-- 3) 棚で見つけた輸入者
create or replace function public.reg_nos_ok(a text[]) returns boolean language sql immutable as $$
  select a is not null and coalesce(array_length(a, 1), 0) <= 20 and not exists (select 1 from unnest(a) x where x is null or x !~ '^[0-9-]{13,20}$')
$$;
alter table public.importers add column if not exists address text not null default '';
alter table public.importers add column if not exists reg_nos text[] not null default '{}';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'importers_address_ok') then alter table public.importers add constraint importers_address_ok check (length(address) <= 300); end if;
  if not exists (select 1 from pg_constraint where conname = 'importers_reg_nos_ok') then alter table public.importers add constraint importers_reg_nos_ok check (public.reg_nos_ok(reg_nos)); end if;
end $$;
create table if not exists public.importer_skips (
  key         text primary key check (length(key) between 3 and 200),   -- 国｜会社名の照合用の形
  name        text not null default '' check (length(name) <= 200),
  created_at  timestamptz not null default now()
);
revoke all on public.importer_skips from anon, authenticated;
grant select, insert, delete on public.importer_skips to authenticated, service_role;
alter table public.importer_skips enable row level security;
drop policy if exists importer_skips_read on public.importer_skips;
create policy importer_skips_read on public.importer_skips for select to authenticated using (public.is_member());
drop policy if exists importer_skips_add on public.importer_skips;
create policy importer_skips_add on public.importer_skips for insert to authenticated with check (public.is_internal());
drop policy if exists importer_skips_del on public.importer_skips;
create policy importer_skips_del on public.importer_skips for delete to authenticated using (public.is_internal());

-- 4) 実績の数字。自治体の公募は、過去の参加企業の数と商談の件数を書かせる（神戸市 2026 など）ので、今から数える
alter table public.projects add column if not exists outcome_samples int check (outcome_samples >= 0);   -- 見本を送った件数
alter table public.projects add column if not exists outcome_quotes  int check (outcome_quotes >= 0);    -- 見積もりを頼まれた件数
alter table public.projects add column if not exists outcome_deals   int check (outcome_deals >= 0);     -- 取引が決まった件数
alter table public.projects add column if not exists cite text not null default '';                      -- 実績として書いてよいか（企業の了解）
do $$ begin if not exists (select 1 from pg_constraint where conname = 'projects_cite_ok') then
  alter table public.projects add constraint projects_cite_ok check (cite in ('', '社名も', '数字だけ', '出さない')); end if; end $$;

notify pgrst, 'reload schema';
commit;
