-- v20 の確かめ（報告書の項目）。試験用の行は最後に消す
create temp table out(n serial, k text, v text); grant all on out to authenticated; grant usage on sequence out_n_seq to authenticated;
insert into public.members (email, name, org, role) values
  ('zz-a@students.crossborder.invalid','学生A試験','学生','student'),
  ('zz-admin@example.invalid','admin試験','SandBoxConnections','admin'),
  ('zz-partner@example.invalid','partner試験','協力会社','partner');
insert into public.projects (id, client_name) values ('pjZZ1','試験の企業1');
insert into out(k,v) select '仮の項目の数', count(*)::text from public.report_items;

set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
insert into public.report_items (sort, name, goal) values (999, '試験の項目', 2);
insert into out(k,v) select 'admin 項目を足す', name || '・目標' || goal from public.report_items where name = '試験の項目';
insert into public.research_plan_items (project_id, kind, topic, goal, report_item_id) select 'pjZZ1', '机上調査', '【報告書：試験の項目】', 2, id from public.report_items where name = '試験の項目';
insert into public.research_records (project_id, kind, findings, status, report_item_id) select 'pjZZ1', '机上調査', '試験の記録', '確認済み', id from public.report_items where name = '試験の項目';
insert into out(k,v) select 'admin 課題と記録に項目を付ける', (select count(*) from public.research_plan_items where project_id = 'pjZZ1' and report_item_id is not null) || '課題・' || (select count(*) from public.research_records where project_id = 'pjZZ1' and report_item_id is not null) || '記録';

select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',false);
insert into out(k,v) select 'partner 項目を読む', count(*)::text || '件' from public.report_items;
do $$ declare n int; begin update public.report_items set goal = 9 where name = '試験の項目'; get diagnostics n = row_count;
  insert into out(k,v) values ('partner 項目を直す', case when n = 0 then '0行（直せない）' else n || '行（NG）' end); end $$;
do $$ begin insert into public.report_items (name) values ('partnerの項目'); insert into out(k,v) values ('partner 項目を足す', '入った（NG）');
exception when others then insert into out(k,v) values ('partner 項目を足す', '断られた'); end $$;

select set_config('request.jwt.claims','{"email":"zz-a@students.crossborder.invalid"}',false);
insert into out(k,v) select '学生 項目を読む', count(*)::text || '件' from public.report_items;

select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
delete from public.report_items where name = '試験の項目';
insert into out(k,v) select 'admin 項目を消す → 記録・課題の項目は外れる', (select count(*) from public.research_records where project_id = 'pjZZ1' and report_item_id is null) || '記録・' || (select count(*) from public.research_plan_items where project_id = 'pjZZ1' and report_item_id is null) || '課題（残る）';
do $$ begin insert into public.report_items (name, goal) values ('目標が大きすぎ', 99); insert into out(k,v) values ('admin 目標99', '入った（NG）');
exception when others then insert into out(k,v) values ('admin 目標99', '断られた'); end $$;

reset role;
select set_config('request.jwt.claims','',false);
delete from public.research_records where project_id like 'pjZZ%';
delete from public.research_plan_items where project_id like 'pjZZ%';
delete from public.projects where id like 'pjZZ%';
delete from public.members where email in ('zz-a@students.crossborder.invalid','zz-admin@example.invalid','zz-partner@example.invalid');
insert into out(k,v) select '片付け', (select count(*) from public.report_items where name like '試験%')::text;
select k || ' → ' || v as r from out order by n;
