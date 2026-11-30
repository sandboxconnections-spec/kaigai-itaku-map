const { chromium } = require('playwright'); const fs = require('fs');
// 使い方：app/ と dev-data/ の見本を1つのフォルダに置いて（data/ に見本の JSON）、http://localhost:8765 で配る → node このファイル
const OUT = process.env.OUT || require('os').tmpdir();
(async () => {
  const b = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } }); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1366, height: 1000 }, acceptDownloads: true });
  await ctx.route(/cdn\.jsdelivr\.net\/npm\/pptxgenjs/, (r) => r.fulfill({ path: '/opt/npm-tools/node_modules/pptxgenjs/dist/pptxgen.bundle.js', contentType: 'application/javascript' }));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('http://localhost:8765/index.html'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
  await p.click('[data-pyr="すべて"]'); await p.waitForTimeout(200);
  await p.locator('.matrix tbody tr').filter({ hasText: 'ゆず塩こうじだれ' }).first().click(); await p.waitForTimeout(1000);
  console.log('button', await p.locator('#dDetail [data-ddeck]').count());
  await p.click('#dDetail [data-ddeck]'); await p.waitForTimeout(800);
  console.log('info', await p.locator('#dkInfo').innerText());
  console.log('recs listed', await p.locator('#dkRecs li').count());
  await p.click('#dkDraft'); await p.waitForTimeout(300);
  console.log('msg', await p.locator('#dkMsg').innerText());
  const v = (path) => p.locator(`#dkForm [data-p="${path}"]`).inputValue();
  for (const k of ['cover.title', 'consumers.overview', 'consumers.quotes.0', 'retailers.quote', 'product.spec.6.1', 'deal.terms.0.1', 'summary.rows.0.issue']) console.log(' ', k, '=>', JSON.stringify(await v(k)));
  // 判断が要るところを人が入れる（架空の見本）
  await p.evaluate(() => document.querySelectorAll('#dkForm details').forEach((d) => (d.open = true)));
  const fill = async (path, t) => { await p.locator(`#dkForm [data-p="${path}"]`).fill(t); };
  await fill('cover.addressee', 'Sample Trading Co., Ltd.（架空）');
  await fill('summary.rows.2.issue', '日本の調味料は200バーツ以上が多く、手に取りにくい [#rrdemo04]');
  await fill('summary.headline', 'タイの「減塩・自然素材」需要に、ゆず塩こうじだれで応えます');
  await fill('summary.issue_head', '減塩・自然素材の調味料が\n欲しいが、選択肢が少ない');
  await fill('summary.proposal_head', 'ゆず塩こうじだれを\nテスト販売から導入');
  await fill('summary.rows.0.proposal', '試食で12名中8名が購入意向（P4）');
  await fill('summary.rows.1.proposal', '149バーツ以下の価格設計（P6）');
  await fill('summary.rows.2.proposal', 'タイ語ラベル＋試食販売で3店舗テスト（P5）');
  await fill('consumers.headline', '試食した12名中8名が「買いたい」');
  await fill('consumers.stats.1.value', '8/12'); await fill('consumers.stats.1.label', '「買いたい」と回答 [#rrdemo01]');
  await fill('consumers.stats.2.value', '149バーツ'); await fill('consumers.stats.2.label', '試したい価格の目安 [#rrdemo02]');
  await fill('retailers.headline', 'バイヤーは「3店舗でテスト販売したい」');
  await fill('deal.headline', 'まず3店舗でのテスト販売から始めませんか');
  await fill('deal.contact', '合同会社SandBoxConnections まるごと海外事業部');
  // 記録から発言を入れる（欄を押してから選ぶ）
  await p.locator('#dkForm [data-p="retailers.cols.0.head"]').click();
  await p.locator('#dkRecs li').filter({ hasText: 'rrdemo06' }).locator('[data-ins="f"]').click();
  console.log('inserted', JSON.stringify(await v('retailers.cols.0.head')));
  await p.click('#dkSave'); await p.waitForTimeout(300); console.log('save', await p.locator('#dkMsg').innerText(), '|', await p.locator('#dkInfo').innerText());
  await p.locator('#dDeck').screenshot({ path: `${OUT}/editor_ja.png` });
  // 印刷画面（日本語）
  const [w1] = await Promise.all([p.waitForEvent('popup'), p.click('#dkPdf')]); await w1.waitForLoadState(); await w1.waitForTimeout(500);
  console.log('ja pages', await w1.locator('section.pg').count(), 'sups', await w1.locator('sup.ref').count());
  await w1.pdf({ path: `${OUT}/営業資料_日本語.pdf`, width: '297mm', height: '167.06mm', printBackground: true }); await w1.close();
  // PowerPoint（日本語）
  const [d1] = await Promise.all([p.waitForEvent('download'), p.click('#dkPptx')]); await d1.saveAs(`${OUT}/営業資料_日本語.pptx`); console.log('pptx ja', d1.suggestedFilename(), '|', await p.locator('#dkMsg').innerText());
  // 英語版：写す → 英語に直す
  await p.click('[data-lang="en"]'); await p.waitForTimeout(200);
  await p.click('#dkDraft'); await p.waitForTimeout(200);
  console.log('en title', JSON.stringify(await v('cover.title')), '| spec label', await p.locator('#dkForm [data-p="product.spec.0.0"]').inputValue());
  await p.click('#dkAi'); await p.waitForTimeout(200); console.log('ai(demo)', await p.locator('#dkMsg').innerText());
  await p.evaluate(() => document.querySelectorAll('#dkForm details').forEach((d) => (d.open = true)));
  const en = { 'cover.addressee': 'Sample Trading Co., Ltd. (fictional)', 'summary.headline': 'Meeting Thai demand for low-sodium, natural seasonings', 'summary.issue_head': 'Shoppers want low-sodium, natural\nseasonings, but choices are few', 'summary.proposal_head': 'Introduce Yuzu Shio-Koji Sauce\nstarting with test sales',
    'summary.rows.0.proposal': '8 of 12 tasters said they would buy (p.4)', 'summary.rows.1.proposal': 'Priced at 149 THB or less (p.6)', 'summary.rows.2.proposal': 'Thai label + in-store tasting at 3 stores (p.5)',
    'consumers.headline': '8 of 12 tasters said "I would buy it"', 'consumers.stats.1.value': '8/12', 'consumers.stats.1.label': 'would buy [#rrdemo01]', 'consumers.stats.2.value': '149 THB', 'consumers.stats.2.label': 'price they would try [#rrdemo02]',
    'consumers.quotes.0': '"If it can replace fish sauce, I\'d buy it every week" (30s, office worker) [#rrdemo01]', 'consumers.quotes.1': '"I\'d try it at 150 baht or less" (40s, homemaker) [#rrdemo02]', 'consumers.quotes.2': '"Instructions in Thai would make it easier to buy" (30s, office worker) [#rrdemo03]',
    'consumers.scenes.0': 'Dipping sauce for grilled fish and chicken [#rrdemo02]', 'consumers.scenes.1': 'As a salad dressing [#rrdemo03]',
    'retailers.headline': 'The buyer wants to start test sales at 3 stores', 'retailers.cols.0.head': 'Low-sodium sells', 'retailers.quote': '"With a Thai label and in-store tasting, we want to start test sales at 3 stores" [#rrdemo05]', 'retailers.quote_by': 'Buyer, Japanese supermarket (Bangkok)',
    'deal.headline': 'Shall we start with test sales at 3 stores?', 'deal.contact': 'SandBoxConnections LLC, Marugoto Overseas Division' };
  for (const [k, t] of Object.entries(en)) await fill(k, t);
  await p.click('#dkSave'); await p.waitForTimeout(300);
  const left = await p.locator('#dkForm .jaleft').evaluateAll((els) => els.map((e) => e.dataset.p + ' = ' + e.value));
  console.log('JA LEFT', left.length, '\n  ' + left.join('\n  '));
  if (fs.existsSync(__dirname + '/sales_deck_en_fill.json')) { for (const [k, t] of Object.entries(JSON.parse(fs.readFileSync(__dirname + '/sales_deck_en_fill.json', 'utf8')))) await fill(k, t); }
  await p.click('#dkOk'); await p.waitForTimeout(300); console.log('ok1', await p.locator('#dkMsg').innerText()); await p.click('#dkOk'); await p.waitForTimeout(300); console.log('ok', await p.locator('#dkMsg').innerText(), '|', await p.locator('#dkInfo').innerText());
  await p.locator('#dDeck').screenshot({ path: `${OUT}/editor_en.png` });
  const [w2] = await Promise.all([p.waitForEvent('popup'), p.click('#dkPdf')]); await w2.waitForLoadState(); await w2.waitForTimeout(500);
  console.log('en pages', await w2.locator('section.pg').count(), 'sups', await w2.locator('sup.ref').count(), 'lang', await w2.evaluate(() => document.documentElement.lang));
  await w2.pdf({ path: `${OUT}/営業資料_English.pdf`, width: '297mm', height: '167.06mm', printBackground: true }); await w2.close();
  const [d2] = await Promise.all([p.waitForEvent('download'), p.click('#dkPptx')]); await d2.saveAs(`${OUT}/営業資料_English.pptx`); console.log('pptx en', d2.suggestedFilename());
  // 保存が残るか（開き直し）
  await p.click('[data-dkclose]'); await p.reload(); await p.waitForTimeout(1500); await p.click('[data-pyr="すべて"]');
  await p.locator('.matrix tbody tr').filter({ hasText: 'ゆず塩こうじだれ' }).first().click(); await p.waitForTimeout(800); await p.click('#dDetail [data-ddeck]'); await p.waitForTimeout(800);
  console.log('reopen', await p.locator('#dkInfo').innerText(), '|', JSON.stringify(await v('summary.headline')));
  // 出典なし
  await p.uncheck('#dkRefs'); const [w3] = await Promise.all([p.waitForEvent('popup'), p.click('#dkPdf')]); await w3.waitForLoadState();
  console.log('no-refs pages', await w3.locator('section.pg').count(), 'sups', await w3.locator('sup.ref').count(), 'leftover tokens', (await w3.content()).includes('[#rr'));
  console.log('errors', errs); await b.close();
})();
