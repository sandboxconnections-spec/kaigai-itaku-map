// 学生が読む言葉の決まり（app/student/words.js）：使わない言葉が、学生の画面の文に戻っていないか：node supabase/checks/student_words_check.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { NG, say } from '../../app/student/words.js';
import * as Q from '../../app/quality.js';
import { fromType, guideFor, TALK_RULES, TYPES } from '../../app/mkt_types.js';
let n = 0; const t = (name, f) => { f(); n += 1; console.log('OK', name); };
const D = new URL('../../app/student/', import.meta.url);
t('画面のファイルに無い（注意書きと、データの値そのもの・読み取りの決まりは除く）', () => {
  for (const f of readdirSync(D).filter((x) => /\.(js|html)$/.test(x) && x !== 'words.js')) readFileSync(new URL(f, D), 'utf8').split('\n').forEach((l, i) => {
    const s = l.replace(/\/\*.*?\*\//g, '').replace(/(^|[\s;{}),])\/\/\s.*$/, '').replace(/'(差し戻し|出した)'/g, '').replace(/topic: '[^']*'/g, '').replace(/\/\([^/]*\)\/\.test/g, '');
    if (/^\s*(\*|\/\*)/.test(l)) return; assert.doesNotMatch(s, NG, `${f}:${i + 1} ${s.match(NG)?.[0]}`);
  });
});
t('社内ツールと共用の文は、見せるときに言いかわる', () => {
  for (const x of TYPES) for (const p of x.plan) { assert.doesNotMatch(say(p.topic), NG, p.topic); const g = guideFor(p); if (g) for (const s of [...g.ask, g.sum, g.care || '']) assert.doesNotMatch(say(s), NG, s); }
  for (const s of TALK_RULES) assert.doesNotMatch(say(s), NG);
  for (const kind of ['店頭調査', 'インタビュー', '打ち合わせ', '机上調査']) for (const x of Q.quality({ kind, findings: '' })?.items || []) assert.doesNotMatch(say(`${x.label}${x.how}`), NG, x.how);
});
t('見本の課題の文は、型の文のまま（書きかえると「聞くこと」が出なくなる）', () => { const s = readFileSync(new URL('student.js', D), 'utf8'); const m = s.match(/kind: '机上調査', target: '', topic: '([^']+)'/); assert.ok(fromType({ kind: '机上調査', topic: m[1] }), m[1]); });
t('データベースの状態と、断りの文', () => { assert.equal(say('差し戻し'), '再提出'); assert.equal(say('確認済みの提出は直せません'), '確認済みの提出は修正できません'); assert.equal(say('答えの形がちがいます'), '答えの形が違います'); assert.equal(say('この聞き取り票はいま使えません'), 'この聞き取り票は今使えません'); assert.equal(say(null), ''); });
t('ふつうの文は変えない', () => { for (const s of ['確認済み', '仕入れの担当', '輸入の決まり', '書いた日の報告', '画面を開き直してください', '入れ直してください']) assert.equal(say(s), s); });
t('学生が打った文には使わない（見せる所は、状態・案内・断りの文だけ）', () => { const s = readFileSync(new URL('student.js', D), 'utf8'); for (const x of ['x.body', 'x.findings', 'review_note', 't.purpose', 'x.title']) assert.ok(!s.includes(`say(${x}`), x); });
console.log(`${n}本すべて通った`);
