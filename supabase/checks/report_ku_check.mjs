// 報告書（新しい型・最大24枚）の確かめ：node supabase/checks/report_ku_check.mjs（「NG」が1つでもあれば失敗）
// 見本のデータ（dev-data/projects_sample.json・架空）から中身を作り、pptxgenjs があれば PowerPoint も作る
import fs from 'fs';
import { createRequire } from 'module';
import { buildReport, fileNameOf, isBuyIntent, PAGES, statusOf } from '../../app/report_ku.js';
import { catsOf } from '../../app/buyer_match.js';
import { renderReport } from '../../app/report_ku_pptx.js';
const ok = (c, m) => console.log((c ? 'OK ' : 'NG ') + m);
const d = JSON.parse(fs.readFileSync(new URL('../../dev-data/projects_sample.json', import.meta.url)));
const project = d.projects.find((p) => p.id === 'pjs1');
const base = { project, records: d.records, obs: d.obs, surveys: d.surveys, sresp: d.sresp, today: '2026-12-13' };
const m0 = buildReport(base);
ok(m0.pages.length === 10 && PAGES.length === 10, '本編は10ページ');
ok(m0.missing.some((x) => x.id === 'P7' && /材料/.test(x.what)), '◯△× がないと「仮説の検証」は材料がない');
ok(m0.missing.filter((x) => x.what === '結論の1文がない').length >= 5, '結論の1文がないページを数える');
const p5 = m0.pages.find((p) => p.id === 'P5');
ok(p5.buy && p5.buy.n === 12 && p5.buy.yes === 10 && p5.buy.chart === 'donut', `購入意向：12名中10名・ドーナツ（${p5.buy && p5.buy.yes}）`);
ok(/n=12/.test(p5.src) && /2026年9月/.test(p5.src), '出所に母数と年月：' + p5.src);
const p8 = m0.pages.find((p) => p.id === 'P8');
ok(p8.median === 169 && p8.currency === 'THB' && p8.stores === 3, `店頭：確認済みだけ・中央値 169 THB・3店（${p8.median}）`);
const p9 = m0.pages.find((p) => p.id === 'P9');
ok(p9.shops.length === 2 && p9.conds.length === 4, '小売店：確認済みの打ち合わせ2件・条件4つ');
ok(!JSON.stringify(m0).includes('20代男性・学生'), '未確認の記録は入らない');
// 写真：印がそろったものだけ
const uses = [{ project_id: 'pjs1', photo_path: 's1/a.jpg', use_report: true, no_faces: true, store_ok: true, caption: '棚' }, { project_id: 'pjs1', photo_path: 's1/b.jpg', use_report: true, no_faces: true, store_ok: false }];
const m1 = buildReport({ ...base, photoUses: uses });
ok(m1.pages.find((p) => p.id === 'P8').photos.map((x) => x.path).join() === 's1/a.jpg', '写真は2つの印がそろったものだけ');
// 人が直す文
const draft = { status: '下書き', content: { pages: Object.fromEntries(PAGES.map((p) => [p.id, { conclusion: '結論' }])), checks: [{ item: 'ねらう人', mark: '◯', basis: '10/12' }], hypotheses: [{ text: 'A', chosen: true }] } };
const m2 = buildReport({ ...base, draft });
ok(m2.missing.length === 0, '材料と結論がそろえば足りないものは0：' + m2.missing.map((x) => x.id).join(','));
ok(fileNameOf(project, '2026-12-13') === 'サンプル食品株式会社（架空）_海外調査報告書_タイ_20261213.pptx', 'ファイル名（手順書と同じ）');
// 購入意向：「買いたいか」をたずねた質問だけを数える
const yes = ['この商品を買ってみたいですか？', 'また買いたいと思いますか？', 'この商品が店にあったら買いますか？', '149バーツなら買いますか？', 'この商品を買いますか？', 'いつもの商品の代わりに買いたいですか？', '少し高くても購入しますか？', '購入意向はありますか？', 'Would you like to buy this product?'];
const no = ['日本に行ったことがありますか？', 'ふだん、みそを買いますか？', '日本のみそを買ったことがありますか？', 'よく買う調味料はありますか？', 'この商品を友人にすすめたいですか？', 'この商品を買わない理由はありますか？', '辛い物は好きですか？', 'Have you ever bought miso?'];
ok(yes.every(isBuyIntent), '買いたいかの質問を見分ける：' + (yes.filter((t) => !isBuyIntent(t)).join('／') || 'すべて'));
ok(!no.some(isBuyIntent), '買いたいかではない質問は数えない：' + (no.filter(isBuyIntent).join('／') || 'すべて'));
const sv = (...qs) => ({ ...base, surveys: [{ id: 'sx', project_id: 'pjs1', status: '使う', questions: qs.map((ja, i) => ({ id: 'q' + i, type: 'yesno', ja })) }], sresp: Array.from({ length: 10 }, (_, i) => ({ survey_id: 'sx', answers: Object.fromEntries(qs.map((_q, j) => ['q' + j, i < (j ? 4 : 9) ? 1 : 2])), created_at: '2026-12-01' })) });
const big = (b) => { const x = buildReport(b).pages.find((p) => p.id === 'P2').stats[2]; return `${x.big}／${x.small}`; };
ok(big(sv('日本に行ったことがありますか？')) === '—／購入意向の質問なし', '関係のない質問を「買いたい」と出さない：' + big(sv('日本に行ったことがありますか？')));
ok(big(sv('日本に行ったことがありますか？', 'この商品を買ってみたいですか？')) === '40%／10名中4名が「買いたい」', '2つあれば買いたいかの質問を使う：' + big(sv('日本に行ったことがありますか？', 'この商品を買ってみたいですか？')));
// 「確認済み」は、足りないものが0のときだけ
ok(buildReport({ ...base, draft: { ...draft, status: '確認済み' } }).status === '確認済み', '足りないものが0なら確認済みのまま');
ok(buildReport({ ...base, draft: { status: '確認済み', content: { ...draft.content, pages: {} } } }).status === '下書き', '確認済みのあとで文を消したら下書きに戻る');
ok(statusOf('下書き', []) === '下書き' && statusOf(undefined, []) === '下書き', '下書きは自動では確認済みにならない');
// PowerPoint（pptxgenjs がある環境だけ）
// 12/13 の見直し（No.257）：調査の方法・回答が少ないときの注意・数字の出し方
const p4 = m0.pages.find((p) => p.id === 'P4');
ok(p4.name === '仮説と調査の方法（報告②）' && p4.methods.length === 4 && p4.methods[2].n === '12名＋聞き取り3件', 'P4 に調べ方ごとの だれに・何件・いつ（確認済みだけ）：' + p4.methods.map((m) => `${m.how} ${m.n}`).join('・'));
ok(p5.small && /30名未満のため、傾向をみる参考値/.test(p5.src), '回答が30名未満なら「参考値」と出所に書く');
ok(m0.appendix.analysis.length === 6 && m0.appendix.excluded.records === 2 && m0.appendix.excluded.obs === 4, 'A8 数字の出し方：6つの数字の出し方と、除いた記録（未確認の記録2件・値札4件）');
// 足した3枚（No.152・154・155）
const S1 = '調味料・食用油・ドレッシング・スパイス';
const imp = [
  { id: 'a', name: 'B社（架空）', country: 'タイ', city: 'バンコク', buyer_types: ['小売業'], interests: ['菓子類', S1], source: '見本の一覧' },
  { id: 'b', name: 'A社（架空）', country: 'タイ', buyer_types: ['商社・卸売業'], interests: [S1], url: 'javascript:alert(1)', source: '見本の一覧' },
  { id: 'c', name: '果物の会社（架空）', country: 'タイ', buyer_types: [], interests: ['野菜・フルーツ'], source: '見本の一覧' },
  { id: 'd', name: 'ベトナムの会社（架空）', country: 'ベトナム', buyer_types: [], interests: [S1], source: '見本の一覧' }];
ok(catsOf('ゆず塩こうじだれ').join() === S1 && catsOf('りんご').join() === '野菜・フルーツ' && !catsOf('金箔').length, '品目：ゆず味のたれは調味料だけ・りんごは果物・金箔は当てない');
const e0 = buildReport({ ...base, importers: imp, plan: d.plan });
ok(!e0.buyers.ok && e0.buyers.suggested.map((x) => x.id).join() === 'b,a', '候補：選ぶまで出ない。案は同じ国・品目が合う会社だけを、関心の高い順に');
ok(e0.buyers.suggested[0].url === '', '候補：https でないリンクは出さない');
const e1 = buildReport({ ...base, importers: imp, draft: { content: { buyers: [{ id: 'a', why: '試食ができる' }, { id: 'zz' }, { id: 'b' }] } } });
ok(e1.buyers.list.map((x) => x.id).join() === 'a,b' && e1.buyers.list[0].why === '試食ができる' && /関心の1番目が「調味料など」/.test(e1.buyers.list[1].why), '候補：運営の順のまま・理由が空なら関心の順位・消えた会社は出さない');
ok(buildReport({ ...base, importers: imp, draft: { content: { buyers: [{ id: 'c' }] } } }).buyers.list[0].why === '（選んだ理由がまだ）', '候補：品目が合わない会社は、理由がまだだと分かる');
ok(e0.overview.counts.map((x) => x.big).join() === '2件,3店,12名,2件', '調査の概要：件数は確認済みだけ（' + e0.overview.counts.map((x) => x.big).join() + '）');
const ng = e0.overview.cannot.join('／');
ok(/30名未満/.test(ng) && /バンコク以外/.test(ng) && /50代・60代/.test(ng) && /試し売り/.test(ng), 'まだ分からないこと：数・街・年代・売れる数：' + ng);
const many = { ...base, sresp: Array.from({ length: 40 }, (_, i) => ({ ...d.sresp[0], id: 'm' + i, respondent: `${20 + (i % 5) * 10}代女性` })) };
ok(!/30名未満|答えた人がいない/.test(buildReport(many).overview.cannot.join()), '30名以上・全部の年代がそろえば、その2つは出ない');
const sv9 = buildReport({ ...base, records: [...d.records, { id: 'z1', project_id: 'pjs1', kind: 'インタビュー', target: '消費者', status: '確認済み', quotes: '連絡は a.b@example.com まで', recorded_on: '2026-09-01' }, { id: 'z2', project_id: 'pjs1', kind: '机上調査', status: '確認済み', findings: '関税は協定で下がる https://www.example.go.jp/x?a=1）', recorded_on: '2026-09-01' }] }).evidence;
ok(!JSON.stringify(sv9).includes('example.com') && sv9.sources.some((x) => x.host === 'example.go.jp') && sv9.noSource === 2, '証拠：連絡先の入った声は出さない・出典はサイトの名前・リンクのない資料を数える');
ok(!/サンプル日系スーパー|サンプル百貨店/.test(JSON.stringify([sv9, e1.overview, e1.buyers])), '足した3枚に、店の名前は出ない');
ok(buildReport({ ...base, records: [], obs: [], sresp: [], surveys: [] }).overview.ok === false, '記録がなければ、調査の概要は出ない');
let PptxGen = null;
for (const at of [import.meta.url, '/opt/npm-tools/node_modules/']) { try { PptxGen = createRequire(at)('pptxgenjs'); break; } catch { /* 次へ */ } }
if (!PptxGen) console.log('-- pptxgenjs が無いので、PowerPoint の試験は飛ばした');
else {
  const pres = renderReport(PptxGen, m2, { draftMark: true });
  ok(pres.slides.length === 21, `PowerPoint は21枚（本編10・概要・扉1・A1〜A9）（${pres.slides.length}）`);
  ok(renderReport(PptxGen, e1).slides.length === 22, '取引先の候補を選ぶと22枚');
  // 最近の動き（v57）：選んだ確認済みのニュースだけが1枚になる
  const nw = [1, 2, 3, 4].map((i) => ({ id: `n${i}`, country: 'タイ', status: i === 4 ? '未確認' : '確認済み', stage: i === 2 ? '検討中' : '決まったこと', happened_on: `2026-1${i % 3}-0${i}`, title: `（見本）少額の荷物にも関税がかかるようになって、1年がたちました ${i}`, body: '2026年1月から、1,500バーツ以下の荷物の免税がなくなり、1バーツから関税がかかります。日本からネット通販で直接送る場合に、受け取る人の支払いが増えることがあります。', effect: '見本を送る前に、関税と税をどちらが払うかを相手と決めておく。', source_name: `見本の出典${i}`, source_url: 'https://example.com/' }));
  ok(buildReport({ ...base, news: nw }).news.ok === false, '最近の動き：選ぶまで出ない'); const en = buildReport({ ...base, news: nw, draft: { content: { news: nw.map((x) => ({ id: x.id })) } } }); ok(en.news.rows.length === 3, `最近の動き：未確認は入らない（${en.news.rows.length}）`);
  const pn = renderReport(PptxGen, en); ok(pn.slides.length === 22, '最近の動きを選ぶと22枚'); if (process.env.OUT_NEWS) await pn.writeFile({ fileName: process.env.OUT_NEWS });
  ok(renderReport(PptxGen, buildReport({ ...base, records: [], obs: [], sresp: [], surveys: [] })).slides.length === 19, '記録がなければ、もとの19枚');
  const out = process.env.OUT || '/tmp/report_ku_check.pptx'; await pres.writeFile({ fileName: out }); console.log('-- 書き出した：' + out);
}
