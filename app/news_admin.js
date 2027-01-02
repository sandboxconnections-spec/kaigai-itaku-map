// 海外ニュース（v57・運営だけ）：月2回の下調べを貼って入れる → 出典を開いて確かめる → 報告書・概況報告・海外まるごと新聞で使う
import { esc } from './news_core.js';
import { FIELDS, lack, old, parse, SAMPLE_TEXT, sortNew, STAGES, STATUSES, TOPICS } from './news_stock.js';
import { addNews, editNews, loadNews } from './news_store.js';
const $ = (s, r = document) => r.querySelector(s), today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), jd = (d) => { const [y, m, n] = String(d).slice(0, 10).split('-').map(Number); return `${y}年${m}月${n}日`; };
const W = { ctx: null, wired: false, list: null, country: '', topic: '', q: '', status: '未確認', edit: '', text: '', msg: '', err: false, more: 30 };
const say = (t, err = false) => { W.msg = t; W.err = err; const m = $('#wnMsg'); if (m) { m.textContent = t; m.classList.toggle('err', err); } };
const sel = (k, list, v) => `<select data-wnk="${k}">${list.map((x) => `<option${x === v ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
const inp = (k, label, v, o = {}) => `<label class="nwf">${label}${o.rows ? `<textarea data-wnk="${k}" rows="${o.rows}" maxlength="${o.max}">${esc(v || '')}</textarea>` : `<input data-wnk="${k}" type="${o.type || 'text'}" maxlength="${o.max || 120}" value="${esc(v || '')}">`}</label>`;
const form = (x = {}) => `<form class="wnform nwform" data-wnform="${esc(x.id || 'new')}"><div class="wn3">${inp('country', '国', x.country, { max: 30 })}<label class="nwf">分野${sel('topic', TOPICS, x.topic || 'ほか')}</label>${inp('happened_on', '発表・報道の日', x.happened_on, { type: 'date' })}<label class="nwf">決まったことか${sel('stage', STAGES, x.stage || '検討中')}</label></div>
  ${inp('title', '見出し', x.title)}${inp('body', '要点（2〜3文。記事の文を写さず、自分の言葉で）', x.body, { rows: 4, max: 600 })}${inp('effect', '日本の企業への影響（当社の見立て）', x.effect, { rows: 2, max: 300 })}${inp('source_name', '出典の名前', x.source_name, { max: 80 })}${inp('source_url', '出典のリンク（https）', x.source_url, { max: 600 })}
  <div class="nwsave"><button type="submit" class="btn primary">保存する</button><button type="button" class="btn ghost" data-wn="cancel">やめる</button></div></form>`;
function card(x) {
  if (W.edit === x.id) return `<article class="wncard">${form(x)}</article>`; const o = old(x, today());
  return `<article class="wncard" data-wnid="${esc(x.id)}"><p class="wntag"><b>${esc(x.country)}</b><span>${esc(x.topic)}</span><span class="${x.stage === '決まったこと' ? '' : 'y'}">${esc(x.stage)}</span><span>${esc(jd(x.happened_on))}</span>${x.status === '確認済み' ? '' : `<span class="y">${esc(x.status)}</span>`}</p>
    <h3>${esc(x.title)}</h3><p>${esc(x.body)}</p>${x.effect ? `<p class="wnef"><b>企業への影響</b>${esc(x.effect)}</p>` : ''}<p class="note">出典：<a href="${esc(x.source_url)}" target="_blank" rel="noopener noreferrer">${esc(x.source_name)}</a></p>${o ? '<p class="note err">「検討中」「見込み」のまま90日たった。今どうなったかを確かめて直すまで、報告の下書きには自動で入らない。</p>' : ''}
    <div class="row">${x.status === '確認済み' ? '' : '<button type="button" class="btn sm primary" data-wn="ok">出典を見た。確認済みにする</button>'}<button type="button" class="btn sm" data-wn="edit">直す</button>${x.status === '使わない' ? '' : '<button type="button" class="btn sm ghost" data-wn="drop">使わない</button>'}</div></article>`;
}
function preview() {
  const l = parse(W.text); if (!W.text.trim()) return ''; if (!l.length) return '<p class="note err">「国：」から始まる行が見つからない。「取り込み用」の部分を貼る。</p>'; const r = sortNew(l, W.list, today());
  return `<p class="nwsum"><b>入れる ${r.ok.length}件</b>　もう入っている ${r.dup.length}件　直さないと入らない ${r.ng.length}件</p>${r.ok.length ? `<ul>${r.ok.map((x) => `<li>${esc(x.country)}：${esc(x.title)}（${esc(x.stage)}）</li>`).join('')}</ul>` : ''}${r.ng.length ? `<ul class="wnng">${r.ng.map((x) => `<li>${esc(x.country || '国がない')}：${esc(x.title || '見出しがない')}<small>${esc(x.why)}</small></li>`).join('')}</ul>` : ''}<button type="button" class="btn primary" data-wn="import"${r.ok.length ? '' : ' disabled'}>${r.ok.length}件を入れる（未確認として）</button>`;
}
function render() {
  const r = $('#wnRoot'); if (!r) return; if (!W.list) { r.innerHTML = '<p class="empty">データベースの更新（v57）がまだ流れていない。</p>'; return; }
  const hit = (x) => (!W.country || x.country === W.country) && (!W.topic || x.topic === W.topic) && W.q.normalize('NFKC').toLowerCase().split(/\s+/).filter(Boolean).every((w) => [x.title, x.body, x.effect, x.source_name].join(' ').normalize('NFKC').toLowerCase().includes(w)), n = (s) => W.list.filter((x) => x.status === s && hit(x)).length, cs = [...new Set(['タイ', 'インド', 'ベトナム', ...W.list.map((x) => x.country)])], l = W.list.filter((x) => x.status === W.status && hit(x)).sort((a, b) => String(b.happened_on).localeCompare(String(a.happened_on)));
  r.innerHTML = `<p class="note${W.err ? ' err' : ''}" id="wnMsg" role="status">${esc(W.msg)}</p>
    <details class="wnin"${W.text ? ' open' : ''}><summary>調べたことを、まとめて入れる</summary><p class="note">月2回の下調べは、次の朝までに自動で入る（未確認として）。入っていないときや、ほかで調べたものは、「取り込み用」の形でここに貼る。もう入っているものは、二重に入らない。</p><label class="nwf">貼るところ<textarea id="wnText" rows="6" placeholder="${esc(SAMPLE_TEXT)}">${esc(W.text)}</textarea></label><div id="wnPrev">${preview()}</div></details>
    <div class="nwhead"><button type="button" class="btn sm" data-wn="new">1件ずつ入れる</button><label>国 <select id="wnCountry"><option value="">すべて</option>${cs.map((c) => `<option${c === W.country ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label><label>分野 <select id="wnTopic"><option value="">すべて</option>${TOPICS.map((c) => `<option${c === W.topic ? ' selected' : ''}>${c}</option>`).join('')}</select></label><label>言葉 <input id="wnQ" type="search" maxlength="60" value="${esc(W.q)}" placeholder="例：ラベル 関税"></label></div>${W.edit === 'new' ? `<article class="wncard">${form()}</article>` : ''}
    <div class="nwtabs">${STATUSES.map((s) => `<button type="button" class="btn sm" data-wn="status" data-v="${s}" aria-pressed="${s === W.status}">${s}（${n(s)}）</button>`).join('')}</div>
    ${W.status === '確認済み' ? '<p class="note">ここにあるニュースを、調査報告書の「最近の動き」・概況報告・海外まるごと新聞で選べる。</p>' : W.status === '未確認' ? '<p class="note">出典を開いて、日付と数字が合っているかを確かめる。確認済みにするまで、報告書と新聞には使えない。</p>' : ''}
    ${l.length ? l.slice(0, W.more).map(card).join('') : `<p class="empty">${W.status}のニュースはない。</p>`}${l.length > W.more ? '<button type="button" class="btn" data-wn="more">もっと見る</button>' : ''}`;
}
const byId = (b) => W.list.find((x) => x.id === b.closest('[data-wnid]')?.dataset.wnid);
const reload = async (m) => { W.list = await loadNews(W.ctx); W.msg = m; W.err = false; render(); };
const ACT = {
  status: async (b) => { W.status = b.dataset.v; W.more = 30; W.msg = ''; W.edit = ''; render(); }, more: async () => { W.more += 30; render(); }, new: async () => { W.edit = 'new'; render(); $('[data-wnform] [data-wnk]')?.focus(); }, cancel: async () => { W.edit = ''; render(); }, edit: async (b) => { W.edit = byId(b).id; render(); },
  import: async () => { const r = sortNew(parse(W.text), W.list, today()); const n = await addNews(W.ctx, r.ok); W.text = ''; W.status = '未確認'; await reload(`${n}件を入れた。出典を見て、確認済みにする。`); },
  ok: async (b) => { const x = byId(b); await editNews(W.ctx, x, { status: '確認済み' }); W.msg = `「${x.title}」を確認済みにした。`; W.err = false; render(); }, drop: async (b) => { const x = byId(b); await editNews(W.ctx, x, { status: '使わない' }); W.msg = `「${x.title}」を「使わない」に移した。`; W.err = false; render(); },
};
function wire() {
  const r = $('#wnRoot'); let t = 0;
  r.addEventListener('click', async (e) => { const b = e.target.closest('[data-wn]'); if (!b || b.disabled) return; b.disabled = true; try { await ACT[b.dataset.wn](b); } catch (err) { say(`できなかった：${err.message || ''}`, true); } finally { if (b.isConnected) b.disabled = false; } });
  r.addEventListener('input', (e) => { if (e.target.id !== 'wnText') return; W.text = e.target.value; clearTimeout(t); t = setTimeout(() => { $('#wnPrev').innerHTML = preview(); }, 250); });
  r.addEventListener('change', (e) => { const k = { wnCountry: 'country', wnTopic: 'topic', wnQ: 'q' }[e.target.id]; if (k) { W[k] = e.target.value.trim(); W.more = 30; render(); } });
  r.addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target, b = $('[type=submit]', f); const doc = Object.fromEntries(FIELDS.map((k) => [k, $(`[data-wnk="${k}"]`, f).value.trim()])); const why = lack(doc, today()); if (why) { say(why + '。', true); $('#wnMsg').scrollIntoView({ block: 'center' }); return; } b.disabled = true;
    try { if (f.dataset.wnform === 'new') { const n = await addNews(W.ctx, [doc]); W.edit = ''; W.status = '未確認'; await reload(n ? '1件を入れた。出典を見て、確認済みにする。' : 'もう入っているニュース。'); } else { const x = W.list.find((y) => y.id === f.dataset.wnform), was = x.status; await editNews(W.ctx, x, doc); W.edit = ''; W.msg = was === '確認済み' && x.status !== '確認済み' ? '保存した。文を直したので「未確認」に戻った。' : '保存した。'; W.err = false; render(); } } catch (err) { say(`保存できなかった：${err.message || ''}`, true); b.disabled = false; }
  });
}
export async function show(ctx) { W.ctx = ctx; if (!W.wired) { W.wired = true; wire(); } if (!W.list) $('#wnRoot').innerHTML = '<p class="note">読み込み中…</p>'; if (W.edit) return; W.list = await loadNews(ctx); W.msg = ''; W.err = false; render(); }
