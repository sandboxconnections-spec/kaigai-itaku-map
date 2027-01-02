// 海外ニュースの自動の取り込み（v57・v58）：月2回の下調べが news-inbox の枝に置いた文を読み、「未確認」として社内ツールのデータベースに足す
// 使い方：node scripts/news_intake.mjs <置き場のフォルダ> [--dry-run]（.github/workflows/news.yml が毎朝動かす。新しいものが無ければ何もしない）
// 置き場の文は「データ」としてだけ読む（プログラムは main のものを使う）。確認済みにするのは、必ず人
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { lack, parse } from '../app/news_stock.js';
import { daysBetween, need, rest, todayJst } from './lib.mjs';

export const KEEP_DAYS = 45, FILE_MAX = 200_000, ITEM_MAX = 60;
export const nameOk = (f, today) => { const m = f.match(/^(20\d\d-\d\d-\d\d)\.txt$/); if (!m || Number.isNaN(Date.parse(m[1]))) return false; const d = daysBetween(m[1], today); return d >= -1 && d <= KEEP_DAYS; };
/** 足すもの。前に入ったものは、国と出典のリンクで見分ける（人が見出しを直したあとに、もう一度入らないように） */
export function pickNew(text, have, today) {
  const old = new Set(have.map((x) => `${x.country} ${x.source_url}`)), ok = [], ng = []; let same = 0; const seen = new Set();
  for (const x of parse(text).slice(0, ITEM_MAX)) { const why = lack(x, today); if (why) { ng.push(`${x.country || '国がない'}：${(x.title || '見出しがない').slice(0, 40)}（${why}）`); continue; } const k = `${x.country} ${x.source_url} ${x.title}`; if (old.has(`${x.country} ${x.source_url}`) || seen.has(k)) { same += 1; continue; } seen.add(k); ok.push(x); }
  return { ok, ng, same };
}
async function main() {
  const [dir] = process.argv.slice(2).filter((a) => !a.startsWith('--')), dry = process.argv.includes('--dry-run'), today = todayJst(); if (!dry) need('SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY');
  const files = (await readdir(dir || '.').catch(() => [])).filter((f) => nameOk(f, today)).sort(); if (!files.length) { console.log('新しい下調べはない'); return; }
  let have = [];
  if (!dry) { try { have = await rest('news_items?select=country,source_url&limit=5000&order=created_at.desc'); } catch (e) { if (/PGRST205|42P01|permission denied/.test(e.message)) { console.log('データベースの準備（v57・v58）がまだなので、何もしない'); return; } throw e; } }
  let n = 0;
  for (const f of files) {
    const text = await readFile(join(dir, f), 'utf8'); if (text.length > FILE_MAX) { console.log(`::warning::${f}：長すぎるので読まない`); continue; }
    const r = pickNew(text, have, today); let add = 0;
    for (const x of r.ok) { if (!dry) { const got = await rest('news_items?on_conflict=country,source_url,title&select=id', { method: 'POST', prefer: 'return=representation,resolution=ignore-duplicates', body: x }); if (!got?.length) continue; } add += 1; }
    have.push(...r.ok); n += add; console.log(`${f}：入れた ${add}件・もうある ${r.same}件・入れられない ${r.ng.length}件`); for (const w of r.ng) console.log(`::warning::${f}：${w}`);
  }
  console.log(`合わせて ${n}件を「未確認」で入れた`);
}
if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) await main();
