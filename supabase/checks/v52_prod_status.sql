-- v52 の前とあとに流す（読むだけ・中身は出さない）
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'ec_items' and column_name in ('size_text','weight_text','width_mm','depth_mm','height_mm','weight_g','care','made_in')) as cols,
  (select count(*) from pg_constraint where conrelid = 'public.ec_items'::regclass and conname = 'ec_items_spec_ok') as spec_ok,
  (select pg_get_constraintdef(oid) like '%alibaba%' from pg_constraint where conrelid = 'public.ec_fields'::regclass and conname = 'ec_fields_channel_check') as ali,
  (select string_agg(conname, ',' order by conname) from pg_constraint where conrelid = 'public.ec_fields'::regclass and contype = 'c') as checks,
  (select count(*) from pg_policies where tablename in ('ec_items', 'ec_fields')) as pol,
  (select count(*) from public.ec_items) as items, (select count(*) from public.ec_fields) as fields;
