-- v59（公募の1枚・応募する会社の情報・棚で見つけた輸入者・実績の数字）の確かめ。手元の DB だけで流す。「NG」が1つでもあれば失敗。終わったら元に戻す
begin;
create temp table r (n serial, ok boolean, what text); grant all on r to authenticated, anon; grant usage on sequence r_n_seq to authenticated, anon;
create or replace function pg_temp.say(c boolean, w text) returns void language sql as $$ insert into r (ok, what) values (coalesce(c, false), w) $$;
create or replace function pg_temp.login(e text) returns void language plpgsql as $$ begin perform set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users where email = e), 'email', e, 'aal', 'aal1', 'role', 'authenticated')::text, true); end $$;
create or replace function pg_temp.run(q text, w text, part text default null) returns void language plpgsql as $$ begin
  begin set local role authenticated; execute q; reset role; perform pg_temp.say(part is null, w || case when part is null then '' else '（通ってしまった）' end);
  exception when others then reset role; perform pg_temp.say(part is not null and sqlerrm like '%' || part || '%', w || '：' || sqlerrm); end; end $$;
create or replace function pg_temp.cnt(t text) returns int language plpgsql as $$ declare n int; begin set local role authenticated; execute 'select count(*) from ' || t into n; reset role; return n; exception when others then reset role; return -1; end $$;
create or replace function pg_temp.hit(q text) returns int language plpgsql as $$ declare n int; begin set local role authenticated; execute q; get diagnostics n = row_count; reset role; return n; exception when others then reset role; return -1; end $$;
insert into auth.users (id, email) select gen_random_uuid(), x from unnest(array['a9@t.invalid','p9@t.invalid','s9@t.invalid']) x;
insert into public.members (email, name, org, role) values ('a9@t.invalid','a9','','admin'),('p9@t.invalid','p9','','partner'),('s9@t.invalid','s9','','student');
insert into public.cases (id, pref, org, title, cat) values ('tc9','17','見本県','見本の商談会','展示会・商談会');
select pg_temp.login('a9@t.invalid');
-- 公募の1枚
select pg_temp.run($q$insert into case_sheets (case_id, sheet, files) values ('tc9', '{"title":"見本の商談会","budget":{"text":"上限 4,508,194円（税込）","page":2},"days":[{"what":"提案書の締切","on":"2027-04-15","tm":"17:00","page":3}],"quals":[{"text":"県の名簿に載っていること","kind":"名簿","page":1}],"points":[{"name":"バイヤーの選び方","pt":15,"page":8}],"docs":[{"name":"企画提案書","copies":"正本1部・副本6部","page":4}]}', '募集要項.pdf')$q$, '運営：公募の1枚を残せる（日付・金額が、連絡先とまちがわれない）');
select pg_temp.run($q$update case_sheets set sheet = '{"title":"x","note":"問い合わせ 076-225-1111"}' where case_id = 'tc9'$q$, '電話番号が入った1枚は残せない', 'check');
select pg_temp.run($q$update case_sheets set sheet = '{"title":"x","points":{"a":1}}' where case_id = 'tc9'$q$, '形の違う1枚は残せない', 'check');
-- 出す・見送るの確かめ（運営だけの表）
select pg_temp.run($q$insert into case_tracking (case_id, status, go) values ('tc9', '検討中', '{"checks":{"reg":{"s":"ng","note":"名簿に無い"}},"docs":{"0":true}}')$q$, '運営：出せるかの確かめを残せる');
select pg_temp.run($q$update case_tracking set go = '[]' where case_id = 'tc9'$q$, '確かめの形が違うものは残せない', 'check');
-- 応募する会社の情報
select pg_temp.run($q$insert into bid_profile (id, body) values (1, '{"name":"見本商事","regs":[{"area":"石川県","kind":"物品等","until":"2028-03-31"}]}')$q$, '運営：応募する会社の情報を残せる');
select pg_temp.say((select updated_by = 'a9@t.invalid' from bid_profile where id = 1), 'だれが直したかは、データベースが付ける');
select pg_temp.run($q$insert into bid_profile (id, body) values (2, '{}')$q$, '応募する会社の情報は1行だけ', 'check');
-- 棚で見つけた輸入者
select pg_temp.run($q$insert into importer_skips (key, name) values ('タイ|mihon', 'Mihon')$q$, '運営：対象外にできる');
select pg_temp.run($q$insert into importers (id, name, country, origin, address, reg_nos) values ('ti9','Mihon Foods','タイ','ラベル','Bangkok 10110', array['10-3-04556-5-0001'])$q$, '運営：ラベルの住所と番号つきで、名簿に入れられる');
select pg_temp.run($q$update importers set reg_nos = array['abc'] where id = 'ti9'$q$, '番号の形でないものは入らない', 'check');
-- 実績の数字
insert into public.projects (id, client_name, country) values ('tp9', '見本食品', 'タイ');
select pg_temp.run($q$update projects set outcome_samples = 3, outcome_quotes = 2, outcome_deals = 1, cite = '数字だけ' where id = 'tp9'$q$, '見本・見積もり・成約の件数と、実績に書いてよいかを残せる');
select pg_temp.run($q$update projects set outcome_deals = -1 where id = 'tp9'$q$, '件数にマイナスは入らない', 'check');
select pg_temp.run($q$update projects set cite = 'よい' where id = 'tp9'$q$, '書いてよいかは、決めた4つだけ', 'check');
-- 日本エージェンシー
select pg_temp.login('p9@t.invalid');
select pg_temp.say(pg_temp.cnt('case_sheets') = 1, '日本エージェンシー：公募の1枚は読める（応募する側なので）');
select pg_temp.say(pg_temp.hit($q$update case_sheets set files = 'x'$q$) = 0, '日本エージェンシー：公募の1枚は直せない');
select pg_temp.run($q$insert into case_sheets (case_id, sheet) values ('tc9', '{"title":"x"}')$q$, '日本エージェンシー：公募の1枚を作れない', 'row-level');
select pg_temp.say(pg_temp.cnt('case_tracking') = 0 and pg_temp.cnt('bid_profile') = 0, '日本エージェンシー：確かめのメモ・応募する会社の情報は見えない');
select pg_temp.say(pg_temp.cnt('importer_skips') = 1, '日本エージェンシー：対象外の印は読める（同じ候補を2回調べないため）');
select pg_temp.run($q$insert into importer_skips (key, name) values ('タイ|x9', 'x')$q$, '日本エージェンシー：対象外にはできない', 'row-level');
select pg_temp.say(pg_temp.hit($q$delete from importer_skips$q$) = 0, '日本エージェンシー：対象外の印を消せない');
-- 学生・ログインなし
select pg_temp.login('s9@t.invalid');
select pg_temp.say(pg_temp.cnt('case_sheets') = 0 and pg_temp.cnt('bid_profile') = 0 and pg_temp.cnt('importer_skips') = 0, '学生：どれも見えない');
do $$ declare t text; begin foreach t in array array['case_sheets','bid_profile','importer_skips'] loop begin set local role anon; execute 'select 1 from public.' || t; reset role; perform pg_temp.say(false, 'ログインなしで読める：' || t); exception when insufficient_privilege then reset role; perform pg_temp.say(true, 'ログインなし：読めない（' || t || '）'); end; end loop; end $$;
-- 案件を消すと、1枚も消える
delete from public.cases where id = 'tc9'; select pg_temp.say((select count(*) = 0 from public.case_sheets where case_id = 'tc9'), '案件を消すと、公募の1枚も消える');
select case when ok then 'OK ' else 'NG ' end || what from r order by n;
rollback;
