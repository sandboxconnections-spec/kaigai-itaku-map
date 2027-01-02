// 出展までの逆算の予定（v50・2026-12-30）。目標の展示会の「申込の締切」から逆算して、3つの準備をいつまでに終えるかを出す
// 準備は3つ（2027-01-01 社長決定）：規制の確認4か月前・卸値3か月前・担当者と予算2か月前。海外調査と営業資料は「準備」ではなく、展示会に進む前提として出す
// 目標の展示会は1年目の契約のときに決め、出展は2年目から。直すときは STEPS だけ。計算と画面の組み立てだけで、読み書きは projects.js
// 試験：supabase/checks/road_check.mjs
import { calendar, daysLeft, series } from './fair_apply.js';
import { esc } from './worldmap.js';

/** b＝申込の締切の何か月前までに終えるか・len＝かける月数。who＝おもに動く側 */
export const STEPS = [
  { k: 'rule', n: '現地の規制を確認する', who: '事務局', b: 4, len: 2, get: '輸入の許可・表示・成分の決まりが分かっている' },
  { k: 'price', n: '卸値を決める', who: '企業', b: 3, len: 2, get: '輸送費と関税を入れた価格表がある' },
  { k: 'team', n: '担当者と予算を決める', who: '企業', b: 2, len: 2, get: '会場に立つ人と、商談のあとに返事をする人がいる' },
];
/** 展示会の料金（2027-01-01 社長決定）。海外調査とは別にかかる */
export const COST = '展示会は200万円（税別）と、実費（サンプル・備品など）。海外調査とは別にかかる';
const pad = (n) => String(n).padStart(2, '0');
const okD = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
/** n か月動かす。その月に無い日は、月の最後の日にする */
export function addMonths(d, n) { const [y, m, x] = d.split('-').map(Number); const t = y * 12 + m - 1 + n; const Y = Math.floor(t / 12), M = (t % 12) + 1; return `${Y}-${pad(M)}-${pad(Math.min(x, new Date(Date.UTC(Y, M, 0)).getUTCDate()))}`; }
const full = (s) => (okD(s) ? s : /^\d{4}-\d{2}$/.test(s || '') ? `${s}-01` : '');
const ymJa = (d) => `${+d.slice(0, 4)}年${+d.slice(5, 7)}月`;
const dJa = (d) => `${ymJa(d)}${+d.slice(8)}日`;
const md = (d, today) => (d.slice(0, 4) === today.slice(0, 4) ? `${+d.slice(5, 7)}月${+d.slice(8)}日` : dJa(d));

/** その展示会の、これからの回（3回まで）。est＝前の回からの目安・kind＝apply の日の意味 */
export function rounds(name, fairs, today) {
  const key = series(name); const it = calendar(fairs, today).flatMap(([, l]) => l).find((x) => series(x.f.name) === key); const f = it?.f || fairs.filter((x) => series(x.name) === key).sort((a, b) => String(b.start || '').localeCompare(String(a.start || '')))[0]; if (!f) return [];
  const a = it?.a; const start = full(it?.was ? it.was.start : f.start); const step = /隔年|2年に1|二年に一/.test(f.note || '') ? 2 : 1; const out = [];
  const own = !it?.was; const base = a ? { apply: a.date || `${a.ym}-01`, kind: a.due ? '締切' : '募集の始まり' } : start ? { apply: addMonths(start, -6), kind: '開催の6か月前' } : null; if (!base) return [];
  for (let i = 0; out.length < 3 && i < 12; i += step) { const apply = addMonths(base.apply, i * 12); if (apply < today || (i === 0 && a && it.g !== 'open' && it.g !== 'plan')) continue; out.push({ apply, show: start ? addMonths(start, i * 12) : addMonths(apply, 6), est: i > 0 || !own || !a?.date, kind: base.kind }); } return out;
}
export const dueOf = (k, apply) => addMonths(apply, -STEPS.find((s) => s.k === k).b);
/** すすめる回：2年目（調査の年度の次の4月から）で、3つの準備がこれからでも間に合う、いちばん早い回。無ければいちばん後の回 */
export function pickRound(list, today, { year = 0, surveyed = false } = {}) { const from = year ? `${year + 1}-04-01` : ''; return list.find((r) => r.show >= from && (surveyed ? r.apply >= addMonths(today, 1) : dueOf('rule', r.apply) >= today)) || list.at(-1) || null; }
/** ほかの記録から分かる「済み」：survey＝調査の納品が終わった（前提）・team＝受け入れシートで担当者と予算がそろっている */
export function autoDone(p, intake) { const o = {}; if (p?.stage === '納品完了') { o.survey = '調査の納品が終わっている'; } if (intake?.owner_state === 'いる' && intake?.budget === 'ある') o.team = '受け入れシートで「いる」「ある」'; return o; }
/** 予定の行。state：done＝済み・late＝過ぎた・soon＝30日以内・wait＝まだ先 */
export function plan(r, auto, today) {
  if (!r?.fair_name || !okD(r.apply_on)) return null;
  const rows = STEPS.map((s) => { const due = okD(r.due?.[s.k]) ? r.due[s.k] : dueOf(s.k, r.apply_on); const on = okD(r.done?.[s.k]) ? r.done[s.k] : ''; const left = daysLeft(due, today); return { ...s, due, from: addMonths(due, -s.len), moved: okD(r.due?.[s.k]), on, auto: on ? '' : auto?.[s.k] || '', state: on || auto?.[s.k] ? 'done' : left < 0 ? 'late' : left <= 30 ? 'soon' : 'wait', left }; }).sort((a, b) => a.due.localeCompare(b.due));
  const late = rows.filter((x) => x.state === 'late'), next = rows.find((x) => x.state !== 'done') || null; return { rows, late, next, ready: !!auto?.survey, over: r.apply_on < today, done: rows.filter((x) => x.state === 'done').length };
}
/** 目安の回は、前の回の年を外して出す（「THAIFEX 2027」に2028年の予定が付くと、まちがえるため） */
export const fairLabel = (r) => (r.est && String(r.fair_name).replace(/\s*20\d\d年?度?\s*/, ' ').trim()) || r.fair_name;
const roundText = (r) => `${ymJa(r.apply)}に申込 → ${ymJa(r.show)}に出展`;
const about = (r) => (r.est ? 'ごろ（目安）' : '');
/** 帯の図：今日から出展までを横に並べる。色は、済み＝薄い青・これから＝青・遅れ＝黄色 */
function bars(r, x, today) {
  const a = [today, ...x.rows.map((s) => s.from)].sort()[0].slice(0, 7) + '-01'; const z = addMonths(`${r.show_on.slice(0, 7)}-01`, 1); const all = Math.max(daysLeft(z, a), 1); const at = (d) => Math.min(100, Math.max(0, (daysLeft(d, a) / all) * 100)).toFixed(2); const months = []; for (let m = a; m < z; m = addMonths(m, 1)) months.push(m);
  const every = months.length > 22 ? 4 : months.length > 12 ? 3 : 2; const tick = months.filter((_, i) => i % every === 0).map((m, i) => `<span style="left:${at(m)}%">${i === 0 || +m.slice(5, 7) <= every ? `${m.slice(0, 4)}年` : ''}${+m.slice(5, 7)}月</span>`).join('');
  const pin = (d, t, c) => `<i class="rdp ${c}" style="left:${at(d)}%" title="${esc(t)}"></i>`;
  return `<div class="rdg" aria-hidden="true"><div class="rdm"><b></b><div>${tick}</div></div>${x.rows.map((s) => `<div class="rdr"><b>${esc(s.n)}</b><div><i class="rdb rd-${s.state}" style="left:${at(s.from)}%;width:${(at(s.due) - at(s.from)).toFixed(2)}%"></i>${pin(today, '今日', 'now')}${pin(r.apply_on, '申込', 'ap')}</div></div>`).join('')}<div class="rdr"><b>申込 → 出展</b><div><i class="rdb go" style="left:${at(r.apply_on)}%;width:${(at(r.show_on) - at(r.apply_on)).toFixed(2)}%"></i>${pin(today, '今日', 'now')}${pin(r.apply_on, '申込', 'ap')}</div></div></div><p class="rdk" aria-hidden="true"><i class="now"></i>今日<i class="ap"></i>申込</p>`;
}
const mark = (s, today) => (s.state === 'done' ? `<span class="tag ok">済み${s.on ? `（${md(s.on, today)}）` : ''}</span>` : s.state === 'late' ? `<span class="tag rdl">${-s.left}日過ぎた</span>` : s.state === 'soon' ? `<span class="tag">あと${s.left}日</span>` : '');
/** 企業の画面に出す予定 */
export function roadHtml(r, x, list, today) {
  const same = list.find((q) => q.apply.slice(0, 4) === r.apply_on.slice(0, 4)); const newer = same && same.apply !== r.apply_on && !x.over; const later = list.find((q) => q.apply > r.apply_on);
  const say = x.over ? '申込の日を過ぎた。申し込んだかを確かめ、まだなら次の回に変える' : x.late.length ? `予定より遅れている：${x.late.map((s) => s.n).join('、')}` : x.next ? `予定どおり。次は「${x.next.n}」を ${md(x.next.due, today)}まで` : '準備は3つともそろった。申込の案内が出たら申し込む';
  return `<div class="rd"><p class="rdt"><b>${esc(fairLabel(r))}</b> <span>申込 ${dJa(r.apply_on)}${r.est ? 'ごろ' : ''}</span> <span>出展 ${ymJa(r.show_on)}${r.est ? 'ごろ' : ''}</span></p>
    <p class="rdpre"><b>前提</b>海外調査に参加し、営業資料を作った企業。${x.ready ? 'この企業は、調査の納品が終わっている' : 'この企業は、調査がまだ終わっていない'}</p>
    <p class="rdn${x.late.length || x.over ? ' rd-late' : ''}">${esc(say)}</p>${(x.late.length || x.over) && later ? `<p class="note">間に合わないときは、次の回（${roundText(later)}）に変える。</p>` : ''}
    ${newer ? `<p class="rdn">申込の時期の情報が新しくなった：${dJa(same.apply)}${about(same)} <button type="button" class="btn sm" data-rd="round" data-a="${same.apply}">予定に入れる</button></p>` : ''}
    ${bars(r, x, today)}
    <ul class="rds">${x.rows.map((s) => `<li class="rd-${s.state}"><div><b>${esc(s.n)}</b> ${mark(s, today)}<p>${esc(s.get)}（おもに${s.who === '企業' ? '企業' : '事務局'}）${s.auto ? `<br>${esc(s.auto)}` : ''}</p></div><label>いつまで<input type="date" data-rddue="${s.k}" value="${s.due}"></label>${s.auto ? '' : `<button type="button" class="btn${s.on ? ' ghost' : ''}" data-rd="${s.on ? 'undo' : 'done'}" data-k="${s.k}">${s.on ? '未完了に戻す' : '完了にする'}</button>`}</li>`).join('')}</ul>
    ${list.length > 1 ? `<p class="f">どの回に出るか</p><div class="chips">${list.map((q) => `<button type="button" class="chip" data-rd="round" data-a="${q.apply}" aria-pressed="${q.apply.slice(0, 4) === r.apply_on.slice(0, 4)}">${roundText(q)}</button>`).join('')}</div>` : ''}
    <div class="row"><button type="button" class="btn primary" data-rd="print">企業向け資料（印刷・PDF）</button><button type="button" class="btn" data-rd="copy">企業に送る文をコピー</button><button type="button" class="btn ghost" data-rd="stop">目標をやめる</button></div>
    <p class="note">${COST}。${r.est ? '申込と出展の日は、前の回からの目安。' : ''}日にちは、ジェトロか主催者のページで確認する。</p></div>`;
}
export const NONE = '<p class="note">目標の展示会を決めると、申込から逆算して、いつまでに何を終えるかが出る。下の「合う展示会」から選ぶ。</p>';
/** 企業に送る文。社内だけの言葉（遅れなど）は入れない */
export const roadText = (name, r, x) => [`${name} 御中`, '', `「${fairLabel(r)}」へのご出展に向けた準備の予定です。`, '', ...x.rows.map((s) => `・${dJa(s.due)}まで：${s.n}（${s.who === '企業' ? '御社' : '事務局'}）${s.state === 'done' ? ' …済み' : ''}`), `・${dJa(r.apply_on)}${r.est ? 'ごろ' : ''}：出展の申込`, `・${ymJa(r.show_on)}${r.est ? 'ごろ' : ''}：ご出展`, '', `${r.est ? '申込と出展の時期は、前の回をもとにした目安です。' : ''}変わることがありますので、近づきましたら改めてご案内します。`, 'ご都合の合わない所がありましたら、お知らせください。'].join('\n');
export const ROAD_CSS = `.rdpre{margin:6px 0;line-height:1.7}.rdpre b{display:inline-block;border:1.5px solid var(--acc);color:var(--acc);border-radius:6px;padding:0 8px;margin-right:8px;font-size:15px}.rdg{margin:14px 0 4px}.rdm,.rdr{display:grid;grid-template-columns:11em minmax(0,1fr);align-items:center}.rdm>div{position:relative;height:26px;font-size:14px;color:var(--sub)}.rdm span{position:absolute;white-space:nowrap}.rdr>b{font-weight:500;font-size:15.5px}.rdr>div{position:relative;height:32px;border-top:1px solid var(--line);background:var(--card)}.rdb{position:absolute;top:7px;height:17px;border-radius:5px;background:var(--acc);min-width:6px}.rdb.rd-done{background:var(--tint);border:1.5px solid var(--acc)}.rdb.rd-late{background:var(--yel,#f3e6b8);border:1.5px solid #8a7420}.rdb.go{background:none;border:1.5px dashed var(--acc)}.rdp{position:absolute;top:0;bottom:0;border-left:2.5px solid var(--sub)}.rdp.ap{border-left:2.5px dashed var(--ink)}.rdk{margin:4px 0 0;font-size:14.5px;color:var(--sub)}.rdk i{display:inline-block;height:14px;margin:0 6px 0 14px;vertical-align:-2px;border-left:2.5px solid var(--sub)}.rdk i.ap{border-left:2.5px dashed var(--ink)}`;
/** 企業向け資料：A4 横1枚。遅れ・社内の言葉は出さない */
export function roadDoc(name, r, x, today) {
  const y = { ...x, rows: x.rows.map((s) => ({ ...s, state: s.state === 'done' ? 'done' : 'wait' })) }; const cell = (d, n, who, get, ok) => `<tr><td>${d}</td><td><b>${esc(n)}</b></td><td>${esc(who)}</td><td>${esc(get)}</td><td>${ok ? '済み' : ''}</td></tr>`;
  return `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><title>出展までの予定_${esc(name)}</title><style>:root{--acc:#2a6675;--tint:#e3ecef;--card:#fff;--ink:#20292e;--sub:#4d5a61;--line:#c9d2d6}*{box-sizing:border-box}body{margin:0;color:var(--ink);font:15px/1.6 "Hiragino Sans","Noto Sans JP","Yu Gothic",sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}@page{size:A4 landscape;margin:11mm}header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid var(--acc);padding-bottom:8px}h1{margin:0;font-size:25px}header p{margin:2px 0 0;font-size:17px}header small{color:var(--sub);text-align:right}.big{display:flex;gap:14px;margin:14px 0}.big div{flex:1;border:1.5px solid var(--acc);border-radius:8px;padding:8px 14px}.big b{display:block;font-size:22px;color:var(--acc)}table{width:100%;border-collapse:collapse;margin-top:12px}th,td{border:1px solid var(--line);padding:6px 10px;text-align:left}th{background:var(--tint)}td:first-child{white-space:nowrap}footer{margin-top:10px;font-size:13px;color:var(--sub)}${ROAD_CSS}</style></head><body>
  <header><div><h1>海外展示会に出るまでの予定</h1><p>${esc(name)} 御中</p></div><small>${dJa(today)} 作成<br>まるごと海外事業部</small></header>
  <div class="big"><div>めざす展示会<b>${esc(fairLabel(r))}</b></div><div>出展の申込${r.est ? '（目安）' : ''}<b>${dJa(r.apply_on)}${r.est ? 'ごろ' : ''}</b></div><div>ご出展${r.est ? '（目安）' : ''}<b>${ymJa(r.show_on)}${r.est ? 'ごろ' : ''}</b></div></div>
  ${bars(r, y, today)}
  <table><thead><tr><th>いつまで</th><th>すること</th><th>おもに動く側</th><th>完了の目安</th><th></th></tr></thead><tbody>${y.rows.map((s) => cell(dJa(s.due), s.n, s.who === '企業' ? '御社' : '事務局', s.get, s.state === 'done')).join('')}</tbody></table>
  <footer>${r.est ? '申込と出展の時期は、前の回をもとにした目安です。' : ''}展示会の時期と条件は変わることがあります。お決めになる前に、主催者かジェトロの案内でご確認ください。</footer></body></html>`;
}
/** 目標にする・回を変える：保存する行。日付を直した項目は、回を変えたら計算し直す */
export const roadRow = (name, q, old) => ({ fair_name: name, apply_on: q.apply, show_on: q.show, est: q.est, due: {}, done: old?.fair_name === name ? old.done || {} : Object.fromEntries(Object.entries(old?.done || {}).filter(([k]) => k === 'team')) });
