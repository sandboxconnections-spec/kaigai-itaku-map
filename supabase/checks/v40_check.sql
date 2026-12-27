-- v40（EC の在庫）の確かめ。手元の DB だけで流す（最後に全部を元に戻す）
\o /dev/null
begin;
create temp table out(n serial, k text, v text); grant all on out to anon, authenticated; grant usage on sequence out_n_seq to anon, authenticated;
insert into public.members (email, name, role) values ('zz-admin@example.invalid','admin試験','admin'), ('zz-partner@example.invalid','partner試験','partner');
insert into public.products (id, name_ja) values ('zz40a','試験のまな板'), ('zz40b','試験の皿');
create function pg_temp.try(name text, q text, want text) returns void language plpgsql as $$
declare n int; got text; begin
  begin execute q; get diagnostics n = row_count; got := case when n > 0 then '通った' else '0行' end;
  exception when insufficient_privilege or check_violation or unique_violation or foreign_key_violation or restrict_violation then got := '断られた'; end;
  insert into out(k, v) values (name, case when got = want then 'OK（' || got || '）' else 'NG（' || got || '）' end);
end $$;
grant execute on function pg_temp.try(text, text, text) to anon, authenticated;
create function pg_temp.sid(p text) returns text language sql security definer as $$ select id from public.ec_stock where product_id = p and variant = '' $$;
grant execute on function pg_temp.sid(text) to anon, authenticated;

set local role authenticated;
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',true);
select pg_temp.try('在庫の行を足す', $q$insert into public.ec_stock (product_id, barcode, alert_at) values ('zz40a','4900000000017',3), ('zz40b','',0)$q$, '通った');
select pg_temp.try('色ちがいを足す', $q$insert into public.ec_stock (product_id, variant) values ('zz40a','大')$q$, '通った');
select pg_temp.try('同じ商品・同じ種類は2つ作れない', $q$insert into public.ec_stock (product_id, variant) values ('zz40a','大')$q$, '断られた');
select pg_temp.try('同じバーコードは2つ持てない', $q$update public.ec_stock set barcode = '4900000000017' where product_id = 'zz40b'$q$, '断られた');
select pg_temp.try('足すときに数は書けない', $q$insert into public.ec_stock (product_id, variant, qty) values ('zz40a','小',99)$q$, '断られた');
select pg_temp.try('数を直接は書き換えられない', $q$update public.ec_stock set qty = 99 where product_id = 'zz40a'$q$, '断られた');
select pg_temp.try('通知の数は直せる', $q$update public.ec_stock set alert_at = 5 where product_id = 'zz40a' and variant = ''$q$, '通った');
select pg_temp.try('初めの数', $q$select * from public.ec_stock_apply('初めの数', jsonb_build_array(jsonb_build_object('id', pg_temp.sid('zz40a'), 'qty', 10, 'was', 0)))$q$, '通った');
select pg_temp.try('入荷', $q$select * from public.ec_stock_apply('入荷', jsonb_build_array(jsonb_build_object('id', pg_temp.sid('zz40a'), 'delta', 5)), '工房から')$q$, '通った');
select pg_temp.try('販売', $q$select * from public.ec_stock_apply('販売', jsonb_build_array(jsonb_build_object('id', pg_temp.sid('zz40a'), 'delta', -2)))$q$, '通った');
insert into out(k,v) select '10＋5−2＝13', case when qty = 13 and updated_by = 'zz-admin@example.invalid' and counted_at is null then 'OK' else 'NG' end from public.ec_stock where id = pg_temp.sid('zz40a');
select pg_temp.try('入荷なのに減らすのは断る', $q$select * from public.ec_stock_apply('入荷', jsonb_build_array(jsonb_build_object('id', pg_temp.sid('zz40a'), 'delta', -1)))$q$, '断られた');
select pg_temp.try('販売なのに増やすのは断る', $q$select * from public.ec_stock_apply('販売', jsonb_build_array(jsonb_build_object('id', pg_temp.sid('zz40a'), 'delta', 1)))$q$, '断られた');
select pg_temp.try('在庫より多くは売れない', $q$select * from public.ec_stock_apply('販売', jsonb_build_array(jsonb_build_object('id', pg_temp.sid('zz40a'), 'delta', -14)))$q$, '断られた');
select pg_temp.try('見ていた数と違えば断る', $q$select * from public.ec_stock_apply('訂正', jsonb_build_array(jsonb_build_object('id', pg_temp.sid('zz40a'), 'qty', 20, 'was', 10)))$q$, '断られた');
select pg_temp.try('見ていた数が無ければ断る', $q$select * from public.ec_stock_apply('訂正', jsonb_build_array(jsonb_build_object('id', pg_temp.sid('zz40a'), 'qty', 20)))$q$, '断られた');
select pg_temp.try('2件のうち1件がだめなら、両方とも変えない', $q$select * from public.ec_stock_apply('販売', jsonb_build_array(jsonb_build_object('id', pg_temp.sid('zz40a'), 'delta', -1), jsonb_build_object('id', pg_temp.sid('zz40b'), 'delta', -1)))$q$, '断られた');
select pg_temp.try('棚卸（差が0でも数えた記録が残る）', $q$select * from public.ec_stock_apply('棚卸', jsonb_build_array(jsonb_build_object('id', pg_temp.sid('zz40a'), 'qty', 13, 'was', 13)))$q$, '通った');
insert into out(k,v) select '棚卸のあと 13 のまま・数えた時刻が入る', case when qty = 13 and counted_at is not null then 'OK' else 'NG' end from public.ec_stock where id = pg_temp.sid('zz40a');
insert into out(k,v) select '履歴は4件・最後の数が在庫と同じ・人は DB が入れる', case when count(*) = 4 and (array_agg(qty_after order by id desc))[1] = 13 and bool_and(made_by = 'zz-admin@example.invalid') then 'OK' else 'NG' end from public.ec_stock_moves where stock_id = pg_temp.sid('zz40a');
select pg_temp.try('メモの電話番号は断る', $q$select * from public.ec_stock_apply('入荷', jsonb_build_array(jsonb_build_object('id', pg_temp.sid('zz40a'), 'delta', 1)), '076-123-4567 に電話')$q$, '断られた');
select pg_temp.try('無い理由は断る', $q$select * from public.ec_stock_apply('なんとなく', jsonb_build_array(jsonb_build_object('id', pg_temp.sid('zz40a'), 'delta', 1)))$q$, '断られた');
select pg_temp.try('空の行は断る', $q$select * from public.ec_stock_apply('入荷', '[]')$q$, '断られた');
select pg_temp.try('履歴は書き足せない', $q$insert into public.ec_stock_moves (stock_id, kind, delta, qty_after) values (pg_temp.sid('zz40a'), '入荷', 1, 1)$q$, '断られた');
select pg_temp.try('履歴は直せない', $q$update public.ec_stock_moves set note = 'x'$q$, '断られた');
select pg_temp.try('履歴は消せない', $q$delete from public.ec_stock_moves$q$, '断られた');
select pg_temp.try('在庫の行は消せない', $q$delete from public.ec_stock$q$, '断られた');
select pg_temp.try('在庫のある商品は消せない', $q$delete from public.products where id = 'zz40a'$q$, '断られた');

select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',true);
select pg_temp.try('partner：在庫は見えない', $q$select 1 from public.ec_stock$q$, '0行');
select pg_temp.try('partner：履歴は見えない', $q$select 1 from public.ec_stock_moves$q$, '0行');
select pg_temp.try('partner：足せない', $q$insert into public.ec_stock (product_id, variant) values ('zz40b','x')$q$, '断られた');
select pg_temp.try('partner：数を変えられない', $q$select * from public.ec_stock_apply('入荷', jsonb_build_array(jsonb_build_object('id', pg_temp.sid('zz40a'), 'delta', 1)))$q$, '断られた');
select set_config('request.jwt.claims','{"email":"zz-dare@example.invalid"}',true);
select pg_temp.try('登録の無い人：数を変えられない', $q$select * from public.ec_stock_apply('入荷', jsonb_build_array(jsonb_build_object('id', pg_temp.sid('zz40a'), 'delta', 1)))$q$, '断られた');
set local role anon; select set_config('request.jwt.claims','{}',true);
select pg_temp.try('ログインなし：読めない', $q$select 1 from public.ec_stock$q$, '断られた');
select pg_temp.try('ログインなし：関数を呼べない', $q$select * from public.ec_stock_apply('入荷', '[]')$q$, '断られた');
reset role;
\o
select k as "見たこと", v as "結果" from out order by n;
select count(*) filter (where v like 'OK%') as ok, count(*) filter (where v not like 'OK%') as ng from out;
rollback;
