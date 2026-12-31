// EC › 資料から入れる（v52）：写真・PDF・ヒアリングの文字起こしを AI が読み、商品・5行・大きさ・出品項目の下書きまで一度に入れる
// 決まり：書いてあることだけを、出どころ付きで出す。人が選んだ項目だけを保存する。もう入っている欄は、人が選ばないかぎり変えない
// 資料は読み取りのためだけに AI へ送り、どこにも残さない。作り手の名前・作り方は、了解の印が付くまで文言づくりには渡らない（ec.js の factsOf）
import { esc } from './worldmap.js';
import { shrink } from './ocr.js';
import { kindOf, textOf, LIMIT } from './ec_files.js';
import { parseSize, parseWeight, parseYen } from './ship_rules.js';
import { wholesaleOf, setWholesale } from './ec_stock.js';

const $ = (s, r = document) => r.querySelector(s);
const R = { files: [], pid: '', busy: '', msg: '', bad: false, res: null, done: [], wired: false, seq: 0 };
let E = null, H = null;
export const FIELDS = [['name_en', '英語の商品名'], ['material', '素材'], ['size', '大きさ'], ['weight', '重さ'], ['price', '売値（小売価格）'], ['care', 'お手入れ'], ['usage', '使い方'], ['description', '商品の特徴'], ['made_in', '作った国'], ['jan', 'JANコード'], ['certifications', '認証'], ['moq', '最低の注文数'], ['lead_time', '出荷までの日数'], ['units_per_case', '1箱の入り数'],
  ['line_who', 'だれが（作り手）'], ['line_where', 'どこで（土地）'], ['line_how', 'どうやって（作り方）'], ['line_price', 'なぜこの値段か'], ['line_pick', '選んだ理由'], ['wholesale', '仕入れ値']];
const LABEL = Object.fromEntries(FIELDS), LONG = new Set(['usage', 'description', 'care']), KIND = { image: '写真', pdf: 'PDF', text: '文字起こし' };
const flat = (s) => String(s || '').normalize('NFKC').replace(/[\s・（）()「」]/g, '').toLowerCase();
export const matchProduct = (name, list) => { const n = flat(name); if (!n) return ''; const f = (p) => flat(p.name_ja); return (list.find((p) => f(p) === n) || (n.length >= 4 && list.find((p) => f(p).length >= 4 && (f(p).includes(n) || n.includes(f(p)))) ))?.id || ''; };
/** 「本体：ヒバ／仕上げ：漆」→ 部位と素材の行 */
export const matRows = (s) => String(s).split(/[／\/\n、,]+/).map((x) => x.trim()).filter(Boolean).map((x) => { const m = x.match(/^(.{1,20}?)[：:]\s*(.+)$/); return m ? { part: m[1].trim(), material: m[2].trim() } : { part: '', material: x }; });

/** 今の値（空なら ''）。もう入っている欄を見分けるのに使う */
function nowOf(pid, key) {
  const p = E.products.find((x) => x.id === pid); if (!p) return ''; const it = H.itemOf(pid);
  if (key.startsWith('line_')) { const l = it.lines?.[key.slice(5)]; return l?.ja || l?.en || ''; }
  return String({ name_en: p.name_en, material: (E.materials.get(pid) || []).join('／'), size: it.size_text, weight: it.weight_text, price: p.retail_price != null ? `${Number(p.retail_price).toLocaleString('ja-JP')}円` : '', wholesale: wholesaleOf(pid) != null ? `${Number(wholesaleOf(pid)).toLocaleString('ja-JP')}円` : '', care: it.care, made_in: it.made_in, usage: p.usage, description: p.description, jan: p.jan_code, certifications: p.certifications, moq: p.min_order_qty, lead_time: p.lead_time, units_per_case: p.units_per_case ?? '' }[key] ?? '');
}
/** 値の形の確かめ：保存できない・計算に使えないときの言葉 */
export function checkValue(key, v) {
  if (key === 'price' || key === 'wholesale') return parseYen(v) ? '' : '金額が1つに決まらない。「8,000円」のように直す';
  if (key === 'units_per_case') return /^\d{1,5}$/.test(v.normalize('NFKC').replace(/個|入|り/g, '').trim()) ? '' : '数字だけにする';
  if (key === 'size') return parseSize(v) ? '' : '3辺がそろわないので、送料の計算には使えない（保存はできる）';
  if (key === 'weight') return parseWeight(v) ? '' : '重さが読めないので、送料の計算には使えない（保存はできる）';
  return '';
}
const HARD = new Set(['price', 'wholesale', 'units_per_case']);

async function addFiles(list) {
  R.msg = ''; R.bad = false;
  for (const f of list) {
    const k = kindOf(f.name, f.type); const ng = (m) => { R.msg = `${f.name}：${m}`; R.bad = true; };
    if (k.ng) { ng(k.ng); continue; }
    const kind = k.kind === 'docx' ? 'text' : k.kind;
    if (R.files.filter((x) => x.kind === kind).length >= LIMIT[kind]) { ng(`${KIND[kind]}は一度に${LIMIT[kind]}${kind === 'image' ? '枚' : 'つ'}まで`); continue; }
    try {
      const o = { id: ++R.seq, name: f.name, kind };
      if (kind === 'image') { const s = await shrink(f); o.data = s.base64; o.media_type = s.media_type; o.url = URL.createObjectURL(s.blob); }
      else if (kind === 'pdf') {
        if (R.files.reduce((a, x) => a + (x.size || 0), f.size) > LIMIT.pdfBytes) { ng('PDF は合わせて8MBまで。必要なページだけにする'); continue; }
        o.size = f.size; o.data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(r.error); r.readAsDataURL(f); });
      } else { o.text = await textOf(new Uint8Array(await f.arrayBuffer()), f.name, k.kind); if (o.text.length < 10) { ng('文字が見つからない'); continue; } }
      R.files.push(o);
    } catch (e) { ng(e.message || '読めなかった'); }
  }
  if (R.files.reduce((a, x) => a + (x.text?.length || 0), 0) > LIMIT.chars) { R.msg = '文字起こしが合わせて6万字を超えている。分けて入れる'; R.bad = true; }
  render();
}

// ---- デモの読み取り（本番の AI は呼ばない・架空の中身） ----
const DEMO = { model: 'デモ', products: [
  { name_ja: 'ヒバの箸置き（見本）', ask: ['1か月に、何個まで作れますか？', '海外の売り場に、工房の名前を出してもよいですか？'], items: [
    { key: 'name_en', value: 'Hiba Wood Chopstick Rest (sample)', file: 2, page: 1, quote: 'ヒバの箸置き' },
    { key: 'material', value: '本体：ヒバ／仕上げ：みつろう', file: 2, page: 1, quote: '素材：ヒバ、みつろう仕上げ' },
    { key: 'size', value: '幅6×奥行2×高さ1.5cm', file: 2, page: 1, quote: 'W60×D20×H15mm' },
    { key: 'weight', value: '12g', file: 2, page: 1, quote: '重量 12g' },
    { key: 'price', value: '1,200円（税込）', file: 2, page: 2, quote: '小売価格 1,200円（税込）', other: '資料3では 1,000円' },
    { key: 'wholesale', value: '720円', file: 2, page: 2, quote: '卸価格 720円' },
    { key: 'care', value: '水で洗い、すぐにふいて乾かす', file: 1, page: 0, quote: 'お手入れ：水洗い後、すぐに乾拭き' },
    { key: 'moq', value: '20個から', file: 3, page: 0, quote: 'まあ20個からなら受けられるね', found: true },
    { key: 'lead_time', value: '注文から2週間ほど', file: 3, page: 0, quote: '2週間くらい見てもらえれば', found: true },
    { key: 'line_how', value: 'まな板を作ったあとの端材を、一つずつ小刀で削って仕上げる。', value_en: 'Each piece is carved by hand from offcuts of our cutting boards.', file: 3, page: 0, quote: 'まな板の端っこを小刀で一個ずつ削ってる', found: true },
    { key: 'line_price', value: '一日に30個ほどしか削れないため。', value_en: 'Only about thirty can be carved in a day.', file: 3, page: 0, quote: '一日30個がいいとこ', found: true },
    { key: 'line_pick', value: '木の香りが残り、食卓に置くだけで気分が変わる。', value_en: 'The scent of the wood stays and changes the mood of the table.', file: 3, page: 0, quote: '置いとくだけで香りがする', found: true },
  ] },
  { name_ja: 'ヒバのまな板（見本）', ask: [], items: [
    { key: 'size', value: '幅36×奥行20×高さ2.5cm', file: 2, page: 3, quote: 'W360×D200×H25mm' },
    { key: 'wholesale', value: '6掛け', file: 3, page: 0, quote: 'まな板は6掛けで', found: true },
    { key: 'usage', value: '野菜・パン・チーズなどを切る', file: 2, page: 3, quote: '野菜からパンまで' },
    { key: 'lead_time', value: '1週間以内', file: 3, page: 0, quote: 'すぐ出せるよ', found: false, warn: ['元のことばが文字起こしに見つからない。聞き直すか、消す'] },
  ] },
], hold: [{ file: 3, text: '来年の値上げの話', why: 'まだ決まっていないと話している' }] };
const DEMO_TEXT = '（架空の文字起こし）まな板の端っこを小刀で一個ずつ削ってるんです。一日30個がいいとこ。置いとくだけで香りがする。まあ20個からなら受けられるね。2週間くらい見てもらえれば。';
const demoFiles = () => { R.files = [{ id: ++R.seq, name: '見本_ラベルの写真.jpg', kind: 'image', data: 'x' }, { id: ++R.seq, name: '見本_カタログ.pdf', kind: 'pdf', data: 'x', size: 900000 }, { id: ++R.seq, name: '見本_ヒアリング.docx', kind: 'text', text: DEMO_TEXT }]; };

async function read() {
  R.busy = '読み取っている…（資料が多いと1〜2分かかる）'; R.msg = ''; R.bad = false; R.res = null; R.done = []; render();
  try {
    const p = E.products.find((x) => x.id === R.pid);
    let r;
    if (E.ctx.demo) { await new Promise((ok) => setTimeout(ok, 600)); r = structuredClone(DEMO); if (p) r.products = [{ ...r.products[0], name_ja: p.name_ja }]; }
    else r = await H.db.ai({ mode: 'ec_read', product: p ? (p.name_ja || p.name_en) : '', files: R.files.map((f) => (f.kind === 'text' ? { kind: 'text', text: f.text } : { kind: f.kind, data: f.data, media_type: f.media_type })) });
    if (!r.products?.length) throw new Error('商品が見つからなかった。文字がはっきり写った写真か、別の資料で試す');
    r.products.forEach((x) => { x.target = p ? p.id : matchProduct(x.name_ja, E.products); });
    R.res = r;
  } catch (e) { R.msg = '読み取れなかった：' + (e.message || e); R.bad = true; }
  R.busy = ''; render(); if (R.res) $('#erRes')?.scrollIntoView({ block: 'start' });
}

const srcText = (it) => (it.file ? `資料${it.file}${R.files[it.file - 1] ? `（${KIND[R.files[it.file - 1].kind]}）` : ''}${it.page ? ` ${it.page}ページ` : ''}` : '出どころ不明') + (it.quote ? `「${it.quote}」` : '');
function itemHtml(it, i, j, pid) {
  const now = nowOf(pid, it.key), ck = checkValue(it.key, it.value), same = now && flat(now) === flat(it.value);
  const on = !now && !(it.warn || []).length && !(ck && HARD.has(it.key));
  const id = `er_${i}_${j}`, line = it.key.startsWith('line_');
  return `<li class="erItem${now && !same ? ' had' : ''}" data-key="${it.key}" data-j="${j}">
    <label class="erOn"><input type="checkbox" id="${id}"${on ? ' checked' : ''}> <b>${LABEL[it.key]}</b>${same ? '<span class="tag ok">今と同じ</span>' : now ? '<span class="tag warn">もう入っている</span>' : ''}</label>
    ${now && !same ? `<p class="note">今の値：${esc(now)}　<small>印を付けると、下の値に入れかわる</small></p>` : ''}
    ${line || LONG.has(it.key) ? `<textarea rows="2" maxlength="${it.key === 'description' ? 1000 : 300}" data-v="ja" aria-label="${LABEL[it.key]}">${esc(it.value)}</textarea>` : `<input data-v="ja" maxlength="300" aria-label="${LABEL[it.key]}" value="${esc(it.value)}">`}
    ${line ? `<textarea rows="2" maxlength="300" data-v="en" aria-label="${LABEL[it.key]}（英語）">${esc(it.value_en || '')}</textarea>` : ''}
    <p class="erSrc">${esc(srcText(it))}</p>
    ${it.other ? `<p class="note warn">資料で値が違う：${esc(it.other)}</p>` : ''}
    <p class="note warn erCk"${ck || it.warn?.length ? '' : ' hidden'}>${esc([ck, ...(it.warn || [])].filter(Boolean).join('。'))}</p></li>`;
}
function productHtml(x, i) {
  const pid = x.target; const p = E.products.find((q) => q.id === pid); const it = p ? H.itemOf(pid) : null;
  const items = x.items.map((v, j) => ({ v, j })).sort((a, b) => FIELDS.findIndex(([k]) => k === a.v.key) - FIELDS.findIndex(([k]) => k === b.v.key));
  const part = (f) => items.filter(({ v }) => f(v.key)).map(({ v, j }) => itemHtml(v, i, j, pid)).join('');
  const sec = (t, h, note = '') => (h ? `<h4>${t}</h4>${note}<ul class="erList">${h}</ul>` : '');
  const L = (k) => k.startsWith('line_');
  return `<section class="erCard" data-i="${i}"><h3>${esc(x.name_ja || '（名前が読めない商品）')}</h3>
    <div class="ecGrid"><div><label class="f" for="erT${i}">入れる先</label><select id="erT${i}" data-er="target"><option value="">新しい商品として足す</option>${E.products.map((q) => `<option value="${esc(q.id)}"${q.id === pid ? ' selected' : ''}>${esc(q.name_ja || q.name_en || q.id)}</option>`).join('')}</select></div>
    ${p ? '' : `<div><label class="f" for="erN${i}">商品名（日本語）</label><input id="erN${i}" maxlength="120" value="${esc(x.name_ja)}"></div>
      <div><label class="f" for="erC${i}">企業</label><select id="erC${i}"><option value="">（企業未登録）</option>${[...E.companies.values()].map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select></div>`}</div>
    ${sec('商品の情報', part((k) => !L(k) && k !== 'wholesale'))}
    ${sec('商品ページの5行', part(L), it?.consent_name && it?.consent_method ? '' : '<p class="note">「だれが」「どうやって」は、作り手の了解の印が付くまで文言づくりには使わない。</p>')}
    ${sec('仕入れ値（運営だけが見る。売り場には出さない）', part((k) => k === 'wholesale'))}
    ${x.ask?.length ? `<h4>作り手に聞くこと</h4><ul class="erAsk">${x.ask.map((q) => `<li>${esc(q)}</li>`).join('')}</ul><button type="button" class="btn sm" data-er="ask">聞くことをコピー</button>` : ''}
    <p class="erFoot"><button type="button" class="btn primary" data-er="save">印を付けた項目を保存する</button> <span class="note" role="status" data-st></span></p></section>`;
}
function render() {
  const root = $('#ecRoot'); if (!root || E.view !== 'read') return;
  const n = R.files.length;
  root.innerHTML = `<h2>資料から入れる</h2>
    <p class="note">商品の写真・カタログや価格表の PDF・作り手へのヒアリングの文字起こしを入れると、AI が読んで項目を埋める。まとめて入れてよい。</p>
    <div class="erPick"><label class="btn" for="erCam">写真を撮る</label><input id="erCam" type="file" accept="image/*" capture="environment" hidden>
      <label class="btn" for="erFile">写真・PDF・文字起こしを選ぶ</label><input id="erFile" type="file" multiple accept="image/*,application/pdf,.pdf,.docx,.txt,.md,.vtt,.srt" hidden>
      <button type="button" class="btn" data-er="paste">文字起こしを貼り付ける</button>${E.ctx.demo ? '<button type="button" class="btn ghost" data-er="demo">見本の資料で試す</button>' : ''}</div>
    <div id="erPaste" hidden><label class="f" for="erText">文字起こしを貼り付ける</label><textarea id="erText" rows="6" maxlength="60000"></textarea><p><button type="button" class="btn" data-er="addtext">資料に足す</button></p></div>
    ${n ? `<ol class="erFiles">${R.files.map((f, i) => `<li>${f.url ? `<img src="${f.url}" alt="">` : `<span class="erIc">${f.kind === 'pdf' ? 'PDF' : f.kind === 'text' ? '文字' : '写真'}</span>`}<span><b>資料${i + 1}</b> ${esc(f.name)}${f.text ? `<small>　${f.text.length.toLocaleString('ja-JP')}字</small>` : ''}</span><button type="button" class="btn ghost sm" data-er="del" data-id="${f.id}"${R.busy ? ' disabled' : ''} aria-label="資料${i + 1}を外す">外す</button></li>`).join('')}</ol>
    <div class="ecGrid"><div><label class="f" for="erPid">どの商品か</label><select id="erPid"><option value="">資料から見つける（いくつでも）</option>${E.products.map((p) => `<option value="${esc(p.id)}"${p.id === R.pid ? ' selected' : ''}>${esc(p.name_ja || p.name_en || p.id)}</option>`).join('')}</select></div>
      <div><button type="button" class="btn primary" data-er="read"${R.busy || R.bad && /6万字/.test(R.msg) ? ' disabled' : ''}>${R.busy ? '読み取っている…' : 'AI で読み取る'}</button></div></div>` : ''}
    <p class="note${R.bad ? ' warn' : ''}" id="erMsg" role="status">${esc(R.busy || R.msg)}</p>
    <details class="erRule"><summary>資料の扱い</summary><ul><li>作り手から預かった資料は、読み取りのためだけに AI へ送る。資料そのものは、このツールに残さない。</li><li>紹介文に作り手の名前や作り方を使うのは、了解をもらってから。</li><li>電話番号とメールアドレスは自動で消える。人の名前は、入れる前に消しておく。</li><li>書いていないことは空欄のまま。AI は推測で埋めない。</li></ul></details>
    ${R.done.length ? `<div class="erDone">${R.done.map((d) => `<p>${esc(d)}</p>`).join('')}<p><button type="button" class="btn sm" data-ecv="ship">送料の目安を見る</button> <button type="button" class="btn sm" data-ecv="fill">出品項目を見る</button></p></div>` : ''}
    <div id="erRes">${R.res ? `<p class="note">${R.res.products.length}つの商品が見つかった。値と元のことばを見比べ、違うものは直すか、印を外す。</p>
      ${R.res.hold?.length ? `<div class="erHold"><b>入れなかった話</b><ul>${R.res.hold.map((h) => `<li>${esc(h.text)}<small>　${esc(h.why)}${h.file ? `（資料${h.file}）` : ''}</small></li>`).join('')}</ul></div>` : ''}
      ${R.res.products.map((x, i) => (x.saved ? '' : productHtml(x, i))).join('')}` : ''}</div>`;
}

/** 印を付けた項目だけを保存する。商品 → 5行と大きさ → 仕入れ値 → 出品項目の下書き */
async function save(card, x) {
  const st = card.querySelector('[data-st]'); const btn = card.querySelector('[data-er="save"]'); const say = (m) => { st.textContent = m; };
  const v = {}; const en = {};
  for (const li of card.querySelectorAll('.erItem')) {
    if (!li.querySelector('.erOn input').checked) continue;
    const key = li.dataset.key, ja = li.querySelector('[data-v="ja"]').value.trim(); if (!ja) continue;
    if (HARD.has(key) && checkValue(key, ja)) { li.scrollIntoView({ block: 'center' }); say(`${LABEL[key]}：${checkValue(key, ja)}`); return; }
    v[key] = ja; if (key.startsWith('line_')) en[key] = li.querySelector('[data-v="en"]').value.trim();
  }
  const isNew = !x.target; const name = isNew ? card.querySelector('[id^="erN"]').value.trim() : '';
  if (isNew && !name) { say('商品名を入れる。'); return; }
  if (!isNew && !Object.keys(v).length) { say('印の付いた項目が無い。'); return; }
  btn.disabled = true; say('保存している…');
  const sb = E.ctx.sb, demo = E.ctx.demo, notes = [];
  try {
    const doc = {}; const put = (k, to) => { if (v[k]) doc[to] = v[k]; };
    put('name_en', 'name_en'); put('usage', 'usage'); put('description', 'description'); put('jan', 'jan_code'); put('certifications', 'certifications'); put('moq', 'min_order_qty'); put('lead_time', 'lead_time');
    if (v.price) { const y = parseYen(v.price); doc.retail_price = y.yen; doc.currency = 'JPY'; if (y.tax) doc.tax_basis = y.tax; }
    if (v.units_per_case) doc.units_per_case = +v.units_per_case.normalize('NFKC').replace(/\D/g, '');
    let pid = x.target, p;
    if (isNew) {
      pid = 'p' + Math.random().toString(16).slice(2, 12).padEnd(10, '0');
      const row = { id: pid, origin: '追加', status: 'active', name_ja: name, company_id: card.querySelector('[id^="erC"]').value || null, ...doc };
      if (demo) p = row; else { const r = await sb.from('products').insert(row).select().single(); if (r.error) throw r.error; p = r.data; }
      E.products = [...E.products, p]; x.target = pid;   // ここから先で止まっても、もう一度押したときに二重に足さない
    } else if (Object.keys(doc).length) {
      if (demo) p = { ...E.products.find((q) => q.id === pid), ...doc }; else { const r = await sb.from('products').update({ ...doc, updated_at: new Date().toISOString() }).eq('id', pid).select().single(); if (r.error) throw r.error; p = r.data; }
      E.products = E.products.map((q) => (q.id === pid ? p : q));
    }
    if (v.material) {
      const rows = matRows(v.material);
      if (!demo) { const r = await sb.rpc('replace_product_materials', { p_product_id: pid, p_rows: rows }); if (r.error) throw r.error; }
      E.materials.set(pid, rows.map((r) => [r.part, r.material].filter(Boolean).join(' ')));
    }
    const it = H.itemOf(pid); const lines = structuredClone(it.lines || {}); let touched = isNew;
    for (const k of Object.keys(v).filter((q) => q.startsWith('line_'))) { lines[k.slice(5)] = { ja: v[k], ...(en[k] ? { en: en[k] } : {}) }; touched = true; }
    const row = { ...it, lines };
    if (v.size) { row.size_text = v.size.slice(0, 200); [row.width_mm, row.depth_mm, row.height_mm] = parseSize(v.size) || [null, null, null]; touched = true; }
    if (v.weight) { row.weight_text = v.weight.slice(0, 100); row.weight_g = parseWeight(v.weight); touched = true; }
    if (v.care) { row.care = v.care; touched = true; } if (v.made_in) { row.made_in = v.made_in.slice(0, 80); touched = true; }
    if (touched) await H.db.saveItem(row);
    if (v.wholesale) {
      const w = parseYen(v.wholesale).yen;
      if (!demo) { const r = await sb.from('product_wholesale').upsert({ product_id: pid, wholesale_price: w, updated_at: new Date().toISOString() }); if (r.error) throw r.error; }
      setWholesale(pid, w);
    }
    if (H.linesFilled(H.itemOf(pid))) {
      for (const ch of ['lazada', 'shopee', 'alibaba']) { say(`出品項目を下書きしている…（${ch === 'lazada' ? 'Lazada' : ch === 'shopee' ? 'Shopee' : 'Alibaba.com'}）`); try { await H.draftFill(pid, ch); } catch (e) { notes.push(`${ch}：${e.message}`); } }
    } else notes.push('5行が空なので、出品項目の下書きは作っていない');
    x.saved = true; E.pid = pid;
    R.done.push(`「${E.products.find((q) => q.id === pid)?.name_ja || name}」に${Object.keys(v).length}項目を入れた。${notes.length ? notes.join('。') + '。' : '出品項目の下書きも作った（Lazada・Shopee・Alibaba.com）。'}`);
    render(); $('.erDone')?.scrollIntoView({ block: 'center' });
  } catch (e) { btn.disabled = false; say('保存できなかった：' + (/ec_no_contacts|check constraint/i.test(e.message || '') ? '決まりに合わない値がある（メールアドレス・電話番号・長すぎる文など）' : e.message || e)); }
}

async function onClick(e) {
  const b = e.target.closest('[data-er]'); if (!b || b.tagName === 'SELECT' || E.view !== 'read') return;
  const k = b.dataset.er, card = b.closest('.erCard');
  if (k === 'paste') { const x = $('#erPaste'); x.hidden = !x.hidden; if (!x.hidden) $('#erText').focus(); }
  if (k === 'addtext') {
    const t = $('#erText').value.trim();
    if (t.length < 10) { $('#erMsg').textContent = '文字起こしを貼り付けてから押す。'; return; }
    await addFiles([new File([t], '貼り付けた文字起こし.txt', { type: 'text/plain' })]);
  }
  if (k === 'demo') { demoFiles(); R.res = null; R.done = []; R.msg = ''; R.bad = false; render(); }
  if (k === 'del') { const f = R.files.find((x) => x.id === +b.dataset.id); if (f?.url) URL.revokeObjectURL(f.url); R.files = R.files.filter((x) => x !== f); R.res = null; R.msg = ''; R.bad = false; render(); }
  if (k === 'read') await read();
  if (k === 'save') await save(card, R.res.products[+card.dataset.i]);
  if (k === 'ask') { try { await navigator.clipboard.writeText(R.res.products[+card.dataset.i].ask.join('\n')); b.textContent = 'コピーした'; } catch { b.textContent = 'コピーできなかった'; } }
}
function onChange(e) {
  if (E.view !== 'read') return; const t = e.target;
  if (t.id === 'erCam' || t.id === 'erFile') { addFiles([...t.files]); return; }
  if (t.id === 'erPid') { R.pid = t.value; return; }
  if (t.dataset.er === 'target') { const card = t.closest('.erCard'), x = R.res.products[+card.dataset.i]; x.target = t.value; card.outerHTML = productHtml(x, +card.dataset.i); return; }
  const li = t.closest('.erItem'); if (li && t.dataset.v === 'ja') { const m = checkValue(li.dataset.key, t.value), c = li.querySelector('.erCk'); c.textContent = m; c.hidden = !m; if (!li.classList.contains('had') && t.value.trim()) li.querySelector('.erOn input').checked = true; }
}
export function show(ec, helpers) {
  E = ec; H = helpers;
  if (!R.wired) { R.wired = true; $('#ecRoot').addEventListener('click', onClick); $('#ecRoot').addEventListener('change', onChange); }
  render();
}
