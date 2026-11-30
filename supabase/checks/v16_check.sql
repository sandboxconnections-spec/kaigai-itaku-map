-- v16 の確かめ。試験用の行は最後に消す
create temp table out(n serial, k text, v text); grant all on out to authenticated; grant usage on sequence out_n_seq to authenticated;
insert into public.members (email, name, org, role) values
  ('zz-a@students.crossborder.invalid','学生A試験','学生','student'),
  ('zz-p@example.invalid','partner試験','日本エージェンシー','partner'),
  ('zz-admin@example.invalid','admin試験','SandBoxConnections','admin');
insert into public.projects (id, client_name) values ('pjZZ1','試験の企業1');

set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
insert into public.sales_decks (project_id, country, content, updated_by, created_at)
  values ('pjZZ1','タイ','{"ja":{"cover":{"title":"試験"}},"en":{}}','なりすまし','2000-01-01');
insert into out(k,v) select 'admin 作れた（保存した人は自動）', count(*)::text || ' / updated_by=' || max(updated_by) || ' / 作成日が今日=' || (max(created_at)::date = current_date)::text from public.sales_decks where project_id='pjZZ1';
do $$ begin insert into public.sales_decks (project_id, country) values ('pjZZ1','タイ'); insert into out(k,v) values ('同じ国×企業を2つ','入った（NG）'); exception when others then insert into out(k,v) values ('同じ国×企業を2つ','断られた'); end $$;
do $$ begin insert into public.sales_decks (project_id, country, content) values ('pjZZ1','ベトナム','[]'); insert into out(k,v) values ('中身が配列','入った（NG）'); exception when others then insert into out(k,v) values ('中身が配列','断られた'); end $$;

select set_config('request.jwt.claims','{"email":"zz-p@example.invalid"}',false);
insert into out(k,v) select 'partner 読めた', count(*)::text from public.sales_decks where project_id='pjZZ1';
update public.sales_decks set status = '確認済み' where project_id='pjZZ1';
insert into out(k,v) select 'partner 直せた（保存した人）', status || ' / ' || updated_by from public.sales_decks where project_id='pjZZ1';

select set_config('request.jwt.claims','{"email":"zz-a@students.crossborder.invalid"}',false);
insert into out(k,v) select '学生 読めた', count(*)::text from public.sales_decks;
do $$ begin insert into public.sales_decks (project_id, country) values ('pjZZ1','インド'); insert into out(k,v) values ('学生 作る','入った（NG）'); exception when others then insert into out(k,v) values ('学生 作る','断られた'); end $$;
with u as (update public.sales_decks set status='下書き' returning 1) insert into out(k,v) select '学生 直せた行', count(*)::text from u;

select set_config('request.jwt.claims','{}',false);
insert into out(k,v) select 'ログインしていない人 読めた', count(*)::text from public.sales_decks;

reset role;
select set_config('request.jwt.claims','',false);
delete from public.projects where id like 'pjZZ%';
delete from public.members where email in ('zz-a@students.crossborder.invalid','zz-p@example.invalid','zz-admin@example.invalid');
insert into out(k,v) select '片付け：残った試験の行', ((select count(*) from public.members where email like 'zz-%') + (select count(*) from public.projects where id like 'pjZZ%') + (select count(*) from public.sales_decks where project_id like 'pjZZ%'))::text;
select k || ' → ' || v as r from out order by n;
