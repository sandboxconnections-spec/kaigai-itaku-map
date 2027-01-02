-- v57：海外ニュースのためどころ（2027-01-03）。月2回の下調べで集めたタイ・インド・ベトナムなどのニュースを貯め、報告書・概況報告・海外まるごと新聞で使う
-- - 入れたときは必ず「未確認」。運営が出典を開いて確かめ、「確認済み」にしたものだけを、報告書と新聞に使う
-- - 文を直すと「未確認」に戻る。消さずに「使わない」にする（同じニュースをもう一度入れないため）
-- - 見えるのは運営。日本エージェンシーは確認済みだけを見られる（報告書の画面で使う）。学生・ログインなしには出さない
-- v56 のあとに流す。何度流しても同じになる。前後に checks/v57_prod_status.sql
begin;
create table if not exists public.news_items (
  id           text primary key default ('nw' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  country      text not null check (length(country) between 1 and 30),
  topic        text not null default 'ほか' check (topic in ('税・関税', '規制・認証', '経済・為替', '消費・流通', '労働・ビザ', '展示会', '日系企業', '安全', 'ほか')),
  happened_on  date not null,                                                  -- 発表・報道の日
  stage        text not null default '決まったこと' check (stage in ('決まったこと', '検討中', '見込み')),
  title        text not null check (length(title) between 1 and 120),
  body         text not null check (length(body) between 1 and 600),          -- 要点。自分の言葉で2〜3文
  effect       text not null default '' check (length(effect) <= 300),         -- 日本の中小企業への影響（当社の見立て）
  source_name  text not null check (length(source_name) between 1 and 80),
  source_url   text not null check (source_url ~ '^https://[^\s]+$' and length(source_url) <= 600),
  status       text not null default '未確認' check (status in ('未確認', '確認済み', '使わない')),
  confirmed_by text, confirmed_at timestamptz,
  created_at   timestamptz not null default now(), created_by text not null default '',
  updated_at   timestamptz not null default now(),
  unique (country, source_url, title)
);
create index if not exists news_items_idx on public.news_items (country, happened_on desc);

create or replace function public.news_item_guard() returns trigger language plpgsql set search_path = public as $$
declare me text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then new.status := '未確認'; new.confirmed_by := null; new.confirmed_at := null; new.created_by := me; new.created_at := now();
  else
    new.id := old.id; new.created_by := old.created_by; new.created_at := old.created_at; new.confirmed_by := old.confirmed_by; new.confirmed_at := old.confirmed_at;
    if (new.country, new.topic, new.happened_on, new.stage, new.title, new.body, new.effect, new.source_name, new.source_url) is distinct from (old.country, old.topic, old.happened_on, old.stage, old.title, old.body, old.effect, old.source_name, old.source_url) then
      if new.status = '確認済み' and old.status <> '確認済み' then raise exception '文を直すことと、確認済みにすることは、別々に行ってください'; end if;
      if new.status = '確認済み' then new.status := '未確認'; end if;
    end if;
    if new.status <> '確認済み' then new.confirmed_by := null; new.confirmed_at := null; elsif old.status <> '確認済み' then new.confirmed_by := me; new.confirmed_at := now(); end if;
  end if;
  if new.happened_on > (now() at time zone 'Asia/Tokyo')::date + 1 then raise exception '日付が先の日になっています。発表・報道の日を入れてください'; end if;
  return new;
end $$;
drop trigger if exists trg_news_item on public.news_items;
create trigger trg_news_item before insert or update on public.news_items for each row execute function public.news_item_guard();

alter table public.news_items enable row level security;
revoke all on public.news_items from public, anon, authenticated;
grant select, insert, update on public.news_items to authenticated;
drop policy if exists news_items_read on public.news_items; create policy news_items_read on public.news_items for select to authenticated using (public.is_internal() or (status = '確認済み' and coalesce(public.my_role() = 'partner', false)));
drop policy if exists news_items_add on public.news_items; create policy news_items_add on public.news_items for insert to authenticated with check (public.is_internal());
drop policy if exists news_items_edit on public.news_items; create policy news_items_edit on public.news_items for update to authenticated using (public.is_internal()) with check (public.is_internal());
commit;
notify pgrst, 'reload schema';
