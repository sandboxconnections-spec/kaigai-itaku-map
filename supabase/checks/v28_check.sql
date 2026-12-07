-- v28（自分で登録 → admin が承認・停止）の確かめ。試験用の行は最後に消す
-- 手元の DB だけで流す（auth.uid() の代わりが要る：request.jwt.claims の sub を返すもの）
create temp table out(n serial, k text, v text); grant all on out to anon, authenticated; grant usage on sequence out_n_seq to anon, authenticated;
insert into public.members (email, name, org, role) values
  ('zz-admin@example.invalid','admin試験','SandBoxConnections','admin'),
  ('zz-admin2@example.invalid','admin試験2','SandBoxConnections','admin'),
  ('zz-partner@example.invalid','partner試験','協力会社','partner'),
  ('zz-st@students.crossborder.invalid','学生試験','学生','student');
insert into public.fairs (id, name) values ('zzF1', '試験の展示会');
set role authenticated;

-- 知らない人A：登録して申し込む
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000a1","email":"zz-new@example.invalid"}',false);
insert into public.member_requests (email, name, org, note) values ('zz-new@example.invalid','新しい人','どこかの会社','ベータに参加');
insert into out(k,v) select '知らない人A 申し込んだあと', '自分の申し込み' || count(*) || '件・状態' || max(status) || '・is_member=' || public.is_member() from public.member_requests;
insert into out(k,v) select '知らない人A 中身（展示会・インポーター・参加企業・メンバー）', (select count(*) from public.fairs) || '・' || (select count(*) from public.importers) || '・' || (select count(*) from public.projects) || '・' || (select count(*) from public.members);
do $$ begin insert into public.member_requests (email, name) values ('zz-other@example.invalid','他人のアドレス'); insert into out(k,v) values ('知らない人A 2通目（自分のIDで別アドレス）','入った（NG）');
exception when others then insert into out(k,v) values ('知らない人A 2通目（自分のIDで別アドレス）','断られた'); end $$;
do $$ begin update public.member_requests set status = '承認'; insert into out(k,v) values ('知らない人A 自分で「承認」に変える','変わった（NG）');
exception when others then insert into out(k,v) values ('知らない人A 自分で「承認」に変える','断られた'); end $$;
do $$ begin perform public.decide_member_request('00000000-0000-0000-0000-0000000000a1','承認','admin'); insert into out(k,v) values ('知らない人A 自分を承認する関数','通った（NG）');
exception when others then insert into out(k,v) values ('知らない人A 自分を承認する関数','断られた：' || sqlerrm); end $$;

-- 知らない人B：状態を「承認」にして出そうとする → 断られる。ふつうに出し直す
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000b1","email":"zz-new2@example.invalid"}',false);
do $$ begin insert into public.member_requests (email, name, status) values ('zz-new2@example.invalid','B','承認'); insert into out(k,v) values ('知らない人B 「承認」で出す','入った（NG）');
exception when others then insert into out(k,v) values ('知らない人B 「承認」で出す','断られた'); end $$;
insert into public.member_requests (email, name) values ('zz-new2@example.invalid','B');
insert into out(k,v) select '知らない人B 見える申し込み', count(*) || '件（自分の分だけ）' from public.member_requests;

-- 学生と同じアドレスで申し込む人C（学生の行を書き換えさせない）
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000c1","email":"zz-st@students.crossborder.invalid"}',false);
insert into public.member_requests (email, name) values ('zz-st@students.crossborder.invalid','学生のふり');

-- partner：決められない
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000e1","email":"zz-partner@example.invalid"}',false);
insert into out(k,v) select 'partner 見える申し込み', count(*) || '件' from public.member_requests;
do $$ begin perform public.decide_member_request('00000000-0000-0000-0000-0000000000a1','承認','admin'); insert into out(k,v) values ('partner 承認する','通った（NG）');
exception when others then insert into out(k,v) values ('partner 承認する','断られた：' || sqlerrm); end $$;
do $$ begin perform public.set_member_active('zz-admin2@example.invalid', false); insert into out(k,v) values ('partner admin を停止する','通った（NG）');
exception when others then insert into out(k,v) values ('partner admin を停止する','断られた：' || sqlerrm); end $$;

-- admin：見て、決める
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000d1","email":"zz-admin@example.invalid"}',false);
insert into out(k,v) select 'admin 見える申し込み', count(*) || '件' from public.member_requests where email like 'zz-%';
insert into out(k,v) select 'admin A を partner で承認', public.decide_member_request('00000000-0000-0000-0000-0000000000a1','承認','partner');
insert into out(k,v) select 'admin B を停止（承認しない）', public.decide_member_request('00000000-0000-0000-0000-0000000000b1','停止');
insert into out(k,v) select 'admin 学生と同じアドレスの申し込みを admin で承認', public.decide_member_request('00000000-0000-0000-0000-0000000000c1','承認','admin');
insert into out(k,v) select 'admin そのあとの学生の行', role || '・' || name from public.members where email = 'zz-st@students.crossborder.invalid';
do $$ begin perform public.decide_member_request('00000000-0000-0000-0000-0000000000a1','承認','student'); insert into out(k,v) values ('admin 役割 student で承認','通った（NG）');
exception when others then insert into out(k,v) values ('admin 役割 student で承認','断られた：' || sqlerrm); end $$;
do $$ begin perform public.set_member_active('zz-admin@example.invalid', false); insert into out(k,v) values ('admin 自分を停止','通った（NG）');
exception when others then insert into out(k,v) values ('admin 自分を停止','断られた：' || sqlerrm); end $$;
do $$ begin perform public.set_member_active('zz-st@students.crossborder.invalid', false); insert into out(k,v) values ('admin 学生をここで停止','通った（NG）');
exception when others then insert into out(k,v) values ('admin 学生をここで停止','断られた：' || sqlerrm); end $$;

select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000a1","email":"zz-new@example.invalid"}',false);
insert into out(k,v) select 'A 承認のあと', 'my_role=' || coalesce(public.my_role(),'なし') || '・is_member=' || public.is_member() || '・is_internal=' || public.is_internal() || '・展示会' || (select count(*) from public.fairs) || '件';
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000b1","email":"zz-new2@example.invalid"}',false);
insert into out(k,v) select 'B 停止のあと', 'is_member=' || public.is_member() || '・展示会' || (select count(*) from public.fairs) || '件';
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000c1","email":"zz-st@students.crossborder.invalid"}',false);
insert into out(k,v) select '学生 承認のあとも学生のまま', 'is_student=' || public.is_student() || '・is_member=' || public.is_member() || '・is_internal=' || public.is_internal();

-- admin が A を停止 → すぐ見えなくなる → 戻す
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000d1","email":"zz-admin@example.invalid"}',false);
select public.set_member_active('zz-new@example.invalid', false);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000a1","email":"zz-new@example.invalid"}',false);
insert into out(k,v) select 'A 停止のあと', 'is_member=' || public.is_member() || '・展示会' || (select count(*) from public.fairs) || '件・メンバー' || (select count(*) from public.members) || '件';
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000d1","email":"zz-admin@example.invalid"}',false);
select public.set_member_active('zz-new@example.invalid', true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000a1","email":"zz-new@example.invalid"}',false);
insert into out(k,v) select 'A 戻したあと', 'is_member=' || public.is_member();

-- 前からの admin2 を停止 → admin の権限も消える
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000d1","email":"zz-admin@example.invalid"}',false);
select public.set_member_active('zz-admin2@example.invalid', false);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000d2","email":"zz-admin2@example.invalid"}',false);
insert into out(k,v) select '前からの admin2 停止のあと', 'is_internal=' || public.is_internal() || '・申し込み' || (select count(*) from public.member_requests) || '件が見える・国内案件' || (select count(*) from public.cases) || '件';
do $$ begin perform public.set_member_active('zz-admin@example.invalid', false); insert into out(k,v) values ('停止中の admin2 が admin を停止','通った（NG）');
exception when others then insert into out(k,v) values ('停止中の admin2 が admin を停止','断られた'); end $$;

-- ログインなし
reset role; set role anon;
select set_config('request.jwt.claims','',false);
do $$ begin perform count(*) from public.member_requests; insert into out(k,v) values ('ログインなし 申し込みを読む','読めた（NG）');
exception when others then insert into out(k,v) values ('ログインなし 申し込みを読む','断られた'); end $$;

reset role;
select k as "確かめたこと", v as "結果" from out order by n;
delete from public.member_requests where email like 'zz-%';
delete from public.members where email like 'zz-%';
delete from public.fairs where id = 'zzF1';
