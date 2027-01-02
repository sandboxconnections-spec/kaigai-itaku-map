// 聞き取りの相手の層（app/resp_layers.js・受付表 No.193）：node supabase/checks/resp_layers_check.mjs
import assert from 'node:assert/strict';
import { ageLabel, isPerson, joinResp, layers, layerText, parseResp } from '../../app/resp_layers.js';
let n = 0; const t = (name, f) => { f(); n += 1; console.log('OK', name); };
t('今までの文を読める・同じ形に戻せる', () => { for (const s of ['30代女性・会社員', '20代男性', '40代・主婦', '女性・学生', '輸入業者の購買担当', '']) assert.equal(joinResp(parseResp(s)), s); assert.deepEqual(parseResp('30代女性・会社員'), { age: '30代', sex: '女性', job: '会社員' }); });
t('全角の数字・「以上」・間の空白', () => { assert.equal(parseResp('３０代 女性').age, '30代'); assert.equal(joinResp(parseResp('70代以上女性・年金で暮らす')), '70代女性・年金で暮らす'); assert.equal(ageLabel('70代'), '70代以上'); });
t('決まりに無い年代は、そのまま残す（消さない）', () => assert.equal(joinResp(parseResp('90代女性')), '90代女性'));
t('3人より少ないうちは、まだ0人を知らせない', () => assert.deepEqual(layers(['20代女性', '20代女性']).lack, []));
t('まだ0人の層', () => { const l = layers(['20代女性', '20代女性・会社員', '30代女性', '輸入業者の担当', '']); assert.equal(l.n, 3); assert.deepEqual(l.lack, ['40代', '50代', '60代', '男性']); assert.equal(layerText(l), '20代 2・30代 1／女性 3'); });
t('性別を1人も入れていなければ、性別は知らせない', () => assert.deepEqual(layers(['20代', '30代', '40代']).lack, ['50代', '60代']));
t('10代と70代は、まだ0人に数えない（無理に声をかけさせない）', () => assert.ok(!layers(['20代男性', '20代男性', '20代男性']).lack.some((x) => /10代|70代/.test(x))));
t('年代・性別で数える課題か', () => { assert.ok(isPerson(null)); assert.ok(isPerson({ kind: 'インタビュー', target: '消費者' })); assert.ok(!isPerson({ kind: 'インタビュー', target: '輸入業者・卸' })); assert.ok(!isPerson({ kind: '店頭調査', target: '小売店・バイヤー' })); });
console.log(`${n}本すべて通った`);
