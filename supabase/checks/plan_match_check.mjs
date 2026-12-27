// 記録と課題の結び付け（app/plan_match.js）の確かめ：node supabase/checks/plan_match_check.mjs（文はすべて架空）
import assert from 'node:assert/strict';
import { suggestPlan, looksReport, isField } from '../../app/plan_match.js';
let n = 0; const t = (name, f) => { f(); n++; console.log('○', name); };
const P = [
  { id: 'a', kind: '机上調査', target: '', topic: '国の概況（市場規模・成長・主な企業）' },
  { id: 'b', kind: '机上調査', target: '', topic: '規制・法律（輸入・表示・認証・関税）' },
  { id: 'c', kind: '机上調査', target: '', topic: '該当する展示会' },
  { id: 'd', kind: '店頭調査', target: '', topic: '競合商品の価格・棚・輸入業者' },
  { id: 'e', kind: 'インタビュー', target: '消費者', topic: '使う場面・買う理由・払ってよい価格を聞く' },
  { id: 'f', kind: 'インタビュー', target: '輸入業者・卸', topic: '取り扱いの条件（量・価格・必要な書類）を聞く' },
];
const id = (r) => suggestPlan(r, P)?.id ?? null;
t('決まりの記録は「規制・法律」', () => assert.equal(id({ kind: '机上調査', findings: '見本省の資料によると、菓子の輸入には事前の登録と現地語の表示が必要' }), 'b'));
t('展示会の記録は「展示会」', () => assert.equal(id({ kind: '机上調査', findings: '見本食品の展示会は10月に3日間開かれる' }), 'c'));
t('百貨店の催しは、展示会と見ない', () => assert.notEqual(id({ kind: '机上調査', findings: '見本百貨店で物産フェアが開かれ、売り場に果物が並ぶ' }), 'c'));
t('店の値段の記録は「店頭調査」', () => assert.equal(id({ kind: '店頭調査', findings: '見本スーパーの棚で、みそは89バーツ' }), 'd'));
t('相手が同じ聞き取りを選ぶ', () => { assert.equal(id({ kind: 'インタビュー', target: '消費者', findings: '「高い」と話した' }), 'e'); assert.equal(id({ kind: 'インタビュー', target: '輸入業者・卸', findings: '最初の量は100箱' }), 'f'); });
t('机上調査のまま人に聞いた記録は、聞き取りから選ぶ', () => assert.ok(['e', 'f', null].includes(id({ kind: '机上調査', respondent: '学生', findings: '家で過ごす人が多いと話した' }))));
t('重なる言葉が無いときは、候補を出さない', () => assert.equal(id({ kind: '机上調査', findings: '写真を見た' }), null));
t('同じ点が2つのときは、候補を出さない', () => assert.equal(suggestPlan({ kind: '机上調査', findings: '見本の展示会は10月' }, [P[2], { ...P[2], id: 'c2' }]), null));
t('計画が無いときは null', () => assert.equal(suggestPlan({ kind: '机上調査', findings: 'x' }, []), null));
t('活動報告に見える文', () => { for (const s of ['今日は打ち合わせを行いました。', '本日は発表の資料を作成します', '金曜日 資料作成 先方への送付 月曜日 連絡まち']) assert.ok(looksReport(s), s); });
t('調査の記録は、活動報告と見ない', () => { for (const s of ['今日はスーパーでみそを見ました。3種類ありました', '今日は店の人に聞きました。「甘いほうが売れる」と話しました', 'みその輸入は増えている（見本統計）', '']) assert.ok(!looksReport(s), s); });
t('現地の調査の種類', () => assert.deepEqual(['机上調査', '店頭調査', 'インタビュー', '打ち合わせ', 'やり取り'].map((kind) => isField({ kind })), [false, true, true, true, false]));
console.log(`${n}本すべて通った`);
