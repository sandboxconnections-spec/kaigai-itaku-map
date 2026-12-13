// 営業資料（新しい型・21枚）の確かめ：node supabase/checks/sales22_check.mjs（「NG」が1つでもあれば失敗）
// 見本のデータ（dev-data/projects_sample.json・companies_sample.json・架空）から中身を作り、pptxgenjs があれば PowerPoint も作る
import fs from 'fs';
import { createRequire } from 'module';
import { SLIDES, blankV2, normalizeV2, draftV2, buildSales, fileNameOf, shortQ, numOf } from '../../app/sales22.js';
import { renderSales } from '../../app/sales22_pptx.js';
import { palette, contrast, onColor, imgSize, coverOpts, containOpts } from '../../app/pptx_kit.js';
let ng = 0;
const ok = (c, m) => { if (!c) ng++; console.log((c ? 'OK ' : 'NG ') + m); };
const d = JSON.parse(fs.readFileSync(new URL('../../dev-data/projects_sample.json', import.meta.url)));
const cs = JSON.parse(fs.readFileSync(new URL('../../dev-data/companies_sample.json', import.meta.url)));
const project = d.projects.find((p) => p.id === 'pjs1');
const company = cs.companies.find((c) => c.id === project.company_id);
const product = cs.products.find((p) => p.company_id === company.id);
const data = { project, company, product, records: d.records, obs: d.obs, surveys: d.surveys, sresp: d.sresp, today: '2026-12-13' };

// 型
ok(SLIDES.length === 21 && SLIDES.filter((s) => s.divider != null).length === 3, '21枚（扉3枚＋調査の方法1枚。「このサンプルについて」は入れない）');
// 空の中身：材料がないページ・結論の1文がないページを数える
const m0 = buildSales({ ...data, v: blankV2('ja') });
ok(m0.slides.length === 21, '書き出す中身も21枚');
ok(['S2', 'S4', 'S5', 'S6', 'S7', 'S9', 'S20', 'S21'].every((id) => m0.missing.some((x) => x.id === id)), '空の欄のページは「材料がない」：' + m0.missing.map((x) => x.id).join(','));
ok(['S14', 'S15', 'S16', 'S17', 'S18'].every((id) => !m0.missing.some((x) => x.id === id)), '調査のデータから作るページは、空の欄でも材料と結論の1文（自動）がある');
// 下書き：確認済みのデータと企業・商品の表から
const vja = draftV2({ ...data, lang: 'ja' });
ok(vja.summary.filter(Boolean).length >= 4 && /10名（83%）/.test(vja.summary[3]), 'サマリーの下書き（購入意向 12名中10名）：' + vja.summary[3]);
ok(vja.spec[0][1].includes('ゆず塩こうじだれ') && vja.spec[7][1] === '2103.90', '規格は商品の表から');
ok(!JSON.stringify(vja).includes('辛い料理に合うか'), '未確認の記録（rrdemo08）は下書きに入らない');
const m1 = buildSales({ ...data, v: vja });
const S = Object.fromEntries(m1.slides.map((s) => [s.id, s]));
ok(S.S15.buy.n === 12 && S.S15.buy.values.join() === '10,2' && /n=12/.test(S.S15.src) && /2026年9月/.test(S.S15.src), '消費者：12名中10名・出所に母数と年月：' + S.S15.src);
ok(S.S15.msgAuto && /10名（83%）/.test(S.S15.msg), '結論の1文（自動）：' + S.S15.msg);
ok(S.S14.rows.length === 4 && S.S14.rows.map((r) => r.how).join('・') === '机上調査・店頭調査・消費者の試食と聞き取り・小売店との打ち合わせ', '調査の方法：4つの調べ方');
ok(S.S14.kpis[3].value === '2026年8月〜11月', '期間（同じ年は後ろの年を省く）：' + S.S14.kpis[3].value);
ok(S.S14.rows[2].n === '12名＋聞き取り3件', '消費者の数は確認済みだけ（未確認の聞き取りは数えない）：' + S.S14.rows[2].n);
ok(S.S17.shops.length === 2 && S.S17.high === 1 && S.S18.rows.length === 2, '小売店：確認済みの打ち合わせ2件・「高」1件');
ok(S.S12.median === 169 && S.S12.currency === 'THB', '店頭の価格の中央値 169 THB');
ok(shortQ('味はどうですか？') === '味' && shortQ('使いやすさ') === '使いやすさ', 'グラフの項目名を短くする（味はどうですか？→味）');
// 写真：店頭は2つの印、企業の写真は「使ってよい」がそろったものだけ
const uses = [{ project_id: 'pjs1', photo_path: 's/a.jpg', use_deck: true, no_faces: true, store_ok: true }, { project_id: 'pjs1', photo_path: 's/b.jpg', use_deck: true, no_faces: true, store_ok: false }, { project_id: 'pjs1', photo_path: 's/c.jpg', use_report: true, no_faces: true, store_ok: true }];
const cps = [{ company_id: 'cs4', kind: 'ロゴ', path: 'cs4/logo.png', use_ok: true }, { company_id: 'cs4', kind: '商品', path: 'cs4/x.jpg', use_ok: false }, { company_id: 'cs9', kind: '商品', path: 'cs9/y.jpg', use_ok: true }];
const m2 = buildSales({ ...data, v: vja, photoUses: uses, companyPhotos: cps });
const S2 = Object.fromEntries(m2.slides.map((s) => [s.id, s]));
ok(S2.S13.photos.map((x) => x.path).join() === 's/a.jpg', '店頭の写真は「営業資料に使う」＋2つの印がそろったものだけ');
ok(S2.S1.logo?.path === 'cs4/logo.png' && !S2.S5.photos.length, '企業の写真は「使ってよい」に印があり、その企業のものだけ');
ok(m2.warn.includes('商品の写真') && !m2.warn.includes('会社のロゴ'), '空の写真の枠を知らせる：' + m2.warn.join('・'));
// 英語版：データの日本語を数え、辞書で置きかえる。足りないものの表示は日本語
const ven = normalizeV2(draftV2({ ...data, lang: 'en' }), 'en');
const e1 = buildSales({ ...data, v: ven, lang: 'en' });
ok(e1.jaLeft.length > 0 && e1.jaLeft.includes('はい') === false, '英語版：データの日本語を「日本語のまま」に数える（' + e1.jaLeft.length + 'か所）');
ok(e1.missing.every((x) => /[ぁ-ん]/.test(x.what)), '足りないものの説明は日本語（画面が日本語のため）');
const ven2 = { ...ven, labels: Object.fromEntries(e1.jaLeft.map((t) => [t, 'EN'])) };
const e2 = buildSales({ ...data, v: ven2, lang: 'en' });
ok(e2.jaLeft.length === 0, '辞書に英語を入れると「日本語のまま」は0');
ok(Object.fromEntries(e2.slides.map((s) => [s.id, s])).S17.shops[0].venue === 'Supermarket', '売り場の種類は英語に置きかえる（スーパー→Supermarket）');
// 自動の文は、データにあることだけを言う
const msgOf = (x, id) => buildSales({ ...data, v: vja, ...x }).slides.find((s) => s.id === id).msg;
const noNext = d.records.map((r) => ({ ...r, next_step: null }));
ok(/すべてで\{\{次の一歩も決めた/.test(S.S18.msg) && !/次の一歩/.test(msgOf({ records: noNext }, 'S18')), '「次の一歩も決めた」は、次の一歩が記録にあるときだけ：' + msgOf({ records: noNext }, 'S18'));
const firstMeet = d.records.find((r) => r.project_id === 'pjs1' && r.kind === '打ち合わせ' && r.status === '確認済み');
ok(/うち1件で/.test(msgOf({ records: d.records.map((r) => (r === firstMeet ? { ...r, next_step: null } : r)) }, 'S18')), '一部だけなら「うち1件で」と書く');
ok(msgOf({ records: d.records.filter((r) => r.kind === '机上調査'), obs: [], sresp: [] }, 'S14') === '', '机上調査だけのときは「現地で確かめた」と書かない');
ok(!/0名|0店|0件/.test(msgOf({ obs: [] }, 'S14')), '0のものは書かない：' + msgOf({ obs: [] }, 'S14'));
ok(!/そろえれば/.test(JSON.stringify(vja.market)), '下書きは「そろえれば店頭に並べられる」と言い切らない：' + vja.market[2].big + vja.market[2].small);
ok(!/いちばん高い/.test(S.S16.msg) === (S.S16.scales.length === 1), '評価の項目が1つだけなら「いちばん高い」と書かない：' + S.S16.msg);
// 入力欄の数
ok(numOf('1,200') === 1200 && numOf('１２００') === 1200 && numOf('') === null && numOf('約100') === null, '「1,200」「１２００」も数として読む');
ok(Object.fromEntries(buildSales({ ...data, v: { ...vja, ownPrice: '1,200' } }).slides.map((s) => [s.id, s])).S12.own === 1200, '自社の予定の価格「1,200」が消えない');
// 写真の縦横
const PNG_2x4 = 'data:image/png;base64,' + Buffer.from('89504e470d0a1a0a0000000d49484452000000020000000408020000', 'hex').toString('base64');
const JPG_300x500 = 'data:image/jpeg;base64,' + Buffer.from('ffd8ffe000104a46494600010100000100010000ffc0001108' + '01f4' + '012c' + '03012200021101031101', 'hex').toString('base64');
ok(JSON.stringify(imgSize(PNG_2x4)) === '{"w":2,"h":4}' && JSON.stringify(imgSize(JPG_300x500)) === '{"w":300,"h":500}' && imgSize('x') === null, '写真のもとの縦横を読む（PNG・JPEG）');
const ct = containOpts(PNG_2x4, 10, 1, 2, 1, 'right');
ok(ct.w === 0.5 && ct.h === 1 && ct.x === 11.5 && coverOpts(PNG_2x4, 0, 0, 3, 1).w === 0.5, 'ロゴは伸ばさずに枠へ収める・写真はもとの縦横を渡す');
// 色
const pl = palette(['#1F6F4A', 'nothex', '#F2C14E']);
ok(pl.main === '1F6F4A' && pl.mark === 'F2C14E', '企業の色：正しくない色は捨てる');
ok(contrast(palette(['#FFF100']).main, 'FFFFFF') >= 4.5, '薄すぎる主の色は、文字として読める濃さにする');
ok(onColor('004CA1') === 'FFFFFF' && onColor('FFF100') === '231F20', '塗りの上の文字の色（白か黒）');
ok(fileNameOf(project, 'ja', '2026-12-13') === 'サンプル食品株式会社（架空）_営業資料_タイ_日本語版_20261213.pptx' && /_English_/.test(fileNameOf(project, 'en')), 'ファイル名：' + fileNameOf(project, 'ja', '2026-12-13'));
// PowerPoint（pptxgenjs があれば）
let PptxGen = null; try { PptxGen = createRequire(import.meta.url)('pptxgenjs'); } catch { /* なし */ }
if (PptxGen) {
  const pres = renderSales(PptxGen, m2, { draftMark: true, images: {}, brandColors: ['#1F6F4A'] });
  ok(pres.slides.length === 21, `PowerPoint は21枚（${pres.slides.length}）`);
  const buf = await pres.write({ outputType: 'nodebuffer' });
  const JSZip = createRequire(import.meta.url)('jszip'); const z = await JSZip.loadAsync(buf);
  const xml = (await Promise.all(Object.keys(z.files).filter((f) => /slides\/slide\d+\.xml$/.test(f)).map((f) => z.file(f).async('string')))).join('');
  ok(!/s\/a\.jpg|cs4\/logo|supabase|token=/.test(xml), '資料の中に写真の置き場所・URL がない');
  ok(!/20代男性・学生|見本 太郎|見本 次郎/.test(xml), '資料の中に未確認の記録・人の名前がない');
  const p2 = await renderSales(PptxGen, buildSales({ ...data, v: vja, photoUses: uses, companyPhotos: cps }), { images: { 's/a.jpg': PNG_2x4, 'cs4/logo.png': PNG_2x4 } }).write({ outputType: 'nodebuffer' });
  const z2 = await JSZip.loadAsync(p2); const s13 = await z2.file('ppt/slides/slide13.xml').async('string');
  const rects = (s13.match(/<a:srcRect[^>]*>/g) || []); ok(rects.length === 1 && Number(rects[0].match(/ t="(\d+)"/)[1]) > 30000, '縦長の写真は上下を切って置く（伸ばさない）：' + rects[0]);
  const pe = await JSZip.loadAsync(await renderSales(PptxGen, buildSales({ ...data, v: { ...ven2, msgs: Object.fromEntries(SLIDES.map((s) => [s.id, 'Key message'])) }, lang: 'en' }), { draftMark: false }).write({ outputType: 'nodebuffer' }));
  const enText = (await Promise.all(Object.keys(pe.files).filter((f) => /slides\/slide\d+\.xml$/.test(f)).map((f) => pe.file(f).async('string')))).join('').match(/<a:t>[^<]*<\/a:t>/g).join('');
  ok(!/[（）：・]/.test(enText), '英語の資料に、日本語の記号（（）：・）が残らない');
  const all2 = (await Promise.all(Object.keys(z2.files).filter((f) => /(notesSlides|slides)\/[a-zA-Z]+\d+\.xml$|docProps\/.*\.xml$/.test(f)).map((f) => z2.file(f).async('string')))).join('');
  ok(!/社内ツール|in-house tool|PptxGenJS<\/dc:creator>|ページに書く/.test(all2), '発表者ノートと作成者の欄に、社内向けの言葉・部品の名前がない');
  ok(/<c:chart /.test(xml) || Object.keys(z.files).some((f) => /charts\/chart\d+\.xml$/.test(f)), 'グラフは PowerPoint の中で直せるグラフ');
} else console.log('-- pptxgenjs がないので、PowerPoint の確かめは飛ばした');
console.log(ng ? `NG ${ng}件` : 'すべて OK');
process.exit(ng ? 1 : 0);
