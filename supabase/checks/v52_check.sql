-- v52（EC の大きさ・重さとアリババの項目）の確かめ。手元の DB だけで流す。全部取り消すので、行は残らない
\o /dev/null
begin;
create temp table out(n serial, k text, v text); grant all on out to anon, authenticated; grant usage on sequence out_n_seq to anon, authenticated;
insert into public.members (email, name, role) values ('zz-admin@example.invalid','admin試験','admin'), ('zz-partner@example.invalid','partner試験','partner') on conflict (email) do update set role = excluded.role;
insert into public.products (id, name_ja) values ('zzP52','試験の箸置き');
create function pg_temp.try(name text, q text, want text) returns void language plpgsql as $$
declare got text; begin begin execute q; got := '通った'; exception when others then got := '断られた：' || sqlerrm; end; insert into out(k, v) values (name, case when got like want || '%' then 'OK' else 'NG ' || got end); end $$;
grant execute on function pg_temp.try(text, text, text) to authenticated;
set local role authenticated; select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',true);
select pg_temp.try('前の画面の書き方（新しい列なし）', $q$insert into public.ec_items (product_id, lines) values ('zzP52', '{"where":{"ja":"石川"}}')$q$, '通った');
select pg_temp.try('大きさ・重さを入れる', $q$update public.ec_items set size_text = '幅6×奥行2×高さ1.5cm', weight_text = '12g', width_mm = 60, depth_mm = 20, height_mm = 15, weight_g = 12, care = '水洗い', made_in = '日本' where product_id = 'zzP52'$q$, '通った');
select pg_temp.try('0 の大きさは断る', $q$update public.ec_items set width_mm = 0 where product_id = 'zzP52'$q$, '断られた');
select pg_temp.try('100kg を超える重さは断る', $q$update public.ec_items set weight_g = 100001 where product_id = 'zzP52'$q$, '断られた');
select pg_temp.try('お手入れに電話番号は断る', $q$update public.ec_items set care = '電話 076-123-4567' where product_id = 'zzP52'$q$, '断られた');
select pg_temp.try('アリババの最低の注文数', $q$insert into public.ec_fields (product_id, channel, key, value, state) values ('zzP52','alibaba','moq','20 pcs','推測')$q$, '通った');
select pg_temp.try('アリババに在庫の項目は無い', $q$insert into public.ec_fields (product_id, channel, key, value, state) values ('zzP52','alibaba','stock','3','AI')$q$, '断られた');
select pg_temp.try('Lazada に最低の注文数は無い', $q$insert into public.ec_fields (product_id, channel, key, value, state) values ('zzP52','lazada','moq','20','AI')$q$, '断られた');
select pg_temp.try('Lazada の在庫は今までどおり', $q$insert into public.ec_fields (product_id, channel, key, value, state) values ('zzP52','lazada','stock','3','AI')$q$, '通った');
select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',true);
insert into out(k, v) select '協力会社には見えない', case when count(*) = 0 then 'OK' else 'NG' end from public.ec_items;
insert into out(k, v) select '協力会社には出品項目も見えない', case when count(*) = 0 then 'OK' else 'NG' end from public.ec_fields;
reset role;
\o
select k, v from out order by n;
rollback;
