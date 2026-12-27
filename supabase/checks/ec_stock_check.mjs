// EC の在庫の決まり（app/ec_stock_rules.js）の確かめ：node supabase/checks/ec_stock_check.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KINDS, FLOW, stateOf, needsAlert, toQty, cleanBarcode, barcodeOk, totals, filterRows, wrongSign, qtyOfProduct } from '../../app/ec_stock_rules.js';
const sql = readFileSync(new URL('../v40_ec_stock.sql', import.meta.url), 'utf8');
let n = 0; const t = (name, f) => { f(); n++; console.log('○', name); };
const R = (o) => ({ id: 'a', product_id: 'p1', variant: '', qty: 5, managed: true, alert_on: true, alert_at: 3, ...o });
t('理由の名前と増減が DB と同じ', () => {
  const list = sql.match(/kind in \(('初めの数'[^)]*)\)/)[1]; for (const k of Object.keys(KINDS)) assert.ok(list.includes(`'${k}'`), k);
  const of = (re) => [...sql.match(re)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).sort();
  assert.deepEqual(of(/kind not in \(([^)]*)\) or delta > 0/), Object.keys(KINDS).filter((k) => KINDS[k] > 0).sort());
  assert.deepEqual(of(/kind not in \(([^)]*)\) or delta < 0/), Object.keys(KINDS).filter((k) => KINDS[k] < 0).sort()); assert.ok(FLOW.every((k) => KINDS[k]));
});
t('状態：在庫切れ・少ない・数えない', () => {
  assert.equal(stateOf(R({ qty: 0 })), 'out'); assert.equal(stateOf(R({ qty: 3 })), 'low'); assert.equal(stateOf(R({ qty: 4 })), 'ok');
  assert.equal(stateOf(R({ qty: 3, alert_on: false })), 'ok'); assert.equal(stateOf(R({ qty: 0, managed: false })), 'off');
});
t('知らせるのは、数える・通知が入の商品だけ', () => { assert.ok(needsAlert(R({ qty: 0 }))); assert.ok(!needsAlert(R({ qty: 0, alert_on: false }))); assert.ok(!needsAlert(R({ qty: 0, managed: false }))); assert.ok(!needsAlert(R({}))); });
t('数の読み取り', () => { assert.equal(toQty('12'), 12); assert.equal(toQty('１２'), 12); assert.equal(toQty('0'), 0); for (const x of ['', ' ', '-1', '1.5', 'abc', '100001', null]) assert.equal(toQty(x), null, String(x)); });
t('バーコード', () => { assert.equal(cleanBarcode(' ４９0 001 '), '490001'); assert.ok(barcodeOk('')); assert.ok(barcodeOk('AB-12')); assert.ok(!barcodeOk('あ')); });
t('評価額は買い取りと預かりを分ける・卸値の無い商品は足さない', () => {
  const rows = [R({ qty: 2 }), R({ product_id: 'p2', qty: 3 }), R({ product_id: 'p3', qty: 4 }), R({ product_id: 'p1', qty: 9, managed: false })];
  const x = totals(rows, (p) => ({ p1: 100, p2: 10 }[p] ?? null), (p) => (p === 'p1' ? '買い取り' : '委託'));
  assert.deepEqual(x, { items: 3, qty: 9, out: 0, low: 2, own: 200, held: 30, noCost: 1 });
});
t('さがす・しぼりこむ', () => {
  const rows = [R({ id: '1', variant: '大' }), R({ id: '2', qty: 0 }), R({ id: '3', managed: false })]; const f = (o) => filterRows(rows, o, (r) => `まな板 ${r.variant} ABC`, () => '台所').map((r) => r.id).join('');
  assert.equal(f({}), '12'); assert.equal(f({ q: 'ａｂｃ 大' }), '1'); assert.equal(f({ show: 'low' }), '2'); assert.equal(f({ show: 'off' }), '3'); assert.equal(f({ cat: '衣類' }), '');
});
t('理由と増減が合わない行を見つける', () => { const c = [{ delta: 1 }, { delta: -1 }]; assert.equal(wrongSign('入荷', c).length, 1); assert.equal(wrongSign('販売', c).length, 1); assert.equal(wrongSign('訂正', c).length, 0); });
t('商品ごとの合計', () => { assert.equal(qtyOfProduct([R({}), R({ variant: '大', qty: 2 }), R({ variant: '小', qty: 9, managed: false })], 'p1'), 7); assert.equal(qtyOfProduct([], 'p1'), null); });
console.log(`${n}本すべて通った`);
