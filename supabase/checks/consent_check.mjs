// 聞き取りの前の説明と了解（受付表 No.62・No.173）の試験：node supabase/checks/consent_check.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KEEP_MONTHS, SAY, SAY_LANGS, askToConsent, consentLabel, keepUntil, sayOf } from '../../app/consent.js';
import { LANGS } from '../../app/survey_core.js';
let n = 0; const t = (name, f) => { f(); n += 1; console.log('OK', name); };
t('聞き取り票の言葉は、全部に文がある。無い言葉は英語', () => { for (const k of Object.keys(LANGS)) assert.ok(SAY[k], k); assert.deepEqual(Object.keys(SAY).sort(), Object.keys(SAY_LANGS).sort()); assert.equal(sayOf('xx'), SAY.en); });
t('どの言葉も5つを伝え、空の文が無い', () => { for (const [k, s] of Object.entries(SAY)) { assert.equal(s.points.length, 5, k); assert.equal(s.survey.length, 2, k); for (const x of [s.title, s.hello, s.yes, s.norec, s.no, s.thanks, s.bye, s.start, ...s.survey, ...s.points.flat()]) assert.ok(String(x).trim(), k); assert.equal(new Set([s.yes, s.norec, s.no]).size, 3); } });
t('どの言葉も、会社の名前・日本に置くこと・1年（消す期限と同じ）を書く', () => {
  assert.equal(KEEP_MONTHS, 12); const jp = { ja: '日本', en: 'Japan', th: 'ญี่ปุ่น', vi: 'Nhật Bản', hi: 'जापान' }, y = { ja: '1年', en: '1 year', th: '1 ปี', vi: '1 năm', hi: '1 वर्ष' };
  for (const [k, s] of Object.entries(SAY)) { assert.ok(s.hello.includes('SandBox Connections'), k); assert.ok(s.points[3][1].includes(jp[k]), k); assert.ok(s.points[3][1].includes(y[k]), k); assert.ok(s.survey[1].includes(jp[k]) && !s.survey[1].includes(y[k]), k); }
});
t('ほかの言葉の文字が混ざっていない', () => { const ja = /[\u3040-\u30ff\u4e00-\u9fff]/; for (const k of ['en', 'th', 'vi', 'hi']) assert.doesNotMatch(JSON.stringify(SAY[k]), ja, k); for (const k of ['en', 'vi', 'hi']) assert.doesNotMatch(JSON.stringify(SAY[k]), /[\u0e00-\u0e7f]/, k); for (const k of ['en', 'vi', 'th']) assert.doesNotMatch(JSON.stringify(SAY[k]), /[\u0900-\u097f]/, k); });
t('呼び方：ベトナム語は anh/chị だけ・タイ語は男女で変わる「わたし」を使わない', () => { const v = JSON.stringify(SAY.vi); assert.doesNotMatch(v, /bạn/i); assert.match(v, /anh\/chị/); assert.doesNotMatch(JSON.stringify(SAY.th), /ฉัน|ผม(?!ล)/); });
t('保存する形：了解したときだけ印が付く', () => { assert.deepEqual(askToConsent({ agreed: true, rec: true }), { recording: true }); assert.deepEqual(askToConsent({ agreed: true, rec: false }), { recording: false }); for (const x of [null, undefined, { agreed: false, rec: false, self: true }, { agreed: false, rec: true }]) assert.deepEqual(askToConsent(x), {}); });
t('データベースの決まり（v33）に無い項目を入れない', () => { const sql = readFileSync(new URL('../v33_report_materials.sql', import.meta.url), 'utf8'); for (const k of Object.keys(askToConsent({ agreed: true, rec: true }))) assert.match(sql, new RegExp(`consent\\s+- array\\[[^\\]]*'${k}'`)); });
t('一言：聞き取りの記録で、印があるときだけ', () => { assert.match(consentLabel({ kind: 'インタビュー', consent: { recording: true } }), /録音もよい/); assert.match(consentLabel({ kind: 'インタビュー', consent: { recording: false } }), /録音はしない/); for (const r of [null, { kind: 'インタビュー', consent: {} }, { kind: 'インタビュー' }, { kind: '打ち合わせ', consent: { recording: true } }]) assert.equal(consentLabel(r), ''); });
t('消す期限：1年後。うるう日と月末', () => { assert.equal(keepUntil('2026-12-15T03:00:00Z'), '2027-12-15'); assert.equal(keepUntil('2028-02-29'), '2029-02-28'); assert.equal(keepUntil('2027-01-31'), '2028-01-31'); assert.equal(keepUntil(''), ''); assert.equal(keepUntil(null), ''); });
console.log(`すべてOK（${n}）`);
