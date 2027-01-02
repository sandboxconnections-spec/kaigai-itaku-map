// 実績の1枚（app/track_record.js）：node supabase/checks/track_record_check.mjs　会社名・数字は架空
import assert from 'node:assert/strict';
import { tally, sentence, recordHtml } from '../../app/track_record.js';
let n = 0; const t = (name, f) => { f(); n++; console.log('○', name); };
const P = (o) => ({ id: 'p1', client_name: 'A社', country: 'タイ', fiscal_year: 2026, stage: '納品完了', company_id: 'c1', outcome_meetings: null, outcome_samples: null, outcome_quotes: null, outcome_deals: null, outcome_trade_man: null, outcome_next: '', cite: '', ...o });
const D = { projects: [P({ outcome_meetings: 4, outcome_samples: 2, outcome_quotes: 1, outcome_deals: 1, outcome_trade_man: 30, cite: '社名も' }), P({ id: 'p2', client_name: 'B社', company_id: 'c2', country: 'ベトナム', fiscal_year: 2025, outcome_meetings: 0, cite: '数字だけ' }), P({ id: 'p3', client_name: 'C社', company_id: 'c3', stage: 'STEP3' }), P({ id: 'p4', client_name: 'D社', company_id: 'c4', stage: '相談' }), P({ id: 'p5', client_name: 'E社', company_id: 'c5', outcome_meetings: 9, cite: '出さない' }), P({ id: 'p6', client_name: 'A社', fiscal_year: 2025 })],
  records: [{ project_id: 'p1', kind: 'インタビュー', status: '確認済み' }, { project_id: 'p1', kind: 'インタビュー', status: '未確認' }, { project_id: 'p1', kind: '打ち合わせ', status: '確認済み', interest: '高' }, { project_id: 'p5', kind: 'インタビュー', status: '確認済み' }, { project_id: 'p4', kind: 'インタビュー', status: '確認済み' }],
  obs: [{ project_id: 'p1', review_status: '確認済み' }, { project_id: 'p2', review_status: '差し戻し' }], answers: [{ project_id: 'p1' }, { project_id: 'p2' }], companies: [{ id: 'c1', prefecture: '石川県' }, { id: 'c2', prefecture: '富山県' }, { id: 'c3', prefecture: '石川県' }] };
t('数えるのは、契約してからの調査だけ。相談だけの会社は入れない', () => { const a = tally(D); assert.equal(a.firms, 4); assert.equal(a.projects, 5); assert.deepEqual(a.years, [2025, 2026]); });
t('「出さない」会社は、外に書く数から外す。何社外したかは出す', () => { const a = tally(D, { out: true }); assert.equal(a.firms, 3); assert.equal(a.result.meetings.n, 4); assert.equal(a.hidden, 1); });
t('現地の記録は、確認済みだけを数える（聞き取り・店頭・打ち合わせ・聞き取り票）', () => { const a = tally(D); assert.deepEqual(a.field, { interviews: 2, shelves: 1, talks: 1, answers: 2 }); });
t('成果：数字が入っている社数と合わせて出す。空欄を0件と数えない', () => { const a = tally(D); assert.deepEqual(a.result.meetings, { n: 13, of: 3 }); assert.deepEqual(a.result.deals, { n: 1, of: 1 }); assert.equal(a.result.trade.n, 30); });
t('国・年度で絞れる', () => { assert.equal(tally(D, { country: 'ベトナム' }).firms, 1); assert.equal(tally(D, { year: 2025 }).projects, 2); assert.deepEqual(tally(D).countries.map((x) => x.name), ['タイ', 'ベトナム']); });
t('成果がまだの調査を出す。納品が終わったものだけ（調査中は急がせない）', () => { const m = tally(D).missing; assert.deepEqual(m.map((x) => x.id), ['p6']); });
t('了解がまだの調査を数える（納品が終わったものだけ）', () => { assert.equal(tally(D).ask, 1); });
t('提案書に貼る文：数字だけで書く。0と空欄は書かない。社名は「社名も」の会社だけ。時点を書く', () => {
  const s = sentence(tally(D, { out: true }), '2027-01-03'); assert.match(s, /2025〜2026年度/); assert.match(s, /企業3社/); assert.match(s, /商談は4件/); assert.match(s, /A社/); assert.ok(!/B社|C社|E社/.test(s)); assert.match(s, /2027年1月3日時点/); assert.ok(!/0件/.test(s));
  const z = sentence(tally({ projects: [P({})], records: [], obs: [], answers: [], companies: [] }, { out: true }), '2027-01-03'); assert.ok(!/商談/.test(z)); assert.equal(sentence(tally({ projects: [] }, { out: true }), '2027-01-03'), '');
});
t('画面：記号は文字で出る。数字が無いときは「まだ」と出す', () => { const d = { ...D, projects: [P({ client_name: '<img src=x>', outcome_meetings: null })] }; const h = recordHtml(d, { today: '2027-01-03' }); assert.ok(!h.includes('<img')); assert.match(h, /まだ/); assert.match(h, /文をコピー/); assert.match(recordHtml({ projects: [] }, { today: '2027-01-03' }), /まだ数えるものがない/); });
console.log(`${n}本すべて通った`);
