// 新着候補の仕分けの決まり（2026-12-30）。画面（candidates.js）と、定期チェック（scripts/crawl.mjs）の両方で使う。AI は使わない
// 題名・締切・掲載日・展示会の会期から分ける。「たぶん終わり」は推測なので、「終わった」と分けて出す
// 試験：supabase/checks/candidates_check.mjs
import { applyOf } from './fair_apply.js';

const DAY = 86400e3;
const pad = (n) => String(n).padStart(2, '0');
const nf = (s) => String(s || '').normalize('NFKC');
export const daysTo = (d, today) => Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY);
const iso = (y, m, d) => { const s = `${y}-${pad(m)}-${pad(d)}`; const t = new Date(`${s}T00:00:00Z`); return +t && t.toISOString().slice(0, 10) === s ? s : ''; };
/** 文の中の日付（西暦・令和）を、出てくる順に YYYY-MM-DD で返す */
export function datesIn(text) { return [...nf(text).matchAll(/(?:(20\d\d)|令和\s*(元|\d{1,2}))\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/g)].map((m) => iso(m[1] ? +m[1] : (m[2] === '元' ? 1 : +m[2]) + 2018, +m[3], +m[4])).filter(Boolean); }

const TAIL = /\s(?:その他観光関係者|一般の方|交通|宿泊業|旅行業|自治体・DMO|観光施設)(?=\s|【|$)/;
const OVER = /募集終了|受付終了|公募終了|採択結果|審査結果|選定結果|(?:事務局|事業者|委託先)を(?:決定|選定)しました/;
const WORK = /委託|事務局|入札|プロポーザル|企画競争|企画提案|執行団体/;
const GOOD = /海外展開|海外進出|輸出|販路|展示会|見本市|商談|越境/;
const WEAK = /稲作|農業水利|農地整備|技術協力|外国人材|モニタリング検査|スノーリゾート|教育旅行|表彰|ロゴマーク|青果物輸出産地/;

/** 題名をほどく：掲載日・締切・名前・種類・合いそうか */
export function parse(c) {
  const raw = nf(c.title); const link = String(c.link || ''); const fair = /^\[?出展募集\]?/.test(raw);
  const head = raw.match(/^(20\d\d)年(\d{1,2})月(\d{1,2})日/); const u = link.match(/\/(\d\d)(\d\d)(\d\d)_\d+(?:[-_]\d+)?\.html?(?:$|[?#])/);
  const posted = head ? iso(+head[1], +head[2], +head[3]) : u ? iso(2000 + +u[1], +u[2], +u[3]) : '';
  const due = datesIn(raw.match(/【締切日】([^【]*)/)?.[1] || raw.match(/【([^】]*)まで交付】/)?.[1] || '')[0] || '';
  const name = raw.replace(/^20\d\d年\d{1,2}月\d{1,2}日\s*/, '').replace(/^(募集中|募集終了|採択結果|受付終了)\s*/, '').replace(/^\[出展募集\]\s*/, '').split(TAIL)[0].replace(/\s*【(締切日|募集終了)】.*$/, '').replace(/^【[^】]*まで交付】\s*/, '').replace(/\s*\[PDF:[^\]]*\]\s*$/i, '').trim().replace(/\(/g, '（').replace(/\)/g, '）') || raw;
  return { posted, due, name, over: OVER.test(raw), kind: fair ? '展示会' : WORK.test(raw) ? '委託・事務局' : '補助金・支援事業', fit: fair ? 1 : WEAK.test(raw) ? 0 : GOOD.test(raw) ? 2 : 1 };
}
const plain = (s) => nf(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const noYear = (s) => plain(nf(s).replace(/20\d\d\s*年?度?/g, ' '));
/** 海外展示会の一覧に、同じ展示会（同じ年）があれば返す */
export function sameFair(name, fairs) {
  const t = noYear(name), y = nf(name).match(/20\d\d/)?.[0]; if (!t) return null;
  return fairs.filter((f) => { const k = noYear(f.name); return k.length >= 4 && t.includes(k) && (!y || String(f.start || f.name).includes(y) || nf(f.name).includes(y)); }).sort((a, b) => noYear(b.name).length - noYear(a.name).length)[0] || null;
}
const ym = (s) => { const m = nf(s).match(/(20\d\d)年\s*(\d{1,2})月/); return m ? iso(+m[1], +m[2], 1) : ''; };
/** どこに出すか：now＝募集中・fair＝展示会の出展募集・ask＝締切を確かめる・likely＝たぶん終わり・over＝終わった。why は、そう分けた理由 */
export function sort(c, today, fairs = []) {
  const p = parse(c); const R = (g, why) => ({ ...p, g, why });
  if (p.over) return R('over', '「募集終了」か「結果」のお知らせ'); if (p.due && p.due < today) return R('over', '締切が過ぎた');
  if (p.kind === '展示会') {
    const f = sameFair(p.name, fairs); if (f) p.fair = { name: f.name, start: f.start || '', end: f.end || '' }; const start = f?.start || ym(p.name), end = f?.end || f?.start || ''; const y = +(nf(p.name).match(/20\d\d/)?.[0] || 0), now = +today.slice(0, 4);
    if (f && f.status === '受付終了') return R('over', '出展の募集は締め切られた'); const due = p.due || (f && applyOf(f)?.due && applyOf(f).date) || ''; if (due) { p.due = due; return due < today ? R('over', '申込の締切が過ぎた') : R('now', ''); }
    if (end && end < today) return R('over', '展示会が終わった'); if (y && y < now) return R('over', '展示会が終わった');
    if (start && daysTo(start, today) < 60) return R('likely', '開催まで2か月を切っている'); if (!start && y === now && +today.slice(5, 7) >= 10) return R('likely', '今年の展示会'); return R('fair', '');
  }
  if (p.due) return R('now', ''); if (p.posted && daysTo(p.posted, today) < -60) return R('likely', '掲載から2か月以上たっている');
  const fy = [...nf(c.title).matchAll(/(?:令和\s*(\d{1,2})|(20\d\d))\s*年度/g)].map((m) => (m[1] ? +m[1] + 2018 : +m[2])); const cur = +today.slice(0, 4) - (+today.slice(5, 7) < 4 ? 1 : 0);
  if (!p.posted && fy.length && Math.max(...fy) < cur) return R('likely', '前の年度の公募'); return R('ask', '');
}
const ORDER = ['now', 'ask', 'fair', 'likely', 'over'];
/** 同じお知らせ（題名の後ろの「～…～」だけがちがう）は1つにまとめる。並びは、合いそうな順 → 締切・会期が近い順 → 新しい順 */
export function board(rows, today, fairs = []) {
  const m = new Map(); for (const c of rows) { const x = sort(c, today, fairs); const k = `${c.source_label}|${plain(x.name.replace(/[~〜～].*[~〜～]$/, ''))}|${x.due}|${x.posted}`; const had = m.get(k); if (had) { had.ids.push(c.id); had.fit = Math.min(had.fit, x.fit); if (x.name.length < had.name.length) had.name = x.name; } else m.set(k, { ...x, ids: [c.id], link: c.link, source: c.source_label, pref: c.pref, found: (c.found_at || '').slice(0, 10) }); }
  const out = Object.fromEntries(ORDER.map((g) => [g, []])); for (const x of m.values()) out[x.g].push(x);
  for (const g of ORDER) out[g].sort((a, b) => b.fit - a.fit || (a.due || a.fair?.start || '9').localeCompare(b.due || b.fair?.start || '9') || (b.posted || '').localeCompare(a.posted || '') || a.name.localeCompare(b.name, 'ja'));
  return out;
}
/** 赤い数字に出す、見る必要のある件数 */
export const toLook = (b) => b.now.length + b.ask.length + b.fair.length;
/** 定期チェック：はじめから終わっているものは入れない（推測の「たぶん終わり」は入れる） */
export const alreadyOver = (row, today) => sort(row, today).g === 'over';
