-- v44（面談の記録と型）の確かめ。試験の行は最後に消す。手元の DB だけで流す
\o /dev/null
create temp table out(n serial, k text, v text); grant all on out to anon, authenticated; grant usage on sequence out_n_seq to anon, authenticated;
insert into public.members (email, name, role) values ('zz-admin@example.invalid','admin試験','admin'), ('zz-partner@example.invalid','partner試験','partner'), ('zz-s1@example.invalid','学生試験1','student');
insert into public.students (id, login_no, auth_email) values ('stZM1','ZZ-M1','zz-s1@example.invalid'), ('stZM2','ZZ-M2','zz-s2@example.invalid');
create function pg_temp.try(name text, q text, want text) returns void language plpgsql as $$
declare n int; got text; begin
  begin execute q; get diagnostics n = row_count; got := case when n > 0 then '通った' else '0行' end;
  exception when insufficient_privilege or check_violation then got := '断られた'; end;
  insert into out(k, v) values (name, case when got = want then 'OK（' || got || '）' else 'NG（' || got || '）' end);
end $$;
grant execute on function pg_temp.try(text, text, text) to anon, authenticated;
set role authenticated; select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
select pg_temp.try('運営：型を入れる', $q$insert into public.meeting_form(items) values ('[{"h":"見本の見出し","q":"見本の問い"}]')$q$, '通った');
select pg_temp.try('運営：型を直接は書き換えない（新しい版を足す）', $q$update public.meeting_form set items = '[]'$q$, '断られた');
select pg_temp.try('運営：記録を入れる', $q$insert into public.student_meetings(student_id, met_on, answers, actions, next_on, created_by) values ('stZM1','2027-04-20','[{"h":"見本の見出し","t":"聞いたこと"}]','[{"who":"学生","what":"店を3つ回る","due":"2027-05-01","done":false}]','2027-05-20','にせの人')$q$, '通った');
select pg_temp.try('入れた人は、ログインの本人になる', $q$select 1 from public.student_meetings where student_id = 'stZM1' and created_by = 'zz-admin@example.invalid'$q$, '通った');
select pg_temp.try('運営：約束を「できた」にする', $q$update public.student_meetings set actions = '[{"who":"学生","what":"店を3つ回る","due":"","done":true}]' where student_id = 'stZM1'$q$, '通った');
select pg_temp.try('別の学生の記録に付けかえても、元の学生のまま', $q$update public.student_meetings set student_id = 'stZM2' where student_id = 'stZM1'$q$, '通った');
select pg_temp.try('　→ 元の学生に残っている', $q$select 1 from public.student_meetings where student_id = 'stZM1'$q$, '通った');
select pg_temp.try('聞いたことに電話番号は断る', $q$update public.student_meetings set answers = '[{"h":"見出し","t":"電話 090-1234-5678"}]'$q$, '断られた');
select pg_temp.try('約束にメールは断る', $q$update public.student_meetings set actions = '[{"who":"学生","what":"a@example.com に送る","due":"","done":false}]'$q$, '断られた');
select pg_temp.try('決めていない担当は断る', $q$update public.student_meetings set actions = '[{"who":"企業","what":"x","due":"","done":false}]'$q$, '断られた');
select pg_temp.try('形が違うものは断る', $q$update public.student_meetings set answers = '{"h":1}'$q$, '断られた');
select pg_temp.try('次回が面談の日より前は断る', $q$update public.student_meetings set next_on = '2027-04-01'$q$, '断られた');
select pg_temp.try('運営：消すことはできない', $q$delete from public.student_meetings$q$, '断られた');
select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',false);
select pg_temp.try('日本エージェンシー：記録は見えない', $q$select 1 from public.student_meetings$q$, '0行'); select pg_temp.try('日本エージェンシー：型は見えない', $q$select 1 from public.meeting_form$q$, '0行');
select set_config('request.jwt.claims','{"email":"zz-s1@example.invalid"}',false);
select pg_temp.try('学生本人：見えない', $q$select 1 from public.student_meetings$q$, '0行'); select pg_temp.try('学生本人：書けない', $q$insert into public.student_meetings(student_id, met_on) values ('stZM1','2027-04-21')$q$, '断られた');
reset role; set role anon; select set_config('request.jwt.claims','{}',false);
select pg_temp.try('ログインなし：断られる', $q$select 1 from public.student_meetings$q$, '断られた');
reset role;
delete from public.students where id like 'stZM%'; delete from public.members where email like 'zz-%@example.invalid'; delete from public.meeting_form where items @> '[{"h":"見本の見出し"}]';
insert into out(k,v) select '片づけ（学生を消すと一緒に消える）', case when not exists (select 1 from public.student_meetings where student_id like 'stZM%') then 'OK' else 'NG' end;
\o
select k || ' → ' || v as "v44" from out order by n;
