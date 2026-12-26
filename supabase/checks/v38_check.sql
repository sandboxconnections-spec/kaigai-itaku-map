-- v38（月1回の共有・納品前の確認）の確かめ。試験の行は最後に消す。手元の DB だけで流す
\o /dev/null
create temp table out(n serial, k text, v text); grant all on out to anon, authenticated; grant usage on sequence out_n_seq to anon, authenticated;
insert into public.members (email, name, role) values ('zz-admin@example.invalid','admin試験','admin'), ('zz-partner@example.invalid','partner試験','partner'), ('zz-student@example.invalid','学生試験','student'), ('zz-stop@example.invalid','止めた人の試験','partner');
update public.members set active = false where email = 'zz-stop@example.invalid';   -- 登録だけの人は members に行が無い
insert into public.projects (id, client_name, stage) values ('zz38', '試験の会社', 'STEP5');
create function pg_temp.try(name text, q text, want text) returns void language plpgsql as $$
declare n int; got text; begin
  begin execute q; get diagnostics n = row_count; got := case when n > 0 then '通った' else '0行' end;
  exception when insufficient_privilege or check_violation then got := '断られた'; end;
  insert into out(k, v) values (name, case when got = want then 'OK（' || got || '）' else 'NG（' || got || '）' end);
end $$;
grant execute on function pg_temp.try(text, text, text) to anon, authenticated;

set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
select pg_temp.try('SBC：自分の欄を付ける', $q$insert into public.delivery_checks(project_id, side, items) values ('zz38','SandBoxConnections','{answer,issue}')$q$, '通った');
select pg_temp.try('SBC：日本エージェンシーの欄は付けられない', $q$insert into public.delivery_checks(project_id, side, items) values ('zz38','日本エージェンシー','{answer}')$q$, '断られた');
select pg_temp.try('決めた項目のほかは入らない', $q$update public.delivery_checks set items = '{answer,zzz}' where project_id = 'zz38'$q$, '断られた');
select pg_temp.try('SBC：月のメモを書く', $q$insert into public.month_notes(project_id, month, issues) values ('zz38','2026-12','値段が高い')$q$, '通った');
select pg_temp.try('月の形が違えば断る', $q$insert into public.month_notes(project_id, month) values ('zz38','2026-13')$q$, '断られた');
select pg_temp.try('連絡先が入ったメモは断る', $q$update public.month_notes set decided = 'taro@example.com へ' where project_id = 'zz38'$q$, '断られた');
select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',false);
select pg_temp.try('日本エージェンシー：自分の欄を付ける', $q$insert into public.delivery_checks(project_id, side, items) values ('zz38','日本エージェンシー','{answer,issue,source,terms,private}')$q$, '通った');
select pg_temp.try('日本エージェンシー：SBC の欄は直せない', $q$update public.delivery_checks set items = '{}' where project_id = 'zz38' and side = 'SandBoxConnections'$q$, '0行');
select pg_temp.try('日本エージェンシー：自分の行を SBC の行に変えられない', $q$update public.delivery_checks set side = 'SandBoxConnections' where project_id = 'zz38' and side = '日本エージェンシー'$q$, '断られた');
select pg_temp.try('日本エージェンシー：両方の欄が見える', $q$select 1 from public.delivery_checks where project_id = 'zz38' having count(*) = 2$q$, '通った');
select pg_temp.try('日本エージェンシー：月のメモを直せる', $q$update public.month_notes set decided = 'もう1店聞く' where project_id = 'zz38'$q$, '通った');
select pg_temp.try('消すことはできない', $q$delete from public.month_notes where project_id = 'zz38'$q$, '断られた');
select pg_temp.try('古い時刻では上書きしない（同時に直したとき）', $q$update public.month_notes set issues = 'x' where project_id = 'zz38' and updated_at = '2026-01-01'$q$, '0行');
select pg_temp.try('時刻は DB が入れる', $q$update public.month_notes set updated_at = '2020-01-01' where project_id = 'zz38'$q$, '通った');
insert into out(k,v) select '時刻は今になっている', case when updated_at > now() - interval '1 minute' then 'OK' else 'NG' end from public.month_notes where project_id = 'zz38';
select set_config('request.jwt.claims','{"email":"zz-student@example.invalid"}',false);
select pg_temp.try('学生：月のメモは見えない', $q$select 1 from public.month_notes$q$, '0行');
select pg_temp.try('学生：確認は見えない', $q$select 1 from public.delivery_checks$q$, '0行');
select pg_temp.try('学生：書けない', $q$insert into public.month_notes(project_id, month) values ('zz38','2026-11')$q$, '断られた');
select set_config('request.jwt.claims','{"email":"zz-wait@example.invalid"}',false);
select pg_temp.try('登録だけの人：書けない', $q$insert into public.delivery_checks(project_id, side) values ('zz38','日本エージェンシー')$q$, '断られた');
select pg_temp.try('登録だけの人：見えない', $q$select 1 from public.delivery_checks$q$, '0行');
select set_config('request.jwt.claims','{"email":"zz-stop@example.invalid"}',false);
select pg_temp.try('利用を止めた人：見えない', $q$select 1 from public.month_notes$q$, '0行');
reset role; set role anon; select set_config('request.jwt.claims','{}',false);
select pg_temp.try('ログインなし：断られる', $q$select 1 from public.month_notes$q$, '断られた');
reset role;
delete from public.projects where id = 'zz38'; delete from public.members where email like 'zz-%@example.invalid';
insert into out(k,v) select '片づけ（調査を消すと一緒に消える）', case when (select count(*) from public.month_notes where project_id = 'zz38') + (select count(*) from public.delivery_checks where project_id = 'zz38') = 0 then 'OK' else 'NG' end;
\o
select k || ' → ' || v as "v38" from out order by n;
