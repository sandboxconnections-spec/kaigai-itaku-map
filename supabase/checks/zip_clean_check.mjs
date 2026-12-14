// 書き出した PowerPoint からフォルダの項目を外す部品の確かめ：node supabase/checks/zip_clean_check.mjs
// 報告書と営業資料を作り、①フォルダの項目が0 ②ファイルの項目と中身が元と同じ ③zip として読める、を確かめる
import fs from 'fs';
import { createRequire } from 'module';
import { dropFolderEntries } from '../../app/zip_clean.js';
import { buildReport } from '../../app/report_ku.js';
import { renderReport } from '../../app/report_ku_pptx.js';
import { buildSales, draftV2 } from '../../app/sales22.js';
import { renderSales } from '../../app/sales22_pptx.js';
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? 'OK ' : 'NG ') + m); };
let req = null; for (const at of [import.meta.url, '/opt/npm-tools/node_modules/']) { try { createRequire(at)('pptxgenjs'); req = createRequire(at); break; } catch { /* 次へ */ } }
if (!req) { console.log('-- pptxgenjs がないので飛ばした'); process.exit(0); }
const PptxGen = req('pptxgenjs'); const JSZip = req('jszip');
const d = JSON.parse(fs.readFileSync(new URL('../../dev-data/projects_sample.json', import.meta.url)));
const cs = JSON.parse(fs.readFileSync(new URL('../../dev-data/companies_sample.json', import.meta.url)));
const project = d.projects.find((p) => p.id === 'pjs1');
const data = { project, records: d.records, obs: d.obs, surveys: d.surveys, sresp: d.sresp, today: '2026-12-13' };
const company = cs.companies.find((c) => c.id === project.company_id); const product = cs.products.find((p) => p.company_id === company.id);
const decks = {
  報告書: renderReport(PptxGen, buildReport(data)),
  営業資料: renderSales(PptxGen, buildSales({ ...data, company, product, v: draftV2({ ...data, company, product, lang: 'ja' }) })),
};
for (const [name, pres] of Object.entries(decks)) {
  const raw = new Uint8Array(await pres.write({ outputType: 'nodebuffer' }));
  const z0 = await JSZip.loadAsync(raw);
  const before = Object.values(z0.files).filter((f) => f.dir).length;
  const out = dropFolderEntries(raw);
  const z1 = await JSZip.loadAsync(out);
  const files0 = Object.values(z0.files).filter((f) => !f.dir).map((f) => f.name).sort();
  const files1 = Object.values(z1.files).map((f) => f.name).sort();
  let same = files0.join() === files1.join();
  for (const f of files0) if (same) same = Buffer.compare(Buffer.from(await z0.file(f).async('uint8array')), Buffer.from(await z1.file(f).async('uint8array'))) === 0;
  ok(before > 0 && !Object.values(z1.files).some((f) => f.dir), `${name}：フォルダの項目 ${before} → 0`);
  ok(same, `${name}：ファイル ${files1.length} 個の名前と中身が元と同じ`);
  ok(dropFolderEntries(out) === out || dropFolderEntries(out).length === out.length, `${name}：2回かけても変わらない`);
  if (name === '報告書') fs.writeFileSync('/tmp/zip_clean_report.pptx', out);
}
console.log(ng ? `NG ${ng}件` : 'すべて OK'); process.exit(ng ? 1 : 0);
