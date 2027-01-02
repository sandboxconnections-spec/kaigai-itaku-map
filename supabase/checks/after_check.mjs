// 納品のあと（app/after.js・受付表 No.159・237）：node supabase/checks/after_check.mjs
import assert from 'node:assert/strict';
import { addMonths, afterAsk, afterDue, deliveredOn, hasAfter, repeatRates, resultAsk } from '../../app/after.js';
let n = 0; const t = (name, f) => { f(); n += 1; console.log('OK', name); };
const st = (d) => [{ step: 5, report_date: d }], P = { stage: '納品完了', outcome_next: '', outcome_note: '', outcome_meetings: null, outcome_trade_man: null };
t('月の足し算：年をまたぐ・月末・うるう年', () => { assert.equal(addMonths('2026-11-15', 3), '2027-02-15'); assert.equal(addMonths('2026-11-30', 3), '2027-02-28'); assert.equal(addMonths('2027-11-30', 3), '2028-02-29'); assert.equal(addMonths('2026-12-31', 12), '2027-12-31'); });
t('3か月たった日から1年まで知らせる', () => { const d = (x) => !!afterDue(P, st('2026-09-20'), x); assert.ok(!d('2026-12-19')); assert.ok(d('2026-12-20')); assert.ok(d('2027-09-20')); assert.ok(!d('2027-09-21')); });
t('納品した日が無ければ知らせない・終了日でも数える', () => { assert.equal(afterDue(P, [], '2027-01-03'), null); assert.equal(deliveredOn([{ step: 5, end_date: '2026-09-01' }]), '2026-09-01'); });
t('見本・見積もり・成約の件数だけでも、「聞いた」に数える（v59）', () => { for (const k of ['outcome_samples', 'outcome_quotes', 'outcome_deals']) assert.equal(hasAfter({ [k]: 0 }), true, k); assert.equal(hasAfter({ cite: '社名も' }), false); });
t('その後がどれか1つ入っていれば知らせない。商談0件も「聞いた」に数える', () => { for (const x of [{ outcome_next: 'なし' }, { outcome_meetings: 0 }, { outcome_trade_man: 5 }, { outcome_note: '動きなし' }]) { assert.ok(hasAfter({ ...P, ...x })); assert.equal(afterDue({ ...P, ...x }, st('2026-09-20'), '2027-01-03'), null); } });
t('調査中・失注には出さない', () => { for (const stage of ['STEP5', '失注', '保留']) assert.equal(afterDue({ ...P, stage }, st('2026-09-20'), '2027-01-03'), null); });
t('聞く文：国・商品が入り、社内の言葉と名前は入らない', () => { const s = afterAsk({ fiscal_year: 2026, country: 'タイ', product_name: 'みそ', client_name: '○○社' }); assert.match(s, /2026年度のタイでの調査（みそ）/); assert.ok(!/undefined|null|○○社|STEP|SBC/.test(s)); });
t('成果をまとめて聞く文：何年前の調査でも使える・入れる欄と同じものを聞く・使い道を書く', () => {
  const s = resultAsk({ fiscal_year: 2023, country: 'ベトナム', product_name: 'みそ', client_name: '○○社' });
  assert.match(s, /2023年度のベトナムでの調査（みそ）/); assert.ok(!/3か月/.test(s), '納品からの月数を書かない');
  for (const w of ['商談', '見本', '見積もり', '成約', '金額']) assert.ok(s.includes(w), w);
  for (const w of ['社名も書いてよい', '数字だけなら書いてよい', '書かないでほしい']) assert.ok(s.includes(w), w);
  assert.match(s, /実績/); assert.ok(!/undefined|null|○○社|STEP|SBC/.test(s));
  assert.match(resultAsk({}), /^海外での調査では/);
});
const pj = (client_name, fiscal_year, stage = '納品完了', country = 'タイ') => ({ id: client_name + fiscal_year + country, client_name, fiscal_year, stage, country }); const ran = (p) => ['納品完了', 'STEP1', '契約'].includes(p.stage);
t('継続の割合：企業で数える（2か国でも1社）・失注や見込みは数えない', () => { const r = repeatRates([pj('A', 2025), pj('A', 2025, '納品完了', 'インド'), pj('B', 2025), pj('C', 2025), pj('A', 2026, 'STEP1'), pj('B', 2026, '失注'), pj('D', 2026, '契約')], [], 2026, ran); assert.equal(r.length, 1); assert.deepEqual([r[0].y, r[0].base, r[0].kept, r[0].open], [2025, 3, 1, true]); assert.deepEqual(r[0].names, ['A']); });
t('1年とばして戻った企業は、翌年の継続に数えない。1年分だけなら出さない', () => { assert.equal(repeatRates([pj('A', 2024), pj('A', 2026)], [], 2026, ran)[0].kept, 0); assert.deepEqual(repeatRates([pj('A', 2026)], [], 2026, ran), []); });
console.log(`${n}本すべて通った`);
