-- v36（調査の型）の確かめ。試験用の行は最後に消す。手元の DB だけで流す
\o /dev/null
create temp table out(n serial, k text, v text); grant all on out to anon, authenticated; grant usage on sequence out_n_seq to anon, authenticated;
insert into public.members (email, name, role) values ('zz-admin@example.invalid','admin試験','admin'), ('zz-partner@example.invalid','partner試験','partner');
insert into public.projects (id, client_name) values ('zzT1', '試験企業');
insert into out(k,v) select '前からの行は「未定」のまま', case when survey_type = '' and type_check = '{}'::jsonb then 'OK' else 'NG' end from public.projects where id = 'zzT1';
set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
update public.projects set survey_type = '見極め型', type_check = '{"product":"yes","go":"no"}' where id = 'zzT1';
insert into out(k,v) select 'admin 型を選ぶ', survey_type from public.projects where id = 'zzT1';
do $$ begin update public.projects set survey_type = 'なんでも型' where id = 'zzT1'; insert into out(k,v) values ('無い型','入った（NG）'); exception when check_violation then insert into out(k,v) values ('無い型','断られた'); end $$;
do $$ begin update public.projects set type_check = '{"memo":"yes"}' where id = 'zzT1'; insert into out(k,v) values ('決まっていないキー','入った（NG）'); exception when check_violation then insert into out(k,v) values ('決まっていないキー','断られた'); end $$;
do $$ begin update public.projects set type_check = '{"go":"たぶん"}' where id = 'zzT1'; insert into out(k,v) values ('yes・no 以外','入った（NG）'); exception when check_violation then insert into out(k,v) values ('yes・no 以外','断られた'); end $$;
do $$ begin update public.projects set type_check = '[]' where id = 'zzT1'; insert into out(k,v) values ('配列','入った（NG）'); exception when check_violation then insert into out(k,v) values ('配列','断られた'); end $$;
select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',false);
update public.projects set survey_type = '売り込み型' where id = 'zzT1';
insert into out(k,v) select 'partner 型を直せる', survey_type from public.projects where id = 'zzT1';
select set_config('request.jwt.claims','{"email":"zz-nobody@example.invalid"}',false);
insert into out(k,v) select 'メンバーでない人に見える行', count(*)::text from public.projects;
reset role; set role anon;
do $$ declare c int; begin select count(*) into c from public.projects; insert into out(k,v) values ('ログインなしに見える行', c::text); exception when insufficient_privilege then insert into out(k,v) values ('ログインなしに見える行','断られた'); end $$;
reset role;
delete from public.projects where id = 'zzT1'; delete from public.members where email like 'zz-%@example.invalid';
insert into out(k,v) select '片付け', (select count(*) from public.projects where id = 'zzT1')::text;
\o
select n, k, v from out order by n;
