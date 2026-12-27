// 学生に出す課題の下書き（app/assign_text.js）：node supabase/checks/assign_text_check.mjs（文はすべて架空）
import assert from 'node:assert/strict';
import { askCount, noteFor, titleOf, likeItem } from '../../app/assign_text.js';
import { hasContact } from '../../app/contacts.js';
let n = 0; const t = (name, f) => { f(); n++; console.log('○', name); };
t('1人に頼む件数：残りを人数で割り、1〜5件にする', () => assert.deepEqual([[10, 2], [3, 2], [20, 2], [0, 3], [-2, 1], [4, 0]].map(([a, b]) => askCount(a, b)), [5, 2, 5, 1, 1, 4]));
const kinds = ['店頭調査', 'インタビュー', '打ち合わせ', '机上調査', 'やり取り'];
t('下書きは300字までで、連絡先とみなされる文を含まない', () => { for (const kind of kinds) for (const target of ['', '消費者', '輸入業者・卸']) { const s = noteFor({ kind, target, topic: '条件' }, 30); assert.ok(s.length <= 300 && !hasContact(s) && /30/.test(s) && !/undefined/.test(s), s); } });
t('聞き取りは「人」、ほかは「件」で数える', () => { assert.match(noteFor({ kind: 'インタビュー' }, 3), /^今回は、1人あたり3人に聞いてください。/); assert.match(noteFor({ kind: '店頭調査' }, 3), /^今回は、1人あたり3件です。/); });
t('取引の相手に会うときだけ「約束せず、事務局につなぐ」を足す', () => { assert.match(noteFor({ kind: 'インタビュー', target: '輸入業者・卸' }, 1), /約束せず、事務局につないでください。$/); assert.match(noteFor({ kind: '打ち合わせ', target: '' }, 1), /約束せず/); assert.doesNotMatch(noteFor({ kind: 'インタビュー', target: '消費者' }, 1), /約束/); assert.doesNotMatch(noteFor({ kind: '店頭調査', target: '小売店・バイヤー' }, 1), /約束/); });
t('題は、報告書の印を外し、200字まで', () => { assert.equal(titleOf({ kind: '店頭調査', topic: '【報告書：競合】棚を見る' }), '店頭調査：棚を見る'); assert.equal(titleOf({ kind: '店頭調査', topic: 'あ'.repeat(300) }).length, 200); });
const it = { id: 'r1', name: '競合商品と価格', hint: '価格帯', task_kind: '店頭調査', task_target: '' };
t('報告書の項目：付いている行 → 似た課題 → 無し の順', () => { const a = { id: 'a', kind: '店頭調査', target: '', topic: '商品の価格と棚' }, b = { ...a, id: 'b', report_item_id: 'r1' }; assert.equal(likeItem(it, [a, b]).id, 'b'); assert.equal(likeItem(it, [a]).id, 'a'); assert.equal(likeItem(it, [{ ...a, report_item_id: 'r2' }]), null); assert.equal(likeItem(it, [{ ...a, kind: 'インタビュー' }]), null); });
console.log(`${n}本すべて通った`);
