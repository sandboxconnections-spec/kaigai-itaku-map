// 店頭価格からの逆算（受付表 No.153）の試験：node supabase/checks/price_back_check.mjs
import { backPrice, resultHtml, FIELDS } from '../../app/price_back.js';
let ng = 0; const eq = (n, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) ng++; console.log(ok ? 'OK' : 'NG', n, ok ? '' : `${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); };
const v = { shelf: '214', rate: '5', vat: '7', retail: '40', importer: '25', duty: '12.5', freight: '100' }; const r = backPrice(v);
// 214×5＝1,070 → 税抜 1,000 → 小売へ 600 → 輸入の着値 450 → CIF 400 → 出し値 300
eq('手で計算した例と同じ', [r.rows.map(([, y]) => y), r.out, r.times], [[1070, -70, -400, -150, -50, -100], 300, 3.6]);
eq('段を足すと出し値になる', r.rows.reduce((a, [, y]) => a + y, 0), r.out);
eq('全角・カンマも読む', backPrice({ ...v, shelf: '２１４', freight: '1,00' }).out, 300);
eq('1つでも空なら出さない', FIELDS.map(([k]) => backPrice({ ...v, [k]: '' })), FIELDS.map(() => null));
eq('ありえない値は出さない', [backPrice({ ...v, retail: '100' }), backPrice({ ...v, shelf: '0' }), backPrice({ ...v, duty: '-1' }), backPrice({ ...v, rate: 'abc' })], [null, null, null, null]);
eq('関税・VAT が 0 でも計算できる', backPrice({ ...v, vat: '0', duty: '0' }).out, Math.round(1070 * 0.6 * 0.75 - 100));
eq('残らないときは注意を出す', /残らない/.test(resultHtml(backPrice({ ...v, freight: '500' }))), true);
console.log(ng ? `NG ${ng}` : 'すべてOK'); process.exit(ng ? 1 : 0);
