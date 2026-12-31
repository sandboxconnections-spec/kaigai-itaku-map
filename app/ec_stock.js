// EC › 在庫（v40）：在庫の一覧・入荷と出荷・棚卸・変わった履歴。運営（SandBoxConnections）だけ
// 数え方と決まりは ec_stock_rules.js。数は必ず ec_stock_apply（DB）を通して変え、理由と履歴を残す
import { esc } from './worldmap.js';
import { KINDS, FLOW, stateOf, needsAlert, toQty, cleanBarcode, barcodeOk, totals, filterRows, wrongSign, qtyOfProduct } from './ec_stock_rules.js';

const $ = (s, r = document) => r.querySelector(s);
const K = { ready: null, rows: [], cost: new Map(), demoMoves: [], sub: 'list', q: '', cat: '', show: '', edits: new Map(), why: '訂正', note: '', flow: '入荷', cart: [], flowNote: '', count: new Map(), cntNote: '', msg: '', bad: false, busy: false, wired: null };
let E = null;   // EC の画面の状態（商品・会社・仕入れの形）を借りる

const prod = (id) => E.products.find((p) => p.id === id);
const nameOf = (r) => prod(r.product_id)?.name_ja || prod(r.product_id)?.name_en || '（商品が見つからない）';
const full = (r) => nameOf(r) + (r.variant ? `／${r.variant}` : '');
const catOf = (r) => prod(r.product_id)?.category || '';
const coOf = (r) => E.companies.get(prod(r.product_id)?.company_id)?.name || '';
const supplyOf = (pid) => E.items.get(pid)?.supply || '';
const costOf = (pid) => K.cost.get(pid) ?? null;
const textOf = (r) => [nameOf(r), prod(r.product_id)?.name_en, r.variant, r.code, r.barcode, coOf(r)].filter(Boolean).join(' ');
/** 仕入れ値（運営だけの表 product_wholesale）。資料から入れたときと、送料の目安で使う（v52） */
export const wholesaleOf = (pid) => costOf(pid);
export const setWholesale = (pid, v) => K.cost.set(pid, v);
const yen = (v) => Math.round(v).toLocaleString('ja-JP') + '円';
const when = (t) => (t ? new Date(t).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
const sorted = (a) => a.sort((x, y) => nameOf(x).localeCompare(nameOf(y), 'ja') || x.variant.localeCompare(y.variant, 'ja'));
const rowOf = (id) => K.rows.find((r) => r.id === id);
const errText = (err) => {
  const m = err?.message || String(err || '');
  if (/ec_stock_barcode_one/.test(m)) return '同じバーコードの商品がもうある';
  if (/ec_stock_product_id_variant_key|duplicate key/.test(m)) return '同じ商品・同じ種類の在庫がもうある';
  if (/violates check constraint/i.test(m)) return '決まりに合わない値がある（メールアドレス・電話番号・長すぎる文など）';
  return m;
};

// ---- 読み書き ----
export async function load(ec) {
  E = ec; const c = E.ctx;
  if (c.demo) {
    if (K.ready) return;
    const d = await fetch('data/ec_sample.json').then((r) => r.json()).catch(() => ({}));
    K.rows = d.ec_stock || []; K.demoMoves = d.ec_stock_moves || []; K.cost = new Map(Object.entries(d.wholesale || {})); K.ready = true; return;
  }
  const [s, w] = await Promise.all([c.sb.from('ec_stock').select('*'), c.sb.from('product_wholesale').select('product_id,wholesale_price')]);
  if (s.error) { K.ready = false; K.rows = []; return; }   // v40 をまだ流していないとき
  K.ready = true; K.rows = s.data || [];
  K.cost = new Map((w.data || []).filter((x) => x.wholesale_price != null).map((x) => [x.product_id, Number(x.wholesale_price)]));
}
export const productQty = (pid) => (K.ready ? qtyOfProduct(K.rows, pid) : null);
export const lowCount = () => (K.ready ? K.rows.filter(needsAlert).length : 0);

const db = {
  async apply(kind, rows, note) {
    if (E.ctx.demo) {
      for (const x of rows) { const r = rowOf(x.id); const d = 'qty' in x ? x.qty - r.qty : x.delta; if (r.qty + d < 0) throw new Error(`在庫が足りません（今 ${r.qty} 個）`); }
      for (const x of rows) {
        const r = rowOf(x.id); const d = 'qty' in x ? x.qty - r.qty : x.delta; r.qty += d; r.updated_at = new Date().toISOString(); if (kind === '棚卸') r.counted_at = r.updated_at;
        K.demoMoves.unshift({ id: Date.now() + Math.random(), stock_id: r.id, kind, delta: d, qty_after: r.qty, note, made_by: E.ctx.email(), made_at: r.updated_at });
      }
      return;
    }
    const { data, error } = await E.ctx.sb.rpc('ec_stock_apply', { p_kind: kind, p_rows: rows, p_note: note });
    if (error) throw error;
    for (const d of data || []) { const i = K.rows.findIndex((r) => r.id === d.id); if (i >= 0) K.rows[i] = d; }
  },
  async patch(id, v) {
    if (E.ctx.demo) { Object.assign(rowOf(id), v); return; }
    const { data, error } = await E.ctx.sb.from('ec_stock').update(v).eq('id', id).select().single();
    if (error) throw error; K.rows[K.rows.findIndex((r) => r.id === id)] = data;
  },
  async add(v) {
    if (E.ctx.demo) {
      if (K.rows.some((r) => r.product_id === v.product_id && r.variant === v.variant)) throw new Error('同じ商品・同じ種類の在庫がもうある');
      if (v.barcode && K.rows.some((r) => r.barcode === v.barcode)) throw new Error('同じバーコードの商品がもうある');
      const r = { ...v, id: 'es' + Date.now(), qty: 0, counted_at: null, updated_at: new Date().toISOString() }; K.rows.push(r); return r;
    }
    const { data, error } = await E.ctx.sb.from('ec_stock').insert(v).select().single();
    if (error) throw error; K.rows.push(data); return data;
  },
  async moves(id) {
    if (E.ctx.demo) return K.demoMoves.filter((m) => m.stock_id === id);
    const { data, error } = await E.ctx.sb.from('ec_stock_moves').select('*').eq('stock_id', id).order('id', { ascending: false }).limit(100);
    if (error) throw error; return data;
  },
};

// ---- 画面 ----
const TAG = { out: '<span class="tag ng">在庫切れ</span>', low: '<span class="tag warn">少ない</span>', off: '<span class="tag">数えない</span>', ok: '' };
function pic(r) { const p = prod(r.product_id); const u = p?.thumb || p?.image_urls?.[0]; return u ? `<img class="esPic" src="${esc(u)}" alt="" loading="lazy">` : '<span class="esPic none" aria-hidden="true">写真なし</span>'; }
const who = (r) => `<div class="esWho">${pic(r)}<div><b>${esc(nameOf(r))}</b>${r.variant ? `<span>${esc(r.variant)}</span>` : ''}<small>${esc([r.code && `品番 ${r.code}`, coOf(r)].filter(Boolean).join('・'))}</small></div></div>`;
const edited = (r) => ({ ...r, ...(K.edits.get(r.id) || {}) });
// 打ちかけの数で見た状態（読めない数のときは、今の状態）
const tagOf = (r) => { const e = edited(r); return TAG[stateOf({ ...e, qty: toQty(e.qty) ?? r.qty, alert_at: toQty(e.alert_at) ?? r.alert_at })]; };
const missing = () => [...E.items.keys()].filter((pid) => prod(pid) && !K.rows.some((r) => r.product_id === pid));

function tilesHtml() {
  const t = totals(K.rows, costOf, supplyOf);
  const tile = (b, s, ng) => `<div class="kpi${ng ? ' warn' : ''}"><b>${b}</b><span>${s}</span></div>`;
  return `<div class="kpis ecK">${tile(t.qty.toLocaleString('ja-JP'), `在庫の数（${t.items}種類）`)}${tile(t.out, '在庫切れ', t.out)}${tile(t.low, '少ない', t.low)}${tile(yen(t.own), `在庫評価額（買い取り）${t.held ? `<br>ほかに預かり ${yen(t.held)}` : ''}`)}</div>
    <p class="note">評価額は「卸値 × 在庫数」。預かり（委託）は自社の在庫ではないので分ける。${t.noCost ? `卸値が入っていない${t.noCost}種類は足していない（「関連企業・商品」で入れる）。` : ''}</p>`;
}
function listHtml() {
  const cats = [...new Set(K.rows.map(catOf).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ja'));
  const mi = missing();
  return `${tilesHtml()}
    ${mi.length ? `<div class="esMiss"><b>EC に載せていて、在庫がまだ無い商品 ${mi.length}つ</b><div>${mi.map((pid) => `<button type="button" class="btn sm" data-es="add" data-pid="${esc(pid)}">＋ ${esc(prod(pid).name_ja || prod(pid).name_en)}</button>`).join('')}</div></div>` : ''}
    <div class="esBar"><div class="grow"><label class="f" for="esQ">さがす（商品名・品番・バーコード・会社）</label><input id="esQ" type="search" value="${esc(K.q)}" placeholder="例：まな板"></div>
      <div><label class="f" for="esCat">カテゴリー</label><select id="esCat"><option value="">すべて</option>${cats.map((c) => `<option${K.cat === c ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
      <div><label class="f" for="esShow">在庫</label><select id="esShow">${[['', '数えている商品'], ['low', '少ない・在庫切れ'], ['out', '在庫切れだけ'], ['off', '数えない商品']].map(([k, t]) => `<option value="${k}"${K.show === k ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
      <button type="button" class="btn" data-es="add">＋ 在庫に足す</button></div>
    <div id="esList">${tableHtml()}</div><div id="esSave">${saveHtml()}</div>`;
}
function tableHtml() {
  const rows = filterRows(sorted([...K.rows]), K, textOf, catOf);
  if (!rows.length) return `<div class="empty">${K.rows.length ? '合う商品が無い。言葉やしぼりこみを変える。' : 'まだ無い。「＋ 在庫に足す」で、商品と今ある数を入れる。'}</div>`;
  return `<div class="tscroll"><table class="intab esT"><thead><tr><th>商品</th><th>カテゴリー</th><th>バーコード</th><th>在庫数</th><th>少なくなったら知らせる</th><th>数える</th><th></th></tr></thead><tbody>${rows.map((r) => {
    const e = edited(r); const dirty = K.edits.has(r.id);
    return `<tr data-id="${esc(r.id)}"${dirty ? ' class="dirty"' : ''}><td>${who(r)}</td><td data-l="カテゴリー">${esc(catOf(r) || '—')}</td><td data-l="バーコード" class="num">${esc(r.barcode || '—')}</td>
      <td data-l="在庫数"><span class="esQty"><input inputmode="numeric" data-ef="qty" aria-label="${esc(full(r))}の在庫数" value="${esc(e.qty)}"${e.managed ? '' : ' disabled'}><span data-st>${tagOf(r)}</span></span></td>
      <td data-l="知らせる"><span class="esAl"><label class="sw"><input type="checkbox" data-ef="alert_on" aria-label="${esc(full(r))}が少なくなったら知らせる"${e.alert_on ? ' checked' : ''}><i></i></label><input inputmode="numeric" data-ef="alert_at" aria-label="${esc(full(r))}を知らせる数" value="${esc(e.alert_at)}"${e.alert_on ? '' : ' disabled'}><span>個以下</span></span></td>
      <td data-l="数える"><label class="sw"><input type="checkbox" data-ef="managed" aria-label="${esc(full(r))}の在庫を数える"${e.managed ? ' checked' : ''}><i></i></label></td>
      <td class="esAct"><button type="button" class="btn sm" data-es="hist">履歴</button> <button type="button" class="btn sm" data-es="edit">直す</button></td></tr>`;
  }).join('')}</tbody></table></div>`;
}
// 表で変えた所をまとめて：設定（通知・数える）と、数の変わった行
function pending() {
  const set = [], qty = []; let bad = '';
  for (const [id, e] of K.edits) {
    const r = rowOf(id); if (!r) continue; const v = {};
    if ('alert_on' in e && e.alert_on !== r.alert_on) v.alert_on = e.alert_on;
    if ('managed' in e && e.managed !== r.managed) v.managed = e.managed;
    if ('alert_at' in e) { const n = toQty(e.alert_at); if (n == null) bad ||= `${full(r)}：知らせる数は0以上の整数で入れる`; else if (n !== r.alert_at) v.alert_at = n; }
    if (Object.keys(v).length) set.push({ id, v });
    if ('qty' in e) { const n = toQty(e.qty); if (n == null) bad ||= `${full(r)}：在庫数は0以上の整数で入れる`; else if (n !== r.qty) qty.push({ id, qty: n, was: e.was ?? r.qty, delta: n - r.qty }); }
  }
  return { set, qty, bad };
}
function saveHtml() {
  if (!K.edits.size) return '';
  const p = pending(); const n = new Set([...p.set, ...p.qty].map((x) => x.id)).size;
  if (!n && !p.bad) return '';
  const diff = p.qty.map((x) => `${esc(full(rowOf(x.id)))} ${rowOf(x.id).qty}→<b>${x.qty}</b>`).join('　');
  return `<div class="esSave"><div class="esDiff"><b>${n}種類を変更中</b>${diff ? `<span>${diff}</span>` : ''}${p.bad ? `<span class="ngt">${esc(p.bad)}</span>` : ''}</div>
    ${p.qty.length ? `<div class="esWhy"><label for="esWhy">数を変える理由</label><select id="esWhy">${Object.keys(KINDS).map((k) => `<option${K.why === k ? ' selected' : ''}>${k}</option>`).join('')}</select><input id="esNote" maxlength="200" placeholder="メモ（買った人の名前は書かない）" aria-label="メモ" value="${esc(K.note)}"></div>` : ''}
    <div class="esBtns"><button type="button" class="btn" data-es="undo">やめる</button><button type="button" class="btn primary" data-es="save"${p.bad || K.busy ? ' disabled' : ''}>保存する</button></div></div>`;
}
const pickOpts = (skip) => sorted(K.rows.filter((r) => r.managed && !skip(r))).map((r) => `<option value="${esc(r.id)}">${esc(full(r))}（今 ${r.qty}）</option>`).join('');
const scanBox = (hint) => `<div class="grow"><label class="f" for="esScan">バーコード</label><input id="esScan" inputmode="numeric" autocomplete="off" placeholder="${hint}"></div>`;
function flowHtml() {
  const sign = KINDS[K.flow];
  return `<h2>入荷・出荷</h2><div class="chips" role="group" aria-label="理由">${FLOW.map((k) => `<button type="button" class="chip" data-esk="${esc(k)}" aria-pressed="${K.flow === k}">${esc(k)}<small>${KINDS[k] > 0 ? '＋' : '−'}</small></button>`).join('')}</div>
    <div class="esBar">${scanBox('読み取るか、打って Enter（1回で1個）')}<div class="grow"><label class="f" for="esPick">商品から選ぶ</label><select id="esPick"><option value="">（選ぶ）</option>${pickOpts((r) => K.cart.some((c) => c.id === r.id))}</select></div></div>
    ${K.cart.length ? `<div class="tscroll"><table class="intab esT"><thead><tr><th>商品</th><th>今</th><th>${esc(K.flow)}の数</th><th>このあと</th><th></th></tr></thead><tbody>${K.cart.map((c) => { const r = rowOf(c.id); const a = r.qty + sign * (toQty(c.n) ?? 0); return `<tr data-cid="${esc(c.id)}"><td>${who(r)}</td><td data-l="今">${r.qty}</td><td data-l="${esc(K.flow)}の数"><input class="esN" inputmode="numeric" data-cn aria-label="${esc(full(r))}の数" value="${esc(c.n)}"></td><td data-l="このあと" data-after>${a < 0 ? `<b class="ngt">足りない（${a}）</b>` : `<b>${a}</b>`}</td><td class="esAct"><button type="button" class="btn sm" data-es="cdel">外す</button></td></tr>`; }).join('')}</tbody></table></div>
      <div class="esBar"><div class="grow"><label class="f" for="esFNote">メモ（注文番号など。買った人の名前・連絡先は書かない）</label><input id="esFNote" maxlength="200" value="${esc(K.flowNote)}"></div><button type="button" class="btn primary" data-es="flow"${K.busy ? ' disabled' : ''}>${esc(K.flow)}を記録する</button></div>` : '<div class="empty">バーコードを読み取るか、商品を選ぶ。</div>'}`;
}
function countHtml() {
  const rows = sorted(K.rows.filter((r) => r.managed)); const done = rows.filter((r) => toQty(K.count.get(r.id)) != null).length;
  return `<h2>棚卸</h2><p class="note">実際に数えた数を入れる。空のままの商品は変えない。途中で別の画面に移っても、このページを閉じるまでは残る。</p>
    <div class="esBar">${scanBox('読み取るごとに1個ずつ足す')}<div class="kpi esDone"><b id="esDone">${done}／${rows.length}</b><span>数えた種類</span></div></div>
    ${rows.length ? `<div class="tscroll"><table class="intab esT"><thead><tr><th>商品</th><th>帳簿の数</th><th>数えた数</th><th>差</th><th>前に数えた日</th></tr></thead><tbody>${rows.map((r) => `<tr data-nid="${esc(r.id)}"><td>${who(r)}</td><td data-l="帳簿の数">${r.qty}</td><td data-l="数えた数"><input class="esN" inputmode="numeric" data-cc aria-label="${esc(full(r))}を数えた数" value="${esc(K.count.get(r.id) ?? '')}"></td><td data-l="差" data-diff>${diffText(r)}</td><td data-l="前に数えた日">${esc(when(r.counted_at) || 'まだ')}</td></tr>`).join('')}</tbody></table></div>
      <div class="esBar"><div class="grow"><label class="f" for="esCNote">メモ</label><input id="esCNote" maxlength="200" value="${esc(K.cntNote)}"></div><button type="button" class="btn primary" data-es="count"${done && !K.busy ? '' : ' disabled'}>数えた分を確定する</button></div>` : '<div class="empty">数える商品がまだ無い。</div>'}`;
}
function diffText(r) { const v = K.count.get(r.id); if (v == null || v === '') return '—'; const n = toQty(v); if (n == null) return '<b class="ngt">0以上の整数で</b>'; const d = n - r.qty; return d ? `<b class="ngt">${d > 0 ? '＋' : '−'}${Math.abs(d)}</b>` : '合っている'; }

function paint() {
  const root = $('#ecRoot');
  if (!K.ready) { root.innerHTML = '<div class="empty">在庫の表がまだ無い。データベースに supabase/v40_ec_stock.sql を流すと使える（README「v40」）。</div>'; return; }
  const tab = [['list', '在庫一覧'], ['flow', '入荷・出荷'], ['count', '棚卸']];
  root.innerHTML = `<div class="chips esSub" role="group" aria-label="在庫の切り替え">${tab.map(([k, t]) => `<button type="button" class="chip" data-essub="${k}" aria-pressed="${K.sub === k}">${t}</button>`).join('')}</div>
    <p class="note${K.bad ? ' ngt' : ''}" id="esMsg" role="status">${esc(K.msg)}</p>${K.sub === 'flow' ? flowHtml() : K.sub === 'count' ? countHtml() : listHtml()}`;
}
const say = (m, bad = false) => { K.msg = m; K.bad = bad; const el = $('#esMsg'); if (el) { el.textContent = m; el.classList.toggle('ngt', bad); } };
export function show(ec) {
  E = ec; const root = $('#ecRoot');
  if (K.wired !== root) { K.wired = root; root.addEventListener('click', onClick); root.addEventListener('input', onInput); root.addEventListener('change', onChange); root.addEventListener('keydown', onKey); }
  K.msg = ''; K.bad = false; paint();
}
const active = () => E?.view === 'stock';
// 失敗したとき：ほかの人の変更かもしれないので読み直す（打ちかけの数は残す）
async function run(fn, ok) {
  if (K.busy) return; K.busy = true;
  try { await fn(); K.busy = false; K.msg = ok; K.bad = false; } catch (err) { K.busy = false; K.msg = 'できなかった：' + errText(err); K.bad = true; if (!E.ctx.demo) { try { await load(E); } catch { /* 上の文を出す */ } for (const e of K.edits.values()) delete e.was; } }
  paint();
}

// ---- 操作 ----
function onInput(e) {
  if (!active()) return; const t = e.target;
  if (t.id === 'esQ') { K.q = t.value; $('#esList').innerHTML = tableHtml(); return; }
  if (t.id === 'esNote') { K.note = t.value; return; } if (t.id === 'esFNote') { K.flowNote = t.value; return; } if (t.id === 'esCNote') { K.cntNote = t.value; return; }
  if (t.dataset.ef) {
    const tr = t.closest('[data-id]'); const r = rowOf(tr.dataset.id); const x = { ...(K.edits.get(r.id) || {}) }; const f = t.dataset.ef;
    x[f] = t.type === 'checkbox' ? t.checked : t.value;
    if (f === 'qty') x.was ??= r.qty;
    if (String(x[f]) === String(r[f])) { delete x[f]; if (f === 'qty') delete x.was; }
    if (Object.keys(x).length) K.edits.set(r.id, x); else K.edits.delete(r.id);
    if (f === 'alert_on') $('[data-ef="alert_at"]', tr).disabled = !t.checked; if (f === 'managed') $('[data-ef="qty"]', tr).disabled = !t.checked;
    $('[data-st]', tr).innerHTML = tagOf(r); tr.classList.toggle('dirty', K.edits.has(r.id)); $('#esSave').innerHTML = saveHtml(); return;
  }
  if ('cn' in t.dataset) { const tr = t.closest('[data-cid]'); const c = K.cart.find((x) => x.id === tr.dataset.cid); c.n = t.value; const a = rowOf(c.id).qty + KINDS[K.flow] * (toQty(c.n) ?? 0); $('[data-after]', tr).innerHTML = a < 0 ? `<b class="ngt">足りない（${a}）</b>` : `<b>${a}</b>`; return; }
  if ('cc' in t.dataset) {
    const tr = t.closest('[data-nid]'); if (t.value.trim()) K.count.set(tr.dataset.nid, t.value); else K.count.delete(tr.dataset.nid);
    $('[data-diff]', tr).innerHTML = diffText(rowOf(tr.dataset.nid)); const rows = K.rows.filter((r) => r.managed); const n = rows.filter((r) => toQty(K.count.get(r.id)) != null).length;
    $('#esDone').textContent = `${n}／${rows.length}`; $('[data-es="count"]').disabled = !n;
  }
}
function onChange(e) {
  if (!active()) return; const t = e.target;
  if (t.id === 'esCat') { K.cat = t.value; $('#esList').innerHTML = tableHtml(); }
  if (t.id === 'esShow') { K.show = t.value; $('#esList').innerHTML = tableHtml(); }
  if (t.id === 'esWhy') K.why = t.value;
  if (t.id === 'esPick' && t.value) { K.cart.push({ id: t.value, n: '1' }); say(''); paint(); }
}
function onKey(e) {
  if (!active() || e.target.id !== 'esScan' || e.key !== 'Enter' || e.isComposing) return;
  e.preventDefault(); const code = cleanBarcode(e.target.value); if (!code) return;
  const r = K.rows.find((x) => x.barcode === code);
  if (!r) say(`「${code}」の商品が無い。在庫一覧の「直す」でバーコードを入れる。`, true);
  else if (!r.managed) say(`${full(r)}は「数えない」になっている。`, true);
  else if (K.sub === 'count') { K.count.set(r.id, String((toQty(K.count.get(r.id)) ?? 0) + 1)); say(`${full(r)}：${K.count.get(r.id)}個`); }
  else { const c = K.cart.find((x) => x.id === r.id); if (c) c.n = String((toQty(c.n) ?? 0) + 1); else K.cart.push({ id: r.id, n: '1' }); say(`${full(r)}：${c ? c.n : 1}個`); }
  paint(); $('#esScan').focus();   // 続けて読み取れるように
}
async function onClick(e) {
  if (!active()) return;
  const s = e.target.closest('[data-essub]'); if (s) { K.sub = s.dataset.essub; K.msg = ''; K.bad = false; paint(); return; }
  const k = e.target.closest('[data-esk]'); if (k) { K.flow = k.dataset.esk; paint(); return; }
  const b = e.target.closest('[data-es]'); if (!b) return; const a = b.dataset.es;
  if (a === 'undo') { K.edits.clear(); K.msg = ''; K.bad = false; paint(); return; }
  if (a === 'cdel') { K.cart = K.cart.filter((c) => c.id !== b.closest('[data-cid]').dataset.cid); paint(); return; }
  if (a === 'add') { openEdit(null, b.dataset.pid || ''); return; }
  if (a === 'edit') { openEdit(rowOf(b.closest('[data-id]').dataset.id)); return; }
  if (a === 'hist') { openHist(rowOf(b.closest('[data-id]').dataset.id)); return; }
  if (a === 'save') {
    const p = pending(); if (p.bad) return;
    const w = wrongSign(K.why, p.qty); if (w.length) { say(`「${K.why}」は${KINDS[K.why] > 0 ? '増えた' : '減った'}商品だけに使える（${full(rowOf(w[0].id))}）。増えた商品と減った商品がまざるときは「訂正」にする。`, true); return; }
    await run(async () => {   // 数を先に。断られたら設定も変えない
      if (p.qty.length) { await db.apply(K.why, p.qty.map(({ id, qty, was }) => ({ id, qty, was })), K.note.trim()); for (const x of p.qty) { const ed = K.edits.get(x.id); delete ed.qty; delete ed.was; } }
      for (const x of p.set) await db.patch(x.id, x.v);
      K.edits.clear(); K.note = ''; K.why = '訂正';
    }, '保存した。'); return;
  }
  if (a === 'flow') {
    const sign = KINDS[K.flow]; const bad = K.cart.find((c) => !toQty(c.n)); if (bad) { say(`${full(rowOf(bad.id))}：数は1以上の整数で入れる。`, true); return; }
    const lack = K.cart.find((c) => rowOf(c.id).qty + sign * toQty(c.n) < 0); if (lack) { say(`${full(rowOf(lack.id))}：在庫が足りない（今 ${rowOf(lack.id).qty}個）。`, true); return; }
    const kind = K.flow; const n = K.cart.length;
    await run(async () => { await db.apply(kind, K.cart.map((c) => ({ id: c.id, delta: sign * toQty(c.n) })), K.flowNote.trim()); K.cart = []; K.flowNote = ''; }, `${kind}を${n}種類、記録した。`); return;
  }
  if (a === 'count') {
    const rows = K.rows.filter((r) => r.managed && K.count.has(r.id)); const bad = rows.find((r) => toQty(K.count.get(r.id)) == null); if (bad) { say(`${full(bad)}：数は0以上の整数で入れる。`, true); return; }
    const diff = rows.filter((r) => toQty(K.count.get(r.id)) !== r.qty).length;
    await run(async () => { await db.apply('棚卸', rows.map((r) => ({ id: r.id, qty: toQty(K.count.get(r.id)), was: r.qty })), K.cntNote.trim()); K.count.clear(); K.cntNote = ''; }, `${rows.length}種類の棚卸を確定した（数が違ったのは${diff}種類）。`);
  }
}
function dlg() { let d = $('#dStock'); if (!d) { d = document.createElement('dialog'); d.id = 'dStock'; document.body.append(d); d.addEventListener('click', (e) => { if (e.target.closest('[data-dx]')) d.close(); }); } return d; }
function openEdit(r, pid = '') {
  const d = dlg(); const it = pid ? E.items.get(pid) : null;
  const jan = (id) => { const v = cleanBarcode(prod(id)?.jan_code || ''); return barcodeOk(v) && !K.rows.some((x) => x.barcode === v) ? v : ''; };
  d.innerHTML = `<h2>${r ? '在庫の商品を直す' : '在庫に足す'}</h2><form id="esF">
    ${r ? `<p><b>${esc(nameOf(r))}</b></p>` : `<label class="f" for="sfP">商品（無いときは「関連企業・商品」で先に足す）</label><select id="sfP" required><option value="">（選ぶ）</option>${E.products.map((p) => `<option value="${esc(p.id)}"${p.id === pid ? ' selected' : ''}>${esc(p.name_ja || p.name_en || p.id)}</option>`).join('')}</select>`}
    <label class="f" for="sfV">色・サイズなどの種類（1種類だけなら空）</label><input id="sfV" maxlength="60" placeholder="例：大／黒" value="${esc(r?.variant || '')}">
    <label class="f" for="sfC">品番</label><input id="sfC" maxlength="40" value="${esc(r?.code || '')}">
    <label class="f" for="sfB">バーコード（JAN など）</label><input id="sfB" maxlength="48" inputmode="numeric" value="${esc(r ? r.barcode : pid ? jan(pid) : '')}">
    ${r ? '' : `<label class="f" for="sfQ">今ある数</label><input id="sfQ" inputmode="numeric" required value="${esc(it?.supply === '委託' ? it.consigned_qty || 0 : 0)}">
    <label class="f" for="sfA">この数以下になったら知らせる</label><input id="sfA" inputmode="numeric" required value="3">`}
    <p class="note ngt" id="sfM" role="status"></p><p class="esBtns"><button type="button" class="btn" data-dx>やめる</button><button type="submit" class="btn primary">${r ? '保存する' : '在庫に足す'}</button></p></form>`;
  if (!r) $('#sfP', d).addEventListener('change', (e) => { const i = E.items.get(e.target.value); $('#sfB', d).value = jan(e.target.value); $('#sfQ', d).value = i?.supply === '委託' ? i.consigned_qty || 0 : 0; });
  $('#esF', d).addEventListener('submit', async (e) => {
    e.preventDefault(); const m = (t) => { $('#sfM', d).textContent = t; }; const btn = $('[type=submit]', d);
    const v = { variant: $('#sfV', d).value.trim(), code: $('#sfC', d).value.trim(), barcode: cleanBarcode($('#sfB', d).value) };
    if (!barcodeOk(v.barcode)) { m('バーコードは数字・英字・ハイフンで入れる。'); return; }
    if (r && v.barcode && K.rows.some((x) => x.id !== r.id && x.barcode === v.barcode)) { m('同じバーコードの商品がもうある。'); return; }
    if (r && K.rows.some((x) => x.id !== r.id && x.product_id === r.product_id && x.variant === v.variant)) { m('同じ商品・同じ種類の在庫がもうある。'); return; }
    btn.disabled = true;
    try {
      if (r) { await db.patch(r.id, v); K.msg = '保存した。'; } else {
        const q = toQty($('#sfQ', d).value), at = toQty($('#sfA', d).value); if (q == null || at == null) { m('数は0以上の整数で入れる。'); btn.disabled = false; return; }
        const n = await db.add({ product_id: $('#sfP', d).value, ...v, managed: true, alert_on: true, alert_at: at });
        K.msg = '在庫に足した。';
        try { await db.apply('初めの数', [{ id: n.id, qty: q, was: 0 }], ''); } catch (err) { K.msg = `商品は足したが、数は入らなかった（今 0）：${errText(err)}`; }
      }
      K.bad = false; d.close(); paint();
    } catch (err) { m('できなかった：' + errText(err)); btn.disabled = false; }
  });
  d.showModal();
}
async function openHist(r) {
  const d = dlg(); d.innerHTML = `<h2>在庫が変わった履歴</h2><p><b>${esc(full(r))}</b>　今 ${r.qty}個</p><div id="shB"><p class="note">読み込み中…</p></div><p class="esBtns"><button type="button" class="btn" data-dx>閉じる</button></p>`; d.showModal();
  try {
    const m = await db.moves(r.id);
    $('#shB', d).innerHTML = m.length ? `<div class="tscroll esHist"><table class="intab"><thead><tr><th>日時</th><th>理由</th><th>増減</th><th>残り</th></tr></thead><tbody>${m.map((x) => `<tr><td>${when(x.made_at)}</td><td>${esc(x.kind)}${x.note ? `<small>${esc(x.note)}</small>` : ''}<small>${esc(x.made_by)}</small></td><td>${x.delta > 0 ? '＋' : x.delta < 0 ? '−' : '±'}${Math.abs(x.delta)}</td><td><b>${x.qty_after}</b></td></tr>`).join('')}</tbody></table></div>${m.length >= 100 ? '<p class="note">新しい100件まで。</p>' : ''}` : '<div class="empty">まだ無い。</div>';
  } catch (err) { $('#shB', d).innerHTML = `<p class="note ngt">読み込めなかった：${esc(errText(err))}</p>`; }
}
