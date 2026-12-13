-- v33（報告書・営業資料の材料）の確かめ。試験用の行は最後に消す。手元の DB だけで流す
-- 期待：「OK」で始まる行だけが出る。「NG」が1つでもあれば失敗
\o /dev/null
create temp table out(n serial, k text, v text); grant all on out to anon, authenticated; grant usage on sequence out_n_seq to anon, authenticated;
insert into public.members (email, name, role) values ('zz-admin@example.invalid','admin試験','admin'), ('zz-partner@example.invalid','partner試験','partner'), ('zz-s1@example.invalid','学生試験','student');
insert into public.students (id, login_no, auth_email, display_name) values ('zzs1','9990001','zz-s1@example.invalid','試験学生');
insert into public.companies (id, name, name_norm, origin) values ('zzA','試験A社','試験a社','参加企業');
insert into public.projects (id, client_name, company_id, country, fiscal_year, stage) values ('zzA1','試験A社','zzA','タイ',public.current_fy(),'STEP1');
insert into public.project_students (project_id, student_id) values ('zzA1','zzs1');

-- 0. 今の形の行がそのまま通る（新しい列は既定値）
insert into public.research_records (id, project_id, kind, findings) values ('zzr0','zzA1','インタビュー','今までの記録');
insert into public.sales_decks (id, project_id, country) values ('zzd1','zzA1','タイ');
insert into out(k,v) select 'OK 今までの記録と営業資料が入る', venue_type || '/' || interest || '/' || conditions::text || ' / ' || (select template_version || ' ' || brand_colors::text from public.sales_decks where id='zzd1') from public.research_records where id='zzr0';

-- 1. 打ち合わせの記録
insert into public.research_records (id, project_id, kind, venue_type, counterpart_role, interest, conditions, next_step, consent)
values ('zzr1','zzA1','打ち合わせ','スーパー','仕入れの担当','高','{"price":"小売 129バーツまで","lot":"1ケース24本"}','{"who":"SBC","what":"見本を送る","due":"2027-08-01"}','{"recording":false,"photo":true,"in_store_photo":true,"store_name":false}');
insert into out(k,v) select 'OK 打ち合わせが入る', kind || ' ' || venue_type || ' ' || interest from public.research_records where id='zzr1';
do $$ begin insert into public.research_records (project_id, kind, conditions) values ('zzA1','打ち合わせ','{"name":"相手の氏名"}'); insert into out(k,v) values ('NG 決めていない項目（氏名）が入った','');
exception when check_violation then insert into out(k,v) values ('OK 決めていない項目は断られる','conditions に name'); end $$;
do $$ begin insert into public.research_records (project_id, kind, interest) values ('zzA1','打ち合わせ','とても高い'); insert into out(k,v) values ('NG 度合いが自由に入った','');
exception when check_violation then insert into out(k,v) values ('OK 取り扱いたい度合いは 高・中・低 だけ',''); end $$;
do $$ begin insert into public.research_plan_items (project_id, kind, topic) values ('zzA1','打ち合わせ','小売店との打ち合わせ'); insert into out(k,v) values ('OK 調査計画にも打ち合わせを置ける','');
exception when others then insert into out(k,v) values ('NG 調査計画に打ち合わせを置けない', sqlerrm); end $$;

-- 2. 学生：自分の打ち合わせの記録は出せる。写真の選択・報告書の下書きは見えない
set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-s1@example.invalid"}',false);
do $$ begin insert into public.research_records (id, project_id, kind, student_id, venue_type, interest) values ('zzr2','zzA1','打ち合わせ','zzs1','百貨店','中'); insert into out(k,v) values ('OK 学生が打ち合わせを記録できる','');
exception when others then insert into out(k,v) values ('NG 学生が打ち合わせを記録できない', sqlerrm); end $$;
reset role;
insert into public.photo_uses (id, project_id, source_table, source_id, photo_path) values ('zzp0','zzA1','field_observations','zzo1','zzs1/a.jpg');
insert into public.report_drafts (id, project_id) values ('zzq0','zzA1');
set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-s1@example.invalid"}',false);
insert into out(k,v) select case when count(*) = 0 then 'OK 学生には写真の選択が見えない' else 'NG 学生に写真の選択が見える' end, count(*)::text from public.photo_uses;
insert into out(k,v) select case when count(*) = 0 then 'OK 学生には報告書の下書きが見えない' else 'NG 学生に報告書の下書きが見える' end, count(*)::text from public.report_drafts;
reset role;
delete from public.report_drafts where id = 'zzq0';

-- 3. 運営：写真の選択は2つの印がないと「使う」にできない
set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
do $$ begin update public.photo_uses set use_report = true where id = 'zzp0'; insert into out(k,v) values ('NG 印なしで「報告書に使う」にできた','');
exception when check_violation then insert into out(k,v) values ('OK 印なしでは「使う」にできない',''); end $$;
do $$ begin update public.photo_uses set use_report = true, no_faces = true where id = 'zzp0'; insert into out(k,v) values ('NG 店の了解なしで「使う」にできた','');
exception when check_violation then insert into out(k,v) values ('OK 店の了解の印がないと「使う」にできない',''); end $$;
update public.photo_uses set use_report = true, use_deck = true, no_faces = true, store_ok = true, caption = '試験の棚', project_id = 'zzZZ' where id = 'zzp0';
insert into out(k,v) select case when use_report and use_deck and project_id = 'zzA1' and chosen_by = 'zz-admin@example.invalid' then 'OK 2つの印で使える・調査は付け替えられない・選んだ人が残る' else 'NG 写真の選択の保存' end, project_id || ' ' || chosen_by from public.photo_uses where id = 'zzp0';

-- 4. 運営：報告書の下書き。調査1件に1つ
insert into public.report_drafts (id, project_id, content) values ('zzq1','zzA1','{"pages":{"P2":{"conclusion":"試験の結論"}}}');
do $$ begin insert into public.report_drafts (project_id) values ('zzA1'); insert into out(k,v) values ('NG 同じ調査に下書きが2つできた','');
exception when unique_violation then insert into out(k,v) values ('OK 調査1件に下書きは1つ',''); end $$;
update public.report_drafts set status = '確認済み', updated_by = 'だれか' where id = 'zzq1';
insert into out(k,v) select case when status = '確認済み' and updated_by = 'zz-admin@example.invalid' then 'OK 下書きを確認済みにでき、直した人は DB が入れる' else 'NG 下書きの保存' end, updated_by from public.report_drafts where id = 'zzq1';

-- 5. 営業資料の型と色
update public.sales_decks set template_version = 'v2', brand_colors = array['#004CA1','#FFF100'] where id = 'zzd1';
insert into out(k,v) select 'OK 型 v2 と企業の色を入れられる', template_version || ' ' || brand_colors::text from public.sales_decks where id = 'zzd1';
do $$ begin update public.sales_decks set brand_colors = array['#004CA1','#FFF100','#DE0816','#000000'] where id = 'zzd1'; insert into out(k,v) values ('NG 色が4つ入った','');
exception when check_violation then insert into out(k,v) values ('OK 色は3つまで',''); end $$;
do $$ begin update public.sales_decks set brand_colors = array['blue'] where id = 'zzd1'; insert into out(k,v) values ('NG 色の書き方が自由に入った','');
exception when check_violation then insert into out(k,v) values ('OK 色は #RRGGBB だけ',''); end $$;

-- 6. 企業の写真：置き場所は企業のフォルダだけ
insert into public.company_photos (id, company_id, kind, path, use_ok) values ('zzc1','zzA','ロゴ','zzA/logo.png', true);
do $$ begin insert into public.company_photos (company_id, kind, path) values ('zzA','工場','ほかの企業/factory.jpg'); insert into out(k,v) values ('NG ほかのフォルダの写真を登録できた','');
exception when check_violation then insert into out(k,v) values ('OK 企業の写真は企業のフォルダだけ',''); end $$;
insert into out(k,v) select 'OK 企業の写真を登録・登録した人が残る', created_by from public.company_photos where id = 'zzc1';
insert into storage.objects (bucket_id, name) values ('company-assets','zzA/logo.png');
insert into out(k,v) values ('OK 運営は company-assets に置ける','');

-- 7. 納品日を入れると、消す日が1年後に決まる
insert into out(k,v) select 'OK 納品から1年', public.mark_report_delivered('zzA1', date '2027-09-30')::text;
insert into out(k,v) select case when p.delete_after = date '2028-09-30' and c.delete_after = date '2028-09-30' and d.delivered_on = date '2027-09-30' then 'OK 写真の選択・企業の写真・下書きに日付が入る' else 'NG 消す日' end,
  p.delete_after::text || ' / ' || c.delete_after::text || ' / ' || d.delivered_on::text
  from public.photo_uses p, public.company_photos c, public.report_drafts d where p.id='zzp0' and c.id='zzc1' and d.project_id='zzA1';

-- 8. 日本エージェンシー（partner）：見るだけ
select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',false);
insert into out(k,v) select case when count(*) = 1 then 'OK partner は報告書の下書きを見られる' else 'NG partner が下書きを見られない' end, count(*)::text from public.report_drafts where project_id = 'zzA1';
insert into out(k,v) select case when count(*) = 1 then 'OK partner は営業資料を見られる' else 'NG partner が営業資料を見られない' end, count(*)::text from public.sales_decks where id = 'zzd1';
insert into out(k,v) select case when count(*) = 1 then 'OK partner は企業の写真の一覧を見られる' else 'NG' end, count(*)::text from public.company_photos where company_id = 'zzA';
insert into out(k,v) select case when count(*) = 0 then 'OK partner には学生の写真の選択が見えない' else 'NG partner に写真の選択が見える' end, count(*)::text from public.photo_uses;
do $$ declare k int; begin update public.report_drafts set content = '{"x":1}' where project_id = 'zzA1'; get diagnostics k = row_count;
  insert into out(k,v) values (case when k = 0 then 'OK partner は下書きを直せない' else 'NG partner が下書きを直せた' end, k::text || '件'); end $$;
do $$ declare k int; begin update public.sales_decks set status = '確認済み' where id = 'zzd1'; get diagnostics k = row_count;
  insert into out(k,v) values (case when k = 0 then 'OK partner は営業資料を直せない（v33 から）' else 'NG partner が営業資料を直せた' end, k::text || '件'); end $$;
do $$ begin insert into public.report_drafts (project_id) values ('zzA1'); insert into out(k,v) values ('NG partner が下書きを作れた','');
exception when others then insert into out(k,v) values ('OK partner は下書きを作れない', sqlstate); end $$;
do $$ begin insert into public.company_photos (company_id, kind, path) values ('zzA','商品','zzA/p.jpg'); insert into out(k,v) values ('NG partner が企業の写真を登録できた','');
exception when others then insert into out(k,v) values ('OK partner は企業の写真を登録できない', sqlstate); end $$;
do $$ begin insert into storage.objects (bucket_id, name) values ('company-assets','zzA/x.png'); insert into out(k,v) values ('NG partner が company-assets に置けた','');
exception when others then insert into out(k,v) values ('OK partner は company-assets に置けない', sqlstate); end $$;
insert into out(k,v) select case when count(*) = 1 then 'OK partner は company-assets を読める' else 'NG' end, count(*)::text from storage.objects where bucket_id = 'company-assets';
do $$ begin perform public.mark_report_delivered('zzA1'); insert into out(k,v) values ('NG partner が納品日を入れられた','');
exception when others then insert into out(k,v) values ('OK partner は納品日を入れられない', sqlerrm); end $$;

-- 9. ログインなし
reset role; set role anon;
select set_config('request.jwt.claims','',false);
insert into out(k,v) select case when (select count(*) from public.report_drafts) + (select count(*) from public.photo_uses) + (select count(*) from public.company_photos) = 0 then 'OK ログインなしは何も見えない' else 'NG ログインなしで見える' end, '';
reset role;

-- 後片づけ
delete from storage.objects where bucket_id = 'company-assets' and name like 'zzA/%';
delete from public.projects where id = 'zzA1'; delete from public.companies where id = 'zzA';
delete from public.students where id = 'zzs1'; delete from public.members where email like 'zz-%@example.invalid';
\o
select k, v from out order by n;
select case when count(*) = 0 then '後片づけ OK' else '後片づけ NG' end from public.report_drafts where project_id like 'zz%';
