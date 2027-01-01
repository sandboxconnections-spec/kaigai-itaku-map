// 申し込みの期（app/term.js）：node supabase/checks/term_check.mjs
import assert from 'node:assert/strict';
import { termOf } from '../../app/term.js';
import { stName } from '../../app/st_words.js';
const T = (d) => { const t = termOf(d); return [t.open, t.name, t.close, t.left]; };
assert.deepEqual(T('2027-01-01'), [true, '前期', '2027-05-31', 150]); assert.deepEqual(T('2026-12-31'), [true, '前期', '2027-05-31', 151]);
assert.deepEqual(T('2027-05-31'), [true, '前期', '2027-05-31', 0]); assert.deepEqual(T('2027-06-01'), [true, '後期', '2027-09-30', 121]);
assert.deepEqual(T('2027-09-30'), [true, '後期', '2027-09-30', 0]); assert.equal(termOf('2027-10-01').open, false); assert.equal(termOf('2027-11-30').open, false);
assert.match(termOf('2027-10-05').text, /受け付けていない。次は前期（2028年度の調査）：12月1日から/); assert.match(termOf('2027-06-01').text, /後期。締切は9月30日（あと121日）/);
assert.equal(stName('差し戻し'), '再提出'); assert.equal(stName('確認済み'), '確認済み');
console.log('OK 申し込みの期・状態の名前');
