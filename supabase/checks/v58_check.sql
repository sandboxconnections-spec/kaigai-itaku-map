-- v58 の確かめ。手元の DB だけで流す。終わったら元に戻す
-- 本番の service_role と同じにする（手元の DB だけ）：alter role service_role bypassrls;
begin;
create temp table r (n serial, ok boolean, what text); grant all on r to service_role; grant usage on sequence r_n_seq to service_role;
do $$ declare s text; begin
  begin set local role service_role; insert into public.news_items (id,country,happened_on,title,body,source_name,source_url,status,confirmed_by) values ('zz1','タイ','2026-12-01','見出し','要点','見本','https://example.com/1','確認済み','にせ'); select status into s from public.news_items where id = 'zz1'; reset role; insert into r (ok, what) values (s = '未確認', '自動で足せる。必ず未確認で入る'); exception when others then reset role; insert into r (ok, what) values (false, '足せない：' || sqlerrm); end;
  begin set local role service_role; update public.news_items set status = '確認済み' where id = 'zz1'; reset role; insert into r (ok, what) values (false, '自動で確認済みにできてしまう'); exception when insufficient_privilege then reset role; insert into r (ok, what) values (true, '自動では、確認済みにできない・直せない'); end;
  begin set local role service_role; delete from public.news_items; reset role; insert into r (ok, what) values (false, '消せてしまう'); exception when insufficient_privilege then reset role; insert into r (ok, what) values (true, '自動では、消せない'); end;
end $$;
select case when ok then 'OK ' else 'NG ' end || what from r order by n;
rollback;
