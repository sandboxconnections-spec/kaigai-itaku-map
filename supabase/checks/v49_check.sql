-- v49（定期チェックが展示会の受付の状況を書き直す権限）の確かめ。読むだけ
create temp table out(k text, v text);
insert into out(k,v) select 'service_role：fairs.' || c || case when want then ' は書き換えられる' else ' は書き換えられない' end, case when has_column_privilege('service_role','public.fairs',c,'UPDATE') = want then 'OK' else 'NG' end from (values ('status',true),('recruit',true),('jetro',true),('updated_at',true)) t(c,want);
insert into out(k,v) select 'service_role：fairs を読める', case when has_table_privilege('service_role','public.fairs','SELECT') then 'OK' else 'NG' end;
insert into out(k,v) select 'service_role：candidates.title を書き換えられる', case when has_column_privilege('service_role','public.candidates','title','UPDATE') then 'OK' else 'NG' end;
insert into out(k,v) select 'anon：fairs を' || p || 'できない', case when has_table_privilege('anon','public.fairs',p) then 'NG' else 'OK' end from (values ('INSERT'),('UPDATE'),('DELETE')) t(p);
select k || '：' || v from out order by k;
