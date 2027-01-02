// 展示会の受付の確かめ：ジェトロの募集ページを開き、「募集は締め切りました」と申込の締切を読んで、海外展示会と新着候補に入れる
// 使い方：node scripts/fair_status.mjs（crawl.mjs のあとに動かす）。v49 がまだの DB では何もしない
import { sameFair } from '../app/cand_rules.js';
import { need, rest, todayJst } from './lib.mjs';
import { fairPatch, markTitle, readFair } from './fair_page.mjs';
import { UA, gate } from './robots.mjs';

const may = gate();   // 相手のサイトの robots.txt を守る
const MAX = 150; const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
export const okLink = (u) => /^https:\/\/www\.jetro\.go\.jp\/events\/[\w/-]+\.html$/.test(String(u || '').split('?')[0]);

async function main() {
  need('SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'); const today = todayJst(); const seen = new Map(); const n = { ok: 0, ng: 0, fairs: 0, cands: 0 };
  const read = async (url) => { if (seen.has(url)) return seen.get(url); if (seen.size >= MAX) return null; let r = null; try { if (!(await may(url))) throw new Error('robots.txt'); const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html' }, signal: AbortSignal.timeout(20000) }); if (res.ok) r = readFair(await res.text()); } catch { /* 開けない日は、前の記録を残す */ } n[r ? 'ok' : 'ng']++; seen.set(url, r); await wait(1000); return r; };
  let stop = false; const patch = async (table, id, body) => { try { await rest(`${table}?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', prefer: 'return=minimal', body }); return true; } catch (err) { if (/permission denied|42501/.test(err.message)) { console.log(`v49 がまだなので、${table} は書き直さない`); stop = true; return false; } throw err; } };
  const fairs = (await rest('fairs?select=id,name,start_date,end_date,status,recruit,jetro&kind=eq.展示会&limit=1000')).map((f) => ({ ...f, start: f.start_date, end: f.end_date })); const ahead = fairs.filter((f) => (f.end || f.start || '9') >= today.slice(0, (f.end || f.start || '9').length));
  const fix = async (f, p, link) => { const b = p && fairPatch(f, p, today, link); if (!b || !(await patch('fairs', f.id, { ...b, updated_at: new Date().toISOString() }))) return; console.log(`展示会 ${f.name}：${Object.entries(b).map(([k, v]) => `${k}=${v}`).join('・')}`); Object.assign(f, b); n.fairs++; };
  for (const c of await rest(`candidates?select=id,title,link&state=eq.new&source_label=like.${encodeURIComponent('ジェトロ*')}`)) {
    if (stop) break; if (!okLink(c.link)) continue; const p = await read(c.link); if (!p) continue; const f = sameFair(c.title, ahead); if (f) await fix(f, p, c.link);
    const title = markTitle(c.title, p); if (title !== c.title && title.length <= 300 && await patch('candidates', c.id, { title })) n.cands++;
  }
  for (const f of ahead) { if (stop) break; if (okLink(f.jetro)) await fix(f, await read(f.jetro)); }
  console.log(`募集ページ ${seen.size}：開けた ${n.ok}・開けない ${n.ng}。書き直した：展示会 ${n.fairs}件・新着候補 ${n.cands}件`);
}
if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) await main();
