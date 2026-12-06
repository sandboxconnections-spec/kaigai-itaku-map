-- v23：企業向けの進捗ページ（共有リンク・ログインなしで見られる）
-- ねらい：参加企業に、調査がどこまで進んだか（STEP と、報告書の項目ごとの材料の数）を、運営が送るリンクで見てもらう
-- 見せる範囲（初期値は狭く）：企業名・商品・国／STEP1〜5 の状態と日付／報告書の項目ごとの「確認済みの材料の数」と足りるかどうか
--   show_findings を運営がオンにしたリンクだけ、確認済みの「分かったこと」の文（新しい順に20件まで）も出す
--   ※ 見せる範囲は岡本さん・日本エージェンシーさんの合意で決める。合意までは show_findings をオフのまま使う
-- 出さないもの：学生の名前・番号、場所・位置、相手の属性、写真・録音、未確認・差し戻しの材料、費用、社内の確認事項
-- しくみ：リンクの鍵（推測できない長さ）を project_shares に持つ。ページは鍵を URL の # のあとに入れて送る（サーバーの記録に残らない）
--   project_progress(鍵) は、ログインしていない人（anon）でも呼べる。鍵がちがう・期限切れ・取り消し済みなら何も返さない
-- 何度流しても同じ結果になる

create table if not exists public.project_shares (
  token         text primary key default replace(replace(rtrim(encode(gen_random_bytes(24), 'base64'), '='), '+', '-'), '/', '_'),
  project_id    text not null references public.projects(id) on delete cascade,
  label         text not null default '' check (char_length(label) <= 60),   -- 例「先方の担当者向け」
  show_findings boolean not null default false,
  expires_at    timestamptz not null default now() + interval '60 days',
  revoked       boolean not null default false,
  created_by    text not null default '',
  created_at    timestamptz not null default now(),
  last_viewed_at timestamptz,
  views         int not null default 0
);
create index if not exists project_shares_project on public.project_shares(project_id);
grant select, insert, update, delete on public.project_shares to authenticated;
alter table public.project_shares enable row level security;
drop policy if exists project_shares_staff on public.project_shares;
create policy project_shares_staff on public.project_shares for all to authenticated using (public.is_internal()) with check (public.is_internal());
-- 鍵は自分で決められない・期限は1年まで
create or replace function public.project_shares_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.token := replace(replace(rtrim(encode(gen_random_bytes(24), 'base64'), '='), '+', '-'), '/', '_');
    new.created_at := now(); new.views := 0; new.last_viewed_at := null;
  elsif new.token <> old.token then raise exception '鍵は変えられません';
  end if;
  if new.expires_at > now() + interval '366 days' then raise exception '期限は1年までです'; end if;
  return new;
end $$;
drop trigger if exists project_shares_guard on public.project_shares;
create trigger project_shares_guard before insert or update on public.project_shares for each row execute function public.project_shares_guard();

-- 記録がどの項目の材料か（社内ツールの数え方と同じ：付けた項目 → 課題の項目 → 営業資料の行き先と種類）
create or replace function public.record_item(r public.research_records) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(r.report_item_id,
    (select pi.report_item_id from public.research_plan_items pi where pi.id = r.plan_item_id),
    case when coalesce(r.deck_section, '') = '' then null else
      (select ri.id from public.report_items ri where ri.active and ri.deck_section = r.deck_section order by (ri.task_kind = r.kind) desc, ri.sort limit 1) end);
$$;
revoke execute on function public.record_item(public.research_records) from public, anon;

-- 企業向けの進捗（鍵がちがえば null）
create or replace function public.project_progress(p_token text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare sh public.project_shares; p public.projects; out jsonb; price_item text;
begin
  if p_token is null or char_length(p_token) < 30 or char_length(p_token) > 64 then return null; end if;
  select * into sh from public.project_shares where token = p_token;
  if sh.token is null or sh.revoked or sh.expires_at < now() then return null; end if;
  select * into p from public.projects where id = sh.project_id;
  if p.id is null then return null; end if;
  update public.project_shares set views = views + 1, last_viewed_at = now() where token = sh.token;
  select coalesce((select ri.id from public.report_items ri where ri.active and ri.deck_section = '競合・価格' order by (ri.task_kind = '店頭調査') desc, ri.sort limit 1), '') into price_item;
  with recs as (select public.record_item(r) as item from public.research_records r where r.project_id = p.id and r.status = '確認済み'),
       obs as (select coalesce((select pi.report_item_id from public.research_plan_items pi where pi.id = o.plan_item_id), price_item) as item
               from public.field_observations o where o.project_id = p.id and o.review_status = '確認済み'),
       sv as (select s.report_item_id as item from public.survey_responses x join public.surveys s on s.id = x.survey_id where x.project_id = p.id and s.report_item_id is not null),
       allm as (select item from recs union all select item from obs union all select item from sv),
       items as (select ri.sort, ri.name, ri.hint, ri.goal, (select count(*) from allm where allm.item = ri.id)::int as n from public.report_items ri where ri.active)
  select jsonb_build_object(
    'client_name', p.client_name, 'product_name', coalesce(p.product_name, ''), 'country', coalesce(p.country, ''), 'city', coalesce(p.city, ''),
    'expires_at', sh.expires_at, 'updated_at', now(),
    'steps', (select coalesce(jsonb_agg(jsonb_build_object('step', g.n, 'status', coalesce(s.status, '未着手'), 'start_date', s.start_date, 'end_date', s.end_date, 'report_date', s.report_date) order by g.n), '[]'::jsonb)
              from generate_series(1, 5) g(n) left join public.project_steps s on s.project_id = p.id and s.step = g.n),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'hint', hint, 'goal', goal, 'count', n) order by sort), '[]'::jsonb) from items),
    'findings', case when sh.show_findings then
      (select coalesce(jsonb_agg(jsonb_build_object('date', f.recorded_on, 'kind', f.kind, 'text', left(f.findings, 400)) order by f.recorded_on desc nulls last), '[]'::jsonb)
       from (select recorded_on, kind, findings from public.research_records where project_id = p.id and status = '確認済み' order by recorded_on desc nulls last, created_at desc limit 20) f)
      else null end
  ) into out;
  return out;
end $$;
revoke execute on function public.project_progress(text) from public;
grant execute on function public.project_progress(text) to anon, authenticated;
