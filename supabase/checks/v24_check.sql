-- v24 の確かめ（わたしの活動・振り返り）。試験用の行は最後に消す
create temp table out(n serial, k text, v text); grant all on out to authenticated; grant usage on sequence out_n_seq to authenticated;
insert into public.members (email, name, org, role) values ('zz-a@students.crossborder.invalid','学生A試験','学生','student'), ('zz-b@students.crossborder.invalid','学生B試験','学生','student'), ('zz-admin@example.invalid','admin試験','SandBoxConnections','admin');
insert into public.students (id, login_no, display_name, auth_email, timezone) values ('stZZA','ZZ-A','学生A試験','zz-a@students.crossborder.invalid','Asia/Bangkok'), ('stZZB','ZZ-B','学生B試験','zz-b@students.crossborder.invalid','Asia/Bangkok');
insert into public.projects (id, client_name, product_name, country, city, industry) values ('pjZZ1','試験の企業1（社名）','試験の商品X','タイ','バンコク','食品（調味料）'), ('pjZZ2','試験の企業2（社名）','','タイ','チェンマイ','');
insert into public.project_students values ('pjZZ1','stZZA'), ('pjZZ2','stZZA'), ('pjZZ1','stZZB');
insert into public.research_plan_items (id, project_id, kind, topic, goal) values ('rpZZ1','pjZZ1','店頭調査','値札',3), ('rpZZ2','pjZZ1','インタビュー','試験の企業1（社名）の試験の商品Xを使う場面',3);
insert into public.task_assignments (id, project_id, plan_item_id, student_id, title, due_on) values ('taZZ1','pjZZ1','rpZZ1','stZZA','試験の企業1（社名）向けの値札', current_date + 3), ('taZZ2','pjZZ1','rpZZ2','stZZA','声', current_date - 1);
insert into public.research_records (project_id, plan_item_id, student_id, kind, findings, status) values
  ('pjZZ1','rpZZ2','stZZA','インタビュー','分かったこと（中身）','確認済み'), ('pjZZ1',null,'stZZA','インタビュー','x','未確認'), ('pjZZ1',null,'stZZA','机上調査','x','差し戻し'), ('pjZZ1',null,'stZZB','店頭調査','Bの記録','確認済み');
insert into public.field_observations (project_id, plan_item_id, student_id, product_name, price, store, review_status) values ('pjZZ1','rpZZ1','stZZA','値札1',100,'試験マートA','確認済み'), ('pjZZ1','rpZZ1','stZZA','値札2',120,'試験マートB','未確認');
insert into public.daily_reports (student_id, report_date, body, is_off) values ('stZZA', current_date, '報告', false), ('stZZA', current_date - 1, '休み', true);

set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-a@students.crossborder.invalid"}',false);
insert into out(k,v) select '学生A 国・都市・業種・企業数', (j->'countries')::text || (j->'cities')::text || (j->'industries')::text || '・' || (j->>'companies') || '社' from (select public.my_activity() j) x;
insert into out(k,v) select '学生A 記録（差し戻しは数えない）', (j->'records')::text from (select public.my_activity() j) x;
insert into out(k,v) select '学生A 写真・店・報告・活動日', (j->'photos')::text || '・' || (j->>'stores') || '店・報告' || (j->>'reports') || '・活動' || (j->>'active_days') || '日' from (select public.my_activity() j) x;
insert into out(k,v) select '学生A 課題（期限内）', (j->'assignments')::text from (select public.my_activity() j) x;
insert into out(k,v) select '学生A 出さない言葉（社名・中身・Bの記録）', case when j::text ~ '(社名|分かったこと|Bの記録|試験マート)' then '出ている（NG）' else '出ていない' end from (select public.my_activity() j) x;
insert into out(k,v) select '学生A 活動の記録（行）', jsonb_array_length(j->'records') || '記録・' || jsonb_array_length(j->'photos') || '日の写真・' || jsonb_array_length(j->'assignments') || '課題・報告' || jsonb_array_length(j->'report_days') || '日' from (select public.my_activity_log() j) x;
insert into out(k,v) select '学生A 記録のテーマ・相手・業種', (j->'records'->0->>'theme') || '・' || (j->'records'->0->>'respondent') || '・' || (j->'records'->0->>'industry') from (select public.my_activity_log() j) x;
insert into out(k,v) select '学生A 課題の名前（企業名は置きかえ）', (select string_agg((t->>'title') || '（期限内=' || (t->>'on_time') || '）', ' ／ ' order by t->>'title') from jsonb_array_elements(j->'assignments') t) from (select public.my_activity_log() j) x;
insert into out(k,v) select '学生A 記録に出さない言葉（社名・商品名・中身・店名・Bの記録）', case when j::text ~ '(社名|試験の商品X|分かったこと|試験マート|Bの記録)' then '出ている（NG）' else '出ていない' end from (select public.my_activity_log() j) x;
insert into out(k,v) select '学生A 振り返りを保存（メールは伏せる）', public.save_my_reflection('バンコクで調査', '目標 a@b.co', '行動', '結果')::text;
insert into out(k,v) select '学生A 振り返りを読む', situation || '・' || task from public.my_reflection();
do $$ begin perform count(*) from public.student_reflections; insert into out(k,v) values ('学生A 表を直接読む','読めた（NG）');
exception when others then insert into out(k,v) values ('学生A 表を直接読む','断られた'); end $$;
do $$ begin perform public.save_my_reflection(repeat('あ', 500), '', '', ''); insert into out(k,v) values ('学生A 長すぎる','入った（NG）');
exception when others then insert into out(k,v) values ('学生A 長すぎる','断られた'); end $$;
select set_config('request.jwt.claims','{"email":"zz-b@students.crossborder.invalid"}',false);
insert into out(k,v) select '学生B Aの振り返り', coalesce((select situation from public.my_reflection()), '（なし）');
insert into out(k,v) select '学生B 自分の記録', (j->'records')::text from (select public.my_activity() j) x;
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
insert into out(k,v) select 'admin 学生の振り返り', coalesce((select situation from public.my_reflection()), '（なし）') || '・my_activity=' || coalesce(public.my_activity()::text, 'null');
reset role; select set_config('request.jwt.claims','',false);
delete from public.projects where id like 'pjZZ%'; delete from public.daily_reports where student_id like 'stZZ%'; delete from public.students where id like 'stZZ%'; delete from public.members where email like 'zz-%';
insert into out(k,v) select '片付け', ((select count(*) from public.student_reflections where student_id like 'stZZ%') + (select count(*) from public.research_records where findings like '%Bの記録%'))::text;
select k || ' → ' || v as r from out order by n;
