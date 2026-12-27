// まとめて課題を付ける（app/bulk_plan.js）の分け方：node supabase/checks/bulk_plan_check.mjs（文はすべて架空）
import assert from 'node:assert/strict';
import { groupRows, toSave } from '../../app/bulk_plan.js';
let n = 0; const t = (name, f) => { f(); n++; console.log('○', name); };
const P = [{ id: 'b', kind: '机上調査', target: '', topic: '規制・法律（輸入・表示・認証・関税）' }, { id: 'c', kind: '机上調査', target: '', topic: '該当する展示会' }];
const R = [{ id: '1', kind: '机上調査', findings: '見本の展示会は10月', recorded_on: '2026-12-02' }, { id: '2', kind: '机上調査', findings: '輸入には表示が要る', recorded_on: '2026-12-03' }, { id: '3', kind: '机上調査', findings: '写真を見た' }, { id: '4', kind: '机上調査', findings: '関税は30%', recorded_on: '2026-12-01' }];
t('おすすめの課題ごとに、計画の順・日付の順に並ぶ', () => assert.deepEqual(groupRows(R, P).map((g) => [g.item?.id ?? null, g.rows.map((r) => r.id)]), [['b', ['4', '2']], ['c', ['1']], [null, ['3']]]));
t('値札の写真は、商品名に関係なく、店頭で価格を調べる課題に分ける', () => { const shop = { id: 's', kind: '店頭調査', target: '', topic: '競合商品の価格・棚' }; assert.deepEqual(groupRows([{ id: 'photo:1', _obs: true, kind: '店頭調査', findings: '見本の展示会限定みそ' }], [...P, shop]).map((g) => g.item?.id), ['s']); });
t('店頭調査の課題が無い計画では、写真のおすすめを出さない', () => assert.deepEqual(groupRows([{ id: 'photo:1', _obs: true, kind: '店頭調査', findings: 'みそ' }], P).map((g) => g.item), [null]));
t('どの記録も1回だけ出る', () => assert.equal(groupRows(R, P).flatMap((g) => g.rows).length, R.length));
t('計画が無くても落ちない', () => assert.deepEqual(groupRows(R, []).map((g) => g.item), [null]));
t('選んだ分だけを、課題ごとに分ける', () => { const s = toSave(new Set(['1', '2', '4']), new Map([['1', 'c'], ['2', 'b'], ['3', 'b'], ['4', 'b']])); assert.deepEqual([...s.by], [['c', ['1']], ['b', ['2', '4']]]); assert.equal(s.n, 3); });
t('課題が決まっていない記録は保存しない', () => { const s = toSave(new Set(['1', '3']), new Map([['1', 'c'], ['3', '']])); assert.equal(s.n, 1); assert.deepEqual(s.missing, ['3']); });
t('何も選んでいなければ0件', () => assert.equal(toSave(new Set(), new Map([['1', 'c']])).n, 0));
console.log(`${n}本すべて通った`);
