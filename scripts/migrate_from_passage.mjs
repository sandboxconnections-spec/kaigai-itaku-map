// PASSAGE の中身を本体（委託案件マップ）へ移す（指示書 v0.2 の段階1）
//
// 決まり
//   - PASSAGE は読むだけ。接続をまるごと「読み取り専用」にしてから読む（書く文を流すとデータベースが断る）
//   - --dry-run ：表ごとの件数・置き場の無い列・写真の数・本番にある表とバケットを出して終わる。本体には書かない
//   - --apply   ：本体へ書く。何度流しても同じ結果（passage_id で上書き）。表は1つのトランザクションで書く
//   - 出力は scripts/out/ にファイルで残す（確かめるために流し直さない）。値（氏名・メール・電話）は出力に書かない
//
// 使い方（管理者（SBC）の手元で。鍵の値はチャットにもコミットにも書かない）
//   cd scripts && npm install
//   node --env-file=../.env migrate_from_passage.mjs --dry-run
//   node --env-file=../.env migrate_from_passage.mjs --apply [--roles owner=admin,staff=admin,viewer=partner] [--with-invites] [--skip-files]
//
// 要る鍵の名前
//   --dry-run ：PASSAGE_DB_URL（必須）・MAIN_DB_URL（あれば本体の受け皿も確かめる）
//   --apply   ：PASSAGE_DB_URL・MAIN_DB_URL・PASSAGE_URL・PASSAGE_SERVICE_ROLE_KEY・SUPABASE_URL・SUPABASE_SERVICE_ROLE_KEY
//              （鍵は古い service_role でも、新しい secret キー sb_secret_… でもよい）
//   （任意）PG_SSL_CA：データベースの証明書ファイル。無ければ暗号化はするが証明書は確かめない
import pg from 'pg';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { norm, prefOf, categoryOf } from '../app/passage_map.mjs';

for (const ev of ['uncaughtException', 'unhandledRejection']) process.on(ev, (e) => { if (!e?.quiet) { console.error(e); process.exit(1); } });

const ARGS = process.argv.slice(2);
const DRY = ARGS.includes('--dry-run');
const APPLY = ARGS.includes('--apply');
const WITH_INVITES = ARGS.includes('--with-invites');
const SKIP_FILES = ARGS.includes('--skip-files'); // 写真・書類（Storage）を写さない（指示書 v1.1 段階1-3）
const ROLES = Object.fromEntries((ARGS[ARGS.indexOf('--roles') + 1] && ARGS.includes('--roles') ? ARGS[ARGS.indexOf('--roles') + 1] : '')
  .split(',').filter(Boolean).map((kv) => kv.split('=').map((s) => s.trim())));
if (DRY === APPLY) {
  console.error('--dry-run か --apply のどちらか1つを付けてください。');
  process.exit(2);
}
for (const [from, to] of Object.entries(ROLES)) {
  if (!['owner', 'staff', 'broker_officer', 'viewer'].includes(from) || !['admin', 'partner', 'skip'].includes(to)) {
    console.error(`--roles の指定が読めません: ${from}=${to}（左は owner/staff/broker_officer/viewer、右は admin/partner/skip）`);
    process.exit(2);
  }
}
const env = (k, required = true) => {
  const v = process.env[k];
  if (!v && required) { console.error(`環境変数 ${k} がありません（値はチャットに貼らないでください）`); process.exit(2); }
  return v || '';
};

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'out');
const STAMP = new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');

// ---------------------------------------------------------------------------
// PASSAGE の表と列（ソース master d0fe5fc の db/ から。4章の対応表）
//   to   ：本体の置き場（'raw' は passage_raw へ元の行のまま）
//   key  ：passage_raw の passage_id にする列
// ---------------------------------------------------------------------------
const MAP = {
  suppliers: { to: 'companies + company_contacts', cols: ['id', 'org_id', 'company_name', 'address', 'factory_address', 'storage_address', 'sales_channels', 'contact_name', 'title', 'tel', 'mobile', 'email', 'fax', 'order_contact', 'order_method', 'created_at', 'updated_at'] },
  products: { to: 'products', cols: ['id', 'org_id', 'supplier_id', 'name_ja', 'name_en', 'category', 'jan_code', 'wholesale_price', 'retail_price', 'tax_basis', 'currency', 'hs_code', 'export_history', 'certifications', 'has_sds', 'description', 'usage_description', 'story', 'label_image_path', 'image_paths', 'units_per_case', 'units_per_case_note', 'case_width_mm', 'case_height_mm', 'case_depth_mm', 'case_weight_g', 'min_order_qty', 'min_delivery_unit', 'lead_time', 'status', 'created_at', 'updated_at'] },
  product_materials: { to: 'product_materials', cols: ['id', 'product_id', 'sort_order', 'part', 'material', 'created_at'] },
  countries: { to: 'export_countries', cols: ['code', 'name_ja', 'name_en', 'flag', 'gateway', 'currency', 'fx_to_jpy', 'authority', 'fta_scheme', 'is_active', 'updated_at'] },
  tariff_rates: { to: 'export_tariff_rates', cols: ['id', 'dest_code', 'category', 'rates', 'note', 'updated_at', 'is_estimate'] },
  required_field_defs: { to: 'export_required_fields', cols: ['id', 'dest_code', 'category', 'field_key', 'hint', 'is_critical', 'sort_order'] },
  reg_rules: { to: 'export_reg_rules', cols: ['id', 'dest_code', 'category', 'sev', 'title', 'body', 'sort_order', 'source_url', 'updated_at'] },
  organizations: { to: 'raw', key: 'id' },
  profiles: { to: 'raw（--roles を付けたら members にも）', key: 'id' },
  org_invites: { to: 'raw（--with-invites を付けたら members にも）', key: 'email' },
  shipments: { to: 'raw（段階5）', key: 'id' },
  shipment_extracts: { to: 'raw（段階5）', key: 'shipment_id' },
  shipment_required_fields: { to: 'raw（段階5）', key: 'id' },
  documents: { to: 'raw（段階5）', key: 'id' },
  parties: { to: 'raw（使っていない表）', key: 'id' },
  shipment_reg_checks: { to: 'raw（使っていない表）', key: 'id' },
  audit_logs: { to: 'raw（使っていない表）', key: 'id' },
};
const GONE = ['declarations', 'declaration_lines', 'gateway_events']; // PASSAGE の側で消してある
const BUCKETS = { 'product-images': 'product-images', documents: 'passage-documents' }; // PASSAGE → 本体

// ---------------------------------------------------------------------------
const ssl = (url) => {
  if (/@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url) || /host=\/|@\//.test(url)) return undefined;
  const ca = process.env.PG_SSL_CA;
  return ca ? { ca: readFileSync(ca, 'utf8') } : { rejectUnauthorized: false };
};
const connect = async (url, readOnly) => {
  const c = new pg.Client({ connectionString: url.replace(/[?&]sslmode=[^&]*/, ''), ssl: ssl(url) });
  await c.connect();
  if (readOnly) await c.query('set session characteristics as transaction read only');
  return c;
};
const hex = (uuid, n) => String(uuid).replace(/-/g, '').slice(0, n);
const cid = (supplierId) => 'c_' + hex(supplierId, 32);   // いままでの同期は先頭12桁で、頭がそろうと重なる。新しい行は32桁（既存の行は passage_id で当てるので id は変わらない）
const pid = (productId) => 'p_' + hex(productId, 32);
const txt = (v) => (v == null ? '' : String(v));
const host = (url) => { try { return new URL(url.replace(/^postgres(ql)?:/, 'http:')).hostname; } catch { return '?'; } };

// ---------------------------------------------------------------------------
// 1. PASSAGE を読む（読み取り専用・同じ時点の写し）
// ---------------------------------------------------------------------------
const P_URL = env('PASSAGE_DB_URL');
const src = await connect(P_URL, true);
await src.query('begin isolation level repeatable read read only');
const P_READ_ONLY = (await src.query('show transaction_read_only')).rows[0].transaction_read_only; // 'on' であること
if (P_READ_ONLY !== 'on') { console.error('PASSAGE を読み取り専用にできませんでした。止めます。'); process.exit(1); }

const liveTables = (await src.query(`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`)).rows.map((r) => r.table_name);
const liveCols = {};
for (const r of (await src.query(`select table_name, column_name from information_schema.columns where table_schema = 'public' order by table_name, ordinal_position`)).rows) {
  (liveCols[r.table_name] ||= []).push(r.column_name);
}
const rows = {};
for (const t of liveTables) {
  if (!MAP[t]) continue;
  rows[t] = (await src.query(`select to_jsonb(x) as j from public.${pg.escapeIdentifier(t)} x`)).rows.map((r) => r.j);
}
const buckets = (await src.query(`select b.id, b.public, count(o.name)::int as files, coalesce(sum((o.metadata->>'size')::bigint), 0)::bigint as bytes
  from storage.buckets b left join storage.objects o on o.bucket_id = b.id group by b.id, b.public order by b.id`)).rows;
const objects = (await src.query(`select bucket_id, name, metadata->>'mimetype' as mime, (metadata->>'size')::bigint as size
  from storage.objects where bucket_id = any($1) order by bucket_id, name`, [Object.keys(BUCKETS)])).rows;
await src.query('commit');

// ---------------------------------------------------------------------------
// 2. 試し流しの集計（値は出さない。件数と形だけ）
// ---------------------------------------------------------------------------
const report = { mode: DRY ? 'dry-run' : 'apply', at: new Date().toISOString(), passage_db_host: host(P_URL), passage_read_only: P_READ_ONLY, tables: [], gone_tables_present: [], unknown_tables: [], buckets, checks: {} };
for (const t of liveTables) {
  if (GONE.includes(t)) { report.gone_tables_present.push(t); continue; }
  if (!MAP[t]) { report.unknown_tables.push({ table: t, columns: liveCols[t] }); continue; }
}
for (const [t, m] of Object.entries(MAP)) {
  const live = liveCols[t];
  const entry = { table: t, to: m.to, rows: rows[t]?.length ?? null, exists: !!live };
  if (live && m.cols) {
    entry.unmapped_columns = live.filter((c) => !m.cols.includes(c));     // 置き場の無い列
    entry.missing_columns = m.cols.filter((c) => !live.includes(c));      // ソースにあるのに本番に無い列
  } else if (live) {
    entry.unmapped_columns = [];                                           // raw は行ごと持つので0
    entry.missing_columns = [];
  }
  report.tables.push(entry);
}
const R = (t) => rows[t] || [];
const isPhone = (s) => /\d[\d\s()+-]{8,}\d/.test(s);
const isMail = (s) => /\S+@\S+\.\S+/.test(s);
const orgIds = new Set([...R('suppliers'), ...R('products'), ...R('profiles'), ...R('org_invites')].map((r) => r.org_id).filter(Boolean));
const prodImgRefs = R('products').flatMap((p) => [...(p.image_paths || []), p.label_image_path].filter(Boolean));
const objSet = new Set(objects.map((o) => `${o.bucket_id}/${o.name}`));
const docRefs = R('documents').map((d) => d.storage_path).filter(Boolean);
const dup = (list, keyFn) => { const m = new Map(); for (const r of list) { const k = keyFn(r); m.set(k, (m.get(k) || 0) + 1); } return [...m.values()].filter((n) => n > 1).reduce((a, n) => a + (n - 1), 0); };
const count = (list, f) => list.reduce((m, r) => { const k = txt(f(r)) || '（空）'; m[k] = (m[k] || 0) + 1; return m; }, {});
const profEmails = new Set(R('profiles').map((p) => txt(p.email).toLowerCase()).filter(Boolean));
report.checks = {
  organizations: { rows: R('organizations').length, slugs: R('organizations').map((o) => o.slug), distinct_org_id_in_rows: orgIds.size,
    all_rows_in_one_org: orgIds.size <= 1 && (R('organizations').length === 0 || [...orgIds].every((id) => R('organizations').some((o) => o.id === id))) },
  suppliers_with_contacts: R('suppliers').filter((s) => ['contact_name', 'title', 'tel', 'mobile', 'email', 'fax'].some((k) => txt(s[k]).trim())).length,
  order_contact_shape: { filled: R('suppliers').filter((s) => txt(s.order_contact).trim()).length,
    looks_like_phone: R('suppliers').filter((s) => isPhone(txt(s.order_contact))).length, looks_like_email: R('suppliers').filter((s) => isMail(txt(s.order_contact))).length },
  products_by_category: count(R('products'), (p) => p.category),
  products_by_status: count(R('products'), (p) => p.status),
  products_without_supplier: R('products').filter((p) => !p.supplier_id).length,
  product_images: { referenced: prodImgRefs.length, found_in_bucket: prodImgRefs.filter((p) => objSet.has(`product-images/${p}`)).length,
    bucket_exists: buckets.some((b) => b.id === 'product-images'), files_in_bucket: objects.filter((o) => o.bucket_id === 'product-images').length },
  documents_files: { referenced: docRefs.length, found_in_bucket: docRefs.filter((p) => objSet.has(`documents/${p}`)).length, files_in_bucket: objects.filter((o) => o.bucket_id === 'documents').length },
  duplicate_rows: { reg_rules: dup(R('reg_rules'), (r) => [r.dest_code, r.category, r.sev, r.title, r.body].join('|')),
    required_field_defs: dup(R('required_field_defs'), (r) => [r.dest_code, r.category, r.field_key].join('|')) },
  profiles_by_role: count(R('profiles'), (p) => p.role),
  invites_by_role: count(R('org_invites'), (i) => i.role),
  invites_pending: R('org_invites').filter((i) => !profEmails.has(txt(i.email).toLowerCase())).length,
  unused_tables_rows: { parties: R('parties').length, shipment_reg_checks: R('shipment_reg_checks').length, audit_logs: R('audit_logs').length },
};
report.summary = {
  unmapped_columns_total: report.tables.reduce((a, t) => a + (t.unmapped_columns?.length || 0), 0) + report.unknown_tables.reduce((a, t) => a + t.columns.length, 0),
  missing_tables: report.tables.filter((t) => !t.exists).map((t) => t.table),
};

// ---------------------------------------------------------------------------
// 3. 本体の受け皿を確かめる（MAIN_DB_URL があれば。--apply では必須）
// ---------------------------------------------------------------------------
const M_URL = env('MAIN_DB_URL', APPLY);
let dst = null;
if (M_URL) {
  dst = await connect(M_URL, DRY);   // 試し流しでは本体も読み取り専用でつなぐ
  const need = { companies: ['storage_address', 'order_contact', 'order_method'], products: ['passage_category', 'tax_basis', 'has_sds', 'label_image_path', 'image_paths', 'units_per_case', 'units_per_case_note', 'case_width_mm', 'case_height_mm', 'case_depth_mm', 'case_weight_g', 'min_delivery_unit'],
    company_contacts: ['passage_id'], product_materials: ['passage_id'], export_countries: ['code'], export_tariff_rates: ['passage_id'], export_required_fields: ['passage_id'], export_reg_rules: ['passage_id'], passage_raw: ['row'], product_wholesale: ['wholesale_price'] };
  const have = (await dst.query(`select table_name, column_name from information_schema.columns where table_schema = 'public' and table_name = any($1)`, [Object.keys(need)])).rows;
  const missing = Object.entries(need).flatMap(([t, cs]) => cs.filter((c) => !have.some((h) => h.table_name === t && h.column_name === c)).map((c) => `${t}.${c}`));
  const mb = (await dst.query(`select id from storage.buckets where id = any($1)`, [Object.values(BUCKETS)])).rows.map((r) => r.id);
  const already = (await dst.query(`select (select count(*) from companies where passage_id is not null)::int as companies, (select count(*) from products where passage_id is not null)::int as products`)).rows[0];
  const memberEmails = new Set((await dst.query('select lower(email) as e from members')).rows.map((r) => r.e));
  report.main = { db_host: host(M_URL), v10_applied: missing.length === 0, missing_columns: missing, buckets_missing: Object.values(BUCKETS).filter((b) => !mb.includes(b)),
    already_from_passage: already, passage_members_already_in_main: [...profEmails].filter((e) => memberEmails.has(e)).length };
  if (APPLY && (missing.length || report.main.buckets_missing.length)) {
    finish(1, '本体に v10・v11 が流れていません。supabase/v10_passage_migration.sql と v11_wholesale_admin_only.sql を先に流してください。');
  }
}

// ---------------------------------------------------------------------------
// 4. 本体へ書く（--apply のときだけ。表は1トランザクション）
// ---------------------------------------------------------------------------
if (APPLY) {
  if (report.summary.unmapped_columns_total) finish(1, '置き場の無い列があります。--dry-run の結果を開発の担当に渡してください。');
  if (!report.checks.organizations.all_rows_in_one_org) finish(1, 'org_id が1つの組織にそろっていません。捨てずに済む形を考えるので、--dry-run の結果を開発の担当に渡してください。');
  const upsert = async (table, conflict, row, keep = []) => {
    const cols = Object.keys(row);
    const set = cols.filter((c) => c !== conflict && c !== 'id' && !keep.includes(c)).map((c) => `${pg.escapeIdentifier(c)} = excluded.${pg.escapeIdentifier(c)}`);
    await dst.query(`insert into public.${table} (${cols.map(pg.escapeIdentifier).join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')})
      on conflict (${conflict}) do ${set.length ? 'update set ' + set.join(', ') : 'nothing'}`, cols.map((c) => row[c]));
  };
  const done = {};
  const bump = (k) => { done[k] = (done[k] || 0) + 1; };
  let cMap = new Map(), pMap = new Map();
  await dst.query('begin');
  try {
    // 関連企業
    for (const s of R('suppliers')) {
      // 同じ名前の企業がもうあれば、新しく作らずそれに PASSAGE の番号を付ける（v32：企業は1社1つ）。名前・出どころは今のものを残す
      const n = norm(s.company_name);
      const ex = n && (await dst.query('update companies set passage_id = $1 where name_norm = $2 and passage_id is null returning id', [s.id, n])).rows[0];
      await upsert('companies', 'passage_id', { id: cid(s.id), passage_id: s.id, name: s.company_name, name_norm: norm(s.company_name),
        address: txt(s.address), prefecture: prefOf(s.address || s.factory_address), factory_address: txt(s.factory_address), storage_address: txt(s.storage_address),
        sales_channels: txt(s.sales_channels), order_contact: txt(s.order_contact), order_method: txt(s.order_method), origin: 'PASSAGE', verified: true,
        created_at: s.created_at, updated_at: s.updated_at }, ex ? ['name', 'origin', 'created_at'] : []);
      bump('companies');
    }
    cMap = new Map((await dst.query('select id, passage_id from companies where passage_id is not null')).rows.map((r) => [r.passage_id, r.id]));
    // 担当者の連絡先（admin だけが見る表）
    for (const s of R('suppliers')) {
      const c = { contact_name: txt(s.contact_name), title: txt(s.title), tel: txt(s.tel), mobile: txt(s.mobile), email: txt(s.email), fax: txt(s.fax) };
      if (!Object.values(c).some((v) => v.trim())) continue;
      await upsert('company_contacts', 'passage_id', { id: 'cc_' + hex(s.id, 32), passage_id: s.id, company_id: cMap.get(s.id), ...c, created_at: s.created_at, updated_at: s.updated_at });
      bump('company_contacts');
    }
    // 商品（写真は本体のバケットの同じパスに写すので、パスはそのまま持つ）
    for (const p of R('products')) {
      await upsert('products', 'passage_id', { id: pid(p.id), passage_id: p.id, company_id: p.supplier_id ? cMap.get(p.supplier_id) ?? null : null,
        name_ja: txt(p.name_ja), name_en: txt(p.name_en), category: categoryOf(p.hs_code, p.category), passage_category: txt(p.category),
        description: txt(p.description), story: txt(p.story), usage: txt(p.usage_description), jan_code: txt(p.jan_code), hs_code: txt(p.hs_code),
        certifications: txt(p.certifications), export_history: txt(p.export_history), retail_price: p.retail_price,
        tax_basis: p.tax_basis, currency: txt(p.currency) || 'JPY', has_sds: !!p.has_sds, label_image_path: txt(p.label_image_path), image_paths: p.image_paths || [],
        image_urls: [], units_per_case: p.units_per_case, units_per_case_note: txt(p.units_per_case_note), case_width_mm: p.case_width_mm, case_height_mm: p.case_height_mm,
        case_depth_mm: p.case_depth_mm, case_weight_g: p.case_weight_g, min_order_qty: p.min_order_qty == null ? '' : String(p.min_order_qty),
        min_delivery_unit: txt(p.min_delivery_unit), lead_time: txt(p.lead_time), status: txt(p.status), origin: 'PASSAGE', created_at: p.created_at, updated_at: p.updated_at });
      bump('products');
    }
    pMap = new Map((await dst.query('select id, passage_id from products where passage_id is not null')).rows.map((r) => [r.passage_id, r.id]));
    // 卸値は admin だけの表（v11）。partner には見せない
    for (const p of R('products')) {
      if (p.wholesale_price == null) continue;
      await upsert('product_wholesale', 'product_id', { product_id: pMap.get(p.id), wholesale_price: p.wholesale_price, updated_at: p.updated_at });
      bump('product_wholesale');
    }
    // 素材：PASSAGE に無くなった行は、PASSAGE から来た行に限って消す（本体で足した行は残す）
    for (const m of R('product_materials')) {
      await upsert('product_materials', 'passage_id', { id: 'pm_' + hex(m.id, 32), passage_id: m.id, product_id: pMap.get(m.product_id), sort_order: m.sort_order,
        part: txt(m.part), material: txt(m.material), created_at: m.created_at });
      bump('product_materials');
    }
    await dst.query('delete from product_materials where passage_id is not null and not (passage_id = any($1))', [R('product_materials').map((m) => m.id)]);
    // 参照データ
    for (const c of R('countries')) { await upsert('export_countries', 'code', c); bump('export_countries'); }
    for (const t of R('tariff_rates')) { await upsert('export_tariff_rates', 'passage_id', { ...t, id: 'tr_' + hex(t.id, 32), passage_id: t.id }); bump('export_tariff_rates'); }
    for (const f of R('required_field_defs')) { await upsert('export_required_fields', 'passage_id', { ...f, id: 'rf_' + hex(f.id, 32), passage_id: f.id }); bump('export_required_fields'); }
    for (const r of R('reg_rules')) { await upsert('export_reg_rules', 'passage_id', { ...r, id: 'rr_' + hex(r.id, 32), passage_id: r.id }); bump('export_reg_rules'); }
    // 退避（元の行のまま）
    for (const [t, m] of Object.entries(MAP)) {
      if (!m.key) continue;
      for (const r of R(t)) { await upsert('passage_raw', 'table_name, passage_id', { table_name: t, passage_id: String(r[m.key]), row: r, copied_at: new Date().toISOString() }); bump('passage_raw.' + t); }
    }
    // メンバー（役割の対応を管理者が決めたときだけ。いるメンバーの役割は変えない）
    if (Object.keys(ROLES).length) {
      const people = [...R('profiles').map((p) => ({ email: p.email, name: p.full_name, role: p.role })),
        ...(WITH_INVITES ? R('org_invites').filter((i) => !profEmails.has(txt(i.email).toLowerCase())).map((i) => ({ email: i.email, name: '', role: i.role })) : [])];
      for (const p of people) {
        const to = ROLES[p.role];
        if (!p.email || !to || to === 'skip') { bump('members.skipped'); continue; }
        const r = await dst.query(`insert into members (email, name, org, role) values (lower($1), $2, 'SBC', $3) on conflict (email) do nothing`,
          [p.email, txt(p.name).trim() || p.email.split('@')[0], to]);
        bump(r.rowCount ? 'members.added' : 'members.already');
      }
    }
    await dst.query(`insert into sync_runs (source, summary) values ('PASSAGE移行', $1)`, [Object.entries(done).map(([k, v]) => `${k} ${v}`).join('・')]);
    await dst.query('commit');
  } catch (e) {
    await dst.query('rollback');
    finish(1, `本体への書き込みを取り消しました（何も変わっていません）: ${e.message}`);
  }
  report.written = done;

  // 写真と書類（Storage）：本体の非公開バケットへ同じパスで写す。上書きなので何度流しても同じ
  const files = { copied: 0, failed: [], skipped: SKIP_FILES };
  if (!SKIP_FILES) {
  const PS = env('PASSAGE_URL').replace(/\/$/, ''), PK = env('PASSAGE_SERVICE_ROLE_KEY');
  const MS = env('SUPABASE_URL').replace(/\/$/, ''), MK = env('SUPABASE_SERVICE_ROLE_KEY');
  const enc = (p) => p.split('/').map(encodeURIComponent).join('/');
  // 古い service_role キー（JWT・eyJ…）は Authorization にも付ける。新しい secret キー（sb_secret_…）は apikey だけで送る
  const auth = (k) => (k.startsWith('eyJ') ? { apikey: k, Authorization: `Bearer ${k}` } : { apikey: k });
  for (const o of objects) {
    try {
      const g = await fetch(`${PS}/storage/v1/object/${o.bucket_id}/${enc(o.name)}`, { headers: auth(PK) });
      if (!g.ok) throw new Error(`読めない ${g.status}`);
      const body = Buffer.from(await g.arrayBuffer());
      const u = await fetch(`${MS}/storage/v1/object/${BUCKETS[o.bucket_id]}/${enc(o.name)}`, { method: 'POST', body,
        headers: { ...auth(MK), 'x-upsert': 'true', 'Content-Type': o.mime || 'application/octet-stream' } });
      if (!u.ok) throw new Error(`書けない ${u.status}`);
      files.copied++;
    } catch (e) { files.failed.push({ bucket: o.bucket_id, name: o.name, error: e.message }); }
  }
  }
  report.files = files;

  // 突き合わせ：件数・無作為5件の全項目・写真
  const n = async (sql, p = []) => Number((await dst.query(sql, p)).rows[0].n);
  const ids = (list) => list.map((r) => r.id);
  report.verify = {
    counts: [
      ['suppliers → companies', R('suppliers').length, await n('select count(*) n from companies where passage_id = any($1)', [ids(R('suppliers'))])],
      ['suppliers（連絡先あり）→ company_contacts', report.checks.suppliers_with_contacts, await n('select count(*) n from company_contacts where passage_id = any($1)', [ids(R('suppliers'))])],
      ['products → products', R('products').length, await n('select count(*) n from products where passage_id = any($1)', [ids(R('products'))])],
      ['product_materials → product_materials', R('product_materials').length, await n('select count(*) n from product_materials where passage_id = any($1)', [ids(R('product_materials'))])],
      ['countries → export_countries', R('countries').length, await n('select count(*) n from export_countries where code = any($1)', [R('countries').map((c) => c.code)])],
      ['tariff_rates → export_tariff_rates', R('tariff_rates').length, await n('select count(*) n from export_tariff_rates where passage_id = any($1)', [ids(R('tariff_rates'))])],
      ['required_field_defs → export_required_fields', R('required_field_defs').length, await n('select count(*) n from export_required_fields where passage_id = any($1)', [ids(R('required_field_defs'))])],
      ['reg_rules → export_reg_rules', R('reg_rules').length, await n('select count(*) n from export_reg_rules where passage_id = any($1)', [ids(R('reg_rules'))])],
      ...await Promise.all(Object.entries(MAP).filter(([, m]) => m.key).map(async ([t, m]) => [`${t} → passage_raw`, R(t).length,
        await n('select count(*) n from passage_raw where table_name = $1 and passage_id = any($2)', [t, R(t).map((r) => String(r[m.key]))])])),
      ...(SKIP_FILES ? [] : await Promise.all(Object.entries(BUCKETS).map(async ([b, to]) => [`バケット ${b} → ${to}`, objects.filter((o) => o.bucket_id === b).length,
        await n('select count(*) n from storage.objects where bucket_id = $1 and name = any($2)', [to, objects.filter((o) => o.bucket_id === b).map((o) => o.name)])]))),
    ].map(([what, passage, main]) => ({ what, passage, main, ok: passage === main })),
    sample5: [],
  };
  // 無作為の5件：PASSAGE の商品の全32列を、本体の置き場と1つずつ比べる
  const pick = [...R('products')].sort(() => Math.random() - 0.5).slice(0, 5);
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null) || (a != null && b != null && Number(a) === Number(b) && a !== '' && b !== '');
  for (const p of pick) {
    const m = (await dst.query('select pr.*, w.wholesale_price from products pr left join product_wholesale w on w.product_id = pr.id where pr.passage_id = $1', [p.id])).rows[0] || {};
    const orgOk = report.checks.organizations.all_rows_in_one_org;
    const pairs = {
      id: [p.id, m.passage_id], org_id: [orgOk, true], supplier_id: [p.supplier_id ? cMap.get(p.supplier_id) : null, m.company_id],
      name_ja: [txt(p.name_ja), m.name_ja], name_en: [txt(p.name_en), m.name_en], category: [txt(p.category), m.passage_category], jan_code: [txt(p.jan_code), m.jan_code],
      wholesale_price: [p.wholesale_price, m.wholesale_price], retail_price: [p.retail_price, m.retail_price], tax_basis: [p.tax_basis, m.tax_basis], currency: [txt(p.currency) || 'JPY', m.currency],
      hs_code: [txt(p.hs_code), m.hs_code], export_history: [txt(p.export_history), m.export_history], certifications: [txt(p.certifications), m.certifications], has_sds: [!!p.has_sds, m.has_sds],
      description: [txt(p.description), m.description], usage_description: [txt(p.usage_description), m.usage], story: [txt(p.story), m.story],
      label_image_path: [txt(p.label_image_path), m.label_image_path], image_paths: [p.image_paths || [], m.image_paths], units_per_case: [p.units_per_case, m.units_per_case],
      units_per_case_note: [txt(p.units_per_case_note), m.units_per_case_note], case_width_mm: [p.case_width_mm, m.case_width_mm], case_height_mm: [p.case_height_mm, m.case_height_mm],
      case_depth_mm: [p.case_depth_mm, m.case_depth_mm], case_weight_g: [p.case_weight_g, m.case_weight_g], min_order_qty: [p.min_order_qty == null ? '' : String(p.min_order_qty), m.min_order_qty],
      min_delivery_unit: [txt(p.min_delivery_unit), m.min_delivery_unit], lead_time: [txt(p.lead_time), m.lead_time], status: [txt(p.status), m.status],
      created_at: [new Date(p.created_at).getTime(), m.created_at && new Date(m.created_at).getTime()], updated_at: [new Date(p.updated_at).getTime(), m.updated_at && new Date(m.updated_at).getTime()],
    };
    const diff = Object.entries(pairs).filter(([, [a, b]]) => !same(a, b)).map(([k]) => k);
    report.verify.sample5.push({ passage_id: p.id, columns_checked: Object.keys(pairs).length, mismatched: diff });
  }
  report.verify.all_ok = report.verify.counts.every((c) => c.ok) && report.verify.sample5.every((s) => s.mismatched.length === 0) && files.failed.length === 0;
}

finish(0);

// ---------------------------------------------------------------------------
function finish(code, message) {
  if (message) report.error = message;
  mkdirSync(OUT, { recursive: true });
  const base = join(OUT, `passage_migrate_${STAMP}_${report.mode}`);
  writeFileSync(base + '.json', JSON.stringify(report, null, 2));
  writeFileSync(base + '.md', toMarkdown(report));
  console.log(toMarkdown(report));
  console.log(`\n保存しました: ${base}.md / .json`);
  Promise.allSettled([src?.end(), dst?.end()]).then(() => process.exit(code));
  if (code) throw Object.assign(new Error(message), { quiet: true });
}

function toMarkdown(r) {
  const L = [];
  L.push(`# PASSAGE → 本体の移行（${r.mode === 'dry-run' ? '試し流し' : '本番'}）`, '', `- 日時：${r.at}`, `- PASSAGE：${r.passage_db_host}（読み取り専用：${r.passage_read_only}）${r.main ? `／本体：${r.main.db_host}` : ''}`);
  if (r.error) L.push('', `**止めました：** ${r.error}`);
  L.push('', '## 表ごとの件数と、置き場の無い列', '', '| PASSAGEの表 | 件数 | 本体の置き場 | 置き場の無い列 | 本番に無い列 |', '|---|---:|---|---|---|');
  for (const t of r.tables) L.push(`| ${t.table} | ${t.exists ? t.rows : '表が無い'} | ${t.to} | ${t.unmapped_columns?.join('・') || '0'} | ${t.missing_columns?.join('・') || '0'} |`);
  L.push('', `- 置き場の無い列の合計：**${r.summary.unmapped_columns_total}**`, `- 本番に無い表：${r.summary.missing_tables.join('・') || 'なし'}`,
    `- 消したはずの表が残っている：${r.gone_tables_present.join('・') || 'なし'}`, `- 対応表に無い表：${r.unknown_tables.map((t) => `${t.table}（${t.columns.length}列）`).join('・') || 'なし'}`);
  L.push('', '## 本番にあるバケット', '', '| バケット | 公開 | ファイル数 | 合計 |', '|---|---|---:|---:|');
  for (const b of r.buckets) L.push(`| ${b.id} | ${b.public ? '公開' : '非公開'} | ${b.files} | ${(Number(b.bytes) / 1048576).toFixed(1)} MB |`);
  if (!r.buckets.length) L.push('| （なし） | | | |');
  const c = r.checks;
  L.push('', '## 確かめたこと（値は出さず、件数だけ）', '',
    `- 組織：${c.organizations.rows}件（slug：${c.organizations.slugs.join('・') || 'なし'}）。行に入っている org_id の種類：${c.organizations.distinct_org_id_in_rows}。1つの組織にそろっている：${c.organizations.all_rows_in_one_org ? 'はい' : '**いいえ**'}`,
    `- 担当者の連絡先が入っている仕入れ先：${c.suppliers_with_contacts}件`,
    `- 発注の担当窓口：入っている ${c.order_contact_shape.filled}件／電話番号らしい ${c.order_contact_shape.looks_like_phone}件／メールらしい ${c.order_contact_shape.looks_like_email}件`,
    `- 商品の区分：${Object.entries(c.products_by_category).map(([k, v]) => `${k} ${v}`).join('・') || 'なし'}`,
    `- 商品の状態：${Object.entries(c.products_by_status).map(([k, v]) => `${k} ${v}`).join('・') || 'なし'}／仕入れ先の無い商品：${c.products_without_supplier}件`,
    `- 商品の写真：バケット product-images が${c.product_images.bucket_exists ? 'ある' : '**無い**'}。商品が指している ${c.product_images.referenced}枚のうち、見つかった ${c.product_images.found_in_bucket}枚。バケットの中は ${c.product_images.files_in_bucket}枚`,
    `- 書類：案件が指している ${c.documents_files.referenced}件のうち、見つかった ${c.documents_files.found_in_bucket}件。バケットの中は ${c.documents_files.files_in_bucket}件`,
    `- 中身が同じ行（二重）：規制ルール ${c.duplicate_rows.reg_rules}行・必須記載項目 ${c.duplicate_rows.required_field_defs}行`,
    `- メンバーの役割：${Object.entries(c.profiles_by_role).map(([k, v]) => `${k} ${v}`).join('・') || 'なし'}／招待：${Object.entries(c.invites_by_role).map(([k, v]) => `${k} ${v}`).join('・') || 'なし'}（参加待ち ${c.invites_pending}件）`,
    `- 使っていない表の件数：parties ${c.unused_tables_rows.parties}・shipment_reg_checks ${c.unused_tables_rows.shipment_reg_checks}・audit_logs ${c.unused_tables_rows.audit_logs}`);
  if (r.main) L.push('', '## 本体の受け皿', '', `- v10 が流れている：${r.main.v10_applied ? 'はい' : `**いいえ**（足りない列：${r.main.missing_columns.join('・')}）`}`,
    `- 無いバケット：${r.main.buckets_missing.join('・') || 'なし'}`, `- すでにPASSAGEから入っている行：企業 ${r.main.already_from_passage.companies}・商品 ${r.main.already_from_passage.products}`,
    `- PASSAGEのメンバーのうち、本体のメンバーにもいる人：${r.main.passage_members_already_in_main}人`);
  if (r.written) L.push('', '## 書いた行', '', ...Object.entries(r.written).map(([k, v]) => `- ${k}：${v}`));
  if (r.files) L.push('', `## 写したファイル`, '', r.files.skipped ? '- 写していない（--skip-files）' : `- 写した：${r.files.copied}件／失敗：${r.files.failed.length}件`, ...r.files.failed.map((f) => `  - ${f.bucket}/${f.name}：${f.error}`));
  if (r.verify) {
    L.push('', '## 突き合わせ', '', '| 何を | PASSAGE | 本体 | 一致 |', '|---|---:|---:|---|', ...r.verify.counts.map((v) => `| ${v.what} | ${v.passage} | ${v.main} | ${v.ok ? '○' : '**×**'} |`));
    L.push('', '無作為の5件（商品の全列）：', '', ...r.verify.sample5.map((s) => `- ${s.passage_id.slice(0, 8)}…：${s.columns_checked}列を比べて、違い ${s.mismatched.length ? '**' + s.mismatched.join('・') + '**' : '0'}`));
    L.push('', `**すべて一致：${r.verify.all_ok ? 'はい' : 'いいえ'}**`);
  }
  return L.join('\n');
}

