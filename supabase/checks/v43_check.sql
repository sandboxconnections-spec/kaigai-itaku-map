-- v43（活動報告の自動リマインド）の確かめ。試験の行は最後に消す。手元の DB だけで流す
\o /dev/null
create temp table out(n serial, k text, v text); grant all on out to anon, authenticated, service_role; grant usage on sequence out_n_seq to anon, authenticated, service_role;
create function pg_temp.eq(name text, got text, want text) returns void language sql as $$ insert into out(k, v) values (name, case when got is not distinct from want then 'OK（' || coalesce(got, '空') || '）' else 'NG（' || coalesce(got, '空') || ' ／ 正しくは ' || coalesce(want, '空') || '）' end) $$;
create function pg_temp.try(name text, q text, want text) returns void language plpgsql as $$
declare got text; begin
  begin execute q; got := '通った'; exception when others then got := '断られた'; end; perform pg_temp.eq(name, got, want);
end $$;
grant execute on function pg_temp.eq(text, text, text), pg_temp.try(text, text, text) to anon, authenticated, service_role;
insert into public.members (email, name, role) values ('zz-admin@example.invalid','admin試験','admin'), ('zz-partner@example.invalid','partner試験','partner'), ('zz-a@example.invalid','学生A試験','student');
-- 基準：2027-01-20 12:00 UTC ＝ タイ 19時・インド 17:30・日本 21時
insert into public.students (id, login_no, auth_email, return_date, timezone, active) values
  ('stZZA','ZZ-A','zz-a@example.invalid', null, 'Asia/Bangkok', true),  ('stZZB','ZZ-B','zz-b@example.invalid', null, 'Asia/Bangkok', true),
  ('stZZC','ZZ-C','zz-c@example.invalid', null, 'Asia/Kolkata', true),  ('stZZD','ZZ-D','zz-d@example.invalid', null, 'Asia/Bangkok', true),
  ('stZZE','ZZ-E','zz-e@example.invalid', null, 'Asia/Bangkok', true),  ('stZZF','ZZ-F','zz-f@example.invalid', '2027-01-19', 'Asia/Bangkok', true),
  ('stZZG','ZZ-G','zz-g@example.invalid', null, 'Asia/Bangkok', true),  ('stZZH','ZZ-H','zz-h@example.invalid', null, 'Asia/Bangkok', true),
  ('stZZI','ZZ-I','zz-i@example.invalid', '2027-01-20', 'Asia/Bangkok', true), ('stZZJ','ZZ-J','zz-j@example.invalid', null, 'Asia/Bangkok', false);
insert into public.daily_reports (student_id, report_date, body, is_off) values
  ('stZZA','2027-01-19','きのう',false), ('stZZB','2027-01-17','3日前',false), ('stZZC','2027-01-19','きのう',false), ('stZZD','2027-01-20','本日は休み',true),
  ('stZZF','2027-01-18','帰国した',false), ('stZZG','2027-01-12','8日前',false), ('stZZH','2027-01-19','きのう',false), ('stZZI','2027-01-19','帰国の日',false), ('stZZJ','2027-01-19','止めた',false);
insert into public.web_push_subs (endpoint, student_id, p256dh, auth)
  select 'https://fcm.googleapis.com/fcm/send/zz' || x || i, 'stZZ' || x, repeat('B', 60), repeat('a', 22) from unnest(array['A','B','C','D','E','F','G','I','J']) x, generate_series(1, case when x = 'A' then 2 else 1 end) i;
select pg_temp.eq('学生ごとの状態', (select string_agg(right(student_id, 1) || ' ' || state || missed, '・' order by student_id) from public.report_remind_base('2027-01-20 12:00+00') where student_id like 'stZZ%'),
  'A auto0・B auto2・C auto0・D done0・E never0・F home1・G stopped7・H nopush0・I auto0');
update public.report_remind_settings set enabled = false, hour = 18;
select pg_temp.eq('はじめはオフ：だれにも送らない', (select count(*)::text from public.report_remind_take('2027-01-20 12:00+00')), '0');

set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',false);
select pg_temp.try('日本エージェンシー：見る', 'select public.report_remind_view()', '断られた'); select pg_temp.try('日本エージェンシー：オンにする', 'select public.set_report_remind(true, 18)', '断られた');
select set_config('request.jwt.claims','{"email":"zz-a@example.invalid"}',false);
select pg_temp.try('学生：見る', 'select public.report_remind_view()', '断られた'); select pg_temp.try('学生：宛先を取る', 'select * from public.report_remind_take()', '断られた'); select pg_temp.try('学生：表を直接読む', 'select * from public.report_reminders', '断られた');
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
select pg_temp.try('運営：宛先は取れない（送る関数だけ）', 'select * from public.report_remind_take()', '断られた'); select pg_temp.try('運営：状態を直接は呼べない', 'select * from public.report_remind_base(now())', '断られた');
select pg_temp.try('運営：23時は断る', 'select public.set_report_remind(true, 23)', '断られた'); select pg_temp.try('運営：18時でオン', 'select public.set_report_remind(true, 18)', '通った');
reset role; set role anon; select set_config('request.jwt.claims','{}',false);
select pg_temp.try('ログインなし：宛先を取る', 'select * from public.report_remind_take()', '断られた'); select pg_temp.try('ログインなし：見る', 'select public.report_remind_view()', '断られた');
reset role; set role service_role;
select pg_temp.eq('時刻の前（タイ 17:59）は送らない', (select count(*)::text from public.report_remind_take('2027-01-20 10:59+00') where student_id like 'stZZ%'), '0');
select pg_temp.eq('タイ 19時：A（2台）・B（2日空いた）・I（帰国の日）。インドはまだ 17:30', (select string_agg(right(student_id, 1) || ' ' || kind, '・' order by student_id, endpoint) from public.report_remind_take('2027-01-20 12:00+00') where student_id like 'stZZ%'), 'A report・A report・B gap・I report');
select pg_temp.eq('同じ日にもう一度動いても送らない', (select count(*)::text from public.report_remind_take('2027-01-20 12:30+00') where student_id like 'stZZ%' and student_id <> 'stZZC'), '0');
select pg_temp.try('結果を残す', $q$select public.report_remind_done(array['https://fcm.googleapis.com/fcm/send/zzA1'], array['https://fcm.googleapis.com/fcm/send/zzB1'], '[{"student_id":"stZZA","report_date":"2027-01-20","result":"1台に送った"}]')$q$, '通った');
reset role;
select pg_temp.eq('タイ 21時：もう送らない。インド 19:31：送る', (select string_agg(right(student_id, 1), '・') from public.report_remind_take('2027-01-21 14:01+00') where student_id like 'stZZ%'), 'C');
select pg_temp.eq('もう無い宛先は消える', (select count(*)::text from public.web_push_subs where endpoint like '%zzB1'), '0');
select pg_temp.eq('結果の一言', (select result from public.report_reminders where student_id = 'stZZA' and report_date = '2027-01-20'), '1台に送った');
update public.report_reminders set sent_at = now() - interval '1 hour' where student_id = 'stZZA';
insert into public.daily_reports (student_id, report_date, body) values ('stZZA','2027-01-20','知らせのあと');
set role authenticated; select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
select pg_temp.eq('効き目：知らせた1・そのあと報告1', (select (j->>'sent14') || '・' || (j->>'back14') from public.report_remind_view() j), '1・1');
reset role;
delete from public.students where id like 'stZZ%'; delete from public.members where email like 'zz-%@example.invalid'; update public.report_remind_settings set enabled = false, hour = 18, updated_by = '';
select pg_temp.eq('片づけ', (select count(*)::text from public.report_reminders where student_id like 'stZZ%'), '0');
\o
select k || ' → ' || v as "v43" from out order by n;
