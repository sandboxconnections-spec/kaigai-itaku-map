-- v37（公募ページが無くなった記録）の確かめ。手元の DB だけで流す。試験の行は最後に消す
\o /dev/null
create temp table out(n serial, k text, v text);
insert into public.cases(id, pref, org, title, cat, url) values ('t37', '17', '試験の県', '試験の公募', '展示会', 'https://example.jp/a.pdf');
insert into out(k,v) select 'はじめは空', case when link_state = '' and link_checked_at is null then 'OK' else 'NG' end from public.cases where id = 't37';
update public.cases set link_state = 'gone', link_checked_at = now() where id = 't37';
update public.cases set deadline = '2027-01-31' where id = 't37';
insert into out(k,v) select '締切を直しても状態は残る', case when link_state = 'gone' then 'OK' else 'NG' end from public.cases where id = 't37';
update public.cases set url = 'https://example.jp/b.pdf' where id = 't37';
insert into out(k,v) select 'URL を替えたら状態が消える', case when link_state = '' and link_checked_at is null then 'OK' else 'NG' end from public.cases where id = 't37';
do $$ begin
  begin update public.cases set link_state = 'x' where id = 't37'; insert into out(k,v) values ('決めた言葉のほかは入らない', 'NG');
  exception when check_violation then insert into out(k,v) values ('決めた言葉のほかは入らない', 'OK'); end;
end $$;
insert into out(k,v) select 'service_role：' || c || case when want then ' は書き換えられる' else ' は書き換えられない' end, case when has_column_privilege('service_role', 'public.cases', c, 'UPDATE') = want then 'OK' else 'NG' end
from (values ('link_state', true), ('link_checked_at', true), ('title', false), ('url', false)) t(c, want);
insert into out(k,v) select 'service_role：消せない', case when has_table_privilege('service_role', 'public.cases', 'DELETE') then 'NG' else 'OK' end;
delete from public.cases where id = 't37';
insert into out(k,v) select '片づけ', case when count(*) = 0 then 'OK' else 'NG' end from public.cases where id = 't37';
\o
select k || ' → ' || v as "v37" from out order by n;
