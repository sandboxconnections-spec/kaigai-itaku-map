// 今週の目安（app/student/week.js）の確かめ：node supabase/checks/week_check.mjs
import assert from 'node:assert/strict';
import { weekPlan, weekStart } from '../../app/student/week.js';
let c = 0; const t = (name, f) => { f(); c++; console.log('○', name); };
const T = (task_key, kind, goal, record_count = 0) => ({ task_key, kind, goal, record_count });
const day = '2026-12-30';   // 水曜
const row = (p, k) => p.rows.find((r) => r.kind === k);
t('週は月曜始まり', () => { assert.equal(weekStart('2026-12-28'), '2026-12-28'); assert.equal(weekStart('2026-12-30'), '2026-12-28'); assert.equal(weekStart('2027-01-03'), '2026-12-28'); });
t('残りを、帰国の7日前までの週で割る', () => { const p = weekPlan({ tasks: [T('a', '店頭調査', 15), T('b', 'インタビュー', 35), T('x', '机上調査', 6)], returnDate: '2027-02-14', day }); assert.equal(p.state, 'ok'); assert.equal(p.weeks, 6); assert.equal(row(p, '店頭調査').target, 3); assert.equal(row(p, 'インタビュー').target, 6); assert.equal(p.rows.length, 2); assert.equal(p.last, '2027-02-07'); });
t('今週入れた分が、目安から減る（目安そのものは動かない）', () => { const p = weekPlan({ tasks: [T('a', '店頭調査', 15, 2)], logs: [{ key: 'a', day: '2026-12-28' }, { key: 'a', day: '2026-12-30' }], returnDate: '2027-02-14', day }); assert.deepEqual([row(p, '店頭調査').target, row(p, '店頭調査').did, row(p, '店頭調査').todo], [3, 2, 1]); });
t('先週の記録は、今週の分に数えない', () => assert.equal(row(weekPlan({ tasks: [T('a', '店頭調査', 5, 1)], logs: [{ key: 'a', day: '2026-12-27' }], returnDate: '2027-02-14', day }), '店頭調査').did, 0));
t('課題が付いていない記録は数えない', () => assert.equal(row(weekPlan({ tasks: [T('a', '店頭調査', 5)], logs: [{ key: null, day }], returnDate: '2027-02-14', day }), '店頭調査').did, 0));
t('目標をこえた課題は、ほかの課題の残りを減らさない', () => assert.equal(row(weekPlan({ tasks: [T('a', 'インタビュー', 5, 9), T('b', 'インタビュー', 5)], returnDate: '2027-02-14', day }), 'インタビュー').left, 5));
t('次に記録する課題は、まだ残りのある最初のもの', () => assert.equal(row(weekPlan({ tasks: [T('a', 'インタビュー', 5, 5), T('b', 'インタビュー', 5)], returnDate: '2027-02-14', day }), 'インタビュー').next, 'b'));
t('帰国が近いときは、残りをすべて今週にする', () => { const p = weekPlan({ tasks: [T('a', '店頭調査', 4)], returnDate: '2027-01-05', day }); assert.equal(p.weeks, 1); assert.equal(row(p, '店頭調査').target, 4); assert.equal(p.last, day); });
t('量が多すぎるときは印を付ける', () => { assert.equal(weekPlan({ tasks: [T('a', '店頭調査', 50)], returnDate: '2027-01-26', day }).heavy, true); assert.equal(weekPlan({ tasks: [T('a', '店頭調査', 12)], returnDate: '2027-02-14', day }).heavy, false); });
t('そのほかの状態', () => { const a = [T('a', '店頭調査', 4)]; assert.equal(weekPlan({ tasks: [T('x', '机上調査', 3)], day }).state, 'none'); assert.equal(weekPlan({ tasks: a, day }).state, 'nodate'); assert.equal(weekPlan({ tasks: a, returnDate: '2026-12-29', day }).state, 'over'); assert.equal(weekPlan({ tasks: [T('a', '店頭調査', 4, 4)], returnDate: '2027-02-14', day }).state, 'done'); });
t('今週の分が済んだ', () => assert.equal(weekPlan({ tasks: [T('a', '店頭調査', 12, 2)], logs: [{ key: 'a', day }, { key: 'a', day }], returnDate: '2027-02-14', day }).clear, true));
console.log(`${c}本すべて通った`);
