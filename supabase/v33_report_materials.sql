-- v33：報告書・営業資料を④のデータから書き出すための材料（2026-12-13）
-- 設計書「社内ツール（④）から調査報告書と営業資料を自動で作る」5章・9章（12/13 に決めたこと）
--   1. 調査の記録に「打ち合わせ」を足し、打ち合わせの項目（売り場・相手の役職・取り扱いたい度合い・条件・次の一歩・同意）を持つ（No.251）
--   2. どの写真をどの資料に使うか（photo_uses）。「顔が写っていない」「店の了解あり」の2つの印がないと「使う」にできない（No.249）
--   3. 報告書の人が直すところ（report_drafts）。調査（projects の1行＝企業×年度×国）ごとに1つ（No.247）
--   4. 営業資料に、型の版（v1＝今の7ページ／v2＝22枚）と企業の色（3色まで）を足す（No.248）
--   5. 企業から受け取った写真とロゴ（company_photos）と、非公開の置き場 company-assets（No.252）
--   6. 納品から1年で写真を消すための日付（delete_after）と、納品日を入れる関数 mark_report_delivered()
-- 見られる人：運営（admin）は全部。日本エージェンシー（partner）は報告書の下書き・営業資料・企業の写真を「見るだけ」（9章の1）。
--   学生の写真の選択（photo_uses）は、写真そのものと同じく運営だけ（student-photos は運営だけが読める）
--   ※ 営業資料（sales_decks）は今まで partner も直せた。9章の1に合わせ、直すのは運営だけにする（本番の partner は 0人・12/9 時点）
-- 聞き取り票の「グラフの種類」は surveys.questions の JSON の中に持つので、表の変更はない（No.250）
-- 足すだけ・広げるだけ。今の行はそのまま通る。何度流しても同じになる
-- 戻し方は最後に書いた

begin;

------------------------------------------------------------
-- 1. 調査の記録に「打ち合わせ」（No.251）
------------------------------------------------------------
alter table public.research_records drop constraint if exists research_records_kind_check;
alter table public.research_records add constraint research_records_kind_check
  check (kind in ('インタビュー', '店頭調査', '机上調査', 'やり取り', '打ち合わせ'));
alter table public.research_plan_items drop constraint if exists research_plan_items_kind_check;
alter table public.research_plan_items add constraint research_plan_items_kind_check
  check (kind in ('インタビュー', '店頭調査', '机上調査', '打ち合わせ'));

-- 相手の氏名は持たない（役職だけ）。条件・次の一歩・同意は JSON の形を決めて入れる
alter table public.research_records add column if not exists venue_type       text  not null default '';
alter table public.research_records add column if not exists counterpart_role text  not null default '';
alter table public.research_records add column if not exists interest         text  not null default '';
alter table public.research_records add column if not exists conditions       jsonb not null default '{}'::jsonb;
alter table public.research_records add column if not exists next_step        jsonb not null default '{}'::jsonb;
alter table public.research_records add column if not exists consent          jsonb not null default '{}'::jsonb;

alter table public.research_records drop constraint if exists research_records_venue_type_check;
alter table public.research_records add constraint research_records_venue_type_check
  check (venue_type in ('', 'スーパー', '百貨店', '専門店', 'コンビニ', 'EC', '卸・商社', '飲食店', 'その他'));
alter table public.research_records drop constraint if exists research_records_counterpart_role_check;
alter table public.research_records add constraint research_records_counterpart_role_check
  check (char_length(counterpart_role) <= 60);
alter table public.research_records drop constraint if exists research_records_interest_check;
alter table public.research_records add constraint research_records_interest_check
  check (interest in ('', '高', '中', '低'));
-- conditions：{"price": "...", "label": "...", "lot": "...", "promo": "..."}（価格・ラベル・ロット・販促）
-- next_step ：{"who": "...", "what": "...", "due": "YYYY-MM-DD"}
-- consent   ：{"recording": true, "photo": true, "in_store_photo": true, "store_name": false}
alter table public.research_records drop constraint if exists research_records_meeting_json_check;
alter table public.research_records add constraint research_records_meeting_json_check check (
  jsonb_typeof(conditions) = 'object' and jsonb_typeof(next_step) = 'object' and jsonb_typeof(consent) = 'object'
  and conditions - array['price', 'label', 'lot', 'promo'] = '{}'::jsonb
  and next_step  - array['who', 'what', 'due'] = '{}'::jsonb
  and consent    - array['recording', 'photo', 'in_store_photo', 'store_name'] = '{}'::jsonb
);

------------------------------------------------------------
-- 2. 写真の選択（No.249）
------------------------------------------------------------
create table if not exists public.photo_uses (
  id           text primary key default ('pu' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  project_id   text not null references public.projects(id) on delete cascade,
  source_table text not null check (source_table in ('research_records', 'field_observations')),
  source_id    text not null,
  photo_path   text not null check (char_length(photo_path) between 1 and 300),
  use_report   boolean not null default false,
  use_deck     boolean not null default false,
  caption      text not null default '' check (char_length(caption) <= 120),
  no_faces     boolean not null default false,
  store_ok     boolean not null default false,
  delete_after date,
  chosen_by    text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (project_id, photo_path),
  -- 2つの印がそろっていないと「使う」にできない（設計書7章）
  constraint photo_uses_checked check ((not use_report and not use_deck) or (no_faces and store_ok))
);
create index if not exists photo_uses_source_idx on public.photo_uses(source_table, source_id);

grant select, insert, update, delete on public.photo_uses to authenticated;
alter table public.photo_uses enable row level security;
drop policy if exists photo_uses_admin on public.photo_uses;
create policy photo_uses_admin on public.photo_uses for all to authenticated
  using (public.is_internal()) with check (public.is_internal());

------------------------------------------------------------
-- 3. 報告書の下書き（No.247）：調査1件（企業×年度×国）に1つ
------------------------------------------------------------
-- content：{"pages": {"P2": {"conclusion": "...", "points": ["..."]}, ...},
--           "hypotheses": [{"text": "...", "chosen": true}], "checks": [{"item": "...", "mark": "◯", "record_ids": ["rr..."]}],
--           "todo": [{"who": "...", "what": "...", "due": "..."}], "options": {"draft_mark": true}}
create table if not exists public.report_drafts (
  id           text primary key default ('rd' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  project_id   text not null unique references public.projects(id) on delete cascade,
  content      jsonb not null default '{}'::jsonb check (jsonb_typeof(content) = 'object'),
  status       text not null default '下書き' check (status in ('下書き', '確認済み')),
  delivered_on date,
  updated_by   text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

grant select, insert, update, delete on public.report_drafts to authenticated;
alter table public.report_drafts enable row level security;
drop policy if exists report_drafts_read on public.report_drafts;
create policy report_drafts_read on public.report_drafts for select to authenticated using (public.is_member());
drop policy if exists report_drafts_write on public.report_drafts;
create policy report_drafts_write on public.report_drafts for all to authenticated
  using (public.is_internal()) with check (public.is_internal());

------------------------------------------------------------
-- 4. 営業資料の型の版と企業の色（No.248）。直すのは運営だけにする
------------------------------------------------------------
alter table public.sales_decks add column if not exists template_version text not null default 'v1';
alter table public.sales_decks add column if not exists brand_colors text[] not null default '{}';
alter table public.sales_decks drop constraint if exists sales_decks_template_version_check;
alter table public.sales_decks add constraint sales_decks_template_version_check check (template_version in ('v1', 'v2'));
alter table public.sales_decks drop constraint if exists sales_decks_brand_colors_check;
alter table public.sales_decks add constraint sales_decks_brand_colors_check check (
  cardinality(brand_colors) <= 3
  and array_to_string(brand_colors, ',') ~ '^(#[0-9A-Fa-f]{6}(,#[0-9A-Fa-f]{6})*)?$'
);

drop policy if exists sales_decks_all on public.sales_decks;
drop policy if exists sales_decks_read on public.sales_decks;
create policy sales_decks_read on public.sales_decks for select to authenticated using (public.is_member());
drop policy if exists sales_decks_write on public.sales_decks;
create policy sales_decks_write on public.sales_decks for all to authenticated
  using (public.is_internal()) with check (public.is_internal());

------------------------------------------------------------
-- 5. 企業の写真とロゴ（No.252）
------------------------------------------------------------
create table if not exists public.company_photos (
  id           text primary key default ('cp' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  company_id   text not null references public.companies(id) on delete cascade,
  kind         text not null check (kind in ('ロゴ', '工場', '商品', '使い方', 'その他')),
  path         text not null unique check (char_length(path) between 1 and 300),
  caption      text not null default '' check (char_length(caption) <= 120),
  use_ok       boolean not null default false,   -- 企業さまに、資料に使ってよい範囲を確かめた
  use_scope    text not null default '' check (char_length(use_scope) <= 200),
  delete_after date,
  created_by   text not null default '',
  created_at   timestamptz not null default now(),
  -- 置き場所は company-assets/{企業のID}/… に限る
  constraint company_photos_folder_check check (split_part(path, '/', 1) = company_id)
);
create index if not exists company_photos_company_idx on public.company_photos(company_id);

grant select, insert, update, delete on public.company_photos to authenticated;
alter table public.company_photos enable row level security;
drop policy if exists company_photos_read on public.company_photos;
create policy company_photos_read on public.company_photos for select to authenticated using (public.is_member());
drop policy if exists company_photos_write on public.company_photos;
create policy company_photos_write on public.company_photos for all to authenticated
  using (public.is_internal()) with check (public.is_internal());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('company-assets', 'company-assets', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists company_assets_read on storage.objects;
create policy company_assets_read on storage.objects for select to authenticated
  using (bucket_id = 'company-assets' and public.is_member());
drop policy if exists company_assets_insert on storage.objects;
create policy company_assets_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'company-assets' and public.is_internal());
drop policy if exists company_assets_update on storage.objects;
create policy company_assets_update on storage.objects for update to authenticated
  using (bucket_id = 'company-assets' and public.is_internal());
drop policy if exists company_assets_delete on storage.objects;
create policy company_assets_delete on storage.objects for delete to authenticated
  using (bucket_id = 'company-assets' and public.is_internal());

------------------------------------------------------------
-- 6. 保存した人と日時（画面からは変えられない）
------------------------------------------------------------
create or replace function public.v33_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'report_drafts' then
    new.updated_at := now(); new.updated_by := coalesce(auth.jwt() ->> 'email', '');
    if tg_op = 'INSERT' then new.created_at := now(); else new.created_at := old.created_at; new.project_id := old.project_id; end if;
  elsif tg_table_name = 'photo_uses' then
    new.updated_at := now(); new.chosen_by := coalesce(auth.jwt() ->> 'email', '');
    if tg_op = 'INSERT' then new.created_at := now();
    else new.created_at := old.created_at; new.project_id := old.project_id; new.source_table := old.source_table;
         new.source_id := old.source_id; new.photo_path := old.photo_path; end if;
  elsif tg_table_name = 'company_photos' then
    if tg_op = 'INSERT' then new.created_at := now(); new.created_by := coalesce(auth.jwt() ->> 'email', '');
    else new.created_at := old.created_at; new.created_by := old.created_by; new.company_id := old.company_id; new.path := old.path; end if;
  end if;
  return new;
end $$;
revoke execute on function public.v33_stamp() from public, anon, authenticated;

drop trigger if exists report_drafts_stamp on public.report_drafts;
create trigger report_drafts_stamp before insert or update on public.report_drafts for each row execute function public.v33_stamp();
drop trigger if exists photo_uses_stamp on public.photo_uses;
create trigger photo_uses_stamp before insert or update on public.photo_uses for each row execute function public.v33_stamp();
drop trigger if exists company_photos_stamp on public.company_photos;
create trigger company_photos_stamp before insert or update on public.company_photos for each row execute function public.v33_stamp();

------------------------------------------------------------
-- 7. 納品日を入れると、写真を消す日（納品から1年）が決まる（9章の2）
------------------------------------------------------------
-- 調査の写真の選択は、その調査の納品から1年。企業の写真は、その企業のいちばん新しい納品から1年
-- 実際に消すのは、消す日を過ぎた一覧を運営が見てから（自動では消さない）
create or replace function public.mark_report_delivered(p_project text, p_on date default current_date)
returns date language plpgsql security definer set search_path = public as $$
declare v_company text; v_until date := p_on + interval '1 year';
begin
  if not coalesce(public.is_internal(), false) then raise exception '運営だけが使えます' using errcode = '42501'; end if;
  select company_id into v_company from public.projects where id = p_project;
  if not found then raise exception '調査が見つかりません' using errcode = 'P0002'; end if;
  insert into public.report_drafts (project_id, delivered_on) values (p_project, p_on)
    on conflict (project_id) do update set delivered_on = excluded.delivered_on;
  update public.photo_uses set delete_after = v_until where project_id = p_project;
  if v_company is not null then
    update public.company_photos set delete_after = greatest(coalesce(delete_after, v_until), v_until) where company_id = v_company;
  end if;
  return v_until;
end $$;
revoke execute on function public.mark_report_delivered(text, date) from public, anon;
grant execute on function public.mark_report_delivered(text, date) to authenticated;

commit;

-- 戻し方（使っている人がいないときに）：
--   drop function if exists public.mark_report_delivered(text, date);
--   drop table if exists public.photo_uses, public.report_drafts, public.company_photos;
--   drop policy if exists company_assets_read on storage.objects; …insert／update／delete も同じ
--   drop policy if exists sales_decks_read on public.sales_decks; drop policy if exists sales_decks_write on public.sales_decks;
--   create policy sales_decks_all on public.sales_decks for all to authenticated using (public.is_member()) with check (public.is_member());
--   research_records の足した列と制約は残しても今の画面は動く（消すなら alter table … drop column …）
