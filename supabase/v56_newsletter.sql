-- v56：海外まるごと新聞（2027-01-03）。参加企業・過去の参加企業に、2か月に1回（奇数月）、運営が BCC で送るメールの下書き・確認・宛先
-- - 送るのは人。データベースも画面も、メールを送らない
-- - 「確認済み」にするまで、宛先も文もコピーできない（画面）。文を直すと「下書き」に戻る（ここで止める）
-- - 配信停止の企業は、理由（本人からの依頼の日と方法）を書かないと戻せない（特定電子メール法）
-- - 宛先のメールは名刺（company_contacts）のもの。ここには企業の番号だけを持ち、メールを写さない。見えるのは運営だけ
-- - 新聞のページは、ログインなしで読める。確認済み・送った号だけを返す
-- v55 のあとに流す。何度流しても同じになる。前後に checks/v56_prod_status.sql
begin;

create table if not exists public.news_settings (
  id           boolean primary key default true check (id),
  sender_org   text not null default '' check (length(sender_org) <= 80),
  sender_name  text not null default '' check (length(sender_name) <= 40),
  address      text not null default '' check (length(address) <= 160),
  tel          text not null default '' check (length(tel) <= 40),
  email        text not null default '' check (email = '' or email ~ '^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$'),
  updated_at   timestamptz not null default now(),
  updated_by   text not null default ''
);
create table if not exists public.news_issues (
  id            text primary key check (id ~ '^20\d\d-(0[1-9]|1[0-2])$'),   -- 送る年と月
  subject       text not null default '' check (length(subject) <= 120),
  content       jsonb not null default '{}'::jsonb check (jsonb_typeof(content) = 'object' and length(content::text) <= 60000),
  status        text not null default '下書き' check (status in ('下書き', '確認済み', '送った')),
  confirmed_by  text, confirmed_at timestamptz,
  sent_on       date, sent_by text, sent_to text[] not null default '{}',     -- 送った企業の番号（メールは残さない）
  corrected_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  updated_by    text not null default ''
);
create table if not exists public.news_recipients (
  company_id  text primary key references public.companies(id) on delete cascade,
  state       text not null check (state in ('送る', '送らない', '配信停止')),
  contact_id  text references public.company_contacts(id) on delete set null,   -- 空なら、名刺の「主な窓口」
  stopped_on  date,
  note        text not null default '' check (length(note) <= 300),
  updated_at  timestamptz not null default now(),
  updated_by  text not null default ''
);

create or replace function public.news_who() returns text language sql stable set search_path = public as $$ select lower(coalesce(auth.jwt() ->> 'email', '')) $$;

create or replace function public.news_settings_guard() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); new.updated_by := public.news_who(); return new; end $$;
drop trigger if exists trg_news_settings on public.news_settings;
create trigger trg_news_settings before insert or update on public.news_settings for each row execute function public.news_settings_guard();

-- 号：下書き → 確認済み → 送った。順番を飛ばせない・だれがいつ確認したかは、ここで付ける
create or replace function public.news_issue_guard() returns trigger language plpgsql set search_path = public as $$
declare changed boolean; s public.news_settings;
begin
  new.updated_at := now(); new.updated_by := public.news_who();
  if tg_op = 'INSERT' then
    new.status := '下書き'; new.confirmed_by := null; new.confirmed_at := null; new.sent_on := null; new.sent_by := null; new.sent_to := '{}'; new.corrected_at := null; return new;
  end if;
  new.id := old.id; new.created_at := old.created_at;
  changed := new.subject is distinct from old.subject or new.content is distinct from old.content;
  if old.status = '送った' then   -- 送ったあと：まちがいを直すことだけできる。直した日がページに出る
    new.status := old.status; new.confirmed_by := old.confirmed_by; new.confirmed_at := old.confirmed_at; new.sent_on := old.sent_on; new.sent_by := old.sent_by; new.sent_to := old.sent_to;
    new.corrected_at := case when changed then now() else old.corrected_at end; return new;
  end if;
  new.corrected_at := null; new.confirmed_by := old.confirmed_by; new.confirmed_at := old.confirmed_at;
  if changed then
    if new.status <> '下書き' and new.status is distinct from old.status then raise exception '文を直すことと、状態を進めることは、別々に行ってください'; end if;
    new.status := '下書き';
  end if;
  if new.status = '下書き' then new.confirmed_by := null; new.confirmed_at := null;
  elsif new.status = '確認済み' and old.status = '下書き' then
    select * into s from public.news_settings where id;
    if s.id is null or '' in (s.sender_org, s.address, s.email) then raise exception '先に、送り主の名前・住所・メールを入れてください（法律で必要です）'; end if;
    if new.subject = '' or coalesce(jsonb_array_length(case when jsonb_typeof(new.content -> 'items') = 'array' then new.content -> 'items' end), 0) = 0 then raise exception '件名と記事を入れてください'; end if;
    new.confirmed_by := public.news_who(); new.confirmed_at := now();
  elsif new.status = '送った' then
    if old.status <> '確認済み' then raise exception '先に「確認済み」にしてください'; end if;
    if coalesce(array_length(new.sent_to, 1), 0) = 0 then raise exception '送った企業がありません'; end if;
    if exists (select 1 from unnest(new.sent_to) c where not exists (select 1 from public.news_recipients r where r.company_id = c and r.state = '送る')) then raise exception '「送る」になっていない企業が入っています'; end if;
    new.sent_on := (now() at time zone 'Asia/Tokyo')::date; new.sent_by := public.news_who(); return new;
  end if;
  new.sent_on := null; new.sent_by := null; new.sent_to := '{}'; return new;
end $$;
drop trigger if exists trg_news_issue on public.news_issues;
create trigger trg_news_issue before insert or update on public.news_issues for each row execute function public.news_issue_guard();

-- 宛先：配信停止から戻すには、本人の依頼の記録がいる
create or replace function public.news_recipient_guard() returns trigger language plpgsql set search_path = public as $$
declare was text := case when tg_op = 'UPDATE' then old.state end;
begin
  new.updated_at := now(); new.updated_by := public.news_who(); if tg_op = 'UPDATE' then new.company_id := old.company_id; end if;
  if new.contact_id is not null and not exists (select 1 from public.company_contacts c where c.id = new.contact_id and c.company_id = new.company_id) then raise exception 'その企業の名刺ではありません'; end if;
  if new.state = '配信停止' then new.stopped_on := case when was = '配信停止' then old.stopped_on else (now() at time zone 'Asia/Tokyo')::date end;
  else
    if was = '配信停止' and (btrim(new.note) = '' or new.note = old.note) then raise exception '配信停止の企業です。再開するときは、依頼があった日と方法をメモに書いてください'; end if;
    new.stopped_on := null;
  end if;
  return new;
end $$;
drop trigger if exists trg_news_recipient on public.news_recipients;
create trigger trg_news_recipient before insert or update on public.news_recipients for each row execute function public.news_recipient_guard();

-- 新聞のページ（ログインなし）：確認済み・送った号だけ。だれに送ったか・だれが確認したかは返さない
create or replace function public.public_news(p_id text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', i.id, 'content', i.content, 'org', (select s.sender_org from public.news_settings s where s.id), 'on', coalesce(i.sent_on, (i.confirmed_at at time zone 'Asia/Tokyo')::date), 'corrected', (i.corrected_at at time zone 'Asia/Tokyo')::date)
  from public.news_issues i where i.id = p_id and i.status in ('確認済み', '送った');
$$;
revoke all on function public.public_news(text) from public; grant execute on function public.public_news(text) to anon, authenticated;

alter table public.news_settings enable row level security; alter table public.news_issues enable row level security; alter table public.news_recipients enable row level security;
revoke all on public.news_settings, public.news_issues, public.news_recipients from public, anon, authenticated;
grant select, insert, update on public.news_settings, public.news_issues, public.news_recipients to authenticated; grant delete on public.news_issues to authenticated;
drop policy if exists news_settings_internal on public.news_settings; create policy news_settings_internal on public.news_settings for all to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists news_recipients_internal on public.news_recipients; create policy news_recipients_internal on public.news_recipients for all to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists news_issues_read on public.news_issues; create policy news_issues_read on public.news_issues for select to authenticated using (public.is_internal());
drop policy if exists news_issues_add on public.news_issues; create policy news_issues_add on public.news_issues for insert to authenticated with check (public.is_internal());
drop policy if exists news_issues_edit on public.news_issues; create policy news_issues_edit on public.news_issues for update to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists news_issues_del on public.news_issues; create policy news_issues_del on public.news_issues for delete to authenticated using (public.is_internal() and status = '下書き');
commit;
notify pgrst, 'reload schema';
