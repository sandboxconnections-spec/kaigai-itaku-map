// 月1回の共有・納品前の確認の決まりの試験：node supabase/checks/monthly_check.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shiftMonth, monthRow, monthSort, monthText, recDay } from '../../app/monthly.js';
import { DITEMS, SIDES2, finishNote, sideDone, waiting, stateText } from '../../app/delivery.js';
let n = 0; const t = (name, f) => { f(); n++; console.log('○', name); };
const all = DITEMS.map((x) => x.id); const p = { id: 'p1', client_name: '見本', stage: 'STEP5', next_action: '見積を送る', next_action_date: '2026-12-28', amount_man: 100 };
const base = { p, steps: [{ step: 5, end_date: '2026-12-15', status: '進行中' }], tasks: [], records: [], month: '2026-12', today: '2026-12-26', checks: [] };
t('月の行き来：年をまたぐ', () => { assert.equal(shiftMonth('2026-12', 1), '2027-01'); assert.equal(shiftMonth('2027-01', -1), '2026-12'); });
t('遅れの日数：終わりの予定日を過ぎ、まだ報告していないときだけ', () => {
  assert.equal(monthRow(base).lateDays, 11);
  assert.equal(monthRow({ ...base, today: '2026-12-15' }).lateDays, 0);
  assert.equal(monthRow({ ...base, steps: [{ step: 5, end_date: '2026-12-15', status: '報告済み' }] }).lateDays, 0);
  assert.equal(monthRow({ ...base, steps: [] }).lateDays, 0);
});
t('その月の記録だけを数え、差し戻しは数えない。日付が無ければ入れた日（日本時間）', () => {
  assert.equal(recDay({ created_at: '2026-11-30T16:00:00Z' }), '2026-12-01');
  const r = monthRow({ ...base, records: [{ status: '確認済み', recorded_on: '2026-12-02', findings: 'a' }, { status: '未確認', created_at: '2026-11-30T16:00:00Z', findings: 'b' }, { status: '差し戻し', recorded_on: '2026-12-03' }, { status: '確認済み', recorded_on: '2026-11-30', findings: 'c' }] });
  assert.deepEqual([r.count, r.ok, r.found.map((x) => x.findings)], [2, 1, ['a']]);   // 未確認の中身は会議の画面に出さない
});
t('確認事項：期限切れと、これからを分ける', () => {
  const r = monthRow({ ...base, tasks: [{ title: 'x', due: '2026-12-25', status: '要確認' }, { title: 'y', due: '2026-12-26', status: '対応中' }, { title: 'z', due: '2026-12-01', status: '完了' }, { title: 'w', due: null, status: '要確認' }] });
  assert.deepEqual([r.lateTasks.map((x) => x.title), r.nextTasks.map((x) => x.title)], [['x'], ['y', 'w']]);
});
t('並び：遅れている企業が先', () => { const a = { lateDays: 0, lateTasks: [], step: 5 }, b = { lateDays: 3, lateTasks: [], step: 2 }, c = { lateDays: 0, lateTasks: [1], step: 1 }; assert.deepEqual([a, b, c].sort(monthSort), [b, c, a]); });
t('納品前の確認：両方が5つとも付けるまで「そろった」にしない', () => {
  const rows = [{ project_id: 'p1', side: SIDES2[0], items: all }, { project_id: 'p1', side: SIDES2[1], items: all.slice(1) }];
  assert.deepEqual(waiting(rows, 'p1'), [SIDES2[1]]); assert.equal(sideDone(undefined), false); assert.equal(stateText(rows[1]), '途中（4/5）');
  rows[1].items = all; assert.deepEqual(waiting(rows, 'p1'), []); assert.deepEqual(waiting(rows, 'p2'), SIDES2);
});
t('納品完了の注意：調査中から完了にするときだけ', () => {
  assert.match(finishNote([], 'p1', 'STEP5', '納品完了'), /まだそろっていない/); assert.equal(finishNote([], 'p1', '納品完了', '納品完了'), ''); assert.equal(finishNote([], 'p1', 'STEP4', 'STEP5'), ''); assert.equal(finishNote([], 'p1', '', '納品完了'), '');
  assert.equal(finishNote(SIDES2.map((side) => ({ project_id: 'p1', side, items: all })), 'p1', 'STEP5', '納品完了'), '');
});
t('送る文：課題・決まったこと・遅れが入り、金額は入らない', () => {
  const s = monthText([monthRow({ ...base, note: { issues: '・値段が高い\n\n棚が無い', decided: 'もう1店聞く' } })], '2026-12', (x) => x.client_name);
  for (const w of ['2026年12月', '11日遅れ', '- 値段が高い', '- 棚が無い', '- もう1店聞く', '見積を送る（12/28）', '納品前の確認：まだ']) assert.ok(s.includes(w), w);
  assert.ok(!s.includes('100') && !s.includes('万円'));
});
t('確認の項目：画面と DB で同じ', () => {
  const m = readFileSync(new URL('../v38_share_and_delivery.sql', import.meta.url), 'utf8').match(/t <@ array\[([^\]]+)\]/)[1];
  assert.deepEqual(m.split(',').map((x) => x.trim().replace(/'/g, '')), all);
});
console.log(`${n}本すべて通った`);
