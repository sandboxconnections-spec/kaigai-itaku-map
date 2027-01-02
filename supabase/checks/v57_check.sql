-- v57（海外ニュース）の確かめ。手元の DB だけで流す。「NG」が1つでもあれば失敗。終わったら元に戻す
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
select pg_temp.login('n1@t.invalid');
select pg_temp.run($q$insert into news_items (id,country,happened_on,title,body,source_name,source_url,status,confirmed_by) values ('t1','タイ','2026-12-01','見出し','要点','見本','https://example.com/1','確認済み','にせ')$q$, 'ニュースを入れる');
select pg_temp.say((select status = '未確認' and confirmed_by is null and created_by = 'n1@t.invalid' from news_items where id = 't1'), '入れたときは必ず未確認。入れた人はデータベースが付ける');
select pg_temp.run($q$insert into news_items (country,happened_on,title,body,source_name,source_url) values ('タイ','2026-12-01','見出し','要点','見本','https://example.com/1')$q$, '同じニュースは2回入らない', 'duplicate key');
select pg_temp.run($q$insert into news_items (country,happened_on,title,body,source_name,source_url) values ('タイ','2026-12-01','別','要点','見本','http://example.com/2')$q$, '出典は https だけ', 'check');
select pg_temp.run($q$insert into news_items (country,happened_on,title,body,source_name,source_url) values ('タイ','2099-01-01','別','要点','見本','https://example.com/3')$q$, '先の日付は入らない', '先の日');
select pg_temp.run($q$update news_items set status = '確認済み', confirmed_by = 'にせ' where id = 't1'$q$, '確認済みにする'); select pg_temp.say((select confirmed_by = 'n1@t.invalid' and confirmed_at is not null from news_items where id = 't1'), 'だれが確認したかは、データベースが付ける');
select pg_temp.run($q$update news_items set body = '直した' where id = 't1'$q$, '文を直す'); select pg_temp.say((select status = '未確認' and confirmed_by is null from news_items where id = 't1'), '文を直すと、未確認に戻る');
select pg_temp.run($q$update news_items set body = '直した2', status = '確認済み' where id = 't1'$q$, '直すのと確認を、同時にできない', '別々に');
select pg_temp.run($q$update news_items set status = '使わない' where id = 't1'$q$, '使わないにできる'); select pg_temp.run($q$delete from news_items where id = 't1'$q$, '消せない', 'permission denied');
select pg_temp.login('np@t.invalid'); select pg_temp.say(pg_temp.cnt('news_items') = 0, '日本エージェンシー：確認済みでないものは見えない');
select pg_temp.login('n1@t.invalid'); select pg_temp.run($q$update news_items set status = '確認済み' where id = 't1'$q$, 'もう一度、確認済みにする');
select pg_temp.login('np@t.invalid'); select pg_temp.say(pg_temp.cnt('news_items') = 1, '日本エージェンシー：確認済みは見える'); select pg_temp.run($q$insert into news_items (country,happened_on,title,body,source_name,source_url) values ('タイ','2026-12-01','x','y','z','https://example.com/9')$q$, '日本エージェンシー：入れられない', 'row-level');
do $$ declare n int; begin set local role authenticated; update public.news_items set status = '使わない'; get diagnostics n = row_count; reset role; perform pg_temp.say(n = 0, '日本エージェンシー：直せない'); end $$;
select pg_temp.login('ns@t.invalid'); select pg_temp.say(pg_temp.cnt('news_items') = 0, '学生：見えない');
do $$ begin set local role anon; begin perform 1 from public.news_items; reset role; perform pg_temp.say(false, 'ログインなしで読める'); exception when insufficient_privilege then reset role; perform pg_temp.say(true, 'ログインなし：読めない'); end; end $$;
select case when ok then 'OK ' else 'NG ' end || what from r order by n;
rollback;
