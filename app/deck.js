// 営業資料（段階4）：国×参加企業ごとに、インポーター向けの営業資料を日本語版と英語版で作る
// 型は「営業資料サンプル（ゆず塩こうじだれ・7ページ）」と同じ：表紙／ご提案サマリー／商品概要／消費者の声／小売店の声／お取引のご相談／製造元のご紹介
// ＋ 出典（文の中の [#記録ID] を、ページの注と最後の「出典」に出す。確認済みの記録だけを使う）
// 書き出し：画面で開いて印刷（PDF）と、PowerPoint（.pptx）
import { esc } from './worldmap.js';
import { pptxBlob } from './zip_clean.js';

const $ = (s, r = document) => r.querySelector(s);
const REF_RE = /\[#([A-Za-z0-9_-]+)\]/g;
const TBC = { ja: '確認中', en: 'To be confirmed' };
const CTY_EN = { タイ: 'Thailand', ベトナム: 'Vietnam', インド: 'India', インドネシア: 'Indonesia', マレーシア: 'Malaysia', シンガポール: 'Singapore', フィリピン: 'the Philippines', カンボジア: 'Cambodia', 台湾: 'Taiwan', 中国: 'China', 韓国: 'South Korea', アメリカ: 'the United States' };
const KIND_EN = { インタビュー: 'Interview', 店頭調査: 'Store check', 机上調査: 'Desk research', やり取り: 'Correspondence' };

// 決まった言葉（見出し・表の項目名）
export const L = {
  ja: {
    sec: ['ご提案サマリー / Summary', '01　商品概要 / Product', '02　消費者の声 / Consumers', '03　小売店の声 / Retailers', '04　お取引のご相談 / Partnership', 'Appendix / Company', '出典 / Sources'],
    to: '御中', support: '支援', issue: '現地の市場の課題', proposal: 'ご提案', photo: '商品写真', scenes: '想定される利用シーン', quotes: '購入意向の声',
    notes: '留意事項', contact: 'お問い合わせ', srcNote: '出典', srcHead: ['No.', '記録ID', '日付', '種類', '場所', '相手'], srcLead: '資料の数字と発言の出どころ（社内の調査の記録）',
    spec: ['商品名', '内容量・形状', '入数', '賞味期限・保存', '原材料・アレルゲン', '認証・表示', '供給可能数量', '製造者'],
    terms: ['想定小売価格', '卸価格・条件', '初回ロット', '支払条件', 'リードタイム', '販促サポート'],
    corp: ['社名', '代表者', '所在地', '設立', '事業内容', '主な取引先・実績', 'Webサイト'],
    cols: ['想定売場・利用シーン', '販売してみたい理由', 'こうすれば売れる'],
    steps: ['サンプル送付', '条件のすり合わせ', 'テスト販売', '本契約・定期発注'],
    defNotes: ['価格は税・送料別です', '条件はテスト販売の結果で見直します', '業務用サイズは別途ご相談ください'],
  },
  en: {
    sec: ['Summary', '01  Product', '02  Consumers', '03  Retailers', '04  Partnership', 'Appendix: Company', 'Sources'],
    to: '', support: 'Supported by', issue: 'Market challenges', proposal: 'Our proposal', photo: 'Product photo', scenes: 'Expected usage', quotes: 'What consumers said',
    notes: 'Notes', contact: 'Contact', srcNote: 'Sources', srcHead: ['No.', 'Record ID', 'Date', 'Type', 'Place', 'Respondent'], srcLead: 'Where the figures and quotes come from (our field research records)',
    spec: ['Product', 'Size / packaging', 'Units per case', 'Shelf life / storage', 'Ingredients / allergens', 'Certifications / labeling', 'Supply capacity', 'Manufacturer'],
    terms: ['Suggested retail price', 'Wholesale price / terms', 'First order', 'Payment terms', 'Lead time', 'Sales support'],
    corp: ['Company', 'Representative', 'Location', 'Founded', 'Business', 'Main customers / track record', 'Website'],
    cols: ['Where it sells', 'Why retailers want it', 'What makes it sell'],
    steps: ['Samples', 'Agree on terms', 'Test sales', 'Contract / regular orders'],
    defNotes: ['Prices exclude tax and shipping', 'Terms will be reviewed after the test sales', 'Food-service sizes are available on request'],
  },
};

const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const jpDate = (iso, lang) => { if (!iso) return ''; const [y, m, d] = iso.split('-').map(Number); return lang === 'en' ? new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }) : `${y}年${m}月${d}日`; };
const firstLine = (t) => String(t || '').split(/\n|。/)[0].trim();
const ref = (r) => ` [#${r.id}]`;

// 空の資料（言語ごと）
export function blank(lang) {
  const T = L[lang];
  return {
    cover: { addressee: '', title: '', subtitle: '', maker: '', support: lang === 'en' ? 'SandBoxConnections LLC' : '合同会社SandBoxConnections', date: today() },
    summary: { headline: '', lead: '', issue_head: '', proposal_head: '', rows: [0, 1, 2].map(() => ({ issue: '', proposal: '' })) },
    product: { headline: '', concept: '', spec: T.spec.map((k) => [k, '']) },
    consumers: { headline: '', overview: '', stats: [0, 1, 2].map(() => ({ value: '', label: '' })), scenes: ['', '', ''], quotes: ['', '', ''] },
    retailers: { headline: '', overview: '', cols: T.cols.map((t) => ({ title: t, head: '', items: ['', '', ''] })), quote: '', quote_by: '' },
    deal: { headline: '', lead: '', steps: T.steps.map((n) => ({ name: n, when: '', who: '' })), terms: T.terms.map((k) => [k, '']), notes: [...T.defNotes], contact: '' },
    company: { headline: '', lead: '', rows: T.corp.map((k) => [k, '']) },
  };
}

// 確認済みの記録・商品・会社から下書きを作る（数字の見出しなど、判断が要るところは空けておく）
export function draft({ project, country, product, company, records, lang }) {
  const c = blank(lang); const T = L[lang]; const tbc = TBC[lang];
  const en = lang === 'en';
  const pname = en ? (product?.name_en || product?.name_ja || project.product_name || '') : (product?.name_ja || project.product_name || '');
  const cname = company?.name || project.client_name || '';
  const cty = en ? (CTY_EN[country] || country) : country;
  const ok = records.filter((r) => r.status === '確認済み' && (!r.country || !country || r.country === country));
  const consumer = ok.filter((r) => r.target === '消費者');
  const retail = ok.filter((r) => r.target === '小売店・バイヤー' || (r.kind === '店頭調査' && r.target !== '消費者'));
  const pick = (arr, f, n = 3) => arr.filter(f).slice(0, n);

  c.cover.title = en ? `Proposal: ${pname} for the ${cty} market` : `${cty}における\n「${pname}」のお取扱いのご提案`;
  c.cover.subtitle = en ? '' : 'Product Proposal';
  c.cover.maker = en ? `${cname} (Manufacturer)` : `${cname}（製造元）`;

  c.summary.lead = en ? 'Based on our survey of local consumers and retailers, we propose the following.' : '現地の消費者・小売店への調査をもとに、以下のとおりご提案します';
  const issues = pick(ok, (r) => ['ターゲット市場', '競合・価格', '国の概況'].includes(r.deck_section) && r.findings);
  c.summary.rows = [0, 1, 2].map((i) => ({ issue: issues[i] ? firstLine(issues[i].findings) + ref(issues[i]) : '', proposal: '' }));

  c.product.headline = en ? `${pname}` : `${pname}のご紹介`;
  c.product.concept = product?.description || product?.story || '';
  const specV = [
    product ? (en ? `${pname}${product.name_ja ? ` (${product.name_ja})` : ''}` : `${product.name_ja}${product.name_en ? `（英名：${product.name_en}）` : ''}`) : pname,
    tbc, tbc, tbc, tbc, product?.certifications || tbc, product?.min_order_qty || tbc, [cname, company?.prefecture].filter(Boolean).join(en ? ', ' : '（') + (company?.prefecture && !en ? '）' : ''),
  ];
  c.product.spec = T.spec.map((k, i) => [k, specV[i] || tbc]);

  const cities = [...new Set(consumer.map((r) => r.city).filter(Boolean))];
  c.consumers.overview = consumer.length ? (en ? `Survey: ${consumer.length} consumer interviews${cities.length ? ` in ${cities.join(', ')}` : ''}` : `調査概要：${cities.join('・') || cty}の消費者 ${consumer.length}件の聞き取り`) : '';
  c.consumers.stats[0] = consumer.length ? { value: en ? `${consumer.length}` : `${consumer.length}件`, label: en ? 'consumer interviews' : '消費者への聞き取り' } : { value: '', label: '' };
  const scenes = pick(ok, (r) => r.deck_section === '使用シーン' && r.findings);
  c.consumers.scenes = [0, 1, 2].map((i) => (scenes[i] ? firstLine(scenes[i].findings) + ref(scenes[i]) : ''));
  const cq = pick(consumer, (r) => r.quotes);
  c.consumers.quotes = [0, 1, 2].map((i) => (cq[i] ? `「${firstLine(cq[i].quotes)}」${cq[i].respondent ? (en ? ` (${cq[i].respondent})` : `（${cq[i].respondent}）`) : ''}${ref(cq[i])}` : ''));

  const places = [...new Set(retail.map((r) => r.place).filter(Boolean))];
  c.retailers.overview = retail.length ? (en ? `Retailers interviewed: ${retail.length}${places.length ? ` (${places.slice(0, 4).join(', ')})` : ''}` : `ヒアリング先：小売店 ${retail.length}件${places.length ? `（${places.slice(0, 4).join('・')}）` : ''}`) : '';
  const groups = [['使用シーン', 'ターゲット市場', '競合・価格'], ['国の概況', 'ペルソナ', ''], ['販路・取扱条件', '規制・法律', '展示会']];
  c.retailers.cols.forEach((col, i) => { const it = pick(retail, (r) => groups[i].includes(r.deck_section) && r.findings); col.items = [0, 1, 2].map((j) => (it[j] ? firstLine(it[j].findings) + ref(it[j]) : '')); });
  const rq = retail.find((r) => r.quotes);
  if (rq) { c.retailers.quote = `「${firstLine(rq.quotes)}」${ref(rq)}`; c.retailers.quote_by = [rq.respondent, rq.city].filter(Boolean).join(en ? ', ' : '（') + (rq.city && rq.respondent && !en ? '）' : ''); }

  const prices = ok.filter((r) => r.price != null && r.currency);
  const termV = [prices.length ? (en ? `Competitors on shelf: ${Math.min(...prices.map((r) => r.price))}–${Math.max(...prices.map((r) => r.price))} ${prices[0].currency}` : `店頭の競合：${Math.min(...prices.map((r) => r.price))}〜${Math.max(...prices.map((r) => r.price))} ${prices[0].currency}`) + prices.slice(0, 3).map(ref).join('') : tbc, tbc, product?.min_order_qty || tbc, tbc, product?.lead_time || tbc, tbc];
  c.deal.terms = T.terms.map((k, i) => [k, termV[i]]);
  c.deal.lead = en ? 'Based on what consumers and retailers told us, we would like to discuss the following steps and terms.' : '消費者・小売店の声をふまえ、以下の進め方と条件でのお取引をご相談させてください';

  c.company.headline = en ? 'About the manufacturer' : '製造元のご紹介';
  c.company.lead = company?.description ? firstLine(company.description) : '';
  const corpV = [cname, tbc, company?.address || company?.prefecture || tbc, tbc, company?.description || tbc, company?.sales_channels || tbc, company?.url || ''];
  c.company.rows = T.corp.map((k, i) => [k, corpV[i]]);
  return c;
}

/* ---------- 出典（[#記録ID]）---------- */
export function refsIn(obj) { const out = []; JSON.stringify(obj).replace(REF_RE, (_, id) => { if (!out.includes(id)) out.push(id); return ''; }); return out; }
// 文を HTML にする：[#id] を上付きの番号に。番号は資料全体で通し
function rich(text, num, show) { return esc(text).replace(/\n/g, '<br>').replace(REF_RE, (_, id) => (show && num.has(id) ? `<sup class="ref">${num.get(id)}</sup>` : '')); }
const plain = (t) => String(t || '').replace(REF_RE, '').replace(/\s+$/, '');

// 出典の載せ方。日本語版は場所・相手まで、英語版は記録ID・日付・種類だけ（記録の中身は日本語のため。IDから元の記録へたどれる）
const srcMeta = (r, lang) => (lang === 'en' ? [r.recorded_on, KIND_EN[r.kind] || r.kind] : [r.recorded_on, r.kind, r.city]).filter(Boolean).join(' ');
function srcRows(row, lang) {
  if (!row) return lang === 'en' ? L.en.srcHead.slice(0, 4) : L.ja.srcHead;
  const [n, id, r] = row;
  return lang === 'en' ? [n, id, r.recorded_on || '', KIND_EN[r.kind] || r.kind || ''] : [n, id, r.recorded_on || '', r.kind || '', [r.city, r.place].filter(Boolean).join(' '), r.respondent || ''];
}
// 英語版に日本語が残っている欄（[#記録ID] は除く）
const JP = /[\u3040-\u30ff\u3400-\u9fff\uff01-\uff5e]/;
export function jaLeft(c) {
  const out = [];
  for (const [, fields] of FORM) for (const [path, , kind] of fields) { const p = kind === 'kv' ? `${path}.1` : path; const v = String(getP(c, p) ?? '').replace(REF_RE, ''); if (JP.test(v)) out.push(p); if (kind === 'kv' && JP.test(String(getP(c, `${path}.0`) ?? ''))) out.push(`${path}.0`); }
  return out;
}

/* ---------- 画面で開いて印刷（PDF） ---------- */
const CSS = `@import url('https://fonts.googleapis.com/css2?family=BIZ+UDGothic:wght@400;700&display=swap');
@page{size:297mm 167.06mm;margin:0}*{box-sizing:border-box}
body{margin:0;background:#E9EDF2;font-family:'BIZ UDGothic','Hiragino Sans','Yu Gothic',sans-serif;color:#231F20;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.bar{position:sticky;top:0;z-index:2;display:flex;gap:10px;align-items:center;padding:10px 16px;background:#231F20;color:#fff;font-size:14px}
.bar button{font:inherit;font-weight:700;padding:8px 16px;border-radius:999px;border:0;background:#FEF56C;color:#231F20;cursor:pointer}
.pg{width:297mm;height:167.06mm;margin:16px auto;background:#fff;position:relative;padding:11mm 13mm 14mm;overflow:hidden;page-break-after:always;box-shadow:0 4px 18px rgba(0,0,0,.15)}
@media print{body{background:#fff}.bar{display:none}.pg{margin:0;box-shadow:none}}
.pill{display:inline-block;background:#231F20;color:#fff;font-weight:700;font-size:10.5pt;padding:4pt 16pt;border-radius:999px}
h1{font-size:25pt;margin:5mm 0 2mm;line-height:1.3}.lead{font-size:11.5pt;font-weight:700;margin:0 0 7mm}
.foot{position:absolute;left:13mm;right:13mm;bottom:5mm;display:flex;justify-content:space-between;font-size:8pt;color:#4A4F5C}
.src{position:absolute;left:13mm;right:13mm;bottom:10mm;font-size:7.5pt;color:#4A4F5C}
.box{border:1.6pt solid #231F20;border-radius:6pt;box-shadow:2.5pt 2.5pt 0 rgba(35,31,32,.7);background:#fff;position:relative}
.yel{background:#FEF56C}.tag{position:absolute;top:-9pt;left:50%;transform:translateX(-50%);background:#231F20;color:#fff;font-weight:700;font-size:10pt;padding:3.5pt 18pt;border-radius:999px;white-space:nowrap}
sup.ref{font-size:7pt;color:#ED0E69;margin-left:1pt}
table.t{border-collapse:collapse;width:100%;font-size:10.5pt}table.t th,table.t td{border:.8pt solid #231F20;padding:2.8mm 3mm;text-align:left;vertical-align:middle}table.t th{background:#E9F7FD;width:30%;white-space:nowrap}
.cover .to{font-size:15pt;font-weight:700;margin-top:12mm}.cover .ttl{border:1.6pt solid #231F20;border-radius:6pt;padding:11mm 12mm;margin:6mm 0 10mm;box-shadow:2.5pt 2.5pt 0 rgba(35,31,32,.7)}
.cover .ttl b{display:block;font-size:30pt;line-height:1.35;white-space:pre-line}.cover .ttl i{display:block;font-style:normal;color:#004CA1;font-weight:700;font-size:13pt;margin-top:6mm}
.cover .mk{font-size:17pt;font-weight:700}.cover .sp{font-size:11.5pt;margin-top:4mm}
.sum{display:grid;grid-template-columns:1fr 12mm 1fr;gap:0;align-items:center}.sum .box{padding:11mm 8mm 6mm;min-height:84mm}.sum .head{text-align:center;font-weight:700;font-size:13pt;line-height:1.45;margin-bottom:6mm;white-space:pre-line}
.sum ul{list-style:none;margin:0;padding:0}.sum li{display:flex;gap:3.5mm;align-items:flex-start;font-size:11pt;line-height:1.45;margin:0 0 5mm}.sum li i{flex:none;width:7mm;height:7mm;border-radius:50%;background:#231F20;color:#fff;font-style:normal;font-size:9pt;display:grid;place-items:center}.sum .yel li i{background:#fff;color:#231F20;border:1.4pt solid #231F20}
.arrow{font-size:28pt;text-align:center}
.prod{display:grid;grid-template-columns:78mm 1fr;gap:8mm}.prod .ph{padding:5mm}.prod .ph .img{height:52mm;background:#E9F7FD;border-radius:4pt;display:grid;place-items:center;font-size:8pt;color:#4A4F5C;overflow:hidden}.prod .ph .img img{width:100%;height:100%;object-fit:cover}
.prod .ph .yel{margin-top:5mm;padding:4mm;border-radius:4pt;font-size:11pt;line-height:1.45;font-weight:700;text-align:center}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:7mm;margin-bottom:10mm}.stats .box{text-align:center;padding:5mm}.stats b{display:block;font-size:28pt;color:#004CA1}.stats span{font-size:10.5pt;font-weight:700}
.two{display:grid;grid-template-columns:1fr 1fr;gap:8mm}.two .box{padding:9mm 7mm 4mm;font-size:10.5pt;line-height:1.5;min-height:46mm}.two p{margin:0 0 3mm}
.cols{display:grid;grid-template-columns:repeat(3,1fr);gap:8mm;margin-bottom:9mm}.cols .box{padding:10mm 5mm 4mm;min-height:58mm}.cols .yel{border-radius:4pt;padding:3mm;text-align:center;font-weight:700;font-size:11pt;margin-bottom:4mm}.cols ul{margin:0;padding-left:5mm;font-size:10pt;line-height:1.5}
.q{padding:5mm 8mm;font-weight:700;font-size:13pt}.q small{display:block;font-weight:400;font-size:9pt;color:#4A4F5C;margin-top:1mm}
.steps{display:grid;grid-template-columns:repeat(4,1fr);gap:1.5mm;margin-bottom:8mm}.steps div{text-align:center}.steps b{display:block;background:#231F20;color:#fff;font-size:10.5pt;padding:3mm 1mm;clip-path:polygon(0 0,93% 0,100% 50%,93% 100%,0 100%,4% 50%)}.steps div:nth-child(3) b{background:#FEF56C;color:#231F20}
.steps em{display:block;font-style:normal;color:#004CA1;font-weight:700;font-size:10pt;margin-top:2mm}.steps small{font-size:9.5pt}
.deal{display:grid;grid-template-columns:1fr 78mm;gap:7mm}.deal .side .box{padding:4mm 5mm;font-size:10pt;line-height:1.5;margin-bottom:5mm}.deal .side ul{margin:1mm 0 0;padding-left:4mm}.deal .ct{border-color:#ED0E69}.deal .ct b{color:#ED0E69}
.corp{display:grid;grid-template-columns:1fr 80mm;gap:8mm}.corp .ph{height:40mm;margin-bottom:6mm;display:grid;place-items:center;font-size:8pt;color:#4A4F5C;background:#E9F7FD}
table.s{border-collapse:collapse;width:100%;font-size:9.5pt}table.s th,table.s td{border-bottom:.6pt solid #B8C2CF;padding:2.2mm 2.5mm;text-align:left}table.s th{background:#231F20;color:#fff}`;

export function deckHTML(c, { lang, records = [], showRefs = true, photo = '', pageOffset = 0, toolbar = true } = {}) {
  const T = L[lang];
  const order = refsIn(c);
  const num = new Map(order.map((id, i) => [id, i + 1]));
  const recBy = new Map(records.map((r) => [r.id, r]));
  const R = (t) => rich(t, num, showRefs);
  const pages = [];
  const foot = (n) => `<div class="foot"><span>${esc(plain(c.cover.maker))} × SandBoxConnections</span><span>${n + pageOffset}</span></div>`;
  const srcOf = (part) => { if (!showRefs) return ''; const ids = refsIn(part).filter((id) => num.has(id)); return ids.length ? `<div class="src">${T.srcNote}${lang === 'en' ? ': ' : '：'}${ids.map((id) => `${num.get(id)} ${esc(id)}${recBy.has(id) ? ` (${esc(srcMeta(recBy.get(id), lang))})` : ''}`).join('　')}</div>` : ''; };
  const page = (inner, part, n) => pages.push(`<section class="pg">${inner}${srcOf(part)}${foot(n)}</section>`);

  // 1 表紙
  pages.push(`<section class="pg cover"><div class="to">${esc(c.cover.addressee)}${c.cover.addressee && T.to ? ' ' + T.to : ''}</div>
    <div class="ttl"><b>${R(c.cover.title)}</b>${c.cover.subtitle ? `<i>${esc(c.cover.subtitle)}${c.cover.addressee && lang === 'ja' ? ` for ${esc(c.cover.addressee)}` : ''}</i>` : ''}</div>
    <div class="mk">${esc(c.cover.maker)}</div><div class="sp">${T.support}${lang === 'en' ? ': ' : '：'}${esc(c.cover.support)}${lang === 'en' ? ' | ' : '　｜　'}${esc(jpDate(c.cover.date, lang))}</div>${foot(1)}</section>`);
  // 2 サマリー
  const s = c.summary;
  page(`<span class="pill">${T.sec[0]}</span><h1>${R(s.headline)}</h1><p class="lead">${R(s.lead)}</p>
    <div class="sum"><div class="box"><span class="tag">${T.issue}</span><div class="head">${R(s.issue_head)}</div><ul>${s.rows.filter((r) => r.issue).map((r) => `<li><i>✕</i><span>${R(r.issue)}</span></li>`).join('')}</ul></div>
    <div class="arrow">➡</div>
    <div class="box yel"><span class="tag">${T.proposal}</span><div class="head">${R(s.proposal_head)}</div><ul>${s.rows.filter((r) => r.proposal).map((r) => `<li><i>○</i><span>${R(r.proposal)}</span></li>`).join('')}</ul></div></div>`, s, 2);
  // 3 商品概要
  const p = c.product;
  page(`<span class="pill">${T.sec[1]}</span><h1>${R(p.headline)}</h1>
    <div class="prod"><div class="box ph"><div class="img">${photo ? `<img src="${esc(photo)}" alt="">` : T.photo}</div>${p.concept ? `<div class="yel">${R(p.concept)}</div>` : ''}</div>
    <table class="t">${p.spec.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${R(v)}</td></tr>`).join('')}</table></div>`, p, 3);
  // 4 消費者の声
  const u = c.consumers;
  page(`<span class="pill">${T.sec[2]}</span><h1>${R(u.headline)}</h1><p class="lead">${R(u.overview)}</p>
    <div class="stats">${u.stats.map((x, i) => `<div class="box${i === 0 ? ' yel' : ''}"><b>${R(x.value)}</b><span>${R(x.label)}</span></div>`).join('')}</div>
    <div class="two"><div class="box"><span class="tag">${T.scenes}</span>${u.scenes.filter(Boolean).map((t) => `<p>● ${R(t)}</p>`).join('')}</div>
    <div class="box"><span class="tag">${T.quotes}</span>${u.quotes.filter(Boolean).map((t) => `<p>${R(t)}</p>`).join('')}</div></div>`, u, 4);
  // 5 小売店の声
  const r = c.retailers;
  page(`<span class="pill">${T.sec[3]}</span><h1>${R(r.headline)}</h1><p class="lead">${R(r.overview)}</p>
    <div class="cols">${r.cols.map((col) => `<div class="box"><span class="tag">${esc(col.title)}</span>${col.head ? `<div class="yel">${R(col.head)}</div>` : ''}<ul>${col.items.filter(Boolean).map((t) => `<li>${R(t)}</li>`).join('')}</ul></div>`).join('')}</div>
    ${r.quote ? `<div class="box q">${R(r.quote)}<small>${R(r.quote_by)}</small></div>` : ''}`, r, 5);
  // 6 お取引のご相談
  const d = c.deal;
  page(`<span class="pill">${T.sec[4]}</span><h1>${R(d.headline)}</h1><p class="lead">${R(d.lead)}</p>
    <div class="steps">${d.steps.map((x, i) => `<div><b>STEP ${i + 1}　${esc(x.name)}</b><em>${esc(x.when)}</em><small>${esc(x.who)}</small></div>`).join('')}</div>
    <div class="deal"><table class="t">${d.terms.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${R(v)}</td></tr>`).join('')}</table>
    <div class="side"><div class="box"><b>${T.notes}</b><ul>${d.notes.filter(Boolean).map((t) => `<li>${R(t)}</li>`).join('')}</ul></div>${d.contact ? `<div class="box ct"><b>${T.contact}</b><br>${R(d.contact)}</div>` : ''}</div></div>`, d, 6);
  // 7 製造元
  const k = c.company;
  page(`<span class="pill">${T.sec[5]}</span><h1>${R(k.headline)}</h1><p class="lead">${R(k.lead)}</p>
    <div class="corp"><table class="t">${k.rows.filter(([, v]) => v).map(([a, b]) => `<tr><th>${esc(a)}</th><td>${R(b)}</td></tr>`).join('')}</table>
    <div><div class="box ph">${lang === 'en' ? 'Factory / production' : '工場・製造風景'}</div><div class="box ph">${lang === 'en' ? 'Product lineup' : '商品ラインナップ'}</div></div></div>`, k, 7);
  // 8 出典
  if (showRefs && order.length) {
    pages.push(`<section class="pg"><span class="pill">${T.sec[6]}</span><h1>${T.sec[6].split(' /')[0]}</h1><p class="lead">${T.srcLead}</p>
      <table class="s"><tr>${srcRows(null, lang).map((h) => `<th>${h}</th>`).join('')}</tr>${order.map((id) => `<tr>${srcRows([num.get(id), id, recBy.get(id) || {}], lang).map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</table>${foot(8)}</section>`);
  }
  const bar = toolbar ? `<div class="bar"><span>${lang === 'en' ? 'English version' : '日本語版'}：${esc(plain(c.cover.title).replace(/\n/g, ' '))}</span><button onclick="print()">${lang === 'en' ? 'Print / save as PDF' : '印刷・PDFに保存'}</button></div>` : '';
  return `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><title>${esc(plain(c.cover.title).replace(/\n/g, ' '))}</title><style>${CSS}</style></head><body>${bar}${pages.join('')}</body></html>`;
}

/* ---------- PowerPoint（.pptx） ---------- */
let pptxLib = null;
function loadPptx() {
  if (window.PptxGenJS) return Promise.resolve(window.PptxGenJS);
  if (pptxLib) return pptxLib;
  pptxLib = new Promise((ok, ng) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/pptxgenjs@4.0.1/dist/pptxgen.bundle.js'; s.onload = () => ok(window.PptxGenJS); s.onerror = () => { pptxLib = null; ng(new Error('PowerPointを作る部品を読み込めなかった（ネットにつながっているか確かめてほしい）')); }; document.head.appendChild(s); });
  return pptxLib;
}
export async function deckPptx(c, { lang, records = [], showRefs = true, fileName = 'deck.pptx', save = true } = {}) {
  const Pptx = await loadPptx();
  const T = L[lang]; const pres = new Pptx(); pres.layout = 'LAYOUT_WIDE'; // 13.33 x 7.5（サンプルと同じ）
  const F = 'BIZ UDGothic'; const INK = '231F20'; const Y = 'FEF56C'; const NAVY = '004CA1'; const LB = 'E9F7FD';
  const order = refsIn(c); const num = new Map(order.map((id, i) => [id, i + 1])); const recBy = new Map(records.map((r) => [r.id, r]));
  const txt = (t) => plain(t).replace(REF_RE, '') + (showRefs ? refsIn(t).filter((id) => num.has(id)).map((id) => `[${num.get(id)}]`).join('') : '');
  const box = (s, x, y, w, h, fill = 'FFFFFF') => s.addShape(pres.ShapeType.roundRect, { x, y, w, h, rectRadius: 0.08, fill: { color: fill }, line: { color: INK, width: 1.75 }, shadow: { type: 'outer', color: INK, opacity: 0.7, blur: 0, offset: 3, angle: 45 } });
  const tag = (s, x, y, w, t) => { s.addShape(pres.ShapeType.roundRect, { x, y, w, h: 0.32, rectRadius: 0.16, fill: { color: INK }, line: { color: INK } }); s.addText(t, { x, y, w, h: 0.32, fontFace: F, fontSize: 11, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', margin: 0 }); };
  const head = (s, sec, title, lead) => { tag(s, 0.45, 0.3, Math.min(4.5, 0.6 + sec.length * 0.12), sec); s.addText(txt(title), { x: 0.45, y: 0.75, w: 12.4, h: 0.7, fontFace: F, fontSize: 26, bold: true, color: INK, margin: 0, valign: 'middle' }); if (lead) s.addText(txt(lead), { x: 0.45, y: 1.45, w: 12.4, h: 0.35, fontFace: F, fontSize: 12, bold: true, color: INK, margin: 0 }); };
  const foot = (s, n, part) => {
    s.addText(`${plain(c.cover.maker)} × SandBoxConnections`, { x: 0.45, y: 7.05, w: 8, h: 0.25, fontFace: F, fontSize: 9, color: '4A4F5C', margin: 0 });
    s.addText(String(n), { x: 12.4, y: 7.05, w: 0.5, h: 0.25, fontFace: F, fontSize: 9, color: '4A4F5C', align: 'right', margin: 0 });
    if (showRefs && part) { const ids = refsIn(part).filter((id) => num.has(id)); if (ids.length) s.addText(T.srcNote + (lang === 'en' ? ': ' : '：') + ids.map((id) => `[${num.get(id)}] ${id}${recBy.has(id) ? ` ${srcMeta(recBy.get(id), lang)}` : ''}`).join('　'), { x: 0.45, y: 6.72, w: 12.4, h: 0.3, fontFace: F, fontSize: 8, color: '4A4F5C', margin: 0 }); }
  };
  // 行が1つもない表は描かない（空の配列を渡すと pptxgenjs が「Array expected」で止まり、書き出し全体が失敗していた）
  const table = (s, rows, x, y, w, kw) => rows.length && s.addTable(rows.map(([k, v]) => [{ text: k, options: { bold: true, fill: { color: LB } } }, { text: txt(v) }]), { x, y, w, colW: [kw, w - kw], fontFace: F, fontSize: 11, color: INK, border: { type: 'solid', pt: 0.75, color: INK }, margin: 0.08, valign: 'middle' });
  // 1 表紙
  let s = pres.addSlide();
  if (c.cover.addressee) s.addText(`${c.cover.addressee}${T.to ? ' ' + T.to : ''}`, { x: 0.45, y: 0.7, w: 9, h: 0.45, fontFace: F, fontSize: 18, bold: true, color: INK, margin: 0 });
  box(s, 0.45, 1.35, 12.4, 2.45);
  s.addText([{ text: txt(c.cover.title), options: { fontSize: 32, bold: true, breakLine: true } }, ...(c.cover.subtitle ? [{ text: c.cover.subtitle + (c.cover.addressee && lang === 'ja' ? ` for ${c.cover.addressee}` : ''), options: { fontSize: 14, bold: true, color: NAVY } }] : [])], { x: 0.85, y: 1.5, w: 11.7, h: 2.2, fontFace: F, color: INK, margin: 0, valign: 'middle', paraSpaceAfter: 8 });
  s.addText(c.cover.maker, { x: 0.45, y: 4.25, w: 12, h: 0.45, fontFace: F, fontSize: 20, bold: true, color: INK, margin: 0 });
  s.addText(`${T.support}${lang === 'en' ? ': ' : '：'}${c.cover.support}${lang === 'en' ? ' | ' : '　｜　'}${jpDate(c.cover.date, lang)}`, { x: 0.45, y: 4.8, w: 12, h: 0.35, fontFace: F, fontSize: 13, color: INK, margin: 0 });
  foot(s, 1);
  // 2 サマリー
  const sm = c.summary; s = pres.addSlide(); head(s, T.sec[0], sm.headline, sm.lead);
  box(s, 0.45, 2.15, 5.7, 4.35); box(s, 7.15, 2.15, 5.7, 4.35, Y); tag(s, 1.8, 2.0, 3.0, T.issue); tag(s, 8.5, 2.0, 3.0, T.proposal);
  s.addText(txt(sm.issue_head), { x: 0.7, y: 2.45, w: 5.2, h: 0.8, fontFace: F, fontSize: 14, bold: true, align: 'center', color: INK, margin: 0 });
  s.addText(txt(sm.proposal_head), { x: 7.4, y: 2.45, w: 5.2, h: 0.8, fontFace: F, fontSize: 14, bold: true, align: 'center', color: INK, margin: 0 });
  sm.rows.forEach((r, i) => { if (r.issue) s.addText(`✕  ${txt(r.issue)}`, { x: 0.75, y: 3.35 + i * 0.98, w: 5.15, h: 0.85, fontFace: F, fontSize: 12, color: INK, margin: 0, valign: 'middle' }); if (r.proposal) s.addText(`○  ${txt(r.proposal)}`, { x: 7.45, y: 3.35 + i * 0.98, w: 5.15, h: 0.85, fontFace: F, fontSize: 12, color: INK, margin: 0, valign: 'middle' }); });
  s.addShape(pres.ShapeType.rightArrow, { x: 6.35, y: 3.95, w: 0.6, h: 0.7, fill: { color: INK }, line: { color: INK } });
  foot(s, 2, sm);
  // 3 商品概要
  const pr = c.product; s = pres.addSlide(); head(s, T.sec[1], pr.headline, '');
  box(s, 0.45, 1.9, 3.9, 4.6); s.addShape(pres.ShapeType.roundRect, { x: 0.7, y: 2.1, w: 3.4, h: 2.6, rectRadius: 0.06, fill: { color: LB }, line: { color: LB } });
  s.addText(T.photo, { x: 0.7, y: 2.1, w: 3.4, h: 2.6, fontFace: F, fontSize: 11, color: '4A4F5C', align: 'center', valign: 'middle', margin: 0 });
  if (pr.concept) { s.addShape(pres.ShapeType.roundRect, { x: 0.7, y: 4.9, w: 3.4, h: 1.35, rectRadius: 0.06, fill: { color: Y }, line: { color: Y } }); s.addText(txt(pr.concept), { x: 0.8, y: 4.9, w: 3.2, h: 1.35, fontFace: F, fontSize: 12, bold: true, color: INK, align: 'center', valign: 'middle', margin: 0 }); }
  table(s, pr.spec, 4.75, 1.9, 8.1, 2.1); foot(s, 3, pr);
  // 4 消費者の声
  const cs = c.consumers; s = pres.addSlide(); head(s, T.sec[2], cs.headline, cs.overview);
  cs.stats.forEach((x, i) => { box(s, 0.45 + i * 4.2, 2.05, 3.9, 1.45, i === 0 ? Y : 'FFFFFF'); s.addText([{ text: txt(x.value), options: { fontSize: 30, bold: true, color: NAVY, breakLine: true } }, { text: txt(x.label), options: { fontSize: 12, bold: true, color: INK } }], { x: 0.55 + i * 4.2, y: 2.1, w: 3.7, h: 1.35, fontFace: F, align: 'center', valign: 'middle', margin: 0 }); });
  box(s, 0.45, 3.95, 6.0, 2.6); box(s, 6.85, 3.95, 6.0, 2.6); tag(s, 1.95, 3.8, 3.0, T.scenes); tag(s, 8.35, 3.8, 3.0, T.quotes);
  s.addText(cs.scenes.filter(Boolean).map((t, i, a) => ({ text: '● ' + txt(t), options: { breakLine: i < a.length - 1 } })), { x: 0.75, y: 4.25, w: 5.5, h: 2.15, fontFace: F, fontSize: 12, color: INK, margin: 0, paraSpaceAfter: 6, valign: 'top' });
  s.addText(cs.quotes.filter(Boolean).map((t, i, a) => ({ text: txt(t), options: { breakLine: i < a.length - 1 } })), { x: 7.15, y: 4.25, w: 5.5, h: 2.15, fontFace: F, fontSize: 12, color: INK, margin: 0, paraSpaceAfter: 6, valign: 'top' });
  foot(s, 4, cs);
  // 5 小売店の声
  const rt = c.retailers; s = pres.addSlide(); head(s, T.sec[3], rt.headline, rt.overview);
  rt.cols.forEach((col, i) => { const x = 0.45 + i * 4.2; box(s, x, 2.15, 3.9, 2.9); tag(s, x + 0.45, 2.0, 3.0, col.title); if (col.head) { s.addShape(pres.ShapeType.roundRect, { x: x + 0.2, y: 2.5, w: 3.5, h: 0.55, rectRadius: 0.06, fill: { color: Y }, line: { color: Y } }); s.addText(txt(col.head), { x: x + 0.25, y: 2.5, w: 3.4, h: 0.55, fontFace: F, fontSize: 13, bold: true, color: INK, align: 'center', valign: 'middle', margin: 0 }); } s.addText(col.items.filter(Boolean).map((t, j, a) => ({ text: txt(t), options: { bullet: true, breakLine: j < a.length - 1 } })), { x: x + 0.2, y: 3.15, w: 3.5, h: 1.8, fontFace: F, fontSize: 11, color: INK, margin: 0, valign: 'top' }); });
  if (rt.quote) { box(s, 0.45, 5.35, 12.4, 1.15); s.addText([{ text: txt(rt.quote), options: { fontSize: 15, bold: true, breakLine: true } }, { text: txt(rt.quote_by), options: { fontSize: 10, color: '4A4F5C' } }], { x: 0.75, y: 5.4, w: 11.9, h: 1.05, fontFace: F, color: INK, margin: 0, valign: 'middle' }); }
  foot(s, 5, rt);
  // 6 お取引のご相談
  const dl = c.deal; s = pres.addSlide(); head(s, T.sec[4], dl.headline, dl.lead);
  dl.steps.forEach((x, i) => { const sx = 0.45 + i * 3.12; s.addShape(pres.ShapeType.chevron, { x: sx, y: 2.0, w: 3.05, h: 0.5, fill: { color: i === 2 ? Y : INK }, line: { color: INK } }); s.addText(`STEP ${i + 1}　${x.name}`, { x: sx + 0.15, y: 2.0, w: 2.8, h: 0.5, fontFace: F, fontSize: 11, bold: true, color: i === 2 ? INK : 'FFFFFF', align: 'center', valign: 'middle', margin: 0 }); s.addText([{ text: x.when, options: { bold: true, color: NAVY, breakLine: true } }, { text: x.who, options: { color: INK } }], { x: sx, y: 2.55, w: 3.05, h: 0.6, fontFace: F, fontSize: 10, align: 'center', margin: 0 }); });
  table(s, dl.terms, 0.45, 3.4, 8.6, 2.1);
  box(s, 9.4, 3.4, 3.45, 1.9); s.addText([{ text: T.notes, options: { bold: true, breakLine: true } }, ...dl.notes.filter(Boolean).map((t, i, a) => ({ text: txt(t), options: { bullet: true, breakLine: i < a.length - 1 } }))], { x: 9.55, y: 3.5, w: 3.2, h: 1.7, fontFace: F, fontSize: 10, color: INK, margin: 0, valign: 'top' });
  if (dl.contact) { s.addShape(pres.ShapeType.roundRect, { x: 9.4, y: 5.55, w: 3.45, h: 0.95, rectRadius: 0.08, fill: { color: 'FFFFFF' }, line: { color: 'ED0E69', width: 1.75 } }); s.addText([{ text: T.contact, options: { bold: true, color: 'ED0E69', breakLine: true } }, { text: txt(dl.contact), options: { color: INK } }], { x: 9.55, y: 5.6, w: 3.2, h: 0.85, fontFace: F, fontSize: 10, margin: 0, valign: 'middle' }); }
  foot(s, 6, dl);
  // 7 製造元
  const co = c.company; s = pres.addSlide(); tag(s, 0.45, 0.3, 2.6, T.sec[5]);
  s.addText(txt(co.headline), { x: 0.45, y: 0.75, w: 12.4, h: 0.7, fontFace: F, fontSize: 26, bold: true, color: INK, margin: 0 });
  if (co.lead) s.addText(txt(co.lead), { x: 0.45, y: 1.45, w: 12.4, h: 0.35, fontFace: F, fontSize: 12, bold: true, color: INK, margin: 0 });
  table(s, co.rows.filter(([, v]) => v), 0.45, 2.0, 8.1, 2.1);
  [lang === 'en' ? 'Factory / production' : '工場・製造風景', lang === 'en' ? 'Product lineup' : '商品ラインナップ'].forEach((t, i) => { s.addShape(pres.ShapeType.roundRect, { x: 9.0, y: 2.0 + i * 2.3, w: 3.85, h: 2.05, rectRadius: 0.08, fill: { color: LB }, line: { color: INK, width: 1 } }); s.addText(t, { x: 9.0, y: 2.0 + i * 2.3, w: 3.85, h: 2.05, fontFace: F, fontSize: 11, color: '4A4F5C', align: 'center', valign: 'middle', margin: 0 }); });
  foot(s, 7, co);
  // 8 出典
  if (showRefs && order.length) {
    s = pres.addSlide(); tag(s, 0.45, 0.3, 2.2, T.sec[6]);
    s.addText(T.srcLead, { x: 0.45, y: 0.8, w: 12.4, h: 0.45, fontFace: F, fontSize: 14, bold: true, color: INK, margin: 0 });
    const head = srcRows(null, lang);
    s.addTable([head.map((h) => ({ text: h, options: { bold: true, color: 'FFFFFF', fill: { color: INK } } })), ...order.map((id) => srcRows([num.get(id), id, recBy.get(id) || {}], lang).map(String))], { x: 0.45, y: 1.4, w: 12.4, colW: head.length === 6 ? [0.6, 1.8, 1.4, 1.6, 3.8, 3.2] : [0.8, 3.6, 3.6, 4.4], fontFace: F, fontSize: 10, color: INK, border: { type: 'solid', pt: 0.5, color: 'B8C2CF' }, margin: 0.06, autoPage: true, autoPageRepeatHeader: true });
    foot(s, 8);
  }
  if (save) { // 名前を確実に付けるため、自分でダウンロードする
    const blob = await pptxBlob(pres); // 共同編集（OneDrive など）でも開けるよう、フォルダの項目を外す
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: fileName });
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  return pres;
}

/* ---------- 編集の画面 ---------- */
const D = { ctx: null, project: null, records: [], products: [], company: null, deck: null, lang: 'ja', country: '', focus: null, list: [] };
const LSK = 'itaku:decks';
const store = {
  async load(pid) {
    if (D.ctx.demo) {
      let all = null; try { all = JSON.parse(localStorage.getItem(LSK)); } catch { /* なし */ }
      if (!all) all = (await fetch('data/projects_sample.json').then((r) => r.json()).catch(() => ({}))).decks || [];
      return all.filter((d) => d.project_id === pid);
    }
    const { data, error } = await D.ctx.sb.from('sales_decks').select('*').eq('project_id', pid);
    if (error) throw error; return data;
  },
  async save(doc) {
    if (D.ctx.demo) {
      let all = null; try { all = JSON.parse(localStorage.getItem(LSK)); } catch { /* なし */ }
      if (!all) all = (await fetch('data/projects_sample.json').then((r) => r.json()).catch(() => ({}))).decks || [];
      if (!doc.id) doc.id = 'sd' + Date.now().toString(36);
      doc.updated_at = new Date().toISOString(); doc.updated_by = 'demo';
      const i = all.findIndex((d) => d.id === doc.id); if (i >= 0) all[i] = doc; else all.push(doc);
      try { localStorage.setItem(LSK, JSON.stringify(all)); } catch { /* 保存できない環境 */ }
      return doc;
    }
    const row = { project_id: doc.project_id, country: doc.country, product_id: doc.product_id || null, content: doc.content, status: doc.status };
    const q = doc.id ? D.ctx.sb.from('sales_decks').update(row).eq('id', doc.id) : D.ctx.sb.from('sales_decks').insert(row);
    const { data, error } = await q.select().single(); if (error) throw error; return data;
  },
};
async function loadMaker(project) {
  if (D.ctx.demo) {
    const d = await fetch('data/companies_sample.json').then((r) => r.json()).catch(() => ({ companies: [], products: [] }));
    return { company: (d.companies || []).find((c) => c.id === project.company_id) || null, products: (d.products || []).filter((p) => p.company_id && p.company_id === project.company_id) };
  }
  if (!project.company_id) return { company: null, products: [] };
  const [a, b] = await Promise.all([D.ctx.sb.from('companies').select('*').eq('id', project.company_id).maybeSingle(), D.ctx.sb.from('products').select('*').eq('company_id', project.company_id)]);
  return { company: a.error ? null : a.data, products: b.error ? [] : b.data };
}

// 入力欄の並び（どのページの、どの項目か）
const FORM = [
  ['表紙', [['cover.addressee', '提案先（インポーター名）'], ['cover.title', '題（2行まで）', 2], ['cover.subtitle', '題の英字（日本語版のみ）'], ['cover.maker', '製造元'], ['cover.support', '支援'], ['cover.date', '日付（YYYY-MM-DD）']]],
  ['ご提案サマリー', [['summary.headline', '見出し（一言で）'], ['summary.lead', '見出しの下の一文'], ['summary.issue_head', '課題のまとめ（2行まで）', 2], ['summary.proposal_head', '提案のまとめ（2行まで）', 2], ...[0, 1, 2].flatMap((i) => [[`summary.rows.${i}.issue`, `課題 ${i + 1}`, 2], [`summary.rows.${i}.proposal`, `提案 ${i + 1}（根拠のページを添える）`, 2]])]],
  ['商品概要', [['product.headline', '見出し'], ['product.concept', '商品のひとこと（黄色の枠）', 2], ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => [`product.spec.${i}`, '', 'kv'])]],
  ['消費者の声', [['consumers.headline', '見出し（数字で）'], ['consumers.overview', '調査概要（母数と属性）'], ...[0, 1, 2].flatMap((i) => [[`consumers.stats.${i}.value`, `数字 ${i + 1}`], [`consumers.stats.${i}.label`, `数字 ${i + 1} の説明`]]), ...[0, 1, 2].map((i) => [`consumers.scenes.${i}`, `利用シーン ${i + 1}`]), ...[0, 1, 2].map((i) => [`consumers.quotes.${i}`, `購入意向の声 ${i + 1}`, 2])]],
  ['小売店の声', [['retailers.headline', '見出し（数字で）'], ['retailers.overview', 'ヒアリング先'], ...[0, 1, 2].flatMap((i) => [[`retailers.cols.${i}.head`, `列 ${i + 1} のひとこと（黄色）`], ...[0, 1, 2].map((j) => [`retailers.cols.${i}.items.${j}`, `列 ${i + 1}・項目 ${j + 1}`])]), ['retailers.quote', 'いちばん強い一言', 2], ['retailers.quote_by', '一言の相手']]],
  ['お取引のご相談', [['deal.headline', '見出し'], ['deal.lead', '見出しの下の一文'], ...[0, 1, 2, 3].flatMap((i) => [[`deal.steps.${i}.name`, `STEP ${i + 1} の名前`], [`deal.steps.${i}.when`, `STEP ${i + 1} の時期`], [`deal.steps.${i}.who`, `STEP ${i + 1} の役割`]]), ...[0, 1, 2, 3, 4, 5].map((i) => [`deal.terms.${i}`, '', 'kv']), ...[0, 1, 2].map((i) => [`deal.notes.${i}`, `留意事項 ${i + 1}`]), ['deal.contact', 'お問い合わせ（担当・連絡先）']]],
  ['製造元のご紹介', [['company.headline', '見出し'], ['company.lead', '見出しの下の一文'], ...[0, 1, 2, 3, 4, 5, 6].map((i) => [`company.rows.${i}`, '', 'kv'])]],
];
const getP = (o, path) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const setP = (o, path, v) => { const ks = path.split('.'); const last = ks.pop(); const t = ks.reduce((a, k) => a[k], o); t[last] = v; };

function fieldHtml(c, [path, label, kind]) {
  if (kind === 'kv') { const [k, v] = getP(c, path) || ['', '']; return `<div class="dkv"><input class="dkk" data-p="${path}.0" value="${esc(k)}" aria-label="項目名"><textarea data-p="${path}.1" rows="1" aria-label="${esc(k)}">${esc(v)}</textarea></div>`; }
  const v = getP(c, path) ?? '';
  return `<label class="df"><span>${esc(label)}</span><textarea data-p="${path}" rows="${kind || 1}">${esc(v)}</textarea></label>`;
}
function recItem(r) {
  const body = [r.findings, r.quotes ? `「${r.quotes}」` : ''].filter(Boolean).join(' ');
  return `<li><div class="drm">${esc([r.recorded_on, r.kind, r.target, r.city].filter(Boolean).join('・'))}<code>${esc(r.id)}</code></div><div class="drb">${esc(body.slice(0, 140))}</div>
    <div class="row">${r.findings ? `<button class="chip" data-ins="f" data-rid="${esc(r.id)}">分かったことを入れる</button>` : ''}${r.quotes ? `<button class="chip" data-ins="q" data-rid="${esc(r.id)}">発言を入れる</button>` : ''}<button class="chip" data-ins="id" data-rid="${esc(r.id)}">出典だけ付ける</button></div></li>`;
}
function paint() {
  const d = $('#dDeck'); const c = D.deck.content[D.lang];
  const ok = D.records.filter((r) => r.status === '確認済み' && (!r.country || !D.country || r.country === D.country));
  const nrefs = refsIn(c).length;
  const was = [...$('#dkForm').querySelectorAll('details')].map((x) => x.open); const sy = $('#dkForm').closest('dialog')?.scrollTop || 0;
  $('#dkForm').innerHTML = FORM.map(([title, fields], i) => `<details class="dsecd"${(was.length ? was[i] : i < 2) ? ' open' : ''}><summary>${i + 1}. ${title}</summary>${fields.map((f) => fieldHtml(c, f)).join('')}</details>`).join('');
  $('#dkRecs').innerHTML = ok.length ? `<ul class="drl">${ok.map(recItem).join('')}</ul>` : '<p class="note">この国の確認済みの記録はまだない。記録を確認済みにすると、ここから入れられる。</p>';
  const left = D.lang === 'en' ? jaLeft(c) : [];
  left.forEach((p) => $('#dkForm').querySelector(`[data-p="${p}"]`)?.classList.add('jaleft'));
  $('#dkInfo').textContent = `${D.lang === 'ja' ? '日本語版' : '英語版'}｜出典 ${nrefs}件｜確認済みの記録 ${ok.length}件｜${D.deck.status}${D.deck.updated_at ? `｜保存 ${D.deck.updated_at.slice(0, 16).replace('T', ' ')}` : ''}${D.lang === 'en' ? `｜日本語のまま ${left.length}か所${left.length ? '（黄色の枠）' : ''}` : ''}`;
  if (sy) $('#dkForm').closest('dialog').scrollTop = sy;
  d.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === D.lang)));
  if ($('#dkCopy')) { $('#dkCopy').hidden = D.lang !== 'en'; $('#dkAi').hidden = D.lang !== 'en'; }
}
function readForm() { const c = D.deck.content[D.lang]; $('#dkForm').querySelectorAll('[data-p]').forEach((el) => setP(c, el.dataset.p, el.value)); }
function insertAt(el, text) { const s = el.selectionStart ?? el.value.length; const e = el.selectionEnd ?? s; el.value = el.value.slice(0, s) + text + el.value.slice(e); el.focus(); el.selectionStart = el.selectionEnd = s + text.length; }
// 日本語版の文を、英語版の同じ場所へ写す（項目名と決まった言葉は英語のまま）
function copyJaToEn() {
  const ja = D.deck.content.ja; const en = D.deck.content.en;
  for (const [, fields] of FORM) for (const [path, , kind] of fields) {
    if (kind === 'kv') { const v = getP(ja, path)?.[1]; if (v && (!getP(en, path)?.[1] || getP(en, path)[1] === TBC.en)) setP(en, `${path}.1`, v); continue; }
    if (/\.(name|title)$/.test(path) || path === 'cover.support' || path === 'cover.subtitle') continue;
    const v = getP(ja, path); if (v && !getP(en, path)) setP(en, path, v);
  }
}
// AIの下訳（Edge Function ocr-extract の translate）。[#記録ID] はそのまま残す
async function aiTranslate(msg) {
  if (D.ctx.demo) { msg.textContent = 'デモ版ではAIの下訳は使えない（本番で、ANTHROPIC_API_KEY を入れたあとに使える）。'; return; }
  const ja = D.deck.content.ja; const en = D.deck.content.en; const texts = {};
  for (const [, fields] of FORM) for (const [path, , kind] of fields) { const p = kind === 'kv' ? `${path}.1` : path; const v = getP(ja, p); if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v) && !(path.endsWith('.name') || path === 'cover.support' || path === 'cover.subtitle')) texts[p] = v; }
  msg.textContent = `AIで下訳しています（${Object.keys(texts).length}か所）…`;
  const { data, error } = await D.ctx.sb.functions.invoke('ocr-extract', { body: { mode: 'translate', texts } });
  if (error || !data?.texts) { msg.textContent = 'AIの下訳はまだ使えない（ANTHROPIC_API_KEY と関数の更新待ち）。英語は欄に直接入れてほしい。' + (error?.message ? `（${error.message}）` : ''); return; }
  let n = 0; for (const [p, v] of Object.entries(data.texts)) if (typeof v === 'string' && v) { setP(en, p, v); n++; }
  paint(); msg.textContent = `${n}か所を下訳した。必ず読み直してから「確認済み」にしてほしい。`;
}

function pickDeck() {
  D.deck = D.list.find((x) => x.country === D.country) || { project_id: D.project.id, country: D.country, product_id: D.products[0]?.id || null, status: '下書き', content: { ja: blank('ja'), en: blank('en') } };
  for (const l of ['ja', 'en']) D.deck.content[l] = { ...blank(l), ...(D.deck.content[l] || {}) };
  const sel = $('#dkProd'); if (sel) sel.value = D.deck.product_id || '';
}
export async function openDeck(ctx, project, records, countries) {
  Object.assign(D, { ctx, project, records, country: countries[0] || project.country || '', lang: 'ja' });
  let d = $('#dDeck');
  if (!d) { d = document.createElement('dialog'); d.id = 'dDeck'; d.className = 'wide deckdlg'; d.setAttribute('aria-label', '営業資料'); document.body.appendChild(d); }
  d.innerHTML = '<p class="note">読み込んでいます…</p>'; d.showModal();
  const [list, maker] = await Promise.all([store.load(project.id).catch((e) => { d.innerHTML = `<p class="note">営業資料を読み込めなかった：${esc(e.message)}。管理者が <code>supabase/v16_sales_decks.sql</code> を流すと使える。</p><button class="btn" data-dkclose>閉じる</button>`; throw e; }), loadMaker(project)]);
  D.company = maker.company; D.products = maker.products;
  D.list = list; pickDeck();
  // 直す・保存・書き出しは運営（admin）だけ。日本エージェンシー（partner）は見るだけ（v33・設計書9章の1）
  const canEdit = !!(D.ctx.internal && D.ctx.internal());
  d.innerHTML = `<div class="dhead"><h2>営業資料（インポーター向け）</h2><button class="btn" data-dkclose aria-label="閉じる">×</button></div>
    <p class="dmeta">${esc(project.client_name)}｜型：表紙・ご提案サマリー・商品概要・消費者の声・小売店の声・お取引のご相談・製造元・出典</p>
    <div class="row dact">
      <label class="dsel">国 <select id="dkCty">${(countries.length ? countries : ['']).map((c) => `<option${c === D.country ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
      <label class="dsel">商品 <select id="dkProd"><option value="">${esc(project.product_name || '（参加企業の商品）')}</option>${D.products.map((p) => `<option value="${esc(p.id)}"${p.id === D.deck.product_id ? ' selected' : ''}>${esc(p.name_ja)}</option>`).join('')}</select></label>
      <span class="seg" role="group" aria-label="言語"><button class="chip" data-lang="ja">日本語版</button><button class="chip" data-lang="en">English</button></span>
      <label class="dsel"><input type="checkbox" id="dkRefs" checked> 出典の注を載せる</label>
    </div>
    ${canEdit ? `<div class="row dact">
      <button class="btn" id="dkDraft">確認済みの記録から下書きを作る</button>
      <button class="btn" id="dkCopy" hidden>日本語の文を英語の欄へ写す</button>
      <button class="btn" id="dkAi" hidden>AIで英語の下訳</button>
      <button class="btn primary" id="dkSave">保存する</button>
      <button class="btn" id="dkOk">確認済みにする</button>
    </div>
    <div class="row dact"><button class="btn" id="dkPdf">開いて印刷・PDF（いまの言語）</button><button class="btn" id="dkPptx">PowerPointを書き出す（いまの言語）</button></div>` : '<p class="note">見るだけです。直す・保存・書き出しは運営（SBC）が行います。</p>'}
    <p class="note" id="dkInfo"></p><p class="note" id="dkMsg" role="status"></p>
    <div class="dkgrid"><div id="dkForm" class="dkform"></div><aside class="dkside"><h3>確認済みの記録</h3><p class="note">入れたい欄を押してから選ぶ。文の後ろに出典（[#記録ID]）が付き、資料の注と最後の「出典」に出る。</p><div id="dkRecs"></div></aside></div>`;
  paint();
  if (d.dataset.wired) return; d.dataset.wired = '1';
  d.addEventListener('focusin', (e) => { if (e.target.matches('#dkForm textarea, #dkForm input')) D.focus = e.target; });
  d.addEventListener('change', (e) => {
    if (e.target.id === 'dkCty') { readForm(); D.country = e.target.value; store.load(D.project.id).then((l) => { D.list = l; pickDeck(); paint(); }); }
    if (e.target.id === 'dkProd') { D.deck.product_id = e.target.value || null; }
  });
  d.addEventListener('click', async (e) => {
    const msg = $('#dkMsg');
    if (e.target.closest('[data-dkclose]')) { d.close(); return; }
    const lb = e.target.closest('[data-lang]'); if (lb) { readForm(); D.lang = lb.dataset.lang; paint(); return; }
    const ins = e.target.closest('[data-ins]');
    if (ins) {
      const r = D.records.find((x) => x.id === ins.dataset.rid); const el = D.focus && d.contains(D.focus) ? D.focus : null;
      if (!el) { msg.textContent = '先に、入れたい欄を押してほしい。'; return; }
      const t = ins.dataset.ins === 'f' ? firstLine(r.findings) + ref(r) : ins.dataset.ins === 'q' ? `「${firstLine(r.quotes)}」${r.respondent ? `（${r.respondent}）` : ''}${ref(r)}` : ref(r);
      insertAt(el, t); msg.textContent = `${r.id} を入れた。`; return;
    }
    if (e.target.id === 'dkDraft') {
      const has = JSON.stringify({ ...D.deck.content[D.lang], cover: { ...D.deck.content[D.lang].cover, date: '' } }) !== JSON.stringify({ ...blank(D.lang), cover: { ...blank(D.lang).cover, date: '' } });
      if (has && !e.target.dataset.sure) { e.target.dataset.sure = '1'; e.target.textContent = 'もう一度押すと、いまの言語の欄を下書きで置き換える'; return; }
      delete e.target.dataset.sure; e.target.textContent = '確認済みの記録から下書きを作る';
      const product = D.products.find((p) => p.id === D.deck.product_id) || null;
      D.deck.content[D.lang] = draft({ project: D.project, country: D.country, product, company: D.company, records: D.records, lang: D.lang });
      paint(); msg.textContent = '下書きを作った。見出し・数字・提案は記録を読んで入れてほしい（空けてある）。「確認中」は製造元に確かめて直す。'; return;
    }
    if (e.target.id === 'dkCopy') { readForm(); copyJaToEn(); paint(); msg.textContent = '空いている英語の欄に、日本語の文を写した。英語に直してほしい。'; return; }
    if (e.target.id === 'dkAi') { readForm(); await aiTranslate(msg); return; }
    if (e.target.id === 'dkSave' || e.target.id === 'dkOk') {
      readForm();
      if (e.target.id === 'dkOk') {
        const left = jaLeft(D.deck.content.en);
        if (left.length && !e.target.dataset.sure) { e.target.dataset.sure = '1'; msg.textContent = `英語版に日本語のままの欄が ${left.length}か所ある。このまま確認済みにするなら、もう一度押す。`; return; }
        delete e.target.dataset.sure; D.deck.status = '確認済み';
      }
      try { const saved = await store.save({ ...D.deck, country: D.country }); D.deck = { ...D.deck, ...saved }; const i = D.list.findIndex((x) => x.id === saved.id); if (i >= 0) D.list[i] = D.deck; else D.list.push(D.deck); paint(); msg.textContent = e.target.id === 'dkOk' ? '確認済みにして保存した。' : '保存した。'; } catch (err) { msg.textContent = '保存できなかった：' + err.message; }
      return;
    }
    if (e.target.id === 'dkPdf') {
      readForm(); const w = window.open('', '_blank');
      if (!w) { msg.textContent = '新しい画面を開けなかった（ポップアップを許可してほしい）。'; return; }
      w.document.open(); w.document.write(deckHTML(D.deck.content[D.lang], { lang: D.lang, records: D.records, showRefs: $('#dkRefs').checked })); w.document.close(); return;
    }
    if (e.target.id === 'dkPptx') {
      readForm(); msg.textContent = 'PowerPointを作っています…';
      const name = `営業資料_${D.project.client_name}_${D.country}_${D.lang === 'ja' ? '日本語' : 'English'}.pptx`.replace(/[\\/:*?"<>|]/g, '');
      try { await deckPptx(D.deck.content[D.lang], { lang: D.lang, records: D.records, showRefs: $('#dkRefs').checked, fileName: name }); msg.textContent = `書き出した：${name}`; } catch (err) { msg.textContent = '書き出せなかった：' + err.message; }
    }
  });
}
