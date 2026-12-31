// EC › 送料の目安（v52）：商品の大きさ・重さから、国ごとの送料と、1個あたりの残りを出す。料金と計算の決まりは ship_rules.js
import { esc } from './worldmap.js';
import { DEST, RATE_FROM, CHECKED, RATE_URL, COUNTRY_URL, PAD_CM, quote, courierKg } from './ship_rules.js';
import { wholesaleOf } from './ec_stock.js';

const $ = (s, r = document) => r.querySelector(s);
const S = { dest: 'TH', n: 1, pad: PAD_CM, wired: false, msg: '' };
let E = null, H = null;
const yen = (v) => `${Math.round(v).toLocaleString('ja-JP')}円`;
export const specOf = (it) => (it?.width_mm && it?.depth_mm && it?.height_mm && it?.weight_g ? { dims: [it.width_mm, it.depth_mm, it.height_mm], g: it.weight_g } : null);
/** 売値 − 仕入れ値 − 送料（1個あたり）。どちらかが無ければ null */
export const leftOf = (price, cost, each) => (price == null || cost == null || each == null ? null : price - cost - each);
const day = (d) => d.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$1年$2月$3日');

function resultHtml(p, it) {
  const spec = specOf(it); if (!spec) return '<div class="empty">大きさ（3辺）と重さを入れると、送料の目安が出る。</div>';
  const q = quote(spec, S.dest, S.n, S.pad), D = DEST[S.dest], price = p.retail_price, cost = wholesaleOf(p.id);
  const b = q.best || q.cheapest;
  const left = b ? leftOf(price, cost, b.each) : null;
  return `<div class="kpis ecK"><div class="kpi"><b>${b ? yen(b.each) : '—'}</b><span>1個あたりの送料（${b ? esc(b.name) : '送れない'}）</span></div>
      ${price != null && b ? `<div class="kpi${b.each > price * 0.3 ? ' warn' : ''}"><b>${Math.round((b.each / price) * 100)}%</b><span>売値 ${yen(price)} に対する送料</span></div>` : ''}
      ${left != null ? `<div class="kpi${left < 0 ? ' warn' : ''}"><b>${yen(left)}</b><span>1個の残り（売値−仕入れ値−送料）</span></div>` : ''}</div>
    ${left == null ? `<p class="note">${price == null ? '売値' : '仕入れ値'}を入れると、1個の残りも出る。</p>` : '<p class="note">残りには、売り場の手数料・関税・決済の手数料は入っていない。</p>'}
    <div class="tscroll"><table class="intab"><thead><tr><th>送り方</th><th>合計</th><th>1個あたり</th><th>箱</th></tr></thead><tbody>
    ${q.rows.map((r) => `<tr${b && r.key === b.key ? ' class="esBest"' : ''}><th scope="row">${esc(r.name)}<small>${esc(r.memo)}</small></th>${r.ng ? `<td>送れない</td><td>—</td><td>${esc(r.ng)}</td>` : `<td>${yen(r.total)}</td><td>${yen(r.each)}</td><td>${r.boxes}箱${r.boxes > 1 ? `（1箱に${r.perBox}個）` : ''}</td>`}</tr>`).join('')}
    </tbody></table></div>
    <p class="note">数を変えたときの1個あたり（船便を除いていちばん安い送り方）：${[1, 5, 10, 20, 50].map((k) => { const x = quote(spec, S.dest, k, S.pad)?.best; return x ? `${k}個 ${yen(x.each)}` : ''; }).filter(Boolean).join('／')}</p>
    <p class="note">荷造りの見込み：1個なら ${q.one.box.join('×')}cm・${(q.one.g / 1000).toFixed(2)}kg（緩衝材と箱の分を足している）。${S.n > 1 ? `1箱にいちばん多く入れると ${q.pack.box.join('×')}cm・${(q.pack.g / 1000).toFixed(1)}kg。` : ''}</p>
    <p class="note">FedEx・DHL・UPS で送るときの請求重量は、1個で約${courierKg(q.one)}kg（箱の3辺をかけて5000で割った重さと、実際の重さの大きいほう）。料金は契約で変わるので見積もりを取る。</p>
    ${D.tax ? `<p class="note warn">${esc(D.name)}：${esc(D.tax)}送料とは別。</p>` : `<p class="note">${esc(D.name)}に入るときの関税・税は入っていない。</p>`}`;
}
function allHtml() {
  const rows = E.products.filter((p) => E.items.has(p.id)).map((p) => { const s = specOf(E.items.get(p.id)); const q = s && quote(s, S.dest, 1, S.pad); return { p, b: q && (q.best || q.cheapest), s }; });
  const ok = rows.filter((r) => r.b).sort((a, b) => a.b.each / (a.p.retail_price || Infinity) - b.b.each / (b.p.retail_price || Infinity)), no = rows.filter((r) => !r.s);
  return `<h3>商品ごとの送料（${esc(DEST[S.dest].name)}へ1個送るとき）</h3>
    ${ok.length ? `<div class="tscroll"><table class="intab"><thead><tr><th>商品</th><th>送料</th><th>売値に対して</th><th>1個の残り</th></tr></thead><tbody>${ok.map(({ p, b }) => { const l = leftOf(p.retail_price, wholesaleOf(p.id), b.each); return `<tr><th scope="row"><button type="button" class="linkb" data-es-pid="${esc(p.id)}">${esc(p.name_ja || p.name_en)}</button></th><td>${yen(b.each)}<small>${esc(b.name)}</small></td><td>${p.retail_price ? `${Math.round((b.each / p.retail_price) * 100)}%` : '—'}</td><td>${l == null ? '—' : yen(l)}</td></tr>`; }).join('')}</tbody></table></div>` : ''}
    ${no.length ? `<p class="note">大きさか重さが無い商品：${no.length}つ（${no.slice(0, 5).map((r) => esc(r.p.name_ja || r.p.name_en)).join('、')}${no.length > 5 ? ' ほか' : ''}）</p>` : ''}`;
}
function render() {
  const root = $('#ecRoot'); if (!root || E.view !== 'ship') return;
  const p = E.products.find((x) => x.id === E.pid), it = H.itemOf(p.id); const cm = (v) => (v ? v / 10 : '');
  root.innerHTML = `${H.pickerHtml()}<h2>送料の目安<small class="note">　${esc(p.name_ja || p.name_en)}</small></h2>
    <form id="esSpec" class="ecForm"><div class="ecGrid esIn">
      <div><label class="f" for="esW">幅（cm）</label><input id="esW" inputmode="decimal" value="${cm(it.width_mm)}"></div><div><label class="f" for="esD">奥行き（cm）</label><input id="esD" inputmode="decimal" value="${cm(it.depth_mm)}"></div>
      <div><label class="f" for="esH">高さ（cm）</label><input id="esH" inputmode="decimal" value="${cm(it.height_mm)}"></div><div><label class="f" for="esG">重さ（g）</label><input id="esG" inputmode="decimal" value="${it.weight_g || ''}"></div></div>
      ${it.size_text || it.weight_text ? `<p class="note">資料の書き方：${esc([it.size_text, it.weight_text].filter(Boolean).join('・'))}</p>` : ''}
      <p><button class="btn" type="submit">この大きさで計算して保存</button> <span class="note" id="esMsg" role="status">${esc(S.msg)}</span></p></form>
    <div class="ecGrid"><div><label class="f" for="esTo">送り先</label><select id="esTo">${Object.entries(DEST).map(([k, d]) => `<option value="${k}"${k === S.dest ? ' selected' : ''}>${d.name}</option>`).join('')}</select></div>
      <div><label class="f" for="esN">一度に送る数</label><input id="esN" type="number" min="1" max="200" value="${S.n}"></div>
      <div><label class="f" for="esPad">緩衝材の厚さ（片側・cm）</label><input id="esPad" type="number" min="0" max="10" step="0.5" value="${S.pad}"></div></div>
    <div id="esOut">${resultHtml(p, it)}${allHtml()}</div>
    <p class="note">日本郵便の<a href="${RATE_URL}" target="_blank" rel="noopener">${day(RATE_FROM)}からの料金表</a>で計算した目安（${day(CHECKED)}に確認）。1月31日までに送るときは、今の料金になる。送れる大きさ・遅れ・引き受けの停止は<a href="${COUNTRY_URL}" target="_blank" rel="noopener">国ごとの条件</a>で確かめる。</p>`;
}
const paint = () => { const p = E.products.find((x) => x.id === E.pid); $('#esOut').innerHTML = resultHtml(p, H.itemOf(p.id)) + allHtml(); };
async function onSubmit(e) {
  if (e.target.id !== 'esSpec') return; e.preventDefault();
  const num = (id) => { const v = Number($(id).value.normalize('NFKC').replace(/,/g, '')); return Number.isFinite(v) && v > 0 ? v : null; };
  const d = ['#esW', '#esD', '#esH'].map(num), g = num('#esG'); const m = $('#esMsg');
  if (d.some((v) => !v || v > 300) || !g || g > 100000) { m.textContent = '3辺（300cmまで）と重さ（100kgまで）を数字で入れる。'; return; }
  const it = H.itemOf(E.pid); const mm = d.map((v) => Math.round(v * 10));
  const sizeSame = [it.width_mm, it.depth_mm, it.height_mm].every((v, i) => v === mm[i]);
  try {
    await H.db.saveItem({ ...it, width_mm: mm[0], depth_mm: mm[1], height_mm: mm[2], weight_g: Math.round(g), size_text: sizeSame && it.size_text ? it.size_text : `幅${d[0]}×奥行${d[1]}×高さ${d[2]}cm`, weight_text: it.weight_g === Math.round(g) && it.weight_text ? it.weight_text : `${Math.round(g)}g` });
    S.msg = '保存した。'; render(); S.msg = '';
  } catch (err) { m.textContent = '保存できなかった：' + err.message; }
}
function onChange(e) {
  if (E.view !== 'ship') return; const t = e.target;
  if (t.id === 'esTo') S.dest = t.value; else if (t.id === 'esN') { S.n = Math.min(200, Math.max(1, Math.round(+t.value || 1))); t.value = S.n; } else if (t.id === 'esPad') { S.pad = Math.min(10, Math.max(0, +t.value || 0)); t.value = S.pad; } else return;
  paint();
}
export function show(ec, helpers) {
  E = ec; H = helpers;
  if (!S.wired) { S.wired = true; const r = $('#ecRoot'); r.addEventListener('submit', onSubmit); r.addEventListener('change', onChange); r.addEventListener('click', (e) => { const b = e.target.closest('[data-es-pid]'); if (b) { E.pid = b.dataset.esPid; render(); scrollTo({ top: 0 }); } }); }
  render();
}
