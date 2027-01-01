// 新着候補の画面（2026-12-30 仕分け）。分け方の決まりは cand_rules.js。消さずに「対象外」の印を付けるだけで、いつでも戻せる
import { esc } from './worldmap.js';
import { board, daysTo, parse, toLook } from './cand_rules.js';

const G = {
  now: ['いま募集中', '締切が書いてあり、まだ過ぎていないもの。'],
  ask: ['締切を確かめる', '締切が題名に無いもの。公募のページで、受付中かどうかを確かめる。'],
  fair: ['展示会の出展募集', 'ジェトロなどの出展の募集。開催の半年ほど前に締め切ることがあるので、募集のページで受付中かどうかを確かめる。'],
  likely: ['締切済みの可能性あり', '掲載から2か月以上たったもの、開催まで2か月を切った展示会など。日付からの推測なので、気になるものは対象外にする前にページを開く。'],
  over: ['締切済み', '「募集終了」「採択結果」のお知らせと、締切や会期が過ぎたもの。'],
};
const md = (d) => { const [y, m, n] = d.split('-').map(Number); return `${y}年${m}月${n}日`; };
const I = { open: {}, arm: '', msg: '', undo: null };
export const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
export const countNew = (rows, fairs) => toLook(board(rows.filter((c) => c.state === 'new'), today(), fairs));

function when(x, t) {
  if (x.due && x.due >= t) { const n = daysTo(x.due, t); return `締切 ${md(x.due)}<b class="cdn${n <= 14 ? ' al' : ''}">${n ? `あと${n}日` : '今日まで'}</b>`; }
  if (x.due) return `締切 ${md(x.due)}`; if (x.fair?.start) return `会期 ${md(x.fair.start)}から`; return x.posted ? `${md(x.posted)}に掲載` : '';
}
export function card(x, t, { pref = '' } = {}) {
  const ids = esc(x.ids.join(' ')), fair = x.kind === '展示会', url = /^https?:\/\//.test(x.link || '') ? `<a class="btn" href="${esc(x.link)}" target="_blank" rel="noopener">${fair ? '募集のページ' : '公募ページ'}</a>` : '';
  return `<li class="cd"><div><p class="cdt">${esc(x.name)}</p><p class="cds">${[when(x, t), `<span class="tag">${esc(x.kind)}</span>`, x.fit === 2 ? '<span class="tag fit3">海外展開に合いそう</span>' : x.fit === 0 ? '<span class="tag">関係がうすそう</span>' : '', x.fair ? '<span class="tag">海外展示会に登録済み</span>' : '', esc([x.source.replace(/（.*$/, ''), pref].filter(Boolean).join('・')), x.why ? esc(x.why) : '', x.ids.length > 1 ? `同じお知らせ ${x.ids.length}件` : ''].filter(Boolean).join('　')}</p></div>
    <div class="row">${url}${fair ? (x.fair ? `<button type="button" class="btn" data-cdfair="${esc(x.fair.name)}">会期を見る</button>` : '') + `<button type="button" class="btn" data-cds="adopted" data-ids="${ids}">残しておく</button>` : `<button type="button" class="btn" data-adopt="${esc(x.ids[0])}">採用して追加</button>`}<button type="button" class="btn ghost" data-cds="ignored" data-ids="${ids}">対象外</button></div></li>`;
}
export function html(b, t, { open = {}, arm = '', pref = () => '' } = {}) {
  const list = (l) => `<ul class="cdl">${l.map((x) => card(x, t, { pref: x.pref && x.pref !== '00' ? pref(x.pref) : '' })).join('')}</ul>`; const n = toLook(b);
  const top = ['now', 'ask', 'fair'].filter((g) => b[g].length).map((g) => `<section><h3 class="cdh">${G[g][0]}<span>${b[g].length}件</span></h3><p class="note">${G[g][1]}</p>${list(b[g])}</section>`).join('');
  const rest = ['likely', 'over'].filter((g) => b[g].length).map((g) => { const ids = b[g].flatMap((x) => x.ids); return `<section class="cdx"><h3 class="cdh">${G[g][0]}<span>${b[g].length}件</span></h3><p class="note">${G[g][1]}</p><div class="row"><button type="button" class="btn${arm === g ? ' primary' : ''}" data-cdall="${g}">${arm === g ? `もう一度押すと、${ids.length}件を対象外にする` : `${b[g].length}件をまとめて対象外にする`}</button><button type="button" class="btn ghost" data-cdopen="${g}" aria-expanded="${!!open[g]}">${open[g] ? '一覧をたたむ' : '一覧を見る'}</button></div>${open[g] ? list(b[g]) : ''}</section>`; }).join('');
  return `${n ? `<p class="cdsum">見る必要があるのは <b>${n}件</b>。${b.likely.length + b.over.length ? `ほかの${b.likely.length + b.over.length}件は、締切済みか、その可能性がある。` : ''}</p>` : '<p class="cdsum">見る必要のある候補は無い。</p>'}${top}${rest}`;
}
/** ctx：rows・fairs・state（いまの区分）・pref(番号)・save(ids, state)・repaint()・openFair(名前) */
export function show(el, ctx) {
  I.ctx = ctx; const t = today(); const rows = ctx.rows();
  const msg = I.msg ? `<p class="csnote" role="status">${esc(I.msg)}${I.undo ? ' <button type="button" class="btn sm" data-cdundo>もとに戻す</button>' : ''}</p>` : '';
  if (ctx.state === 'new') el.innerHTML = msg + (rows.some((c) => c.state === 'new') ? html(board(rows.filter((c) => c.state === 'new'), t, ctx.fairs()), t, { ...I, pref: ctx.pref }) : '<div class="empty">未確認の候補はない。</div>');
  else { const l = rows.filter((c) => c.state === ctx.state); el.innerHTML = msg + (l.length ? `<ul class="cdl">${l.map((c) => { const p = parse(c); return `<li class="cd"><div><p class="cdt">${esc(p.name)}</p><p class="cds">${esc(p.due ? `締切 ${md(p.due)}` : p.posted ? `${md(p.posted)}に掲載` : '')}　${esc((c.source_label || '').replace(/（.*$/, ''))}</p></div><div class="row">${/^https?:\/\//.test(c.link || '') ? `<a class="btn" href="${esc(c.link)}" target="_blank" rel="noopener">公募ページ</a>` : ''}<button type="button" class="btn ghost" data-cds="new" data-ids="${esc(c.id)}">未確認にもどす</button></div></li>`; }).join('')}</ul>` : '<div class="empty">この区分の候補はない。</div>'); }
  if (el.dataset.on) return; el.dataset.on = '1';
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return; const c = I.ctx; const d = b.dataset;
    const put = async (ids, state, text, undo = true) => { b.disabled = true; try { await c.save(ids, state); I.undo = undo ? ids : null; I.msg = text; } catch (err) { I.undo = null; I.msg = `更新できなかった：${err.message || ''}`; } I.arm = ''; c.repaint(); };
    if (d.cdopen) { I.open[d.cdopen] = !I.open[d.cdopen]; I.arm = ''; c.repaint(); }
    else if (d.cdall) { if (I.arm !== d.cdall) { I.arm = d.cdall; c.repaint(); el.querySelector(`[data-cdall="${d.cdall}"]`)?.focus(); return; } const ids = board(c.rows().filter((x) => x.state === 'new'), today(), c.fairs())[d.cdall].flatMap((x) => x.ids); await put(ids, 'ignored', `「${G[d.cdall][0]}」の ${ids.length}件を対象外にした。`); el.scrollIntoView({ block: 'start' }); }
    else if (d.cds) await put(d.ids.split(' '), d.cds, d.cds === 'ignored' ? '対象外にした。' : d.cds === 'adopted' ? '「採用」に残した。' : '未確認にもどした。', d.cds !== 'new');
    else if ('cdundo' in d) await put(I.undo, 'new', '未確認にもどした。', false);
    else if (d.cdfair) c.openFair(d.cdfair);
  });
}
