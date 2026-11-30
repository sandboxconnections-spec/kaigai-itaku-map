-- PASSAGE の中身を JSON に書き出す（読むだけ）。PASSAGE の SQL エディタで流し、結果を supabase/passage_import_from_json.sql に入れる（指示書 v1.1 段階1-3）
set session characteristics as transaction read only;
select json_build_object(
  'read_only', current_setting('transaction_read_only'),
  'tables', (select json_object_agg(table_name, n) from (select c.relname as table_name, (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::int as n from pg_class c join pg_namespace s on s.oid = c.relnamespace where s.nspname = 'public' and c.relkind = 'r') t),
  'buckets', (select json_agg(json_build_object('id', b.id, 'public', b.public, 'files', (select count(*) from storage.objects o where o.bucket_id = b.id))) from storage.buckets b),
  'countries', (select json_agg(to_jsonb(x) order by x.code) from public.countries x),
  'tariff_rates', (select json_agg(to_jsonb(x) order by x.id) from public.tariff_rates x),
  'required_field_defs', (select json_agg(to_jsonb(x) order by x.id) from public.required_field_defs x),
  'reg_rules', (select json_agg(to_jsonb(x) order by x.id) from public.reg_rules x),
  'organizations', (select json_agg(to_jsonb(x)) from public.organizations x),
  'profiles', (select json_agg(to_jsonb(x)) from public.profiles x),
  'org_invites', (select json_agg(to_jsonb(x)) from public.org_invites x)
) as r;
