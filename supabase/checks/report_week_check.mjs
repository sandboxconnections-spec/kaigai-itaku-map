// 活動報告の週の表（app/report_week.js）の確かめ：node supabase/checks/report_week_check.mjs
import assert from 'node:assert/strict';
import { monday, shift, weekDays, cellState, weekRows } from '../../app/report_week.js';
let c = 0; const t = (name, f) => { f(); c++; console.log('○', name); };
t('月曜から日曜まで', () => { assert.equal(monday('2026-12-27'), '2026-12-21'); assert.equal(monday('2026-12-21'), '2026-12-21'); const w = weekDays('2026-12-28'); assert.deepEqual([w[0].day, w[0].wd, w[6].day, w[6].wd], ['2026-12-28', '月', '2027-01-03', '日']); assert.equal(shift('2027-01-01', -1), '2026-12-31'); });
const st = (o) => cellState({ day: '2026-12-23', today: '2026-12-25', ...o });
t('マスの状態', () => { assert.equal(st({}), 'miss'); assert.equal(st({ report: {} }), 'rep'); assert.equal(st({ report: { is_off: true } }), 'off'); assert.equal(st({ day: '2026-12-25' }), 'yet'); assert.equal(st({ day: '2026-12-26' }), 'future'); });
t('登録の前と帰国のあとは、報告なしと出さない', () => { assert.equal(st({ start: '2026-12-24' }), 'out'); assert.equal(st({ ret: '2026-12-22' }), 'out'); assert.equal(st({ ret: '2026-12-23' }), 'miss'); });
const S = [{ id: 'a', active: true, return_date: '2027-01-26' }, { id: 'b', active: true }, { id: 'c', active: false }, { id: 'd', active: true, return_date: '2026-12-01' }];
const rep = (student_id, report_date, is_off = false) => ({ student_id, report_date, is_off, body: 'x' });
const W = (o = {}) => weekRows({ students: S, reports: [rep('a', '2026-12-21'), rep('a', '2026-12-22', true)], hasProject: (id) => id === 'a', from: '2026-12-21', todayOf: () => '2026-12-24', ...o });
t('担当のある学生を先に、止めた学生と帰国した学生は出さない', () => { const w = W(); assert.deepEqual(w.rows.map((r) => r.s.id), ['a']); assert.deepEqual(w.rest.map((r) => r.s.id), ['b']); });
t('担当が無くても、報告した学生は表に出す', () => assert.deepEqual(W({ reports: [rep('b', '2026-12-21')] }).rows.map((r) => r.s.id), ['a', 'b']));
t('報告した日を数える（休みも報告・今日とこれからは数えない）', () => { const r = W().rows[0]; assert.deepEqual([r.done, r.due], [2, 3]); });
t('出張は、はじめの日から終わりの日まで出す（差し戻しは出さない）', () => { const trip = { student_id: 'a', trip_date: '2026-12-23', trip_date_end: '2026-12-24', status: '承認' }; const n = (x) => W({ trips: [x] }).rows[0].cells.map((k) => k.trips.length).join(''); assert.equal(n(trip), '0011000'); assert.equal(n({ ...trip, trip_date_end: null }), '0010000'); assert.equal(n({ ...trip, status: '差し戻し' }), '0000000'); });
t('締切と帰国日', () => { const r = W({ from: '2027-01-25', deadlines: [{ student_id: 'a', due_on: '2027-01-25', title: '報告' }] }).rows[0]; assert.equal(r.cells[0].due.length, 1); assert.equal(r.cells[1].back, true); assert.equal(r.cells[2].state, 'out'); });
t('今日は、学生の現地の日付で決まる', () => { const w = W({ hasProject: () => true, todayOf: (id) => (id === 'a' ? '2026-12-24' : '2026-12-23') }); assert.equal(w.rows[0].cells[3].state, 'yet'); assert.equal(w.rows[1].cells[3].state, 'future'); });
console.log(`${c}本すべて通った`);
