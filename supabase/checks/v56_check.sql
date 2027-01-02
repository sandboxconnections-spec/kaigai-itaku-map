-- v56（海外まるごと新聞）の確かめ。手元の DB だけで流す。「NG」が1つでもあれば失敗。終わったら元に戻す
begin;
create temp table r (n serial, ok boolean, what text); grant all on r to authenticated, anon; grant usage on sequence r_n_seq to authenticated, anon;
create or replace function pg_temp.say(c boolean, w text) returns void language sql as $$ insert into r (ok, what) values (coalesce(c, false), w) $$;
create or replace function pg_temp.login(e text) returns void language plpgsql as $$ begin perform set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users where email = e), 'email', e, 'aal', 'aal1', 'role', 'authenticated')::text, true); end $$;
-- as_(役割) で SQL を流す。part が null なら「通るはず」、あれば「その言葉で断られるはず」
create or replace function pg_temp.run(q text, w text, part text default null) returns void language plpgsql as $$ begin
  begin set local role authenticated; execute q; reset role; perform pg_temp.say(part is null, w || case when part is null then '' else '（通ってしまった）' end);
  exception when others then reset role; perform pg_temp.say(part is not null and sqlerrm like '%' || part || '%', w || '：' || sqlerrm); end; end $$;
create or replace function pg_temp.cnt(t text) returns int language plpgsql as $$ declare n int; begin set local role authenticated; execute 'select count(*) from ' || t into n; reset role; return n; exception when others then reset role; return -1; end $$;
insert into auth.users (id, email) select gen_random_uuid(), x from unnest(array['n1@t.invalid','np@t.invalid','ns@t.invalid']) x;
insert into public.members (email, name, org, role) values ('n1@t.invalid','n1','','admin'),('np@t.invalid','np','','partner'),('ns@t.invalid','ns','','student');
insert into public.companies (id, name) values ('cn1','見本A（架空）'),('cn2','見本B（架空）'); insert into public.company_contacts (id, company_id, contact_name, email, is_main) values ('ccn1','cn1','見本','a@example.com',true),('ccn2','cn2','見本','b@example.com',true);
select pg_temp.login('n1@t.invalid');
select pg_temp.run($q$insert into news_issues (id, subject, content, status, confirmed_by) values ('2027-01','件名','{"items":[{"title":"x"}]}','確認済み','にせ')$q$, '号を作る');
select pg_temp.say((select status = '下書き' and confirmed_by is null from news_issues where id = '2027-01'), '作ったときは必ず下書き（はじめから確認済みにできない）');
select pg_temp.run($q$insert into news_issues (id) values ('2027-13')$q$, '月の形が正しくない号は作れない', 'check');
select pg_temp.run($q$update news_issues set status = '確認済み' where id = '2027-01'$q$, '送り主が空のうちは、確認済みにできない', '送り主の名前・住所・メール');
select pg_temp.run($q$insert into news_settings (sender_org, address) values ('見本','見本の住所')$q$, '送り主を入れる（途中まで）');
select pg_temp.run($q$update news_issues set status = '確認済み' where id = '2027-01'$q$, 'メールが空のうちも、確認済みにできない', '送り主の名前・住所・メール');
select pg_temp.run($q$update news_settings set email = 'x@example.com, y@example.com'$q$, 'メールの形でないものは入らない', 'check');
select pg_temp.run($q$update news_settings set email = 'news@example.com'$q$, 'メールを入れる');
select pg_temp.run($q$update news_issues set status = '送った', sent_to = '{cn1}' where id = '2027-01'$q$, '確認を飛ばして「送った」にできない', '先に「確認済み」');
select pg_temp.say(public.public_news('2027-01') is null, '下書きは、ページで読めない');
select pg_temp.run($q$update news_issues set status = '確認済み', confirmed_by = 'にせ' where id = '2027-01'$q$, '確認済みにする');
select pg_temp.say((select confirmed_by = 'n1@t.invalid' and confirmed_at is not null from news_issues where id = '2027-01'), 'だれが確認したかは、データベースが付ける');
select pg_temp.say(public.public_news('2027-01') ->> 'org' = '見本' and not (public.public_news('2027-01')::text ~ 'n1@t|news@example|見本の住所'), '確認済みは読める。確認した人・メール・住所は返さない');
select pg_temp.run($q$update news_issues set subject = '直した', status = '確認済み' where id = '2027-01'$q$, '文を直す'); select pg_temp.say((select status = '下書き' and confirmed_at is null from news_issues where id = '2027-01'), '文を直すと、下書きに戻る');
select pg_temp.run($q$update news_issues set subject = 'まとめて', status = '確認済み' where id = '2027-01'$q$, '直すのと確認を、同時にできない', '別々に');
select pg_temp.run($q$update news_issues set content = '{}' where id = '2027-01'$q$, '記事を空にする'); select pg_temp.run($q$update news_issues set status = '確認済み' where id = '2027-01'$q$, '記事が無い号は、確認済みにできない', '件名と記事');
select pg_temp.run($q$update news_issues set content = '{"items":[{"title":"x"}]}' where id = '2027-01'$q$, '記事を戻す'); select pg_temp.run($q$update news_issues set status = '確認済み' where id = '2027-01'$q$, 'もう一度、確認済みにする');
-- 宛先
select pg_temp.run($q$insert into news_recipients (company_id, state) values ('cn1','送る')$q$, '宛先を「送る」にする'); select pg_temp.run($q$insert into news_recipients (company_id, state, contact_id) values ('cn2','送る','ccn1')$q$, 'ほかの企業の名刺は選べない', 'その企業の名刺では');
select pg_temp.run($q$insert into news_recipients (company_id, state) values ('cn2','配信停止')$q$, '配信停止にする'); select pg_temp.say((select stopped_on is not null from news_recipients where company_id = 'cn2'), '停止した日が付く');
select pg_temp.run($q$update news_recipients set state = '送る' where company_id = 'cn2'$q$, '理由なしで、停止から戻せない', '配信停止の企業');
select pg_temp.run($q$update news_issues set status = '送った' where id = '2027-01'$q$, '送った企業が無ければ、送ったにできない', '送った企業が');
select pg_temp.run($q$update news_issues set status = '送った', sent_to = '{cn1,cn2}' where id = '2027-01'$q$, '停止の企業を入れて、送ったにできない', '「送る」になっていない');
select pg_temp.run($q$update news_issues set status = '送った', sent_to = '{cn1}' where id = '2027-01'$q$, '送ったと記録する'); select pg_temp.say((select sent_on is not null and sent_by = 'n1@t.invalid' and confirmed_by is not null from news_issues where id = '2027-01'), '送った日と人が付く。確認した人も残る');
select pg_temp.run($q$update news_issues set subject = '訂正', status = '下書き', sent_to = '{}' where id = '2027-01'$q$, '送ったあとに、文の訂正はできる'); select pg_temp.say((select status = '送った' and sent_to = '{cn1}' and corrected_at is not null from news_issues where id = '2027-01') and public.public_news('2027-01') ->> 'corrected' is not null, '記録は変わらず、訂正の日がページに出る');
do $$ declare n int; begin set local role authenticated; delete from public.news_issues where id = '2027-01'; get diagnostics n = row_count; reset role; perform pg_temp.say(n = 0, '送った号は消せない'); end $$;
select pg_temp.run($q$update news_recipients set state = '送る', note = '2027-02-01 に電話で依頼' where company_id = 'cn2'$q$, '依頼の記録を書けば、再開できる');
select pg_temp.run($q$delete from news_recipients$q$, '宛先の記録は消せない（停止の記録を残すため）', 'permission denied');
-- ほかの人
select pg_temp.login('np@t.invalid'); select pg_temp.say(pg_temp.cnt('news_issues') = 0 and pg_temp.cnt('news_recipients') = 0 and pg_temp.cnt('news_settings') = 0, '日本エージェンシー：宛先も下書きも見えない'); select pg_temp.run($q$insert into news_issues (id) values ('2027-03')$q$, '日本エージェンシー：号を作れない', 'row-level');
select pg_temp.login('ns@t.invalid'); select pg_temp.say(pg_temp.cnt('news_issues') = 0 and pg_temp.cnt('news_recipients') = 0, '学生：見えない');
do $$ begin set local role anon; begin perform 1 from public.news_recipients; reset role; perform pg_temp.say(false, 'ログインなしで宛先が読める'); exception when insufficient_privilege then reset role; perform pg_temp.say(true, 'ログインなし：表は読めない'); end; end $$;
do $$ declare x jsonb; begin set local role anon; x := public.public_news('2027-01'); reset role; perform pg_temp.say(x ->> 'id' = '2027-01', 'ログインなし：送った号のページは読める'); end $$;
select case when ok then 'OK ' else 'NG ' end || what from r order by n;
rollback;
