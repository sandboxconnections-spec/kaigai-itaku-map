-- v18：概況ブリーフ（AIの下調べ・出典つき）
-- 参加企業ごとに、国・業界・企業の概況を AI がWeb・ニュースを調べてまとめた「下書き」を残す。
--   作るのは Edge Function ocr-extract の mode "brief"（利用者のトークンのまま、ここへ1行入れる）
--   中身 body（JSON）：{ blocks: [{ text, cites: [番号…] }], sources: [{ n, url, title, cited_text }] }
--   人が読んで「確認済み」にするまでは、AIの下書き（未確認）として扱う
-- 見られる・直せるのはメンバー（admin・partner）だけ。学生は見られない
-- 学生の情報は入れない（調べる題と、参加企業の名前・国・商品だけ）
-- 何度流しても同じ結果になる（if not exists／drop policy if exists）

create table if not exists public.research_briefs (
  id            text primary key default ('rb' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  project_id    text not null references public.projects(id) on delete cascade,
  country       text not null default '' check (char_length(country) <= 40),
  topic_kind    text not null check (topic_kind in ('国の概況', '業界・商品', '企業')),
  subject       text not null default '' check (char_length(subject) <= 100),
  focus         text not null default '' check (char_length(focus) <= 300),
  body          jsonb not null default '{}'::jsonb check (jsonb_typeof(body) = 'object'),
  queries       text[] not null default '{}',
  searches      int not null default 0 check (searches >= 0),
  input_tokens  int not null default 0 check (input_tokens >= 0),
  output_tokens int not null default 0 check (output_tokens >= 0),
  model         text not null default '',
  status        text not null default '未確認' check (status in ('未確認', '確認済み', '差し戻し')),
  review_note   text not null default '' check (char_length(review_note) <= 300),
  reviewed_by   text not null default '',
  reviewed_at   timestamptz,
  created_by    text not null default '',
  created_at    timestamptz not null default now()
);
create index if not exists research_briefs_project_idx on public.research_briefs(project_id, created_at desc);
create index if not exists research_briefs_month_idx on public.research_briefs(created_at);

grant select, insert, update, delete on public.research_briefs to authenticated;
alter table public.research_briefs enable row level security;
drop policy if exists research_briefs_all on public.research_briefs;
create policy research_briefs_all on public.research_briefs for all to authenticated
  using (public.is_member()) with check (public.is_member());

-- 作った人・日時・確認した人は、データベースの側で入れる。
-- 作ったあとに変えられるのは「確認の欄」（status・review_note）だけ。中身（AIの結果と出典）は書き換えさせない
create or replace function public.research_briefs_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.created_by := coalesce(auth.jwt() ->> 'email', '');
    new.status := '未確認'; new.review_note := ''; new.reviewed_by := ''; new.reviewed_at := null;
    return new;
  end if;
  new.id := old.id; new.project_id := old.project_id; new.country := old.country; new.topic_kind := old.topic_kind;
  new.subject := old.subject; new.focus := old.focus; new.body := old.body; new.queries := old.queries;
  new.searches := old.searches; new.input_tokens := old.input_tokens; new.output_tokens := old.output_tokens;
  new.model := old.model; new.created_by := old.created_by; new.created_at := old.created_at;
  if new.status is distinct from old.status or new.review_note is distinct from old.review_note then
    new.reviewed_by := coalesce(auth.jwt() ->> 'email', '');
    new.reviewed_at := now();
  else
    new.reviewed_by := old.reviewed_by; new.reviewed_at := old.reviewed_at;
  end if;
  return new;
end $$;
drop trigger if exists research_briefs_stamp on public.research_briefs;
create trigger research_briefs_stamp before insert or update on public.research_briefs
  for each row execute function public.research_briefs_stamp();

-- 今月（日本時間）に作った件数。Edge Function が、作る前に上限を確かめるのに使う
create or replace function public.research_briefs_this_month() returns int
language sql stable security definer set search_path = public as $$
  select case when public.is_member() then (
    select count(*)::int from public.research_briefs
    where created_at >= (date_trunc('month', now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo')
  ) else null end;
$$;
revoke all on function public.research_briefs_this_month() from public;
grant execute on function public.research_briefs_this_month() to authenticated;
