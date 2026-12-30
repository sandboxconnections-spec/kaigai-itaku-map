// ジェトロの出展募集のページを読む：募集が終わっているか・申込の締切はいつか（AI は使わない）
import { datesIn } from '../app/cand_rules.js';

const text = (h) => h.replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|li|dt|dd|tr|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').normalize('NFKC').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n');
/** closed＝「募集は締め切りました」・due＝申込の締切（YYYY-MM-DD。延長されていれば後ろの日付） */
export function readFair(html) {
  let t = text(html.replace(/^[\s\S]*?<body\b[^>]*>/i, '')); const top = t.search(/\[[^\]\n]{0,12}募集\]/); if (top > 0) t = t.slice(top); const end = t.search(/お問い合わせ先|お問合せ先/); if (end > 0) t = t.slice(0, end);
  const closed = /(募集|申し?込み?|受付)(受付)?(は|を)(締め?切りました|締め?切らせていただきました|終了(しました|いたしました|しています))/.test(t);   // 「募集を終了することがあります」のような注意書きは拾わない
  const due = [];
  for (const m of t.matchAll(/お?申し?込み?(?:受付)?の?(?:締め?切り?|期限)(?:日)?(?:を|は)?[、:\s]*([^\n]{0,60})/g)) { const d = datesIn(m[1])[0]; if (d) due.push(d); }
  return { closed, due: due.sort().at(-1) || '' };
}
const ja = (d) => { const [y, m, x] = d.split('-').map(Number); return `${y}年${m}月${x}日`; };
/** 展示会の行を直す中身。変わらなければ null。分からないことは、前の記録のまま残す */
export function fairPatch(f, p, today, link = '') {
  const status = p.closed || (p.due && p.due < today) ? '受付終了' : p.due ? '受付中' : f.status || ''; const recruit = p.due ? `${ja(p.due)}締切` : f.recruit || ''; const jetro = f.jetro || link; const out = {};
  if (status !== (f.status || '')) out.status = status; if (recruit !== (f.recruit || '')) out.recruit = recruit; if (jetro !== (f.jetro || '')) out.jetro = jetro; return Object.keys(out).length ? out : null;
}
/** 新着候補の題名に、締切か「募集終了」を足す（画面の仕分けが読む）。古い印は付け替える */
export function markTitle(title, p) { const base = title.replace(/\s*【(締切日】[^【]*|募集終了】)\s*$/, ''); return p.closed ? `${base} 【募集終了】` : p.due ? `${base} 【締切日】${ja(p.due)}` : title; }
