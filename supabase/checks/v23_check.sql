-- v23 の確かめ（企業向けの進捗ページ）。試験用の行は最後に消す
create temp table out(n serial, k text, v text); grant all on out to anon, authenticated; grant usage on sequence out_n_seq to anon, authenticated;
create temp table tk(name text, token text); grant all on tk to anon, authenticated;
insert into public.members (email, name, org, role) values ('zz-admin@example.invalid','admin試験','SandBoxConnections','admin'), ('zz-partner@example.invalid','partner試験','協力会社','partner'), ('zz-a@students.crossborder.invalid','学生A試験','学生','student');
insert into public.students (id, login_no, display_name, auth_email) values ('stZZA','ZZ-A','学生A試験','zz-a@students.crossborder.invalid');
insert into public.projects (id, client_name, product_name, country) values ('pjZZ1','試験の企業1','試験の商品','タイ'), ('pjZZ2','試験の企業2','','ベトナム');
insert into public.project_steps (project_id, step, status, start_date) values ('pjZZ1', 1, '確定', '2026-11-01'), ('pjZZ1', 2, '報告済み', '2026-11-10'), ('pjZZ1', 3, '進行中', '2026-11-20');
insert into public.research_records (project_id, student_id, kind, findings, status, deck_section, place, respondent) values
  ('pjZZ1','stZZA','インタビュー','確認済みの分かったこと（試験）','確認済み','使用シーン','試験マート','30代女性'),
  ('pjZZ1','stZZA','インタビュー','未確認の分かったこと（試験）','未確認','使用シーン','',''),
  ('pjZZ2','stZZA','机上調査','企業2の分かったこと（試験）','確認済み','国の概況','','');
insert into public.field_observations (project_id, student_id, product_name, price, currency, review_status) values ('pjZZ1','stZZA','試験の値札',120,'THB','確認済み'), ('pjZZ1','stZZA','未確認の値札',99,'THB','未確認');

set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
insert into public.project_shares (token, project_id, label) values ('自分で決めた鍵', 'pjZZ1', '先方向け');
insert into tk select 'ふつう', token from public.project_shares where project_id = 'pjZZ1' and label = '先方向け';
insert into out(k,v) select 'admin リンクを作る（鍵は自分で決められない）', (token <> '自分で決めた鍵')::text || '・' || char_length(token) || '文字・期限' || (expires_at::date - now()::date) || '日・文を出す=' || show_findings from public.project_shares where label = '先方向け';
insert into public.project_shares (project_id, label, show_findings) values ('pjZZ1', '文も出す', true);
insert into tk select '文も', token from public.project_shares where label = '文も出す';
insert into public.project_shares (project_id, label, expires_at) values ('pjZZ1', '期限切れ', now() + interval '1 day');
update public.project_shares set expires_at = now() - interval '1 minute' where label = '期限切れ';
insert into tk select '期限切れ', token from public.project_shares where label = '期限切れ';
insert into public.project_shares (project_id, label) values ('pjZZ1', '取り消し');
update public.project_shares set revoked = true where label = '取り消し';
insert into tk select '取り消し', token from public.project_shares where label = '取り消し';
do $$ begin insert into public.project_shares (project_id, expires_at) values ('pjZZ1', now() + interval '2 years'); insert into out(k,v) values ('admin 期限2年','入った（NG）');
exception when others then insert into out(k,v) values ('admin 期限2年','断られた：' || sqlerrm); end $$;
do $$ begin update public.project_shares set token = 'abc' where label = '先方向け'; insert into out(k,v) values ('admin 鍵を変える','変わった（NG）');
exception when others then insert into out(k,v) values ('admin 鍵を変える','断られた：' || sqlerrm); end $$;

select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',false);
insert into out(k,v) select 'partner リンクを読む', count(*)::text || '件' from public.project_shares where project_id = 'pjZZ1';
select set_config('request.jwt.claims','{"email":"zz-a@students.crossborder.invalid"}',false);
insert into out(k,v) select '学生 リンクを読む', count(*)::text || '件' from public.project_shares where project_id = 'pjZZ1';

-- ログインしていない人（企業）
reset role; select set_config('request.jwt.claims','',false); set role anon;
do $$ begin perform count(*) from public.project_shares; insert into out(k,v) values ('anon 表を直接読む','読めた（NG）');
exception when others then insert into out(k,v) values ('anon 表を直接読む','断られた'); end $$;
insert into out(k,v) select 'anon ふつうのリンク', (j->>'client_name') || '・' || (j->>'product_name') || '・STEP ' || (select string_agg((s->>'step') || (s->>'status'), ' ') from jsonb_array_elements(j->'steps') s)
  from (select public.project_progress(token) j from tk where name = 'ふつう') x;
insert into out(k,v) select '  → 項目の数（確認済みだけ）', (select string_agg((i->>'name') || '=' || (i->>'count'), ' ') from jsonb_array_elements(j->'items') i where (i->>'count')::int > 0) || '・文=' || coalesce(j->>'findings', 'なし')
  from (select public.project_progress(token) j from tk where name = 'ふつう') x;
insert into out(k,v) select '  → 出さない言葉（学生・場所・相手・未確認・企業2）', case when j::text ~ '(学生A|stZZA|試験マート|30代女性|未確認|企業2)' then '出ている（NG）' else '出ていない' end
  from (select public.project_progress(token) j from tk where name = 'ふつう') x;
insert into out(k,v) select 'anon 文も出すリンク', jsonb_array_length(j->'findings') || '件：' || (j->'findings'->0->>'text') || '・未確認は' || case when j::text ~ '未確認の分かったこと' then '出ている（NG）' else '出ていない' end
  from (select public.project_progress(token) j from tk where name = '文も') x;
insert into out(k,v) select 'anon 期限切れ', coalesce(public.project_progress(token)::text, 'null') from tk where name = '期限切れ';
insert into out(k,v) select 'anon 取り消し', coalesce(public.project_progress(token)::text, 'null') from tk where name = '取り消し';
insert into out(k,v) select 'anon でたらめの鍵', coalesce(public.project_progress('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')::text, 'null');
insert into out(k,v) select 'anon 短い鍵', coalesce(public.project_progress('x')::text, 'null');
do $$ begin perform public.record_item(null::public.research_records); insert into out(k,v) values ('anon 中の関数を呼ぶ','呼べた（NG）');
exception when others then insert into out(k,v) values ('anon 中の関数を呼ぶ','断られた'); end $$;
reset role;
insert into out(k,v) select '見た回数', views::text from public.project_shares where label = '先方向け';
delete from public.projects where id like 'pjZZ%'; delete from public.students where id like 'stZZ%'; delete from public.members where email like 'zz-%';
insert into out(k,v) select '片付け', (select count(*) from public.project_shares where project_id like 'pjZZ%')::text;
select k || ' → ' || v as r from out order by n;
