-- v39（成果の目標）の確かめ。試験の行は最後に消す。手元の DB だけで流す
\o /dev/null
create temp table out(n serial, k text, v text); grant all on out to anon, authenticated; grant usage on sequence out_n_seq to anon, authenticated;
insert into public.members (email, name, role) values ('zz-admin@example.invalid','admin試験','admin'), ('zz-partner@example.invalid','partner試験','partner'), ('zz-s1@example.invalid','学生試験1','student'), ('zz-s2@example.invalid','学生試験2','student');
insert into public.projects (id, client_name, stage) values ('zz39', '試験の会社', 'STEP2');
insert into public.students (id, login_no, auth_email) values ('zzs1','ZZ-9001','zz-s1@example.invalid'), ('zzs2','ZZ-9002','zz-s2@example.invalid');
insert into public.project_students (project_id, student_id) values ('zz39','zzs1');
create function pg_temp.try(name text, q text, want text) returns void language plpgsql as $$
declare n int; got text; begin
  begin execute q; get diagnostics n = row_count; got := case when n > 0 then '通った' else '0行' end;
  exception when insufficient_privilege or check_violation then got := '断られた'; end;
  insert into out(k, v) values (name, case when got = want then 'OK（' || got || '）' else 'NG（' || got || '）' end);
end $$;
grant execute on function pg_temp.try(text, text, text) to anon, authenticated;

set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
select pg_temp.try('SBC：目標を入れる', $q$insert into public.project_goals(project_id, decide, kgi, kgi_target, kpis) values ('zz39','いくらで出すか','取引先を2社',2,'[{"id":"resp_n","target":30},{"id":"buy_rate","target":50}]')$q$, '通った');
insert into out(k,v) select '線を決めた時刻が DB で入る', case when lines_set_at > now() - interval '1 minute' then 'OK' else 'NG' end from public.project_goals where project_id = 'zz39';
create temp table t1 as select lines_set_at a from public.project_goals where project_id = 'zz39';
select pg_sleep(0.02);
select pg_temp.try('人数の目標だけ直す', $q$update public.project_goals set kpis = '[{"id":"resp_n","target":40},{"id":"buy_rate","target":50}]' where project_id = 'zz39'$q$, '通った');
insert into out(k,v) select '人数の目標を直しても、線の時刻は動かない', case when g.lines_set_at = t1.a then 'OK' else 'NG' end from public.project_goals g, t1 where project_id = 'zz39';
select pg_temp.try('画面から線の時刻は送れない（通るが使わない）', $q$update public.project_goals set lines_set_at = '2020-01-01' where project_id = 'zz39'$q$, '通った');
insert into out(k,v) select '送った時刻は使われない', case when g.lines_set_at = t1.a then 'OK' else 'NG' end from public.project_goals g, t1 where project_id = 'zz39';
select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',false);
select pg_temp.try('日本エージェンシー：線を直せる', $q$update public.project_goals set kpis = '[{"id":"resp_n","target":40},{"id":"buy_rate","target":60}]' where project_id = 'zz39'$q$, '通った');
insert into out(k,v) select '線を直すと時刻が動く', case when g.lines_set_at > t1.a then 'OK' else 'NG' end from public.project_goals g, t1 where project_id = 'zz39';
select pg_temp.try('連絡先が入った文は断る', $q$update public.project_goals set decide = 'taro@example.com に聞く' where project_id = 'zz39'$q$, '断られた');
select pg_temp.try('自由な KPI の名前の連絡先も断る', $q$update public.project_goals set kpis = '[{"label":"taro@example.com","target":1}]' where project_id = 'zz39'$q$, '断られた');
select pg_temp.try('目標の数字がない KPI は断る', $q$update public.project_goals set kpis = '[{"id":"buy_rate"}]' where project_id = 'zz39'$q$, '断られた');
select pg_temp.try('マイナスは断る', $q$update public.project_goals set kpis = '[{"id":"buy_rate","target":-1}]' where project_id = 'zz39'$q$, '断られた');
select pg_temp.try('形の違うものは断る', $q$update public.project_goals set kpis = '{"a":1}' where project_id = 'zz39'$q$, '断られた');
select pg_temp.try('消すことはできない', $q$delete from public.project_goals where project_id = 'zz39'$q$, '断られた');
select set_config('request.jwt.claims','{"email":"zz-s1@example.invalid"}',false);
select pg_temp.try('学生：表は見えない', $q$select 1 from public.project_goals$q$, '0行');
select pg_temp.try('学生：書けない', $q$insert into public.project_goals(project_id) values ('zz39')$q$, '断られた');
select pg_temp.try('担当の学生：決めることの文だけ返る', $q$select 1 from public.my_research_purpose() where decide = 'いくらで出すか'$q$, '通った');
select set_config('request.jwt.claims','{"email":"zz-s2@example.invalid"}',false);
select pg_temp.try('担当でない学生：何も返らない', $q$select 1 from public.my_research_purpose()$q$, '0行');
select set_config('request.jwt.claims','{"email":"zz-wait@example.invalid"}',false);
select pg_temp.try('登録だけの人：見えない', $q$select 1 from public.project_goals$q$, '0行');
reset role; set role anon; select set_config('request.jwt.claims','{}',false);
select pg_temp.try('ログインなし：表は断られる', $q$select 1 from public.project_goals$q$, '断られた');
select pg_temp.try('ログインなし：関数も断られる', $q$select 1 from public.my_research_purpose()$q$, '断られた');
reset role;
delete from public.projects where id = 'zz39'; delete from public.students where id like 'zzs%'; delete from public.members where email like 'zz-%@example.invalid';
insert into out(k,v) select '片づけ（調査を消すと一緒に消える）', case when not exists (select 1 from public.project_goals where project_id = 'zz39') then 'OK' else 'NG' end;
\o
select k || ' → ' || v as "v39" from out order by n;
