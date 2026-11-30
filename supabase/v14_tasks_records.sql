-- v14：調査課題（C-3）と、記録の取り込み（C-7「記録する」1つの入口）（指示書 v1.1 段階3 C3）
-- v13 のあとに一度だけ実行する。何度流しても同じ結果になる。既存の行は消さない・書き換えない。
--
-- 見られる人の決まり（2026-11-30 中村が決定）
--   学生がまとめた調査記録の本文（research_records・field_observations の行）… admin と partner
--   録音・写真の元ファイル・位置情報 … admin だけ（student_record_private と非公開のバケット）
--   学生 … 自分の記録を入れる・読む・確認前なら直す。課題は順に1つずつ開く
--
-- 課題の順番：前提知識（学習キットの要点の提出）→ 机上調査 → 店頭調査 → 聞き取り → まとめ
--   机上調査〜聞き取りは、担当企業の調査計画（research_plan_items）の行。まとめは担当企業ごとに1つ
--   標準の調査計画（目標件数・中身）は設定として持ち、学生タブで変えられる（2章の11）。初期値は下に置いた

------------------------------------------------------------
-- 1. 記録の表を、調査アプリの学生が入れられるように広げる
------------------------------------------------------------
alter table public.research_records add column if not exists student_id text references public.students(id) on delete set null;
create index if not exists research_records_student_idx on public.research_records(student_id, created_at desc);
-- 入力元に「調査アプリ」、種類に「やり取り」（企業・インポーターとのメール）を足す（制約を広げるだけ。既存の行はそのまま通る）
alter table public.research_records drop constraint if exists research_records_source_check;
alter table public.research_records add constraint research_records_source_check check (source in ('手入力', 'PASSAGE', '調査アプリ'));
alter table public.research_records drop constraint if exists research_records_kind_check;
alter table public.research_records add constraint research_records_kind_check check (kind in ('インタビュー', '店頭調査', '机上調査', 'やり取り'));

alter table public.field_observations add column if not exists student_id text references public.students(id) on delete set null;
alter table public.field_observations add column if not exists plan_item_id text references public.research_plan_items(id) on delete set null;
alter table public.field_observations add column if not exists project_id text references public.projects(id) on delete set null;
create index if not exists field_observations_student_idx on public.field_observations(student_id, created_at desc);

-- 学生の記録：入力元・作った人は固定、伏せ字、確認済みは直せない、直したら確認待ちに戻す
create or replace function public.research_records_student_guard() returns trigger
language plpgsql as $$
declare m text;
begin
  if not public.is_student() then return new; end if;
  if tg_op = 'INSERT' then
    new.source := '調査アプリ'; new.created_by := '調査アプリ'; new.passage_id := null; new.passage_author := '';
    new.status := '未確認'; new.review_note := ''; new.reviewed_by := ''; new.reviewed_at := null;
    new.photo_url := ''; new.audio_url := '';   -- 元ファイルの場所は student_record_private（運営だけ）に置く
  else
    if old.status = '確認済み' then raise exception '確認済みの記録は直せません'; end if;
    new.student_id := old.student_id; new.project_id := old.project_id; new.source := old.source; new.created_by := old.created_by;
    new.review_note := old.review_note; new.reviewed_by := old.reviewed_by; new.reviewed_at := old.reviewed_at;
    new.photo_url := old.photo_url; new.audio_url := old.audio_url;
    new.status := '未確認';
  end if;
  m := public.mask_contacts(new.findings); if m is distinct from new.findings then new.findings := m; end if;
  m := public.mask_contacts(new.quotes);   if m is distinct from new.quotes   then new.quotes := m;   end if;
  m := public.mask_contacts(new.respondent); if m is distinct from new.respondent then new.respondent := m; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists research_records_student_guard on public.research_records;
create trigger research_records_student_guard before insert or update on public.research_records
  for each row execute function public.research_records_student_guard();

create or replace function public.field_observations_student_guard() returns trigger
language plpgsql as $$
begin
  if not public.is_student() then return new; end if;
  if tg_op = 'INSERT' then
    new.passage_id := null; new.captured_by := '調査アプリ'; new.status := '自動分類'; new.photo_url := '';
    new.company_id := null; new.product_id := null; new.importer_id := null;
    if new.captured_at is null then new.captured_at := now(); end if;
  else
    raise exception '写真の記録は運営が整理します';
  end if;
  return new;
end $$;
drop trigger if exists field_observations_student_guard on public.field_observations;
create trigger field_observations_student_guard before insert or update on public.field_observations
  for each row execute function public.field_observations_student_guard();

------------------------------------------------------------
-- 2. 録音・写真・位置（運営だけ）
------------------------------------------------------------
create table if not exists public.student_record_private (
  id            text primary key default ('sp' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  student_id    text not null references public.students(id) on delete cascade,
  record_table  text not null check (record_table in ('research_records', 'field_observations')),
  record_id     text not null,
  audio_path    text not null default '',
  photo_paths   text[] not null default '{}',
  lat           double precision check (lat between -90 and 90),
  lng           double precision check (lng between -180 and 180),
  accuracy_m    real,
  captured_at   timestamptz not null default now(),
  local_date    date,                                      -- 学生の現地の日付（地図を日ごとに分ける）
  created_at    timestamptz not null default now(),
  unique (record_table, record_id)
);
create index if not exists srp_student_idx on public.student_record_private(student_id, local_date desc);

create or replace function public.student_record_private_guard() returns trigger
language plpgsql as $$
begin
  new.local_date := public.student_local_date(new.student_id);
  if public.is_student() then
    if new.audio_path <> '' and new.audio_path not like new.student_id || '/%' then raise exception '録音の置き場が正しくありません'; end if;
    if exists (select 1 from unnest(new.photo_paths) p where p not like new.student_id || '/%') then raise exception '写真の置き場が正しくありません'; end if;
    -- 自分の記録にだけ付けられる
    if new.record_table = 'research_records' and not exists (select 1 from public.research_records r where r.id = new.record_id and r.student_id = new.student_id) then raise exception '記録が見つかりません'; end if;
    if new.record_table = 'field_observations' and not exists (select 1 from public.field_observations o where o.id = new.record_id and o.student_id = new.student_id) then raise exception '記録が見つかりません'; end if;
  end if;
  return new;
end $$;
drop trigger if exists student_record_private_guard on public.student_record_private;
create trigger student_record_private_guard before insert on public.student_record_private
  for each row execute function public.student_record_private_guard();

------------------------------------------------------------
-- 3. 標準の調査計画（設定。学生タブで変えられる）と、課題の進み具合
------------------------------------------------------------
create table if not exists public.research_plan_template (
  id      text primary key default ('pt' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  kind    text not null check (kind in ('インタビュー', '店頭調査', '机上調査')),
  target  text not null default '',
  topic   text not null default '',
  goal    int  not null default 1 check (goal between 0 and 100),
  sort    int  not null default 0,
  updated_at timestamptz not null default now()
);
-- 初期値（中村が置く。学生タブで変えられる）。表が空のときだけ入れる
insert into public.research_plan_template (kind, target, topic, goal, sort)
select * from (values
  ('机上調査',   '',               '市場の大きさ・規制・競合を、公開の統計とジェトロの情報で確かめる', 3, 10),
  ('店頭調査',   '小売店・バイヤー', '同じ分野の日本の商品と現地の商品の、売場・価格・輸入者を記録する', 5, 20),
  ('インタビュー', '消費者',         '使う場面・買う理由・払ってよい価格を聞く', 5, 30),
  ('インタビュー', '輸入業者・卸',    '取り扱いの条件（量・価格・必要な書類）を聞く', 2, 40)
) v(kind, target, topic, goal, sort)
where not exists (select 1 from public.research_plan_template);

-- 担当企業の調査計画が空なら、標準の調査計画を写す（admin だけ）
create or replace function public.apply_plan_template(p_project_id text) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_internal() then raise exception 'SandBoxConnections の admin だけが使えます'; end if;
  if exists (select 1 from public.research_plan_items where project_id = p_project_id) then return 0; end if;
  insert into public.research_plan_items (project_id, step, kind, target, topic, goal, sort)
  select p_project_id, case t.kind when '机上調査' then 1 when '店頭調査' then 3 else 4 end, t.kind, t.target, t.topic, t.goal, t.sort
  from public.research_plan_template t order by t.sort;
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function public.apply_plan_template(text) to authenticated;

-- 課題ごとの進み具合（task_key = 調査計画の id、または 'summary:{project_id}'。前提知識は learning_submissions で決まる）
create table if not exists public.student_task_progress (
  student_id   text not null references public.students(id) on delete cascade,
  task_key     text not null,
  status       text not null default '提出済み' check (status in ('提出済み', '確認済み', '差し戻し')),
  submitted_at timestamptz,
  review_note  text not null default '',
  reviewed_by  text not null default '',
  reviewed_at  timestamptz,
  primary key (student_id, task_key)
);

-- 課題の一覧（順番・状態・いま取り組む課題）。学生は自分の分、admin は学生を指定して見る
create or replace function public.student_tasks(p_student_id text default null)
returns table (seq int, task_key text, project_id text, client_name text, kind text, target text, topic text, goal int,
               record_count int, status text, review_note text, is_current boolean)
language plpgsql stable security definer set search_path = public as $$
declare sid text; cur_found boolean := false; r record; st text; note text; i int := 0;
begin
  sid := case when p_student_id is not null and public.is_internal() then p_student_id else public.my_student_id() end;
  if sid is null then return; end if;
  for r in
    with pr as (select ps.project_id, p.client_name from public.project_students ps join public.projects p on p.id = ps.project_id where ps.student_id = sid),
    items as (
      select 0 as ord, 0 as sub, 'learning' as key, null::text as pid, ''::text as cname, '前提知識' as kind, ''::text as target, '学習キットを読み、要点を話して提出する' as topic, 1 as goal
      union all
      select case pi.kind when '机上調査' then 1 when '店頭調査' then 2 else 3 end, pi.sort, pi.id, pi.project_id, pr.client_name, pi.kind, pi.target, pi.topic, pi.goal
      from public.research_plan_items pi join pr on pr.project_id = pi.project_id
      union all
      select 4, 0, 'summary:' || pr.project_id, pr.project_id, pr.client_name, 'まとめ', '', '調べたことを、調査報告書の形にまとめて提出する', 1 from pr
    )
    select * from items order by ord, sub, cname, key
  loop
    i := i + 1; note := '';
    if r.key = 'learning' then
      select case when bool_or(ls.status = '確認済み') then '確認済み'
                  else (array_agg(ls.status order by ls.created_at desc))[1] end,
             (array_agg(ls.review_note order by ls.created_at desc))[1]
        into st, note from public.learning_submissions ls where ls.student_id = sid;
      st := case st when '確認済み' then '確認済み' when '未確認' then '提出済み' when '差し戻し' then '差し戻し' else null end;
    else
      select p.status, p.review_note into st, note from public.student_task_progress p where p.student_id = sid and p.task_key = r.key;
    end if;
    seq := i; task_key := r.key; project_id := r.pid; client_name := r.cname; kind := r.kind; target := r.target; topic := r.topic; goal := r.goal;
    record_count := case when r.key = 'learning' then (select count(*) from public.learning_submissions where student_id = sid)
                          else (select count(*) from public.research_records rr where rr.student_id = sid and rr.plan_item_id = r.key)
                             + (select count(*) from public.field_observations fo where fo.student_id = sid and fo.plan_item_id = r.key) end;
    review_note := coalesce(note, '');
    if st = '確認済み' then status := '確認済み'; is_current := false;
    elsif not cur_found then cur_found := true; is_current := true; status := coalesce(st, '取り組み中');
    else status := '未開放'; is_current := false; end if;
    return next;
  end loop;
end $$;
grant execute on function public.student_tasks(text) to authenticated;

-- 学生が「提出」を押す。いま取り組んでいる課題だけ出せる（前提知識は要点の提出がそのまま提出になる）
create or replace function public.student_submit_task(p_task_key text) returns text
language plpgsql security definer set search_path = public as $$
declare sid text := public.my_student_id(); t record;
begin
  if sid is null then raise exception '学生のアカウントで使ってください'; end if;
  select * into t from public.student_tasks() x where x.is_current;
  if t.task_key is null or t.task_key <> p_task_key then raise exception 'いま取り組んでいる課題ではありません'; end if;
  if t.task_key = 'learning' then raise exception '前提知識は「要点を提出する」から提出してください'; end if;
  if t.status = '提出済み' then return '提出済み'; end if;
  insert into public.student_task_progress (student_id, task_key, status, submitted_at)
  values (sid, p_task_key, '提出済み', now())
  on conflict (student_id, task_key) do update set status = '提出済み', submitted_at = now();
  return '提出済み';
end $$;
grant execute on function public.student_submit_task(text) to authenticated;

-- 運営の画面：学生ごとの課題の残り・次の締切・遅れ（締切までの日数が、残りの課題1つあたり3日を切ったら「遅れ」）
create or replace function public.student_progress_summary()
returns table (student_id text, done int, remaining int, current_kind text, current_status text, next_due date, days_left int, late boolean)
language plpgsql stable security definer set search_path = public as $$
declare s record; d date; today date;
begin
  if not public.is_internal() then return; end if;
  for s in select id from public.students where active order by login_no loop
    today := public.student_local_date(s.id);
    select min(due_on) into d from public.student_deadlines where student_deadlines.student_id = s.id and due_on >= today;
    student_id := s.id;
    select count(*) filter (where t.status = '確認済み'), count(*) filter (where t.status <> '確認済み'),
           max(t.kind) filter (where t.is_current), max(t.status) filter (where t.is_current)
      into done, remaining, current_kind, current_status
      from public.student_tasks(s.id) t;
    next_due := d; days_left := case when d is null then null else d - today end;
    late := d is not null and remaining > 0 and (d - today) < remaining * 3;
    return next;
  end loop;
end $$;
grant execute on function public.student_progress_summary() to authenticated;

------------------------------------------------------------
-- 4. 権限
------------------------------------------------------------
grant select, insert, update, delete on public.student_record_private, public.research_plan_template, public.student_task_progress to authenticated;
alter table public.student_record_private enable row level security;
alter table public.research_plan_template enable row level security;
alter table public.student_task_progress  enable row level security;

-- 記録（本文）：admin・partner は今までどおり（rrec_all）。学生は自分の分だけ、担当企業にだけ入れられる
drop policy if exists rrec_student_read on public.research_records;
create policy rrec_student_read on public.research_records for select to authenticated using (student_id = public.my_student_id());
drop policy if exists rrec_student_insert on public.research_records;
create policy rrec_student_insert on public.research_records for insert to authenticated
  with check (student_id = public.my_student_id()
              and exists (select 1 from public.project_students ps where ps.student_id = public.my_student_id() and ps.project_id = research_records.project_id));
drop policy if exists rrec_student_update on public.research_records;
create policy rrec_student_update on public.research_records for update to authenticated
  using (student_id = public.my_student_id()) with check (student_id = public.my_student_id());

drop policy if exists fobs_student_read on public.field_observations;
create policy fobs_student_read on public.field_observations for select to authenticated using (student_id = public.my_student_id());
drop policy if exists fobs_student_insert on public.field_observations;
create policy fobs_student_insert on public.field_observations for insert to authenticated
  with check (student_id = public.my_student_id()
              and (project_id is null or exists (select 1 from public.project_students ps where ps.student_id = public.my_student_id() and ps.project_id = field_observations.project_id)));

-- 録音・写真・位置：admin だけが読む。学生は入れるだけ
drop policy if exists srp_admin on public.student_record_private;
create policy srp_admin on public.student_record_private for all to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists srp_student_insert on public.student_record_private;
create policy srp_student_insert on public.student_record_private for insert to authenticated with check (student_id = public.my_student_id());

drop policy if exists ptemplate_admin on public.research_plan_template;
create policy ptemplate_admin on public.research_plan_template for all to authenticated using (public.is_internal()) with check (public.is_internal());

drop policy if exists stprog_admin on public.student_task_progress;
create policy stprog_admin on public.student_task_progress for all to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists stprog_self_read on public.student_task_progress;
create policy stprog_self_read on public.student_task_progress for select to authenticated using (student_id = public.my_student_id());

------------------------------------------------------------
-- 5. 写真の置き場（非公開。学生は自分の場所へ上げるだけ、見るのは admin）
--    写真は送る前に端末で長辺1600pxに縮める（このとき撮影場所などの埋め込み情報も落ちる）
------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('student-photos', 'student-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists student_photos_upload on storage.objects;
create policy student_photos_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'student-photos' and (storage.foldername(name))[1] = public.my_student_id());
drop policy if exists student_photos_admin_read on storage.objects;
create policy student_photos_admin_read on storage.objects for select to authenticated
  using (bucket_id = 'student-photos' and public.is_internal());
drop policy if exists student_photos_admin_delete on storage.objects;
create policy student_photos_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'student-photos' and public.is_internal());

-- 写真の読み取り（ocr-extract）を学生も使えるようにする判定
create or replace function public.can_use_ocr() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_member() or public.my_student_id() is not null;
$$;
grant execute on function public.can_use_ocr() to authenticated;
