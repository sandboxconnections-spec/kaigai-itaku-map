// 展示会の「申込の時期」（2026-12-30）。ジェトロの募集の時期・締切（fairs.recruit の文）から、次に申し込む時期の目安を出す
// 目安は「前回と同じ月」。毎年あるとは限らないので、画面では必ず「目安」と書く。試験：supabase/checks/fair_apply_check.mjs
const nf = (s) => String(s || '').normalize('NFKC');
const pad = (n) => String(n).padStart(2, '0');
export const series = (n) => nf(n).replace(/20\d\d年?度?|第\d+回/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const lastDay = (f) => f.end || f.start || '';
/** 募集の文を読む：「2026年10月28日締切」→ 締切、「2026年7月ごろ」→ 募集が始まる月。「募集済み」は null */
export function applyOf(f) { const t = nf(f.recruit); const m = t.match(/(20\d\d)年\s*(\d{1,2})(?:[~〜～-]\d{1,2})?月(?:\s*(\d{1,2})日)?/); if (!m || +m[2] < 1 || +m[2] > 12) return null; return { due: /締切|締め切|〆切/.test(t), ym: `${m[1]}-${pad(m[2])}`, date: m[3] ? `${m[1]}-${pad(m[2])}-${pad(m[3])}` : '' }; }
/** g：open＝受付中・plan＝これから募集・maybe＝募集が始まったはず（受付中か確かめる）・next＝次の回の目安・none＝分からない */
export function applyState(f, today, was = null) {
  const a = applyOf(f) || was; const now = today.slice(0, 7), over = !!lastDay(f) && lastDay(f) < today.slice(0, lastDay(f).length);
  if (!over && f.status !== '受付終了') { if (f.status === '受付中' && !(a?.due && a.date && a.date < today)) return { g: 'open', a, ym: a?.due ? a.ym : now }; if (a && a.ym >= now && !(a.date && a.date < today)) return { g: 'plan', a, ym: a.ym }; if (a && !a.due && !(f.start && f.start.length === 10 && daysLeft(f.start, today) < 60)) return { g: 'maybe', a, ym: now }; }
  if (!a) return { g: 'none', a: null, ym: '' };
  const step = /隔年|2年に1|二年に一/.test(nf(f.note)) ? 2 : 1; let y = +a.ym.slice(0, 4) + step; while (`${y}${a.ym.slice(4)}` < now) y += step; return { g: 'next', a, ym: `${y}${a.ym.slice(4)}` };
}
const ymJa = (s) => `${s.slice(0, 4)}年${+s.slice(5, 7)}月`;
const dayJa = (s) => `${ymJa(s)}${+s.slice(8)}日`;
export const daysLeft = (d, today) => Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400e3);
/** 画面に出す文。al＝締切まで14日以内 */
export function applyText(f, today, was = null) {
  const { g, a, ym } = applyState(f, today, was); const at = a ? (a.date ? dayJa(a.date) : ymJa(a.ym)) : '';
  if (g === 'open') { const n = a?.due && a.date ? daysLeft(a.date, today) : null; return { text: a?.due ? `申込の締切：${at}${n == null ? 'ごろ' : n ? `（あと${n}日）` : '（今日まで）'}` : '申込を受付中。締切はジェトロのページで確かめる', al: n != null && n <= 14 }; }
  if (g === 'plan') return { text: a.due ? `申込の締切：${at}${a.date ? '' : 'ごろ'}（予定）` : `募集が始まる予定：${at}ごろ`, al: false };
  if (g === 'maybe') return { text: `募集の予定は${at}ごろだった。受付中かどうかは確かめる`, al: false };
  if (g === 'next') return { text: `次の申込の目安：${ymJa(ym)}ごろ${a.due ? 'に締切' : 'に募集'}（前回は${at}${a.date ? '' : 'ごろ'}）`, al: false };
  return { text: '', al: false };
}
/** 申込の時期順：同じ展示会は新しい回だけにし、募集の時期が無ければ前の回の時期を使う。月ごとにまとめて返す */
export function calendar(fairs, today) {
  const by = new Map(); for (const f of fairs) { if (f.kind && f.kind !== '展示会') continue; const n = series(f.name); const k = [...by.keys()].find((o) => o === `${n}` || (by.get(o)[0].city === f.city && f.city && n.length >= 3 && o.length >= 3 && (o.startsWith(n) || n.startsWith(o)))) ?? n; by.set(k, [...(by.get(k) || []), f]); }   // 「FHA 2027」と「FHA 2026 Food & Beverage」のような書き方のちがいは、同じ町ならまとめる
  const out = new Map(); const rows = [...by.values()].map((l) => { l.sort((a, b) => String(b.start || '').localeCompare(String(a.start || ''))); const prev = l.slice(1).find(applyOf); const was = prev ? { ...applyOf(prev), start: prev.start || '' } : null; const f = l[0]; const own = applyOf(f); const s = applyState(f, today, was); return { f, was: own ? null : was, ...s }; }).filter((x) => x.g !== 'none');
  rows.sort((a, b) => Number(b.g === 'open') - Number(a.g === 'open') || a.ym.localeCompare(b.ym) || (a.a?.date || '9').slice(5).localeCompare((b.a?.date || '9').slice(5)) || a.f.name.localeCompare(b.f.name));
  for (const x of rows) { const k = x.g === 'open' ? 'いま受付中' : `${ymJa(x.ym)}ごろ`; out.set(k, [...(out.get(k) || []), x]); } return [...out];
}
