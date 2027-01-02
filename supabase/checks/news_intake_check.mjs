// 海外ニュースの自動の取り込み（scripts/news_intake.mjs）：node supabase/checks/news_intake_check.mjs
import assert from 'node:assert/strict';
import { createServer } from 'node:http'; import { mkdtempSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { promisify } from 'node:util'; import { execFile } from 'node:child_process';
import { ITEM_MAX, nameOk, pickNew } from '../../scripts/news_intake.mjs';
import { SAMPLE_TEXT } from '../../app/news_stock.js';
let n = 0; const t = async (name, f) => { await f(); n += 1; console.log('OK', name); }; const T = '2027-01-15', item = (i, o = {}) => Object.entries({ 国: 'タイ', 分野: 'ほか', 日付: '2027-01-10', 状態: '決まったこと', 見出し: `見出し${i}`, 要点: '要点', 影響: '', 出典: `見本 https://example.com/${i}`, ...o }).map(([k, v]) => `${k}：${v}`).join('\n');
await t('読むのは、日付の名前の文だけ。45日より古いもの・別の名前は読まない', () => { for (const [f, ok] of [['2027-01-15.txt', 1], ['2027-01-16.txt', 1], ['2026-12-01.txt', 1], ['2026-11-01.txt', 0], ['2027-02-01.txt', 0], ['../2027-01-15.txt', 0], ['2027-01-15.js', 0], ['2027-13-45.txt', 0]]) assert.equal(nameOk(f, T), !!ok, f); });
await t('足すもの：足りない行は理由つきで外す・同じものは1つ', () => { const r = pickNew([item(1), item(1), item(2, { 出典: '見本 http://example.com/2' }), SAMPLE_TEXT].join('\n\n'), [], T); assert.deepEqual([r.ok.length, r.same, r.ng.length], [2, 1, 1]); assert.match(r.ng[0], /https/); });
await t('前に入ったものは、見出しが人に直されていても入り直さない。同じ出典の2件は、はじめは両方入る', () => { const two = [item(1), item('1b', { 出典: '見本 https://example.com/1' })].join('\n\n'); assert.equal(pickNew(two, [], T).ok.length, 2); assert.equal(pickNew(two, [{ country: 'タイ', source_url: 'https://example.com/1' }], T).ok.length, 0); });
await t('1つの文から入れるのは60件まで', () => assert.equal(pickNew(Array.from({ length: 80 }, (_, i) => item(i)).join('\n\n'), [], T).ok.length, ITEM_MAX));
await t('入れる列は決まったものだけ（状態・確認した人は送らない）', () => assert.deepEqual(Object.keys(pickNew(SAMPLE_TEXT, [], T).ok[0]).sort(), ['body', 'country', 'effect', 'happened_on', 'source_name', 'source_url', 'stage', 'title', 'topic']));
// 偽の Supabase で通しで動かす
const run = promisify(execFile); const db = []; let mode = ''; const posts = [];
const s = createServer((q, r) => { let b = ''; q.on('data', (c) => { b += c; }).on('end', () => { r.setHeader('content-type', 'application/json'); if (mode === 'none') { r.statusCode = 404; r.end('{"code":"PGRST205","message":"no table"}'); return; } if (q.method === 'GET') { r.end(JSON.stringify(db)); return; } const x = JSON.parse(b); posts.push([q.url, x]); db.push(x); r.statusCode = 201; r.end('[{"id":"a"}]'); }); }); await new Promise((ok) => s.listen(0, ok));
const dir = mkdtempSync(join(tmpdir(), 'nw')); const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); writeFileSync(join(dir, `${today}.txt`), [SAMPLE_TEXT, item(9, { 日付: '2026-12-20' })].join('\n\n')); writeFileSync(join(dir, 'README.md'), '国：タイ');
const go = async (d = dir) => (await run('node', [new URL('../../scripts/news_intake.mjs', import.meta.url).pathname, d], { env: { ...process.env, SUPABASE_URL: `http://127.0.0.1:${s.address().port}`, SUPABASE_SERVICE_ROLE_KEY: 'test', NO_PROXY: '127.0.0.1' } })).stdout;
await t('通し：2件入り、もう一度動かしても増えない', async () => { assert.match(await go(), /合わせて 2件/); assert.equal(posts.length, 2); assert.match(await go(), /もうある 2件[\s\S]*合わせて 0件/); assert.equal(posts.length, 2); });
await t('文が無いとき・データベースの準備がまだのときは、何もせずに終わる', async () => { assert.match(await go(join(dir, 'none')), /新しい下調べはない/); mode = 'none'; assert.match(await go(), /準備（v57・v58）がまだ/); });
s.close(); console.log(`${n}本すべて通った`);
