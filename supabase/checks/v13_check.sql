-- v13 の権限の確かめ（本番）。試験用の行は最後に消す。録音の置き場は「入れてすぐ取り消す」形で試すので、ファイルは残らない
create temp table out(n serial, k text, v text); grant all on out to authenticated; grant usage on sequence out_n_seq to authenticated;
insert into public.members (email, name, org, role) values
  ('zz-a@students.crossborder.invalid','学生A試験','学生','student'),
  ('zz-b@students.crossborder.invalid','学生B試験','学生','student'),
  ('zz-p@example.invalid','partner試験','日本エージェンシー','partner'),
  ('zz-admin@example.invalid','admin試験','SandBoxConnections','admin');
insert into public.students (id, login_no, display_name, auth_email, timezone) values
  ('stZZA','ZZ-A','学生A試験','zz-a@students.crossborder.invalid','Asia/Bangkok'),
  ('stZZB','ZZ-B','学生B試験','zz-b@students.crossborder.invalid','Asia/Ho_Chi_Minh');

set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-a@students.crossborder.invalid"}',false);
insert into public.daily_reports (student_id, report_date, body, audio_path, transcribed_by)
  values ('stZZA', '2000-01-01', '昨日は店頭調査。連絡は a@b.co 090-1234-5678 まで。本日は聞き取り。', 'stZZA/daily/x.webm', '端末の音声入力');
insert into out(k,v) select 'A 日付は現地の今日', (report_date = (now() at time zone 'Asia/Bangkok')::date)::text from public.daily_reports where student_id='stZZA';
insert into out(k,v) select 'A 伏せ字', masked::text || ' / ' || body from public.daily_reports where student_id='stZZA';
update public.daily_reports set body = '直した本文', report_date = '1999-01-01', student_id = 'stZZB' where student_id='stZZA';
insert into out(k,v) select 'A 直す（日付・持ち主は不変）', body || ' / ' || (report_date <> '1999-01-01')::text || ' / ' || student_id from public.daily_reports where student_id='stZZA';
do $$ begin insert into public.daily_reports (student_id, body) values ('stZZA','2件目'); insert into out(k,v) values ('A 同じ日に2件','入った（NG）'); exception when unique_violation then insert into out(k,v) values ('A 同じ日に2件','断られた'); end $$;
do $$ begin insert into public.daily_reports (student_id, body) values ('stZZB','なりすまし'); insert into out(k,v) values ('A がBとして報告','入った（NG）'); exception when others then insert into out(k,v) values ('A がBとして報告','断られた'); end $$;
with d as (delete from public.daily_reports where student_id='stZZA' returning 1) insert into out(k,v) select 'A 消せた行', count(*)::text from d;
do $$ begin insert into storage.objects (bucket_id, name) values ('student-audio','stZZA/daily/zz-test.webm'); raise exception 'zz-undo'; exception when others then insert into out(k,v) values ('A 自分の置き場へ上げる', case when sqlerrm = 'zz-undo' then 'できた（取り消し済み）' else '断られた（NG）：' || sqlerrm end); end $$;
do $$ begin insert into storage.objects (bucket_id, name) values ('student-audio','stZZB/daily/zz-test.webm'); raise exception 'zz-undo'; exception when others then insert into out(k,v) values ('A がBの置き場へ上げる', case when sqlerrm = 'zz-undo' then 'できた（NG・取り消し済み）' else '断られた' end); end $$;
insert into out(k,v) select 'A 録音を読めた件数', count(*)::text from storage.objects where bucket_id='student-audio';
do $$ begin update public.daily_reports set audio_path='stZZB/daily/a.webm' where student_id='stZZA'; insert into out(k,v) values ('A 他人の録音の場所を付ける','できた（NG）'); exception when others then insert into out(k,v) values ('A 他人の録音の場所を付ける','断られた'); end $$;
insert into out(k,v) select 'A 本日の状況（運営用）', count(*)::text from public.student_report_today();

select set_config('request.jwt.claims','{"email":"zz-b@students.crossborder.invalid"}',false);
insert into out(k,v) select 'B が読めたAの報告', count(*)::text from public.daily_reports where student_id='stZZA';
insert into public.daily_reports (student_id, body) values ('stZZB','本日は休み');

select set_config('request.jwt.claims','{"email":"zz-p@example.invalid"}',false);
insert into out(k,v) select 'partner が読めた報告', count(*)::text from public.daily_reports;
insert into out(k,v) select 'partner が読めた録音', count(*)::text from storage.objects where bucket_id='student-audio';
insert into out(k,v) select 'partner 本日の状況', count(*)::text from public.student_report_today();
insert into out(k,v) select 'partner projects（前と同じ77か）', count(*)::text from public.projects;

select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
insert into out(k,v) select 'admin が読めた報告', count(*)::text from public.daily_reports where student_id like 'stZZ%';
insert into out(k,v) select 'admin 本日の状況', string_agg(student_id || '=' || reported::text, ' ') from public.student_report_today() where student_id like 'stZZ%';

reset role;
select set_config('request.jwt.claims','',false);
delete from public.daily_reports where student_id like 'stZZ%';
delete from public.students where id like 'stZZ%';
delete from public.members where email in ('zz-a@students.crossborder.invalid','zz-b@students.crossborder.invalid','zz-p@example.invalid','zz-admin@example.invalid');
insert into out(k,v) select '片付け：残った試験の行', ((select count(*) from public.members where email like 'zz-%') + (select count(*) from public.students where id like 'stZZ%') + (select count(*) from public.daily_reports where student_id like 'stZZ%') + (select count(*) from storage.objects where name like 'stZZ%'))::text;
insert into out(k,v) select 'バケット', id || ' public=' || public::text || ' 上限=' || file_size_limit::text from storage.buckets where id='student-audio';
select k || ' → ' || v as r from out order by n;
