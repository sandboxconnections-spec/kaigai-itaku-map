-- v45（企業概要・打ち合わせ・名刺）の確かめ。試験の行は最後に消す。手元の DB だけで流す
\o /dev/null
create temp table out(n serial, k text, v text); grant all on out to anon, authenticated; grant usage on sequence out_n_seq to anon, authenticated;
insert into public.members (email, name, role) values ('zz-admin@example.invalid','admin試験','admin'), ('zz-partner@example.invalid','partner試験','partner'), ('zz-s1@example.invalid','学生試験1','student');
insert into public.companies (id, name, name_norm) values ('zzc45', '試験の会社45', '試験の会社45');
insert into public.projects (id, client_name, stage, company_id) values ('zz45', '試験の会社45', 'STEP3', 'zzc45');
insert into public.students (id, login_no, auth_email) values ('zzs1','ZZ-9001','zz-s1@example.invalid'); insert into public.project_students (project_id, student_id) values ('zz45','zzs1');
create function pg_temp.try(name text, q text, want text) returns void language plpgsql as $$
declare n int; got text; begin
  begin execute q; get diagnostics n = row_count; got := case when n > 0 then '通った' else '0行' end;
  exception when insufficient_privilege or check_violation then got := '断られた'; when unique_violation then got := '重なり'; end;
  insert into out(k, v) values (name, case when got = want then 'OK（' || got || '）' else 'NG（' || got || '）' end);
end $$;
grant execute on function pg_temp.try(text, text, text) to anon, authenticated;
set role authenticated; select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
select pg_temp.try('運営：企業概要を入れる', $q$insert into public.company_profiles(company_id, body, source_url, status) values ('zzc45','{"business":"食品の製造","points":["a"],"goods":[{"name":"カレー","n":8},{"name":"スープ","n":null}],"rows":[{"item":"品質","text":"専用ライン","src":"https://example.com/2026/0901234567890/"}]}','https://example.com','確認済み')$q$, '通った');
select pg_temp.try('はじめから「確認済み」では入らない', $q$select 1 from public.company_profiles where company_id = 'zzc45' and status = '下書き' and checked_by = ''$q$, '通った');
select pg_temp.try('確かめると、本人の名前が残る', $q$update public.company_profiles set status = '確認済み', checked_by = 'にせの人' where company_id = 'zzc45'$q$, '通った');
select pg_temp.try('　→ ログインの本人', $q$select 1 from public.company_profiles where checked_by = 'zz-admin@example.invalid' and checked_at is not null$q$, '通った');
select pg_temp.try('中身を直すと、下書きに戻る', $q$update public.company_profiles set body = body || '{"lead":"主力はカレー"}' where company_id = 'zzc45'$q$, '通った');
select pg_temp.try('　→ 下書き', $q$select 1 from public.company_profiles where status = '下書き' and checked_at is null$q$, '通った');
select pg_temp.try('企業概要に電話番号は断る', $q$update public.company_profiles set body = '{"lead":"電話 076-123-4567"}'$q$, '断られた');
select pg_temp.try('企業概要にメールは断る', $q$update public.company_profiles set body = '{"points":["a@example.com"]}'$q$, '断られた');
select pg_temp.try('決めていない項目は断る', $q$update public.company_profiles set body = '{"president":"氏名"}'$q$, '断られた');
select pg_temp.try('出典が http で始まらないものは断る', $q$update public.company_profiles set body = '{"rows":[{"item":"a","text":"b","src":"javascript:alert(1)"}]}'$q$, '断られた');
select pg_temp.try('運営：枠と報告会の日を入れる', $q$insert into public.project_meets(project_id, wk, wd, tm, moved, final_on) values ('zz45',3,5,'09:00','{"2027-08":"2027-08-27"}','2028-02-18')$q$, '通った');
select pg_temp.try('第5・日曜・おかしな時刻は断る', $q$update public.project_meets set wk = 5$q$, '断られた'); select pg_temp.try('　日曜', $q$update public.project_meets set wd = 0$q$, '断られた'); select pg_temp.try('　時刻', $q$update public.project_meets set tm = '25:00'$q$, '断られた');
select pg_temp.try('週だけ・曜日だけは断る', $q$update public.project_meets set wd = null$q$, '断られた');
select pg_temp.try('運営：打ち合わせを残す', $q$insert into public.company_meetings(project_id, met_on, agenda, decisions, next_on, created_by) values ('zz45','2027-06-18','議題','[{"who":"企業","what":"サンプルを送る","due":"2027-06-30","done":false}]','2027-07-16','にせの人')$q$, '通った');
select pg_temp.try('残した人は、ログインの本人', $q$select 1 from public.company_meetings where created_by = 'zz-admin@example.invalid'$q$, '通った');
select pg_temp.try('同じ日の打ち合わせは2つ入らない', $q$insert into public.company_meetings(project_id, met_on) values ('zz45','2027-06-18')$q$, '重なり');
select pg_temp.try('次回が同じ日か前は断る', $q$update public.company_meetings set next_on = '2027-06-18'$q$, '断られた');
select pg_temp.try('約束にメールは断る', $q$update public.company_meetings set decisions = '[{"who":"企業","what":"a@example.com","due":"","done":false}]'$q$, '断られた');
select pg_temp.try('決めていない相手は断る', $q$update public.company_meetings set decisions = '[{"who":"学生","what":"x","due":"","done":false}]'$q$, '断られた');
select pg_temp.try('運営：打ち合わせは消せない', $q$delete from public.company_meetings$q$, '断られた');
select pg_temp.try('運営：名刺を2人分入れる', $q$insert into public.company_contacts(company_id, contact_name, dept, title, email, met_on, is_main) values ('zzc45','見本 太郎','海外事業部','部長','t@example.invalid','2027-04-16',true), ('zzc45','見本 花子','開発部','','h@example.invalid',null,false)$q$, '通った');
select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',false);
select pg_temp.try('日本エージェンシー：概要は見える', $q$select 1 from public.company_profiles$q$, '通った'); select pg_temp.try('日本エージェンシー：概要は直せない', $q$update public.company_profiles set status = '確認済み'$q$, '0行');
select pg_temp.try('日本エージェンシー：打ち合わせは見える・残せる', $q$insert into public.company_meetings(project_id, met_on) values ('zz45','2027-07-16')$q$, '通った'); select pg_temp.try('日本エージェンシー：枠を直せる', $q$update public.project_meets set tm = '10:00'$q$, '通った');
select pg_temp.try('日本エージェンシー：名刺は見えない', $q$select 1 from public.company_contacts$q$, '0行'); select pg_temp.try('日本エージェンシー：名刺は入れられない', $q$insert into public.company_contacts(company_id, contact_name) values ('zzc45','x')$q$, '断られた');
select set_config('request.jwt.claims','{"email":"zz-s1@example.invalid"}',false);
select pg_temp.try('担当の学生：概要', $q$select 1 from public.company_profiles$q$, '0行'); select pg_temp.try('担当の学生：枠', $q$select 1 from public.project_meets$q$, '0行'); select pg_temp.try('担当の学生：打ち合わせ', $q$select 1 from public.company_meetings$q$, '0行'); select pg_temp.try('担当の学生：名刺', $q$select 1 from public.company_contacts$q$, '0行');
reset role; set role anon; select set_config('request.jwt.claims','{}',false);
select pg_temp.try('ログインなし：概要', $q$select 1 from public.company_profiles$q$, '断られた'); select pg_temp.try('ログインなし：打ち合わせ', $q$select 1 from public.company_meetings$q$, '断られた'); select pg_temp.try('ログインなし：名刺', $q$select 1 from public.company_contacts$q$, '断られた');
reset role;
insert into out(k,v) select '名刺の表：ログインなしの権限が無い・表を空にする権限が無い', case when not exists (select 1 from information_schema.role_table_grants where table_name = 'company_contacts' and (grantee = 'anon' or (grantee = 'authenticated' and privilege_type in ('TRUNCATE', 'TRIGGER', 'REFERENCES')))) then 'OK' else 'NG' end;
delete from public.projects where id = 'zz45'; delete from public.companies where id = 'zzc45'; delete from public.students where id = 'zzs1'; delete from public.members where email like 'zz-%@example.invalid';
insert into out(k,v) select '片づけ（企業を消すと、概要も名刺も消える）', case when not exists (select 1 from public.company_profiles where company_id = 'zzc45') and not exists (select 1 from public.company_contacts where company_id = 'zzc45') and not exists (select 1 from public.company_meetings where project_id = 'zz45') then 'OK' else 'NG' end;
\o
select k || ' → ' || v as "v45" from out order by n;
