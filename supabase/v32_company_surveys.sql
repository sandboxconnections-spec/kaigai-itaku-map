-- v32：企業を1社1つにする。会社は companies に1社1行、projects は「その会社の、ある年度・ある国の調査」として残す
-- v31 のあとに流す。今ある行は消さない・変えない。何度流しても同じ結果になる
-- 会社を作って projects.company_id を入れる作業（本番のデータのまとめ）は、ここには書かない（企業名が入るため。公開リポジトリに置かない）

-- 今の年度（日本時間・4月はじまり）
create or replace function public.current_fy() returns int
language sql stable set search_path = public as $$
  select (extract(year from t)::int - case when extract(month from t) < 4 then 1 else 0 end) from (select now() at time zone 'Asia/Tokyo' as t) x;
$$;
revoke execute on function public.current_fy() from public, anon;
grant execute on function public.current_fy() to authenticated;

-- 同じ会社を2件作れないようにする（照合用の名前が同じなら断る）
create unique index if not exists companies_name_norm_uq on public.companies(name_norm) where name_norm <> '';
create index if not exists projects_company_fy_idx on public.projects(company_id, fiscal_year);

-- 調査が入っている会社は消せないようにする（これまでは、会社を消すとつながりだけが外れた）
alter table public.projects drop constraint if exists projects_company_id_fkey;
alter table public.projects add constraint projects_company_id_fkey foreign key (company_id) references public.companies(id) on delete restrict;

-- 会社の名前を直したら、その会社の調査に書いてある企業名も同じにする（学生の画面・報告書はこちらの名前を読むため）
create or replace function public.companies_sync_client_name() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.projects set client_name = new.name where company_id = new.id and client_name is distinct from new.name;
  return new;
end $$;
drop trigger if exists companies_sync_client_name on public.companies;
create trigger companies_sync_client_name after update of name on public.companies
  for each row when (old.name is distinct from new.name) execute function public.companies_sync_client_name();

-- 過去の年度の調査には、新しく学生を割り当てられない（画面だけでなくデータベースでも止める）
create or replace function public.project_students_year_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare fy int;
begin
  select fiscal_year into fy from public.projects where id = new.project_id;
  if fy is not null and fy < public.current_fy() then
    raise exception '%年度の調査には割り当てられません（今年度は%年度）', fy, public.current_fy();
  end if;
  return new;
end $$;
drop trigger if exists project_students_year_guard on public.project_students;
create trigger project_students_year_guard before insert or update of project_id on public.project_students
  for each row execute function public.project_students_year_guard();

-- 学生を企業に割り当てる：年度は今年度。国が1つに決まれば自動・決まらなければ国（または調査）を選ばせる
-- 今年度の調査がまだ無い企業は、選んだ国で今年度の調査を1件作ってから割り当てる。過去の年度の行には触らない
create or replace function public.assign_student_company(p_student_id text, p_company_id text, p_country text default null, p_project_id text default null)
returns text language plpgsql security definer set search_path = public as $$
declare fy int := public.current_fy(); ids text[]; pid text; c public.companies; last public.projects;
begin
  if not public.is_internal() then raise exception '運営だけが割り当てられます'; end if;
  select * into c from public.companies where id = p_company_id for update;   -- 同時に押しても2件作らない
  if c.id is null then raise exception '企業が見つかりません'; end if;
  if p_project_id is not null then
    select id into pid from public.projects where id = p_project_id and company_id = p_company_id and fiscal_year >= fy;   -- 3月に翌年度の準備をするときは、翌年度の調査を指して選べる
    if pid is null then raise exception 'この企業の今年度（か翌年度）の調査ではありません'; end if;
  else
    select array_agg(id) into ids from public.projects
      where company_id = p_company_id and fiscal_year = fy and stage <> '失注' and (coalesce(p_country, '') = '' or country = p_country);
    if coalesce(array_length(ids, 1), 0) > 1 then raise exception '今年度の調査が複数あります。国か調査を選んでください'; end if;
    pid := ids[1];
    if pid is null then
      if coalesce(p_country, '') = '' then raise exception '今年度の調査がまだありません。国を選んでください'; end if;
      select * into last from public.projects where company_id = p_company_id order by fiscal_year desc nulls last limit 1;
      insert into public.projects (client_name, company_id, country, fiscal_year, industry, sales_org, stage, created_by)
        values (c.name, c.id, p_country, fy, coalesce(last.industry, ''), coalesce(last.sales_org, 'SandBoxConnections'), 'STEP1', coalesce(auth.jwt() ->> 'email', ''))
        returning id into pid;
    end if;
  end if;
  insert into public.project_students (project_id, student_id) values (pid, p_student_id) on conflict do nothing;
  return pid;
end $$;
revoke execute on function public.assign_student_company(text, text, text, text) from public, anon;
grant execute on function public.assign_student_company(text, text, text, text) to authenticated;

-- 過去の年度の行に付いてしまった今年の活動を、正しい調査の行へ付け替える（消さない・移した件数を返す）
-- 移すもの＝割り当て・調査計画・課題・記録・写真の記録・聞き取り票と回答。付け替え先に計画があるときは、使われている計画の行だけ移す
create or replace function public.move_survey_activity(p_from text, p_to text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n jsonb := '{}'; k int; has_plan boolean;
begin
  if coalesce(auth.role(), '') in ('anon', 'authenticated') and not public.is_internal() then raise exception '運営だけが使えます'; end if;
  if (select company_id from public.projects where id = p_from) is distinct from (select company_id from public.projects where id = p_to)
     or (select company_id from public.projects where id = p_to) is null then raise exception '同じ企業の調査の間だけで移せます'; end if;
  select exists (select 1 from public.research_plan_items where project_id = p_to) into has_plan;
  insert into public.project_students (project_id, student_id, created_at) select p_to, student_id, created_at from public.project_students where project_id = p_from on conflict do nothing;
  get diagnostics k = row_count; n := n || jsonb_build_object('割り当て', k);
  update public.research_plan_items i set project_id = p_to where project_id = p_from and (not has_plan
    or exists (select 1 from public.task_assignments a where a.plan_item_id = i.id) or exists (select 1 from public.research_records r where r.plan_item_id = i.id)
    or exists (select 1 from public.field_observations o where o.plan_item_id = i.id));
  get diagnostics k = row_count; n := n || jsonb_build_object('計画', k);
  update public.task_assignments set project_id = p_to where project_id = p_from;   get diagnostics k = row_count; n := n || jsonb_build_object('課題', k);
  update public.research_records set project_id = p_to where project_id = p_from;   get diagnostics k = row_count; n := n || jsonb_build_object('記録', k);
  update public.field_observations set project_id = p_to where project_id = p_from; get diagnostics k = row_count; n := n || jsonb_build_object('写真の記録', k);
  update public.surveys set project_id = p_to where project_id = p_from;            get diagnostics k = row_count; n := n || jsonb_build_object('聞き取り票', k);
  update public.survey_responses set project_id = p_to where project_id = p_from;   get diagnostics k = row_count; n := n || jsonb_build_object('回答', k);
  delete from public.project_students where project_id = p_from;   -- 割り当ての印だけ外す（上で同じ学生を新しい行に付けてある）
  return n;
end $$;
revoke execute on function public.move_survey_activity(text, text) from public, anon, authenticated;
