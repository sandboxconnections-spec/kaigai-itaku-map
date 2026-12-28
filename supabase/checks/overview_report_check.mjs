// 概況報告の下書き・確かめ・紙の見た目（app/overview_report.js）：node supabase/checks/overview_report_check.mjs
import assert from 'node:assert/strict';
import { countPages, lookBack, overviewCheck, overviewDraft, pagesOf, priceLines, splitItems, toDoc, toHtml, todoBySection } from '../../app/overview_report.js';
let n = 0; const t = (name, f) => { f(); n++; console.log('○', name); };
const C = { id: 'ic1', project_id: 'p1', countries: ['タイ', 'ベトナム'], watch_items: 'ゆず果汁（国内・県外）・ガラス瓶（中国）', crisis_cap_mode: '月ごと', crisis_cap_hours: 100 };
const del = { id: 'r1', kind: '報告', label: '概況報告＋個別レポート（2ページ）（1/2）', due_on: '2027-07-30' };
const dels = [del, { id: 'r2', kind: '報告', label: '（2/2）', due_on: '2028-01-30' }, { id: 'h1', kind: 'ヒアリング', label: 'ヒアリング（1/4）', due_on: '2027-04-30', done_on: '2027-04-20', note: '港の混雑が心配' }];
const base = { contract: C, project: { client_name: '見本食品（架空）', country: 'タイ' }, period: ['2027-01-31', '2027-07-30'], del, dels, today: '2027-07-20',
  records: [{ country: 'タイ', recorded_on: '2027-03-01', place: '店頭', findings: '減塩の棚が|広がった', status: '確認済み' }, { country: 'タイ', recorded_on: '2026-01-01', findings: '期間の外', status: '確認済み' }, { country: 'タイ', recorded_on: '2027-03-02', findings: 'まだ確認前', status: '未確認' }],
  overviews: [{ country: 'タイ', industry: '調味料', body: '都市部で伸びている。2行目', source: '見本の統計', level: '国の産業概況' }, { country: 'タイ', body: 'ほかの会社の調査の中身', source: 'x', level: '企業別の市場動向', project_id: 'p9' }, { country: 'タイ', body: '自社の前の調査', source: '', level: '企業別の市場動向', project_id: 'p1' }],
  briefs: [{ country: 'タイ', text: '【概況ブリーフ】\n\n## 要点\n- 港のストが続く[1]\n\n出典\n[1] 見本ニュース https://example.com/a' }],
  obs: [189, 265, 45].map((price, i) => ({ country: 'タイ', price, currency: 'THB', store: i < 2 ? 'A店' : 'B店', captured_at: '2027-03-0' + (i + 1), review_status: '確認済み' })).concat({ country: 'タイ', price: 1, currency: 'THB', captured_at: '2027-03-05', review_status: '未確認' }),
  logs: [{ contract_id: 'ic1', worked_on: '2027-05-01', hours: 4.5, what: '代わりの港を提案' }] };
const md = overviewDraft(base);
t('材料：期間の中の確認済みだけ', () => { assert.match(md, /減塩の棚が／広がった/); assert.doesNotMatch(md, /期間の外|まだ確認前/); assert.match(md, /店頭の価格：45〜265バーツ（まん中の値 189バーツ）。3商品・2店・2027年3月1日〜2027年3月3日/); });
t('ほかの参加企業の調査は、企業に渡す紙に入れない', () => { assert.doesNotMatch(md, /ほかの会社/); assert.match(md, /自社の前の調査/); });
t('出所は番号で最後にまとめ、出所が無い材料には［書く］を付ける', () => { assert.match(md, /都市部で伸びている［1］/); assert.match(md, /港のストが続く［2］/); assert.match(md, /- ［2］見本ニュース https:\/\/example\.com\/a/); assert.match(md, /自社の前の調査 ［書く：出所］/); });
t('型：1文の結論・要約の3つ・国ごと・影響・リスク・打ち手・予定・前提がそろう', () => { for (const x of ['> ［書く', '- 結論：', '- 理由：', '- もっとも：', 'タイの概況：', 'ベトナムの概況：', '御社への影響：', 'リスクと見ておく兆し：', '打ち手：', 'これからの予定：', '前提と出所', '| 守り |', '| 攻め |', '有事対応の記録：この期間は1件・4.5時間']) assert.ok(md.includes(x), x); assert.ok(!md.includes('場合分け')); });
t('品目は、かっこの中では切らない', () => { assert.deepEqual(splitItems(C.watch_items), ['ゆず果汁（国内・県外）', 'ガラス瓶（中国）']); assert.match(md, /\| ガラス瓶（中国） \|/); });
t('5ページの契約では、場合分けとリスク3つ', () => { const m5 = overviewDraft({ ...base, del: { ...del, label: '（5ページ）' } }); assert.match(m5, /場合分け：/); assert.equal((m5.match(/何が起きると/g) || []).length, 3); });
t('2回目は、前回の結論とリスクが表に入る。書いていない見立ては入れない', () => {
  const p = '## 1. 要約\n- 結論：棚は広がる見込み\n\n## 5. リスクと見ておく兆し：港\n| きっかけ | 広がり方 | 御社 | 兆し |\n|:--|:--|:--|:--|\n| 港のスト | a | b | c |\n| ［書く：何が起きると］ | | | |\n\n## 6. 打ち手：x\n| | a |\n|:--|:--|\n| 守り | y |';
  assert.deepEqual(lookBack(p), { conclusion: '棚は広がる見込み', risks: ['港のスト'] }); const m = overviewDraft({ ...base, prev: p }); assert.match(m, /\| 棚は広がる見込み \| ［書く/); assert.match(m, /\| 港のスト \| ［書く/); assert.match(md, /今回が1回目/); assert.deepEqual(lookBack(md), { conclusion: '', risks: [] });
});
t('確かめ：書いていない所を数え、場所が合う', () => { const c = overviewCheck(md); assert.ok(c.todo.length > 20); for (const x of c.todo) assert.equal(md.slice(x.at + 1, x.at + x.len - 1), x.text); });
const good = '# 見本 様　概況報告\n> 先に登録を進める\n## 1. 要約\n- 結論：a\n- 理由：b\n- もっとも：c\n## 2. タイの概況：伸びている\n- 輸入は1割（10%）増［1］\n## 3. リスクと見ておく兆し：港\n| k | h | o | m |\n|:--|:--|:--|:--|\n| a | b | c | d |\n## 4. 打ち手：登録\n| | w | d | l |\n|:--|:--|:--|:--|\n| 守り | 2社に分ける | 御社 | 2027年3月 |\n## 5. 前提と出所\n- 前提：1バーツ4円台';
t('残りは見出しごとにまとまり、合計は同じ', () => { const g = todoBySection(md); assert.equal(g[0].name, 'いちばん伝えたいこと'); assert.ok(g.some((x) => x.name === 'タイの概況')); assert.equal(g.reduce((a, x) => a + x.n, 0), overviewCheck(md).todo.length); });
t('ページ：表は切らずに次の紙へ送り、見出しも連れていく', () => { const b = (a) => { let y = 0; return a.map(([tag, h]) => ({ tag, top: y, bottom: (y += h) })); }; assert.equal(countPages(b([['UL', 900]]), 1000), 1); assert.equal(countPages(b([['UL', 900], ['H2', 50], ['TABLE', 200]]), 1000), 2); assert.equal(countPages(b([['UL', 600], ['TABLE', 600], ['TABLE', 600]]), 1000), 3); assert.equal(countPages([], 1000), 1); });
t('確かめ：そろっていれば何も出ない', () => assert.deepEqual(overviewCheck(good), { todo: [], warn: [] }));
t('確かめ：結論の無い見出し・兆し・担当・注視・出所の無い割合・連絡先を見つける', () => {
  const w = (a, b) => overviewCheck(good.replace(a, b)).warn.join();
  assert.match(w('タイの概況：伸びている', 'タイの概況'), /「タイの概況」に結論がない/); assert.match(w('| a | b | c | d |', '| a | b | c |  |'), /兆し/); assert.match(w('| 御社 | 2027年3月 |', '| 御社 |  |'), /だれが/); assert.match(w('2社に分ける', '動きを注視する'), /注視/);
  assert.match(w('［1］', ''), /割合に出所/); assert.match(w('1バーツ4円台', '電話 03-1234-5678'), /電話番号/); assert.match(w('- もっとも：c\n', ''), /もっとも/); assert.match(overviewCheck(good, { unchecked: 2 }).warn.join(), /2件/);
});
t('紙：文字はそのまま出さず無害にし、見出しは題と結論に分ける', () => { const h = toHtml('## 1. 概況：<b>x</b>\n| a | b |\n|:--|:--|\n| <img src=x onerror=1> | 大 |\n［書く：結論］'); assert.doesNotMatch(h, /<img|<b>x/); assert.match(h, /<h2><span>1　概況<\/span>&lt;b&gt;/); assert.match(h, /class="lv hi"/); assert.match(h, /<mark>/); assert.match(toDoc('# a', '<x>'), /<title>&lt;x&gt;/); });
t('保存の上限（2万字）に収まる', () => { const big = overviewDraft({ ...base, del: { ...del, label: '（5ページ）' }, contract: { ...C, countries: ['タイ', 'ベトナム', 'インド'] }, records: ['タイ', 'ベトナム', 'インド'].flatMap((c) => Array.from({ length: 9 }, () => ({ country: c, recorded_on: '2027-03-01', findings: 'あ'.repeat(300), status: '確認済み' }))) }); assert.ok(big.length < 20000, String(big.length)); });
t('値札が無ければ何も出さない・ページ数', () => { assert.deepEqual(priceLines([]), []); assert.equal(pagesOf(del.label), 2); });
console.log(`${n}本すべて通った`);
