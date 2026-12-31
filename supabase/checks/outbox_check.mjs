// 朝の活動報告の「送る箱」の決まり（app/student/outbox.js）：node supabase/checks/outbox_check.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, canAuto, daysBetween, KEEP_DAYS, makeItem, putItem, sameReport } from '../../app/student/outbox.js';
import { NET_MSG } from '../../app/net.js';
let n = 0; const t = (name, f) => { f(); n += 1; console.log('OK', name); };
const N = Date.parse('2027-01-02T01:00:00Z'), rnd = () => 0.123456789;
const res = { blob: { size: 10 }, mime: 'audio/webm', ext: 'webm', seconds: 40, textOk: true };
t('1件を作る：録音があれば自分の置き場の名前が決まる。無ければ空', () => { const a = makeItem({ day: '2027-01-02', body: 'あ', result: res, by: '端末の音声入力' }, 'st1', N, rnd); assert.match(a.path, /^st1\/daily\/2027-01-02-[a-z0-9]+\.webm$/); assert.equal(a.written_at, '2027-01-02T01:00:00.000Z'); const b = makeItem({ day: '2027-01-02', body: 'あ' }, 'st1', N, rnd); assert.equal(b.path, ''); assert.equal(b.audio, null); });
t('同じ日は新しいほうだけ・日付の順', () => { const b = putItem(putItem(putItem([], { day: '2027-01-03', body: 'c' }), { day: '2027-01-02', body: 'a' }), { day: '2027-01-02', body: 'b' }); assert.deepEqual(b.map((x) => x.body), ['b', 'c']); });
t('日数・月と年をまたぐ', () => { assert.equal(daysBetween('2026-12-31', '2027-01-01'), 1); assert.equal(daysBetween('2027-02-28', '2027-03-01'), 1); });
t('自動で送るのは、「送信」を押したもので、7日前まで', () => { assert.ok(canAuto({ day: '2026-12-26', hold: '' }, '2027-01-02')); assert.ok(!canAuto({ day: '2026-12-25', hold: '' }, '2027-01-02')); for (const h of ['draft', 'dup', 'old', 'ng']) assert.ok(!canAuto({ day: '2027-01-02', hold: h }, '2027-01-02')); });
t('結果の扱い：電波は待つ・もう届いている・古い・そのほか', () => { assert.equal(after(null), 'done'); assert.equal(after(new Error('TypeError: Failed to fetch')), 'wait'); assert.equal(after(new Error(NET_MSG)), 'wait'); assert.equal(after(new Error('Load failed')), 'wait'); assert.equal(after(Object.assign(new Error('x'), { dup: true })), 'dup'); assert.equal(after(new Error('7日より前の報告は送れません')), 'old'); assert.equal(after(new Error('権限がありません')), 'ng'); });
t('返事だけ届かなかったときは、同じ報告と分かる', () => { const mask = (x) => x.replace('a@b.co', '［伏せ字］'); assert.ok(sameReport({ body: 'きょう ［伏せ字］', audio_path: '' }, { body: 'きょう a@b.co', path: '' }, mask)); assert.ok(sameReport({ body: '直した', audio_path: 'st1/x' }, { body: '元', path: 'st1/x' })); assert.ok(!sameReport({ body: '別', audio_path: '' }, { body: 'きょう', path: '' })); assert.ok(!sameReport({ body: '同じ', audio_path: 'st1/a' }, { body: '同じ', path: 'st1/b' })); assert.ok(!sameReport(null, { body: 'x', path: '' })); });
t('7日の決まりがデータベースと同じ', () => { assert.match(readFileSync(new URL('../v51_report_late.sql', import.meta.url), 'utf8'), new RegExp(`d - ${KEEP_DAYS} then raise exception '${KEEP_DAYS}日より前`)); });
console.log(`${n}本すべて通った`);
