-- v21 の確かめ（課題の配信と通知の宛先）。試験用の行は最後に消す
create temp table out(n serial, k text, v text); grant all on out to authenticated; grant usage on sequence out_n_seq to authenticated;
insert into public.members (email, name, org, role) values
  ('zz-a@students.crossborder.invalid','学生A試験','学生','student'), ('zz-b@students.crossborder.invalid','学生B試験','学生','student'),
  ('zz-admin@example.invalid','admin試験','SandBoxConnections','admin'), ('zz-partner@example.invalid','partner試験','協力会社','partner');
insert into public.students (id, login_no, display_name, auth_email, timezone) values
  ('stZZA','ZZ-A','学生A試験','zz-a@students.crossborder.invalid','Asia/Bangkok'), ('stZZB','ZZ-B','学生B試験','zz-b@students.crossborder.invalid','Asia/Bangkok');
insert into public.projects (id, client_name) values ('pjZZ1','試験の企業1'), ('pjZZ2','試験の企業2');
insert into public.project_students values ('pjZZ1','stZZA'), ('pjZZ2','stZZB');
insert into public.research_plan_items (id, project_id, kind, topic, goal) values ('rpZZ1','pjZZ1','店頭調査','【報告書：試験】値札',3), ('rpZZ2','pjZZ2','机上調査','企業2の課題',1);

set role authenticated;
-- 運営が出す
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
insert into public.task_assignments (id, project_id, plan_item_id, student_id, title, note, due_on) values ('taZZ1','pjZZ1','rpZZ1','stZZA','値札を撮る','2店で','2026-01-01');
insert into out(k,v) select 'admin 担当学生に出す', title || '・' || due_on from public.task_assignments where id = 'taZZ1';
do $$ begin insert into public.task_assignments (project_id, plan_item_id, student_id, title, due_on) values ('pjZZ1','rpZZ1','stZZB','担当外','2026-12-31'); insert into out(k,v) values ('admin 担当でない学生に出す','入った（NG）');
exception when others then insert into out(k,v) values ('admin 担当でない学生に出す','断られた：' || sqlerrm); end $$;
do $$ begin insert into public.task_assignments (project_id, plan_item_id, student_id, title, due_on) values ('pjZZ1','rpZZ2','stZZA','よその計画','2026-12-31'); insert into out(k,v) values ('admin よその企業の計画で出す','入った（NG）');
exception when others then insert into out(k,v) values ('admin よその企業の計画で出す','断られた：' || sqlerrm); end $$;

-- partner は出せない・見えない
select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',false);
insert into out(k,v) select 'partner 課題を読む', count(*)::text || '件' from public.task_assignments;
do $$ begin insert into public.task_assignments (project_id, plan_item_id, student_id, title, due_on) values ('pjZZ1','rpZZ1','stZZA','partner','2026-12-31'); insert into out(k,v) values ('partner 出す','入った（NG）');
exception when others then insert into out(k,v) values ('partner 出す','断られた'); end $$;
do $$ begin perform public.push_targets(array['taZZ1']); insert into out(k,v) values ('partner 通知の宛先を取る','取れた（NG）');
exception when others then insert into out(k,v) values ('partner 通知の宛先を取る','断られた'); end $$;

-- 学生A：自分の課題・見た印・通知の登録
select set_config('request.jwt.claims','{"email":"zz-a@students.crossborder.invalid"}',false);
insert into out(k,v) select '学生A 自分の課題', string_agg(title || '・' || client_name || '・記録' || rec_count, ' ／ ') from public.my_assignments();
insert into out(k,v) select '学生A 見た印', public.mark_assignments_seen()::text || '件';
do $$ begin update public.task_assignments set due_on = '2030-01-01' where id = 'taZZ1'; insert into out(k,v) values ('学生A 期限を変える', case when found then '変わった（NG）' else '0行（変えられない）' end); end $$;
insert into out(k,v) select '学生A 通知を登録（Google）', public.register_web_push('https://fcm.googleapis.com/fcm/send/zzTEST1', 'BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', 'AAAAAAAAAAAAAAAA')::text;
insert into out(k,v) select '学生A 通知を登録（Apple）', public.register_web_push('https://web.push.apple.com/zzTEST2', 'BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', 'AAAAAAAAAAAAAAAA')::text;
do $$ begin perform public.register_web_push('https://evil.example.com/push', 'BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', 'AAAAAAAAAAAAAAAA'); insert into out(k,v) values ('学生A よそのサーバーを宛先に','入った（NG）');
exception when others then insert into out(k,v) values ('学生A よそのサーバーを宛先に','断られた'); end $$;
do $$ begin perform count(*) from public.web_push_subs; insert into out(k,v) values ('学生A 宛先の表を直接読む','読めた（NG）');
exception when others then insert into out(k,v) values ('学生A 宛先の表を直接読む','断られた'); end $$;
do $$ begin perform public.push_targets(array['taZZ1']); insert into out(k,v) values ('学生A 通知の宛先を取る','取れた（NG）');
exception when others then insert into out(k,v) values ('学生A 通知の宛先を取る','断られた'); end $$;

-- 学生B：Aの課題は見えない
select set_config('request.jwt.claims','{"email":"zz-b@students.crossborder.invalid"}',false);
insert into out(k,v) select '学生B Aの課題', count(*)::text || '件' from public.task_assignments;
insert into out(k,v) select '学生B Aの宛先を消す', public.unregister_web_push('https://fcm.googleapis.com/fcm/send/zzTEST1')::text;

-- 運営：通知を受け取れる学生・宛先・結果・期限切れ
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
insert into out(k,v) select 'admin 通知を受け取れる学生', string_agg(student_id || '・' || devices || '台', ',') from public.push_ready_students() where student_id like 'stZZ%';
insert into out(k,v) select 'admin 宛先を取る', count(*)::text || '件（' || count(endpoint) || '台）' from public.push_targets(array['taZZ1']);
insert into out(k,v) select 'admin 送った印', (notified_at is not null)::text from public.task_assignments where id = 'taZZ1';
insert into out(k,v) select 'admin 結果を返す（Apple は410で消える）', public.push_report(array['https://fcm.googleapis.com/fcm/send/zzTEST1'], array['https://web.push.apple.com/zzTEST2'], '{"taZZ1":"1台に送った"}')::text;
insert into out(k,v) select '  → 残った宛先', string_agg(student_id || '・' || devices || '台', ',') from public.push_ready_students() where student_id like 'stZZ%';
insert into out(k,v) select '  → 課題の結果', notify_result from public.task_assignments where id = 'taZZ1';
insert into out(k,v) select 'admin 期限切れ（記録なし）', overdue::text || '・記録' || rec_count from public.assignment_progress() where id = 'taZZ1';
reset role;
insert into public.research_records (project_id, plan_item_id, student_id, kind, findings, status) values ('pjZZ1','rpZZ1','stZZA','店頭調査','試験の記録','未確認');
insert into public.field_observations (project_id, plan_item_id, student_id, product_name) values ('pjZZ1','rpZZ1','stZZA','試験の値札');
set role authenticated; select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
insert into out(k,v) select 'admin 記録と写真が付いたあと', overdue::text || '・記録' || rec_count from public.assignment_progress() where id = 'taZZ1';

reset role; select set_config('request.jwt.claims','',false);
delete from public.research_records where project_id like 'pjZZ%'; delete from public.field_observations where project_id like 'pjZZ%';
delete from public.web_push_subs where student_id like 'stZZ%';
delete from public.projects where id like 'pjZZ%';
delete from public.students where id like 'stZZ%';
delete from public.members where email like 'zz-%';
insert into out(k,v) select '片付け', ((select count(*) from public.task_assignments where id like 'taZZ%') + (select count(*) from public.web_push_subs where endpoint like '%zzTEST%'))::text;
select k || ' → ' || v as r from out order by n;
