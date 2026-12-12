-- v32（企業を1社1つにする）の確かめ。試験用の行は最後に消す。手元の DB だけで流す
\o /dev/null
create temp table out(n serial, k text, v text); grant all on out to anon, authenticated; grant usage on sequence out_n_seq to anon, authenticated;
insert into public.members (email, name, role) values ('zz-admin@example.invalid','admin試験','admin'), ('zz-partner@example.invalid','partner試験','partner');
insert into public.students (id, login_no, auth_email, display_name) values ('zzs1','9990001','zz-s1@example.invalid','試験学生');
insert into public.companies (id, name, name_norm, origin) values ('zzA','試験A社','試験a社','参加企業'), ('zzB','試験B社','試験b社','参加企業'), ('zzC','試験C社','試験c社','参加企業');
insert into public.projects (id, client_name, company_id, country, fiscal_year, stage) values
  ('zzA0','試験A社','zzA','タイ',public.current_fy() - 1,'納品完了'), ('zzA1','試験A社','zzA','インド',public.current_fy(),'STEP1'), ('zzA9','試験A社','zzA','タイ',public.current_fy(),'失注'),
  ('zzB1','試験B社','zzB','タイ',public.current_fy(),'STEP1'), ('zzB2','試験B社','zzB','ベトナム',public.current_fy(),'STEP1'),
  ('zzC0','試験C社','zzC','タイ',public.current_fy() - 1,'納品完了');
do $$ begin insert into public.companies (id, name, name_norm) values ('zzA2','試験A社（2件目）','試験a社'); insert into out(k,v) values ('同じ企業の2件目','入った（NG）');
exception when unique_violation then insert into out(k,v) values ('同じ企業の2件目','断られた'); end $$;
do $$ begin delete from public.companies where id = 'zzA'; insert into out(k,v) values ('調査がある企業を消す','消えた（NG）');
exception when foreign_key_violation or restrict_violation then insert into out(k,v) values ('調査がある企業を消す','断られた'); end $$;
set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',false);
do $$ begin perform public.assign_student_company('zzs1','zzA'); insert into out(k,v) values ('partner 割り当て','できた（NG）');
exception when others then insert into out(k,v) values ('partner 割り当て', sqlerrm); end $$;
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
insert into out(k,v) select 'admin 今年度が1件（失注は数えない）', public.assign_student_company('zzs1','zzA');
do $$ begin perform public.assign_student_company('zzs1','zzB'); insert into out(k,v) values ('admin 今年度が2件','選ばずに付いた（NG）');
exception when others then insert into out(k,v) values ('admin 今年度が2件', sqlerrm); end $$;
insert into out(k,v) select 'admin 調査を選んで付ける', public.assign_student_company('zzs1','zzB',null,'zzB2');
do $$ begin perform public.assign_student_company('zzs1','zzC'); insert into out(k,v) values ('admin 今年度が0件・国なし','付いた（NG）');
exception when others then insert into out(k,v) values ('admin 今年度が0件・国なし', sqlerrm); end $$;
do $$ declare pid text; begin pid := public.assign_student_company('zzs1','zzC','インド'); insert into out(k,v) select 'admin 今年度が0件・国を選ぶ', fiscal_year || '年度 ' || country || ' ' || stage || ' を作って付けた' from public.projects where id = pid and company_id = 'zzC'; end $$;
do $$ begin insert into public.project_students (project_id, student_id) values ('zzA0','zzs1'); insert into out(k,v) values ('admin 昨年度の調査へ直接','入った（NG）');
exception when others then insert into out(k,v) values ('admin 昨年度の調査へ直接', sqlerrm); end $$;
update public.companies set name = '試験A社（改名）' where id = 'zzA';
insert into out(k,v) select '企業名を直すと調査も直る', string_agg(distinct client_name, '／') from public.projects where company_id = 'zzA';
reset role;
delete from public.project_students where student_id = 'zzs1'; delete from public.projects where company_id in ('zzA','zzB','zzC'); delete from public.companies where id in ('zzA','zzB','zzC');
delete from public.students where id = 'zzs1'; delete from public.members where email like 'zz-%@example.invalid';
\o
select k, v from out order by n;
