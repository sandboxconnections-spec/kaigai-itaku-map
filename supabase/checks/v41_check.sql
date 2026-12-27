-- v41（重なっている課題をまとめる）の確かめ。手元の DB だけで流す（最後に全部を元に戻す）
\o /dev/null
begin;
create temp table out(n serial, k text, v text); grant all on out to anon, authenticated; grant usage on sequence out_n_seq to anon, authenticated;
insert into public.members (email, name, role) values ('zz-admin@example.invalid','admin試験','admin'), ('zz-partner@example.invalid','partner試験','partner');
insert into public.projects (id, client_name) values ('zzp1','試験の会社'), ('zzp2','別の会社');
insert into public.students (id, login_no, display_name, auth_email) values ('zzs1','9900001','学生甲','zz1@example.invalid'), ('zzs2','9900002','学生乙','zz2@example.invalid'), ('zzs3','9900003','学生丙','zz3@example.invalid');
insert into public.project_students (project_id, student_id) values ('zzp1','zzs1'), ('zzp1','zzs2'), ('zzp1','zzs3');
insert into public.report_items (id, name) values ('zzri1','項目1'), ('zzri2','項目2');
insert into public.research_plan_items (id, project_id, step, kind, target, topic, goal, sort, report_item_id) values
  ('zzk','zzp1',1,'机上調査','','国の概況',1,1,'zzri1'), ('zzd1','zzp1',1,'机上調査','','市場の大きさ・規制',3,2,'zzri2'), ('zzd2','zzp1',1,'机上調査','','市場の数字',2,3,null),
  ('zzx','zzp1',3,'店頭調査','','棚',5,4,null), ('zzo','zzp2',1,'机上調査','','国の概況',1,1,null);
insert into public.research_records (id, project_id, plan_item_id, kind, findings, status, student_id, report_item_id) values
  ('zzr1','zzp1','zzd1','机上調査','あ','確認済み','zzs1',null), ('zzr2','zzp1','zzd2','机上調査','い','未確認','zzs1',null), ('zzr3','zzp1','zzk','机上調査','う','未確認','zzs1',null), ('zzr4','zzp1','zzx','店頭調査','え','未確認','zzs1',null), ('zzr5','zzp1','zzd1','机上調査','お','差し戻し','zzs2','zzri1');
insert into public.field_observations (id, product_name, project_id, plan_item_id, student_id) values ('zzf1','試験の品','zzp1','zzd1','zzs1');
insert into public.task_assignments (id, project_id, plan_item_id, student_id, title, due_on) values ('zza1','zzp1','zzd1','zzs1','課題1','2027-01-10'), ('zza3','zzp1','zzd1','zzs3','課題3','2027-01-10');
delete from public.project_students where student_id = 'zzs3';   -- 担当から外れた学生に出した課題
insert into public.student_task_progress (student_id, task_key, status, submitted_at) values ('zzs1','zzd1','確認済み','2026-12-01'), ('zzs1','zzd2','提出済み','2026-12-02'), ('zzs2','zzd1','提出済み','2026-12-03'), ('zzs2','zzk','差し戻し','2026-12-04');
create temp table snap as select 'plan' as t, to_jsonb(i) - 'updated_at' as j from public.research_plan_items i where id like 'zz%'
  union all select 'rec', jsonb_build_object('id', id, 'p', plan_item_id, 'i', report_item_id, 's', status, 'f', findings) from public.research_records where id like 'zz%'
  union all select 'obs', jsonb_build_object('id', id, 'p', plan_item_id) from public.field_observations where id like 'zz%'
  union all select 'as', to_jsonb(a) from public.task_assignments a where id like 'zz%' union all select 'pr', to_jsonb(s) from public.student_task_progress s where task_key like 'zz%';
create function pg_temp.try(name text, q text, want text) returns void language plpgsql as $$
declare n int; got text; begin
  begin execute q; get diagnostics n = row_count; got := case when n > 0 then '通った' else '0行' end;
  exception when insufficient_privilege or check_violation or unique_violation or foreign_key_violation then got := '断られた'; end;
  insert into out(k, v) values (name, case when got = want then 'OK（' || got || '）' else 'NG（' || got || '）' end);
end $$;
create function pg_temp.is(name text, ok boolean) returns void language sql as $$ insert into out(k, v) values (name, case when ok then 'OK' else 'NG' end) $$;
grant execute on function pg_temp.try(text, text, text), pg_temp.is(text, boolean) to anon, authenticated;

set local role anon;
select pg_temp.try('ログインなし：まとめられない', $q$select public.merge_plan_items('zzk', array['zzd1'], 3)$q$, '断られた');
select pg_temp.try('ログインなし：まとめた記録を読めない', $q$select 1 from public.plan_merges$q$, '断られた');
set local role authenticated;
select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',true);
select pg_temp.try('partner：まとめられない', $q$select public.merge_plan_items('zzk', array['zzd1'], 3)$q$, '断られた');
select pg_temp.try('partner：戻せない', $q$select public.undo_plan_merge(1)$q$, '断られた');
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',true);
select pg_temp.try('種類がちがう課題は断る', $q$select public.merge_plan_items('zzk', array['zzx'], 3)$q$, '断られた');
select pg_temp.try('ほかの企業の課題は断る', $q$select public.merge_plan_items('zzk', array['zzo'], 3)$q$, '断られた');
select pg_temp.try('1つでも合わなければ全部断る', $q$select public.merge_plan_items('zzk', array['zzd1','zzx'], 3)$q$, '断られた');
select pg_temp.try('残す課題を、まとめる側に入れたら断る', $q$select public.merge_plan_items('zzk', array['zzk','zzd1'], 3)$q$, '断られた');
select pg_temp.try('無い課題は断る', $q$select public.merge_plan_items('zzk', array['zznone'], 3)$q$, '断られた');
select pg_temp.try('まとめる課題が空なら断る', $q$select public.merge_plan_items('zzk', array[]::text[], 3)$q$, '断られた');
select pg_temp.try('目標がマイナスなら断る', $q$select public.merge_plan_items('zzk', array['zzd1'], -1)$q$, '断られた');
select pg_temp.try('まとめた記録は、直接は書けない', $q$insert into public.plan_merges (project_id, keep_id, keep_before, keep_goal, dropped) values ('zzp1','a','{}',1,'[]')$q$, '断られた');
reset role;
select pg_temp.is('断られたあと、何も変わっていない', (select count(*) = 5 from public.research_plan_items where id like 'zz%') and (select plan_item_id from public.research_records where id = 'zzr1') = 'zzd1');

set local role authenticated;
select pg_temp.try('まとめる（2つを1つへ）', $q$select public.merge_plan_items('zzk', array['zzd1','zzd2','zzd1'], 3)$q$, '通った');
reset role;
select pg_temp.is('消すほうの行が消え、残すほうと、ほかの行は残る', (select string_agg(id, ',' order by id) from public.research_plan_items where id like 'zz%') = 'zzk,zzo,zzx');
select pg_temp.is('目標は入れた数（足し算しない）', (select goal from public.research_plan_items where id = 'zzk') = 3);
select pg_temp.is('記録4件が残すほうに付く。店頭の記録はそのまま', (select count(*) from public.research_records where plan_item_id = 'zzk') = 4 and (select plan_item_id from public.research_records where id = 'zzr4') = 'zzx');
select pg_temp.is('記録の確認の状況と中身は変わらない', not exists (select 1 from snap join public.research_records r on r.id = j ->> 'id' where t = 'rec' and (r.status <> j ->> 's' or r.findings <> j ->> 'f')));
select pg_temp.is('別の項目の材料だった記録は、その項目が残る', (select report_item_id from public.research_records where id = 'zzr1') = 'zzri2' and (select report_item_id from public.research_records where id = 'zzr2') is null and (select report_item_id from public.research_records where id = 'zzr5') = 'zzri1');
select pg_temp.is('写真の記録も移る', (select plan_item_id from public.field_observations where id = 'zzf1') = 'zzk');
select pg_temp.is('学生に出した課題は消えず、移る（担当から外れた学生の分も）', (select count(*) from public.task_assignments where plan_item_id = 'zzk') = 2);
select pg_temp.is('提出の状況：無い学生には、いちばん進んだものを引き継ぐ', (select status from public.student_task_progress where student_id = 'zzs1' and task_key = 'zzk') = '確認済み');
select pg_temp.is('提出の状況：もうある学生のものは変えない', (select status from public.student_task_progress where student_id = 'zzs2' and task_key = 'zzk') = '差し戻し');
select pg_temp.is('消した課題の提出の状況は残らない', not exists (select 1 from public.student_task_progress where task_key in ('zzd1','zzd2')));

set local role authenticated;
select pg_temp.is('admin：まとめた記録を読める', (select count(*) = 1 and bool_and(made_by = 'zz-admin@example.invalid') from public.plan_merges where project_id = 'zzp1'));
select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',true);
select pg_temp.is('partner：まとめた記録は見えない', (select count(*) = 0 from public.plan_merges));
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',true);
select pg_temp.try('元に戻す', $q$select public.undo_plan_merge((select max(id) from public.plan_merges where project_id = 'zzp1'))$q$, '通った');
reset role;
create temp view now_ as select 'plan' as t, to_jsonb(i) - 'updated_at' as j from public.research_plan_items i where id like 'zz%'
  union all select 'rec', jsonb_build_object('id', id, 'p', plan_item_id, 'i', report_item_id, 's', status, 'f', findings) from public.research_records where id like 'zz%'
  union all select 'obs', jsonb_build_object('id', id, 'p', plan_item_id) from public.field_observations where id like 'zz%'
  union all select 'as', to_jsonb(a) from public.task_assignments a where id like 'zz%' union all select 'pr', to_jsonb(s) from public.student_task_progress s where task_key like 'zz%';
select pg_temp.is('戻すと、まとめる前とまったく同じになる', not exists (select * from snap except all select * from now_) and not exists (select * from now_ except all select * from snap));
set local role authenticated;
select pg_temp.try('同じものを2回は戻せない', $q$select public.undo_plan_merge((select max(id) from public.plan_merges where project_id = 'zzp1'))$q$, '断られた');

-- まとめたあとに直したものは、戻すときに上書きしない
select public.merge_plan_items('zzk', array['zzd1','zzd2'], 3);
reset role;
update public.research_records set plan_item_id = 'zzx' where id = 'zzr1'; update public.research_plan_items set goal = 7 where id = 'zzk';
update public.student_task_progress set status = '差し戻し' where student_id = 'zzs1' and task_key = 'zzk';
set local role authenticated;
select public.undo_plan_merge((select max(id) from public.plan_merges where project_id = 'zzp1'));
reset role;
select pg_temp.is('あとで付け替えた記録・直した目標・進んだ提出は、そのまま', (select plan_item_id from public.research_records where id = 'zzr1') = 'zzx' and (select goal from public.research_plan_items where id = 'zzk') = 7 and (select status from public.student_task_progress where student_id = 'zzs1' and task_key = 'zzk') = '差し戻し' and (select plan_item_id from public.research_records where id = 'zzr2') = 'zzd2');
-- 残した課題を、さらにまとめたとき
set local role authenticated;
select public.merge_plan_items('zzd2', array['zzd1'], 3); select public.merge_plan_items('zzk', array['zzd2'], 3);
select pg_temp.try('先に前のほうは戻せない（残した課題がもう無い）', $q$select public.undo_plan_merge((select max(id) - 1 from public.plan_merges where project_id = 'zzp1'))$q$, '断られた');
select pg_temp.try('あとのほうから順なら戻せる', $q$select public.undo_plan_merge((select max(id) from public.plan_merges where project_id = 'zzp1'))$q$, '通った');
select pg_temp.try('続けて前のほうも戻せる', $q$select public.undo_plan_merge((select max(id) - 1 from public.plan_merges where project_id = 'zzp1'))$q$, '通った');
reset role;
select pg_temp.is('課題が4つに戻る', (select count(*) from public.research_plan_items where project_id = 'zzp1') = 4);
select pg_temp.try('担当でない学生に新しく課題を出すのは、今までどおり断る', $q$do $d$ begin insert into public.task_assignments (project_id, plan_item_id, student_id, title, due_on) values ('zzp1','zzk','zzs3','x','2027-01-10'); exception when raise_exception then raise check_violation; end $d$$q$, '断られた');
\o
select k || '：' || v from out order by n;
select count(*) filter (where v like 'OK%') || ' OK / ' || count(*) filter (where v not like 'OK%') || ' NG' from out;
rollback;
