-- v16：営業資料（段階4）
-- 国×参加企業ごとに、インポーター向けの営業資料（日本語版・英語版）を1件持つ。
-- 中身は content（JSON）に入れる：{ ja: {...}, en: {...} }
--   文の中の [#rr…] は、出典の記録ID（research_records.id）。資料の注と最後の「出典」に出す
-- 見られる・直せるのはメンバー（admin・partner）だけ。学生は見られない
-- 何度流しても同じ結果になる（if not exists／drop policy if exists）

create table if not exists public.sales_decks (
  id          text primary key default ('sd' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  project_id  text not null references public.projects(id) on delete cascade,
  country     text not null default '',
  product_id  text references public.products(id) on delete set null,
  content     jsonb not null default '{}'::jsonb check (jsonb_typeof(content) = 'object'),
  status      text not null default '下書き' check (status in ('下書き', '確認済み')),
  updated_by  text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (project_id, country)
);
create index if not exists sales_decks_project_idx on public.sales_decks(project_id);

grant select, insert, update, delete on public.sales_decks to authenticated;
alter table public.sales_decks enable row level security;
drop policy if exists sales_decks_all on public.sales_decks;
create policy sales_decks_all on public.sales_decks for all to authenticated
  using (public.is_member()) with check (public.is_member());

-- 保存した人と日時は、データベースの側で入れる（画面からは変えられない）
create or replace function public.sales_decks_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.jwt() ->> 'email', '');
  if tg_op = 'INSERT' then new.created_at := now(); new.status := coalesce(new.status, '下書き');
  else new.created_at := old.created_at; new.project_id := old.project_id; end if;
  return new;
end $$;
drop trigger if exists sales_decks_stamp on public.sales_decks;
create trigger sales_decks_stamp before insert or update on public.sales_decks
  for each row execute function public.sales_decks_stamp();
