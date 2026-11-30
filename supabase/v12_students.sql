-- v12：学生の役割（student）と、CrossBorder for Student（調査アプリ）の土台（指示書 v1.1 段階3-1・3-2・C1）
-- v11 のあとに一度だけ実行する。何度流しても同じ結果になる。既存の行は消さない。
--
-- 権限の考え方（作り直し）
--   admin   … SandBoxConnections。すべて
--   partner … 日本エージェンシー。今までどおり（卸値は v11 で見えない）
--   student … 学生。社内ツールの表には一切入れない。CrossBorder for Student で、自分の分と担当企業の調査計画だけ
--
-- 既存の表の方針はすべて is_member()／is_internal() を通っている。is_member() を「admin か partner」に変えるだけで、
-- 学生は既存の表（members を含む）に入れなくなる。学生に見せるものは、この下の表と関数だけで開ける。

------------------------------------------------------------
-- 1. 役割
------------------------------------------------------------
alter table public.members drop constraint if exists members_role_check;
alter table public.members add constraint members_role_check check (role in ('admin', 'partner', 'student'));

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select m.role from public.members m where lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', '')) limit 1;
$$;

-- 社内ツールのメンバー（admin・partner）。学生は含めない
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('admin', 'partner'), false);
$$;

create or replace function public.is_student() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = 'student', false);
$$;

grant execute on function public.my_role() to authenticated;
grant execute on function public.is_member() to anon, authenticated;
grant execute on function public.is_student() to authenticated;

------------------------------------------------------------
-- 2. 学生（氏名・電話・メールは持たない。ログイン番号と表示名だけ）
------------------------------------------------------------
create table if not exists public.students (
  id            text primary key default ('st' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  login_no      text not null unique check (login_no ~ '^[A-Za-z0-9-]{3,20}$'),   -- 学籍番号を元にする
  display_name  text not null default '' check (char_length(display_name) <= 40), -- 例「学生A」。氏名は入れない
  auth_email    text not null unique,                                             -- ログイン用の実在しないアドレス（番号から作る）
  auth_user_id  uuid unique,                                                      -- Supabase Auth の利用者（パスワードの初期化に使う）
  active        boolean not null default true,
  return_date   date,                                                             -- 帰国日（運営が登録）
  timezone      text not null default 'Asia/Bangkok',                             -- 毎朝の報告の日付の区切り
  note          text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create or replace function public.my_student_id() returns text
language sql stable security definer set search_path = public as $$
  select s.id from public.students s
  where s.active and lower(s.auth_email) = lower(coalesce(auth.jwt() ->> 'email', '')) and public.is_student()
  limit 1;
$$;
grant execute on function public.my_student_id() to authenticated;

alter table public.students add column if not exists auth_user_id uuid unique;

-- 担当企業（運営が「参加企業」で決める）
create table if not exists public.project_students (
  project_id  text not null references public.projects(id) on delete cascade,
  student_id  text not null references public.students(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (project_id, student_id)
);

-- 予定表：アウトプットの締切（C-2）
create table if not exists public.student_deadlines (
  id          text primary key default ('sd' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  student_id  text not null references public.students(id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 80),       -- 例「中間報告」「調査報告書」
  due_on      date not null,
  note        text not null default '',
  created_at  timestamptz not null default now()
);
create index if not exists student_deadlines_student_idx on public.student_deadlines(student_id, due_on);

-- 前提知識の学習キット（C-6）：公式のページへのリンクと、運営が書いた要点だけ（資料のPDFは写さない）
create table if not exists public.learning_materials (
  id          text primary key default ('lm' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  country     text not null default '',            -- 空＝全員
  title       text not null,
  url         text not null default '' check (url = '' or url like 'http%'),
  source      text not null default '',            -- 例「ジェトロ」
  summary     text not null default '',            -- 運営が書いた要点
  sort        integer not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 学習キットの要点の提出（C-6。C-3 の最初の課題になる）
create table if not exists public.learning_submissions (
  id           text primary key default ('ls' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  student_id   text not null references public.students(id) on delete cascade,
  country      text not null default '',
  body         text not null check (char_length(body) between 1 and 8000),
  audio_path   text not null default '',          -- 録音（非公開のバケット。C-1 と一緒に入れる）
  masked       boolean not null default false,    -- メール・電話らしい文字を伏せた
  status       text not null default '未確認' check (status in ('未確認', '確認済み', '差し戻し')),
  review_note  text not null default '',
  reviewed_by  text not null default '',
  reviewed_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists learning_submissions_student_idx on public.learning_submissions(student_id, created_at desc);

------------------------------------------------------------
-- 3. メールアドレス・電話番号らしい文字を、止めずに伏せる（3-4）
------------------------------------------------------------
create or replace function public.mask_contacts(t text) returns text
language sql immutable as $$
  select regexp_replace(
           regexp_replace(coalesce(t, ''), '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+', '［メール伏せ字］', 'g'),
           '\+?\d[\d\s().-]{8,}\d', '［電話伏せ字］', 'g');
$$;

create or replace function public.learning_submissions_mask() returns trigger
language plpgsql as $$
declare m text;
begin
  m := public.mask_contacts(new.body);
  if m is distinct from new.body then new.body := m; new.masked := true; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists learning_submissions_mask on public.learning_submissions;
create trigger learning_submissions_mask before insert or update of body on public.learning_submissions
  for each row execute function public.learning_submissions_mask();

-- 学生が変えてよいのは本文だけ（状態・確認の欄は運営が付ける）
create or replace function public.learning_submissions_guard() returns trigger
language plpgsql as $$
begin
  if public.is_student() then
    if tg_op = 'INSERT' then
      new.status := '未確認'; new.review_note := ''; new.reviewed_by := ''; new.reviewed_at := null;
    else
      if old.status = '確認済み' then raise exception '確認済みの提出は直せません'; end if;
      new.student_id := old.student_id; new.review_note := old.review_note; new.reviewed_by := old.reviewed_by; new.reviewed_at := old.reviewed_at;
      new.status := '未確認';   -- 直したら、もう一度確認待ちに戻す
    end if;
  end if;
  return new;
end $$;
drop trigger if exists learning_submissions_guard on public.learning_submissions;
create trigger learning_submissions_guard before insert or update on public.learning_submissions
  for each row execute function public.learning_submissions_guard();

------------------------------------------------------------
-- 4. 学生のホームで使う情報（担当企業の最小限の項目だけ。projects の他の欄は見せない）
------------------------------------------------------------
create or replace function public.student_projects()
returns table (project_id text, client_name text, product_name text, country text, city text)
language sql stable security definer set search_path = public as $$
  select p.id, p.client_name, coalesce(p.product_name, ''), coalesce(p.country, ''), coalesce(p.city, '')
  from public.project_students ps join public.projects p on p.id = ps.project_id
  where ps.student_id = public.my_student_id()
  order by p.client_name;
$$;
grant execute on function public.student_projects() to authenticated;

------------------------------------------------------------
-- 5. 権限
------------------------------------------------------------
grant select, insert, update, delete on public.students, public.project_students, public.student_deadlines,
  public.learning_materials, public.learning_submissions to authenticated;

alter table public.students             enable row level security;
alter table public.project_students     enable row level security;
alter table public.student_deadlines    enable row level security;
alter table public.learning_materials   enable row level security;
alter table public.learning_submissions enable row level security;

drop policy if exists students_admin on public.students;
create policy students_admin on public.students for all to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists students_self on public.students;
create policy students_self on public.students for select to authenticated using (id = public.my_student_id());

drop policy if exists pstudents_admin on public.project_students;
create policy pstudents_admin on public.project_students for all to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists pstudents_self on public.project_students;
create policy pstudents_self on public.project_students for select to authenticated using (student_id = public.my_student_id());

drop policy if exists sdeadlines_admin on public.student_deadlines;
create policy sdeadlines_admin on public.student_deadlines for all to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists sdeadlines_self on public.student_deadlines;
create policy sdeadlines_self on public.student_deadlines for select to authenticated using (student_id = public.my_student_id());

drop policy if exists lmaterials_admin on public.learning_materials;
create policy lmaterials_admin on public.learning_materials for all to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists lmaterials_read on public.learning_materials;
create policy lmaterials_read on public.learning_materials for select to authenticated
  using (active and (public.is_member() or public.my_student_id() is not null));

drop policy if exists lsub_admin on public.learning_submissions;
create policy lsub_admin on public.learning_submissions for all to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists lsub_self_read on public.learning_submissions;
create policy lsub_self_read on public.learning_submissions for select to authenticated using (student_id = public.my_student_id());
drop policy if exists lsub_self_insert on public.learning_submissions;
create policy lsub_self_insert on public.learning_submissions for insert to authenticated with check (student_id = public.my_student_id());
drop policy if exists lsub_self_update on public.learning_submissions;
create policy lsub_self_update on public.learning_submissions for update to authenticated
  using (student_id = public.my_student_id()) with check (student_id = public.my_student_id());
