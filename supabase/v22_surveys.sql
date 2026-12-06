-- v22：現地語の聞き取り票（数字で答える質問票）
-- ねらい：店頭や街頭で、相手に学生のスマホを渡し、現地の言葉で5段階・はい／いいえ・選択肢で答えてもらう。数字で集計して報告書に使う
-- しくみ
--   surveys：企業ごとの聞き取り票（運営が日本語で作り、AIの下訳を運営が直して「使う」にする）。質問は questions（jsonb の配列）
--     質問の形 { id, type: 'scale5'|'yesno'|'choice', ja, local, options: [{ ja, local }] }（choice のときだけ options・2〜6個）
--   survey_responses：1人の相手の回答（answers は { 質問id: 数字 }）。相手の氏名・連絡先は持たない（属性だけ・80字）
--   回答は submit_survey_response() だけで入れる（担当企業・「使う」の票・答えの範囲をデータベースで確かめる）
-- 見られる：票はメンバー（admin・partner）、学生は担当企業の「使う」票だけ（my_surveys()）。回答はメンバーが読む。学生は自分の件数だけ
-- 何度流しても同じ結果になる

create table if not exists public.surveys (
  id            text primary key default ('sv' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  project_id    text not null references public.projects(id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 80),
  lang          text not null default 'en' check (lang in ('th', 'vi', 'hi', 'en')),
  intro_ja      text not null default '' check (char_length(intro_ja) <= 200),      -- あいさつ（日本語・運営が読む）
  intro_local   text not null default '' check (char_length(intro_local) <= 400),   -- 相手に最初に見せるあいさつ（現地語）
  thanks_ja     text not null default '' check (char_length(thanks_ja) <= 100),
  thanks_local  text not null default '' check (char_length(thanks_local) <= 200),
  questions     jsonb not null default '[]'::jsonb check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) <= 15),
  report_item_id text references public.report_items(id) on delete set null,       -- 報告書のどの項目の材料か
  status        text not null default '下書き' check (status in ('下書き', '使う', '終了')),
  created_by    text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
alter table public.surveys add column if not exists intro_ja text not null default '' check (char_length(intro_ja) <= 200);
alter table public.surveys add column if not exists thanks_ja text not null default '' check (char_length(thanks_ja) <= 100);
create index if not exists surveys_project on public.surveys(project_id);
grant select, insert, update, delete on public.surveys to authenticated;
alter table public.surveys enable row level security;
drop policy if exists surveys_read on public.surveys;
create policy surveys_read on public.surveys for select to authenticated using (public.is_member());
drop policy if exists surveys_write on public.surveys;
create policy surveys_write on public.surveys for all to authenticated using (public.is_internal()) with check (public.is_internal());

-- 質問の形を確かめる（使うときに現地語が空でないことも）
create or replace function public.surveys_check() returns trigger
language plpgsql as $$
declare q jsonb; ids text[] := '{}'; n int;
begin
  for q in select * from jsonb_array_elements(new.questions) loop
    if jsonb_typeof(q) <> 'object' or coalesce(q->>'id', '') !~ '^q[0-9]{1,3}$' then raise exception '質問の id がちがいます'; end if;
    if q->>'id' = any(ids) then raise exception '質問の id が重なっています'; end if;
    ids := ids || (q->>'id');
    if coalesce(q->>'type', '') not in ('scale5', 'yesno', 'choice') then raise exception '質問の形は 5段階・はい／いいえ・選択肢 のどれか'; end if;
    if char_length(coalesce(q->>'ja', '')) not between 1 and 200 or char_length(coalesce(q->>'local', '')) > 300 then raise exception '質問の文が空か長すぎます'; end if;
    if q->>'type' = 'choice' then
      n := coalesce(jsonb_array_length(case when jsonb_typeof(q->'options') = 'array' then q->'options' end), 0);
      if n not between 2 and 6 then raise exception '選択肢は2〜6個'; end if;
    end if;
    if new.status = '使う' and coalesce(btrim(q->>'local'), '') = '' then raise exception '現地語の文が空の質問があります（訳してから「使う」にする）'; end if;
  end loop;
  if new.status = '使う' and jsonb_array_length(new.questions) = 0 then raise exception '質問が1つもありません'; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists surveys_check on public.surveys;
create trigger surveys_check before insert or update on public.surveys for each row execute function public.surveys_check();

create table if not exists public.survey_responses (
  id          text primary key default ('sr' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  survey_id   text not null references public.surveys(id) on delete cascade,
  project_id  text not null references public.projects(id) on delete cascade,
  student_id  text references public.students(id) on delete set null,
  answers     jsonb not null,
  respondent  text not null default '' check (char_length(respondent) <= 80),   -- 例「30代女性・会社員」（氏名は書かない）
  place       text not null default '' check (char_length(place) <= 80),        -- 例「Tops セントラルワールド店の前」
  created_at  timestamptz not null default now()
);
create index if not exists survey_responses_survey on public.survey_responses(survey_id);
grant select, delete on public.survey_responses to authenticated;
alter table public.survey_responses enable row level security;
drop policy if exists survey_responses_read on public.survey_responses;
create policy survey_responses_read on public.survey_responses for select to authenticated using (public.is_member());
drop policy if exists survey_responses_del on public.survey_responses;
create policy survey_responses_del on public.survey_responses for delete to authenticated using (public.is_internal());

-- 学生：担当企業の「使う」票（自分が入れた回答の数つき）
create or replace function public.my_surveys()
returns table (id text, project_id text, client_name text, title text, lang text, intro_local text, thanks_local text, questions jsonb, my_count int)
language sql stable security definer set search_path = public as $$
  select s.id, s.project_id, p.client_name, s.title, s.lang, s.intro_local, s.thanks_local, s.questions,
         (select count(*)::int from public.survey_responses r where r.survey_id = s.id and r.student_id = public.my_student_id())
  from public.surveys s join public.projects p on p.id = s.project_id
  where s.status = '使う' and exists (select 1 from public.project_students ps where ps.project_id = s.project_id and ps.student_id = public.my_student_id())
  order by s.created_at;
$$;
grant execute on function public.my_surveys() to authenticated;

-- 学生：回答を入れる（答えの範囲を確かめ、知らない質問は捨てる。メール・電話番号のような文は伏せる）
create or replace function public.submit_survey_response(p_survey_id text, p_answers jsonb, p_respondent text default '', p_place text default '') returns text
language plpgsql security definer set search_path = public as $$
declare sid text := public.my_student_id(); s public.surveys; q jsonb; v jsonb; clean jsonb := '{}'::jsonb; nopt int; rid text;
  mask text := '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+|\+?\d[\d\s().-]{8,}\d';
begin
  if sid is null then raise exception '学生のログインが必要です'; end if;
  select * into s from public.surveys where id = p_survey_id;
  if s.id is null or s.status <> '使う' then raise exception 'この聞き取り票はいま使えません'; end if;
  if not exists (select 1 from public.project_students ps where ps.project_id = s.project_id and ps.student_id = sid) then raise exception '担当企業の聞き取り票ではありません'; end if;
  if jsonb_typeof(p_answers) <> 'object' then raise exception '答えの形がちがいます'; end if;
  for q in select * from jsonb_array_elements(s.questions) loop
    v := p_answers -> (q->>'id');
    if v is null or jsonb_typeof(v) = 'null' then continue; end if;   -- 答えない質問があってよい
    if jsonb_typeof(v) <> 'number' or (v::text)::numeric <> floor((v::text)::numeric) then raise exception '答えは整数'; end if;
    nopt := case q->>'type' when 'scale5' then 5 when 'yesno' then 2 else jsonb_array_length(q->'options') end;
    if (v::text)::int not between 1 and nopt then raise exception '答えが範囲の外です'; end if;
    clean := clean || jsonb_build_object(q->>'id', (v::text)::int);
  end loop;
  if clean = '{}'::jsonb then raise exception '答えが1つもありません'; end if;
  insert into public.survey_responses (survey_id, project_id, student_id, answers, respondent, place)
  values (s.id, s.project_id, sid, clean, left(regexp_replace(coalesce(p_respondent, ''), mask, '［伏せ字］', 'g'), 80), left(regexp_replace(coalesce(p_place, ''), mask, '［伏せ字］', 'g'), 80))
  returning id into rid;
  return rid;
end $$;
grant execute on function public.submit_survey_response(text, jsonb, text, text) to authenticated;
