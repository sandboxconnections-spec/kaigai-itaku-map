-- v55（二段階認証）の確かめ。手元の DB だけで流す。「NG」が1つでもあれば失敗。終わったら元に戻す
begin;
create temp table r (n serial, ok boolean, what text); grant all on r to authenticated; grant usage on sequence r_n_seq to authenticated;
create or replace function pg_temp.say(c boolean, w text) returns void language sql as $$ insert into r (ok, what) values (coalesce(c, false), w) $$;
create or replace function pg_temp.login(e text, a text) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users where email = e), 'email', e, 'aal', a, 'role', 'authenticated')::text, true); end $$;
create or replace function pg_temp.fails(q text, w text, part text) returns void language plpgsql as $$ begin
  begin execute q; perform pg_temp.say(false, w || '（通ってしまった）'); exception when others then perform pg_temp.say(sqlerrm like '%' || part || '%', w || '：' || sqlerrm); end; end $$;
update public.members set active = false where role <> 'student';
insert into auth.users (id, email) select gen_random_uuid(), x from unnest(array['a1@t.invalid','a2@t.invalid','p1@t.invalid','s1@t.invalid','x1@t.invalid']) x;
insert into public.members (email, name, org, role) values ('a1@t.invalid','a1','','admin'),('a2@t.invalid','a2','','admin'),('p1@t.invalid','p1','','partner'),('s1@t.invalid','s1','','student');
create or replace function pg_temp.reg(e text) returns void language sql as $$ insert into auth.mfa_factors (id, user_id, status) select gen_random_uuid(), id, 'verified' from auth.users where email = e $$;
insert into public.projects (id, client_name) values ('pjT55', '見本（架空）');
-- 流した直後：だれも変わらない
select pg_temp.login('a1@t.invalid','aal1'); select pg_temp.say(public.is_internal() and public.is_member(), '流した直後：運営は今までどおり');
select pg_temp.say(public.my_mfa() = '{"member":true,"role":"admin","registered":false,"required":false,"ok":true}', '自分の今：未登録・任意');
select pg_temp.login('p1@t.invalid','aal1'); select pg_temp.say(public.is_member() and not public.is_internal(), '流した直後：協力会社は今までどおり');
select pg_temp.fails('select public.mfa_status()', '協力会社は、だれが登録したかを見られない', '管理者だけ');
select pg_temp.login('x1@t.invalid','aal1'); select pg_temp.say(public.my_mfa() = '{"member":false}' and not public.is_member(), 'メンバーでない人には、メンバーでないことだけ');
-- 登録の途中（unverified）では変わらない
insert into auth.mfa_factors (id, user_id, status) select gen_random_uuid(), id, 'unverified' from auth.users where email = 'a1@t.invalid';
select pg_temp.login('a1@t.invalid','aal1'); select pg_temp.say(public.is_internal(), '登録の途中でやめても、入れなくならない');
select pg_temp.fails($q$select public.set_mfa_rule('partner', true)$q$, '6桁を入れていない運営は、決まりを変えられない', '先に、自分の');
select pg_temp.fails($q$select public.reset_member_mfa('a2@t.invalid')$q$, '6桁を入れていない運営は、ほかの人の登録を外せない', '先に、自分の');
-- 登録した人
select pg_temp.reg('a1@t.invalid');
select pg_temp.login('a1@t.invalid','aal1'); select pg_temp.say(not public.is_internal() and not public.is_member() and public.my_role() is null, '登録した人：6桁の前は、何も見えない');
select pg_temp.say(public.my_mfa() ->> 'registered' = 'true' and public.my_mfa() ->> 'ok' = 'false', '登録した人：6桁の前でも、自分の今は分かる');
do $$ declare n int; begin set local role authenticated; select count(*) into n from public.members; perform pg_temp.say(n = 0, '6桁の前：メンバーの表は0件'); select count(*) into n from public.projects; perform pg_temp.say(n = 0, '6桁の前：参加企業は0件'); reset role; end $$;
select pg_temp.login('a1@t.invalid','aal2'); select pg_temp.say(public.is_internal() and public.is_member(), '登録した人：6桁のあとは、今までどおり');
do $$ declare n int; begin set local role authenticated; select count(*) into n from public.members; perform pg_temp.say(n > 0, '6桁のあと：メンバーの表が見える'); select count(*) into n from public.projects; perform pg_temp.say(n > 0, '6桁のあと：参加企業が見える'); reset role; end $$;
select pg_temp.say(public.mfa_status() -> 'registered' = '["a1@t.invalid"]', '運営には、登録した人の一覧（途中の人は入らない）');
-- 必須にする
select pg_temp.fails($q$select public.set_mfa_rule('admin', true)$q$, '全員が登録する前は、運営を必須にできない', 'まだ登録していない運営が1人');
select pg_temp.reg('a2@t.invalid'); select pg_temp.say(public.set_mfa_rule('admin', true), '全員が登録したら、運営を必須にできる');
update public.members set active = false where email = 'a2@t.invalid'; select public.set_mfa_rule('admin', false);
select pg_temp.fails($q$select public.set_mfa_rule('admin', true)$q$, '運営が1人のときは、必須にできない', '2人以上');
update public.members set active = true where email = 'a2@t.invalid'; select public.set_mfa_rule('admin', true); select public.set_mfa_rule('partner', true);
select pg_temp.login('p1@t.invalid','aal1'); select pg_temp.say(not public.is_member() and public.my_mfa() ->> 'required' = 'true', '必須の役割で未登録の人は、登録するまで見えない');
insert into public.members (email, name, org, role) values ('x1@t.invalid','x1','','admin'); select pg_temp.login('x1@t.invalid','aal1'); select pg_temp.say(not public.is_internal(), 'あとから入った運営も、登録するまで見えない');
select pg_temp.login('s1@t.invalid','aal1'); select pg_temp.say(public.is_student(), '学生は変わらない（6桁なしで入れる）'); select pg_temp.say(public.my_mfa() = '{"member":false}', '学生には二段階認証を出さない');
-- 外す
insert into auth.sessions (id, user_id) select gen_random_uuid(), id from auth.users where email = 'a2@t.invalid';
select pg_temp.login('a1@t.invalid','aal2'); select pg_temp.fails($q$select public.reset_member_mfa('A1@t.invalid')$q$, '自分の登録は、ここでは外せない', '自分の登録');
select pg_temp.fails($q$select public.reset_member_mfa('s1@t.invalid')$q$, '学生は対象外', '見つかりません');
select pg_temp.say(public.reset_member_mfa('a2@t.invalid'), 'ほかの運営の登録を外せる');
select pg_temp.say(not exists (select 1 from auth.mfa_factors f join auth.users u on u.id = f.user_id where u.email = 'a2@t.invalid') and not exists (select 1 from auth.sessions s join auth.users u on u.id = s.user_id where u.email = 'a2@t.invalid'), '外すと、登録も今のログインも残らない');
select pg_temp.say((select array_agg(action order by id) from public.mfa_log) = array['必須にした','任意に戻した','必須にした','必須にした','メンバーの登録を外した'], '変えた・外した記録が残る');
do $$ begin set local role authenticated; begin perform 1 from public.mfa_rules; reset role; perform pg_temp.say(false, '決まりの表が直接読める'); exception when insufficient_privilege then reset role; perform pg_temp.say(true, '決まりの表・記録は、直接は読めない'); end; end $$;
do $$ begin set local role authenticated; begin perform public.mfa_ok('admin'); reset role; perform pg_temp.say(false, 'mfa_ok が直接呼べる'); exception when insufficient_privilege then reset role; perform pg_temp.say(true, '中の関数は、直接は呼べない'); end; end $$;
select case when ok then 'OK ' else 'NG ' end || what from r order by n;
rollback;
