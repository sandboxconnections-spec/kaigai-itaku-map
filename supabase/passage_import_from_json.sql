-- PASSAGE の書き出し（JSON）を本体へ入れる（指示書 v1.1 段階1-3）
--
-- scripts/migrate_from_passage.mjs と同じ対応表で入れる。パスワードを使わずに、ブラウザの
-- Supabase の SQL エディタだけで済ませるための形。
--   1) PASSAGE の SQL エディタで、読むだけの文で全部を JSON に書き出す（docs/changes/ に文を残す）
--   2) その JSON を下の __PASSAGE_JSON__ に入れて、本体の SQL エディタで流す
-- 何度流しても同じ結果（passage_id・code で上書き）。既存の行は消さない。メンバーは足すだけで、いる人の役割は変えない。
-- 商品・仕入れ先・素材・案件・書類は 0 件だった（11/30）。0 件でなければ、この文ではなくスクリプトを使う（下で止める）。

do $$
declare
  j jsonb := $J$__PASSAGE_JSON__$J$::jsonb;
  t text;
begin
  -- 0 件のはずの表に行があれば止める（この文はその表を扱わない）
  foreach t in array array['suppliers', 'products', 'product_materials', 'shipments', 'shipment_extracts', 'shipment_required_fields', 'documents', 'parties', 'shipment_reg_checks', 'audit_logs'] loop
    if coalesce((j->'tables'->>t)::int, 0) > 0 then
      raise exception 'PASSAGE の % に % 行あります。scripts/migrate_from_passage.mjs で移してください', t, j->'tables'->>t;
    end if;
  end loop;

  -- 参照データ
  insert into public.export_countries (code, name_ja, name_en, flag, gateway, currency, fx_to_jpy, authority, fta_scheme, is_active, updated_at)
  select x.code, x.name_ja, x.name_en, x.flag, x.gateway, x.currency, x.fx_to_jpy, x.authority, x.fta_scheme, x.is_active, x.updated_at
  from jsonb_to_recordset(coalesce(j->'countries', '[]')) as x(code text, name_ja text, name_en text, flag text, gateway text, currency text, fx_to_jpy numeric, authority text, fta_scheme text, is_active boolean, updated_at timestamptz)
  on conflict (code) do update set name_ja = excluded.name_ja, name_en = excluded.name_en, flag = excluded.flag, gateway = excluded.gateway, currency = excluded.currency,
    fx_to_jpy = excluded.fx_to_jpy, authority = excluded.authority, fta_scheme = excluded.fta_scheme, is_active = excluded.is_active, updated_at = excluded.updated_at;

  insert into public.export_tariff_rates (id, passage_id, dest_code, category, rates, note, is_estimate, updated_at)
  select 'tr_' || replace(x.id, '-', ''), x.id, x.dest_code, x.category, x.rates, x.note, x.is_estimate, x.updated_at
  from jsonb_to_recordset(coalesce(j->'tariff_rates', '[]')) as x(id text, dest_code text, category text, rates jsonb, note text, is_estimate boolean, updated_at timestamptz)
  on conflict (passage_id) do update set dest_code = excluded.dest_code, category = excluded.category, rates = excluded.rates, note = excluded.note,
    is_estimate = excluded.is_estimate, updated_at = excluded.updated_at;

  insert into public.export_required_fields (id, passage_id, dest_code, category, field_key, hint, is_critical, sort_order)
  select 'rf_' || replace(x.id, '-', ''), x.id, x.dest_code, x.category, x.field_key, x.hint, x.is_critical, x.sort_order
  from jsonb_to_recordset(coalesce(j->'required_field_defs', '[]')) as x(id text, dest_code text, category text, field_key text, hint text, is_critical boolean, sort_order int)
  on conflict (passage_id) do update set dest_code = excluded.dest_code, category = excluded.category, field_key = excluded.field_key, hint = excluded.hint,
    is_critical = excluded.is_critical, sort_order = excluded.sort_order;

  insert into public.export_reg_rules (id, passage_id, dest_code, category, sev, title, body, sort_order, source_url, updated_at)
  select 'rr_' || replace(x.id, '-', ''), x.id, x.dest_code, x.category, x.sev, x.title, x.body, x.sort_order, x.source_url, x.updated_at
  from jsonb_to_recordset(coalesce(j->'reg_rules', '[]')) as x(id text, dest_code text, category text, sev text, title text, body text, sort_order int, source_url text, updated_at timestamptz)
  on conflict (passage_id) do update set dest_code = excluded.dest_code, category = excluded.category, sev = excluded.sev, title = excluded.title,
    body = excluded.body, sort_order = excluded.sort_order, source_url = excluded.source_url, updated_at = excluded.updated_at;

  -- 退避（元の行のまま。admin だけが見る）
  insert into public.passage_raw (table_name, passage_id, row, copied_at)
  select s.t, s.r->>s.k, s.r, now()
  from (
    select 'organizations' as t, 'id' as k, r from jsonb_array_elements(coalesce(j->'organizations', '[]')) r
    union all select 'profiles', 'id', r from jsonb_array_elements(coalesce(j->'profiles', '[]')) r
    union all select 'org_invites', 'email', r from jsonb_array_elements(coalesce(j->'org_invites', '[]')) r
  ) s
  on conflict (table_name, passage_id) do update set row = excluded.row, copied_at = excluded.copied_at;

  -- メンバー：owner=admin・staff=admin（指示書 v1.1 2章の4）。参加待ちは入れない。いる人の役割は変えない
  insert into public.members (email, name, org, role)
  select lower(p->>'email'), coalesce(nullif(btrim(p->>'full_name'), ''), split_part(p->>'email', '@', 1)), 'SBC', 'admin'
  from jsonb_array_elements(coalesce(j->'profiles', '[]')) p
  where p->>'role' in ('owner', 'staff') and coalesce(p->>'email', '') <> ''
  on conflict (email) do nothing;

  insert into public.sync_runs (source, summary)
  values ('PASSAGE移行', format('ブラウザのSQLエディタで移行。国 %s・関税率 %s・必須記載項目 %s・規制ルール %s・退避 %s（組織・メンバー・招待）',
    jsonb_array_length(coalesce(j->'countries', '[]')), jsonb_array_length(coalesce(j->'tariff_rates', '[]')),
    jsonb_array_length(coalesce(j->'required_field_defs', '[]')), jsonb_array_length(coalesce(j->'reg_rules', '[]')),
    jsonb_array_length(coalesce(j->'organizations', '[]')) + jsonb_array_length(coalesce(j->'profiles', '[]')) + jsonb_array_length(coalesce(j->'org_invites', '[]'))));
end $$;

-- 突き合わせ（PASSAGE の件数と本体の件数）
with j as (select $J$__PASSAGE_JSON__$J$::jsonb as j)
select json_agg(json_build_object('what', what, 'passage', passage, 'main', main, 'ok', passage = main) order by ord) as r from (
  select 1 as ord, 'countries → export_countries' as what, jsonb_array_length(j->'countries') as passage,
    (select count(*) from public.export_countries where code in (select x->>'code' from jsonb_array_elements(j->'countries') x))::int as main from j
  union all select 2, 'tariff_rates → export_tariff_rates', jsonb_array_length(j->'tariff_rates'),
    (select count(*) from public.export_tariff_rates where passage_id in (select x->>'id' from jsonb_array_elements(j->'tariff_rates') x))::int from j
  union all select 3, 'required_field_defs → export_required_fields', jsonb_array_length(j->'required_field_defs'),
    (select count(*) from public.export_required_fields where passage_id in (select x->>'id' from jsonb_array_elements(j->'required_field_defs') x))::int from j
  union all select 4, 'reg_rules → export_reg_rules', jsonb_array_length(j->'reg_rules'),
    (select count(*) from public.export_reg_rules where passage_id in (select x->>'id' from jsonb_array_elements(j->'reg_rules') x))::int from j
  union all select 5, 'organizations → passage_raw', jsonb_array_length(j->'organizations'),
    (select count(*) from public.passage_raw where table_name = 'organizations')::int from j
  union all select 6, 'profiles → passage_raw', jsonb_array_length(j->'profiles'),
    (select count(*) from public.passage_raw where table_name = 'profiles')::int from j
  union all select 7, 'org_invites → passage_raw', jsonb_array_length(j->'org_invites'),
    (select count(*) from public.passage_raw where table_name = 'org_invites')::int from j
  union all select 8, 'profiles（owner・staff）→ members（admin）', (select count(*) from jsonb_array_elements(j->'profiles') p where p->>'role' in ('owner', 'staff'))::int,
    (select count(*) from public.members m where m.role = 'admin' and lower(m.email) in (select lower(p->>'email') from jsonb_array_elements(j->'profiles') p where p->>'role' in ('owner', 'staff')))::int from j
  union all select 9, '中身の一致（参照データ4表の全列）', 1,
    (select (count(*) = 0)::int from (
      select x->>'code' from jsonb_array_elements(j->'countries') x
        where not exists (select 1 from public.export_countries c where c.code = x->>'code' and c.name_ja = x->>'name_ja' and c.fx_to_jpy = (x->>'fx_to_jpy')::numeric and c.gateway = x->>'gateway' and c.currency = x->>'currency' and c.is_active = (x->>'is_active')::boolean and c.authority is not distinct from x->>'authority' and c.fta_scheme is not distinct from x->>'fta_scheme' and c.flag is not distinct from x->>'flag' and c.name_en = x->>'name_en')
      union all select x->>'id' from jsonb_array_elements(j->'tariff_rates') x
        where not exists (select 1 from public.export_tariff_rates r where r.passage_id = x->>'id' and r.dest_code = x->>'dest_code' and r.category = x->>'category' and r.rates = x->'rates' and r.note is not distinct from x->>'note' and r.is_estimate = (x->>'is_estimate')::boolean)
      union all select x->>'id' from jsonb_array_elements(j->'required_field_defs') x
        where not exists (select 1 from public.export_required_fields r where r.passage_id = x->>'id' and r.dest_code is not distinct from x->>'dest_code' and r.category = x->>'category' and r.field_key = x->>'field_key' and r.hint is not distinct from x->>'hint' and r.is_critical = (x->>'is_critical')::boolean and r.sort_order = (x->>'sort_order')::int)
      union all select x->>'id' from jsonb_array_elements(j->'reg_rules') x
        where not exists (select 1 from public.export_reg_rules r where r.passage_id = x->>'id' and r.dest_code = x->>'dest_code' and r.category = x->>'category' and r.sev = x->>'sev' and r.title = x->>'title' and r.body = x->>'body' and r.sort_order = (x->>'sort_order')::int and r.source_url is not distinct from x->>'source_url')
    ) miss)::int from j
) z;
