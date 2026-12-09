-- v30（国内自治体案件を partner にも見せる）の確かめ。試験用の行は最後に消す。手元の DB だけで流す
\o /dev/null
create temp table out(n serial, k text, v text); grant all on out to anon, authenticated; grant usage on sequence out_n_seq to anon, authenticated;
insert into public.members (email, name, org, role) values ('zz-admin@example.invalid','admin試験','SandBoxConnections','admin'), ('zz-partner@example.invalid','partner試験','日本エージェンシー','partner'), ('zz-stop@example.invalid','停止試験','協力会社','partner'), ('zz-student@example.invalid','学生試験','','student');
update public.members set active = false where email = 'zz-stop@example.invalid';
insert into public.cases (id, pref, org, title, cat, fit) values ('zzc1', '17', '試験県', '試験の公募', '調査・伴走支援', 3);
insert into public.case_tracking (case_id, status, owner_name, owner_email, memo) values ('zzc1', '応募予定', '担当試験', 'owner@example.invalid', '社内だけのメモ');
insert into public.candidates (id, title) values ('00000000-0000-0000-0000-00000000c0de', '試験の新着候補') on conflict do nothing;
set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',false);
insert into out(k,v) select 'partner 公募を読む', count(*) || '件' from public.cases where id = 'zzc1';
insert into out(k,v) select 'partner 状況と担当（関数）', string_agg(status || '・' || owner_name, ' ') from public.case_status_shared() where case_id = 'zzc1';
insert into out(k,v) select 'partner 社内のメモ（表を直接）', count(*) || '件' from public.case_tracking where case_id = 'zzc1';
insert into out(k,v) select 'partner 新着候補', count(*) || '件' from public.candidates where id = '00000000-0000-0000-0000-00000000c0de';
with u as (update public.cases set title = '書き換え' where id = 'zzc1' returning 1) insert into out(k,v) select 'partner 公募を書き換える', count(*) || '件' from u;
do $$ begin insert into public.cases (id, pref, org, title, cat, fit) values ('zzc2', '17', 'x', 'x', '調査・伴走支援', 1); insert into out(k,v) values ('partner 公募を足す','入った（NG）');
exception when others then insert into out(k,v) values ('partner 公募を足す','断られた'); end $$;
do $$ begin insert into public.case_tracking (case_id, status) values ('zzc1', '受託') on conflict (case_id) do update set status = excluded.status; insert into out(k,v) values ('partner 状況を変える','変わった（NG）');
exception when others then insert into out(k,v) values ('partner 状況を変える','断られた'); end $$;
select set_config('request.jwt.claims','{"email":"zz-stop@example.invalid"}',false);
insert into out(k,v) select '停止中の partner 公募を読む', count(*) || '件' from public.cases where id = 'zzc1';
insert into out(k,v) select '停止中の partner 状況（関数）', count(*) || '件' from public.case_status_shared();
select set_config('request.jwt.claims','{"email":"zz-student@example.invalid"}',false);
insert into out(k,v) select '学生 公募を読む', count(*) || '件' from public.cases where id = 'zzc1';
insert into out(k,v) select '学生 状況（関数）', count(*) || '件' from public.case_status_shared();
select set_config('request.jwt.claims','{"email":"nobody@example.invalid"}',false);
insert into out(k,v) select '登録だけの人 公募を読む', count(*) || '件' from public.cases where id = 'zzc1';
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
insert into out(k,v) select 'admin 公募を読む', count(*) || '件' from public.cases where id = 'zzc1';
insert into out(k,v) select 'admin 社内のメモ', string_agg(memo, ' ') from public.case_tracking where case_id = 'zzc1';
with u as (update public.case_tracking set status = '検討中' where case_id = 'zzc1' returning 1) insert into out(k,v) select 'admin 状況を変える', count(*) || '件' from u;
reset role; set role anon;
do $$ begin perform 1 from public.case_status_shared(); insert into out(k,v) values ('ログインなし 状況（関数）','呼べた（NG）');
exception when others then insert into out(k,v) values ('ログインなし 状況（関数）','断られた'); end $$;
reset role;
delete from public.case_tracking where case_id = 'zzc1'; delete from public.cases where id like 'zzc%'; delete from public.candidates where id = '00000000-0000-0000-0000-00000000c0de';
delete from public.members where email like 'zz-%@example.invalid';
\o
select k || ' → ' || v as "v30" from out order by n;
