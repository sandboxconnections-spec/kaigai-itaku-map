import { datesIn } from '../app/cand_rules.js';

// 表の行に「公告日・締切日・件名」と日付が2つ並ぶとき（農林水産省）は、後ろの日付を締切として題名に足す
export function withRowDates(html) {
  return html.replace(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi, (tr) => { const cells = [...tr.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => m[1]); const i = cells.findIndex((c) => /<a\b/i.test(c)); if (i < 2) return tr; const d = cells.slice(0, i).map((c) => datesIn(c.replace(/<[^>]+>/g, ''))[0] || ''); const [from, to] = [d[i - 2], d[i - 1]]; if (!from || !to || to < from) return tr; const [y, m, x] = to.split('-').map(Number); return tr.replace(/<\/a>/i, ` 【締切日】${y}年${m}月${x}日</a>`); });
}
