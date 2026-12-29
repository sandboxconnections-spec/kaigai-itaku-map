-- v46（計画と経験・展示会）の確かめ。受け入れシートの権限が変わっていないかも見る。試験の行は最後に消す。手元の DB だけで流す
\o /dev/null
create temp table out(n serial, k text, v text); grant all on out to anon, authenticated; grant usage on sequence out_n_seq to anon, authenticated;
insert into public.members (email, name, role) values ('zz-admin@example.invalid','admin試験','admin'), ('zz-partner@example.invalid','partner試験','partner'), ('zz-s1@example.invalid','学生試験1','student');
insert into public.projects (id, client_name, stage) values ('zz42', '試験の会社', 'STEP1');
insert into public.students (id, login_no, auth_email) values ('zzs1','ZZ-9001','zz-s1@example.invalid'); insert into public.project_students (project_id, student_id) values ('zz42','zzs1');
create function pg_temp.try(name text, q text, want text) returns void language plpgsql as $$
declare n int; got text; begin
  begin execute q; get diagnostics n = row_count; got := case when n > 0 then '通った' else '0行' end;
  exception when insufficient_privilege or check_violation then got := '断られた'; end;
  insert into out(k, v) values (name, case when got = want then 'OK（' || got || '）' else 'NG（' || got || '）' end);
end $$;
grant execute on function pg_temp.try(text, text, text) to anon, authenticated;
set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
select pg_temp.try('SBC：シートを入れる', $q$insert into public.project_intake(project_id, aim, why, owner_state, owner_role, when_state, when_on) values ('zz42','見極め型','行くかを決めたい','いる','営業部 課長','判断する日','2027-10-01')$q$, '通った');
select pg_temp.try('SBC：計画と経験を入れる', $q$update public.project_intake set years = '3年', exp = 'はじめて', fair_wish = '見に行きたい', road = '{"fair":"2年目","deal":"3年目"}' where project_id = 'zz42'$q$, '通った');
select pg_temp.try('決まっていない年数は断る', $q$update public.project_intake set years = '10年' where project_id = 'zz42'$q$, '断られた');
select pg_temp.try('決まっていない段階は断る', $q$update public.project_intake set road = '{"memo":"090"}' where project_id = 'zz42'$q$, '断られた');
select pg_temp.try('段階の目安に自由な文は断る', $q$update public.project_intake set road = '{"fair":"来週"}' where project_id = 'zz42'$q$, '断られた');
select pg_temp.try('段階の目安が並び（配列）なら断る', $q$update public.project_intake set road = '[]' where project_id = 'zz42'$q$, '断られた');
select pg_temp.try('決まっていない目的は断る', $q$update public.project_intake set aim = 'なんでも' where project_id = 'zz42'$q$, '断られた');
select pg_temp.try('担当の欄にメールは断る', $q$update public.project_intake set owner_role = 'a@example.com' where project_id = 'zz42'$q$, '断られた');
select pg_temp.try('担当の欄に電話は断る', $q$update public.project_intake set owner_role = '営業 090-1234-5678' where project_id = 'zz42'$q$, '断られた');
select pg_temp.try('長すぎる文は断る', $q$update public.project_intake set why = repeat('あ', 301) where project_id = 'zz42'$q$, '断られた');
select pg_temp.try('SBC：消すことはできない', $q$delete from public.project_intake where project_id = 'zz42'$q$, '断られた');
select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',false);
select pg_temp.try('日本エージェンシー：見える', $q$select 1 from public.project_intake where project_id = 'zz42'$q$, '通った');
select pg_temp.try('日本エージェンシー：直せる', $q$update public.project_intake set meet_slot = '第3金曜 9時' where project_id = 'zz42'$q$, '通った');
select set_config('request.jwt.claims','{"email":"zz-s1@example.invalid"}',false);
select pg_temp.try('担当の学生：見えない', $q$select 1 from public.project_intake$q$, '0行');
select pg_temp.try('担当の学生：直せない', $q$update public.project_intake set why = 'x'$q$, '0行');
select set_config('request.jwt.claims','{"email":"zz-wait@example.invalid"}',false);
select pg_temp.try('登録だけの人：見えない', $q$select 1 from public.project_intake$q$, '0行');
reset role; set role anon; select set_config('request.jwt.claims','{}',false);
select pg_temp.try('ログインなし：断られる', $q$select 1 from public.project_intake$q$, '断られた');
reset role;
delete from public.projects where id = 'zz42'; delete from public.students where id like 'zzs%'; delete from public.members where email like 'zz-%@example.invalid';
insert into out(k,v) select '片づけ（調査を消すと一緒に消える）', case when not exists (select 1 from public.project_intake where project_id = 'zz42') then 'OK' else 'NG' end;
insert into out(k,v) select '展示会が9件', case when (select count(*) from public.fairs where id like 'm\_%') = 9 then 'OK' else 'NG' end;
\o
select k || ' → ' || v as "v46" from out order by n;
