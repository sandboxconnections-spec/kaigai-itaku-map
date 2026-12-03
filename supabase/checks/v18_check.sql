-- v18 の確かめ（概況ブリーフ）。試験用の行は最後に消す
create temp table out(n serial, k text, v text); grant all on out to authenticated; grant usage on sequence out_n_seq to authenticated;
insert into public.members (email, name, org, role) values
  ('zz-a@students.crossborder.invalid','学生A試験','学生','student'),
  ('zz-admin@example.invalid','admin試験','SandBoxConnections','admin'),
  ('zz-partner@example.invalid','partner試験','協力会社','partner');
insert into public.projects (id, client_name) values ('pjZZ1','試験の企業1');

set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
insert into out(k,v) select 'admin 今月の件数（作る前）', public.research_briefs_this_month()::text;
insert into public.research_briefs (project_id, country, topic_kind, subject, body, queries, searches, status, review_note, reviewed_by, created_by)
  values ('pjZZ1','タイ','業界・商品','日本茶','{"blocks":[{"text":"見本","cites":[1]}],"sources":[{"n":1,"url":"https://example.org"}]}', array['q1'], 3, '確認済み', 'なりすまし', 'zz', 'なりすまし@x');
insert into out(k,v) select 'admin 作る（確認済み・作った人を偽っても）', status || ' / 作った人=' || created_by || ' / 確認した人=' || coalesce(nullif(reviewed_by, ''), '（空）') from public.research_briefs where project_id = 'pjZZ1';
insert into out(k,v) select 'admin 今月の件数（作ったあと）', public.research_briefs_this_month()::text;
do $$ begin insert into public.research_briefs (project_id, topic_kind) values ('pjZZ1','なんでも'); insert into out(k,v) values ('admin 種類がちがう','入った（NG）');
exception when others then insert into out(k,v) values ('admin 種類がちがう','断られた'); end $$;

-- 中身は書き換えられない。確認の欄だけ変わる
update public.research_briefs set body = '{"blocks":[{"text":"書き換え"}]}', searches = 0, status = '差し戻し', review_note = '出典が古い' where project_id = 'pjZZ1';
insert into out(k,v) select 'admin 差し戻す（中身も書き換えようとした）', status || ' / ' || review_note || ' / 中身=' || (body->'blocks'->0->>'text') || ' / 検索=' || searches || ' / 確認した人=' || reviewed_by || ' / 日時あり=' || (reviewed_at is not null)::text from public.research_briefs where project_id = 'pjZZ1';

select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',false);
insert into out(k,v) select 'partner 読める件数', count(*)::text from public.research_briefs where project_id = 'pjZZ1';

select set_config('request.jwt.claims','{"email":"zz-a@students.crossborder.invalid"}',false);
insert into out(k,v) select '学生 読める件数', count(*)::text from public.research_briefs;
insert into out(k,v) select '学生 今月の件数', coalesce(public.research_briefs_this_month()::text, 'null（使えない）');
do $$ begin insert into public.research_briefs (project_id, topic_kind) values ('pjZZ1','国の概況'); insert into out(k,v) values ('学生 作る','入った（NG）');
exception when others then insert into out(k,v) values ('学生 作る','断られた'); end $$;

select set_config('request.jwt.claims','{"email":"nobody@example.invalid"}',false);
insert into out(k,v) select 'メンバーでない人 読める件数', count(*)::text from public.research_briefs;

reset role;
select set_config('request.jwt.claims','',false);
delete from public.research_briefs where project_id like 'pjZZ%';
delete from public.projects where id like 'pjZZ%';
delete from public.members where email in ('zz-a@students.crossborder.invalid','zz-admin@example.invalid','zz-partner@example.invalid');
insert into out(k,v) select '片付け', (select count(*) from public.research_briefs where project_id like 'pjZZ%')::text;
select k || ' → ' || v as r from out order by n;
