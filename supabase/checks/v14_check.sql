-- v14 の確かめ。試験用の行は最後に消す（録音・写真のファイルは作らない）
create temp table out(n serial, k text, v text); grant all on out to authenticated; grant usage on sequence out_n_seq to authenticated;
insert into public.members (email, name, org, role) values
  ('zz-a@students.crossborder.invalid','学生A試験','学生','student'),
  ('zz-b@students.crossborder.invalid','学生B試験','学生','student'),
  ('zz-p@example.invalid','partner試験','日本エージェンシー','partner'),
  ('zz-admin@example.invalid','admin試験','SandBoxConnections','admin');
insert into public.students (id, login_no, display_name, auth_email) values
  ('stZZA','ZZ-A','学生A試験','zz-a@students.crossborder.invalid'), ('stZZB','ZZ-B','学生B試験','zz-b@students.crossborder.invalid');
insert into public.projects (id, client_name) values ('pjZZ1','試験の企業1'), ('pjZZ2','試験の企業2');
insert into public.project_students values ('pjZZ1','stZZA'), ('pjZZ2','stZZB');
insert into public.student_deadlines (student_id, title, due_on) values ('stZZA','中間報告', current_date + 5);

set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
insert into out(k,v) select 'admin 標準の計画を写す', public.apply_plan_template('pjZZ1')::text;
insert into out(k,v) select 'admin 2回目は写さない', public.apply_plan_template('pjZZ1')::text;

select set_config('request.jwt.claims','{"email":"zz-a@students.crossborder.invalid"}',false);
insert into out(k,v) select 'A 課題の一覧', string_agg(seq || ':' || kind || '=' || status || case when is_current then '*' else '' end, ' ' order by seq) from public.student_tasks();
insert into public.learning_submissions (student_id, country, body) values ('stZZA','タイ','要点です');
insert into out(k,v) select 'A 要点を出したあと', string_agg(kind || '=' || status, ' ' order by seq) from public.student_tasks() where seq <= 2;

select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
update public.learning_submissions set status = '確認済み' where student_id = 'stZZA';

select set_config('request.jwt.claims','{"email":"zz-a@students.crossborder.invalid"}',false);
insert into out(k,v) select 'A 前提知識が確認されたあと', string_agg(kind || '=' || status || case when is_current then '*' else '' end, ' ' order by seq) from public.student_tasks() where seq <= 3;
insert into public.research_records (project_id, plan_item_id, student_id, kind, findings, quotes, created_by, source, status, photo_url)
  select 'pjZZ1', task_key, 'stZZA', '机上調査', '統計を確認。担当は x@y.jp 080-1111-2222', '', 'なりすまし', 'PASSAGE', '確認済み', 'https://evil' from public.student_tasks() where is_current;
insert into out(k,v) select 'A 記録（固定される欄・伏せ字）', source || ' / ' || created_by || ' / ' || status || ' / photo=' || photo_url || ' / ' || findings from public.research_records where student_id = 'stZZA';
insert into out(k,v) select 'A 記録の件数が課題に付く', record_count::text from public.student_tasks() where is_current;
do $$ begin insert into public.research_records (project_id, student_id, kind, findings) values ('pjZZ2','stZZA','机上調査','担当外'); insert into out(k,v) values ('A 担当外の企業に記録','入った（NG）'); exception when others then insert into out(k,v) values ('A 担当外の企業に記録','断られた'); end $$;
do $$ begin perform public.student_submit_task((select task_key from public.student_tasks() where seq = 4)); insert into out(k,v) values ('A 先の課題を提出','できた（NG）'); exception when others then insert into out(k,v) values ('A 先の課題を提出','断られた'); end $$;
insert into out(k,v) select 'A いまの課題を提出', public.student_submit_task((select task_key from public.student_tasks() where is_current));
insert into public.student_record_private (student_id, record_table, record_id, lat, lng, accuracy_m) select 'stZZA','research_records', id, 13.75, 100.5, 20 from public.research_records where student_id='stZZA';
insert into out(k,v) select 'A 位置を読めた件数', count(*)::text from public.student_record_private;
do $$ begin insert into public.student_record_private (student_id, record_table, record_id, audio_path) values ('stZZA','research_records','rrNOPE','stZZA/x.webm'); insert into out(k,v) values ('A 他の記録に位置を付ける','できた（NG）'); exception when others then insert into out(k,v) values ('A 他の記録に位置を付ける','断られた'); end $$;
insert into public.field_observations (student_id, project_id, product_name, captured_by) values ('stZZA','pjZZ1','見本の米菓','なりすまし');
insert into out(k,v) select 'A 写真の記録', captured_by || ' / ' || status from public.field_observations where student_id='stZZA';
do $$ begin update public.field_observations set status='確認済み' where student_id='stZZA'; insert into out(k,v) values ('A 写真の記録を直す', case when found then 'できた（NG）' else '0行' end); exception when others then insert into out(k,v) values ('A 写真の記録を直す','断られた'); end $$;
insert into out(k,v) select 'A 標準の計画を読めた件数', count(*)::text from public.research_plan_template;
insert into out(k,v) select 'A 進み具合の一覧（運営用）', count(*)::text from public.student_progress_summary();
insert into out(k,v) select 'A can_use_ocr', public.can_use_ocr()::text;

select set_config('request.jwt.claims','{"email":"zz-b@students.crossborder.invalid"}',false);
insert into out(k,v) select 'B が読めたAの記録', count(*)::text from public.research_records where student_id='stZZA';
insert into out(k,v) select 'B の課題（計画なし）', string_agg(kind || '=' || status, ' ' order by seq) from public.student_tasks();

select set_config('request.jwt.claims','{"email":"zz-p@example.invalid"}',false);
insert into out(k,v) select 'partner が読めたAの記録の本文', count(*)::text from public.research_records where student_id='stZZA';
insert into out(k,v) select 'partner 位置・録音', count(*)::text from public.student_record_private;
insert into out(k,v) select 'partner 学生の課題', count(*)::text from public.student_tasks('stZZA');
insert into out(k,v) select 'partner 進み具合', count(*)::text from public.student_progress_summary();
do $$ begin perform public.apply_plan_template('pjZZ2'); insert into out(k,v) values ('partner 標準の計画を写す','できた（NG）'); exception when others then insert into out(k,v) values ('partner 標準の計画を写す','断られた'); end $$;
insert into out(k,v) select 'partner can_use_ocr', public.can_use_ocr()::text;

select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
insert into out(k,v) select 'admin 位置', count(*)::text || '件 ' || max(lat)::text || ',' || max(lng)::text from public.student_record_private where student_id='stZZA';
insert into out(k,v) select 'admin 学生Aの課題', string_agg(kind || '=' || status || case when is_current then '*' else '' end, ' ' order by seq) from public.student_tasks('stZZA');
update public.student_task_progress set status='確認済み', reviewed_by='zz-admin', reviewed_at=now() where student_id='stZZA';
insert into out(k,v) select 'admin 確認したあと（次が開く）', string_agg(kind || '=' || status || case when is_current then '*' else '' end, ' ' order by seq) from public.student_tasks('stZZA');
insert into out(k,v) select 'admin 進み具合', string_agg(student_id || ' 済' || done || ' 残' || remaining || ' 締切まで' || coalesce(days_left::text,'-') || '日 遅れ=' || late::text, ' / ') from public.student_progress_summary() where student_id like 'stZZ%';
update public.research_records set status='確認済み' where student_id='stZZA';

select set_config('request.jwt.claims','{"email":"zz-a@students.crossborder.invalid"}',false);
do $$ begin update public.research_records set findings='あとから直す' where student_id='stZZA'; insert into out(k,v) values ('A 確認済みの記録を直す','できた（NG）'); exception when others then insert into out(k,v) values ('A 確認済みの記録を直す','断られた'); end $$;

reset role;
select set_config('request.jwt.claims','',false);
delete from public.student_record_private where student_id like 'stZZ%';
delete from public.student_task_progress where student_id like 'stZZ%';
delete from public.field_observations where student_id like 'stZZ%';
delete from public.research_records where project_id like 'pjZZ%';
delete from public.research_plan_items where project_id like 'pjZZ%';
delete from public.learning_submissions where student_id like 'stZZ%';
delete from public.projects where id like 'pjZZ%';
delete from public.students where id like 'stZZ%';
delete from public.members where email in ('zz-a@students.crossborder.invalid','zz-b@students.crossborder.invalid','zz-p@example.invalid','zz-admin@example.invalid');
insert into out(k,v) select '片付け：残った試験の行', ((select count(*) from public.members where email like 'zz-%') + (select count(*) from public.students where id like 'stZZ%') + (select count(*) from public.projects where id like 'pjZZ%') + (select count(*) from public.research_records where project_id like 'pjZZ%') + (select count(*) from public.field_observations where product_name = '見本の米菓'))::text;
select k || ' → ' || v as r from out order by n;
