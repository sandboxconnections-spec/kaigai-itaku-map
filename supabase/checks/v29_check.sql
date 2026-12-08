-- v29（企業からのお知らせに「運営」）の確かめ。試験用の行は最後に消す。手元の DB だけで流す
create temp table out(n serial, k text, v text); grant all on out to anon, authenticated; grant usage on sequence out_n_seq to anon, authenticated;
insert into public.members (email, name, org, role) values ('zz-admin@example.invalid','admin試験','SandBoxConnections','admin'), ('zz-partner@example.invalid','partner試験','協力会社','partner');
insert into public.projects (id, client_name, fiscal_year) values ('pjZZ1','試験の参加企業', extract(year from current_date - interval '3 months')::int);
insert into public.notice_contracts (id, company, starts_on, status, signed_on) values ('ncZZ1','試験の協賛企業', current_date, '契約中', current_date);
set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
-- 運営のお知らせを作る（契約も参加企業も無し・枠を使わない）
insert into public.notices (id, payer, kind, company, title, status, starts_on, ends_on) values ('ntZZo', '運営', 'イベント・説明会', '合同会社SandBoxConnections', '冬の説明会', '公開', current_date, current_date + 200);
insert into out(k,v) select 'admin 運営のお知らせを作る', count(*) || '件' from public.notices where id = 'ntZZo';
do $$ begin insert into public.notices (payer, contract_id, kind, company, title) values ('運営', 'ncZZ1', '企業・商品の紹介', 'x', '契約つきの運営'); insert into out(k,v) values ('admin 運営に契約を付ける','入った（NG）');
exception when others then insert into out(k,v) values ('admin 運営に契約を付ける','断られた'); end $$;
do $$ begin insert into public.notices (payer, project_id, kind, company, title) values ('運営', 'pjZZ1', '企業・商品の紹介', 'x', '参加企業つきの運営'); insert into out(k,v) values ('admin 運営に参加企業を付ける','入った（NG）');
exception when others then insert into out(k,v) values ('admin 運営に参加企業を付ける','断られた'); end $$;
do $$ begin insert into public.notices (payer, kind, company, title, starts_on, ends_on) values ('運営', '企業・商品の紹介', 'x', '2年', current_date, current_date + 700); insert into out(k,v) values ('admin 運営で1年を超える期間','入った（NG）');
exception when others then insert into out(k,v) values ('admin 運営で1年を超える期間','断られた'); end $$;
do $$ begin insert into public.notices (payer, kind, company, title) values ('寄付', '企業・商品の紹介', 'x', '知らない種類'); insert into out(k,v) values ('admin 知らない種類','入った（NG）');
exception when others then insert into out(k,v) values ('admin 知らない種類','断られた'); end $$;
do $$ begin insert into public.notices (payer, project_id, contract_id, kind, company, title) values ('参加企業', 'pjZZ1', 'ncZZ1', '企業・商品の紹介', 'x', '両方つき'); insert into out(k,v) values ('admin 参加企業に契約も付ける','入った（NG）');
exception when others then insert into out(k,v) values ('admin 参加企業に契約も付ける','断られた'); end $$;
-- 前からの2種類は変わらない
insert into public.notices (id, payer, project_id, kind, company, title, status) values ('ntZZp', '参加企業', 'pjZZ1', '採用・インターン', '試験の参加企業', '特典', '公開');
insert into public.notices (id, payer, contract_id, kind, company, title, status, starts_on, ends_on) values ('ntZZc', '年間契約', 'ncZZ1', 'イベント・説明会', '試験の協賛企業', '協賛', '公開', current_date, current_date + 20);
insert into out(k,v) select '年間契約の枠（運営は数えない）', count(*) || '社' from public.notice_contracts where status in ('準備中','契約中');
-- partner は作れない
select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',false);
do $$ begin insert into public.notices (payer, kind, company, title) values ('運営', '企業・商品の紹介', 'x', 'partner'); insert into out(k,v) values ('partner 運営のお知らせを作る','入った（NG）');
exception when others then insert into out(k,v) values ('partner 運営のお知らせを作る','断られた'); end $$;
-- ログインなしで学生アプリと同じ読み方
reset role; set role anon; select set_config('request.jwt.claims','',false);
insert into out(k,v) select 'ログインなし 調査アプリに出るもの', string_agg(id || '=' || payer, ' ' order by id) from public.public_notices('survey') where id like 'ntZZ%';
reset role;
update public.notices set status = '下書き' where id = 'ntZZo';
set role anon; insert into out(k,v) select '運営を「下書き」に戻す → 出ない', coalesce(string_agg(id, ' '), 'なし') from public.public_notices('study') where id = 'ntZZo'; reset role;
update public.notices set status = '公開', starts_on = current_date - 300, ends_on = current_date - 1 where id = 'ntZZo';
set role anon; insert into out(k,v) select '運営で期間が過ぎた → 出ない', coalesce(string_agg(id, ' '), 'なし') from public.public_notices('study') where id = 'ntZZo'; reset role;
-- 片付け
delete from public.notices where id like 'ntZZ%'; delete from public.notice_contracts where id = 'ncZZ1'; delete from public.projects where id = 'pjZZ1';
delete from public.members where email in ('zz-admin@example.invalid','zz-partner@example.invalid');
insert into out(k,v) select '片付け', (select count(*) from public.notices where id like 'ntZZ%')::text;
select k || ' → ' || v as "v29" from out order by n;
