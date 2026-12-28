// 自動のお知らせ（v43）：画面のまとめ（app/remind.js）と、学生の端末に出る文（app/student/sw.js）：node supabase/checks/remind_check.mjs
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import vm from 'node:vm';
globalThis.document ??= { createElement: () => ({}) };
const { remindGroups, remindHtml, setupText } = await import('../../app/remind.js');
let n = 0; const t = async (name, f) => { await f(); n++; console.log('○', name); };
const row = (id, state, x = {}) => ({ student_id: id, state, missed: 0, sent_at: null, result: '', ...x });
const v = { enabled: false, hour: 18, sent14: 0, back14: 0, rows: [row('a', 'auto'), row('b', 'done'), row('c', 'nopush'), row('d', 'never'), row('e', 'stopped'), row('f', 'home'), row('g', 'never')] }; const ready = { a: 1, b: 2, e: 1, f: 1, g: 1 };
const ids = (a) => a.map((r) => r.student_id).join('');
await t('届く・設定がまだ・7日以上・一度もない、に分かれる。帰国した学生は出さない', () => { const g = remindGroups(v, ready); assert.deepEqual([ids(g.reach), ids(g.noset), ids(g.stopped), ids(g.never), g.total], ['ab', 'cd', 'e', 'dg', 6]); });
await t('v43 が無ければ何も出さない。オンにする前に、届く人数を見せる', () => { assert.equal(remindHtml(null, ready, (x) => x), ''); assert.match(remindHtml(v, ready, (x) => x, true), /もう一度押すと、2人/); assert.doesNotMatch(remindHtml(v, ready, (x) => x), /この14日/); assert.match(remindHtml({ ...v, enabled: true, sent14: 5, back14: 4 }, ready, (x) => x), /5回のうち、その日に報告 <b>4回/); });
await t('LINE で送る文に、名前・番号が入らない', () => { const x = setupText('https://example.invalid/student/'); assert.match(x, /https:\/\/example\.invalid\/student\//); assert.doesNotMatch(x, /さん|2400/); });
// service worker を偽物の端末で動かす
const on = {}, shown = []; let opened = '', wins = [];
vm.runInNewContext(readFileSync(new URL('../../app/student/sw.js', import.meta.url), 'utf8'), { URL, self: { addEventListener: (k, f) => { on[k] = f; }, skipWaiting() {}, clients: { claim() {}, matchAll: async () => wins, openWindow: async (u) => { opened = u; } }, registration: { scope: 'https://example.invalid/student/', showNotification: async (title, o) => { shown.push({ title, ...o }); } } } });
const push = async (d) => { let p; on.push({ data: d === undefined ? null : { json: () => JSON.parse(d) }, waitUntil: (x) => { p = x; } }); await p; return shown.at(-1); };
await t('課題の通知（中身なし）は、今までと同じ文・同じ行き先', async () => { const x = await push(); assert.match(x.body, /新しい課題/); assert.equal(x.data.url, './#tasks'); assert.equal(x.tag, 'crossborder-assignment'); });
await t('報告がまだ・しばらく無い、は別の文。知らない種類やこわれた中身でも止まらない', async () => { assert.match((await push('{"k":"report"}')).body, /本日の活動報告がまだ/); assert.match((await push('{"k":"gap"}')).body, /お変わりない/); assert.match((await push('{"k":"x"}')).body, /新しい課題/); assert.match((await push('こわれた')).body, /新しい課題/); });
await t('押すと、活動報告の画面が開く', async () => { let p; on.notificationclick({ notification: { close() {}, data: { url: './#report' } }, waitUntil: (x) => { p = x; } }); await p; assert.equal(opened, 'https://example.invalid/student/#report'); });
console.log(`${n}本すべて通った`);
