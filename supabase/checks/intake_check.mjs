// 企業の受け入れシート（app/intake.js）：node supabase/checks/intake_check.mjs
import assert from 'node:assert/strict';
import { askText, cleanIntake, gateFrom, intakeState } from '../../app/intake.js';
import { suggest } from '../../app/mkt_types.js';
import { nextSteps } from '../../app/next_step.js';
let n = 0; const t = (name, f) => { f(); n++; console.log('○', name); };
const P = { id: 'p', client_name: '見本食品', country: 'タイ', product_name: 'ゆずだれ' };
const full = { aim: '売り込み型', why: '取引先を2社', owner_state: 'いる', owner_role: '営業部 課長', when_state: '進出する日', when_on: '2027-10-01', what_state: '今のまま売る', how_state: '自社で売る', budget: 'ある' };
t('シートが無ければ、目的・担当者・時期が足りない', () => { const s = intakeState(null, P); assert.deepEqual(s.lack, ['目的', '担当者', '時期']); assert.equal(s.ready, false); assert.equal(s.empty, true); });
t('そろえば始められる。国・商品・進め方が抜けても止めない', () => { assert.equal(intakeState(full, P).done, 6); const s = intakeState({ ...full, what_state: '', how_state: '' }, { id: 'p' }); assert.equal(s.ready, true); assert.equal(s.done, 3); });
t('目的は、型だけでも文だけでもそろったことにしない。時期は日付まで要る', () => { assert.deepEqual(intakeState({ ...full, why: ' ' }, P).lack, ['目的']); assert.deepEqual(intakeState({ ...full, aim: '' }, P).lack, ['目的']); assert.deepEqual(intakeState({ ...full, when_on: null }, P).lack, ['時期']); assert.equal(intakeState({ ...full, when_state: '判断する日' }, P).ready, true); });
t('時期がまだの売り込みは、見極めからとすすめる。交流・新規事業は別のメニュー', () => { assert.match(intakeState({ ...full, when_state: 'まだ', when_on: null }, P).advice.join(), /見極めから/); assert.match(intakeState({ ...full, aim: '学生との交流' }, P).advice.join(), /別のメニュー/); assert.deepEqual(intakeState(full, P).advice, []); });
t('型の5つの質問に、分かっている答えが入り、すすめる型が合う', () => { assert.equal(suggest(gateFrom(full)).type, '売り込み型'); assert.equal(suggest(gateFrom({ aim: '現地化型', what_state: '直して売る' })).type, '現地化型'); assert.equal(suggest(gateFrom({ aim: '見極め型' })).type, '見極め型'); assert.deepEqual(gateFrom(null), {}); assert.equal(gateFrom({ aim: '学生との交流' }).go, undefined); });
t('企業に送る質問は、足りないものだけ。氏名や連絡先を書かせない', () => { const x = askText({ ...full, owner_state: 'まだ' }, P); assert.match(x, /見本食品 御中/); assert.match(x, /1\. 日本側のご担当/); assert.doesNotMatch(x, /2\. /); assert.equal((askText(null, {}).match(/^\d\. /gm) || []).length, 5 + 1); });
t('保存する形：決めた言葉だけ・「まだ」なら日付と役職を空にする', () => { const c = cleanIntake({ ...full, aim: '変な値', owner_state: 'まだ', when_state: 'まだ', why: 'あ'.repeat(400) }); assert.deepEqual([c.aim, c.owner_role, c.when_on, c.why.length], ['', '', null, 300]); });
t('次にやること：始める前（契約〜STEP2）だけ、いちばん先に出す', () => { const b = { internal: true, type: true, plan: 5, goal: true, intake: ['担当者'] }; assert.equal(nextSteps({ ...b, stage: 'STEP1' })[0].key, 'intake'); assert.deepEqual(nextSteps({ ...b, stage: '契約' }).map((x) => x.key), ['intake', 'start']); assert.deepEqual(nextSteps({ ...b, stage: 'STEP3' }), []); assert.deepEqual(nextSteps({ ...b, stage: 'STEP1', intake: null }), []); });
console.log(`${n}本すべて通った`);
