-- v34：日付（2027-08-01・2027.8.1）を、電話番号と間違えて伏せない
-- 学生の記録・朝の報告・出張の申請・学習の提出で使う mask_contacts を直し、聞き取り票の回答（v22）とふりかえり（v24）も同じ関数を使うようにする
-- 直すのは関数3つだけ。表・決まり（RLS）・今ある行は変えない。何度流しても同じ結果になる
-- v24 のあとなら、いつ流してもよい。画面（app/contacts.js）と同じ決まり。どちらを先に入れても動く（流すまでは、今までどおり伏せる）
-- やり方：日付の前後と区切りに chr(1) を挟む → 電話番号の並びとして続かなくなる → 伏せる → chr(1) を消す

create or replace function public.mask_contacts(t text) returns text
language sql immutable as $$
  select replace(
           regexp_replace(
             regexp_replace(
               regexp_replace(coalesce(t, ''), '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+', '［メール伏せ字］', 'g'),
               '(^|[^\d+.-])((?:19|20)\d{2})([-.])(0?[1-9]|1[0-2])\3(3[01]|[12]\d|0?[1-9])(?![-.]?\d)',
               '\1' || chr(1) || '\2' || chr(1) || '\3' || chr(1) || '\4' || chr(1) || '\3' || chr(1) || '\5' || chr(1), 'g'),
             '\+?\d[\d\s().-]{8,}\d', '［電話伏せ字］', 'g'),
           chr(1), '');
$$;

-- 聞き取り票の回答：相手の属性と場所の伏せ字を mask_contacts にそろえる（ほかは v22 と同じ）
create or replace function public.submit_survey_response(p_survey_id text, p_answers jsonb, p_respondent text default '', p_place text default '') returns text
language plpgsql security definer set search_path = public as $$
declare sid text := public.my_student_id(); s public.surveys; q jsonb; v jsonb; clean jsonb := '{}'::jsonb; nopt int; rid text;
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
  values (s.id, s.project_id, sid, clean, left(public.mask_contacts(p_respondent), 80), left(public.mask_contacts(p_place), 80))
  returning id into rid;
  return rid;
end $$;

-- ふりかえり：伏せ字を mask_contacts にそろえる（ほかは v24 と同じ）
create or replace function public.save_my_reflection(p_situation text, p_task text, p_action text, p_result text) returns boolean
language plpgsql security definer set search_path = public as $$
declare sid text := public.my_student_id();
begin
  if sid is null then raise exception '学生のログインが必要です'; end if;
  insert into public.student_reflections (student_id, situation, task, action, result, updated_at)
  values (sid, public.mask_contacts(p_situation), public.mask_contacts(p_task),
          public.mask_contacts(p_action), public.mask_contacts(p_result), now())
  on conflict (student_id) do update set situation = excluded.situation, task = excluded.task, action = excluded.action, result = excluded.result, updated_at = now();
  return true;
end $$;

-- 戻し方：v12_students.sql の 3.（mask_contacts）、v22_surveys.sql の submit_survey_response、v24_my_activity.sql の save_my_reflection をもう一度流す
