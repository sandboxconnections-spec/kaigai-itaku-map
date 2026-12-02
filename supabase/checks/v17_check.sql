-- v17 の確かめ（写真の確認の欄・課題の順番・資料・見本の写真）。試験用の行は最後に消す
create temp table out(n serial, k text, v text); grant all on out to authenticated; grant usage on sequence out_n_seq to authenticated;
insert into public.members (email, name, org, role) values
  ('zz-a@students.crossborder.invalid','学生A試験','学生','student'),
  ('zz-admin@example.invalid','admin試験','SandBoxConnections','admin');
insert into public.students (id, login_no, display_name, auth_email) values ('stZZA','ZZ-A','学生A試験','zz-a@students.crossborder.invalid');
insert into public.projects (id, client_name) values ('pjZZ1','試験の企業1'), ('pjZZ2','試験の企業2');
insert into public.project_students values ('pjZZ1','stZZA');
insert into out(k,v) select '標準の調査計画の順', string_agg(kind || coalesce('（' || nullif(target, '') || '）', '') || '=' || sort, ' ' order by sort) from public.research_plan_template;

set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
insert into out(k,v) select 'admin 標準の計画を写す', public.apply_plan_template('pjZZ1')::text;
select set_config('request.jwt.claims','{"email":"zz-a@students.crossborder.invalid"}',false);
insert into out(k,v) select 'A 課題の順番（写した計画）', string_agg(seq || ':' || kind || coalesce('（' || nullif(target, '') || '）', ''), ' ' order by seq) from public.student_tasks();

-- 「順」を変えると課題の順番が変わる（店頭調査を最後に）
reset role;
update public.research_plan_items set sort = 99 where project_id = 'pjZZ1' and kind = '店頭調査';
set role authenticated;
insert into out(k,v) select 'A 順を変えたあと（店頭調査=99）', string_agg(seq || ':' || kind || coalesce('（' || nullif(target, '') || '）', ''), ' ' order by seq) from public.student_tasks();

-- 現地の写真：学生が「確認済み」で入れても未確認になる／学生は直せない
insert into public.field_observations (student_id, project_id, product_name, review_status, review_note, reviewed_by) values ('stZZA','pjZZ1','見本の米菓','確認済み','なりすまし','zz');
insert into out(k,v) select 'A 写真を入れる（確認の欄）', review_status || ' / note=' || review_note || ' / by=' || reviewed_by from public.field_observations where student_id = 'stZZA';
do $$ declare n int; begin update public.field_observations set review_status = '確認済み' where student_id = 'stZZA'; get diagnostics n = row_count;
  insert into out(k,v) values ('A 写真の確認を自分で変える', case when n = 0 then '0行（変えられない）' else n || '行変わった（NG）' end);
exception when others then insert into out(k,v) values ('A 写真の確認を自分で変える','断られた'); end $$;
insert into out(k,v) select 'A 変えようとしたあとの確認の欄', review_status from public.field_observations where student_id = 'stZZA';

-- 資料・見本の写真（机上調査）：調査記録として入り、写真は運営だけの場所へ
insert into public.research_records (project_id, plan_item_id, student_id, kind, findings)
  select 'pjZZ1', task_key, 'stZZA', '机上調査', E'【資料・見本の写真】\nジェトロの資料のスクリーンショット' from public.student_tasks() where kind = '机上調査' limit 1;
insert into public.student_record_private (student_id, record_table, record_id, photo_paths)
  select 'stZZA', 'research_records', id, array['stZZA/photos/zz.jpg'] from public.research_records where student_id = 'stZZA';
insert into out(k,v) select 'A 資料・見本の写真（記録）', kind || ' / ' || status || ' / 課題に付く=' || (plan_item_id is not null)::text from public.research_records where student_id = 'stZZA';
insert into out(k,v) select 'A 机上調査の記録の件数', record_count::text from public.student_tasks() where kind = '机上調査';

-- 運営：写真を確認・差し戻す
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
update public.field_observations set review_status = '差し戻し', review_note = '値札が読めない', reviewed_by = 'zz-admin@example.invalid', reviewed_at = now() where student_id = 'stZZA';
insert into out(k,v) select 'admin 写真を差し戻す', review_status || ' / ' || review_note from public.field_observations where student_id = 'stZZA';
insert into out(k,v) select 'admin 写真の場所を読める', array_to_string(photo_paths, ',') from public.student_record_private where student_id = 'stZZA';
select set_config('request.jwt.claims','{"email":"zz-a@students.crossborder.invalid"}',false);
insert into out(k,v) select 'A 差し戻しが見える', review_status || ' / ' || review_note from public.field_observations where student_id = 'stZZA';

reset role;
select set_config('request.jwt.claims','',false);
delete from public.student_record_private where student_id like 'stZZ%';
delete from public.student_task_progress where student_id like 'stZZ%';
delete from public.field_observations where student_id like 'stZZ%';
delete from public.research_records where project_id like 'pjZZ%';
delete from public.research_plan_items where project_id like 'pjZZ%';
delete from public.projects where id like 'pjZZ%';
delete from public.students where id like 'stZZ%';
delete from public.members where email in ('zz-a@students.crossborder.invalid','zz-admin@example.invalid');
insert into out(k,v) select '片付け', (select count(*) from public.students where id like 'stZZ%')::text;
select k || ' → ' || v as r from out order by n;
