-- v15 の確かめ。試験用の行は最後に消す
create temp table out(n serial, k text, v text); grant all on out to authenticated; grant usage on sequence out_n_seq to authenticated;
insert into public.members (email, name, org, role) values
  ('zz-a@students.crossborder.invalid','学生A試験','学生','student'),
  ('zz-b@students.crossborder.invalid','学生B試験','学生','student'),
  ('zz-p@example.invalid','partner試験','日本エージェンシー','partner'),
  ('zz-admin@example.invalid','admin試験','SandBoxConnections','admin');
insert into public.students (id, login_no, display_name, auth_email) values
  ('stZZA','ZZ-A','学生A試験','zz-a@students.crossborder.invalid'), ('stZZB','ZZ-B','学生B試験','zz-b@students.crossborder.invalid');
insert into public.projects (id, client_name) values ('pjZZ1','試験の企業1');
insert into public.project_students values ('pjZZ1','stZZA');

set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-a@students.crossborder.invalid"}',false);
insert into public.trip_requests (student_id, destination, trip_date, costs, total, currency, purpose, task_key, task_label, status, reviewed_by)
  values ('stZZA','チェンマイ', public.student_local_date('stZZA'), '[{"item":"交通費","amount":1500}]', 1500, 'THB', '輸入業者に会う。連絡先 a@b.co', 'learning', '前提知識', '承認', 'なりすまし');
insert into out(k,v) select 'A 申請（状態は申請中に固定・伏せ字）', status || ' / reviewed_by=' || reviewed_by || ' / ' || purpose from public.trip_requests where student_id='stZZA';
do $$ begin insert into public.trip_requests (student_id, destination, trip_date, total, currency, purpose) values ('stZZB','x', current_date, 0, 'THB', 'なりすまし'); insert into out(k,v) values ('A がBとして申請','入った（NG）'); exception when others then insert into out(k,v) values ('A がBとして申請','断られた'); end $$;
do $$ begin insert into public.trip_requests (student_id, destination, trip_date, total, currency, purpose) values ('stZZA','x', current_date, 0, 'バーツ', '通貨が文字'); insert into out(k,v) values ('A 通貨の形が違う','入った（NG）'); exception when others then insert into out(k,v) values ('A 通貨の形が違う','断られた'); end $$;
update public.trip_requests set destination = 'チェンマイ県', total = 1800 where student_id='stZZA';
insert into out(k,v) select 'A 申請中なら直せる', destination || ' / ' || total::text || ' / ' || status from public.trip_requests where student_id='stZZA';
with d as (delete from public.trip_requests where student_id='stZZA' returning 1) insert into out(k,v) select 'A 消せた行', count(*)::text from d;

select set_config('request.jwt.claims','{"email":"zz-b@students.crossborder.invalid"}',false);
insert into out(k,v) select 'B が読めたAの申請', count(*)::text from public.trip_requests where student_id='stZZA';
select set_config('request.jwt.claims','{"email":"zz-p@example.invalid"}',false);
insert into out(k,v) select 'partner が読めた申請', count(*)::text from public.trip_requests;

select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
insert into out(k,v) select 'admin が読めた申請', count(*)::text from public.trip_requests where student_id like 'stZZ%';
do $$ begin update public.trip_requests set status = '差し戻し', review_note = '費用の内訳を分けてください', reviewed_by = 'zz-admin', reviewed_at = now() where student_id = 'stZZA'; end $$;
select set_config('request.jwt.claims','{"email":"zz-a@students.crossborder.invalid"}',false);
insert into out(k,v) select 'A 差し戻しの理由が見える', status || ' / ' || review_note from public.trip_requests where student_id='stZZA';
update public.trip_requests set costs = '[{"item":"交通費","amount":1500},{"item":"宿泊費","amount":300}]' where student_id='stZZA';
insert into out(k,v) select 'A 直して出し直す', status || ' / 理由は残る=' || (review_note <> '')::text from public.trip_requests where student_id='stZZA';
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
update public.trip_requests set status = '承認', review_note = '', reviewed_by = 'zz-admin', reviewed_at = now() where student_id = 'stZZA';
select set_config('request.jwt.claims','{"email":"zz-a@students.crossborder.invalid"}',false);
do $$ begin update public.trip_requests set total = 99999 where student_id='stZZA'; insert into out(k,v) values ('A 承認済みを直す','できた（NG）'); exception when others then insert into out(k,v) values ('A 承認済みを直す','断られた'); end $$;
insert into public.research_records (project_id, student_id, kind, findings) values ('pjZZ1','stZZA','インタビュー','出張先での聞き取り');
insert into public.field_observations (student_id, project_id, product_name) values ('stZZA','pjZZ1','出張先の写真');
insert into out(k,v) select '出張の日の記録にひも付く', (select (trip_id is not null)::text from public.research_records where student_id='stZZA') || ' / 写真 ' || (select (trip_id is not null)::text from public.field_observations where student_id='stZZA');

reset role;
select set_config('request.jwt.claims','',false);
delete from public.field_observations where student_id like 'stZZ%';
delete from public.research_records where project_id like 'pjZZ%';
delete from public.trip_requests where student_id like 'stZZ%';
delete from public.projects where id like 'pjZZ%';
delete from public.students where id like 'stZZ%';
delete from public.members where email in ('zz-a@students.crossborder.invalid','zz-b@students.crossborder.invalid','zz-p@example.invalid','zz-admin@example.invalid');
insert into out(k,v) select '片付け：残った試験の行', ((select count(*) from public.members where email like 'zz-%') + (select count(*) from public.students where id like 'stZZ%') + (select count(*) from public.projects where id like 'pjZZ%') + (select count(*) from public.trip_requests where student_id like 'stZZ%') + (select count(*) from public.field_observations where product_name = '出張先の写真'))::text;
select k || ' → ' || v as r from out order by n;
