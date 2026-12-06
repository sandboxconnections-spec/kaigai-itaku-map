-- v20：報告書の項目と、企業ごとの埋まり具合（充足メーター）
-- ねらい：2025年度は「現地市場の概況」がひな形のまま残った企業があった。渡航中に空の項目に気づき、学生の課題にして埋める
-- しくみ
--   report_items：報告書の項目の一覧（組織で1つ）。名前・説明・目標件数・営業資料のどこに当たるか・課題にするときの種類と相手
--     初期値は仮の15項目。岡本さんの確認で直す（画面の「報告書の項目（設定）」から変えられる）
--   research_records.report_item_id：記録がどの項目の材料か（運営が確かめるときに付ける・付け替える）
--   research_plan_items.report_item_id：空の項目から作った課題（その課題の記録は、その項目に数える）
--   数えるのは「確認済み」の記録だけ（画面で、未確認の件数も添える）
-- 見られる：メンバー（admin・partner）。直せる：項目の一覧は運営（is_internal）だけ。学生は見られない
-- 何度流しても同じ結果になる

create table if not exists public.report_items (
  id           text primary key default ('ri' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  sort         int  not null default 0,
  name         text not null check (char_length(name) between 1 and 40),
  hint         text not null default '' check (char_length(hint) <= 120),
  goal         int  not null default 1 check (goal between 0 and 50),
  deck_section text not null default '' check (deck_section in ('', '国の概況', '使用シーン', 'ペルソナ', 'ターゲット市場', '競合・価格', '販路・取扱条件', '展示会', '規制・法律')),
  task_kind    text not null default '机上調査' check (task_kind in ('インタビュー', '店頭調査', '机上調査')),
  task_target  text not null default '' check (char_length(task_target) <= 40),
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
grant select, insert, update, delete on public.report_items to authenticated;
alter table public.report_items enable row level security;
drop policy if exists report_items_read on public.report_items;
create policy report_items_read on public.report_items for select to authenticated using (public.is_member());
drop policy if exists report_items_write on public.report_items;
create policy report_items_write on public.report_items for all to authenticated using (public.is_internal()) with check (public.is_internal());

-- 仮の15項目（一覧が空のときだけ入れる）
insert into public.report_items (sort, name, hint, goal, deck_section, task_kind, task_target)
select * from (values
  (10,  '調査の目的と仮説',       '何を確かめる調査か（企業の仮説）',     1, '',               '机上調査',   ''),
  (20,  '国の概況',               '人口・経済・消費の傾向',               2, '国の概況',       '机上調査',   ''),
  (30,  '市場の大きさと伸び',     '対象の市場の規模・成長・主な買い手',   2, 'ターゲット市場', '机上調査',   ''),
  (40,  '規制・制度',             '輸入・表示・認証・成分の決まり',       2, '規制・法律',     '机上調査',   ''),
  (50,  '関税・物流',             '関税率、運び方と費用の目安',           1, '',               '机上調査',   ''),
  (60,  '流通と販路',             '小売・EC・卸の流れ',                   2, '販路・取扱条件', '店頭調査',   '小売店・バイヤー'),
  (70,  '競合商品と価格',         '同じ分野の商品・ブランド・価格帯',     5, '競合・価格',     '店頭調査',   '小売店・バイヤー'),
  (80,  '売り場の様子',           '棚の位置・量・見せ方',                 3, '',               '店頭調査',   '小売店・バイヤー'),
  (90,  '使う場面',               'いつ・どこで・誰と使うか',             3, '使用シーン',     'インタビュー', '消費者'),
  (100, '買う人の像（ペルソナ）', '年代・暮らし・買う理由',               3, 'ペルソナ',       'インタビュー', '消費者'),
  (110, '消費者の評価',           '味・価格・見た目の受け止め',           5, '',               'インタビュー', '消費者'),
  (120, '輸入業者・バイヤーの条件', '取り扱う量・価格・要る書類',         2, '販路・取扱条件', 'インタビュー', '輸入業者・卸'),
  (130, '展示会・商談の機会',     '出展先・時期・費用',                   1, '展示会',         '机上調査',   ''),
  (140, '課題とリスク',           '売るうえでの壁と、その手当て',         1, '',               '机上調査',   ''),
  (150, '次の打ち手（提案）',     '仮説への答えと、次にやること',         1, '',               '机上調査',   '')
) v(sort, name, hint, goal, deck_section, task_kind, task_target)
where not exists (select 1 from public.report_items);

alter table public.research_records    add column if not exists report_item_id text references public.report_items(id) on delete set null;
alter table public.research_plan_items add column if not exists report_item_id text references public.report_items(id) on delete set null;
create index if not exists research_records_report_item on public.research_records(report_item_id);
