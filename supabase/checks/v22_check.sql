-- v22 の確かめ（現地語の聞き取り票）。試験用の行は最後に消す
create temp table out(n serial, k text, v text); grant all on out to authenticated; grant usage on sequence out_n_seq to authenticated;
insert into public.members (email, name, org, role) values
  ('zz-a@students.crossborder.invalid','学生A試験','学生','student'), ('zz-b@students.crossborder.invalid','学生B試験','学生','student'),
  ('zz-admin@example.invalid','admin試験','SandBoxConnections','admin'), ('zz-partner@example.invalid','partner試験','協力会社','partner');
insert into public.students (id, login_no, display_name, auth_email) values ('stZZA','ZZ-A','学生A試験','zz-a@students.crossborder.invalid'), ('stZZB','ZZ-B','学生B試験','zz-b@students.crossborder.invalid');
insert into public.projects (id, client_name) values ('pjZZ1','試験の企業1'), ('pjZZ2','試験の企業2');
insert into public.project_students values ('pjZZ1','stZZA'), ('pjZZ2','stZZB');
set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
insert into public.surveys (id, project_id, title, lang, questions) values ('svZZ1','pjZZ1','試験の票','th',
  '[{"id":"q1","type":"scale5","ja":"味はどうですか","local":"รสชาติเป็นอย่างไร"},{"id":"q2","type":"yesno","ja":"買いたいですか","local":"อยากซื้อไหม"},{"id":"q3","type":"choice","ja":"いくらなら","local":"ราคาเท่าไร","options":[{"ja":"100バーツ未満","local":"<100"},{"ja":"100〜199","local":"100-199"},{"ja":"200以上","local":"200+"}]}]');
insert into out(k,v) select 'admin 票を作る（下書き）', title || '・' || jsonb_array_length(questions) || '問・' || status from public.surveys where id = 'svZZ1';
do $$ begin insert into public.surveys (project_id, title, questions) values ('pjZZ1','形ちがい','[{"id":"q1","type":"free","ja":"自由に"}]'); insert into out(k,v) values ('admin 形のちがう質問','入った（NG）');
exception when others then insert into out(k,v) values ('admin 形のちがう質問','断られた：' || sqlerrm); end $$;
do $$ begin insert into public.surveys (project_id, title, status, questions) values ('pjZZ1','訳なし','使う','[{"id":"q1","type":"yesno","ja":"はい？","local":""}]'); insert into out(k,v) values ('admin 訳のないまま使う','入った（NG）');
exception when others then insert into out(k,v) values ('admin 訳のないまま使う','断られた：' || sqlerrm); end $$;
do $$ begin insert into public.surveys (project_id, title, questions) values ('pjZZ1','選択肢1つ','[{"id":"q1","type":"choice","ja":"どれ","local":"x","options":[{"ja":"A","local":"A"}]}]'); insert into out(k,v) values ('admin 選択肢1つ','入った（NG）');
exception when others then insert into out(k,v) values ('admin 選択肢1つ','断られた：' || sqlerrm); end $$;

select set_config('request.jwt.claims','{"email":"zz-a@students.crossborder.invalid"}',false);
insert into out(k,v) select '学生A 下書きの票', count(*)::text || '件' from public.my_surveys() where id = 'svZZ1';
do $$ begin perform public.submit_survey_response('svZZ1', '{"q1":4}', '', ''); insert into out(k,v) values ('学生A 下書きに答える','入った（NG）');
exception when others then insert into out(k,v) values ('学生A 下書きに答える','断られた：' || sqlerrm); end $$;

select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
update public.surveys set status = '使う' where id = 'svZZ1';

select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',false);
insert into out(k,v) select 'partner 票を読む', count(*)::text || '件' from public.surveys where id = 'svZZ1';
do $$ begin update public.surveys set title = 'x' where id = 'svZZ1'; insert into out(k,v) values ('partner 票を直す', case when found then '直せた（NG）' else '0行（直せない）' end); end $$;

select set_config('request.jwt.claims','{"email":"zz-a@students.crossborder.invalid"}',false);
insert into out(k,v) select '学生A 使う票', title || '・' || client_name || '・' || lang || '・自分の回答' || my_count from public.my_surveys() where id = 'svZZ1';
insert into out(k,v) select '学生A 答える', (public.submit_survey_response('svZZ1', '{"q1":4,"q2":1,"q3":2,"q9":5}', '30代女性 a@b.co', 'スーパーの前') like 'sr%')::text;
do $$ begin perform public.submit_survey_response('svZZ1', '{"q1":6}', '', ''); insert into out(k,v) values ('学生A 5段階に6','入った（NG）');
exception when others then insert into out(k,v) values ('学生A 5段階に6','断られた：' || sqlerrm); end $$;
do $$ begin perform public.submit_survey_response('svZZ1', '{"q3":4}', '', ''); insert into out(k,v) values ('学生A 3択に4','入った（NG）');
exception when others then insert into out(k,v) values ('学生A 3択に4','断られた：' || sqlerrm); end $$;
do $$ begin perform public.submit_survey_response('svZZ1', '{"q1":2.5}', '', ''); insert into out(k,v) values ('学生A 2.5','入った（NG）');
exception when others then insert into out(k,v) values ('学生A 2.5','断られた：' || sqlerrm); end $$;
do $$ begin perform public.submit_survey_response('svZZ1', '{}', '', ''); insert into out(k,v) values ('学生A 答えなし','入った（NG）');
exception when others then insert into out(k,v) values ('学生A 答えなし','断られた：' || sqlerrm); end $$;
insert into out(k,v) select '学生A 回答を直接読む', count(*)::text || '件' from public.survey_responses;
do $$ begin insert into public.survey_responses (survey_id, project_id, answers) values ('svZZ1','pjZZ1','{"q1":1}'); insert into out(k,v) values ('学生A 回答を直接入れる','入った（NG）');
exception when others then insert into out(k,v) values ('学生A 回答を直接入れる','断られた'); end $$;

select set_config('request.jwt.claims','{"email":"zz-b@students.crossborder.invalid"}',false);
insert into out(k,v) select '学生B（担当外）の票', count(*)::text || '件' from public.my_surveys() where id = 'svZZ1';
do $$ begin perform public.submit_survey_response('svZZ1', '{"q1":3}', '', ''); insert into out(k,v) values ('学生B 担当外の票に答える','入った（NG）');
exception when others then insert into out(k,v) values ('学生B 担当外の票に答える','断られた：' || sqlerrm); end $$;

select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
insert into out(k,v) select 'admin 回答を読む', count(*)::text || '件' from public.survey_responses where survey_id = 'svZZ1';
insert into out(k,v) select 'admin 入った答え（知らない q9 は捨てる・メールは伏せる）', answers::text || '・' || respondent from public.survey_responses where survey_id = 'svZZ1';

reset role; select set_config('request.jwt.claims','',false);
delete from public.projects where id like 'pjZZ%'; delete from public.students where id like 'stZZ%'; delete from public.members where email like 'zz-%';
insert into out(k,v) select '片付け', ((select count(*) from public.surveys where id like 'svZZ%') + (select count(*) from public.survey_responses where survey_id like 'svZZ%'))::text;
select k || ' → ' || v as r from out order by n;
