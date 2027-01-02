// 海外ニュースのためどころ（v57）：貼った文を読む・足りないもの・報告書と概況報告と新聞に使う形。計算と文字だけの部品（試験：supabase/checks/news_stock_check.mjs）
// 報告書と新聞に使うのは「確認済み」だけ。検討中・見込みのまま90日たったものは、今の状況を確かめるまで自動では使わない
import { hasContact } from './contacts.js';
export const TOPICS = ['税・関税', '規制・認証', '経済・為替', '消費・流通', '労働・ビザ', '展示会', '日系企業', '安全', 'ほか'], STAGES = ['決まったこと', '検討中', '見込み'], STATUSES = ['未確認', '確認済み', '使わない'], OLD_DAYS = 90, REPORT_MAX = 4;
const t = (v) => String(v ?? '').replace(/\s+/g, ' ').trim(), day = (d) => String(d || '').slice(0, 10);
const KEYS = { 国: 'country', 分野: 'topic', 日付: 'happened_on', 状態: 'stage', 見出し: 'title', 要点: 'body', 影響: 'effect', 出典: 'src' };
export const FIELDS = ['country', 'topic', 'happened_on', 'stage', 'title', 'body', 'effect', 'source_name', 'source_url'];
const isoOf = (v) => { const m = String(v || '').normalize('NFKC').match(/(20\d\d)\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})/); if (!m) return ''; const s = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`; const d = new Date(s + 'T00:00:00Z'); return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === s ? s : ''; };
/** 出典の1行 → 名前とリンク。名前の後ろの日付は落とす（日付は別に持つ） */
export const srcOf = (v) => { const s = t(v).replace(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/, '$1 $2'); const u = (s.match(/https?:\/\/[^\s)）」、。]+/) || [''])[0]; return { source_url: u, source_name: t(s.replace(u, '').trim().replace(/[（(]\s*[)）]$/, '').replace(/[（(][^（）()]*\d+[年月日][^（）()]*[)）]$/, '').replace(/[：:]$/, '')) || (u ? (u.match(/^https?:\/\/(?:www\.)?([^/]+)/) || [])[1] || '' : '') }; };
/** 下調べの「取り込み用」の文を読む。1件は「国：」から始まる。太字・箇条書きの印が付いていても、行が折り返していても読む */
export function parse(text) {
  const out = []; let cur = null, last = '';
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const l = raw.replace(/\*\*/g, '').replace(/^[\s>#*・-]+/, '').trim(); if (!l || /^`{3}/.test(raw.trim())) continue; const m = l.match(/^(国|分野|日付|状態|見出し|要点|影響|出典)\s*[：:]\s*(.*)$/);
    if (m) { if (m[1] === '国') { cur = {}; out.push(cur); } if (cur) { cur[KEYS[m[1]]] = m[2]; last = KEYS[m[1]]; } } else if (/^[-=＝―─]+$/.test(l)) last = ''; else if (cur && last) cur[last] += (/[a-z0-9]$/i.test(cur[last]) && /^[a-z0-9]/i.test(l) && last !== 'src' ? ' ' : '') + l;
  }
  return out.map((x) => ({ country: t(x.country), topic: TOPICS.includes(t(x.topic)) ? t(x.topic) : 'ほか', happened_on: isoOf(x.happened_on), stage: STAGES.includes(t(x.stage)) ? t(x.stage) : '検討中', title: t(x.title), body: t(x.body), effect: t(x.effect), ...srcOf(x.src) }));
}
/** 入れられない理由（無ければ空） */
export function lack(x, today) {
  const no = [['country', '国'], ['happened_on', '日付'], ['title', '見出し'], ['body', '要点'], ['source_name', '出典の名前']].filter(([k]) => !t(x[k])).map(([, l]) => l); if (!/^https:\/\/\S+$/.test(x.source_url || '')) no.push('出典のリンク（https）'); if (no.length) return `${no.join('・')}がない`;
  if (x.happened_on > today) return '日付が先の日になっている'; if (x.title.length > 120 || x.body.length > 600 || (x.effect || '').length > 300) return '文が長い（見出し120字・要点600字・影響300字まで）'; if (hasContact([x.title, x.body, x.effect].join('\n'))) return 'メールアドレスか電話番号のようなものが入っている'; return '';
}
export const same = (a, b) => a.country === b.country && a.source_url === b.source_url && a.title === b.title;
/** まとめて入れる前の仕分け：ok＝入れる・dup＝もうある・ng＝直さないと入らない */
export function sortNew(list, have, today) { const ok = [], dup = [], ng = []; for (const x of list) { const why = lack(x, today); if (why) ng.push({ ...x, why }); else if (have.some((y) => same(x, y)) || ok.some((y) => same(x, y))) dup.push(x); else ok.push(x); } return { ok, dup, ng }; }
export const old = (x, today) => x.stage !== '決まったこと' && (Date.parse(today) - Date.parse(day(x.happened_on))) / 864e5 > OLD_DAYS;
const words = (s) => [...new Set(String(s || '').normalize('NFKC').split(/[\s・、,（）()「」／/]+/).map((w) => w.trim()).filter((w) => w.length >= 2))];
/** 報告に使う候補：確認済み・その国・期間の中。商品や見ている品目に近い → 決まったこと → 新しい、の順 */
export function pick(list, { countries, from = '', to = '9999', today, about = '' }) {
  const ws = words(about); const hit = (x) => ws.filter((w) => [x.title, x.body, x.effect].join(' ').normalize('NFKC').includes(w)).length;
  return list.filter((x) => x.status === '確認済み' && countries.includes(x.country) && day(x.happened_on) >= from && day(x.happened_on) <= to).map((x) => ({ ...x, hit: hit(x), old: old(x, today) }))
    .sort((a, b) => a.old - b.old || b.hit - a.hit || (b.stage === '決まったこと') - (a.stage === '決まったこと') || day(b.happened_on).localeCompare(day(a.happened_on)));
}
/** 文の切れ目で、長さに収める（途中で切らない。1文目は必ず残す） */
export const fit = (s, n) => { const a = t(s).match(/[^。]+。?/g) || []; let o = a[0] || ''; for (const x of a.slice(1)) { if ((o + x).length > n) break; o += x; } return o; };
const jd = (d) => { const [y, m, n] = day(d).split('-').map(Number); return `${y}年${m}月${n}日`; };
/** 報告の本文に入れる1行と、出所の1行 */
export const lineOf = (x) => `${x.stage === '決まったこと' ? '' : `（${x.stage}）`}${x.body.replace(/。?$/, '。')}（${jd(x.happened_on)}）`;
export const citeOf = (x) => `${x.source_name}（${jd(x.happened_on)}）${x.source_url}`;
/** 概況報告の本文に、あとから1件足す：その国の「現状」の最後に入れ、出所に番号を付ける。もう入っていれば null */
export function addTo(md, x) {
  const L = String(md || '').split('\n'); const line = lineOf(x), cite = citeOf(x); if (L.some((l) => l.includes(line))) return null;
  const h = L.findIndex((l) => new RegExp(`^## (?:\\d+\\.\\s*)?${x.country.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}の概況`).test(l)); if (h < 0) return null;
  const end = (i) => { let j = i + 1; while (j < L.length && !/^#{2,3} /.test(L[j])) j++; return j; }; let s = L.findIndex((l, i) => i > h && /^### 現状/.test(l)); const sec = L.findIndex((l, i) => i > h && /^## /.test(l)); if (s < 0 || (sec >= 0 && s > sec)) { L.splice(h + 1, 0, '### 現状'); s = h + 1; }
  const nums = L.map((l) => l.match(/^- ［(\d+)］(.*)$/)).filter(Boolean); const had = nums.find((m) => m[2].trim() === cite); const no = had ? had[1] : String(Math.max(0, ...nums.map((m) => +m[1])) + 1);
  let e = end(s); while (e > s + 1 && !L[e - 1].trim()) e--; if (/^- ［書く：[^］]*］$/.test(L[e - 1]) && e - 1 === s + 1) L.splice(e - 1, 1, `- ${line}［${no}］`); else L.splice(e, 0, `- ${line}［${no}］`);
  if (!had) { let p = -1; L.forEach((l, i) => { if (/^- ［\d+］/.test(l)) p = i; }); if (p < 0) { const q = L.findIndex((l) => /^## (?:\d+\.\s*)?前提と出所/.test(l)); if (q < 0) { L.push('', '## 前提と出所'); p = L.length - 1; } else { p = q; while (p + 1 < L.length && /^- (?!「)/.test(L[p + 1])) p++; } } L.splice(p + 1, 0, `- ［${no}］${cite}`); }
  return L.join('\n');
}
/** 調査報告書の「最近の動き」：運営が選んだニュース（4件まで）。確認済みから外れたものは出さない */
export function pageOf(list, picks = [], { product = '', country = '', note = '' } = {}) {
  const rows = picks.map((p) => { const x = list.find((y) => y.id === p.id && y.status === '確認済み'); return x && { id: x.id, when: jd(x.happened_on), title: x.title, stage: x.stage, body: x.body, effect: t(p.why) || x.effect || '', src: `${x.source_name}（${jd(x.happened_on)}）` }; }).filter(Boolean).slice(0, REPORT_MAX);
  return { rows, conclusion: t(note) || (rows.length ? `${country || '現地'}で、${product ? `「${product}」に関わる` : '海外販売に関わる'}動きが${rows.length}つある` : ''), need: rows.filter((r) => !r.effect).length, ok: rows.length > 0 };
}
/** 海外まるごと新聞の記事の形にする。短い文は人が整える */
export const toArticle = (x) => ({ country: x.country, mail_title: x.title.slice(0, 80), mail_text: x.body, title: x.title, text: [x.stage === '決まったこと' ? x.body : `（${x.stage}）${x.body}`, x.effect].filter(Boolean).join('\n\n'), table: '', check: '', sources: `${x.source_name}（${jd(x.happened_on)}） ${x.source_url}` });
/** 下調べに付けてもらう「取り込み用」の形（画面の説明と、月2回の下調べの指示で同じもの） */
export const SAMPLE_TEXT = `国：タイ
分野：税・関税
日付：2026-09-14
状態：決まったこと
見出し：少額の荷物にも関税がかかるようになって、1年近くたちました
要点：2026年1月から、1,500バーツ以下の荷物の免税がなくなりました。
影響：ネット通販や見本の発送で、受け取る人の支払いが増えることがあります。
出典：バンコク週報 https://bangkokshuho.com/thainews-1512/`;
