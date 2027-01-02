// 公募の定期チェック：sources.json の公募ページを巡回し、海外展開に関係しそうな新しいリンクを
// 「新着候補」（candidates）に入れる。すでに入っているリンクと、案件に登録済みのURLは飛ばす。
// 使い方：node scripts/crawl.mjs [--dry-run]
import { readFile } from 'node:fs/promises';
import { need, rest } from './lib.mjs';
import { alreadyOver } from '../app/cand_rules.js';
import { withRowDates } from './row_dates.mjs';
import { UA, gate } from './robots.mjs';

const DRY = process.argv.includes('--dry-run');
if (!DRY) need('SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY');

const here = new URL('.', import.meta.url);
const sources = JSON.parse(await readFile(new URL('sources.json', here), 'utf8'));
const seed = JSON.parse(await readFile(new URL('../dev-data/seed.json', here), 'utf8'));
const PREFS = seed.prefs; // 47都道府県名

// 海外展開に関係する語（どれか1つ）と、公募らしさを示す語（どれか1つ）の両方を含むものを拾う
const TOPIC = /海外|輸出|販路|越境|インバウンド|訪日|外国人|国際|展示会|商談会|見本市|プロモーション|EC|台湾|香港|シンガポール|タイ|ベトナム|マレーシア|インドネシア|インド|米国|欧州|中国|韓国|メキシコ|ハラール|ビーガン/;
const CALL = /公募|募集|プロポーザル|企画提案|企画競争|委託|事務局|執行団体|入札|コンペ/;
const may = gate(); const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));   // 相手のサイトの robots.txt を守り、1ページごとに間をあける

async function getHtml(url) {
  if (!(await may(url))) throw new Error('自動で読むことを断っているか、今日は確かめられない（robots.txt）'); await wait(1000);
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html' }, redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const head = buf.subarray(0, 4096).toString('latin1');
  const cs = (res.headers.get('content-type') || '').match(/charset=([\w-]+)/i)?.[1]
    || head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] || 'utf-8';
  let enc = cs.toLowerCase();
  if (['sjis', 'x-sjis', 'shift-jis', 'windows-31j', 'ms932', 'cp932'].includes(enc)) enc = 'shift_jis';
  const utf8 = new TextDecoder('utf-8').decode(buf);
  let txt = utf8;
  try { txt = new TextDecoder(enc).decode(buf); } catch { /* 知らない文字コード */ }
  // 宣言と中身が食い違うページもあるので、文字化けが少ない方を使う
  const bad = (t) => (t.match(/\uFFFD/g) || []).length;
  return bad(utf8) < bad(txt) ? utf8 : txt;
}

function links(html0, base) {
  const html = withRowDates(html0);
  const out = [];
  const re = /<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    const text = m[2].replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    try {
      const u = new URL(m[1], base);
      if (!/^https?:$/.test(u.protocol)) continue;
      out.push({ link: u.href, text });
    } catch { /* 壊れたリンク */ }
  }
  return out;
}

const guessPref = (t, fallback) => { const i = PREFS.findIndex((p) => t.includes(p) || t.includes(p.replace(/[都府県]$/, ''))); return i >= 0 ? String(i + 1).padStart(2, '0') : (fallback || ''); };

const known = new Set();
if (!DRY) {
  for (const r of await rest('candidates?select=link')) known.add(r.link);
  for (const r of await rest('cases?select=url')) if (r.url) known.add(r.url);
} else {
  for (const c of seed.cases) if (c.url) known.add(c.url);
}

const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); let over = 0;   // はじめから終わっているもの（募集終了・採択結果・締切が過ぎた）は入れない
const found = new Map();
const report = [];
for (const s of sources) {
  try {
    const pages = [s.url];
    const html0 = await getHtml(s.url);
    const top = links(html0, s.url);
    if (s.follow) {
      const f = new RegExp(s.follow);
      for (const l of top) if (f.test(l.text) && !pages.includes(l.link) && pages.length < 6) pages.push(l.link);
    }
    let n = 0;
    for (const [i, p] of pages.entries()) {
      let ls = top;
      if (i > 0) { try { ls = links(await getHtml(p), p); } catch (err) { report.push(`失敗 ${s.label} の下のページ ${p}：${err.message}`); continue; } }
      for (const l of ls) {
        if (l.text.length < 8 || l.text.length > 200) continue;
        if (s.pick ? !new RegExp(s.pick).test(l.text) : (!TOPIC.test(l.text) || !CALL.test(l.text))) continue;
        if (known.has(l.link) || found.has(l.link)) continue;
        if (alreadyOver({ title: l.text, link: l.link }, today)) { over++; continue; }
        found.set(l.link, { link: l.link, title: l.text.slice(0, 200), source_label: s.label, pref: guessPref(l.text, s.pref) });
        n++;
      }
    }
    report.push(`OK   ${s.label}：${pages.length}ページ、新着 ${n}件`);
  } catch (err) {
    report.push(`失敗 ${s.label}：${err.message}（URLを確かめて sources.json を直す）`);
  }
}

console.log(report.join('\n')); console.log(`終わっているので入れなかったもの ${over}件`);
const rows = [...found.values()];
if (DRY) { for (const r of rows) console.log(`  + ${r.title}  ${r.link}`); process.exit(0); }
if (rows.length) await rest('candidates?on_conflict=link', { method: 'POST', prefer: 'resolution=ignore-duplicates', body: rows });
console.log(`新着候補に ${rows.length}件 追加`);
