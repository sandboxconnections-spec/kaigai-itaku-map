// 関連企業・商品：2×2インターンシップ／丸ごと海外事業部で扱う企業と商品（PASSAGEから同期）＋学生の現地調査
import { esc } from './worldmap.js';
import { init as initEdit, openProduct, openCompany, PREF47 } from './catalog_edit.js';
import { norm } from './passage_map.mjs';

const $ = (s, r = document) => r.querySelector(s);
const CO = { companies: [], products: [], obs: [], materials: [], contacts: [], v10: false, importers: new Map(), lastSync: '', ctx: null, view: 'products', q: '', cat: 'すべて', pref: '', origin: 'すべて', st: 'すべて', loaded: false, wired: false };
const OBS_ST = ['自動分類', '確認済み', '要確認', '対象外'];
const ORIGINS = ['すべて', '参加企業', 'PASSAGE', '現地調査', '追加'];
const yen = (v, c) => (v == null ? '' : `${Number(v).toLocaleString('ja-JP')}${c && c !== 'JPY' ? ' ' + c : '円'}`);
const comp = (id) => CO.companies.find((c) => c.id === id);
const prodsOf = (cid) => CO.products.filter((p) => p.company_id === cid);
const obsOfC = (cid) => CO.obs.filter((o) => o.company_id === cid);
const obsOfP = (pid) => CO.obs.filter((o) => o.product_id === pid);
const uniq = (a) => [...new Set(a.filter(Boolean))];

async function load() {
  const ctx = CO.ctx;
  if (ctx.demo) {
    const d = await fetch('data/companies_sample.json').then((r) => r.json()).catch(() => ({ companies: [], products: [], observations: [] }));
    CO.companies = d.companies; CO.products = d.products; CO.obs = d.observations; CO.lastSync = 'デモ用サンプル'; CO.v10 = true; CO.materials = d.materials || [];
    if (!ctx.internal()) CO.products.forEach((p) => { delete p.wholesale_price; }); // 本番と同じく partner には卸値を渡さない
    const im = await fetch('data/importers.json').then((r) => r.json()).catch(() => ({ importers: [] }));
    CO.importers = new Map(im.importers.map((i) => [i.id, i])); return;
  }
  const sb = ctx.sb;
  const [c, p, o, i, s] = await Promise.all([
    sb.from('companies').select('*').order('name'), sb.from('products').select('*').order('name_ja'),
    sb.from('field_observations').select('*').order('captured_at', { ascending: false }),
    sb.from('importers').select('id,name,country,city'), sb.from('sync_runs').select('*').order('ran_at', { ascending: false }).limit(1),
  ]);
  for (const r of [c, p, o, i]) if (r.error) throw r.error;
  CO.companies = c.data; CO.products = p.data.map((x) => ({ ...x, image_urls: x.image_urls || [] })); CO.obs = o.data;
  // v10（PASSAGEの受け皿）が流れていれば、素材も読む。まだなら古い項目だけで動かす
  const m = await sb.from('product_materials').select('*').order('sort_order');
  CO.v10 = !m.error; CO.materials = m.error ? [] : m.data;
  // 卸値は admin だけの表（v11）。partner には読みに行かない（読んでも0件）
  if (ctx.internal()) {
    const w = await sb.from('product_wholesale').select('product_id,wholesale_price');
    if (!w.error) { const byId = new Map(w.data.map((r) => [r.product_id, r.wholesale_price])); CO.products.forEach((p) => { p.wholesale_price = byId.get(p.id) ?? null; }); }
  }
  await signThumbs(sb);
  CO.importers = new Map(i.data.map((x) => [x.id, x]));
  const last = s.data?.[0]; CO.lastSync = last ? `${last.ran_at.slice(0, 16).replace('T', ' ')}　${last.summary}` : 'まだ取り込んでいない';
}

// 商品の写真は非公開バケット product-images にパスで持つ。見るときに1時間有効のURLを作る
async function signThumbs(sb) {
  const want = CO.products.map((p) => [p, (p.image_paths || [])[0] || p.label_image_path]).filter(([, path]) => path);
  if (!want.length) return;
  const { data, error } = await sb.storage.from('product-images').createSignedUrls(want.map(([, path]) => path), 3600);
  if (error) { console.warn('商品の写真のURLを作れませんでした', error.message); return; }
  data.forEach((d, i) => { if (d?.signedUrl) want[i][0].thumb = d.signedUrl; });
}

function match(text) { const q = CO.q.toLowerCase(); return !q || q.split(/[、,\s]+/).filter(Boolean).every((w) => text.toLowerCase().includes(w)); }
function productText(p) { const c = comp(p.company_id) || {}; return [p.name_ja, p.name_en, p.category, p.description, p.story, p.usage, p.certifications, p.jan_code, c.name, c.prefecture, ...obsOfP(p.id).map((o) => o.country + o.store)].join(' '); }
function companyText(c) { return [c.name, c.prefecture, c.address, c.sales_channels, c.description, ...prodsOf(c.id).map((p) => p.name_ja + p.category)].join(' '); }

function filtered() {
  const prefOk = (c) => !CO.pref || (c && c.prefecture === CO.pref);
  const originOk = (x) => CO.origin === 'すべて' || x.origin === CO.origin;
  if (CO.view === 'companies') return CO.companies.filter((c) => prefOk(c) && originOk(c) && match(companyText(c)) && (CO.cat === 'すべて' || prodsOf(c.id).some((p) => p.category === CO.cat)));
  if (CO.view === 'products') return CO.products.filter((p) => prefOk(comp(p.company_id)) && originOk(p) && (CO.cat === 'すべて' || p.category === CO.cat) && match(productText(p)));
  return CO.obs.filter((o) => (CO.st === 'すべて' || o.status === CO.st) && match([o.product_name, o.brand, o.manufacturer_name, o.importer_name, o.country, o.city, o.store].join(' ')));
}

function seenLine(list) {
  if (!list.length) return '';
  const countries = uniq(list.map((o) => o.country)); const imps = uniq(list.map((o) => o.importer_id)).map((id) => CO.importers.get(id)).filter(Boolean);
  return `<p class="why">現地で確認：<b>${esc(countries.join('・'))}</b>（${list.length}件）${imps.length ? `｜扱うインポーター：${imps.map((i) => `<b>${esc(i.name)}</b>`).join('・')}` : ''}</p>`;
}

function companyCard(c) {
  const ps = prodsOf(c.id);
  return `<article class="case fair">
    <div class="org">${esc(c.prefecture || '所在地未登録')}｜<span class="tag">${esc(c.origin)}</span>${c.verified ? '' : '<span class="tag money">要確認</span>'}</div>
    <h4>${esc(c.name)}</h4>
    ${c.description ? `<p>${esc(c.description)}</p>` : ''}
    ${c.sales_channels ? `<p class="ftags">販路：${esc(c.sales_channels)}</p>` : ''}
    ${ps.length ? `<div class="tags">${ps.slice(0, 12).map((p) => `<span class="tag">${esc(p.name_ja || p.name_en)}${p.category ? `（${esc(p.category)}）` : ''}</span>`).join('')}${ps.length > 12 ? `<span class="tag">ほか${ps.length - 12}品</span>` : ''}</div>` : '<p class="ftags">商品はまだ登録されていない</p>'}
    ${seenLine(obsOfC(c.id))}
    ${c.address ? `<p class="ftags">住所：${esc(c.address)}</p>` : ''}
    <div class="row">${/^https?:\/\//.test(c.url) ? `<a href="${esc(c.url)}" target="_blank" rel="noopener">ウェブサイト</a>` : ''}<button class="btn" data-cprod="${esc(c.id)}">この会社の商品を見る</button><button class="btn ghost" data-cedit="${esc(c.id)}">編集</button><button class="btn ghost" data-padd="${esc(c.id)}">商品を追加</button></div>
  </article>`;
}
function productCard(p) {
  const c = comp(p.company_id) || {};
  return `<article class="case fair prod">
    ${(p.thumb || p.image_urls?.[0]) ? `<img class="pimg" src="${esc(p.thumb || p.image_urls[0])}" alt="" loading="lazy">` : ''}
    <div class="org">${esc(c.name || '企業未登録')}｜${esc(c.prefecture || '')}｜<span class="tag">${esc(p.origin)}</span></div>
    <h4>${esc(p.name_ja || p.name_en)}${p.name_ja && p.name_en ? `<small> / ${esc(p.name_en)}</small>` : ''}</h4>
    <div class="tags">${p.category ? `<span class="tag fit3">${esc(p.category)}</span>` : ''}${p.retail_price != null ? `<span class="tag">小売 ${esc(yen(p.retail_price, p.currency))}</span>` : ''}${p.wholesale_price != null ? `<span class="tag">卸 ${esc(yen(p.wholesale_price, p.currency))}</span>` : ''}${p.hs_code ? `<span class="tag">HS ${esc(p.hs_code)}</span>` : ''}${p.jan_code ? `<span class="tag">JAN ${esc(p.jan_code)}</span>` : ''}</div>
    ${p.description ? `<p>${esc(p.description)}</p>` : ''}
    ${p.story ? `<p class="ftags">ストーリー：${esc(p.story)}</p>` : ''}
    ${p.certifications ? `<p class="ftags">認証：${esc(p.certifications)}</p>` : ''}
    ${p.export_history ? `<p class="ftags">輸出実績：${esc(p.export_history)}</p>` : ''}
    ${seenLine(obsOfP(p.id))}
    ${matsLine(p.id)}
    <div class="row"><button class="btn ghost" data-pedit="${esc(p.id)}">編集</button></div>
  </article>`;
}
function matsLine(pid) {
  const ms = CO.materials.filter((m) => m.product_id === pid);
  return ms.length ? `<p class="ftags">素材：${ms.map((m) => esc([m.part, m.material].filter(Boolean).join('：'))).join('・')}</p>` : '';
}
function obsCard(o) {
  const c = comp(o.company_id); const i = CO.importers.get(o.importer_id);
  return `<article class="case fair prod">
    ${o.photo_url ? `<img class="pimg" src="${esc(o.photo_url)}" alt="現地で撮影した商品" loading="lazy">` : ''}
    <div class="org">${esc(o.country)}${o.city ? '・' + esc(o.city) : ''}${o.store ? '｜' + esc(o.store) : ''}｜${esc((o.captured_at || '').slice(0, 10))}${o.captured_by ? '｜撮影：' + esc(o.captured_by) : ''}</div>
    <h4>${esc(o.product_name || '（品名不明）')}${o.brand ? `<small> / ${esc(o.brand)}</small>` : ''}</h4>
    <div class="tags">${o.price != null ? `<span class="tag money">${esc(Number(o.price).toLocaleString())} ${esc(o.currency)}</span>` : ''}${o.barcode ? `<span class="tag">JAN ${esc(o.barcode)}</span>` : ''}</div>
    <p>製造会社：${c ? `<b>${esc(c.name)}</b>${c.verified ? '' : '（自動で追加・要確認）'}` : esc(o.manufacturer_name || '読み取れず')}<br>
       インポーター：${i ? `<b>${esc(i.name)}</b>（${esc(i.country || '')}）` : esc(o.importer_name || '読み取れず')}</p>
    <div class="row"><select data-ost="${esc(o.id)}" aria-label="確認の状況">${OBS_ST.map((s) => `<option${s === o.status ? ' selected' : ''}>${s}</option>`).join('')}</select></div>
  </article>`;
}

function chips(items, attr, cur) { return items.map((v) => `<button class="chip" data-${attr}="${esc(v)}" aria-pressed="${cur === v}">${esc(v)}</button>`).join(''); }
function render() {
  const list = filtered();
  document.querySelectorAll('#viewCompanies [data-cview]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.cview === CO.view));
  $('#cCats').innerHTML = chips(['すべて', ...uniq(CO.products.map((p) => p.category)).sort()], 'ccat', CO.cat);
  $('#cOrigins').innerHTML = chips(ORIGINS, 'corigin', CO.origin);
  $('#cSts').innerHTML = chips(['すべて', ...OBS_ST], 'cst', CO.st);
  $('#cStsBox').hidden = CO.view !== 'obs'; $('#cCatsBox').hidden = CO.view === 'obs'; $('#cOriginsBox').hidden = CO.view === 'obs';
  const prefs = uniq(CO.companies.map((c) => c.prefecture)).sort();
  const sel = $('#cPref'); const cur = CO.pref; sel.innerHTML = '<option value="">すべての産地</option>' + prefs.map((p) => `<option${p === cur ? ' selected' : ''}>${esc(p)}</option>`).join('');
  $('#cSum').innerHTML = `関連企業<b>${CO.companies.length}社</b>・商品<b>${CO.products.length}品</b>・現地調査<b>${CO.obs.length}件</b>（未確認 ${CO.obs.filter((o) => o.status !== '確認済み' && o.status !== '対象外').length}件）。この条件で<b>${list.length}件</b>。`;
  $('#cSync').textContent = `PASSAGEからの取り込み：${CO.lastSync}`;
  const card = CO.view === 'companies' ? companyCard : CO.view === 'products' ? productCard : obsCard;
  $('#cList').innerHTML = list.length ? list.slice(0, 300).map(card).join('')
    : `<div class="empty">${CO.companies.length || CO.products.length || CO.obs.length ? '条件に合うものがない。' : 'まだデータがない。下の「企業を追加」か、上の「商品を追加」から登録してほしい。'}</div>`;
}

async function addCompany(e) {
  e.preventDefault(); const msg = $('#caMsg');
  const doc = { name: $('#caName').value.trim(), prefecture: $('#caPref').value, address: $('#caAddr').value.trim(), description: $('#caDesc').value.trim(),
    sales_channels: $('#caCh').value.trim(), url: $('#caUrl').value.trim(), origin: '追加', verified: true };
  if (!doc.name) { msg.textContent = '会社名は必須。'; return; }
  if (doc.url && !/^https?:\/\//.test(doc.url)) { msg.textContent = 'URLは http(s):// で始まるものだけ。'; return; }
  doc.name_norm = norm(doc.name);   // 照合の決まりは passage_map.mjs の1つだけ
  const same = CO.companies.find((c) => (c.name_norm || norm(c.name)) === doc.name_norm);
  if (same) { msg.textContent = `「${same.name}」がもう登録されている。一覧で選んで「編集」から直す。`; return; }
  try {
    if (CO.ctx.demo) CO.companies.push({ id: 'c' + Date.now(), ...doc });
    else { const { data, error } = await CO.ctx.sb.from('companies').insert(doc).select().single(); if (error) throw error; CO.companies.push(data); }
    msg.textContent = '追加した。'; $('#caForm').reset(); CO.view = 'companies'; render();
  } catch (err) { msg.textContent = '保存できなかった：' + (err.message || ''); }
}

// さがす（find.js）：企業と商品。卸値は出さない。押すと、その名前で絞り込んで開く
export async function findRows(ctx) {
  CO.ctx = ctx; if (!CO.loaded) { await load(); CO.loaded = true; }
  const to = (view, q) => () => { CO.pend = { view, q }; };
  return [...CO.companies.filter((c) => c.name).map((c) => ({ kind: '関連企業', tab: 'companies', title: c.name, sub: [c.prefecture, prodsOf(c.id).length ? `商品 ${prodsOf(c.id).length}品` : ''].filter(Boolean).join('・'), text: `${c.description || ''} ${c.sales_channels || ''}`, pick: to('companies', c.name) })),
    ...CO.products.map((p) => ({ kind: '商品', tab: 'companies', title: p.name_ja || p.name_en || '（名前なし）', sub: [(comp(p.company_id) || {}).name, p.category].filter(Boolean).join('・'), text: [p.name_en, p.description, p.jan_code].join(' '), pick: to('products', p.name_ja || p.name_en || '') }))];
}
export async function show(ctx) {
  CO.ctx = ctx;
  if (!CO.loaded) { await load(); CO.loaded = true; }
  if (CO.pend) { Object.assign(CO, { cat: 'すべて', pref: '', origin: 'すべて', st: 'すべて' }, CO.pend, { pend: null }); $('#cQ').value = CO.q; }
  if (!CO.wired) {
    CO.wired = true;
    $('#caPref').innerHTML = '<option value="">（未選択）</option>' + PREF47.map((p) => `<option${p === '石川県' ? ' selected' : ''}>${p}</option>`).join('');
    let t; $('#cQ').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { CO.q = e.target.value.trim(); render(); }, 250); });
    $('#cPref').addEventListener('change', (e) => { CO.pref = e.target.value; render(); });
    $('#caForm').addEventListener('submit', addCompany);
    initEdit(CO, render);
    $('#cAddProd').addEventListener('click', () => openProduct(null));
    $('#viewCompanies').addEventListener('click', (e) => {
      const v = e.target.closest('[data-cview]'); if (v) { CO.view = v.dataset.cview; render(); return; }
      const c = e.target.closest('[data-ccat]'); if (c) { CO.cat = c.dataset.ccat; render(); return; }
      const o = e.target.closest('[data-corigin]'); if (o) { CO.origin = o.dataset.corigin; render(); return; }
      const s = e.target.closest('[data-cst]'); if (s) { CO.st = s.dataset.cst; render(); return; }
      const pe = e.target.closest('[data-pedit]'); if (pe) { openProduct(pe.dataset.pedit); return; }
      const ce = e.target.closest('[data-cedit]'); if (ce) { openCompany(ce.dataset.cedit); return; }
      const pa = e.target.closest('[data-padd]'); if (pa) { openProduct(null, pa.dataset.padd); return; }
      const cp = e.target.closest('[data-cprod]'); if (cp) { const co = comp(cp.dataset.cprod); CO.view = 'products'; CO.q = co ? co.name : ''; $('#cQ').value = CO.q; render(); window.scrollTo({ top: $('#cList').offsetTop - 120, behavior: 'smooth' }); }
    });
    $('#viewCompanies').addEventListener('change', async (e) => {
      const s = e.target.closest('select[data-ost]'); if (!s) return;
      const o = CO.obs.find((x) => x.id === s.dataset.ost); const prev = o.status; o.status = s.value;
      if (!CO.ctx.demo) { const { error } = await CO.ctx.sb.from('field_observations').update({ status: s.value, updated_at: new Date().toISOString() }).eq('id', o.id); if (error) { o.status = prev; } }
      render();
    });
  }
  render();
}
