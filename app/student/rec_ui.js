// まだ届いていない調査の記録の画面（受付表 No.61・194・193）：読み取った商品名と値段の確認・送っている途中・端末に残っている分・聞いた人の年代と性別
// 決まりは rec_box.js と resp_layers.js。ここは HTML を作るだけ（押したときの処理は student.js の onRec）
import { CUR } from '../expense.js';
import { AGES, SEXES, ageLabel, joinResp, layers, layerText, parseResp } from '../resp_layers.js';
import { CUR as HOME } from '../record_alerts.js';
import { priceNotes, shown, toPrice } from './rec_box.js';
import { LABEL } from './records.js';
import { say } from './words.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mmss = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
const btn = (k, x, name, cls = '', off = false) => `<button type="button" class="btn sm${cls}" data-rb="${k}" data-r="${esc(x.id)}"${off ? ' disabled' : ''}>${name}</button>`;
export const notesHtml = (list) => list.map((t) => `<p>${esc(t)}</p>`).join('');

/** 商品名・値段・通貨・お店。draft（入力の途中）があれば、それを出す */
function fields(x, others) {
  const v = { ...shown(x), ...(x.draft || {}) }, home = HOME[x.row.country] || ''; const cur = v.currency || home; const id = (k) => `rb-${k}-${esc(x.id)}`;
  const n = priceNotes({ price: toPrice(v.price, cur), currency: cur }, x.row.country, others);
  return `<div class="rbf" data-rbf="${esc(x.id)}"><label class="f" for="${id('n')}">商品名</label><input id="${id('n')}" data-k="product_name" maxlength="120" value="${esc(v.product_name)}">
    <div class="extwo"><div><label class="f" for="${id('p')}">値段</label><input id="${id('p')}" data-k="price" inputmode="decimal" autocomplete="off" value="${esc(v.price ?? '')}"></div><div><label class="f" for="${id('c')}">通貨</label><select id="${id('c')}" data-k="currency">${[...new Set([cur, ...Object.keys(CUR)])].map((k) => `<option value="${esc(k)}"${k === cur ? ' selected' : ''}>${esc(k ? `${k} ${CUR[k] || ''}`.trim() : '—')}</option>`).join('')}</select></div></div>
    <label class="f" for="${id('s')}">お店の名前</label><input id="${id('s')}" data-k="store" maxlength="80" placeholder="例：Tops セントラルワールド店" value="${esc(v.store)}">
    <div class="rbal" role="status">${notesHtml(n)}</div></div>`;
}
/** 画面の欄を読む */
export function readFields(el) { const g = (k) => el.querySelector(`[data-k="${k}"]`).value.trim(); return { product_name: g('product_name'), price: g('price'), currency: g('currency'), store: g('store') }; }

const textOf = (x) => String(x.row.findings || x.row.quotes || x.row.note || '').slice(0, 90);
const what = (x) => [x.photos.length ? `写真 ${x.photos.length}枚` : '', x.audio ? `録音 ${mmss(x.audio.seconds || 0)}` : '', textOf(x)].filter(Boolean).join('・');
// o：{ now（送っている id）, del, lost, thumb(x), others, hm(iso) }
function item(x, o) {
  const obs = x.table === 'field_observations', img = obs && o.thumb(x) ? `<img src="${esc(o.thumb(x))}" alt="送る写真" class="rbimg">` : ''; const del = btn('del', x, o.del === x.id ? 'もう一度押すと削除されます' : '削除する');
  if (o.now === x.id) return `<div class="boxi" role="status"><p><b>${obs && !x.read ? '写真を読み取っています…' : '送っています…'}</b><br><span class="note">${esc(LABEL[x.type])}・${esc(what(x))}</span></p></div>`;
  if (x.hold === 'check') return `<div class="boxi rbcheck"><h2>${x.read?.err ? '読み取れませんでした' : '読み取った内容は、合っていますか'}</h2>${img}<p class="note">${x.read?.err ? '分かるところだけ入力してください。空のままでも送れます。' : '違うところだけ修正してください。値札ではない写真なら、そのまま送ってください。'}</p>${fields(x, o.others)}
    <button type="button" class="btn primary wide" data-rb="ok" data-r="${esc(x.id)}">この内容で送る</button><div class="row">${del}</div><p class="note">押さなくても、10分たつと、読み取った内容のまま送ります。</p></div>`;
  return `<div class="boxi"><h2>${esc(LABEL[x.type])} <span class="tag wait">まだ届いていません</span></h2>
    <p>${x.hold === 'ng' ? `送れませんでした。もう一度押しても送れないときは、運営にご連絡ください。<br><span class="note">（${esc(say(x.err))}）</span>` : o.lost ? 'この端末には残せません。電波が戻って届くまで、アプリを閉じないでください。' : 'このスマホに残しました。電波が戻ると、自動で送ります。'}</p>
    <p class="note">${esc(o.hm(x.at))}・${esc(what(x))}</p>
    ${obs && !x.read ? `<details class="mat rbpre"${o.open?.has(x.id) ? ' open' : ''} data-rbo="${esc(x.id)}"><summary>商品名と値段を、今入力しておく</summary>${img}${fields(x, o.others)}<p class="note">入力した内容は、そのまま残ります。空の欄は、送るときに写真から読み取ります。</p></details>` : ''}
    <div class="row">${btn('send', x, '今すぐ送る', ' primary', !!o.now)}${x.hold === 'ng' ? del : ''}</div></div>`;
}
export function recBoxHtml(list, o) {
  if (!list.length) return ''; const rows = [...list].sort((a, b) => (b.hold === 'check') - (a.hold === 'check') || (b.id === o.now) - (a.id === o.now) || b.at.localeCompare(a.at));
  return `<section class="card draftnote" id="recBoxCard" aria-label="まだ届いていない記録">${list.length > 1 ? `<p class="rbn"><b>まだ届いていない記録 ${list.length}件</b></p>` : ''}${rows.map((x) => item(x, o)).join('')}</section>`;
}

// ---- 聞いた相手（年代・性別・仕事）----
/** pre は欄の id の頭（記録は r、聞き取り票は sv） */
export function respHtml(pre, value, person = true, sample = '会社員') {
  const r = person ? parseResp(value) : { age: '', sex: '', job: value || '' };
  const sel = (id, name, list, v, lb = (s) => s) => `<div><label class="f" for="${pre}${id}">${name}</label><select id="${pre}${id}"><option value="">—</option>${list.map((a) => `<option value="${a}"${a === v ? ' selected' : ''}>${lb(a)}</option>`).join('')}</select></div>`;
  return `${person ? `<div class="extwo resp">${sel('Age', '年代', AGES, r.age, ageLabel)}${sel('Sex', '性別', SEXES, r.sex)}</div><p class="note">見た目でもかまいません。分からないときは、空のままにしてください。</p>` : ''}
    <label class="f" for="${pre}Resp">${person ? '仕事など（氏名は書かない）' : '相手の属性（聞き取り・メールのとき。氏名は書かない）'}</label><input id="${pre}Resp" maxlength="60" placeholder="例：${esc(sample)}" value="${esc(r.job)}">`;
}
export function readResp(pre, root = document) { const g = (k) => root.querySelector(`#${pre}${k}`)?.value.trim() || ''; return root.querySelector(`#${pre}Resp`) ? joinResp({ age: g('Age'), sex: g('Sex'), job: g('Resp') }) : null; }
/** これまでに聞いた人の層と、まだ0人の層 */
export function layerHtml(list) {
  const l = layers(list); if (!l.n) return '';
  return `<div class="layers"><p><b>これまでに聞いた人 ${l.n}人</b><span class="note">${esc(layerText(l))}</span></p>${l.lack.length ? `<p class="lk"><b>まだ0人：</b>${esc(l.lack.join('・'))}</p><p class="note">答えが偏らないように、できる範囲で声をかけてみてください。</p>` : ''}</div>`;
}
