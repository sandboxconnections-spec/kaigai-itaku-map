// 調査の型（app/mkt_types.js）の確かめ：node supabase/checks/mkt_types_check.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TYPES, TYPE_IDS, FRAME, GATE, GATE_TASKS, typeOf, suggest, guideFor, asksTrade, NO_PROMISE, STUDENT_TEXT_OK } from '../../app/mkt_types.js';
import { isBuyIntent, buildReport } from '../../app/report_ku.js';
const sql = readFileSync(new URL('../v36_survey_types.sql', import.meta.url), 'utf8');
const items = [...readFileSync(new URL('../v20_report_items.sql', import.meta.url), 'utf8').matchAll(/^\s+\(\d+,\s+'([^']+)'/gm)].map((m) => m[1]);
let n = 0; const t = (name, f) => { f(); n++; console.log('○', name); };
t('型の名前が DB の決まりと同じ', () => { for (const id of TYPE_IDS) assert.ok(sql.includes(`'${id}'`)); assert.equal(TYPES.length, 3); });
t('最初の確認のキーが DB の決まりと同じ', () => assert.ok(sql.includes(`(${GATE.map((g) => `'${g.id}'`).join(', ')})`)));
t('報告書の項目の名前が v20 と同じ', () => { assert.equal(items.length, 15); for (const x of TYPES) for (const i of x.items) assert.ok(items.includes(i), `${x.id}：${i}`); });
t('計画の行が DB の決まりに合う', () => { for (const x of TYPES) for (const p of x.plan) { assert.ok(['インタビュー', '店頭調査', '机上調査', '打ち合わせ'].includes(p.kind)); assert.ok(p.topic.length <= 200 && p.goal > 0 && p.step >= 1 && p.step <= 5 && FRAME[p.frame] && p.ask.length && p.sum); } });
t('どの型も、決まりの確認が計画のいちばん先', () => { for (const x of TYPES) assert.match(x.plan[0].topic, /決まり.*いちばん先/); });
t('型の中で、調べることの文が重ならない', () => { for (const x of TYPES) assert.equal(new Set(x.plan.map((p) => p.topic)).size, x.plan.length); });
t('すすめる型', () => {
  assert.equal(suggest({ product: 'yes', go: 'yes', fit: 'yes' }).type, '売り込み型'); assert.equal(suggest({ product: 'yes', go: 'yes', fit: 'no' }).type, '現地化型');
  assert.equal(suggest({ product: 'yes', go: 'no' }).type, '見極め型'); assert.equal(suggest({ product: 'yes', go: 'no', fit: 'yes' }).type, '見極め型');
  const th = suggest({ product: 'no', go: 'yes', fit: 'yes' }); assert.equal(th.type, ''); assert.equal(th.state, 'theme'); assert.deepEqual(th.before, ['product']);
  assert.equal(suggest({}).type, ''); assert.deepEqual(suggest({ product: 'yes', go: 'no', rule: 'no', owner: 'no' }).before, ['rule', 'owner']); for (const k of Object.keys(GATE_TASKS)) assert.ok(GATE.some((g) => g.id === k));
});
t('課題の文が同じなら型の聞き方、直してあれば共通の聞き方、まとめには出さない', () => {
  const p = typeOf('現地化型').plan[3]; assert.deepEqual(guideFor(p).ask, p.ask); assert.ok(guideFor({ kind: 'インタビュー', topic: '直した文' }).ask.length); assert.equal(guideFor({ kind: 'まとめ', topic: 'x' }), null);
});
t('値段や量を聞く STEP4 の課題（売り込み型・現地化型）には、約束しない注意が付く（岡本さん 12/27）', () => {
  assert.equal(NO_PROMISE, '値段や量は、その場で約束せず、事務局につなぐ');
  for (const x of TYPES) for (const p of x.plan) assert.equal(guideFor(p).care, p.step === 4 && x.id !== '見極め型' ? NO_PROMISE : '', `${x.id}：${p.topic}`);
  assert.equal(GATE.find((g) => g.id === 'fit').no, 'わからない・直し方を知りたい'); assert.equal(STUDENT_TEXT_OK, true);
});
t('型の無い今ある課題でも、小売店・輸入業者に聞くときは約束しない注意が付く（岡本さん 12/27）', () => {
  const care = (kind, target, topic = '前からある文') => guideFor({ kind, target, topic }).care;
  assert.equal(care('インタビュー', '小売店・バイヤー'), NO_PROMISE); assert.equal(care('インタビュー', '輸入業者・卸'), NO_PROMISE); assert.equal(care('打ち合わせ', '小売店・バイヤー'), NO_PROMISE);
  assert.equal(care('インタビュー', '', '輸入業者に条件を聞く'), NO_PROMISE); assert.equal(care('打ち合わせ', ''), NO_PROMISE);
  assert.equal(care('インタビュー', '消費者', '輸入業者の商品を知っているか'), ''); assert.equal(care('インタビュー', '行政・公的機関'), ''); assert.equal(care('インタビュー', ''), '');
  assert.equal(care('店頭調査', '小売店・バイヤー'), ''); assert.equal(care('机上調査', '輸入業者・卸'), ''); assert.equal(asksTrade(null), false);
});
t('聞き取り票のひな形が、報告書の「買いたい・価格・場面」に拾われる', () => {
  for (const x of TYPES) { assert.ok(x.survey.every((q) => q.type !== 'choice' || (q.options.length >= 2 && q.options.length <= 6))); assert.ok(x.survey.some((q) => q.type === 'choice' && /いくら/.test(q.ja)), x.id); }
  for (const id of ['売り込み型', '現地化型']) assert.ok(typeOf(id).survey.some((q) => q.type === 'yesno' && isBuyIntent(q.ja)), id);
});
t('型を付けた調査でも報告書が組み立つ', () => assert.ok(buildReport({ project: { id: 'x', client_name: 'x', survey_type: '見極め型' } }).pages.length));
console.log(`${n}本すべて通った`);
