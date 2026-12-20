-- v35（EC の部屋）の確かめ。試験用の行は最後に消す。手元の DB だけで流す
\o /dev/null
create temp table out(n serial, k text, v text); grant all on out to anon, authenticated; grant usage on sequence out_n_seq to anon, authenticated;
insert into public.members (email, name, role) values ('zz-admin@example.invalid','admin試験','admin'), ('zz-partner@example.invalid','partner試験','partner');
insert into public.companies (id, name, name_norm, origin) values ('zzEC','試験工房','試験工房','追加');
insert into public.products (id, company_id, name_ja) values ('zzP1','zzEC','試験のまな板');

set role authenticated;
-- 運営（admin）
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
insert into public.ec_items (product_id, lines, consent_name, supply, consigned_qty, updated_by)
  values ('zzP1', '{"who":{"en":"Taya Lacquerware","ja":"田谷漆器店"},"where":{"en":"Noto, Ishikawa"}}', true, '委託', 10, 'にせの名前');
insert into out(k,v) select 'admin 5行を入れる・直した人はDBが入れる', updated_by from public.ec_items where product_id = 'zzP1';
do $$ begin insert into public.ec_items (product_id, lines) values ('zzP1x', '{}'); exception when foreign_key_violation then insert into out(k,v) values ('無い商品','断られた'); end $$;
do $$ begin update public.ec_items set lines = '{"color":{"en":"red"}}' where product_id = 'zzP1'; insert into out(k,v) values ('5行に無いキー','入った（NG）');
exception when check_violation then insert into out(k,v) values ('5行に無いキー','断られた'); end $$;
do $$ begin update public.ec_items set lines = jsonb_build_object('who', jsonb_build_object('en', repeat('a', 301))) where product_id = 'zzP1'; insert into out(k,v) values ('5行が301字','入った（NG）');
exception when check_violation then insert into out(k,v) values ('5行が301字','断られた'); end $$;
do $$ begin update public.ec_items set consent_note = '連絡先 076-123-4567' where product_id = 'zzP1'; insert into out(k,v) values ('了解のメモに電話番号','入った（NG）');
exception when check_violation then insert into out(k,v) values ('了解のメモに電話番号','断られた'); end $$;
do $$ begin update public.ec_items set supply = '貸し出し' where product_id = 'zzP1'; insert into out(k,v) values ('委託・買い取り以外','入った（NG）');
exception when check_violation then insert into out(k,v) values ('委託・買い取り以外','断られた'); end $$;

insert into public.ec_copies (product_id, use, channel, lang, title, body, chosen, created_by) values ('zzP1','商品ページ','lazada','en','Noto Hiba Cutting Board','One solid board of Noto hiba.', true, 'にせ');
insert into out(k,v) select 'admin 文言の案（作った人はDB）', created_by from public.ec_copies where product_id = 'zzP1';
do $$ begin insert into public.ec_copies (product_id, use, channel, lang, body, chosen) values ('zzP1','商品ページ','lazada','en','B案', true); insert into out(k,v) values ('「使う」を2つ','入った（NG）');
exception when unique_violation then insert into out(k,v) values ('「使う」を2つ','断られた'); end $$;
insert into public.ec_copies (product_id, use, channel, lang, body, chosen) values ('zzP1','商品ページ','shopee','en','Shopee の案', true);
insert into out(k,v) values ('売り場が違えば「使う」を別に持てる','OK');
do $$ begin insert into public.ec_copies (product_id, use, channel, body) values ('zzP1','SNS','lazada','x'); insert into out(k,v) values ('SNS に売り場','入った（NG）');
exception when check_violation then insert into out(k,v) values ('SNS に売り場','断られた'); end $$;
do $$ begin insert into public.ec_copies (product_id, use, body) values ('zzP1','バイヤーへのメール','Contact me: taro@example.com'); insert into out(k,v) values ('メールアドレス入りの文','入った（NG）');
exception when check_violation then insert into out(k,v) values ('メールアドレス入りの文','断られた'); end $$;

insert into public.ec_fields (product_id, channel, key, value, source, state) values
  ('zzP1','lazada','title','Noto Hiba Cutting Board','一括掲載の文言','AI'),
  ('zzP1','lazada','weight','','情報が無い','空欄'),
  ('zzP1','lazada','hs_code','4419.90','AI が選んだ','推測');
do $$ begin insert into public.ec_fields (product_id, channel, key, value, state) values ('zzP1','lazada','origin','','AI'); insert into out(k,v) values ('AI なのに空','入った（NG）');
exception when check_violation then insert into out(k,v) values ('AI なのに空','断られた'); end $$;
do $$ begin insert into public.ec_fields (product_id, channel, key, value, state) values ('zzP1','shopee','hs_code','4419.90','AI'); insert into out(k,v) values ('HS コードを「AI が入れた」','入った（NG）');
exception when check_violation then insert into out(k,v) values ('HS コードを「AI が入れた」','断られた'); end $$;
do $$ begin insert into public.ec_fields (product_id, channel, key, value, state) values ('zzP1','amazon','title','x','AI'); insert into out(k,v) values ('無い売り場','入った（NG）');
exception when check_violation then insert into out(k,v) values ('無い売り場','断られた'); end $$;
update public.ec_fields set state = '確認済み', checked_by = 'にせ' where product_id = 'zzP1' and channel = 'lazada' and key = 'hs_code';
insert into out(k,v) select '確かめた人はDBが入れる', checked_by || '／' || (checked_at is not null) from public.ec_fields where key = 'hs_code';
update public.ec_fields set source = '人が見直した', checked_by = 'にせ' where key = 'hs_code';
insert into out(k,v) select '確かめた人は書き換えられない', checked_by from public.ec_fields where key = 'hs_code';
update public.ec_fields set state = '推測' where key = 'hs_code';
insert into out(k,v) select '推測に戻すと確かめた印が消える', '「' || checked_by || '」' || (checked_at is null) from public.ec_fields where key = 'hs_code';

-- 日本エージェンシー（partner）
select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',false);
insert into out(k,v) select 'partner 見える行', (select count(*) from public.ec_items) || '・' || (select count(*) from public.ec_copies) || '・' || (select count(*) from public.ec_fields);
do $$ begin insert into public.ec_items (product_id) values ('zzP1'); insert into out(k,v) values ('partner 足す','入った（NG）');
exception when insufficient_privilege or unique_violation then insert into out(k,v) values ('partner 足す', 'insufficient_privilege / 断られた'); end $$;
update public.ec_fields set value = 'x' where product_id = 'zzP1';
insert into out(k,v) values ('partner 直す（0行に効く）', 'OK');
-- ログインなし
reset role; set role anon; select set_config('request.jwt.claims','{}',false);
do $$ begin perform 1 from public.ec_items; insert into out(k,v) values ('ログインなし 読む','読めた（NG）');
exception when insufficient_privilege then insert into out(k,v) values ('ログインなし 読む','断られた'); end $$;
reset role;
insert into out(k,v) select 'partner が直そうとした値は変わらない', value from public.ec_fields where key = 'title';

\o
select n, k, v from out order by n;
\o /dev/null
delete from public.ec_copies where product_id = 'zzP1'; delete from public.ec_fields where product_id = 'zzP1'; delete from public.ec_items where product_id = 'zzP1';
delete from public.products where id = 'zzP1'; delete from public.companies where id = 'zzEC';
delete from public.members where email like 'zz-%@example.invalid';
