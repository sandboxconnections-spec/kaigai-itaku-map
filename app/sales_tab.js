// 「営業資料（新しい型）」：材料の確認 → 写真を選ぶ → 文を直す → 書き出す（受付表 No.248・252・段取り4）
// 中身は sales22.js、PowerPoint は sales22_pptx.js。人が直した文は sales_decks の content.v2（日本語・英語）に残す
// - 今の7ページの型（content.ja / content.en）はそのまま残す（前の型として使える）
// - 企業の色は sales_decks.brand_colors（3つまで）、型の版は template_version='v2'
// - 企業から受け取った写真は company_photos と非公開の置き場 company-assets（企業ごとのフォルダ）
// 直す・書き出すのは運営（admin）だけ。日本エージェンシー（partner）は見るだけ（設計書9章の1）
import { esc } from './worldmap.js';
import { hasContact } from './contacts.js';
import { SLIDES, blankV2, normalizeV2, draftV2, buildSales, fileNameOf, textsOf } from './sales22.js';
import { renderSales } from './sales22_pptx.js';
import { pptxBlob } from './zip_clean.js';

const $ = (s, el = document) => el.querySelector(s);
const LSK = 'itaku:decks';                       // 今の営業資料（deck.js）と同じ置き場（デモ版）
const LSK_CP = 'kaigai-demo-company-photos';      // 企業の写真（デモ版）
const LSK_PU = 'kaigai-demo-photo-uses';
const DEF_COLORS = ['#004CA1', '#FFF100', '#DE0816'];
const KINDS = ['ロゴ', '商品', '工場', '使い方', 'その他'];
const X = { ctx: null, project: null, data: null, company: null, products: [], row: null, v2: null, lang: 'ja', uses: [], cphotos: [], urls: {}, model: null, ready: true };
const canEdit = () => !!(X.ctx.internal && X.ctx.internal());
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const getP = (o, path) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const setP = (o, path, val) => { const ks = path.split('.'); const last = ks.pop(); const t = ks.reduce((a, k) => a[k], o); t[last] = val; };
const product = () => X.products.find((p) => p.id === X.row?.product_id) || X.products[0] || null;

/* ---------- 入力欄の並び（どのページの、どの項目か） ---------- */
const kv = (path, n) => [...Array(n).keys()].map((i) => [`${path}.${i}`, '', 'kv']);
const msg = (id) => [`msgs.${id}`, '結論の1文（太字の行。{{ }} で囲むと色が付く）'];
export const FORM = [
  ['S1', '表紙', [['cover.lead', '上の小さな行'], ['cover.title', '題（改行で2行に）', 2], ['cover.person', '担当（部署・名前）'], ['cover.date', '日付（YYYY-MM-DD）']]],
  ['S2', 'エグゼクティブサマリー', [msg('S2'), ...[0, 1, 2, 3, 4].map((i) => [`summary.${i}`, `${i + 1}行目`])]],
  ['S4', '会社概要', [msg('S4'), ...[0, 1, 2, 3].flatMap((i) => [[`facts.${i}.value`, `数字 ${i + 1}`], [`facts.${i}.label`, `数字 ${i + 1} の説明`]]), ...kv('profile', 6)]],
  ['S5', '商品の特長', [msg('S5'), ...[0, 1, 2].flatMap((i) => [[`features.${i}.title`, `特長 ${i + 1}：名前`], [`features.${i}.sub`, `特長 ${i + 1}：ひとこと（色付き）`], [`features.${i}.body`, `特長 ${i + 1}：説明`, 2]])]],
  ['S6', '数字で見る特長', [msg('S6'), ['compare.title', 'グラフの題'], ['compare.unit', '単位'], ...[0, 1, 2, 3].flatMap((i) => [[`compare.items.${i}.label`, i === 0 ? '項目 1（自社・強い色）' : `項目 ${i + 1}（比べる相手）`], [`compare.items.${i}.value`, `数 ${i + 1}`]]), ['compare.big', '大きな数字（右）'], ['compare.bigLabel', '大きな数字の説明'], ['compare.points.0', '要点 1'], ['compare.points.1', '要点 2'], ['compare.note', '（注）数字の出どころ']]],
  ['S7', '使い方', [msg('S7'), ...[0, 1, 2, 3].flatMap((i) => [[`uses.${i}.title`, `使い方 ${i + 1}：名前`], [`uses.${i}.body`, `使い方 ${i + 1}：説明`]])]],
  ['S8', '商品の規格', [msg('S8'), ...kv('spec', 8), ['nutritionHead', '栄養成分の表の題'], ...kv('nutrition', 4)]],
  ['S9', '製造と品質', [msg('S9'), ...[0, 1, 2, 3, 4].flatMap((i) => [[`process.${i}.title`, `工程 ${i + 1}：名前`], [`process.${i}.body`, `工程 ${i + 1}：説明`]]), ...kv('quality', 3)]],
  ['S11', '市場の機会', [msg('S11'), ...[0, 1, 2].flatMap((i) => [[`market.${i}.title`, `列 ${i + 1}：題`], ...[0, 1, 2].map((j) => [`market.${i}.bullets.${j}`, `列 ${i + 1}：要点 ${j + 1}`]), [`market.${i}.big`, `列 ${i + 1}：大きな数字`], [`market.${i}.small`, `列 ${i + 1}：数字の説明`]]), ['marketConclusion', 'まとめの1文（枠）'], ['marketSrc', '（出所）統計・資料の名前と年']]],
  ['S12', '競合の商品との違い', [msg('S12'), ...[0, 1, 2, 3].map((i) => [`versus.names.${i}`, i === 0 ? '列 1（自社の商品）' : `列 ${i + 1}（競合・名前は伏せる）`]), ...[0, 1, 2, 3].flatMap((i) => [[`versus.rows.${i}.0`, `比べる軸 ${i + 1}`], ...[1, 2, 3, 4].map((j) => [`versus.rows.${i}.${j}`, `軸 ${i + 1}・列 ${j}（◯／△／× ＋ひとこと）`])]), ['ownPrice', '自社の予定の店頭価格（数字だけ・店頭の通貨）']]],
  ['S13', '店頭で撮った競合商品', [msg('S13')]],
  ['S14', '調査の方法', [msg('S14')]],
  ['S15', '消費者の声', [msg('S15'), ...[0, 1, 2].flatMap((i) => [[`cquotes.${i}.text`, `発言 ${i + 1}`], [`cquotes.${i}.who`, `発言 ${i + 1} の人（年代・性別など。名前は書かない）`]])]],
  ['S16', '使う場面と評価', [msg('S16')]],
  ['S17', '小売店の声', [msg('S17'), ['rquote.text', 'いちばん強い一言'], ['rquote.who', '一言の相手（売り場・役職。名前は書かない）']]],
  ['S18', '打ち合わせの記録', [msg('S18')]],
  ['S20', 'お取引の進め方と条件', [msg('S20'), ...[0, 1, 2, 3].map((i) => [`steps.${i}`, `段 ${i + 1}`]), ...kv('terms', 5), ...[0, 1, 2, 3].map((i) => [`support.${i}`, `販促の支援 ${i + 1}`]), ['termsNote', '（注）価格・条件について']]],
  ['S21', 'お問い合わせ', [msg('S21'), ...kv('contact', 5)]],
];
const SKIP_COPY = /^(cover\.date|ownPrice|compare\.items\.\d\.value)$/;

/* ---------- 読み込み・保存 ---------- */
async function readAllDecks() {
  let all = null; try { all = JSON.parse(localStorage.getItem(LSK)); } catch { /* なし */ }
  if (!all) all = (await fetch('data/projects_sample.json').then((r) => r.json()).catch(() => ({}))).decks || [];
  return all;
}
async function loadMaker() {
  if (X.ctx.demo) {
    const d = await fetch('data/companies_sample.json').then((r) => r.json()).catch(() => ({ companies: [], products: [] }));
    X.company = (d.companies || []).find((c) => c.id === X.project.company_id) || null;
    X.products = (d.products || []).filter((p) => p.company_id && p.company_id === X.project.company_id);
    return;
  }
  if (!X.project.company_id) { X.company = null; X.products = []; return; }
  const [a, b] = await Promise.all([X.ctx.sb.from('companies').select('*').eq('id', X.project.company_id).maybeSingle(), X.ctx.sb.from('products').select('*').eq('company_id', X.project.company_id)]);
  X.company = a.error ? null : a.data; X.products = b.error ? [] : b.data;
}
async function load() {
  const pid = X.project.id; const cty = X.project.country || '';
  await loadMaker();
  if (X.ctx.demo) {
    X.row = (await readAllDecks()).find((d) => d.project_id === pid && d.country === cty) || null;
    let pu = {}; try { pu = (JSON.parse(localStorage.getItem(LSK_PU)) || {})[pid] || {}; } catch { /* なし */ }
    X.uses = Object.values(pu).map((u) => ({ ...u, project_id: pid }));
    let cp = {}; try { cp = JSON.parse(localStorage.getItem(LSK_CP)) || {}; } catch { /* なし */ }
    X.cphotos = cp[X.project.company_id] || [];
    for (const p of X.cphotos) X.urls[p.path] = p.data;
    X.ready = true; return;
  }
  const sb = X.ctx.sb;
  const [d, u, c] = await Promise.all([
    sb.from('sales_decks').select('*').eq('project_id', pid).eq('country', cty).maybeSingle(),
    canEdit() ? sb.from('photo_uses').select('*').eq('project_id', pid) : Promise.resolve({ data: [] }),
    X.project.company_id ? sb.from('company_photos').select('*').eq('company_id', X.project.company_id).order('created_at') : Promise.resolve({ data: [] }),
  ]);
  if (d.error || c.error) { X.ready = false; return; }
  X.ready = true; X.row = d.data || null; X.uses = u.data || []; X.cphotos = c.data || [];
  const paths = X.cphotos.map((p) => p.path); // 署名つき URL は10分で切れるので、読み直すたびに取り直す
  if (paths.length) { const { data } = await sb.storage.from('company-assets').createSignedUrls(paths, 600); for (const x of data || []) if (x.signedUrl) X.urls[x.path] = x.signedUrl; }
}
function v2From(row) {
  const c = row?.content?.v2 || {};
  return { ja: normalizeV2(c.ja, 'ja'), en: normalizeV2(c.en, 'en'), status: { ja: '下書き', en: '下書き', ...(c.status || {}) }, filled: !!c.ja };
}
function textsToCheck(v) {
  // 連絡先（会社の窓口）と担当は、取引のために載せてよい。それ以外に人の連絡先は入れない
  // 商品の規格は、タイ FDA の登録番号・JAN・HS コードが電話番号と同じ形になるので、メールだけを見る
  const copy = { ...v, contact: [], cover: { ...v.cover, person: '' }, labels: {}, spec: v.spec.filter(([, x]) => /@/.test(x || '')) };
  return textsOf(copy);
}
async function save() {
  readForm();
  for (const l of ['ja', 'en']) { const hit = textsToCheck(X.v2[l]).find((t) => hasContact(t)); if (hit) throw new Error(`${l === 'ja' ? '日本語版' : '英語版'}の「お問い合わせ」以外に、メールアドレスか電話番号のようなものが入っている（「${hit.slice(0, 24)}」）。人の連絡先は入れない。`); }
  const content = { ...(X.row?.content || {}), v2: { ja: X.v2.ja, en: X.v2.en, status: X.v2.status } };
  const brand = readColors();
  const row = { project_id: X.project.id, country: X.project.country || '', product_id: X.row?.product_id || product()?.id || null, content, status: X.row?.status || '下書き', template_version: 'v2', brand_colors: brand };
  if (X.ctx.demo) {
    const all = await readAllDecks();
    const doc = { ...(X.row || {}), ...row, id: X.row?.id || 'sd' + Date.now().toString(36), updated_at: new Date().toISOString(), updated_by: 'demo' };
    const i = all.findIndex((d) => d.id === doc.id); if (i >= 0) all[i] = doc; else all.push(doc);
    try { localStorage.setItem(LSK, JSON.stringify(all)); } catch { /* 保存できない環境 */ }
    X.row = doc; return;
  }
  const q = X.row?.id ? X.ctx.sb.from('sales_decks').update(row).eq('id', X.row.id) : X.ctx.sb.from('sales_decks').insert(row);
  const { data, error } = await q.select().single(); if (error) throw error; X.row = data;
}

/* ---------- 企業の写真（company_photos・置き場 company-assets） ---------- */
const safeName = (n) => String(n || 'photo').normalize('NFKC').replace(/[^\w.-]+/g, '_').slice(-60);
async function uploadPhotos(files, kind) {
  const cid = X.project.company_id; if (!cid) throw new Error('この調査に参加企業がつながっていない（企業の表から選ぶ）。');
  for (const f of files) {
    if (!/^image\/(jpeg|png|webp|svg\+xml)$/.test(f.type)) throw new Error(`${f.name}：写真（JPEG・PNG・WebP・SVG）だけ入れられる。`);
    if (f.size > 10 * 1024 * 1024) throw new Error(`${f.name}：10MB より大きい。`);
    const path = `${cid}/${Date.now().toString(36)}_${safeName(f.name)}`;
    if (X.ctx.demo) {
      const data = await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result)); fr.readAsDataURL(f); });
      X.cphotos.push({ id: 'cp' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), company_id: cid, kind, path, caption: '', use_ok: false, use_scope: '', data });
      X.urls[path] = data; continue;
    }
    const up = await X.ctx.sb.storage.from('company-assets').upload(path, f, { contentType: f.type, upsert: false });
    if (up.error) throw up.error;
    const { data, error } = await X.ctx.sb.from('company_photos').insert({ company_id: cid, kind, path, caption: '', use_ok: false }).select().single();
    if (error) { await X.ctx.sb.storage.from('company-assets').remove([path]); throw error; }
    X.cphotos.push(data);
    const s = await X.ctx.sb.storage.from('company-assets').createSignedUrl(path, 600); if (s.data?.signedUrl) X.urls[path] = s.data.signedUrl;
  }
  saveDemoPhotos();
}
function saveDemoPhotos() {
  if (!X.ctx.demo) return;
  let cp = {}; try { cp = JSON.parse(localStorage.getItem(LSK_CP)) || {}; } catch { /* なし */ }
  cp[X.project.company_id] = X.cphotos;
  try { localStorage.setItem(LSK_CP, JSON.stringify(cp)); } catch { throw new Error('デモ版の保存の枠がいっぱい（小さい写真で試す）。'); }
}
async function updatePhoto(id, patch) {
  const p = X.cphotos.find((x) => x.id === id); if (!p) return;
  Object.assign(p, patch);
  if (X.ctx.demo) { saveDemoPhotos(); return; }
  const { error } = await X.ctx.sb.from('company_photos').update(patch).eq('id', id); if (error) throw error;
}
async function deletePhoto(id) {
  const p = X.cphotos.find((x) => x.id === id); if (!p) return;
  if (!X.ctx.demo) {
    const { error } = await X.ctx.sb.from('company_photos').delete().eq('id', id); if (error) throw error;
    await X.ctx.sb.storage.from('company-assets').remove([p.path]);
  }
  X.cphotos = X.cphotos.filter((x) => x.id !== id); delete X.urls[p.path]; saveDemoPhotos();
}

/* ---------- 中身を作る・画面 ---------- */
function rebuild() {
  X.model = buildSales({ ...X.data, project: X.project, company: X.company, product: product(), photoUses: X.uses, companyPhotos: X.cphotos, v: X.v2[X.lang], lang: X.lang, status: X.v2.status[X.lang], today: today() });
  // 「確認済み」は、足りないもの（英語版は日本語のままも）が0のときだけ。あとで材料や文がなくなったら「下書き」に戻す（報告書と同じ決まり）
  const left = X.model.missing.length + (X.lang === 'en' ? X.model.jaText.length + X.model.jaLeft.length : 0);
  if (X.v2.status[X.lang] === '確認済み' && left) { X.v2.status[X.lang] = '下書き'; X.model.status = '下書き'; }
}
function readColors() {
  // 1つでも選んだら3つとも入れる（選んでいない場所は既定の色。場所＝役割がずれないように）
  const els = [...document.querySelectorAll('#dSales22 [data-col]')];
  if (!els.some((el) => el.dataset.on === '1')) return [];
  return els.map((el, i) => (el.dataset.on === '1' ? el.value : DEF_COLORS[i]).toUpperCase()).slice(0, 3);
}
function colorsHtml(ro) {
  const cur = X.row?.brand_colors || [];
  const def = DEF_COLORS;
  return `<div class="row s22col">${['主の色', '目印の色', '強調の色'].map((lb, i) => `<label class="dsel">${lb} <input type="color" data-col="${i}" data-on="${cur[i] ? '1' : '0'}" value="${esc((cur[i] || def[i]).toLowerCase())}"${ro}></label>`).join('')}
    ${ro ? '' : '<button type="button" class="chip" data-s22coldef>まるごと海外事業部の色に戻す</button>'}<span class="note">${cur.length ? `企業の色：${cur.map(esc).join('・')}` : '既定（青・黄・赤）'}</span></div>`;
}
function fieldHtml(v, [path, label, kind], ro, auto) {
  if (kind === 'kv') { const [k, val] = getP(v, path) || ['', '']; return `<div class="dkv"><input class="dkk" data-p="${path}.0" value="${esc(k)}" aria-label="項目名"${ro}><textarea data-p="${path}.1" rows="1" aria-label="${esc(k)}"${ro}>${esc(val)}</textarea></div>`; }
  const val = getP(v, path) ?? '';
  return `<label class="df${/^msgs\.|^cover\.title|^marketConclusion|^summary\./.test(path) || kind === 2 ? ' wide' : ''}"><span>${esc(label)}</span><textarea data-p="${path}" rows="${kind || 1}"${auto ? ` placeholder="自動：${esc(auto)}"` : ''}${ro}>${esc(val)}</textarea></label>`;
}
function photoCard(p, ro) {
  return `<div class="ppk s22ph${p.use_ok ? '' : ' off'}" data-cp="${esc(p.id)}"><img src="${esc(X.urls[p.path] || '')}" alt="${esc(p.kind)}">
    <label class="f">種類 <select data-cpkind${ro}>${KINDS.map((k) => `<option${k === p.kind ? ' selected' : ''}>${k}</option>`).join('')}</select></label>
    <label class="f">説明（英語版は英語で）<input data-cpcap maxlength="120" value="${esc(p.caption || '')}"${ro}></label>
    <label class="chk"><input type="checkbox" data-cpok${p.use_ok ? ' checked' : ''}${ro}> 企業さまに、資料に使ってよいと確かめた</label>
    ${ro ? '' : '<button type="button" class="chip" data-cpdel>消す</button>'}</div>`;
}
function paint(note = '') {
  const d = $('#dSales22'); const m = X.model; const v = X.v2[X.lang]; const ro = canEdit() ? '' : ' disabled';
  const en = X.lang === 'en'; const st = X.v2.status[X.lang];
  const bySlide = Object.fromEntries(m.slides.map((s) => [s.id, s]));
  const shelf = X.uses.filter((u) => u.use_deck && u.no_faces && u.store_ok).length;
  const row = (s) => { const div = s.divider != null; const bad = !div && !s.ok; const noM = !div && s.id !== 'S1' && !s.msg;
    return `<tr class="${bad ? 'rk-ng' : ''}"><td>${s.id.slice(1)}</td><td>${esc(SLIDES.find((x) => x.id === s.id).ja)}</td><td>${div ? '扉' : bad ? `<b class="ng">材料がない</b><br><small>${esc(s.need)}</small>` : 'あり'}</td><td>${div || s.id === 'S1' ? '—' : noM ? '<span class="ng">まだ</span>' : s.msgAuto ? '自動' : '入れた'}</td></tr>`; };
  const was = [...d.querySelectorAll('.s22form details')].map((x) => x.open);
  d.innerHTML = `<div class="dhead"><h2>営業資料（新しい型・21枚）</h2><button class="btn" data-s22close aria-label="閉じる">×</button></div>
    <p class="dmeta">${esc(X.project.client_name)}｜${esc(X.project.country || '')}｜商品：${esc(product()?.name_ja || X.project.product_name || '—')}｜<b>${en ? '英語版' : '日本語版'}：${esc(st)}</b>${X.row?.updated_at ? `｜保存 ${esc(String(X.row.updated_at).slice(0, 16).replace('T', ' '))}` : ''}</p>
    <div class="row dact"><span class="seg" role="group" aria-label="言語"><button class="chip" data-s22lang="ja" aria-pressed="${!en}">日本語版（企業さまの確認用）</button><button class="chip" data-s22lang="en" aria-pressed="${en}">English（ディストリビューター向け）</button></span></div>
    ${!X.ready ? '<p class="note">データベースの準備がまだ（<code>supabase/v33_report_materials.sql</code>）。</p>' : ''}
    ${canEdit() ? '' : '<p class="note">見るだけです。文を直す・写真を入れる・書き出すのは運営（SBC）が行います。</p>'}
    <h3 class="dsec">1. 材料の確認</h3>
    <p class="note">確認済みの記録だけを使う。材料のないページは赤。「自動」は、データから作った結論の1文（直すと、直した文が入る）。</p>
    <table class="stack rk-tbl"><thead><tr><th>No.</th><th>ページ</th><th>材料</th><th>結論の1文</th></tr></thead><tbody>${m.slides.map(row).join('')}</tbody></table>
    <p class="note">${m.missing.length ? `<b class="ng">足りないもの ${m.missing.length}か所</b>` : '<b>足りないものはない</b>'}${m.warn.length ? `｜写真の枠が空のまま：${esc(m.warn.join('・'))}（空なら点線の枠のまま出る）` : ''}${en ? `｜<b class="${m.jaText.length + m.jaLeft.length ? 'ng' : ''}">日本語のまま ${m.jaText.length + m.jaLeft.length}か所</b>` : ''}</p>
    <h3 class="dsec">2. 写真を選ぶ</h3>
    <p class="note">店頭の写真（営業資料に使う）：<b>${shelf}</b>枚（6枚まで）。${canEdit() ? '<button type="button" class="chip" data-s22pick>店頭の写真を選ぶ</button>' : ''}</p>
    <p class="note">企業さまから受け取った写真（ロゴ・商品・工場・使い方）：<b>${X.cphotos.length}</b>枚、使えるもの <b>${X.cphotos.filter((p) => p.use_ok).length}</b>枚。「使ってよいと確かめた」に印のない写真は資料に入らない。</p>
    ${canEdit() ? `<div class="row s22up"><label class="dsel">種類 <select id="s22Kind">${KINDS.map((k) => `<option>${k}</option>`).join('')}</select></label><label class="btn">写真を入れる<input type="file" id="s22File" accept="image/jpeg,image/png,image/webp,image/svg+xml" multiple hidden></label></div>` : ''}
    <div class="ppgrid s22grid">${X.cphotos.map((p) => photoCard(p, ro)).join('') || '<p class="note">まだない。</p>'}</div>
    <h3 class="dsec">3. 文を直す（${en ? '英語版' : '日本語版'}）</h3>
    <p class="note">企業の色（3つまで。主の色は見出し・グラフ、強調の色は自社の棒と大きな数字）</p>
    ${colorsHtml(ro)}
    ${canEdit() ? `<div class="row dact"><button class="btn" data-s22draft>確認済みのデータから下書きを作る（空いている欄だけ）</button>${en ? '<button class="btn" data-s22copy>日本語版の文を英語の欄へ写す（空いている欄だけ）</button>' : ''}</div>` : ''}
    <div class="s22form">${FORM.map(([id, title, fields], i) => `<details class="dsecd"${(was.length ? was[i] : i < 2) ? ' open' : ''}><summary>${id.slice(1)}. ${esc(title)}${bySlide[id] && (!bySlide[id].ok || (id !== 'S1' && !bySlide[id].msg)) ? ' <b class="ng">●</b>' : ''}</summary><div class="s22f">${fields.map((f) => fieldHtml(v, f, ro, f[0] === `msgs.${id}` && bySlide[id]?.msgAuto ? bySlide[id].msg : '')).join('')}</div></details>`).join('')}</div>
    ${en ? `<details class="dsecd"${m.jaLeft.length ? ' open' : ''}><summary>データの言葉の英語（${m.jaLeft.length}か所が日本語のまま）</summary><p class="note">聞き取り票の選択肢・店頭の商品名・打ち合わせの記録など、データの中の日本語を英語版で置きかえる。</p>
      <div class="s22dict">${[...new Set([...Object.keys(v.labels), ...m.jaLeft])].map((ja) => `<label class="df"><span>${esc(ja)}</span><input data-lab="${esc(ja)}" value="${esc(v.labels[ja] || '')}"${ro}></label>`).join('')}</div></details>` : ''}
    ${canEdit() ? `<h3 class="dsec">4. 書き出す</h3>
    <p class="note">下書きのまま書き出すと、各ページに「${en ? 'DRAFT' : '下書き'}」の印が入る。「確認済みにする」は、足りないもの${en ? 'と日本語のまま' : ''}がなくなってから。ファイル名：${esc(fileNameOf(X.project, X.lang, today()))}</p>
    <div class="row dfoot"><button class="btn" data-s22save>下書きを保存</button><button class="btn" data-s22ok${m.missing.length || (en && m.jaText.length + m.jaLeft.length) ? ' disabled title="足りないものがある"' : ''}>確認済みにする</button><button class="btn primary" data-s22pptx>PowerPoint を書き出す（${en ? '英語版' : '日本語版'}）</button><button class="btn ghost" data-s22reload>読み直す</button></div>` : ''}
    <p class="note" id="s22Msg" role="status">${esc(note)}</p>`;
}
function readForm() {
  const v = X.v2[X.lang]; const d = $('#dSales22'); if (!d) return;
  d.querySelectorAll('.s22form [data-p]').forEach((el) => setP(v, el.dataset.p, el.value));
  d.querySelectorAll('[data-lab]').forEach((el) => { const val = el.value.trim(); if (val) v.labels[el.dataset.lab] = val; else delete v.labels[el.dataset.lab]; });
  if (X.row || readColors().length) X.row = { ...(X.row || {}), brand_colors: readColors() };
}
// 空いている欄だけを src で埋める
function fillEmpty(dst, src) {
  for (const [k, s] of Object.entries(src)) {
    if (k === 'labels') continue;
    if (typeof s === 'string') { if (!String(dst[k] ?? '').trim() && s.trim()) dst[k] = s; }
    else if (s && typeof s === 'object') { if (dst[k] == null) dst[k] = Array.isArray(s) ? [] : {}; fillEmpty(dst[k], s); }
  }
}
function copyJaToEn() {
  const ja = X.v2.ja; const en = X.v2.en; let n = 0;
  for (const [, , fields] of FORM) for (const [path, , kind] of fields) {
    const p = kind === 'kv' ? `${path}.1` : path; if (SKIP_COPY.test(p)) continue;
    const a = getP(ja, p); if (a && !String(getP(en, p) || '').trim()) { setP(en, p, a); n++; }
  }
  for (const k of ['ownPrice']) if (!en[k] && ja[k]) en[k] = ja[k];
  ja.compare.items.forEach((it, i) => { if (en.compare.items[i].value === '' && it.value !== '') en.compare.items[i].value = it.value; });
  return n;
}

let pptxLib = null;
function loadPptx() {
  if (window.PptxGenJS) return Promise.resolve(window.PptxGenJS);
  if (pptxLib) return pptxLib;
  pptxLib = new Promise((ok, ng) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/pptxgenjs@4.0.1/dist/pptxgen.bundle.js'; s.onload = () => ok(window.PptxGenJS); s.onerror = () => { pptxLib = null; ng(new Error('PowerPoint の部品を読み込めなかった（通信を確かめる）')); }; document.head.appendChild(s); });
  return pptxLib;
}
// 資料に埋め込む写真：長辺1600pxまでに描き直す。向きがそろい、撮影場所などの埋め込み情報が落ち、PowerPoint で開けない WebP は JPEG、SVG は PNG になる
export async function embedImage(url, max = 1600) {
  const blob = await fetch(url).then((r) => { if (!r.ok) throw new Error('写真を読み込めなかった'); return r.blob(); });
  const u = URL.createObjectURL(blob);
  try {
    const im = new Image(); im.src = u; await im.decode();
    const w0 = im.naturalWidth || 800, h0 = im.naturalHeight || 800; const svg = /svg/.test(blob.type);
    const k = svg ? max / Math.max(w0, h0) : Math.min(1, max / Math.max(w0, h0));
    const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w0 * k)); cv.height = Math.max(1, Math.round(h0 * k));
    const photo = /jpe?g|webp/.test(blob.type); const g = cv.getContext('2d');
    if (photo) { g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, cv.width, cv.height); } // JPEG は透けないので、地を白にする
    g.drawImage(im, 0, 0, cv.width, cv.height);
    return photo ? cv.toDataURL('image/jpeg', 0.85) : cv.toDataURL('image/png');
  } finally { URL.revokeObjectURL(u); }
}
// 写真は署名つき URL から読み、PowerPoint の中に埋め込む（URL は資料に残さない）
async function photoData() {
  const out = {}; const want = X.model.slides.flatMap((s) => [s.logo, s.photo, ...(s.photos || [])]).filter(Boolean);
  const logos = new Set(X.model.slides.map((s) => s.logo?.path).filter(Boolean)); const sideOf = (path) => (logos.has(path) ? 600 : 1600); // ロゴは全ページに入るので小さめにする
  if (X.ctx.demo) { for (const p of want) if (X.urls[p.path]?.startsWith('data:')) { try { out[p.path] = await embedImage(X.urls[p.path], sideOf(p.path)); } catch { /* 枠のまま */ } } return out; }
  const byB = {}; for (const p of want) (byB[p.bucket] ||= new Set()).add(p.path);
  for (const [bucket, set] of Object.entries(byB)) {
    const { data } = await X.ctx.sb.storage.from(bucket).createSignedUrls([...set], 300);
    for (const x of data || []) { if (!x.signedUrl) continue; try { out[x.path] = await embedImage(x.signedUrl, sideOf(x.path)); } catch { /* 読み込めない写真は枠のまま */ } }
  }
  return out;
}
async function exportPptx() {
  readForm(); rebuild();
  const Lib = await loadPptx();
  const images = await photoData();
  const pres = renderSales(Lib, X.model, { draftMark: X.v2.status[X.lang] !== '確認済み', images, brandColors: X.row?.brand_colors || [] });
  const blob = await pptxBlob(pres); // 共同編集（OneDrive など）でも開けるよう、フォルダの項目を外す
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: fileNameOf(X.project, X.lang, today()) });
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

export async function openSales22(ctx, project, data) {
  Object.assign(X, { ctx, project, data, lang: 'ja', uses: [], cphotos: [], urls: {}, row: null, ready: true });
  let d = $('#dSales22');
  if (!d) { d = document.createElement('dialog'); d.id = 'dSales22'; d.className = 'wide deckdlg'; d.setAttribute('aria-label', '営業資料（新しい型）'); document.body.appendChild(d); }
  d.innerHTML = '<p class="note">読み込んでいます…</p>'; d.showModal();
  await load(); X.v2 = v2From(X.row);
  // はじめて開いたときは、確認済みのデータから下書きを入れておく（日本語版）
  if (!X.v2.filled) for (const l of ['ja', 'en']) fillEmpty(X.v2[l], draftV2({ ...data, project, company: X.company, product: product(), lang: l, today: today() }));
  rebuild(); paint();
  if (d.dataset.wired) return; d.dataset.wired = '1';
  const say = (t) => { const m = $('#s22Msg'); if (m) m.textContent = t; };
  d.addEventListener('click', async (e) => {
    if (e.target.closest('[data-s22close]')) { d.close(); return; }
    const lb = e.target.closest('[data-s22lang]'); if (lb) { readForm(); X.lang = lb.dataset.s22lang; rebuild(); paint(); return; }
    if (!canEdit()) return;
    if (e.target.closest('[data-s22pick]')) { import('./photo_pick.js').then((m) => m.openPhotoPick(X.ctx, X.project, { records: X.data.records.filter((r) => r.project_id === X.project.id), obs: X.data.obs.filter((o) => o.project_id === X.project.id) })); return; }
    if (e.target.closest('[data-s22coldef]')) { d.querySelectorAll('[data-col]').forEach((el) => { el.dataset.on = '0'; }); X.row = { ...(X.row || {}), brand_colors: [] }; paint('既定の色に戻した（保存すると残る）。'); return; }
    if (e.target.closest('[data-s22draft]')) { readForm(); fillEmpty(X.v2[X.lang], draftV2({ ...X.data, project: X.project, company: X.company, product: product(), lang: X.lang, today: today() })); rebuild(); paint('空いている欄に、確認済みのデータから入れた。'); return; }
    if (e.target.closest('[data-s22copy]')) { readForm(); const n = copyJaToEn(); rebuild(); paint(`${n}か所を写した。日本語のままの欄は英語に直す（「日本語のまま」が0か所になるまで）。`); return; }
    const del = e.target.closest('[data-cpdel]');
    if (del) { const id = del.closest('[data-cp]').dataset.cp; try { await deletePhoto(id); readForm(); rebuild(); paint('写真を消した。'); } catch (err) { say('消せなかった：' + (err.message || '')); } return; }
    if (e.target.closest('[data-s22reload]')) { readForm(); const keep = X.v2; const brand = X.row?.brand_colors; await load(); X.v2 = keep; if (brand) X.row = { ...(X.row || {}), brand_colors: brand }; rebuild(); paint('読み直した（入れた文はそのまま）。'); return; }
    if (e.target.closest('[data-s22save]')) { try { await save(); rebuild(); paint('下書きを保存した。'); } catch (err) { say('保存できなかった：' + (err.message || '')); } return; }
    if (e.target.closest('[data-s22ok]')) {
      readForm(); rebuild();
      const left = X.lang === 'en' ? X.model.jaText.length + X.model.jaLeft.length : 0;
      if (X.model.missing.length || left) { paint(); say(`足りないものがある：${[...X.model.missing.map((x) => `${x.name}（${x.what}）`), left ? `日本語のまま ${left}か所` : ''].filter(Boolean).join('、')}`); return; }
      X.v2.status[X.lang] = '確認済み';
      try { await save(); rebuild(); paint('確認済みにした。書き出すと「下書き」の印は入らない。'); } catch (err) { X.v2.status[X.lang] = '下書き'; say('保存できなかった：' + (err.message || '')); } return;
    }
    if (e.target.closest('[data-s22pptx]')) {
      say('書き出しています…');
      try { await save(); await exportPptx(); rebuild(); paint(`書き出した：${fileNameOf(X.project, X.lang, today())}${X.v2.status[X.lang] !== '確認済み' ? '（下書きの印つき）' : ''}`); } catch (err) { say('書き出せなかった：' + (err.message || '')); }
    }
  });
  d.addEventListener('input', (e) => { if (e.target.matches('[data-col]')) e.target.dataset.on = '1'; });
  d.addEventListener('change', async (e) => {
    if (!canEdit()) return;
    // 文を直したら、確認済みは下書きに戻す
    if (e.target.closest('.s22form') || e.target.matches('[data-lab]')) { if (X.v2.status[X.lang] === '確認済み') X.v2.status[X.lang] = '下書き'; return; }
    if (e.target.id === 's22File') {
      const files = [...e.target.files]; if (!files.length) return;
      try { readForm(); say('写真を入れています…'); await uploadPhotos(files, $('#s22Kind').value); rebuild(); paint(`${files.length}枚を入れた。「使ってよいと確かめた」に印を付けると資料に入る。`); } catch (err) { say('入れられなかった：' + (err.message || '')); }
      return;
    }
    const card = e.target.closest('[data-cp]');
    if (card) {
      const id = card.dataset.cp; const patch = {};
      if (e.target.matches('[data-cpkind]')) patch.kind = e.target.value;
      if (e.target.matches('[data-cpcap]')) patch.caption = e.target.value.slice(0, 120);
      if (e.target.matches('[data-cpok]')) patch.use_ok = e.target.checked;
      try { await updatePhoto(id, patch); readForm(); rebuild(); paint(); } catch (err) { say('直せなかった：' + (err.message || '')); }
    }
  });
}
export { blankV2 };
