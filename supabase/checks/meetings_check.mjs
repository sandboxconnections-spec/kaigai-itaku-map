// 面談の記録と型（app/meetings.js）：node supabase/checks/meetings_check.mjs
import assert from 'node:assert/strict';
import { askFrom, buildMeeting, emptyDraft, formItems, formText, meetingsHtml, openActions, parseForm } from '../../app/meetings.js';
let n = 0; const t = (name, f) => { f(); n++; console.log('○', name); };
const T = '2027-08-30'; const act = (what, due = '', done = false, who = '学生') => ({ who, what, due, done });
const M = (id, met_on, actions, o = {}) => ({ id, student_id: 'a', met_on, answers: [], actions, next_on: null, created_at: '', ...o });
t('型は1行1つ。番号・点を外し、全角と半角の「：」を読む', () => { const r = parseForm('1. 見出しA：問いA\n・見出しB:問いB\n\n③ 見出しC\n(4) 見出しD：10分で話す'); assert.deepEqual(r.err, []); assert.deepEqual(r.items, [{ h: '見出しA', q: '問いA' }, { h: '見出しB', q: '問いB' }, { h: '見出しC', q: '' }, { h: '見出しD', q: '10分で話す' }]); });
t('「10分」「3つ」で始まる見出しの数字は消さない', () => assert.deepEqual(parseForm('10分で話す：この1か月\n3つの約束').items.map((x) => x.h), ['10分で話す', '3つの約束']));
t('型を文に戻して読み直しても同じ', () => { const i = parseForm('見出しA：問い\n見出しB').items; assert.deepEqual(parseForm(formText(i)).items, i); });
t('空・長すぎ・多すぎ・連絡先は断る', () => { assert.ok(parseForm(' \n').err.length); assert.ok(parseForm('あ'.repeat(61)).err.length); assert.ok(parseForm(Array.from({ length: 13 }, (_, i) => `見出し${i}`).join('\n')).err.length); assert.ok(parseForm('相談先：a@example.com').err.length); });
t('型が無いあいだは「聞いたこと」1つで残せる', () => { assert.deepEqual(formItems(null).map((x) => x.h), ['聞いたこと']); const r = buildMeeting('a', { ...emptyDraft(T), t: ['進んだ'] }, formItems(null), T); assert.deepEqual(r.err, []); assert.deepEqual(r.row.answers, [{ h: '聞いたこと', t: '進んだ' }]); assert.equal(r.row.next_on, null); });
t('空の欄・空の約束は残さない。見出しは記録に一緒に残す', () => { const r = buildMeeting('a', { on: T, next: '', t: ['', '答え'], a: [act('店を回る', '2027-09-05'), act('')] }, [{ h: 'A', q: '' }, { h: 'B', q: '' }], T); assert.deepEqual(r.row.answers, [{ h: 'B', t: '答え' }]); assert.equal(r.row.actions.length, 1); });
t('何も書いていない・先の日・次回が前・期限だけの約束・連絡先は止める', () => { const go = (o) => buildMeeting('a', { ...emptyDraft(T), t: ['x'], ...o }, formItems(null), T).err.length; assert.ok(go({ t: [] })); assert.ok(go({ on: '2027-08-31' })); assert.ok(go({ on: '' })); assert.ok(go({ next: '2027-08-01' })); assert.ok(go({ a: [act('', '2027-09-01')] })); assert.ok(go({ t: ['090-1234-5678'] })); assert.equal(go({}), 0); });
t('済んでいない約束は、前の面談の分も残る。期限の早い順', () => { const r = openActions([M('1', '2027-06-01', [act('古い', '2027-06-20'), act('済み', '', true)]), M('2', '2027-07-01', [act('期限なし'), act('近い', '2027-07-10')])]); assert.deepEqual(r.map((x) => x.what), ['古い', '近い', '期限なし']); assert.deepEqual([r[0].id, r[0].i], ['1', 0]); });
t('「聞くこと」に前の約束を出し、過ぎた期限を知らせる', () => { const a = askFrom([M('1', '2027-07-30', [act('3社を一覧にする', '2027-08-20'), act('先の約束', '2027-09-20')])], T); assert.match(a[0], /前の約束（7\/30・学生）「3社を一覧にする」はどうなったか。期限の8\/20を過ぎている/); assert.doesNotMatch(a[1], /過ぎている/); });
t('画面：書いた文の記号はそのまま文字で出る', () => { const h = meetingsHtml({ sid: 'a', rows: [M('1', T, [act('<img src=x>')], { answers: [{ h: '<b>', t: '<script>' }] })], form: { items: [{ h: '<i>', q: '"' }] }, draft: emptyDraft(T), open: true, today: T }); assert.ok(!/<script>|<img|<i>/.test(h)); });
t('画面：次の面談の日が無い・過ぎているときは印を付ける', () => { const g = (next_on) => meetingsHtml({ sid: 'a', rows: [M('1', '2027-07-30', [], { next_on })], form: null, open: false, today: T }); assert.match(g(null), /tag ng">次の面談の日が決まっていない/); assert.match(g('2027-08-20'), /tag ng">次の面談 8\/20（過ぎている）/); assert.match(g('2027-09-20'), /tag">次の面談 9\/20</); });
console.log(`${n}本すべて通った`);
