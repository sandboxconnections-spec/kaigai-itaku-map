-- v19 の確かめ（報告が途絶えた学生）。試験用の行は最後に消す
create temp table out(n serial, k text, v text); grant all on out to authenticated; grant usage on sequence out_n_seq to authenticated;
insert into public.members (email, name, org, role) values
  ('zz-a@students.crossborder.invalid','学生A試験','学生','student'),
  ('zz-admin@example.invalid','admin試験','SandBoxConnections','admin'),
  ('zz-partner@example.invalid','partner試験','協力会社','partner');
-- A：きのう報告あり／B：最後はおととい（1日だけ抜けた）／C：最後は3日前（2日抜けた）／D：最後は5日前・きょうは報告した
-- E：一度も報告なし／F：最後は6日前だが帰国日を過ぎた／G：最後は4日前・「休み」の報告（休みも報告に数える）
insert into public.students (id, login_no, display_name, auth_email, return_date, timezone) values
  ('stZZA','ZZ-A','学生A試験','zz-a@students.crossborder.invalid', null, 'Asia/Bangkok'),
  ('stZZB','ZZ-B','学生B試験','zz-b@students.crossborder.invalid', null, 'Asia/Bangkok'),
  ('stZZC','ZZ-C','学生C試験','zz-c@students.crossborder.invalid', null, 'Asia/Kolkata'),
  ('stZZD','ZZ-D','学生D試験','zz-d@students.crossborder.invalid', null, 'Asia/Bangkok'),
  ('stZZE','ZZ-E','学生E試験','zz-e@students.crossborder.invalid', null, 'Asia/Bangkok'),
  ('stZZF','ZZ-F','学生F試験','zz-f@students.crossborder.invalid', current_date - 2, 'Asia/Ho_Chi_Minh'),
  ('stZZG','ZZ-G','学生G試験','zz-g@students.crossborder.invalid', null, 'Asia/Bangkok');
insert into public.daily_reports (student_id, report_date, body, is_off) values
  ('stZZA', public.student_local_date('stZZA') - 1, 'きのう', false),
  ('stZZB', public.student_local_date('stZZB') - 2, 'おととい', false),
  ('stZZC', public.student_local_date('stZZC') - 3, '3日前', false),
  ('stZZD', public.student_local_date('stZZD') - 5, '5日前', false),
  ('stZZD', public.student_local_date('stZZD'), 'きょう', false),
  ('stZZF', public.student_local_date('stZZF') - 6, '6日前', false),
  ('stZZG', public.student_local_date('stZZG') - 4, '本日は休み', true);

set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
insert into out(k,v) select 'admin 途絶えた学生', coalesce(string_agg(student_id || '（' || missed_days || '日・最後 ' || (local_date - last_report) || '日前）', ' ' order by student_id), 'なし') from public.student_report_gaps() where student_id like 'stZZ%';
select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',false);
insert into out(k,v) select 'partner 見える件数', count(*)::text from public.student_report_gaps() where student_id like 'stZZ%';
select set_config('request.jwt.claims','{"email":"zz-a@students.crossborder.invalid"}',false);
insert into out(k,v) select '学生 見える件数', count(*)::text from public.student_report_gaps();
reset role;
select set_config('request.jwt.claims','',false);
delete from public.daily_reports where student_id like 'stZZ%';
delete from public.students where id like 'stZZ%';
delete from public.members where email in ('zz-a@students.crossborder.invalid','zz-admin@example.invalid','zz-partner@example.invalid');
insert into out(k,v) select '片付け', (select count(*) from public.students where id like 'stZZ%')::text;
select k || ' → ' || v as r from out order by n;
