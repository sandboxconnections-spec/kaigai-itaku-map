-- v31（service_role の権限）の確かめ。試験用の行は最後に消す。手元の DB だけで流す
-- 手元の service_role は RLS を素通りしない設定のことがある（本番は素通りする）。ここでは「表の権限」だけを見る
\o /dev/null
create temp table out(n serial, k text, v text);
insert into out(k,v)
select t.tbl || ' ' || p.priv, case when has_table_privilege('service_role', 'public.' || t.tbl, p.priv) then 'できる' else 'できない' end
from (values ('students'),('members'),('cases'),('candidates'),('case_tracking'),('notify_log')) t(tbl)
cross join (values ('SELECT'),('INSERT'),('UPDATE'),('DELETE')) p(priv)
order by t.tbl, p.priv;
-- 使わない表には付けていないこと
insert into out(k,v) select 'importers SELECT（付けていない）', case when has_table_privilege('service_role','public.importers','SELECT') then 'できる（NG）' else 'できない' end;
-- ブラウザの鍵は変えていないこと
insert into out(k,v) select 'anon students SELECT（変えていない）', case when has_table_privilege('anon','public.students','SELECT') then 'できる（NG）' else 'できない' end;
insert into out(k,v) select 'anon members INSERT（変えていない）', case when has_table_privilege('anon','public.members','INSERT') then 'できる（NG）' else 'できない' end;
\o
select k || ' → ' || v as "v31" from out order by n;
