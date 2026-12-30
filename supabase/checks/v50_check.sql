-- v50（出展までの予定）の確かめ。試験の行は最後に消す。手元の DB だけで流す
\o /dev/null
create temp table out(n serial, k text, v text); grant all on out to anon, authenticated; grant usage on sequence out_n_seq to anon, authenticated;
insert into public.members (email, name, role) values ('zz-admin@example.invalid','admin試験','admin'), ('zz-partner@example.invalid','partner試験','partner'), ('zz-s1@example.invalid','学生試験1','student');
insert into public.projects (id, client_name, stage) values ('zz50', '試験の会社', 'STEP1');
insert into public.students (id, login_no, auth_email) values ('zzs1','ZZ-9001','zz-s1@example.invalid'); insert into public.project_students (project_id, student_id) values ('zz50','zzs1');
create function pg_temp.try(name text, q text, want text) returns void language plpgsql as $$
declare n int; got text; begin
  begin execute q; get diagnostics n = row_count; got := case when n > 0 then '通った' else '0行' end;
  exception when insufficient_privilege or check_violation then got := '断られた'; end;
  insert into out(k, v) values (name, case when got = want then 'OK（' || got || '）' else 'NG（' || got || '）' end);
end $$;
grant execute on function pg_temp.try(text, text, text) to anon, authenticated;
set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
select pg_temp.try('SBC：目標を入れる', $q$insert into public.fair_roads(project_id, fair_name, apply_on, show_on) values ('zz50','見本展 2027','2027-11-06','2028-05-25')$q$, '通った');
select pg_temp.try('SBC：済んだ日を入れる', $q$update public.fair_roads set done = '{"survey":"2027-05-01"}', due = '{"price":"2027-08-20"}' where project_id = 'zz50'$q$, '通った');
select pg_temp.try('決まっていない項目は断る', $q$update public.fair_roads set done = '{"memo":"2027-05-01"}' where project_id = 'zz50'$q$, '断られた');
select pg_temp.try('日付でない値は断る', $q$update public.fair_roads set done = '{"survey":"田中さんに電話"}' where project_id = 'zz50'$q$, '断られた');
select pg_temp.try('空の値は断る', $q$update public.fair_roads set due = '{"survey":null}' where project_id = 'zz50'$q$, '断られた');
select pg_temp.try('目標があるのに日が無いのは断る', $q$update public.fair_roads set apply_on = null where project_id = 'zz50'$q$, '断られた');
select pg_temp.try('申込より前の出展は断る', $q$update public.fair_roads set show_on = '2027-01-01' where project_id = 'zz50'$q$, '断られた');
select pg_temp.try('目標をやめられる', $q$update public.fair_roads set fair_name = '' where project_id = 'zz50'$q$, '通った');
select pg_temp.try('SBC：消すことはできない', $q$delete from public.fair_roads where project_id = 'zz50'$q$, '断られた');
select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',false);
select pg_temp.try('日本エージェンシー：見える', $q$select 1 from public.fair_roads where project_id = 'zz50'$q$, '通った');
select pg_temp.try('日本エージェンシー：直せる', $q$update public.fair_roads set fair_name = '見本展 2027' where project_id = 'zz50'$q$, '通った');
select set_config('request.jwt.claims','{"email":"zz-s1@example.invalid"}',false);
select pg_temp.try('担当の学生：見えない', $q$select 1 from public.fair_roads$q$, '0行');
select pg_temp.try('担当の学生：直せない', $q$update public.fair_roads set fair_name = 'x'$q$, '0行');
select set_config('request.jwt.claims','{"email":"zz-wait@example.invalid"}',false);
select pg_temp.try('登録だけの人：見えない', $q$select 1 from public.fair_roads$q$, '0行');
reset role; set role anon; select set_config('request.jwt.claims','{}',false);
select pg_temp.try('ログインなし：断られる', $q$select 1 from public.fair_roads$q$, '断られた');
reset role;
delete from public.projects where id = 'zz50'; delete from public.students where id like 'zzs%'; delete from public.members where email like 'zz-%@example.invalid';
insert into out(k,v) select '片づけ（調査を消すと一緒に消える）', case when not exists (select 1 from public.fair_roads where project_id = 'zz50') then 'OK' else 'NG' end;
\o
select k || ' → ' || v as "v50" from out order by n;
