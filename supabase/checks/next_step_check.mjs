// 「次にやること」とホームの並べ方（app/next_step.js）：node supabase/checks/next_step_check.mjs
import assert from 'node:assert/strict';
import { nextSteps, rankItems, shortNames } from '../../app/next_step.js';
let n = 0; const t = (name, f) => { f(); n++; console.log('○', name); };
const base = { stage: 'STEP3', internal: true, type: true, plan: 5, dup: 0, field0: false, unchecked: 0, noItem: 0, asLate: 0, lateTasks: 0, goal: true, dlv: false };
const keys = (o) => nextSteps({ ...base, ...o }).map((x) => x.key);
t('何も残っていなければ空', () => assert.deepEqual(keys({}), []));
t('計画が無いのが、いちばん先', () => assert.deepEqual(keys({ plan: 0, lateTasks: 3, goal: false, unchecked: 2 }), ['plan', 'unchecked', 'late', 'goal']));
t('現地の調査が0件は、記録の整理より先。重なりは頼む前にまとめる', () => assert.deepEqual(keys({ dup: 4, field0: true, noItem: 17, unchecked: 5 }), ['dup', 'field0', 'unchecked', 'noitem']));
t('運営でない人には、重なり・出した課題を出さない。学生に頼むとも書かない', () => { assert.deepEqual(keys({ internal: false, dup: 4, asLate: 1, field0: true }), ['field0']); assert.equal(nextSteps({ ...base, internal: false, field0: true })[0].btn, '計画を見る'); });
t('段階に合わないことは出さない', () => { assert.deepEqual(keys({ stage: 'STEP1', plan: 0, goal: false, type: false }), ['type']); assert.deepEqual(keys({ stage: 'STEP5', goal: false, type: false, plan: 0, dlv: true }), ['dlv']); assert.deepEqual(keys({ stage: '納品完了', plan: 0, unchecked: 3 }), []); assert.deepEqual(keys({ stage: '契約', plan: 0 }), ['start']); });
t('まだ欄が無いとき（null）は、決めていないと言わない', () => assert.deepEqual(keys({ stage: 'STEP2', type: null, goal: null }), []));
t('ホーム：学生の安否がいちばん上。期限切れ → 今日 → 時間のあるとき', () => { const g = rankItems(['nogoal', 'noitem', 'late', 'gap', 'inbox', 'field0'].map((k) => ({ k, n: 1 }))); assert.deepEqual(g.map((x) => [x.name, x.rows.map((r) => r.k).join()]), [['まず確かめる', 'gap,late'], ['今日すすめる', 'field0,noitem'], ['時間のあるとき', 'nogoal,inbox']]); });
t('決まりに無いものも、消えずに出る', () => assert.deepEqual(rankItems([{ k: 'shiranai', n: 1 }]).map((x) => [x.name, x.rows[0].act]), [['今日すすめる', '開く']]));
t('名前は2つまで', () => { assert.equal(shortNames('A、B、C、D'), 'A・B ほか2社'); assert.equal(shortNames('A'), 'A'); assert.equal(shortNames(''), ''); });
console.log(`${n}本すべて通った`);
