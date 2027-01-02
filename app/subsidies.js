// 補助金を探す（v47）：国内自治体案件の「補助金を探す」。Jグランツの公開データと、AI のネット検索で見つけたものを1つの一覧にする
// 決まり：出典を書く・申請の前に公式で確かめる。AI が見つけたものは「確かめる前」と分かるように出す。選ぶのは人
// 計算と組み立ての試験：supabase/checks/subsidies_ui_check.mjs
import { esc } from './worldmap.js';
import { calUrl } from './cal_link.js';

export const THEMES = ['海外の展示会に出る', '海外で売る・輸出する', '越境EC', '商品をつくる・直す', '何社かで共同で取り組む'];
const TOPICS = [['海外・輸出', /海外|輸出|外国|国際|グローバル|越境/], ['展示会', /展示会|見本市|商談/], ['越境EC', /越境|ＥＣ|EC|ネット通販/], ['商品・ブランドづくり', /ブランド|商品開発|新商品|新製品|開発/]];
export const PREFS = '北海道,青森県,岩手県,宮城県,秋田県,山形県,福島県,茨城県,栃木県,群馬県,埼玉県,千葉県,東京都,神奈川県,新潟県,富山県,石川県,福井県,山梨県,長野県,岐阜県,静岡県,愛知県,三重県,滋賀県,京都府,大阪府,兵庫県,奈良県,和歌山県,鳥取県,島根県,岡山県,広島県,山口県,徳島県,香川県,愛媛県,高知県,福岡県,佐賀県,長崎県,熊本県,大分県,宮崎県,鹿児島県,沖縄県'.split(',');
const BLOCK = { 北海道: ['北海道'], 甲信越: ['新潟県', '山梨県', '長野県'], 東海: ['岐阜県', '静岡県', '愛知県', '三重県'], 沖縄: ['沖縄県'], 東北: PREFS.slice(1, 7), 関東: PREFS.slice(7, 14), 北陸: PREFS.slice(14, 18), 中部: PREFS.slice(14, 24), 近畿: PREFS.slice(23, 30), 中国: PREFS.slice(30, 35), 四国: PREFS.slice(35, 39), 九州: PREFS.slice(39) };
const DAY = 86400e3; const dayNo = (s) => Date.parse(`${s}T00:00:00Z`) / DAY;
export const jstToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

const plus = (s, n) => new Date((dayNo(s) + n) * DAY).toISOString().slice(0, 10);
const MOVED = /[「『]([^」』]{3,60})[」』]\s*(?:に|へ)\s*(?:移行|統合|改称|再編|名称変更|名称を変更|変わ)(?![^。]{0,12}予定)/;
/** 別の制度に変わっていれば、新しい名前を返す（AI 検索の印か、1枚のまとめの注意から読む）。変わっていなければ空 */
export function movedTo(x) { if (x.proof?.old) return String(x.proof.old); for (const c of x.sheet?.cautions || []) { const m = MOVED.exec(c); if (m && !x.title.includes(m[1])) return m[1]; } return ''; }
/** 前回の受付。ページで確かめた日付が無ければ、AI の情報の日付（ai＝true） */
export const lastTerm = (x) => ({ from: x.start_on || x.proof?.ai_start || '', to: x.end_on || x.proof?.ai_end || '', ai: (!x.end_on && !!x.proof?.ai_end) || (!x.start_on && !!x.proof?.ai_start) });
/** open＝受付中・soon＝14日以内・yet＝これから・unknown＝締切が分からない・closed＝終わった（来年の目安）・old＝別の制度に変わった、または1年以上前に終わった */
export function phase(x, today) { const { to } = lastTerm(x); if (movedTo(x) || (to && to < plus(today, -400))) return 'old'; if (x.proof?.shut || (to && to < today)) return 'closed'; if (x.start_on && x.start_on > today) return 'yet'; if (!x.end_on) return 'unknown'; return dayNo(x.end_on) - dayNo(today) <= 14 ? 'soon' : 'open'; }
/** どの一覧に出すか：open＝いま申し込める（これからも）・ask＝締切を確かめる・next＝来年の目安 */
export const viewOf = (p) => (p === 'unknown' ? 'ask' : p === 'closed' || p === 'old' ? 'next' : 'open');
export const manyTimes = (x) => /第\s*[0-9０-９]+\s*(回|次)/.test(x.title);
/** 終わった制度の、次の時期の目安：前回と同じ月が次に来るとき。年に何回かある制度と、時期の分からないものは null */
export function nextTime(x, today) { if (phase(x, today) !== 'closed' || manyTimes(x)) return null; const { from, to } = lastTerm(x); const base = from || to; if (!base) return null; let y = +base.slice(0, 4); while (`${y}${base.slice(4)}` < today) y++; return { ym: `${y}-${base.slice(5, 7)}`, kind: from ? '受付が始まる' : '締切' }; }
export const inArea = (x, pref) => !pref || !(x.areas || []).length || x.areas.some((a) => a === '全国' || a === pref || Object.entries(BLOCK).some(([b, l]) => a.endsWith('地方') && a.includes(b) && l.includes(pref)));
export const isLocal = (x, pref) => !!pref && (x.areas || []).includes(pref) && x.areas.length <= 3;
export const topics = (x) => { const t = [x.title, x.purpose, ...(x.kw || [])].join(' '); return TOPICS.filter(([, re]) => re.test(t)).map(([n]) => n); };
export const yen = (n) => (!n ? '' : n >= 1e8 ? `${(n / 1e8).toLocaleString('ja-JP', { maximumFractionDigits: 2 })}億円` : n >= 1e4 ? `${(n / 1e4).toLocaleString('ja-JP', { maximumFractionDigits: 1 })}万円` : `${n.toLocaleString('ja-JP')}円`);
/** 千円・円の書き方を、万円にそろえる（2,000千円 → 200万円）。割り切れないものはそのまま */
export const man = (v) => String(v ?? '').replace(/(?<![億万千百\d０-９,，.])([\d０-９][\d０-９,，]*)\s*(千円|円)/g, (all, n, u) => { const y = Number(n.normalize('NFKC').replace(/,/g, '')) * (u === '千円' ? 1000 : 1); return y < 1e4 || y % 1000 || (y >= 1e8 && y % 1e6) ? all : yen(y); });
const known = (v) => (/^(不明|要確認|記載なし|未記載)/.test(String(v || '').trim()) ? '' : String(v || ''));
const em = (v) => esc(man(v));
/** 並べる順：候補 → その県だけの制度 → 締切が近い順。これからのものはその後ろ。来年の目安は、次の時期が近い順 */
export function pick(rows, { pref = '', topic = '', q = '', view = 'open', today }) {
  const words = q.normalize('NFKC').toLowerCase().split(/\s+/).filter(Boolean); const rank = { soon: 0, open: 0, unknown: 1, yet: 2, closed: 3, old: 4 }; const turn = (x) => (phase(x, today) === 'old' ? '9b' : manyTimes(x) ? '0' : nextTime(x, today)?.ym || '9a');
  return rows.filter((x) => { const p = phase(x, today); if (view === 'pick' ? x.state !== '候補' : view === 'out' ? x.state !== '対象外' : x.state === '対象外' || viewOf(p) !== view) return false; if (!inArea(x, pref) || (topic && !topics(x).includes(topic))) return false; const t = [x.title, x.org, x.purpose, x.employees, ...(x.areas || [])].join(' ').normalize('NFKC').toLowerCase(); return words.every((w) => t.includes(w)); })
    .sort((a, b) => (view === 'next' ? turn(a).localeCompare(turn(b)) : 0) || (b.state === '候補') - (a.state === '候補') || rank[phase(a, today)] - rank[phase(b, today)] || isLocal(b, pref) - isLocal(a, pref) || String(a.end_on || '9').localeCompare(String(b.end_on || '9')) || a.title.localeCompare(b.title, 'ja'));
}
export const needSync = (runs, now = Date.now()) => { const l = runs.filter((r) => r.kind === 'sync').map((r) => Date.parse(r.created_at)); return !l.length || now - Math.max(...l) > DAY; };
export function aiLeft(runs, today, limit = 30) { return Math.max(0, limit - runs.filter((r) => r.kind === 'ai' && new Date(Date.parse(r.created_at) + 9 * 3600e3).toISOString().slice(0, 7) === today.slice(0, 7)).length); }

const md = (s) => { const [y, m, d] = s.split('-').map(Number); return `${y}年${m}月${d}日`; };
const area = (x) => { const a = x.areas || []; return !a.length ? '地域は公式で確かめる' : a.length > 40 ? '全国' : a.length > 4 ? `${a.slice(0, 3).join('・')} ほか${a.length - 3}` : a.join('・'); };
const term = (x) => { const { from, to, ai } = lastTerm(x); const t = from && to ? `${md(from)}〜${from.slice(0, 4) === to.slice(0, 4) ? md(to).slice(5) : md(to)}` : to ? `${md(to)}まで` : from ? `${md(from)}から` : ''; return t && ai ? `${t}・AI の情報` : t; };
const ymJa = (s) => `${s.slice(0, 4)}年${+s.slice(5)}月`;
const nextHead = (x, today) => { const n = nextTime(x, today); return manyTimes(x) ? '受付は終わった・次の回を確かめる' : n ? `次の目安：${ymJa(n.ym)}ごろ${n.kind === '締切' ? 'までに締切' : 'に受付'}` : '受付は終わった・次の時期は要確認'; };
const seek = (x) => { const a = (x.areas || []).length === 1 && x.areas[0] !== '全国' ? `${x.areas[0]} ` : ''; return `https://www.google.com/search?q=${encodeURIComponent(`${a}${movedTo(x)}`)}`; };
function when(x, today) {
  const p = phase(x, today); if (p === 'old') return movedTo(x) ? `いまは「${esc(movedTo(x))}」に変わっている` : `1年以上前に終わった（${md(lastTerm(x).to)}まで）`; if (p === 'closed') return `受付は終わった${lastTerm(x).to ? `（前回は ${term(x)}）` : ''}`; if (p === 'yet') return `受付はこれから（${md(x.start_on)}から${x.end_on ? `${md(x.end_on)}まで` : ''}）`;
  if (p === 'unknown') return x.proof?.ai_end ? `締切は公式で確かめる（AI の情報では ${md(x.proof.ai_end)}）` : '締切は公式で確かめる'; const n = dayNo(x.end_on) - dayNo(today); return `締切 ${md(x.end_on)}（${wd(x.end_on)}）<b class="sbn${p === 'soon' ? ' al' : ''}">${n ? `あと${n}日` : '今日まで'}</b>`;
}
const proofLine = (x) => { const p = x.proof || {}; if (x.source !== 'AI検索') return ''; const ok = [p.name && '制度の名前', p.max && '上限額', p.end && '締切'].filter(Boolean); return `<p class="sbp">${p.opened ? (ok.length ? `元のページで確かめた：${ok.join('・')}` : '元のページに、同じ名前が見つからない') : '元のページを読めなかった（PDF など）'}。${p.official ? '公的な機関・団体のページ' : '<b>公式のページではないかもしれない</b>'}</p>`; };
const wd = (s) => '日月火水木金土'[new Date(`${s}T00:00:00Z`).getUTCDay()];
const hasSheet = (x) => !!x.sheet && Object.keys(x.sheet).some((k) => k !== 'dropped');
const link = (x, cls = 'btn') => (/^https?:\/\//.test(x.url || '') ? `<a class="${cls}" href="${esc(x.url)}" target="_blank" rel="noopener">${x.source === 'AI検索' ? '元のページを見る' : '公式の案内を見る'}</a>` : '');
// 締切を自分のカレンダーに入れる（No.70）。公式の締切があるものだけ（AI が見つけた締切は、確かめるまで入れない）
const calLink = (x, today) => { const u = x.end_on && x.end_on >= today && ['open', 'soon', 'yet'].includes(phase(x, today)) ? calUrl({ title: `【締切】${x.title}`, day: x.end_on, lines: [x.org, x.url, '時刻と申請のしかたは、公式の案内で確かめる'] }) : ''; return u ? `<a class="btn ghost" href="${esc(u)}" target="_blank" rel="noopener">締切をカレンダーに入れる</a>` : ''; };
/** カード：いちばん上に締切と地域、まん中に大きな金額、下に3つの箱（締切・補助率・受付の方法か対象） */
export function card(x, today, { canMark = true, canAsk = true, busy = false, fresh = false } = {}) {
  const p = phase(x, today), h = x.sheet || {}; const rate = known(x.rate) || known(h.tiers?.[0]?.rate); const who = known(x.employees), moved = movedTo(x); const left = p === 'old' ? (moved ? '別の制度に変わった' : '1年以上前に終わった') : p === 'closed' ? nextHead(x, today) : p === 'yet' ? '受付はこれから' : p === 'unknown' ? '締切は公式で確かめる' : dayNo(x.end_on) === dayNo(today) ? '今日が締切' : `締切まで あと${dayNo(x.end_on) - dayNo(today)}日`;
  const end = viewOf(p) === 'next' ? (term(x) || '要確認').replace(/(年|〜|まで|から|・AI の情報)/g, '$1|').split('|').filter(Boolean).map((v) => `<span class="nb">${esc(v)}</span>`).join('') : p === 'yet' ? `${x.start_on.slice(0, 4)}年<br>${+x.start_on.slice(5, 7)}月${+x.start_on.slice(8)}日から` : x.end_on ? `${x.end_on.slice(0, 4)}年<br>${+x.end_on.slice(5, 7)}月${+x.end_on.slice(8)}日（${wd(x.end_on)}）` : x.proof?.ai_end ? `AI の情報では<br>${md(x.proof.ai_end)}` : '要確認';
  const max = x.max_yen ? `最大<em>${yen(x.max_yen)}</em>` : x.proof?.ai_max ? `<small>AI の情報では 最大${yen(+x.proof.ai_max)}（公式で確かめる）</small>` : '<small>上限は公式で確かめる</small>';
  const third = h.how ? ['受付の方法', h.how] : ['対象', who || h.who || '要確認'];
  return `<li class="sbc${x.state === '候補' ? ' pk' : ''}" data-sb="${esc(x.id)}"><p class="sbh${p === 'soon' ? ' al' : p === 'old' ? ' of' : p === 'closed' ? ' nx' : ''}"><b>${left}</b><span>${esc(area(x))}</span></p>
    <div class="sbb"><h4>${esc(x.title)}</h4>${moved ? `<p class="sbo">いまは「${esc(moved)}」に変わっている。この内容では申し込めない。<a href="${esc(seek(x))}" target="_blank" rel="noopener">新しい制度を探す</a></p>` : ""}${h.catch || x.purpose ? `<p class="sbs">${em(h.catch || x.purpose)}</p>` : ''}<p class="sbm">${max}</p>
    <dl class="sb3"><div><dt>${viewOf(p) === 'next' ? '前回の受付' : '受付の締切'}</dt><dd>${end}</dd></div><div><dt>補助率</dt><dd>${em(rate || '要確認')}</dd></div><div><dt>${third[0]}</dt><dd>${em(third[1])}</dd></div></dl>
    <p class="sbs">${x.state === '候補' ? '<span class="tag fit3">候補</span> ' : ''}${fresh ? '<span class="tag">今回見つけた</span> ' : ''}<span class="tag">${x.source === 'AI検索' ? 'AI が見つけた・要確認' : 'Jグランツ'}</span> ${esc(x.org)}</p>${proofLine(x)}
    <div class="row">${hasSheet(x) ? '<button type="button" class="btn primary" data-sbopen>1枚で見る</button>' : canAsk && p !== 'old' ? `<button type="button" class="btn" data-sbsheet${busy ? ' disabled' : ''}>${busy ? 'まとめている…' : 'AI で1枚にまとめる'}</button>` : ''}${link(x)}${calLink(x, today)}
    ${canMark ? (x.state === '未確認' ? '<button type="button" class="btn ghost" data-sbs="候補">候補にする</button><button type="button" class="btn ghost" data-sbs="対象外">対象外</button>' : `<button type="button" class="btn ghost" data-sbs="未確認">${x.state === '候補' ? '候補から外す' : '一覧にもどす'}</button>`) : ''}</div></div></li>`;
}
/** 1枚のまとめ：国の予算資料と同じ並び（左＝目的・概要、右＝しくみ・上限と補助率・期間）。画面と A4 横の紙で同じもの */
export function sheetHtml(x, today) {
  const h = x.sheet || {}; const box = (t, b) => (b ? `<section><h3>${t}</h3>${b}</section>` : ''); const P = (t, v) => (v ? `<h4>${t}</h4><p>${em(v)}</p>` : '');
  const flow = h.flow?.length > 1 ? `<div class="sfl">${h.flow.map((f, n) => `<b>${esc(f.name)}</b>${n < h.flow.length - 1 ? `<i>${em(f.label || '')}<span>→</span></i>` : ''}`).join('')}</div>` : '';
  const T = h.tiers?.length ? h.tiers : x.max_yen || x.rate ? [{ name: '', who: x.employees, max: x.max_yen ? yen(x.max_yen) : '', rate: x.rate }] : []; const names = T.some((t) => t.name), who = T.some((t) => t.who);
  const table = T.length ? `<table><thead><tr>${names ? '<th>枠</th>' : ''}${who ? '<th>条件</th>' : ''}<th>上限</th><th>補助率</th></tr></thead><tbody>${T.map((t) => `<tr>${names ? `<th>${esc(t.name)}</th>` : ''}${who ? `<td>${em(t.who || '')}</td>` : ''}<td><b>${em(known(t.max) || '公式で確かめる')}</b></td><td>${em(known(t.rate) || '公式で確かめる')}</td></tr>`).join('')}</tbody></table>` : '';
  return `<article class="ss"><header><div><h2>${esc(x.title)}</h2><p>${x.max_yen ? `最大 <em>${yen(x.max_yen)}</em>` : ''}<span>${when(x, today)}</span></p></div><small>${esc(x.org)}<br>${esc(area(x))}</small></header>${movedTo(x) ? `<p class="ssw">この制度は、いまは「${esc(movedTo(x))}」に変わっている。この内容では申し込めない。</p>` : phase(x, today) === 'closed' ? `<p class="ssw">前回の内容。${esc(nextHead(x, today))}。金額や決まりは、次の案内で変わることがある。</p>` : ''}<div class="ssg"><div>
    ${box('目的・使えること', `${P('目的', h.purpose)}${h.points?.length ? `<h4>使えること</h4><ul>${h.points.map((p) => `<li>${p.head ? `<b>${esc(p.head)}</b>` : ''}${em(p.text)}</li>`).join('')}</ul>` : ''}${P('対象', h.who)}`)}
    ${box('申し込む前に確かめること', h.cautions?.length ? `<ul>${h.cautions.map((c) => `<li>${em(c)}</li>`).join('')}</ul>` : '')}</div><div>
    ${box('しくみ（上限・補助率）', flow + table)}${box('受付と期間', [P('受付の方法', h.how), P('事業の期間', h.period), P('成果の目標', h.goal)].join(''))}</div></div>
    <footer>出典：${x.source === 'AI検索' ? esc(x.url) : 'Jグランツ（jGrants・デジタル庁）'}${x.sheet_on ? `｜AI が ${esc(x.sheet_on.replaceAll('-', '/'))} にまとめた` : ''}${h.dropped ? `｜元の文に無い数字が入っていた ${h.dropped}か所は消した` : ''}。申請の前に、公式の案内で最新の内容を確かめる。</footer></article>`;
}
export const SHEET_CSS = `.ss{background:var(--card);color:var(--ink);line-height:1.65}.ss header{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;border-bottom:3px solid var(--acc);padding-bottom:8px}.ss h2{margin:0;font-size:24px;line-height:1.4}.ss header p{margin:4px 0 0;font-size:17px}.ss header em{font-style:normal;font-size:28px;font-weight:700;color:var(--acc);margin-right:14px}.ss header small{font-size:14px;text-align:right;color:var(--sub);flex:none;max-width:34%}
.ss .ssw{margin:10px 0 0;padding:8px 12px;border-radius:6px;background:var(--yel,#f3e6b8);color:#3a3315;font-weight:700}.ssg{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px;margin-top:12px}.ssg>div{display:grid;gap:12px;align-content:start}.ss section{border:1.5px solid var(--acc);border-radius:6px;overflow:hidden;padding:0 14px 10px}.ss h3{margin:0 -14px 8px;padding:5px 14px;background:var(--acc);color:var(--onacc);font-size:17px;text-align:center}.ss h4{margin:8px 0 2px;font-size:16px}.ss section p{margin:0}.ss ul{margin:4px 0;padding-left:1.2em}.ss li b{margin-right:8px}
.sfl{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin:10px 0}.sfl b{background:var(--acc);color:var(--onacc);border-radius:6px;padding:8px 10px;text-align:center;max-width:9em}.sfl i{font-style:normal;font-size:14px;text-align:center;line-height:1.3}.sfl i span{display:block;color:var(--mag);font-size:24px;font-weight:700;line-height:1}.ss table{width:100%;border-collapse:collapse;margin:8px 0}.ss th,.ss td{border:1px solid var(--line);padding:6px 8px;text-align:left;vertical-align:top}.ss thead th{background:var(--tint)}.ss footer{margin-top:10px;font-size:14px;color:var(--sub);overflow-wrap:anywhere}@media(max-width:760px){.ssg{grid-template-columns:minmax(0,1fr)}.ss header{display:block}.ss header small{display:block;text-align:left;max-width:none;margin-top:4px}.ss header p span{display:block}}`;
export const sheetDoc = (x, today) => `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><title>${esc(x.title)}_まとめ</title><style>:root{--acc:#2a6675;--onacc:#fff;--tint:#e3ecef;--card:#fff;--ink:#20292e;--sub:#4d5a61;--line:#c9d2d6;--mag:#b03a48}*{box-sizing:border-box}body{margin:0;font-family:"Hiragino Sans","Noto Sans JP","Yu Gothic",sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}@page{size:A4 landscape;margin:9mm}${SHEET_CSS.replace(/@media\(max-width:760px\)\{[\s\S]*$/, '')}.ss{font-size:14.5px;line-height:1.55}.ss h2{font-size:23px}.ss h3{font-size:15.5px}.ss h4{font-size:15px}.ss header p{font-size:15px}.ss header em{font-size:26px}.ss header small,.ss footer,.sfl i{font-size:12px}.sfl{flex-wrap:nowrap}.sfl b{font-size:13px;padding:6px 8px;max-width:8em}</style></head><body>${sheetHtml(x, today)}</body></html>`;

/* ---------- 画面 ---------- */
const B = { ctx: null, rows: null, runs: [], pref: '', topic: '', q: '', view: 'open', max: 20, making: '', busy: '', msg: '', city: '', theme: THEMES[0], none: false };
const $ = (s) => document.querySelector(s); const root = () => $('#subRoot');
async function load() {
  if (B.ctx.demo) { const d = await (await fetch('data/subsidies.json')).json(); const t = jstToday(); const at = (n) => (n == null ? null : plus(t, n)); const put = (x) => ({ ...x, start_on: at(x.start_in), end_on: at(x.end_in) }); B.rows = d.rows.map(put); B.extra = d.ai.map(put); B.demoSheet = d.sheet; B.runs = [{ kind: 'sync', created_at: new Date().toISOString() }]; return; }
  const sb = B.ctx.sb; const [a, r] = await Promise.all([sb.from('subsidies').select('*').order('end_on', { ascending: true, nullsFirst: false }).limit(1000), sb.from('subsidy_runs').select('kind,query,found,created_at').order('created_at', { ascending: false }).limit(100)]);
  if (a.error) { if (/find the table|does not exist|schema cache/.test(a.error.message)) { B.none = true; B.rows = []; return; } throw a.error; } B.rows = a.data; B.runs = r.data || [];
}
async function call(body, ms) { const { askFunction } = await import('./ocr.js'); return askFunction(B.ctx, body, ms); }
async function sync(auto) {
  if (B.busy) return; B.busy = 'sync'; B.msg = ''; paint();
  try { if (B.ctx.demo) await new Promise((r) => setTimeout(r, 300)); else { const r = await call({ mode: 'subsidy_sync' }, 90000); await load(); B.msg = `Jグランツを読みなおした。受付中 ${r.found}件${r.failed?.length ? `（「${r.failed.join('」「')}」は読めなかった）` : ''}。`; } if (B.ctx.demo) B.msg = 'Jグランツを読みなおした（デモ）。'; }
  catch (e) { B.msg = `${auto ? '自動の更新ができなかった' : '読みなおせなかった'}：${e.message}`; } B.busy = ''; paint();
}
/** 見つけたものの内わけ。いちばん使える一覧を開く */
export function foundLine(rows, today) {
  const n = { open: 0, ask: 0, next: 0, old: 0 }; for (const x of rows) { const p = phase(x, today); n[p === 'old' ? 'old' : viewOf(p)]++; } const view = n.open ? 'open' : n.ask ? 'ask' : 'next';
  const parts = [['open', 'いま申し込める'], ['ask', '締切を確かめる'], ['next', '来年の目安'], ['old', '古い制度']].filter(([k]) => n[k]).map(([k, l]) => `${l} ${n[k]}件`);
  return { view, text: `AI が ${rows.length}件見つけた（${parts.join('・')}）。${n.open ? '' : 'いま申し込めるものは見つからなかった。'}元のページを開いて、確かめてから候補にする。` };
}
async function find() {
  if (B.busy) return; B.busy = 'ai'; B.msg = ''; B.city = $('#sbCity')?.value.trim() || ''; paint();
  try {
    let r; if (B.ctx.demo) { await new Promise((ok) => setTimeout(ok, 400)); const add = (B.extra || []).filter((x) => !B.rows.some((y) => y.id === x.id)).map((x) => ({ ...x })); B.rows.push(...add); B.runs.push({ kind: 'ai', created_at: new Date().toISOString() }); r = { found: add.length, ids: add.map((x) => x.id) }; }
    else { r = await call({ mode: 'subsidy_find', area: B.pref || '全国', city: B.city, theme: B.theme }, 150000); await load(); }
    B.fresh = new Set(r.ids || []); B.topic = ''; B.q = ''; const f = foundLine(B.rows.filter((x) => B.fresh.has(x.id)), jstToday()); B.view = f.view; B.msg = r.found ? f.text : 'AI は、合う補助金を見つけられなかった。地域か目的を変えて、もう一度さがす。';
  } catch (e) { B.msg = `AI で探せなかった：${e.message}`; if (!B.ctx.demo) await load().catch(() => {}); } B.busy = ''; paint();
}
async function mark(id, state) { const x = B.rows.find((r) => r.id === id); if (!x) return; if (!B.ctx.demo) { const { error } = await B.ctx.sb.from('subsidies').update({ state }).eq('id', id); if (error) throw error; } x.state = state; paint(); }
async function make(id) { const x = B.rows.find((r) => r.id === id); if (!x || B.making) return; B.making = id; B.msg = ''; paint(); try { const r = B.ctx.demo ? await new Promise((ok) => setTimeout(() => ok({ sheet: B.demoSheet, sheet_on: jstToday() }), 300)) : await call({ mode: 'subsidy_sheet', id }, 100000); Object.assign(x, r); B.making = ''; paint(); openSheet(id); } catch (e) { B.msg = `「${x.title}」を1枚にまとめられなかった：${e.message}`; B.making = ''; paint(); $('#subRoot .csnote')?.scrollIntoView({ block: 'center' }); } }
function openSheet(id) {
  const x = B.rows.find((r) => r.id === id); if (!x) return; let d = $('#dSub'); if (!d) { d = document.createElement('dialog'); d.id = 'dSub'; document.body.append(d); d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-ssx]')) { d.close(); return; } if (e.target.closest('[data-ssp]')) { const w = window.open('', '_blank'); if (!w) return; const y = B.rows.find((r) => r.id === d.dataset.id); w.document.open(); w.document.write(sheetDoc(y, jstToday())); w.document.close(); w.focus(); setTimeout(() => w.print(), 400); } if (e.target.closest('[data-ssr]')) { d.close(); make(d.dataset.id); } }); }
  d.dataset.id = id; d.innerHTML = `<style>${SHEET_CSS}</style>${sheetHtml(x, jstToday())}<div class="row"><button type="button" class="btn primary" data-ssp>印刷・PDFにする</button>${link(x)}${B.ctx.internal() ? '<button type="button" class="btn ghost" data-ssr>まとめなおす</button>' : ''}<button type="button" class="btn ghost" data-ssx>とじる</button></div>`; d.showModal(); d.scrollTop = 0;
}

const HINT = { ask: '締切がページから読めなかったもの。元のページで、受付中かどうかを確かめる。', next: '今年の受付が終わったもの。前回と同じ時期に募集があるとは限らない。2年目の出展に使うなら、目安の月の2〜3か月前に、公式の案内と必要な書類を確かめる。' };
/** 来年の目安は、時期ごとに見出しを付ける。ほかの一覧は1つのまとまり */
export function groups(list, view, today) { if (view !== 'next') return [['', list]]; const m = new Map(); for (const x of list) { const n = nextTime(x, today); const k = phase(x, today) === 'old' ? '古い制度（いまは申し込めない）' : manyTimes(x) ? '年に何回かある制度' : n ? `${ymJa(n.ym)}ごろ` : '次の時期が分からないもの'; m.set(k, [...(m.get(k) || []), x]); } return [...m]; }
function paint() {
  const el = root(); if (!el || !B.rows) return; const t = jstToday(), inn = B.ctx.internal();
  if (B.none) { el.innerHTML = '<h2>補助金を探す</h2><p class="note">まだ使えない。管理者が supabase/v47_subsidies.sql を流すと使える。</p>'; return; }
  const by = (view) => pick(B.rows, { ...B, view, today: t }); const live = by('open'), num = { ask: by('ask').length, next: by('next').length, pick: by('pick').length }; const l0 = by(B.view); const list = B.fresh?.size && B.view !== 'next' ? [...l0.filter((x) => B.fresh.has(x.id)), ...l0.filter((x) => !B.fresh.has(x.id))] : l0;
  const near = live.filter((x) => phase(x, t) === 'soon').length, left = aiLeft(B.runs, t); const last = B.runs.filter((r) => r.kind === 'sync').map((r) => r.created_at).sort().pop();
  const chip = (k, v, l) => `<button type="button" class="chip" data-sbf="${k}" data-v="${esc(v)}" aria-pressed="${B[k] === v}">${esc(l)}</button>`;
  el.innerHTML = `<h2>補助金を探す：いま申し込めるもの ${live.length}件</h2><p class="note">参加企業や自社が、海外の仕事に使える補助金・助成金。国のデータを1日1回読み、足りない分は AI がネットで探す。${near ? `<b class="al">締切まで14日以内が ${near}件。</b>` : ''}</p>
    <div class="sbfil two"><label class="f">地域<select id="sbPref"><option value="">全国すべて</option>${PREFS.map((p) => `<option${B.pref === p ? ' selected' : ''}>${p}</option>`).join('')}</select></label><label class="f">言葉で検索<input id="sbQ" type="search" value="${esc(B.q)}" placeholder="例：展示会、七尾、小規模"></label></div>
    <div class="chips">${chip('topic', '', 'すべての目的')}${TOPICS.map(([n]) => chip('topic', n, n)).join('')}</div>
    ${inn ? `<div class="sbai"><h3>AI でネットを探す</h3><p class="note">市や町、商工会など、国のデータに無いものを探す。1〜2分かかる。今月はあと${left}回。</p><div class="sbfil"><label class="f">目的<select id="sbTheme">${THEMES.map((x) => `<option${B.theme === x ? ' selected' : ''}>${x}</option>`).join('')}</select></label>${B.pref ? `<label class="f">市町村（無くてもよい）<input id="sbCity" maxlength="20" value="${esc(B.city)}" placeholder="例：七尾市"></label>` : ''}<button type="button" class="btn primary" data-sbai${B.busy || !left ? ' disabled' : ''}>${B.busy === 'ai' ? '探している…（1〜2分）' : `${B.pref || '全国'}の補助金を AI で探す`}</button></div></div>` : ''}
    ${B.msg ? `<p class="csnote" role="status">${esc(B.msg)}</p>` : ''}
    <div class="chips sbv">${chip('view', 'open', `いま申し込める ${live.length}`)}${chip('view', 'ask', `締切を確かめる ${num.ask}`)}${chip('view', 'next', `来年の目安 ${num.next}`)}${chip('view', 'pick', `候補 ${num.pick}`)}${chip('view', 'out', '対象外')}${B.pref ? `<span class="note">${esc(B.pref)}と全国</span>` : ''}</div>
    ${HINT[B.view] && list.length ? `<p class="note">${HINT[B.view]}</p>` : ''}
    ${list.length ? groups(list.slice(0, B.max), B.view, t).map(([h, l]) => `${h ? `<h3 class="sbg">${esc(h)}<span>${l.length}件</span></h3>` : ''}<ul class="sbl">${l.map((x) => card(x, t, { canAsk: inn, busy: B.making === x.id, fresh: !!B.fresh?.has(x.id) })).join('')}</ul>`).join('') + (list.length > B.max ? `<button type="button" class="btn" data-sbmore>つづきを見る（あと${list.length - B.max}件）</button>` : '') : `<p class="note">${B.view === 'open' && num.next ? `いま申し込めるものは無い。「来年の目安」に ${num.next}件ある。` : '合うものが無い。'}地域や目的を広げるか、AI でネットを探す。</p>`}
    <p class="note sbsrc">出典：Jグランツ（jGrants・デジタル庁）${last ? `｜${new Date(last).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} に読んだ` : '｜まだ読んでいない'}。申請の前に、必ず公式の案内で最新の内容を確かめる。${inn ? `<button type="button" class="btn sm" data-sbsync${B.busy ? ' disabled' : ''}>${B.busy === 'sync' ? '読んでいる…' : '国のデータを読みなおす'}</button>` : ''}</p>`;
}
function wire(el) {
  if (el.dataset.on) return; el.dataset.on = '1'; const fail = (e) => { B.msg = `できなかった：${e.message}`; paint(); };
  el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const id = b.closest('[data-sb]')?.dataset.sb;
    if (b.dataset.sbf) { B[b.dataset.sbf] = b.dataset.v; B.max = 20; paint(); } else if ('sbmore' in b.dataset) { B.max += 20; paint(); } else if ('sbai' in b.dataset) find(); else if ('sbsync' in b.dataset) sync(false);
    else if (b.dataset.sbs) { b.disabled = true; mark(id, b.dataset.sbs).catch(fail); } else if ('sbsheet' in b.dataset) make(id).catch(fail); else if ('sbopen' in b.dataset) openSheet(id); });
  el.addEventListener('change', (e) => { if (e.target.id === 'sbPref') { B.pref = e.target.value; B.city = ''; B.max = 20; paint(); } if (e.target.id === 'sbTheme') B.theme = e.target.value; });
  let tm; el.addEventListener('input', (e) => { if (e.target.id === 'sbCity') B.city = e.target.value; if (e.target.id !== 'sbQ' || e.isComposing) return; clearTimeout(tm); tm = setTimeout(() => { B.q = $('#sbQ').value; B.max = 20; const p = $('#sbQ').selectionStart; paint(); const i = $('#sbQ'); i.focus(); i.setSelectionRange(p, p); }, 350); });
}
/** 企業の画面（subsidy_match.js）から使う。表が無いときは null */
export async function allRows(ctx) { B.ctx = ctx; if (!B.rows) await load(); return B.none ? null : B.rows; }
export const setPref = (pref) => { B.pref = PREFS.includes(pref) ? pref : ''; B.view = 'open'; B.topic = ''; B.q = ''; };
export async function show(ctx) {
  B.ctx = ctx; const el = root(); if (!el) return; wire(el); if (B.rows && B.shown) { paint(); return; } el.innerHTML = '<p class="note">読み込んでいる…</p>';
  try { if (!B.rows) await load(); B.shown = true; paint(); if (!B.none && !ctx.demo && ctx.internal() && needSync(B.runs)) sync(true); } catch (e) { B.rows = null; el.innerHTML = `<p class="note">補助金を読み込めなかった：${esc(e.message)}</p>`; }
}
