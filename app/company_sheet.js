// 企業概要の1枚（v45）：4つの見出しに結論を書き、大事な数字を大きく、表と棒グラフで見せる。画面と A3 の紙で同じもの
// 上の2つ（事業・強み）は企業のホームページから AI が下書きし、人が確かめる。下の2つ（調査・次の一手）は社内ツールの記録から出す
// 計算と組み立てだけ（読み書きは projects.js）。試験：supabase/checks/company_sheet_check.mjs
import { hasContact } from './contacts.js';
import { esc } from './worldmap.js';
import { daysTo, dw } from './meets.js';

const KIND = { インタビュー: '聞き取り', 打ち合わせ: '商談' };
const num = (n) => Number(n).toLocaleString('ja-JP');
const s = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const http = (u) => /^https?:\/\/.+/.test(u || '');

/** DB に入る形にそろえる（決まった項目だけ・長さ・個数）。AI の返事も、人の入力も、ここを通す */
export function cleanProfile(b = {}) {
  const o = {}; for (const k of ['business', 'lead', 'strength', 'place', 'founded', 'staff']) { const v = s(b[k], 80); if (v) o[k] = v; }
  const p = (b.points || []).map((x) => s(x, 80)).filter(Boolean).slice(0, 4); if (p.length) o.points = p;
  const g = (b.goods || []).map((x) => ({ name: s(x?.name, 40), n: Number.isFinite(x?.n) && x.n > 0 && x.n < 100000 ? Math.round(x.n) : null })).filter((x) => x.name).slice(0, 5); if (g.length) o.goods = g;
  const r = (b.rows || []).map((x) => ({ item: s(x?.item, 20), text: s(x?.text, 160), src: http(x?.src) && x.src.length <= 300 ? x.src : '' })).filter((x) => x.item && x.text).slice(0, 6); if (r.length) o.rows = r;
  return o;
}
export const profileEmpty = (b) => !b || !Object.keys(b).length;
/** 編集の欄の文 → 中身。表の出典は、同じ項目のものを引き継ぐ（内容を書きかえたら出典は外す） */
export function fromForm(f, old = {}) {
  const lines = (t) => String(t || '').split('\n').map((x) => x.replace(/^[\s・\-*]+/, '').trim()).filter(Boolean); const cut = (l) => { const m = l.match(/^([^：:]+)[：:]\s*(.*)$/); return m ? [m[1].trim(), m[2].trim()] : [l, '']; };
  return cleanProfile({ ...f, points: lines(f.points), goods: lines(f.goods).map((l) => { const [name, n] = cut(l); const d = n.replace(/[,，]/g, '').match(/\d+/); return { name, n: d ? +d[0] : null }; }),
    rows: lines(f.rows).map((l) => { const [item, text] = cut(l); return { item, text, src: (old.rows || []).find((x) => x.item === item && x.text === text)?.src || '' }; }) });
}
/* AI の下書きは、空いている欄だけに入れる。もう書いてある欄は変えず、ちがう案として見せて、人が選ぶ */
export const PF_NAME = { business: '事業', lead: 'いちばん伝えたいこと', strength: '強み', place: '所在地', founded: '設立', staff: '従業員', points: '特徴', goods: '主な商品', rows: '強みの表' };
const LISTS = { points: 4, goods: 5, rows: 6 }, plain = (x) => String(x ?? '').replace(/[\s・、。，,（）()「」]/g, ''), keyOf = (k, x) => plain(k === 'points' ? x : k === 'goods' ? x.name : x.text);
const nums = (t) => (String(t ?? '').normalize('NFKC').replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(\.\d+)?/g) || []);
const pairs = (t) => { const x = plain(String(t ?? '').normalize('NFKC')); return new Set([...x].slice(1).map((c, i) => [...x][i] + c)); };
/** 言い方がちがうだけで、新しいことが無い案か。数字が増えている・変わっているときは、ちがう案として見せる */
export function sameMeaning(k, now, ai) {
  const n = nums(now), m = nums(ai); if (m.some((x) => !n.includes(x))) return false;
  if (k === 'founded' || k === 'staff') return m.length ? !['創業', '開業', '連結', 'グループ'].some((w) => ai.includes(w) && !now.includes(w)) : plain(now) === plain(ai);
  const a = pairs(now), b = pairs(ai); if (!a.size || !b.size) return plain(now) === plain(ai); const c = [...b].filter((x) => a.has(x)).length; return (2 * c) / (a.size + b.size) >= 0.6;
}
export function mergeDraft(now, ai) {
  const a = cleanProfile(now), b = cleanProfile(ai), body = { ...a }, filled = [], alt = [], none = []; let same = 0;
  for (const k of Object.keys(PF_NAME)) {
    if (!b[k]) { if (!a[k]) none.push(k); continue; } if (!a[k]) { body[k] = b[k]; filled.push(k); continue; }
    if (!LISTS[k]) { if (sameMeaning(k, a[k], b[k])) same++; else alt.push({ k, v: b[k] }); continue; }
    const have = a[k].map((x) => keyOf(k, x)); const v = b[k].filter((x) => { const t = keyOf(k, x); return !have.some((h) => h.includes(t) || sameMeaning(k, h, t)) && !(k === 'rows' && a.founded && t.length <= 18 && /設立|創業/.test(t) && nums(t)[0] === nums(a.founded)[0]); }); if (v.length) alt.push({ k, v }); else same++;
  }
  return { body: cleanProfile(body), filled, alt, none, same };
}
/** 案を1つ入れる。文の欄は入れかえ、並びの欄は後ろに足す（いっぱいなら入る分だけ。残りを返す） */
export function applyAlt(now, { k, v }) { const a = cleanProfile(now); if (!LISTS[k]) return { body: cleanProfile({ ...a, [k]: v }), left: null }; const old = a[k] || [], room = Math.max(0, LISTS[k] - old.length); return { body: cleanProfile({ ...a, [k]: [...old, ...v.slice(0, room)] }), left: v.length > room ? { k, v: v.slice(room) } : null }; }
const altText = ({ k, v }) => (!LISTS[k] ? v : v.map((x) => (k === 'points' ? x : k === 'goods' ? `${x.name}${x.n ? `：${x.n}` : ''}` : `${x.item}：${x.text}`)).join('／'));
export function draftNote({ filled, alt, none, same = 0 }, pages, missed) {
  const names = (l) => l.map((k) => PF_NAME[k]).join('・');
  return [`${pages}ページを読んだ。${filled.length ? `空いていた欄（${names(filled)}）に入れた。` : '空いていた欄に入れるものは無かった。'}`, alt.length ? '書いてある欄は変えていない。ちがう案は下に出した。' : same && '書いてある欄は、読んだページの内容とほとんど同じだった。', none.length && `見つからなかったもの：${names(none)}。`, missed && '別のサイトのページは読めなかった。', 'まだ保存していない。元のページと見くらべてから保存する。'].filter(Boolean).join('');
}
export const toForm = (b = {}) => ({ ...b, points: (b.points || []).join('\n'), goods: (b.goods || []).map((x) => (x.n ? `${x.name}：${x.n}` : x.name)).join('\n'), rows: (b.rows || []).map((x) => `${x.item}：${x.text}`).join('\n') });

/** 調査の進み具合を種類ごとにまとめる。plan：{ kind, goal, done } */
export function kindBars(plan) {
  const m = new Map(); for (const x of plan) { if (!(x.goal > 0)) continue; const k = KIND[x.kind] || x.kind; const v = m.get(k) || { k, done: 0, goal: 0 }; v.done += Math.min(x.done, x.goal); v.goal += x.goal; m.set(k, v); }
  return [...m.values()];
}
/** 「調査」の見出し（結論）。finished：納品まで終わった調査 */
export function studyHead({ bars, finished, step, late }) {
  const left = bars.filter((x) => x.done < x.goal); const word = left.map((x) => x.k).slice(0, 2).join('と');
  if (finished) return '納品まで終わった'; if (!bars.length) return step <= 1 ? 'これから計画を立てる' : '計画がまだ無い';
  if (!left.length) return '目標の件数に届いた'; if (!bars.some((x) => x.done)) return 'これから始まる'; return late ? `${word}が遅れている` : `残りは${word}`;
}
/** 「次の一手」の見出し（結論）。いちばん急ぐもの1つ */
export function nextHead({ finished, late = [], lack = [], final, next, today }) {
  if (late.length) return '期限を過ぎた約束を片づける'; if (finished) return '調査のあとの動きを決める'; if (lack.length) return `${lack.slice(0, 2).join('と')}を決めてもらう`;
  if (!next) return '打ち合わせの日を決める'; if (!final) return '最終報告会の日を決める'; return daysTo(next, today) <= 7 ? '議題を送る' : '次の打ち合わせに備える';
}
const bar = (l, n, g, c, v) => `<div class="csb ${c}"><span>${esc(l)}</span><i style="--w:${g ? Math.round((n / g) * 100) : 0}%"></i><b>${v}</b></div>`;
const st = (x) => (!x ? '<span class="cst no">概要はまだない</span>' : x.status === '確認済み' ? '<span class="cst ok">確認済み</span>' : '<span class="cst dr">下書き・未確認</span>');
/** 見込み客（契約まで）の「次の一手」の見出し */
export function leadHead({ late, lack = [], action }) { return late ? '期限を過ぎた約束を片づける' : lack.length ? `${lack.slice(0, 2).join('と')}を聞く` : action ? '約束したことを進める' : '次にやることを決める'; }
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
/** 表の出典の名前：企業のホームページなら「ホームページ」、ほかのサイトならそのサイトの名前（長いときは後ろだけ） */
export function srcName(src, home) {
  const h = host(src), o = host(home); if (!h) return '人が入れた'; if (!o || h === o || h.endsWith('.' + o) || o.endsWith('.' + h)) return 'ホームページ';
  let p = h.split('.'); while (p.join('.').length > 20 && p.length > 2) p = p.slice(1); return p.join('.');
}

/**
 * 1枚。d：{ name, prof（company_profiles の行か null）, pref, country, stepLabel, photos:[{url,caption}], study:{ bars, finished, step, late }, meet:{ next, tm, final, late:[約束], open, lack:[項目名] }, today }
 */
export function sheetHtml(d) {
  const b = d.prof?.body || {}; const { bars } = d.study; const done = bars.reduce((a, x) => a + x.done, 0), goal = bars.reduce((a, x) => a + x.goal, 0); const max = Math.max(1, ...(b.goods || []).map((x) => x.n || 0));
  const big = (t) => esc(t).replace(/(\d[\d,.]*)/, '<em>$1</em>'); const left = bars.filter((x) => x.done < x.goal).sort((x, y) => (y.goal - y.done) - (x.goal - x.done))[0];
  const none = (t) => `<p class="csn">${t}</p>`; const m = d.meet;
  const l = d.lead; const kv = (rows) => `<table><tbody>${rows.filter((x) => x[1]).map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</tbody></table>`;
  const base = [['所在地', b.place || d.pref], ['設立', b.founded], ['従業員', b.staff], [l ? '商談' : '調査', [d.country, d.stepLabel].filter(Boolean).join('・')]].filter((x) => x[1]);
  return `<article class="cs"><header><h2>${esc(d.name)}　企業概要</h2>${st(d.prof)}</header><p class="csbase">${base.map(([k, v]) => `<b><span>${k}</span>${esc(v)}</b>`).join('')}</p><div class="cs4">
    <section><h3>事業${b.business ? `：${esc(b.business)}` : ''}</h3>${b.lead || b.points || b.goods ? `<div class="csduo"><div>${b.lead ? `<p class="csk">${big(b.lead)}</p>` : ''}${b.points ? `<ul>${b.points.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>${b.goods ? `<div><small>${b.goods.some((x) => x.n) ? '商品の種類の数' : '主な商品'}</small>${b.goods.some((x) => x.n) ? b.goods.map((x) => bar(x.name, x.n || 0, max, x.n === max ? 'hi' : '', x.n ? `${num(x.n)}種` : '—')).join('') : `<ul>${b.goods.map((x) => `<li>${esc(x.name)}</li>`).join('')}</ul>`}</div>` : ''}</div>` : none('まだ書かれていない')}${d.photos?.length ? `<div class="csph">${d.photos.slice(0, 3).map((x) => `<img src="${esc(x.url)}" alt="${esc(x.caption || '企業の写真')}">`).join('')}</div>` : ''}</section>
    <section><h3>強み${b.strength ? `：${esc(b.strength)}` : ''}</h3>${b.rows ? `<table><thead><tr><th>項目</th><th>内容</th><th>出典</th></tr></thead><tbody>${b.rows.map((x) => `<tr><th>${esc(x.item)}</th><td>${esc(x.text)}</td><td>${x.src ? `<a href="${esc(x.src)}" target="_blank" rel="noopener" title="${esc(host(x.src))}">${esc(srcName(x.src, d.prof?.source_url)).replaceAll('.', '<wbr>.')}</a>` : '人が入れた'}</td></tr>`).join('')}</tbody></table>` : none('まだ書かれていない')}</section>
    ${l ? `<section><h3>商談：${esc(l.stage)}</h3>${kv([['考えている国', esc(d.country || '未定')], ['対象の商品', esc(l.product || '未定')], ['プラン', esc(l.plan || '')], ['営業の窓口', esc(l.org || '')], ['紹介元', esc(l.referral || '')]])}</section>
    <section><h3>次の一手：${esc(leadHead(l))}</h3>${kv([['次にやること', l.action ? esc(l.action) : '<b class="al">決まっていない</b>'], ['期限', l.date ? (l.late ? `<b class="al">${dw(l.date)}（過ぎた）</b>` : dw(l.date)) : '決まっていない'], ['まだ聞いていないこと', l.lack.length ? esc(l.lack.join('・')) : l.intake ? 'そろっている' : '']])}</section>` : `<section><h3>調査：${esc(studyHead(d.study))}</h3>${bars.length ? `<div class="csduo"><div><p class="csk">記録<em>${num(done)}</em>／${num(goal)}件</p>${left && !d.study.finished ? `<div class="csdn"></div><p class="csk">${esc(left.k)}が、あと<em class="${d.study.late ? 'al' : ''}">${num(left.goal - left.done)}</em>件</p>` : ''}</div><div><small>記録／目標</small>${bars.map((x) => bar(x.k, x.done, x.goal, x.done >= x.goal ? 'hi' : d.study.late ? 'ng' : '', `${num(x.done)}／${num(x.goal)}`)).join('')}</div></div>` : none('調査計画を立てると、進み具合が出る')}</section>
    <section><h3>次の一手：${esc(nextHead({ ...m, finished: d.study.finished, today: d.today }))}</h3>${m.next ? `<p class="csk">次の打ち合わせまで<em>${daysTo(m.next, d.today)}</em>日</p>` : ''}<table><tbody>
      <tr><th>打ち合わせ</th><td>${m.next ? `${dw(m.next)}${m.tm ? ` ${esc(m.tm)}` : ''}` : d.study.finished ? '—' : '<b class="al">日が未定</b>'}</td></tr>${d.study.finished ? '' : `<tr><th>決めること</th><td>${m.lack.length ? esc(m.lack.join('・')) : '受け入れシートはそろっている'}</td></tr>`}
      <tr><th>前の約束</th><td>${m.late.length ? `<b class="al">${esc(m.late[0].what)}（期限切れ）</b>${m.late.length > 1 ? `ほか${m.late.length - 1}件` : ''}` : m.open ? `進んでいる ${m.open}件` : '残っていない'}</td></tr><tr><th>最終報告会</th><td>${m.final ? dw(m.final) : d.study.finished ? '—' : '<b class="al">日が未定</b>'}</td></tr></tbody></table></section>`}
    </div><footer><span>出典：${d.prof?.source_url ? `${esc(host(d.prof.source_url))}${d.prof.fetched_on ? `（${esc(d.prof.fetched_on.replaceAll('-', '/'))} 取得）` : ''}・` : ''}${[...new Set((b.rows || []).map((x) => srcName(x.src, d.prof?.source_url)))].filter((x) => x !== 'ホームページ' && x !== '人が入れた').map((x) => `${esc(x)}・`).join('')}社内ツールの${l ? '商談' : '調査'}の記録（${esc(d.today.replaceAll('-', '/'))} 時点）</span><span>まるごと海外事業部</span></footer></article>`;
}
/** ホームの企業カード */
export function homeCard(x) {
  const b = x.prof?.body || {}; const tag = [x.next ? `<span class="tag">次の打ち合わせ ${dw(x.next)}</span>` : '', x.late ? `<span class="tag ng">期限切れの約束 ${x.late}件</span>` : '', x.noFinal ? '<span class="tag">報告会の日が未定</span>' : ''].join('');
  return `<article class="hco"><h3>${esc(x.name)}</h3>${st(x.prof)}${b.lead ? `<p class="csk">${esc(b.lead).replace(/(\d[\d,.]*)/, '<em>$1</em>')}</p>` : ''}${b.business ? `<p>${esc([b.business, b.strength].filter(Boolean).join('。'))}</p>` : ''}<p class="hcs">${esc([b.place || x.pref, b.staff && `従業員${b.staff}`, x.study].filter(Boolean).join('｜'))}</p>${tag ? `<p class="tags">${tag}</p>` : ''}<button type="button" class="btn" data-hco="${esc(x.pid)}">${x.prof || !x.canEdit ? '詳しく見る' : '開いて概要を作る'}</button></article>`;
}
/** 概要の編集。note：AI の下書きを入れたときの知らせ */
export function profileForm(d, { url = '', extra = '', alt = [], note = '', busy = false, msg = '' } = {}) {
  const f = toForm(d); const i = (k, l, ph, max = 80) => `<label class="f">${l}<input data-pf="${k}" maxlength="${max}" value="${esc(f[k] || '')}" placeholder="${esc(ph)}"></label>`; const a = (k, l, ph, r) => `<label class="f">${l}<textarea data-pf="${k}" rows="${r}" maxlength="1200" placeholder="${esc(ph)}">${esc(f[k] || '')}</textarea></label>`;
  return `<div class="csf" id="csForm"><h4>企業概要を書く</h4><div class="csai"><label class="f">企業のホームページ<input type="url" id="csUrl" value="${esc(url)}" placeholder="https://" maxlength="300"></label><label class="f">いっしょに読むページ（無くてもよい）<input type="url" id="csExtra" value="${esc(extra)}" placeholder="県の企業紹介・就活サイトなど" maxlength="300"></label><button type="button" class="btn primary" data-cs="ai"${busy ? ' disabled' : ''}>${busy ? '読んでいる…（1分ほど）' : 'ホームページから下書きを作る'}</button></div>
    ${note ? `<p class="csnote" role="status">${esc(note)}</p>` : '<p class="note">AI がホームページの文を読んで、空いている欄だけを埋める。書いてある欄は変えない。設立や受賞がホームページに無いときは、載っている別のページを足す。</p>'}${alt.length ? `<div class="csalt"><h5>AI の案（まだ入れていない）</h5><ul>${alt.map((x, n) => `<li><b>${PF_NAME[x.k]}</b><span>${esc(altText(x))}</span><button type="button" class="btn" data-csalt="${n}"${busy ? ' disabled' : ''}>${LISTS[x.k] ? '後ろに足す' : 'この案にする'}</button></li>`).join('')}</ul></div>` : ''}
    <div class="csg">${i('business', '事業（見出しになる）', '例：レトルト食品の製造・販売')}${i('lead', 'いちばん伝えたいこと', '例：主力はカレー8種')}${i('strength', '強み（見出しになる）', '例：小麦を使わない専用の製造ライン')}${i('place', '所在地', '例：石川県七尾市')}${i('founded', '設立', '例：1975年')}${i('staff', '従業員', '例：60名')}</div>
    <div class="csg">${a('points', '特徴（1行に1つ・4つまで）', '自社ブランドの商品\n他社ブランドの受託製造', 4)}${a('goods', '主な商品（1行に1つ。数が分かれば「カレー：8」）', 'カレー：8\n業務用スープ：3', 4)}</div>${a('rows', '強みの表（1行に1つ「項目：内容」・6つまで）', '品質：小麦を使わない専用ライン\n販路：百貨店・スーパー・自社の通販', 5)}
    <p class="note">氏名・電話・メールは書かない。</p><p class="cmmsg" role="alert"${msg ? '' : ' hidden'}>${esc(msg)}</p><div class="row"><button type="button" class="btn primary" data-cs="save"${busy ? ' disabled' : ''}>保存する</button><button type="button" class="btn ghost" data-cs="close">やめる</button></div></div>`;
}
export const readForm = (el) => Object.fromEntries([...el.querySelectorAll('[data-pf]')].map((x) => [x.dataset.pf, x.value]));
export function checkProfile(body, url) { if (profileEmpty(body)) return '1つは書く'; if (hasContact(JSON.stringify({ ...body, rows: (body.rows || []).map((x) => [x.item, x.text]) }))) return '電話番号・メールアドレスらしい文字がある。消してから保存する'; if (url && !http(url)) return 'ホームページは http(s):// で始まるものだけ'; return ''; }

/* ---------- 見た目：画面と紙で同じ。色は style.css の変数（紙は下の決まった色） ---------- */
export const SHEET_CSS = `.cs{background:var(--card);color:var(--ink);border:1.5px solid var(--acc);border-radius:10px;overflow:hidden;container-type:inline-size;text-align:left}
.cs header{background:var(--acc);color:var(--onacc);padding:10px 18px;display:flex;flex-wrap:wrap;gap:4px 16px;align-items:center;justify-content:space-between}.cs header h2{margin:0;font-size:24px;line-height:1.35;color:inherit;overflow-wrap:anywhere}
.cst{border-radius:6px;padding:2px 10px;font-size:15.5px;white-space:nowrap}.cst.dr{background:#f3e6b8;color:#3a3315}.cst.ok{background:var(--tint);color:var(--ink);font-weight:700}.cst.no{background:var(--c0);color:var(--ink)}
.csbase{display:flex;flex-wrap:wrap;gap:4px 26px;padding:10px 18px;margin:0;border-bottom:1.5px solid var(--acc);font-size:16.5px}.csbase span{color:var(--sub);margin-right:.5em;font-weight:500}
.cs4{display:grid;grid-template-columns:minmax(0,1fr)}.cs4>section{padding:14px 18px 16px;border-top:1px solid var(--edge);min-width:0}.cs4>section:first-child{border-top:0}
.cs h3{background:var(--tint);border:1.5px solid var(--acc);border-radius:4px;margin:0 0 12px;padding:5px 12px;font-size:19px;line-height:1.4;display:inline-block;overflow-wrap:anywhere;color:var(--ink)}
.csk{font-size:20px;font-weight:700;line-height:1.35;margin:0 0 8px;text-wrap:balance;overflow-wrap:anywhere}.csk em{font-style:normal;font-size:1.85em;line-height:1;color:var(--acc);margin:0 .06em}.cs .al,.csk em.al{color:var(--mag)}
.csduo{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px 24px;align-items:start}.cs small{color:var(--sub);font-size:15.5px}.cs ul{margin:0;padding-left:1.2em;list-style:disc}.cs li{margin:3px 0}
.csb{display:grid;grid-template-columns:7.2em minmax(0,1fr) auto;gap:8px;align-items:center;margin:7px 0;font-size:16px}.csb span{overflow-wrap:anywhere;line-height:1.35}.csb i{display:block;height:20px;background:var(--c0);position:relative}.csb i::before{content:"";position:absolute;inset:0 auto 0 0;width:var(--w);background:var(--c2)}.csb.hi i::before{background:var(--acc)}.csb.ng i::before{background:var(--mag)}.csb.ng span,.csb.ng b{color:var(--mag)}.csb b{font-variant-numeric:tabular-nums;white-space:nowrap;min-width:3.4em;text-align:right}
.cs table{width:100%;border-collapse:collapse;font-size:16px;line-height:1.5}.cs th,.cs td{border:1px solid var(--edge);padding:7px 10px;text-align:left;vertical-align:top;position:static;background:none;overflow-wrap:anywhere}.cs tbody th{white-space:nowrap;font-weight:700;width:1%}.cs thead th{background:var(--panel)}.cs thead~tbody td:last-child{color:var(--sub);font-size:15px;min-width:7.8em;max-width:9.5em;width:1%}
.csph{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:10px}.csph img{width:100%;height:110px;object-fit:cover;border-radius:6px;display:block}
.csdn{width:0;height:0;border:22px solid transparent;border-top:14px solid var(--edge);border-bottom:0;margin:8px 0 6px 60px}.csn{color:var(--sub);margin:0}
.cs footer{background:var(--panel);padding:8px 18px;font-size:15px;color:var(--sub);display:flex;flex-wrap:wrap;gap:2px 24px;justify-content:space-between}
@container(min-width:760px){.cs4{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.cs4>section:nth-child(2){border-top:0}.cs4>section:nth-child(even){border-left:1px solid var(--edge)}}`;
const SHEET_H = 806;   // A3横（余白10mm）に、幅1180で収まる高さ
/** 内容が多くて1枚をはみ出すときの縮め方 */
export const fitZoom = (h) => (h > SHEET_H + 1 ? Math.floor((1.28 * SHEET_H / h) * 100) / 100 : 1.28);
/** 縮めると字の折り返しが変わって高さが戻ることがあるので、1枚に収まるまで測りなおす */
export function shrinkToFit(e) { let z = fitZoom(e.offsetHeight); e.style.zoom = z; for (let i = 0; i < 8; i++) { const h = e.getBoundingClientRect().height; if (h <= 1.28 * SHEET_H + 2) break; z = Math.max(0.3, Math.floor(z * Math.min(0.98, (1.28 * SHEET_H) / h) * 100) / 100); e.style.zoom = z; } return z; }
/** 紙（A3横）で出す1枚。A4 に縮めても読めるように、字は画面と同じ比率 */
export const sheetDoc = (html, title) => `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><title>${esc(title)}</title><style>@page{size:A3 landscape;margin:10mm}:root{--card:#fff;--ink:#27313a;--sub:#55616b;--acc:#2f6b7e;--onacc:#fff;--tint:#e1ecef;--edge:#c6ced4;--panel:#eceff1;--c0:#e6eaed;--c2:#9cc3cd;--mag:#b23a45}*{box-sizing:border-box;min-width:0}body{margin:0;color:#27313a;font:17px/1.6 "Zen Kaku Gothic New","Hiragino Sans","Yu Gothic","Noto Sans CJK JP",sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}a{color:inherit;text-decoration:none}${SHEET_CSS}.cs{width:1180px;zoom:1.28;break-inside:avoid;display:flex;flex-direction:column;min-height:${SHEET_H}px}.cs4{flex:1;grid-template-rows:auto auto;align-content:stretch}.csph img{height:130px}</style></head><body>${html}</body></html>`;
