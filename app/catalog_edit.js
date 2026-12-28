// 関連企業・商品の編集（PASSAGE の「商品」「仕入れ先」「スキャン」の画面を移したもの。指示書 v0.2 段階2）
// - 商品：追加・編集・削除・素材の入れ替え・写真・ラベルの写真から読み取る
// - 企業：編集・削除・担当者の連絡先（admin だけ）
// 見えない決まり：全角数字とカンマを直してから保存する／ケースの寸法は mm・重さは g、並びは幅・奥・高
import { esc } from './worldmap.js';
import { norm, prefOf, categoryOf } from './passage_map.mjs';
import { readLabel, shrink } from './ocr.js';

const $ = (s, r = document) => r.querySelector(s);
export const PREF47 = ['北海道', '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県', '茨城県', '栃木県', '群馬県', '埼玉県', '千葉県', '東京都', '神奈川県', '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県', '岐阜県', '静岡県', '愛知県', '三重県', '滋賀県', '京都府', '大阪府', '兵庫県', '奈良県', '和歌山県', '鳥取県', '島根県', '岡山県', '広島県', '山口県', '徳島県', '香川県', '愛媛県', '高知県', '福岡県', '佐賀県', '長崎県', '熊本県', '大分県', '宮崎県', '鹿児島県', '沖縄県'];
export const BROAD = [['food', '食品'], ['cosmetic', '化粧品'], ['cutlery', '刃物・金物'], ['general', '雑貨・その他']];
export const STATUS = [['active', '販売中'], ['stopped', '休止中'], ['discontinued', '終売']];
const BUCKET = 'product-images';
const rid = (p) => p + crypto.getRandomValues(new Uint8Array(5)).reduce((s, b) => s + b.toString(16).padStart(2, '0'), '');
const opts = (pairs, cur) => pairs.map(([v, l]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`).join('');

// 全角数字・カンマ・空白を直して数にする。空なら null。読めなければ項目名つきで止める
export function toNum(v, label, { int = false } = {}) {
  const s = String(v ?? '').normalize('NFKC').replace(/[,，、\s]/g, '').replace(/^[¥￥]/, '');
  if (!s) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) throw new Error(`${label}は0以上の数で入れてほしい（入れた値：${v}）`);
  if (int && !Number.isInteger(n)) throw new Error(`${label}は整数で入れてほしい（入れた値：${v}）`);
  return n;
}
const numStr = (v) => (v == null ? '' : String(v));
const half = (v) => String(v ?? '').normalize('NFKC').trim();

let E = null; // { CO, render }
export function init(CO, render) { E = { CO, render }; }
const ctx = () => E.CO.ctx;

// ---------------------------------------------------------------------------
// 写真：非公開バケットのパス → 1時間有効のURL（デモでは手元の写真をそのまま見せる）
const localPreview = new Map();
async function signed(paths) {
  const out = new Map();
  const want = paths.filter((p) => p && !localPreview.has(p));
  for (const p of paths) if (localPreview.has(p)) out.set(p, localPreview.get(p));
  if (want.length && !ctx().demo) {
    const { data } = await ctx().sb.storage.from(BUCKET).createSignedUrls(want, 3600);
    (data || []).forEach((d, i) => { if (d?.signedUrl) out.set(want[i], d.signedUrl); });
  }
  return out;
}
async function upload(pid, blob) {
  const path = `${pid}/${Date.now()}_${Math.random().toString(16).slice(2, 6)}.jpg`;
  if (ctx().demo) { localPreview.set(path, URL.createObjectURL(blob)); return path; }
  const { error } = await ctx().sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false });
  if (error) throw new Error('写真を上げられなかった：' + error.message);
  return path;
}
async function removeFiles(paths) {
  if (!paths.length || ctx().demo || !ctx().internal()) return;
  await ctx().sb.storage.from(BUCKET).remove(paths);
}

function dialog(id, label) {
  let d = $('#' + id);
  if (!d) { d = document.createElement('dialog'); d.id = id; d.className = 'wide'; d.setAttribute('aria-label', label); document.body.appendChild(d); }
  return d;
}

// ---------------------------------------------------------------------------
// 商品
// ---------------------------------------------------------------------------
export async function openProduct(id, presetCompany = '') {
  const { CO } = E;
  const isNew = !id;
  const p = isNew ? { id: rid('p'), company_id: presetCompany, name_ja: '', currency: 'JPY', tax_basis: 'excl', status: 'active', passage_category: '', image_paths: [], label_image_path: '', origin: '追加' }
    : structuredClone(CO.products.find((x) => x.id === id));
  if (!p) return;
  const mats = (CO.materials || []).filter((m) => m.product_id === p.id).sort((a, b) => a.sort_order - b.sort_order);
  const v10 = CO.v10;
  const internal = ctx().internal();
  const st = { photos: [...(p.image_paths || [])], label: p.label_image_path || '', removed: [], scanned: null };
  const companies = [...CO.companies].sort((a, b) => a.name.localeCompare(b.name, 'ja'));
  const d = dialog('dProduct', '商品の編集');
  const f = (k, label, extra = '', type = 'text') => `<div${extra.includes('wide') ? ' class="wide"' : ''}><label class="f" for="pe_${k}">${label}</label><input id="pe_${k}" type="${type}" value="${esc(numStr(p[k]))}" ${extra.replace('wide', '')}></div>`;
  const nf = (k, label, unit = '') => `<div><label class="f" for="pe_${k}">${label}${unit ? `（${unit}）` : ''}</label><input id="pe_${k}" inputmode="decimal" value="${esc(numStr(p[k]))}"></div>`;
  const ta = (k, label, rows = 2) => `<div class="wide"><label class="f" for="pe_${k}">${label}</label><textarea id="pe_${k}" rows="${rows}" maxlength="2000">${esc(p[k] || '')}</textarea></div>`;
  d.innerHTML = `<form id="peForm" method="dialog">
   <div class="dhead"><h2>${isNew ? '商品を追加' : '商品の編集'}</h2><button class="btn" value="cancel" formnovalidate aria-label="閉じる">×</button></div>
   ${p.origin === 'PASSAGE' ? '<p class="note">PASSAGEから移した商品。ここで直してよい（PASSAGEは閉じる予定）。</p>' : ''}
   ${v10 ? '' : '<p class="note warn">データベースの更新（v10）がまだなので、区分・荷姿・税抜/税込・素材・写真は保存できない。</p>'}
   <div class="scanbox">
    <label class="btn" for="peScan">ラベルの写真から読み取る</label>
    <input id="peScan" type="file" accept="image/*" capture="environment" hidden>
    <span class="note" id="peScanMsg" role="status">裏面のラベルを撮ると、商品名・区分・HSコードの候補を入れる。空いている欄だけ埋める。</span>
    <div id="peScanOut"></div>
   </div>
   <h3 class="dsec">基本</h3>
   <div class="form">
    <div class="wide"><label class="f" for="pe_company_id">企業</label><select id="pe_company_id"><option value="">（企業未登録）</option>${companies.map((c) => `<option value="${esc(c.id)}"${c.id === p.company_id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
    ${f('name_ja', '商品名（日本語・必須）', 'wide required maxlength="120"')}
    ${f('name_en', '英語の商品名', 'wide maxlength="160"')}
    ${v10 ? `<div><label class="f" for="pe_passage_category">区分</label><select id="pe_passage_category"><option value="">—</option>${opts(BROAD, p.passage_category)}</select></div>` : ''}
    <div><label class="f" for="pe_category">品目</label><input id="pe_category" list="peCats" value="${esc(p.category || '')}" placeholder="空ならHSコードから自動"><datalist id="peCats">${[...new Set(CO.products.map((x) => x.category).filter(Boolean))].sort().map((c) => `<option value="${esc(c)}">`).join('')}</datalist></div>
    <div><label class="f" for="pe_status">状態</label><select id="pe_status">${opts(STATUS, p.status || 'active')}</select></div>
    ${f('jan_code', 'JANコード', 'maxlength="40" placeholder="申請中 など文字も可"')}
    ${f('hs_code', 'HSコード（目安）', 'maxlength="20" placeholder="例 2103.90"')}
   </div>
   <h3 class="dsec">価格</h3>
   <div class="form">
    ${internal ? nf('wholesale_price', '卸値（SandBoxConnectionsだけが見る）') : ''}${nf('retail_price', '小売価格')}
    ${v10 ? `<div><label class="f" for="pe_tax_basis">税</label><select id="pe_tax_basis">${opts([['excl', '税抜'], ['incl', '税込']], p.tax_basis || 'excl')}</select></div>` : ''}
    ${f('currency', '通貨', 'maxlength="8"')}
   </div>
   ${v10 ? `<h3 class="dsec">荷姿と取引条件</h3>
   <div class="form">
    ${nf('units_per_case', 'ケースの入数')}${f('units_per_case_note', '入数の説明', 'maxlength="120" placeholder="例 1セット（夫婦椀2＋箸2膳）"')}
    ${nf('case_width_mm', 'ケースの幅', 'mm')}${nf('case_depth_mm', '奥行き', 'mm')}${nf('case_height_mm', '高さ', 'mm')}${nf('case_weight_g', 'ケースの重さ', 'g')}
    ${f('min_order_qty', '最低発注量', 'maxlength="40"')}${f('min_delivery_unit', '最小納品単位', 'maxlength="60" placeholder="例 1セットから"')}${f('lead_time', '納期', 'maxlength="60" placeholder="例 1週間以内"')}
   </div>` : `<h3 class="dsec">取引条件</h3><div class="form">${f('min_order_qty', '最低発注量', 'maxlength="40"')}${f('lead_time', '納期', 'maxlength="60"')}</div>`}
   <h3 class="dsec">紹介</h3>
   <div class="form">
    ${ta('description', '商品の特徴', 3)}${ta('usage', '使い方・用途')}${ta('story', 'ブランドの物語', 3)}
    ${ta('export_history', '海外での販売実績')}${ta('certifications', '取得済みの認証')}
    ${v10 ? `<div><label class="chk"><input type="checkbox" id="pe_has_sds"${p.has_sds ? ' checked' : ''}> SDS（安全データシート）がある</label></div>` : ''}
   </div>
   ${v10 ? `<h3 class="dsec">素材</h3>
   <table class="ptable" id="peMats"><thead><tr><th>部位</th><th>素材</th><th></th></tr></thead><tbody>${mats.map(matRow).join('')}</tbody></table>
   <button type="button" class="btn ghost" id="peMatAdd">素材の行を足す</button>
   <h3 class="dsec">写真</h3>
   <div class="pphotos" id="pePhotos"></div>
   ${internal ? `<label class="btn" for="peUp">写真を足す</label><input id="peUp" type="file" accept="image/*" multiple hidden> <span class="note">長辺1600pxに縮めて保存する。</span>` : '<p class="note">写真の追加・削除は SandBoxConnections のメンバーだけができる。</p>'}` : ''}
   <p class="note" id="peMsg" role="status"></p>
   <div class="row dfoot"><button class="btn primary" value="save">保存する</button>${!isNew && internal ? '<button type="button" class="btn ghost" id="peDel">この商品を削除</button>' : ''}</div>
  </form>`;

  const paintPhotos = async () => {
    const box = $('#pePhotos'); if (!box) return;
    const all = [...(st.label ? [st.label] : []), ...st.photos];
    if (!all.length) { box.innerHTML = '<p class="note">写真はまだない。</p>'; return; }
    const urls = await signed(all);
    box.innerHTML = all.map((path) => `<figure><img src="${esc(urls.get(path) || '')}" alt="${path === st.label ? 'ラベルの写真' : '商品の写真'}" loading="lazy">
      <figcaption>${path === st.label ? '<b>ラベル</b>' : '商品'}${internal ? ` <button type="button" class="btn ghost sm" data-ph-label="${esc(path)}"${path === st.label ? ' hidden' : ''}>ラベルにする</button> <button type="button" class="btn ghost sm" data-ph-del="${esc(path)}">外す</button>` : ''}</figcaption></figure>`).join('');
  };
  paintPhotos();

  d.onclick = async (e) => {
    const t = e.target;
    if (t.id === 'peMatAdd') { $('#peMats tbody').insertAdjacentHTML('beforeend', matRow({})); return; }
    if (t.dataset.matDel != null) { t.closest('tr').remove(); return; }
    if (t.dataset.phLabel) { if (st.label) st.photos.unshift(st.label); st.photos = st.photos.filter((x) => x !== t.dataset.phLabel); st.label = t.dataset.phLabel; paintPhotos(); return; }
    if (t.dataset.phDel) { const x = t.dataset.phDel; if (st.label === x) st.label = ''; st.photos = st.photos.filter((y) => y !== x); st.removed.push(x); paintPhotos(); return; }
    if (t.dataset.hsPick) { $('#pe_hs_code').value = t.dataset.hsPick; return; }
    if (t.id === 'peDel') {
      if (!t.dataset.sure) { t.dataset.sure = '1'; t.textContent = 'もう一度押すと削除（元に戻せない）'; return; }
      try {
        if (!ctx().demo) { const { error } = await ctx().sb.from('products').delete().eq('id', p.id); if (error) throw error; }
        await removeFiles([...(p.image_paths || []), p.label_image_path].filter(Boolean));
        CO.products = CO.products.filter((x) => x.id !== p.id); CO.materials = (CO.materials || []).filter((m) => m.product_id !== p.id);
        d.close(); E.render();
      } catch (err) { $('#peMsg').textContent = '削除できなかった：' + (/ec_stock/.test(err.message) ? '在庫の記録がある商品は消せない。EC › 在庫で「数える」を切る。' : err.message); }
    }
  };
  d.onchange = async (e) => {
    if (e.target.id === 'peUp') {
      const msg = $('#peMsg'); msg.textContent = '写真を縮めて上げている…';
      try { for (const file of e.target.files) { const img = await shrink(file); st.photos.push(await upload(p.id, img.blob)); } msg.textContent = '写真を足した。保存すると商品に付く。'; }
      catch (err) { msg.textContent = err.message; }
      e.target.value = ''; paintPhotos();
    }
    if (e.target.id === 'peScan' && e.target.files[0]) {
      const msg = $('#peScanMsg'); msg.textContent = '読み取っている…（最大45秒）';
      try {
        const { result, image } = await readLabel(ctx(), e.target.files[0]);
        st.scanned = image;
        const fill = (id, v) => { const el = $('#' + id); if (el && v && !el.value.trim()) el.value = v; };
        fill('pe_name_ja', result.product_name);
        if ($('#pe_passage_category') && !$('#pe_passage_category').value) $('#pe_passage_category').value = result.category || '';
        fill('pe_hs_code', result.hs_candidates?.[0]?.code);
        $('#peScanOut').innerHTML = scanResult(result, internal && v10);
        msg.textContent = `読み取った（確からしさ ${result.ocr_confidence != null ? Math.round(result.ocr_confidence * 100) + '%' : '不明'}）。空いていた欄に入れた。HSコードは候補なので、最後は人が確かめる。`;
      } catch (err) { msg.textContent = `読み取れなかった：${err.message}　手入力で続けてほしい。`; }
      e.target.value = '';
    }
  };
  d.onsubmit = async (e) => {
    if (e.submitter?.value !== 'save') return;
    e.preventDefault();
    const msg = $('#peMsg');
    try {
      const val = (k) => ($('#pe_' + k)?.value ?? '').trim();
      const name = val('name_ja'); if (!name) throw new Error('商品名（日本語）は必須。');
      const doc = {
        company_id: val('company_id') || null, name_ja: name, name_en: val('name_en'), jan_code: half(val('jan_code')), hs_code: half(val('hs_code')),
        status: val('status'), currency: half(val('currency')).toUpperCase() || 'JPY',
        retail_price: toNum(val('retail_price'), '小売価格'),
        min_order_qty: half(val('min_order_qty')), lead_time: val('lead_time'),
        description: val('description'), usage: val('usage'), story: val('story'), export_history: val('export_history'), certifications: val('certifications'),
        updated_at: new Date().toISOString(),
      };
      if (v10) {
        Object.assign(doc, {
          passage_category: val('passage_category'), tax_basis: val('tax_basis') || 'excl', has_sds: !!$('#pe_has_sds')?.checked,
          units_per_case: toNum(val('units_per_case'), 'ケースの入数', { int: true }), units_per_case_note: val('units_per_case_note'),
          case_width_mm: toNum(val('case_width_mm'), 'ケースの幅'), case_depth_mm: toNum(val('case_depth_mm'), '奥行き'), case_height_mm: toNum(val('case_height_mm'), '高さ'),
          case_weight_g: toNum(val('case_weight_g'), 'ケースの重さ'), min_delivery_unit: val('min_delivery_unit'),
        });
        if (st.scanned && $('#peKeepLabel')?.checked) { const path = await upload(p.id, st.scanned.blob); if (st.label) st.photos.unshift(st.label); st.label = path; }
        doc.image_paths = st.photos; doc.label_image_path = st.label;
      }
      doc.category = val('category') || categoryOf(doc.hs_code, doc.passage_category || '');
      const wholesale = internal ? toNum(val('wholesale_price'), '卸値') : undefined;
      let saved;
      if (ctx().demo) saved = { ...p, ...doc };
      else if (isNew) { const r = await ctx().sb.from('products').insert({ id: p.id, origin: '追加', ...doc }).select().single(); if (r.error) throw r.error; saved = r.data; }
      else { const r = await ctx().sb.from('products').update(doc).eq('id', p.id).select().single(); if (r.error) throw r.error; saved = r.data; }
      // 卸値は admin だけの表（v11）。partner の保存では触らない
      if (internal && !ctx().demo) {
        const r = wholesale == null ? await ctx().sb.from('product_wholesale').delete().eq('product_id', p.id)
          : await ctx().sb.from('product_wholesale').upsert({ product_id: p.id, wholesale_price: wholesale, updated_at: new Date().toISOString() });
        if (r.error) throw r.error;
      }
      if (internal) saved.wholesale_price = wholesale ?? null; else saved.wholesale_price = undefined;
      if (v10) {
        const rows = [...d.querySelectorAll('#peMats tbody tr')].map((tr) => ({ part: tr.querySelector('[data-k="part"]').value.trim(), material: tr.querySelector('[data-k="material"]').value.trim() })).filter((r) => r.part || r.material);
        if (!ctx().demo) { const r = await ctx().sb.rpc('replace_product_materials', { p_product_id: p.id, p_rows: rows }); if (r.error) throw r.error; }
        CO.materials = [...(CO.materials || []).filter((m) => m.product_id !== p.id), ...rows.map((r, i) => ({ product_id: p.id, sort_order: i, ...r }))];
        await removeFiles(st.removed);
      }
      saved.image_urls = saved.image_urls || [];
      const thumbPath = (saved.image_paths || [])[0] || saved.label_image_path;
      if (thumbPath) saved.thumb = (await signed([thumbPath])).get(thumbPath);
      CO.products = isNew ? [...CO.products, saved] : CO.products.map((x) => (x.id === p.id ? saved : x));
      d.close(); E.render();
    } catch (err) { msg.textContent = '保存できなかった：' + (err.message || err); }
  };
  d.showModal();
}
function matRow(m) {
  return `<tr><td><input data-k="part" maxlength="80" value="${esc(m.part || '')}" placeholder="例 椀" aria-label="部位"></td><td><input data-k="material" maxlength="120" value="${esc(m.material || '')}" placeholder="例 能登ヒバ／本漆塗" aria-label="素材"></td><td><button type="button" class="btn ghost sm" data-mat-del>消す</button></td></tr>`;
}
function scanResult(r, canKeep) {
  const fields = Object.entries(r.fields || {}).filter(([, v]) => v && v !== '記載なし');
  return `<div class="scanres">
    ${fields.length ? `<dl>${fields.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : '<p class="note">ラベルの項目は読み取れなかった。</p>'}
    ${(r.hs_candidates || []).length ? `<p class="f">HSコードの候補（押すと入れる）</p><div class="tags">${r.hs_candidates.map((h) => `<button type="button" class="tag" data-hs-pick="${esc(h.code)}" title="${esc(h.basis || '')}">${esc(h.code)} ${esc(h.label || '')}（${Math.round((h.confidence || 0) * 100)}%）</button>`).join('')}</div>` : ''}
    ${canKeep ? '<label class="chk note"><input type="checkbox" id="peKeepLabel" checked> 読み取った写真を、この商品のラベルの写真として保存する</label>' : ''}
  </div>`;
}

// ---------------------------------------------------------------------------
// 企業
// ---------------------------------------------------------------------------
export async function openCompany(id) {
  const { CO } = E;
  const c = structuredClone(CO.companies.find((x) => x.id === id)); if (!c) return;
  const internal = ctx().internal();
  let contact = null;
  if (internal && CO.v10) {
    if (ctx().demo) contact = (CO.contacts || []).find((x) => x.company_id === id) || null;
    else { const r = await ctx().sb.from('company_contacts').select('*').eq('company_id', id).order('created_at').limit(1); contact = r.data?.[0] || null; }
  }
  const k = contact || {};
  const d = dialog('dCompany', '企業の編集');
  const f = (key, label, extra = '') => `<div${extra.includes('wide') ? ' class="wide"' : ''}><label class="f" for="ce_${key}">${label}</label><input id="ce_${key}" value="${esc(c[key] || '')}" ${extra.replace('wide', '')}></div>`;
  const cf = (key, label, type = 'text') => `<div><label class="f" for="cc_${key}">${label}</label><input id="cc_${key}" type="${type}" maxlength="120" value="${esc(k[key] || '')}"></div>`;
  d.innerHTML = `<form id="ceForm" method="dialog">
   <div class="dhead"><h2>企業の編集</h2><button class="btn" value="cancel" formnovalidate aria-label="閉じる">×</button></div>
   <div class="form">
    ${f('name', '会社名（必須）', 'wide required maxlength="120"')}
    <div><label class="f" for="ce_prefecture">都道府県</label><select id="ce_prefecture"><option value="">（未選択）</option>${PREF47.map((x) => `<option${x === c.prefecture ? ' selected' : ''}>${x}</option>`).join('')}</select></div>
    ${f('address', '本社の住所', 'wide maxlength="200"')}
    ${f('factory_address', '工場の住所', 'wide maxlength="200"')}
    ${CO.v10 ? f('storage_address', '保管場所の住所', 'wide maxlength="200"') : ''}
    ${f('sales_channels', '販路', 'wide maxlength="200"')}
    ${f('description', '企業紹介', 'wide maxlength="300"')}
    ${f('url', 'ウェブサイト', 'wide type="url" placeholder="https://"')}
    ${CO.v10 ? `${f('order_method', '発注の方法', 'list="ceMethods" maxlength="40"')}<datalist id="ceMethods"><option value="メール"><option value="FAX"><option value="電話"><option value="その他"></datalist>
    ${f('order_contact', '発注の担当窓口', 'maxlength="120" placeholder="部署名など（人の名前・電話番号は下の担当者へ）"')}` : ''}
    <div class="wide"><label class="chk"><input type="checkbox" id="ce_verified"${c.verified ? ' checked' : ''}> 確認済み（現地調査で自動で追加した企業は、確かめたら付ける）</label></div>
   </div>
   ${internal && CO.v10 ? `<h3 class="dsec">担当者の連絡先 <span class="cnt">SandBoxConnections だけが見る</span></h3><p class="note">ここに出るのは1人目だけ。2人目からは「参加企業」の企業の画面の「名刺」で足す。</p>
   <div class="form">${cf('contact_name', '担当者の名前')}${cf('title', '役職')}${cf('tel', '電話', 'tel')}${cf('mobile', '携帯', 'tel')}${cf('email', 'メール', 'email')}${cf('fax', 'FAX', 'tel')}</div>` : ''}
   <p class="note" id="ceMsg" role="status"></p>
   <div class="row dfoot"><button class="btn primary" value="save">保存する</button>${internal ? '<button type="button" class="btn ghost" id="ceDel">この企業を削除</button>' : ''}</div>
  </form>`;
  d.onclick = async (e) => {
    const t = e.target; if (t.id !== 'ceDel') return;
    const n = CO.products.filter((p) => p.company_id === id).length;
    // 調査が入っている企業は消せない（v32・データベースでも止める）
    if (!ctx().demo) { const r = await ctx().sb.from('projects').select('id', { count: 'exact', head: true }).eq('company_id', id); if (r.count) { $('#ceMsg').textContent = `この企業には調査が${r.count}件入っているので消せない。`; return; } }
    if (!t.dataset.sure) { t.dataset.sure = '1'; t.textContent = `もう一度押すと削除（元に戻せない${n ? `。商品${n}品は「企業未登録」になる` : ''}）`; return; }
    try {
      if (!ctx().demo) { const { error } = await ctx().sb.from('companies').delete().eq('id', id); if (error) throw error; }
      CO.companies = CO.companies.filter((x) => x.id !== id); CO.products.forEach((p) => { if (p.company_id === id) p.company_id = null; });
      d.close(); E.render();
    } catch (err) { $('#ceMsg').textContent = '削除できなかった：' + err.message; }
  };
  d.onsubmit = async (e) => {
    if (e.submitter?.value !== 'save') return;
    e.preventDefault();
    const msg = $('#ceMsg'); const val = (key) => ($('#ce_' + key)?.value ?? '').trim();
    try {
      const doc = { name: val('name'), prefecture: val('prefecture'), address: val('address'), factory_address: val('factory_address'), sales_channels: val('sales_channels'),
        description: val('description'), url: val('url'), verified: !!$('#ce_verified').checked, updated_at: new Date().toISOString() };
      if (!doc.name) throw new Error('会社名は必須。');
      if (doc.url && !/^https?:\/\//.test(doc.url)) throw new Error('ウェブサイトは http(s):// で始まるものだけ。');
      if (!doc.prefecture) doc.prefecture = prefOf(doc.address || doc.factory_address);
      doc.name_norm = norm(doc.name);
      if (CO.v10) Object.assign(doc, { storage_address: val('storage_address'), order_method: val('order_method'), order_contact: val('order_contact') });
      let saved = { ...c, ...doc };
      if (!ctx().demo) { const r = await ctx().sb.from('companies').update(doc).eq('id', id).select().single(); if (r.error) throw r.error; saved = r.data; }
      if (internal && CO.v10) {
        const cv = (key) => ($('#cc_' + key)?.value ?? '').trim();
        const kd = { contact_name: cv('contact_name'), title: cv('title'), tel: cv('tel'), mobile: cv('mobile'), email: cv('email'), fax: cv('fax'), updated_at: new Date().toISOString() };
        const any = Object.entries(kd).some(([kk, v]) => kk !== 'updated_at' && v);
        if (ctx().demo) { CO.contacts = [...(CO.contacts || []).filter((x) => x.company_id !== id), ...(any ? [{ company_id: id, ...kd }] : [])]; }
        else if (contact) { const r = await ctx().sb.from('company_contacts').update(kd).eq('id', contact.id); if (r.error) throw r.error; }
        else if (any) { const r = await ctx().sb.from('company_contacts').insert({ company_id: id, ...kd }); if (r.error) throw r.error; }
      }
      CO.companies = CO.companies.map((x) => (x.id === id ? saved : x));
      d.close(); E.render(); window.dispatchEvent(new Event('itaku:projects'));   // 参加企業の画面も、次に開いたとき新しい名前で読みなおす
    } catch (err) { msg.textContent = '保存できなかった：' + (err.code === '23505' ? '同じ名前の企業がもう登録されている。' : err.message || err); }
  };
  d.showModal();
}
