-- v51（あとから届いた報告）の確かめ。手元の DB だけで流す。全部取り消すので、行は残らない
\o /dev/null
begin;
create temp table out(n serial, k text, v text); grant all on out to authenticated; grant usage on sequence out_n_seq to authenticated;
insert into public.members (email, name, org, role) values ('zz-a@students.crossborder.invalid','学生A試験','学生','student'), ('zz-admin@example.invalid','admin試験','SandBoxConnections','admin');
insert into public.students (id, login_no, display_name, auth_email, timezone) values ('stZZA','ZZ-A','学生A試験','zz-a@students.crossborder.invalid','Asia/Bangkok');
create function pg_temp.ck(name text, ok boolean, got text default '') returns void language sql as $$ insert into out(k, v) values (name, case when ok then 'OK' else 'NG' end || case when got = '' then '' else '（' || got || '）' end) $$;
create function pg_temp.d0() returns date language sql as $$ select (now() at time zone 'Asia/Bangkok')::date $$;
create function pg_temp.try(name text, q text, want text) returns void language plpgsql as $$
declare got text; begin begin execute q; got := '通った'; exception when others then got := '断られた：' || sqlerrm; end; insert into out(k, v) values (name, case when got like want || '%' then 'OK' else 'NG' end || '（' || got || '）'); end $$;
grant execute on function pg_temp.ck(text, boolean, text), pg_temp.d0(), pg_temp.try(text, text, text) to authenticated;
set local role authenticated; select set_config('request.jwt.claims','{"email":"zz-a@students.crossborder.invalid"}',true);
insert into public.daily_reports (student_id, body, transcribed_by) values ('stZZA','今日の報告','文字で入力');
select pg_temp.ck('日付なし＝今日（前の画面と同じ）', report_date = pg_temp.d0() and written_at is null) from public.daily_reports where body = '今日の報告';
insert into public.daily_reports (student_id, report_date, body, written_at, created_at, transcribed_by) values ('stZZA', pg_temp.d0() - 1, 'きのうの報告 a@b.co', now() - interval '20 hours', '2000-01-01', '文字で入力');
select pg_temp.ck('きのうの日付で入る', count(*) = 1) from public.daily_reports where report_date = pg_temp.d0() - 1;
select pg_temp.ck('書いた時刻が残り、届いた時刻は今', written_at < now() - interval '19 hours' and created_at > now() - interval '1 minute') from public.daily_reports where report_date = pg_temp.d0() - 1;
select pg_temp.ck('伏せ字も同じ', masked and body not like '%a@b.co%') from public.daily_reports where report_date = pg_temp.d0() - 1;
select pg_temp.try('同じ日に2件は断る', $q$insert into public.daily_reports (student_id, report_date, body) values ('stZZA', pg_temp.d0() - 1, '2件目')$q$, '断られた');
select pg_temp.try('7日前は通る', $q$insert into public.daily_reports (student_id, report_date, body, written_at) values ('stZZA', pg_temp.d0() - 7, '7日前', now() + interval '3 days')$q$, '通った');
select pg_temp.ck('書いた時刻は先にできない', written_at <= now()) from public.daily_reports where report_date = pg_temp.d0() - 7;
select pg_temp.try('8日前は断る', $q$insert into public.daily_reports (student_id, report_date, body) values ('stZZA', pg_temp.d0() - 8, '8日前')$q$, '断られた：7日より前');
select pg_temp.try('先の日付は今日になる＝2件目なので断る', $q$insert into public.daily_reports (student_id, report_date, body) values ('stZZA', pg_temp.d0() + 1, 'あす')$q$, '断られた');
update public.daily_reports set body = '直した', report_date = pg_temp.d0() - 3, written_at = null, created_at = '2000-01-01' where report_date = pg_temp.d0() - 1;
select pg_temp.ck('直しても、日付・書いた時刻・届いた時刻は変わらない', count(*) = 1) from public.daily_reports where body = '直した' and report_date = pg_temp.d0() - 1 and written_at is not null and created_at > now() - interval '1 minute';
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',true);
select pg_temp.ck('運営に読める', count(*) = 3, count(*)::text) from public.daily_reports where student_id = 'stZZA';
reset role;
\o
select k, v from out order by n;
rollback;
