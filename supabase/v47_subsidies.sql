-- v47：補助金をさがす（2026-12-30）。Jグランツ（デジタル庁）の公開データと、AI のネット検索で見つけた補助金を1つの表に入れる
-- なぜ：中村さんの依頼（12/30）。案件マップは委託案件が中心で、参加企業や自社が使える補助金をまとめて見る場所が無かった
-- 見るのはメンバー全員。入れる・中身を直すのは運営（admin）だけ。印（候補・対象外）はメンバー全員が付けられる。消すことはできない
-- Jグランツの決まり：出典を書く・申請の前に公式で確かめる・続けて大量に読まない（画面と関数で守る）
begin;
create table if not exists public.subsidies (
  id         text primary key check (id ~ '^(jg|ai)_[A-Za-z0-9]{1,40}$'),
  source     text not null check (source in ('Jグランツ', 'AI検索')),
  title      text not null check (char_length(title) between 1 and 200),
  org        text not null default '' check (char_length(org) <= 120),
  areas      text[] not null default '{}' check (cardinality(areas) <= 60),
  max_yen    bigint check (max_yen > 0),
  rate       text not null default '' check (char_length(rate) <= 80),
  employees  text not null default '' check (char_length(employees) <= 80),
  start_on   date,
  end_on     date,
  purpose    text not null default '' check (char_length(purpose) <= 300),
  detail     text not null default '' check (char_length(detail) <= 4000),
  kw         text[] not null default '{}' check (cardinality(kw) <= 12),     -- どの言葉で見つかったか
  url        text not null check (url ~ '^https?://' and char_length(url) <= 500),
  proof      jsonb not null default '{}'::jsonb check (jsonb_typeof(proof) = 'object'),   -- AI 検索：元のページで確かめた印
  state      text not null default '未確認' check (state in ('未確認', '候補', '対象外')),
  state_by   text not null default '',
  state_at   timestamptz,
  created_at timestamptz not null default now(),
  seen_at    timestamptz not null default now(),
  constraint subsidies_id_source check ((source = 'Jグランツ') = (id like 'jg\_%'))
);
create index if not exists subsidies_end_idx on public.subsidies(end_on);
create table if not exists public.subsidy_runs (              -- いつ・だれが読んだか。AI 検索の月の上限もここで数える
  id         bigint generated always as identity primary key,
  kind       text not null check (kind in ('sync', 'ai')),
  query      text not null default '' check (char_length(query) <= 200),
  found      int not null default 0 check (found >= 0),
  searches   int not null default 0 check (searches >= 0),
  tokens     int not null default 0 check (tokens >= 0),
  created_by text not null default '',
  created_at timestamptz not null default now()
);
create or replace function public.subsidies_stamp() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.state := '未確認'; new.state_by := ''; new.state_at := null; new.created_at := now(); new.seen_at := now(); return new; end if;
  new.id := old.id; new.source := old.source; new.created_at := old.created_at; new.state_by := old.state_by; new.state_at := old.state_at;
  if not coalesce(public.is_internal(), false) then      -- 運営でないメンバーが変えられるのは印だけ
    if (to_jsonb(new) - 'state') is distinct from (to_jsonb(old) - 'state') then raise exception '補助金の中身を直せるのは運営だけです' using errcode = '42501'; end if;
  end if;
  if new.state is distinct from old.state then new.state_by := coalesce(auth.jwt() ->> 'email', ''); new.state_at := now(); else new.seen_at := now(); end if;
  return new;
end $$;
drop trigger if exists subsidies_stamp on public.subsidies;
create trigger subsidies_stamp before insert or update on public.subsidies for each row execute function public.subsidies_stamp();
create or replace function public.subsidy_runs_stamp() returns trigger language plpgsql security definer set search_path = public as $$
begin new.created_by := coalesce(auth.jwt() ->> 'email', ''); new.created_at := now(); return new; end $$;
drop trigger if exists subsidy_runs_stamp on public.subsidy_runs;
create trigger subsidy_runs_stamp before insert on public.subsidy_runs for each row execute function public.subsidy_runs_stamp();
revoke all on function public.subsidies_stamp(), public.subsidy_runs_stamp() from public, anon, authenticated;

alter table public.subsidies enable row level security;
alter table public.subsidy_runs enable row level security;
revoke all on public.subsidies, public.subsidy_runs from anon, authenticated;
grant select, insert, update on public.subsidies to authenticated;
grant select, insert on public.subsidy_runs to authenticated;
drop policy if exists subsidies_read on public.subsidies;
create policy subsidies_read on public.subsidies for select to authenticated using (public.is_member());
drop policy if exists subsidies_add on public.subsidies;
create policy subsidies_add on public.subsidies for insert to authenticated with check (public.is_internal());
drop policy if exists subsidies_mark on public.subsidies;
create policy subsidies_mark on public.subsidies for update to authenticated using (public.is_member()) with check (public.is_member());
drop policy if exists subsidy_runs_read on public.subsidy_runs;
create policy subsidy_runs_read on public.subsidy_runs for select to authenticated using (public.is_member());
drop policy if exists subsidy_runs_add on public.subsidy_runs;
create policy subsidy_runs_add on public.subsidy_runs for insert to authenticated with check (public.is_internal());
commit;
notify pgrst, 'reload schema';
