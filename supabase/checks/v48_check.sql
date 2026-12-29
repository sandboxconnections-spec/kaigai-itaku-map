-- v48（1枚のまとめ）の確かめ。v47 の権限が変わっていないかも見る。試験の行は最後に消す。手元の DB だけで流す
\o /dev/null
create temp table out(n serial, k text, v text); grant all on out to anon, authenticated; grant usage on sequence out_n_seq to anon, authenticated;
insert into public.members (email, name, role) values ('zz-admin@example.invalid','admin試験','admin'), ('zz-partner@example.invalid','partner試験','partner'), ('zz-s1@example.invalid','学生試験1','student');
create function pg_temp.try(name text, q text, want text) returns void language plpgsql as $$
declare n int; got text; begin
  begin execute q; get diagnostics n = row_count; got := case when n > 0 then '通った' else '0行' end;
  exception when insufficient_privilege or check_violation then got := '断られた'; end;
  insert into out(k, v) values (name, case when got = want then 'OK（' || got || '）' else 'NG（' || got || '）' end);
end $$;
grant execute on function pg_temp.try(text, text, text) to anon, authenticated;
set role authenticated;
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
select pg_temp.try('運営：入れる', $q$insert into public.subsidies(id, source, title, url, state) values ('jg_zz1','Jグランツ','試験の補助金','https://example.go.jp/','候補')$q$, '通った');
select pg_temp.try('入れるときは、いつも未確認から', $q$select 1 from public.subsidies where id = 'jg_zz1' and state = '未確認'$q$, '通った');
select pg_temp.try('運営：読んだ記録を残す', $q$insert into public.subsidy_runs(kind, created_by) values ('ai','にせの名前')$q$, '通った');
select pg_temp.try('だれが使ったかは、ごまかせない', $q$select 1 from public.subsidy_runs where created_by = 'zz-admin@example.invalid'$q$, '通った');
select pg_temp.try('出どころと番号が合わないと断る', $q$insert into public.subsidies(id, source, title, url) values ('ai_zz1','Jグランツ','x','https://example.go.jp/')$q$, '断られた');
select pg_temp.try('http でないリンクは断る', $q$insert into public.subsidies(id, source, title, url) values ('jg_zz2','Jグランツ','x','javascript:1')$q$, '断られた');
select pg_temp.try('運営：1枚のまとめを入れる', $q$update public.subsidies set sheet = '{"purpose":"試験"}', sheet_on = '2026-12-30' where id = 'jg_zz1'$q$, '通った');
select pg_temp.try('並び（配列）は断る', $q$update public.subsidies set sheet = '[]' where id = 'jg_zz1'$q$, '断られた');
select pg_temp.try('長すぎるものは断る', $q$update public.subsidies set sheet = jsonb_build_object('purpose', repeat('あ', 8001)) where id = 'jg_zz1'$q$, '断られた');
select pg_temp.try('まとめの記録を残す', $q$insert into public.subsidy_runs(kind) values ('sheet')$q$, '通った');
select pg_temp.try('決まっていない記録は断る', $q$insert into public.subsidy_runs(kind) values ('x')$q$, '断られた');
select pg_temp.try('消すことはできない', $q$delete from public.subsidies where id = 'jg_zz1'$q$, '断られた');
select pg_temp.try('記録は直せない', $q$update public.subsidy_runs set kind = 'sync'$q$, '断られた');
select set_config('request.jwt.claims','{"email":"zz-partner@example.invalid"}',false);
select pg_temp.try('日本エージェンシー：見える', $q$select 1 from public.subsidies where id = 'jg_zz1'$q$, '通った');
select pg_temp.try('日本エージェンシー：候補の印を付ける', $q$update public.subsidies set state = '候補' where id = 'jg_zz1'$q$, '通った');
select pg_temp.try('日本エージェンシー：中身は直せない', $q$update public.subsidies set max_yen = 1 where id = 'jg_zz1'$q$, '断られた');
select pg_temp.try('日本エージェンシー：まとめは直せない', $q$update public.subsidies set sheet = '{}' where id = 'jg_zz1'$q$, '断られた');
select pg_temp.try('日本エージェンシー：入れられない', $q$insert into public.subsidies(id, source, title, url) values ('jg_zz3','Jグランツ','x','https://example.go.jp/')$q$, '断られた');
select pg_temp.try('日本エージェンシー：AI 検索の記録は作れない', $q$insert into public.subsidy_runs(kind) values ('ai')$q$, '断られた');
select set_config('request.jwt.claims','{"email":"zz-admin@example.invalid"}',false);
select pg_temp.try('読み直しても、付けた印と付けた人が残る', $q$with u as (insert into public.subsidies(id, source, title, url) values ('jg_zz1','Jグランツ','試験の補助金（新）','https://example.go.jp/') on conflict (id) do update set title = excluded.title, url = excluded.url returning state, state_by) select 1 from u where state = '候補' and state_by = 'zz-partner@example.invalid'$q$, '通った');
select set_config('request.jwt.claims','{"email":"zz-s1@example.invalid"}',false);
select pg_temp.try('学生：見えない', $q$select 1 from public.subsidies$q$, '0行');
select pg_temp.try('学生：印を付けられない', $q$update public.subsidies set state = '対象外'$q$, '0行');
select set_config('request.jwt.claims','{"email":"zz-none@example.invalid"}',false);
select pg_temp.try('登録だけの人：見えない', $q$select 1 from public.subsidy_runs$q$, '0行');
reset role; set role anon; select set_config('request.jwt.claims','{}',false);
select pg_temp.try('ログインなし：断られる', $q$select 1 from public.subsidies$q$, '断られた');
reset role;
delete from public.subsidies where id like 'jg\_zz%'; delete from public.subsidy_runs where created_by like 'zz-%'; delete from public.members where email like 'zz-%@example.invalid';
\o
select k || ' → ' || v as "v48" from out order by n;
