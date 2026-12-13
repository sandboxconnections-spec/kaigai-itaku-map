// 自動処理の道具（scripts/lib.mjs）が、古い形式と新しい形式の鍵のどちらでも正しく送るかの確かめ。本物の鍵・本物のデータベースは使わない
// 使い方：node supabase/checks/lib_key_check.mjs
let seen = null;
globalThis.fetch = async (url, init) => { seen = { url, ...init }; return { ok: true, status: 200, text: async () => '[]' }; };
let ng = 0; const ok = (c, name) => { console.log((c ? 'OK ' : 'NG ') + name); if (!c) ng++; };
const run = async (key, n) => { process.env.SUPABASE_URL = 'https://example.invalid/'; process.env.SUPABASE_SERVICE_ROLE_KEY = key; const m = await import('../../scripts/lib.mjs?n=' + n); seen = null; await m.rest('cases?select=id', { method: 'POST', body: { a: 1 }, prefer: 'return=minimal' }); return seen; };
const old = await run('eyJ-dummy', 1);
ok(old.headers.apikey === 'eyJ-dummy' && old.headers.Authorization === 'Bearer eyJ-dummy', '古い形式：apikey と Authorization の両方（今までと同じ）');
ok(old.url === 'https://example.invalid/rest/v1/cases?select=id' && old.method === 'POST' && old.body === '{"a":1}' && old.headers.Prefer === 'return=minimal' && old.headers['Content-Type'] === 'application/json', '古い形式：送り先・中身・ほかの見出しも今までと同じ');
const neu = await run('sb_secret_dummy', 2);
ok(neu.headers.apikey === 'sb_secret_dummy' && !('Authorization' in neu.headers), '新しい形式：apikey だけ（Authorization は付けない）');
ok(neu.headers.Prefer === 'return=minimal' && neu.body === '{"a":1}', '新しい形式：ほかは同じ');
process.exit(ng ? 1 : 0);
