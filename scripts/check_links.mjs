// 公募ページのリンク切れを確かめる：国内自治体案件（cases）の URL を1つずつ開き、
// 無くなっていたら link_state='gone' と記録する。画面は、そのときだけ「公募ページは無くなった」と出す。
// 使い方：node scripts/check_links.mjs [--dry-run]
//   --dry-run：dev-data/seed.json の URL を確かめて結果を出すだけ（鍵は要らない・何も書かない）
import { readFile } from 'node:fs/promises';
import { need, rest } from './lib.mjs';
import { UA, gate } from './robots.mjs';

const may = gate();   // 相手のサイトの robots.txt を守る。断られた所は「分からない」のまま、前の記録を残す
const GONE = [404, 410];
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

// 'ok'＝開けた／'gone'＝ページが無い（404・410 だけ）／'unsure'＝開けないが、無くなったとは言い切れない（混雑・自動の確認を断るサイトなど）
export function stateOf({ status, from, to } = {}) {
  if (GONE.includes(status)) return 'gone';
  if (!(status >= 200 && status < 300)) return 'unsure';
  // 深いページを開いたのにトップへ送られた＝元のページは無い可能性が高いが、言い切らない
  if (from && to) {
    const a = new URL(from); const b = new URL(to);
    if (a.pathname.length > 1 && /^\/(index\.html?)?$/.test(b.pathname)) return 'unsure';
  }
  return 'ok';
}

async function open(url) {
  if (!(await may(url))) return { status: 0, why: 'robots.txt' };
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
    await res.body?.cancel();
    return { status: res.status, from: url, to: res.url };
  } catch (err) { return { status: 0, why: err.cause?.code || err.name }; }
}

async function main() {
  const dry = process.argv.includes('--dry-run');
  let cases;
  if (dry) cases = JSON.parse(await readFile(new URL('../dev-data/seed.json', import.meta.url), 'utf8')).cases;
  else {
    need('SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY');
    try { cases = await rest('cases?select=id,title,url,link_state&order=id'); }
    catch (err) { if (/column [\w."]*link_state/.test(err.message)) { console.log('v37 がまだなので、リンクの確かめは飛ばす'); return; } throw err; }
  }
  const by = new Map(); // 同じ URL は1回だけ開く
  for (const c of cases) if (/^https:\/\//.test(c.url || '')) by.set(c.url, [...(by.get(c.url) || []), c]);
  const n = { ok: 0, gone: 0, unsure: 0 };
  for (const [url, cs] of by) {
    let r = await open(url); let st = stateOf(r);
    if (st !== 'ok' && r.why !== 'robots.txt') { await wait(3000); r = await open(url); st = stateOf(r); } // 1回の失敗で決めない
    n[st] += cs.length;
    if (st !== 'ok') console.log(`${st === 'gone' ? '無い    ' : '分からない'} ${r.status || r.why}｜${cs.map((c) => c.title).join('／')}｜${url}`);
    // 'unsure' は前の記録を残す（混雑の日に「無い」や「ある」を書き換えない）
    if (!dry && st !== 'unsure') for (const c of cs) await rest(`cases?id=eq.${encodeURIComponent(c.id)}`, { method: 'PATCH', prefer: 'return=minimal', body: { link_state: st, link_checked_at: new Date().toISOString() } });
    await wait(500);
  }
  console.log(`公募ページ ${by.size}：開けた ${n.ok}件・無い ${n.gone}件・分からない ${n.unsure}件`);
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) await main();
