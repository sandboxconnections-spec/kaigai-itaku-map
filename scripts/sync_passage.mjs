// PASSAGE → 社内ツールの同期（毎日）
// 1) PASSAGE の企業（suppliers）と商品（products）を「関連企業・商品」に写す（担当者の氏名・電話・メールは写さない）
// 2) PASSAGE の現地調査（field_observations）を写し、製造会社を関連企業に、インポーターを海外インポーターに自動で振り分ける
//    見つからなければ「現地調査で追加（要確認）」として新しく作る
// 環境変数：SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY（社内ツール）、PASSAGE_URL / PASSAGE_SERVICE_ROLE_KEY（PASSAGE）、
//           PASSAGE_BUCKET（商品画像のバケット名。要確認）、PASSAGE_OBS_BUCKET（現地調査の写真。既定 field-photos）
// 使い方：node scripts/sync_passage.mjs [--dry-run]
import { need, rest } from './lib.mjs';

const DRY = process.argv.includes('--dry-run');
need('SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'PASSAGE_URL', 'PASSAGE_SERVICE_ROLE_KEY');
const P_URL = process.env.PASSAGE_URL.replace(/\/$/, '');
const P_KEY = process.env.PASSAGE_SERVICE_ROLE_KEY;
const BUCKET = process.env.PASSAGE_BUCKET || 'product-images';
const OBS_BUCKET = process.env.PASSAGE_OBS_BUCKET || 'field-photos';

async function passage(path) {
  const res = await fetch(`${P_URL}/rest/v1/${path}`, { headers: { apikey: P_KEY, Authorization: `Bearer ${P_KEY}` } });
  if (res.status === 404 || res.status === 400) return null; // テーブルがまだ無い（現地調査モード導入前）
  if (!res.ok) throw new Error(`PASSAGE ${path} → ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.json();
}
// 商品画像：URLならそのまま、保存パスなら8日有効の署名URLを作る（毎日同期するので切れない）
async function signed(path, bucket = BUCKET) {
  if (!path) return '';
  if (/^https?:\/\//.test(path)) return path;
  const res = await fetch(`${P_URL}/storage/v1/object/sign/${bucket}/${path.replace(/^\/+/, '')}`, {
    method: 'POST', headers: { apikey: P_KEY, Authorization: `Bearer ${P_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 8 * 86400 }),
  });
  if (!res.ok) return '';
  const j = await res.json(); return j.signedURL ? `${P_URL}/storage/v1${j.signedURL}` : '';
}

// 会社名の照合用（株式会社・Co., Ltd. などを除く）
export function norm(name) {
  return String(name || '').normalize('NFKC').toLowerCase()
    .replace(/株式会社|有限会社|合同会社|合資会社|（株）|\(株\)|㈱|（有）|\(有\)/g, '')
    .replace(/\b(co|company|corp|corporation|inc|ltd|limited|llc|pte|sdn|bhd|pt|jsc|gmbh|s\.?a\.?s?|srl|s\.?r\.?o|pty|plc|oü|a\/s|kft)\b\.?/g, '')
    .replace(/[\s.,'"()（）・\-–_&＆/]+/g, '');
}
const PREFS = ['北海道', '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県', '茨城県', '栃木県', '群馬県', '埼玉県', '千葉県', '東京都', '神奈川県', '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県', '岐阜県', '静岡県', '愛知県', '三重県', '滋賀県', '京都府', '大阪府', '兵庫県', '奈良県', '和歌山県', '鳥取県', '島根県', '岡山県', '広島県', '山口県', '徳島県', '香川県', '愛媛県', '高知県', '福岡県', '佐賀県', '長崎県', '熊本県', '大分県', '宮崎県', '鹿児島県', '沖縄県'];
const prefOf = (addr) => PREFS.find((p) => String(addr || '').includes(p)) || PREFS.find((p) => String(addr || '').includes(p.replace(/[都府県]$/, ''))) || '';
// PASSAGE の区分（food/cosmetic/cutlery/general）は粗いので、HSコードの類（上2桁）から品目を細かく出す
const BROAD = { food: '食品', cosmetic: '化粧品', cutlery: '刃物・金物', general: '雑貨' };
const HS = { '02': '肉', '03': '水産物', '04': '乳製品・卵・はちみつ', '07': '野菜', '08': '果物・ナッツ', '09': '茶・コーヒー・香辛料', '10': '米・穀物', '11': '粉・でん粉', '12': '種子・海藻', '13': 'エキス', '15': '油脂', '16': '肉・魚の加工品', '17': '菓子（砂糖）', '18': 'チョコレート', '19': '麺・菓子・パン', '20': '野菜・果実の加工品', '21': '調味料・加工食品', '22': '酒・飲料', '23': 'ペットフード・飼料', '33': '化粧品・香料', '34': '石けん・洗剤', '39': 'プラスチック製品', '42': '革製品', '44': '木製品', '46': '竹・かご製品', '48': '紙製品', '49': '印刷物', '61': '衣類', '62': '衣類', '63': '布製品', '64': '履物', '65': '帽子', '66': '傘', '67': '造花・かつら', '69': '陶磁器', '70': 'ガラス製品', '71': '宝飾', '73': '鉄鋼製品', '74': '銅製品', '76': 'アルミ製品', '82': '刃物・工具', '83': '金属雑貨', '84': '機械', '85': '電気機器', '90': '光学・医療機器', '91': '時計', '92': '楽器', '94': '家具・照明', '95': '玩具・スポーツ用品', '96': '文具・雑品', '97': '美術品' };
export function categoryOf(hs, broad) {
  const ch = String(hs || '').replace(/\D/g, '').slice(0, 2);
  if (ch === '50' || ch === '51' || ch === '52' || ch === '53' || ch === '54' || ch === '55' || ch === '56' || ch === '57' || ch === '58' || ch === '59' || ch === '60') return '繊維・生地';
  return HS[ch] || BROAD[broad] || String(broad || '');
}
const txt = (v) => (v == null ? '' : Array.isArray(v) ? v.join('、') : typeof v === 'object' ? JSON.stringify(v) : String(v));
const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

async function upsert(table, rows, conflict) {
  if (!rows.length) return;
  if (DRY) { console.log(`[試運転] ${table} ${rows.length}件`); return; }
  for (let i = 0; i < rows.length; i += 200) {
    await rest(`${table}?on_conflict=${conflict}`, { method: 'POST', prefer: 'resolution=merge-duplicates', body: rows.slice(i, i + 200) });
  }
}

const log = [];
// ---- 1) 企業・商品 ----
const suppliers = (await passage('suppliers?select=id,company_name,address,factory_address,sales_channels')) || [];
await upsert('companies', suppliers.filter((s) => s.company_name).map((s) => ({
  id: 'c_' + s.id.replace(/-/g, '').slice(0, 12), passage_id: s.id, name: s.company_name, name_norm: norm(s.company_name),
  address: txt(s.address), prefecture: prefOf(s.address || s.factory_address), factory_address: txt(s.factory_address),
  sales_channels: txt(s.sales_channels), origin: 'PASSAGE', verified: true, updated_at: new Date().toISOString(),
})), 'passage_id');
log.push(`企業 ${suppliers.length}`);

const prods = (await passage('products?select=*')) || [];
const prodRows = [];
for (const p of prods) {
  const imgs = [];
  for (const path of [...(p.image_paths || []), p.label_image_path].filter(Boolean).slice(0, 4)) { const u = await signed(path); if (u) imgs.push(u); }
  prodRows.push({
    id: 'p_' + p.id.replace(/-/g, '').slice(0, 12), passage_id: p.id, company_id: p.supplier_id ? 'c_' + p.supplier_id.replace(/-/g, '').slice(0, 12) : null,
    name_ja: txt(p.name_ja), name_en: txt(p.name_en), category: categoryOf(p.hs_code, p.category), description: txt(p.description), story: txt(p.story),
    usage: txt(p.usage_description), jan_code: txt(p.jan_code), hs_code: txt(p.hs_code), certifications: txt(p.certifications),
    export_history: txt(p.export_history), retail_price: num(p.retail_price), wholesale_price: num(p.wholesale_price), currency: txt(p.currency) || 'JPY',
    min_order_qty: txt(p.min_order_qty), lead_time: txt(p.lead_time), status: txt(p.status), image_urls: imgs, origin: 'PASSAGE', updated_at: new Date().toISOString(),
  });
}
await upsert('products', prodRows, 'passage_id');
log.push(`商品 ${prods.length}`);

// ---- 2) 現地調査（PASSAGE に field_observations が出来てから動く） ----
const obs = await passage('field_observations?select=*&order=created_at.asc');
if (obs === null) log.push('現地調査：PASSAGE側の表がまだ無い');
else {
  const companies = DRY ? [] : await rest('companies?select=id,name_norm');
  const importers = DRY ? [] : await rest('importers?select=id,name,name_norm');
  const products = DRY ? [] : await rest('products?select=id,company_id,name_ja,jan_code');
  const cMap = new Map(companies.map((c) => [c.name_norm, c.id]));
  const iMap = new Map(importers.map((i) => [i.name_norm || norm(i.name), i.id]));
  let newC = 0; let newI = 0; let newP = 0;
  const rows = [];
  for (const o of obs) {
    const f = o.fields || o; // PASSAGE 側で fields(jsonb) にまとめる場合にも対応
    const mName = txt(f.manufacturer_name); const iName = txt(f.importer_name);
    let companyId = mName ? cMap.get(norm(mName)) : null;
    if (mName && !companyId) {
      companyId = 'c_obs_' + norm(mName).slice(0, 16);
      await upsert('companies', [{ id: companyId, name: mName, name_norm: norm(mName), address: txt(f.manufacturer_address), prefecture: prefOf(f.manufacturer_address), origin: '現地調査', verified: false }], 'id');
      cMap.set(norm(mName), companyId); newC++;
    }
    let importerId = iName ? iMap.get(norm(iName)) : null;
    if (iName && !importerId) {
      importerId = 'i_obs_' + norm(iName).slice(0, 16);
      await upsert('importers', [{ id: importerId, name: iName, name_norm: norm(iName), country: txt(f.importer_country || o.country), city: txt(o.city),
        detail: txt(f.importer_address), category: '食品・飲料', buyer_types: [], interests: [], source: '現地調査（PASSAGE・学生撮影）', origin: '現地調査' }], 'id');
      iMap.set(norm(iName), importerId); newI++;
    }
    let productId = null;
    const barcode = txt(f.barcode); const pName = txt(f.product_name);
    const hit = products.find((p) => (barcode && p.jan_code === barcode) || (pName && p.company_id === companyId && norm(p.name_ja) === norm(pName)));
    if (hit) productId = hit.id;
    else if (pName && companyId) {
      productId = 'p_obs_' + (barcode || norm(pName).slice(0, 16));
      await upsert('products', [{ id: productId, company_id: companyId, name_ja: pName, name_en: txt(f.product_name_en), category: categoryOf(f.hs_code, f.category), jan_code: barcode, origin: '現地調査' }], 'id');
      products.push({ id: productId, company_id: companyId, name_ja: pName, jan_code: barcode }); newP++;
    }
    rows.push({
      id: 'o_' + String(o.id).replace(/-/g, '').slice(0, 12), passage_id: String(o.id), product_name: pName, brand: txt(f.brand),
      manufacturer_name: mName, manufacturer_address: txt(f.manufacturer_address), importer_name: iName, importer_address: txt(f.importer_address),
      importer_country: txt(f.importer_country), country: txt(o.country || f.country), city: txt(o.city || f.city), store: txt(o.store || f.store),
      price: num(f.price), currency: txt(f.currency), barcode, photo_url: await signed(o.photo_path || o.image_path || '', OBS_BUCKET),
      captured_by: txt(o.captured_by_name || ''), captured_at: o.captured_at || o.created_at || null,
      company_id: companyId, product_id: productId, importer_id: importerId, raw: f, updated_at: new Date().toISOString(),
    });
  }
  await upsert('field_observations', rows, 'passage_id');
  log.push(`現地調査 ${obs.length}（新しい企業 ${newC}・インポーター ${newI}・商品 ${newP}）`);
}

const summary = log.join('／');
console.log(summary);
if (!DRY) await rest('sync_runs', { method: 'POST', body: { source: 'PASSAGE', summary } });
