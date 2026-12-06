-- v27：メニュー表とインテリジェンス（2×2海外調査の上位メニュー）
-- 社内ツール「メニュー・インテリジェンス」タブで使う
--   メニュー表（service_menu）：売っているもの・値段（税別）・含まれるもの。海外調査／展示会／ビーガン／インテリジェンス3段階／お知らせ掲載
--   インテリジェンスの契約（intel_contracts）：参加企業ごとに1年。月額・見ておく国と品目・有事対応の上限（月ごと／年間で数える・契約ごとに切り替え）
--   納品の予定（intel_deliverables）：アドバイス・概況報告・ヒアリング・講演会・視察ミッション。メニューの中身から画面が作り、済んだ日を付ける
--   有事対応の記録（intel_crisis_logs）：日・時間・中身・実費（実費は別に請求する。請求した日を付ける）
--   概況報告の下書き（intel_reports）：調査の記録・業界の概況・確認済みのAIの下調べ・有事対応の記録から下書きを作り、人が直して納品する
-- 見られるのは社内ツールのメンバー（SandBoxConnections と日本エージェンシー）。直せるのは SandBoxConnections（admin）だけ。学生は見られない
-- 個人の名前・連絡先は書かない（企業名・国・品目・業種まで）
-- 何度流しても同じ結果になる（メニューの初期値は、すでに行があれば上書きしない）

------------------------------------------------------------
-- 1. メニュー表
------------------------------------------------------------
create table if not exists public.service_menu (
  id           text primary key check (id ~ '^[a-z0-9_]{2,30}$'),
  family       text not null check (family in ('海外調査', 'インテリジェンス', '展示会', '商品づくり', 'お知らせ', 'その他')),
  name         text not null check (char_length(name) between 1 and 60),
  price_yen    int  check (price_yen is null or price_yen between 0 and 100000000),   -- 税別。空＝見積もり
  unit         text not null default '一式' check (unit in ('一式', '月額', '年額')),
  min_months   int  check (min_months is null or min_months between 1 and 60),        -- 月額のときの契約の長さ（年間契約＝12）
  summary      text not null default '' check (char_length(summary) <= 300),
  items        jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),   -- 含まれるもの [{kind,label,per_year|every_months,cost_yen}]
  crisis_hours int  check (crisis_hours is null or crisis_hours between 0 and 1000),   -- 有事対応の上限（1か月の時間）
  status       text not null default '販売中' check (status in ('販売中', '準備中', '停止')),
  sort         int  not null default 0,
  note         text not null default '' check (char_length(note) <= 300),
  updated_by   text not null default '',
  updated_at   timestamptz not null default now()
);
grant select, insert, update, delete on public.service_menu to authenticated;
alter table public.service_menu enable row level security;
drop policy if exists service_menu_read on public.service_menu;
create policy service_menu_read on public.service_menu for select to authenticated using (public.is_member());
drop policy if exists service_menu_write on public.service_menu;
create policy service_menu_write on public.service_menu for all to authenticated using (public.is_internal()) with check (public.is_internal());

insert into public.service_menu (id, family, name, price_yen, unit, min_months, summary, items, crisis_hours, status, sort, note) values
  ('survey', '海外調査', '海外調査（2×2インターン）', 1000000, '一式', null,
   '国を1つ決め、STEP1〜5で仮説を現地で確かめる。学生が調査し、報告書と企業向けの進捗ページで納品する', '[]', null, '販売中', 10, ''),
  ('fair', '展示会', '展示会パッケージ', null, '一式', null, '海外の展示会・商談会への出展を、準備から商談のあとまで支える', '[]', null, '準備中', 20, '値段は見積もり（要確認）'),
  ('vegan', '商品づくり', 'ビーガン商品づくり', 5000000, '一式', null, 'ビーガン・健康食品向けの商品を作り、越境ECで売るところまで', '[]', null, '販売中', 30, ''),
  ('alibaba', 'その他', 'アリババ掲載のみ', null, '一式', null, 'アリババへの掲載だけを支える', '[]', null, '販売中', 40, '値段は見積もり'),
  ('intel10', 'インテリジェンス', 'インテリジェンス 月10万円', 100000, '月額', 12,
   '海外情勢とサプライチェーンのリスクを見張る（年間120万円）。2×2海外調査に参加した企業の上位メニュー',
   '[{"kind":"アドバイス","label":"松島先生のアドバイス","per_year":1},{"kind":"報告","label":"概況報告＋個別レポート（2ページ）","per_year":2},{"kind":"ヒアリング","label":"ヒアリング","every_months":3}]',
   0, '準備中', 50, '対象国の数は要確認'),
  ('intel30', 'インテリジェンス', 'インテリジェンス 月30万円', 300000, '月額', 12,
   '月10万円の中身に、専門家の社内講演会と有事対応（月100時間まで）を足す（年間360万円）',
   '[{"kind":"アドバイス","label":"松島先生のアドバイス","per_year":1},{"kind":"講演会","label":"連携パートナー（専門家）の社内講演会","per_year":1,"cost_yen":250000},{"kind":"報告","label":"概況報告＋個別レポート（5ページ）","per_year":2},{"kind":"ヒアリング","label":"ヒアリング","every_months":3}]',
   100, '準備中', 51, '講演会の原価は20〜30万円。有事対応＝仕入先の視察・当該国と周辺国の調査渡航・大使館などへの連絡・代わりの手立ての提案。時間の上限と原価・対象国の数は要確認'),
  ('intel50', 'インテリジェンス', 'インテリジェンス 月50万円', 500000, '月額', 12,
   '松島先生のアドバイスを年3回、ヒアリングを2か月ごと、企業の視察ミッションの企画と海外視察のアテンド、有事対応（月300時間まで）（年間600万円）',
   '[{"kind":"アドバイス","label":"松島先生のアドバイス","per_year":3},{"kind":"講演会","label":"連携パートナー（専門家）の社内講演会","per_year":1,"cost_yen":250000},{"kind":"報告","label":"概況報告＋個別レポート（5ページ）","per_year":2},{"kind":"ヒアリング","label":"ヒアリング","every_months":2},{"kind":"視察ミッション","label":"企業の視察ミッションの企画＋海外視察のアテンド","per_year":1}]',
   300, '準備中', 52, '講演会の原価は20〜30万円。渡航費などの実費は別に請求。時間の上限と原価・対象国の数は要確認'),
  ('notice', 'お知らせ', '企業からのお知らせ（年間契約）', 300000, '年額', null,
   '学生アプリに採用・イベント・企業の紹介を載せる。参加企業以外が対象で、1年間・同じ時期に10社まで（参加企業は参加している年度だけ無料）', '[]', null, '販売中', 60, '契約書は法務が作って締結してから公開')
on conflict (id) do nothing;

------------------------------------------------------------
-- 2. インテリジェンスの契約（参加企業ごとに1年）
------------------------------------------------------------
create table if not exists public.intel_contracts (
  id               text primary key default ('ic' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  project_id       text not null references public.projects(id) on delete restrict,   -- 2×2海外調査の参加企業（単独では売らない）
  menu_id          text not null references public.service_menu(id),
  monthly_yen      int  not null check (monthly_yen between 0 and 10000000),            -- 月額（税別）
  starts_on        date not null default current_date,
  ends_on          date not null default (current_date + interval '1 year' - interval '1 day')::date,   -- 1年（開始日から決まる）
  status           text not null default '準備中' check (status in ('準備中', '契約中', '終了', '取り消し')),
  signed_on        date,                                                                -- 契約書を締結した日
  countries        text[] not null default '{}' check (cardinality(countries) <= 10),   -- 見ておく国
  watch_items      text not null default '' check (char_length(watch_items) <= 300),    -- 見ておく調達品目・仕入先の国・取引先の業種（個人の名前は書かない）
  crisis_cap_hours int  not null default 0 check (crisis_cap_hours between 0 and 1000),  -- 有事対応の上限（1か月の時間。メニューから写し、契約ごとに変えられる）
  crisis_cap_mode  text not null default '月ごと' check (crisis_cap_mode in ('月ごと', '年間')),   -- 年間＝上限×12 をまとめて使う
  note             text not null default '' check (char_length(note) <= 300),
  created_by       text not null default '',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (ends_on >= starts_on and ends_on <= starts_on + 400)
);
grant select, insert, update, delete on public.intel_contracts to authenticated;
alter table public.intel_contracts enable row level security;
drop policy if exists intel_contracts_read on public.intel_contracts;
create policy intel_contracts_read on public.intel_contracts for select to authenticated using (public.is_member());
drop policy if exists intel_contracts_write on public.intel_contracts;
create policy intel_contracts_write on public.intel_contracts for all to authenticated using (public.is_internal()) with check (public.is_internal());

create or replace function public.intel_contracts_check() returns trigger
language plpgsql set search_path = public as $$
begin
  new.ends_on := (new.starts_on + interval '1 year' - interval '1 day')::date;
  if new.status = '契約中' and new.signed_on is null then raise exception '契約書を締結した日を入れてから「契約中」にしてください'; end if;
  if not exists (select 1 from public.service_menu m where m.id = new.menu_id and m.family = 'インテリジェンス') then
    raise exception 'インテリジェンスのメニューを選んでください';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists intel_contracts_check on public.intel_contracts;
create trigger intel_contracts_check before insert or update on public.intel_contracts for each row execute function public.intel_contracts_check();

------------------------------------------------------------
-- 3. 納品の予定（画面がメニューの中身から作る。済んだ日を付ける）
------------------------------------------------------------
create table if not exists public.intel_deliverables (
  id          text primary key default ('id' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  contract_id text not null references public.intel_contracts(id) on delete cascade,
  kind        text not null check (kind in ('アドバイス', '報告', 'ヒアリング', '講演会', '視察ミッション', 'その他')),
  label       text not null check (char_length(label) between 1 and 80),
  due_on      date not null,                      -- この日までに
  done_on     date,                               -- 済んだ日
  cost_yen    int check (cost_yen is null or cost_yen between 0 and 100000000),   -- 原価（講演会の謝金など・税別）
  note        text not null default '' check (char_length(note) <= 300),           -- ヒアリングで聞いたこと・アドバイスの要点（個人の名前は書かない）
  updated_at  timestamptz not null default now()
);
create index if not exists intel_deliverables_contract on public.intel_deliverables (contract_id, due_on);
grant select, insert, update, delete on public.intel_deliverables to authenticated;
alter table public.intel_deliverables enable row level security;
drop policy if exists intel_deliverables_read on public.intel_deliverables;
create policy intel_deliverables_read on public.intel_deliverables for select to authenticated using (public.is_member());
drop policy if exists intel_deliverables_write on public.intel_deliverables;
create policy intel_deliverables_write on public.intel_deliverables for all to authenticated using (public.is_internal()) with check (public.is_internal());

------------------------------------------------------------
-- 4. 有事対応の記録（時間と実費。実費は別に請求する）
------------------------------------------------------------
create table if not exists public.intel_crisis_logs (
  id           text primary key default ('cl' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  contract_id  text not null references public.intel_contracts(id) on delete cascade,
  worked_on    date not null default current_date,
  hours        numeric(5,1) not null check (hours > 0 and hours <= 24),
  what         text not null check (char_length(what) between 1 and 300),   -- 仕入先の視察・当該国と周辺国の調査渡航・大使館などへの連絡・代わりの手立ての提案 など
  expense_yen  int  not null default 0 check (expense_yen between 0 and 10000000),   -- 実費（渡航費など・税別）
  expense_note text not null default '' check (char_length(expense_note) <= 120),
  billed_on    date,                                                          -- 実費を請求した日
  created_by   text not null default '',
  created_at   timestamptz not null default now()
);
create index if not exists intel_crisis_logs_contract on public.intel_crisis_logs (contract_id, worked_on);
grant select, insert, update, delete on public.intel_crisis_logs to authenticated;
alter table public.intel_crisis_logs enable row level security;
drop policy if exists intel_crisis_logs_read on public.intel_crisis_logs;
create policy intel_crisis_logs_read on public.intel_crisis_logs for select to authenticated using (public.is_member());
drop policy if exists intel_crisis_logs_write on public.intel_crisis_logs;
create policy intel_crisis_logs_write on public.intel_crisis_logs for all to authenticated using (public.is_internal()) with check (public.is_internal());

-- 記録は契約の期間の中だけ
create or replace function public.intel_crisis_logs_check() returns trigger
language plpgsql set search_path = public as $$
declare c record;
begin
  select starts_on, ends_on into c from public.intel_contracts where id = new.contract_id;
  if new.worked_on < c.starts_on or new.worked_on > c.ends_on then raise exception '契約の期間（% 〜 %）の中の日を入れてください', c.starts_on, c.ends_on; end if;
  return new;
end $$;
drop trigger if exists intel_crisis_logs_check on public.intel_crisis_logs;
create trigger intel_crisis_logs_check before insert or update on public.intel_crisis_logs for each row execute function public.intel_crisis_logs_check();

------------------------------------------------------------
-- 5. 概況報告の下書き（人が直して納品する）
------------------------------------------------------------
create table if not exists public.intel_reports (
  id             text primary key default ('ir' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  contract_id    text not null references public.intel_contracts(id) on delete cascade,
  deliverable_id text references public.intel_deliverables(id) on delete set null,
  title          text not null check (char_length(title) between 1 and 80),
  body           text not null default '' check (char_length(body) <= 20000),   -- Markdown
  status         text not null default '下書き' check (status in ('下書き', '確認済み', '納品済み')),
  updated_by     text not null default '',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
grant select, insert, update, delete on public.intel_reports to authenticated;
alter table public.intel_reports enable row level security;
drop policy if exists intel_reports_read on public.intel_reports;
create policy intel_reports_read on public.intel_reports for select to authenticated using (public.is_member());
drop policy if exists intel_reports_write on public.intel_reports;
create policy intel_reports_write on public.intel_reports for all to authenticated using (public.is_internal()) with check (public.is_internal());

-- 名前の直し（2026-12-07）：先にこのファイルを流したデータベースでも「松島先生」にそろえる
update public.service_menu set items = replace(items::text, '松嶋', '松島')::jsonb, summary = replace(summary, '松嶋', '松島') where items::text like '%松嶋%' or summary like '%松嶋%';
update public.intel_deliverables set label = replace(label, '松嶋', '松島') where label like '%松嶋%';
