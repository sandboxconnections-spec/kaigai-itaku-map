// 営業資料（新しい型・21枚＝サンプル22枚から「このサンプルについて」を外したもの）の中身を、④のデータから組み立てる（受付表 No.248・段取り4）
// 画面も PowerPoint も持たない部品（試験しやすいように分けている）。書き出しは sales22_pptx.js、画面は sales_tab.js
// 決まり（設計書7章）：確認済みの記録だけ／学生の名前・相手の氏名・写真の URL は入れない／数字のあるページには母数と出所
// 12/13 の見直し：「調査の方法」のページ（S14）を置き、だれに・何件・いつ・どう調べたかを1枚で示す
import { buildReport, median, shortQ } from './report_ku.js';

export const PARTS = {
  ja: ['作り手と商品', '市場の機会', '現地で確かめた根拠', 'お取引の進め方'],
  en: ['Who we are and our product', 'The market opportunity', 'Evidence from the field', 'How we can work together'],
};
// part：その枚が入るまとまり（0〜3）。divider：まとまりの扉
export const SLIDES = [
  { id: 'S1', ja: '表紙', en: 'Cover' },
  { id: 'S2', ja: 'エグゼクティブサマリー', en: 'Executive summary' },
  { id: 'S3', ja: 'ご提案のポイント（1）', en: 'Key points (1)', divider: 0 },
  { id: 'S4', ja: '会社概要', en: 'Company profile', part: 0 },
  { id: 'S5', ja: '商品の特長', en: 'What makes it special', part: 0 },
  { id: 'S6', ja: '数字で見る特長', en: 'The key figure', part: 0 },
  { id: 'S7', ja: '使い方', en: 'How to use it', part: 0 },
  { id: 'S8', ja: '商品の規格', en: 'Product specifications', part: 0 },
  { id: 'S9', ja: '製造と品質', en: 'Production and quality', part: 0 },
  { id: 'S10', ja: 'ご提案のポイント（2）', en: 'Key points (2)', divider: 1 },
  { id: 'S11', ja: '市場の機会', en: 'The market opportunity', part: 1 },
  { id: 'S12', ja: '競合の商品との違い', en: 'How it differs from competitors', part: 1 },
  { id: 'S13', ja: '店頭で撮った競合商品', en: 'Competitor products on the shelf', part: 1 },
  { id: 'S14', ja: '調査の方法', en: 'How we researched', part: 2, method: true },
  { id: 'S15', ja: '消費者の声', en: 'What consumers said', part: 2 },
  { id: 'S16', ja: '使う場面と評価', en: 'How they would use it', part: 2 },
  { id: 'S17', ja: '小売店の声', en: 'What retailers said', part: 2 },
  { id: 'S18', ja: '小売店との打ち合わせの記録', en: 'Notes from retailer meetings', part: 2 },
  { id: 'S19', ja: 'ご提案のポイント（4）', en: 'Key points (4)', divider: 3 },
  { id: 'S20', ja: 'お取引の進め方と条件', en: 'How we can work together', part: 3 },
  { id: 'S21', ja: 'お問い合わせ', en: 'Contact us', part: 3 },
];
const NEED = {
  S2: { ja: 'サマリーの文（3行以上）', en: 'Summary lines (3 or more)' },
  S4: { ja: '会社の表か数字', en: 'Company table or figures' },
  S5: { ja: '特長（2つ以上）', en: 'Features (2 or more)' },
  S6: { ja: '比べる数字（2つ以上）', en: 'Figures to compare (2 or more)' },
  S7: { ja: '使い方（2つ以上）', en: 'Uses (2 or more)' },
  S8: { ja: '商品の規格', en: 'Specifications' },
  S9: { ja: '工程（3つ以上）', en: 'Process steps (3 or more)' },
  S11: { ja: '市場の3つの列', en: 'Three market columns' },
  S12: { ja: '比べ表か、店頭の価格（2つ以上）', en: 'Comparison table or 2+ shelf prices' },
  S13: { ja: '営業資料に使う店頭の写真（運営が選ぶ）', en: 'Shelf photos chosen for the deck' },
  S14: { ja: '確認済みの調査の記録', en: 'Confirmed research records' },
  S15: { ja: '聞き取り票（買いたいか・価格）', en: 'Survey (purchase intent, price)' },
  S16: { ja: '聞き取り票（場面・5段階）', en: 'Survey (usage, 5-point scores)' },
  S17: { ja: '確認済みの打ち合わせの記録', en: 'Confirmed retailer meetings' },
  S18: { ja: '確認済みの打ち合わせの記録', en: 'Confirmed retailer meetings' },
  S20: { ja: '取引の条件（2つ以上）', en: 'Terms (2 or more)' },
  S21: { ja: '連絡先', en: 'Contact details' },
};
export const CTY_EN = { タイ: 'Thailand', ベトナム: 'Vietnam', インド: 'India', インドネシア: 'Indonesia', マレーシア: 'Malaysia', シンガポール: 'Singapore', フィリピン: 'the Philippines', カンボジア: 'Cambodia', 台湾: 'Taiwan', 中国: 'China', 韓国: 'South Korea', アメリカ: 'the United States' };
export const CITY_EN = { バンコク: 'Bangkok', チェンマイ: 'Chiang Mai', ホーチミン: 'Ho Chi Minh City', ハノイ: 'Hanoi', デリー: 'Delhi', ニューデリー: 'New Delhi', ムンバイ: 'Mumbai', ベンガルール: 'Bengaluru', ジャカルタ: 'Jakarta', クアラルンプール: 'Kuala Lumpur', シンガポール: 'Singapore', マニラ: 'Manila', 台北: 'Taipei' };
export const VENUE_EN = { スーパー: 'Supermarket', 百貨店: 'Department store', 専門店: 'Specialty store', コンビニ: 'Convenience store', EC: 'Online store', '卸・商社': 'Wholesaler', 飲食店: 'Restaurant', その他: 'Other' };
export const INTEREST_EN = { 高: 'High', 中: 'Medium', 低: 'Low' };
const JP = /[぀-ヿ㐀-鿿！-～]/;
const first = (t, n = 80) => String(t || '').split(/\r?\n/).map((x) => x.trim()).find(Boolean)?.slice(0, n) || '';
// 入力欄の数：「1,200」「１２００」も数として読む（読めないものは null。黙って消えると、書いた人が気づけない）
export const numOf = (x) => { const t = String(x ?? '').normalize('NFKC').replace(/[,\s]/g, ''); return t !== '' && Number.isFinite(Number(t)) ? Number(t) : null; };
const dayOf = (r) => r.recorded_on || r.captured_at?.slice(0, 10) || r.created_at?.slice(0, 10) || '';
const fill = (a, n, f) => { const out = [...(a || [])]; while (out.length < n) out.push(f()); return out.slice(0, n); };

// 期間（いちばん早い月〜遅い月）
function span(dates, lang) {
  const d = dates.filter(Boolean).sort(); if (!d.length) return '';
  const fmt = (x) => (lang === 'en' ? new Date(`${x.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : `${x.slice(0, 4)}年${Number(x.slice(5, 7))}月`);
  const a = fmt(d[0]), b = fmt(d[d.length - 1]); if (a === b) return a;
  // 同じ年なら、うしろの年は省く（2026年8月〜11月／Aug–Nov 2026）
  if (d[0].slice(0, 4) === d[d.length - 1].slice(0, 4)) return lang === 'en' ? `${a.replace(/ \d{4}$/, '')}–${b}` : `${a}〜${Number(d[d.length - 1].slice(5, 7))}月`;
  return `${a}${lang === 'en' ? '–' : '〜'}${b}`;
}

/* ---------- 人が直す中身（言語ごと） ---------- */
const KEYS = {
  ja: {
    profile: ['社名', '所在地', '事業内容', '主な取引先', '衛生管理', 'Web サイト'],
    spec: ['商品名', '内容量・形状', '入数', '賞味期限・保存', '原材料・アレルゲン', '認証・表示', '供給できる数量', 'HS コード'],
    nutrition: ['エネルギー', 'たんぱく質', '炭水化物', '食塩相当量'],
    quality: ['衛生管理', '輸出の実績', '原料'],
    terms: ['店頭の価格（想定）', '卸価格・条件', '初回のロット', '支払いの条件', '納期'],
    contact: ['会社', '担当', 'メール', '電話', 'Web サイト'],
    steps: ['サンプルの送付', '条件のすり合わせ', 'テスト販売', '本契約・定期の発注'],
    support: ['店頭での試食販売', '店頭の POP（現地の言葉）', '使い方のカード（レシピつき）', '商品の写真・動画の提供'],
    market: ['暮らしの変化', '店頭の棚', '入るための条件'],
  },
  en: {
    profile: ['Company', 'Location', 'Business', 'Main customers', 'Food safety', 'Website'],
    spec: ['Product name', 'Size / packaging', 'Units per case', 'Shelf life / storage', 'Ingredients / allergens', 'Certification / labelling', 'Supply capacity', 'HS code'],
    nutrition: ['Energy', 'Protein', 'Carbohydrate', 'Salt equivalent'],
    quality: ['Food safety', 'Export record', 'Ingredients'],
    terms: ['Suggested retail price', 'Wholesale price / terms', 'First order', 'Payment terms', 'Lead time'],
    contact: ['Company', 'Contact', 'Email', 'Phone', 'Website'],
    steps: ['Samples', 'Agree on terms', 'Test sale', 'Contract & regular orders'],
    support: ['In-store tasting', 'POP materials in the local language', 'How-to-use cards with recipes', 'Product photos and videos'],
    market: ['Changing lifestyles', 'On the shelf today', 'What it takes to enter'],
  },
};
export function blankV2(lang) {
  const K = KEYS[lang];
  return {
    cover: { lead: '', title: '', date: '', person: '' },
    msgs: {},
    summary: ['', '', '', '', ''],
    facts: fill([], 4, () => ({ value: '', label: '' })),
    profile: K.profile.map((k) => [k, '']),
    features: fill([], 3, () => ({ title: '', sub: '', body: '' })),
    compare: { title: '', unit: '', items: fill([], 4, () => ({ label: '', value: '' })), big: '', bigLabel: '', points: ['', ''], note: '' },
    uses: fill([], 4, () => ({ title: '', body: '' })),
    spec: K.spec.map((k) => [k, '']),
    nutritionHead: lang === 'en' ? 'Nutrition (per serving)' : '栄養成分（1回分あたり）',
    nutrition: K.nutrition.map((k) => [k, '']),
    process: fill([], 5, () => ({ title: '', body: '' })),
    quality: K.quality.map((k) => [k, '']),
    market: K.market.map((t) => ({ title: t, bullets: ['', '', ''], big: '', small: '' })),
    marketConclusion: '', marketSrc: '',
    versus: { names: ['', '', '', ''], rows: fill([], 4, () => ['', '', '', '', '']) },
    ownPrice: '',
    cquotes: fill([], 3, () => ({ text: '', who: '' })),
    rquote: { text: '', who: '' },
    steps: [...K.steps], hiStep: 2,
    terms: K.terms.map((k) => [k, '']),
    support: [...K.support], termsNote: '',
    contact: K.contact.map((k) => [k, '']),
    labels: {},
  };
}
// 保存した中身を、いまの形にそろえる（足りない欄を足す）
export function normalizeV2(v, lang) {
  const b = blankV2(lang); const o = { ...b, ...(v || {}) };
  for (const k of ['cover', 'compare', 'versus', 'rquote']) o[k] = { ...b[k], ...(o[k] || {}) };
  o.compare.items = fill(o.compare.items, 4, () => ({ label: '', value: '' })); o.compare.points = fill(o.compare.points, 2, () => '');
  o.versus.names = fill(o.versus.names, 4, () => ''); o.versus.rows = fill(o.versus.rows, 4, () => ['', '', '', '', '']);
  for (const [k, n, f] of [['summary', 5, () => ''], ['facts', 4, () => ({ value: '', label: '' })], ['features', 3, () => ({ title: '', sub: '', body: '' })], ['uses', 4, () => ({ title: '', body: '' })], ['process', 5, () => ({ title: '', body: '' })], ['cquotes', 3, () => ({ text: '', who: '' })], ['steps', 4, () => ''], ['support', 4, () => '']]) o[k] = fill(o[k], n, f);
  for (const k of ['profile', 'spec', 'nutrition', 'quality', 'terms', 'contact']) o[k] = b[k].map((row, i) => [(o[k][i] || row)[0] || row[0], (o[k][i] || [])[1] || '']);
  o.market = b.market.map((m, i) => ({ ...m, ...(o.market[i] || {}), bullets: fill((o.market[i] || {}).bullets, 3, () => '') }));
  o.msgs = { ...(o.msgs || {}) }; o.labels = { ...(o.labels || {}) };
  return o;
}

/* ---------- 下書き：確認済みのデータと会社・商品の表から入れる（判断の要るところは空けておく） ---------- */
export function draftV2({ project, company, product, records = [], obs = [], plan = [], surveys = [], sresp = [], lang, today = new Date().toISOString().slice(0, 10) }) {
  const v = blankV2(lang); const en = lang === 'en';
  const rep = buildReport({ project, records, obs, plan, surveys, sresp, today });
  const P = Object.fromEntries(rep.pages.map((p) => [p.id, p]));
  const recs = records.filter((r) => r.project_id === project.id && r.status === '確認済み');
  const cname = company?.name || project.client_name || '';
  const pname = en ? (product?.name_en || '') : (product?.name_ja || project.product_name || '');
  const cty = en ? (CTY_EN[project.country] || '') : project.country || '';
  v.cover = { lead: en ? `Proposal to distributors | ${cty}` : `ディストリビューター様へのご提案｜${cty}`, title: en ? (pname ? `${pname}\nfor the ${cty} market` : '') : `「${pname}」\nのお取り扱いのご提案`, date: today, person: '' };
  if (!en) {
    v.profile = v.profile.map(([k], i) => [k, [cname, company?.address || company?.prefecture || '', company?.description ? first(company.description, 60) : '', company?.sales_channels || '', '', company?.url || ''][i]]);
    if (company?.description) v.msgs.S4 = first(company.description, 50).replace(/。$/, '');
    if (product?.description) v.features[0] = { title: '', sub: '', body: first(product.description, 70) };
    v.spec = v.spec.map(([k], i) => [k, [product ? `${product.name_ja}${product.name_en ? `（${product.name_en}）` : ''}` : pname, '', '', '', '', product?.certifications || '', product?.min_order_qty || '', product?.hs_code || ''][i]]);
    v.terms = v.terms.map(([k], i) => [k, ['', '[要相談]', product?.min_order_qty || '', '[要相談]', product?.lead_time || ''][i]]);
    v.contact = v.contact.map(([k], i) => [k, [cname, '', '', '', company?.url || ''][i]]);
    // 使い方：聞き取り票の「使う場面」の多い順
    const sc = P.P6.scene; if (sc) sc.labels.map((l, i) => [l, sc.values[i]]).sort((a, b) => b[1] - a[1]).slice(0, 4).forEach(([l], i) => { v.uses[i].title = l; });
    // 消費者・小売店の発言（確認済みの記録から。氏名は持たない）
    const cq = recs.filter((r) => r.target === '消費者' && (r.quotes || '').trim()).slice(0, 3);
    cq.forEach((r, i) => { v.cquotes[i] = { text: first(r.quotes, 60), who: first(r.respondent, 30) }; });
    const rq = recs.find((r) => r.kind === '打ち合わせ' && (r.quotes || '').trim()) || recs.find((r) => r.target === '小売店・バイヤー' && (r.quotes || '').trim());
    if (rq) v.rquote = { text: first(rq.quotes, 70), who: [rq.venue_type, rq.counterpart_role].filter(Boolean).join('の') || first(rq.respondent, 30) };
    // 市場：机上調査の要点、店頭の価格の幅、入るための条件（登録・ラベル）
    const desk = recs.filter((r) => r.kind === '机上調査').map((r) => first(r.findings, 60));
    const rule = desk.filter((t) => /登録|ラベル|表示|FDA|認証|規制|関税/.test(t));
    v.market[0].bullets = fill(desk.filter((t) => !rule.includes(t)).slice(0, 2), 3, () => '');
    v.market[2].bullets = fill(rule.slice(0, 3), 3, () => '');
    if (rule.length) { v.market[2].big = `${rule.length}件`; v.market[2].small = '調べた輸入・表示の決まり'; }
    if (P.P8.ok) {
      const ps = P.P8.prices.map((x) => x.value);
      v.market[1].big = `${P.P8.stores}店`; v.market[1].small = '店頭で棚を調べた店';
      if (ps.length) v.market[1].bullets[0] = `競合の価格は${Math.min(...ps)}〜${Math.max(...ps)}${P.P8.currency}`;
    }
    v.versus.names = [project.product_name || pname, '競合A', '競合B', '競合C'];
    // サマリー（1行目〜5行目）
    const b = P.P5.buy;
    v.summary = [
      company?.prefecture ? `${company.prefecture}の${cname}がつくる商品` : '',
      desk[0] || '',
      product?.description ? first(product.description, 60) : '',
      b ? `${b.n}名のうち{{${b.yes}名（${Math.round(b.rate * 100)}%）}}が「買いたい」` : '',
      P.P10.steps[0] ? `次の一歩：${P.P10.steps[0].what}` : '',
    ];
  }
  return v;
}

/* ---------- 書き出す中身（ページごとの数字・表・文・足りないもの） ---------- */
export function buildSales({ project, company = null, product = null, records = [], obs = [], plan = [], surveys = [], sresp = [], photoUses = [], companyPhotos = [], v: v0, lang = 'ja', status = '下書き', today = new Date().toISOString().slice(0, 10) }) {
  const v = normalizeV2(v0, lang); const en = lang === 'en';
  const jaLeft = new Set();
  // データの言葉（日本語）を英語版で置きかえる辞書。置きかえがない日本語は「日本語のまま」に数える
  const tr = (ja) => { const s = String(ja ?? ''); if (!en || !s) return s; const e = v.labels[s]; if (e) return e; if (JP.test(s)) jaLeft.add(s); return s; };
  const rep = buildReport({ project, records, obs, plan, surveys, sresp, photoUses, today });
  const P = Object.fromEntries(rep.pages.map((p) => [p.id, p]));
  const recs = records.filter((r) => r.project_id === project.id && r.status === '確認済み');
  const fobs = obs.filter((o) => o.project_id === project.id && o.review_status === '確認済み');
  const meets = recs.filter((r) => r.kind === '打ち合わせ').sort((a, b) => dayOf(a).localeCompare(dayOf(b)));
  const desk = recs.filter((r) => r.kind === '机上調査');
  const cons = recs.filter((r) => r.kind === 'インタビュー' && r.target === '消費者');
  const resp = sresp.filter((r) => surveys.some((s) => s.id === r.survey_id && s.project_id === project.id));
  const cname = tr(company?.name || project.client_name || '');
  const city = en ? (CITY_EN[project.city] || tr(project.city || '')) : project.city || '';
  const cty = en ? (CTY_EN[project.country] || tr(project.country || '')) : project.country || '';
  const where = city || cty;
  const sp = (dates) => span(dates, lang);
  const src = (what, dates, n, extra = '') => {
    const t = [where, extra, sp(dates), n != null ? `n=${n}` : ''].filter(Boolean).join(en ? ', ' : '・');
    return en ? `Source: field research by Kanazawa University students — ${what}${t ? ` (${t})` : ''}` : `（出所）金沢大学の学生による現地調査：${what}${t ? `（${t}）` : ''}`;
  };
  const pct = (x) => `${Math.round(x * 100)}%`;
  // 写真：企業から受け取った写真（使ってよいと確かめたもの）と、営業資料に使う店頭の写真（顔なし・店の了解あり）
  const cps = companyPhotos.filter((p) => p.company_id === (company?.id || project.company_id) && p.use_ok);
  const kindPh = (k, n) => cps.filter((p) => p.kind === k).slice(0, n).map((p) => ({ path: p.path, bucket: 'company-assets', caption: tr(p.caption || '') }));
  const logo = kindPh('ロゴ', 1)[0] || null;
  const shelf = photoUses.filter((u) => u.project_id === project.id && u.use_deck && u.no_faces && u.store_ok).slice(0, 6).map((u) => ({ path: u.photo_path, bucket: 'student-photos', caption: tr(u.caption || '') }));
  const S = {};

  // S1 表紙
  S.S1 = { lead: v.cover.lead, title: v.cover.title, date: v.cover.date || today, company: cname, person: v.cover.person, logo, photo: kindPh('使い方', 1)[0] || kindPh('商品', 1)[0] || null, ok: !!(v.cover.title || '').trim() };
  // S2 サマリー
  const sum = v.summary.map((x) => x.trim()).filter(Boolean);
  S.S2 = { lines: sum, ok: sum.length >= 3 };
  // S4 会社概要
  const facts = v.facts.filter((f) => (f.value || '').trim());
  const prof = v.profile.filter(([, x]) => (x || '').trim());
  S.S4 = { facts, rows: prof, photos: kindPh('工場', 3), ok: prof.length >= 2 || facts.length >= 2 };
  // S5 商品の特長
  const feats = v.features.filter((f) => (f.title || f.body || '').trim());
  S.S5 = { items: feats, photos: kindPh('商品', 3), ok: feats.length >= 2 };
  // S6 数字で見る特長（自社を1本目にして比べる）
  const items = v.compare.items.filter((x) => (x.label || '').trim() && numOf(x.value) != null).map((x) => ({ label: x.label, value: numOf(x.value) }));
  S.S6 = { title: v.compare.title, unit: v.compare.unit, items, big: v.compare.big, bigLabel: v.compare.bigLabel, points: v.compare.points.filter(Boolean), note: v.compare.note, ok: items.length >= 2 };
  // S7 使い方
  const uses = v.uses.filter((u) => (u.title || '').trim());
  S.S7 = { items: uses, photos: kindPh('使い方', 4), quote: (v.cquotes[0]?.text || '').trim() ? v.cquotes[0] : null, ok: uses.length >= 2 };
  if (P.P6.scene) S.S7.note = en ? `Ordered by how many consumers in ${where} chose each use (n=${P.P6.scene.n}, multiple answers)` : `（注）使う場面は、${where}の消費者の聞き取りで多かった順（n=${P.P6.scene.n}・複数回答）`;
  // S8 商品の規格
  const spec = v.spec.filter(([, x]) => (x || '').trim());
  const nut = v.nutrition.filter(([, x]) => (x || '').trim());
  S.S8 = { rows: spec, nutHead: v.nutritionHead, nut, photos: kindPh('商品', 3), ok: spec.length >= 3 };
  // S9 製造と品質
  const proc = v.process.filter((p) => (p.title || '').trim());
  S.S9 = { steps: proc, quality: v.quality.filter(([, x]) => (x || '').trim()), photos: kindPh('工場', 5), ok: proc.length >= 3 };
  // S11 市場の機会
  const mk = v.market.map((m) => ({ ...m, bullets: m.bullets.filter(Boolean) }));
  S.S11 = { cols: mk, conclusion: v.marketConclusion, src: v.marketSrc, ok: mk.filter((m) => m.bullets.length || m.big).length >= 2 };
  // S12 競合の商品との違い：◯△× の表と、店頭の価格（自社の予定の価格を強い色で）
  const vrows = v.versus.rows.filter((r) => (r[0] || '').trim());
  const own = numOf(v.ownPrice);
  const prices = P.P8.prices.slice(0, own != null ? 5 : 6).map((x) => ({ label: tr(x.label), value: x.value }));
  S.S12 = { names: v.versus.names, rows: vrows, prices: own != null ? [{ label: en ? `${v.versus.names[0] || 'Ours'} (planned)` : `${v.versus.names[0] || '自社'}（予定）`, value: own, own: true }, ...prices] : prices, currency: P.P8.currency, median: P.P8.median, own,
    src: P.P8.ok ? src(en ? 'store checks' : '店頭調査', fobs.map(dayOf), null, en ? `${P.P8.stores} stores` : `${P.P8.stores}店`) : '', ok: vrows.length >= 2 || prices.length >= 2 };
  // S13 店頭で撮った競合商品
  S.S13 = { photos: shelf, stores: P.P8.stores, n: fobs.length, src: src(en ? 'store checks' : '店頭調査', fobs.map(dayOf), null), ok: shelf.length > 0 };
  // S14 調査の方法：調べ方ごとに、だれに・どこで・何件・いつ・何を確かめたか
  const venues = [...new Set(meets.map((m) => m.venue_type).filter(Boolean))];
  const ages = (() => { const m = new Map(); for (const r of resp) { const k = (String(r.respondent || '').match(/^\d0代(男性|女性)?/) || [])[0]; if (k) m.set(k, (m.get(k) || 0) + 1); } return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k); })();
  const nCons = Math.max(resp.length, 0);
  const method = [
    desk.length && { how: en ? 'Desk research' : '机上調査', who: en ? 'Public statistics, industry reports, import rules' : '公的な統計・業界の資料・輸入の決まり', n: en ? `${desk.length} sources` : `${desk.length}件`, when: sp(desk.map(dayOf)), what: en ? 'Market size, trends, rules to enter' : '市場の大きさ・流れ・入るための決まり' },
    fobs.length && { how: en ? 'Store checks' : '店頭調査', who: en ? `${P.P8.stores} stores in ${where}` : `${where}の${P.P8.stores}店（棚と値札の写真）`, n: en ? `${fobs.length} products` : `${fobs.length}商品`, when: sp(fobs.map(dayOf)), what: en ? 'Products on the shelf and their prices' : '棚に並ぶ商品と価格' },
    (resp.length || cons.length) && { how: en ? 'Consumer tasting & survey' : '消費者の試食と聞き取り', who: en ? `Consumers in ${where}${ages.length ? ` (${ages.map(tr).join(', ')} etc.)` : ''}` : `${where}の消費者${ages.length ? `（${ages.join('・')}など）` : ''}`, n: en ? `${nCons} people${cons.length ? ` + ${cons.length} interviews` : ''}` : `${nCons}名${cons.length ? `＋聞き取り${cons.length}件` : ''}`, when: sp([...resp.map((r) => r.created_at?.slice(0, 10)), ...cons.map(dayOf)]), what: en ? 'Purchase intent, price, usage, scores' : '買いたいか・価格・使う場面・評価' },
    meets.length && { how: en ? 'Retailer meetings' : '小売店との打ち合わせ', who: en ? `Buyers and managers (${venues.map((x) => VENUE_EN[x] || x).join(', ')})` : `仕入れの担当・店長（${venues.join('・')}）`, n: en ? `${meets.length} meetings` : `${meets.length}件`, when: sp(meets.map(dayOf)), what: en ? 'Interest, conditions, next steps' : '取り扱いたい度合い・条件・次の一歩' },
  ].filter(Boolean);
  const allDates = [...desk, ...fobs, ...cons, ...meets].map(dayOf).concat(resp.map((r) => r.created_at?.slice(0, 10)));
  S.S14 = { rows: method, kpis: [
    { value: en ? `${nCons}` : `${nCons}名`, label: en ? 'consumers answered' : '消費者が答えた' },
    { value: en ? `${P.P8.stores}` : `${P.P8.stores}店`, label: en ? 'stores checked' : '店頭で調べた店' },
    { value: en ? `${meets.length}` : `${meets.length}件`, label: en ? 'retailer meetings' : '小売店との打ち合わせ' },
    { value: sp(allDates) || '—', label: en ? `research period (${where})` : `調べた時期（${where}）` },
  ], ok: method.length > 0 };
  // S15 消費者の声
  const buy = P.P5.buy; const price = P.P5.price;
  S.S15 = {
    buy: buy ? { n: buy.n, labels: en ? ['Would buy', 'Would not buy'] : ['買いたい', '買わない'], values: [buy.yes, buy.no], rate: buy.rate, q: tr(buy.q) } : null,
    price: price ? { n: price.n, labels: price.labels.map(tr), values: price.values, q: tr(price.q), mode: price.values.indexOf(Math.max(...price.values)) } : null,
    quotes: v.cquotes.filter((q) => (q.text || '').trim()),
    src: src(en ? 'tasting and survey' : '試食と聞き取り票', resp.map((r) => r.created_at?.slice(0, 10)), resp.length || null), ok: !!(buy || price),
  };
  // S16 使う場面と評価
  const scene = P.P6.scene; const scales = P.P6.scales;
  const top = scales.length ? scales.reduce((a, b) => (b.mean > a.mean ? b : a)) : null;
  S.S16 = {
    scene: scene ? (() => { const z = scene.labels.map((l, i) => [tr(l), scene.values[i]]).sort((a, b) => b[1] - a[1]).slice(0, 6); return { n: scene.n, labels: z.map((x) => x[0]), values: z.map((x) => x[1]), q: tr(scene.q) }; })() : null,
    scales: scales.map((x) => ({ label: tr(shortQ(x.label)), mean: x.mean, n: x.n })), low: P.P6.low ? { label: tr(shortQ(P.P6.low.label)), mean: P.P6.low.mean } : null, top: top ? { label: tr(shortQ(top.label)), mean: top.mean } : null,
    src: S.S15.src, ok: P.P6.ok,
  };
  // S17 小売店の声（打ち合わせごとの業態・度合い・条件）
  const condKeys = [['price', en ? 'Price' : '価格'], ['label', en ? 'Label' : 'ラベル'], ['lot', en ? 'Lot' : 'ロット'], ['promo', en ? 'Promotion' : '販促']];
  const shops = meets.slice(0, 3).map((m) => ({ venue: en ? (VENUE_EN[m.venue_type] || tr(m.venue_type || '')) : m.venue_type || '—', role: tr(m.counterpart_role || ''), interest: m.interest || '', interestText: en ? (INTEREST_EN[m.interest] || '—') : (m.interest || '—'),
    conds: condKeys.map(([k, lb]) => [lb, tr((m.conditions || {})[k] || '')]).filter(([, x]) => x), word: tr(first(m.findings, 50)) }));
  const high = meets.filter((m) => m.interest === '高').length;
  const srcMeet = src(en ? 'retailer meetings' : '小売店との打ち合わせ', meets.map(dayOf), meets.length || null);
  S.S17 = { shops, more: Math.max(0, meets.length - 3), high, n: meets.length, quote: (v.rquote.text || '').trim() ? v.rquote : null, src: srcMeet, ok: meets.length > 0 };
  // S18 打ち合わせの記録（日付・売り場・相手の役職・分かったこと・次の一歩）。相手の氏名は持たない
  const md = (d) => (d ? (en ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`) : '');
  S.S18 = { rows: meets.slice(0, 5).map((m) => [md(dayOf(m)), en ? (VENUE_EN[m.venue_type] || tr(m.venue_type || '')) : m.venue_type || '', tr(m.counterpart_role || ''), en ? (INTEREST_EN[m.interest] || '') : (m.interest || ''), tr(first(m.findings, 70)), m.next_step?.what ? `${tr(m.next_step.what)}${m.next_step.due ? `（${md(m.next_step.due)}）`.replace(/（(.*)）/, en ? ' ($1)' : '（$1）') : ''}` : '']), more: Math.max(0, meets.length - 5), quote: S.S17.quote, src: srcMeet, ok: meets.length > 0 };
  // S20 お取引
  const terms = v.terms.filter(([, x]) => (x || '').trim());
  S.S20 = { steps: v.steps.filter(Boolean), hiStep: v.hiStep, rows: terms, support: v.support.filter(Boolean), note: v.termsNote, ok: terms.filter(([, x]) => !/^\[.*\]$/.test(x.trim())).length >= 2 };
  // S21 お問い合わせ
  const contact = v.contact.filter(([, x]) => (x || '').trim());
  S.S21 = { rows: contact, logo, ok: contact.length >= 2 };

  // 自動の文に使う数：0のものは書かない。「現地で」は、店頭・消費者・小売店の記録があるときだけ（机上調査は入れない）
  const nTalk = nCons || cons.length;
  const field = [nTalk && (en ? `${nTalk} consumers` : `消費者${nTalk}名`), P.P8.stores && (en ? `${P.P8.stores} stores` : `店頭${P.P8.stores}店`), meets.length && (en ? `${meets.length} retailers` : `小売店${meets.length}件`)].filter(Boolean);
  const fieldDates = [...fobs, ...cons, ...meets].map(dayOf).concat(resp.map((r) => r.created_at?.slice(0, 10)));
  const nexts = meets.filter((m) => (m.next_step?.what || '').trim()).length;
  // 結論の1文（太字の行）：人が書いたもの。なければデータから作る（auto）
  const autoMsg = {
    S12: S.S12.median != null && own != null ? (en ? `Planned price ${own} ${S.S12.currency} vs. a shelf median of {{${S.S12.median} ${S.S12.currency}}}` : `店頭の競合の価格の中央値は{{${S.S12.median}${S.S12.currency}}}。予定の価格は${own}${S.S12.currency}`) : '',
    S13: S.S13.ok ? (en ? `We checked {{${S.S13.n} products in ${S.S13.stores} stores}} in ${where}` : `${where}の{{${S.S13.stores}店・${S.S13.n}商品}}の棚と価格を調べた`) : '',
    S14: field.length ? (en ? `We checked the market on the ground: {{${field.join(', ').replace(/, ([^,]*)$/, ' and $1')}}}` : `${field.join('・')}を、{{${sp(fieldDates)}に現地で確かめた}}`) : '',
    S15: buy ? (en ? `{{${buy.yes} of ${buy.n} (${pct(buy.rate)})}} said they would buy it` : `${buy.n}名のうち{{${buy.yes}名（${pct(buy.rate)}）が「買いたい」}}`) : '',
    S16: top && scales.length === 1 ? (en ? `They gave {{${S.S16.top.label}}} ${top.mean} out of 5` : `{{「${S.S16.top.label}」は5段階で${top.mean}}}`) : top ? (en ? `The highest score was {{${S.S16.top.label}}} (${top.mean} of 5)` : `評価がいちばん高いのは{{「${S.S16.top.label}」（5段階で${top.mean}）}}`) : '',
    S17: meets.length ? (en ? `{{${high} of ${meets.length}}} retailers showed high interest` : `打ち合わせ${meets.length}件のうち{{${high}件が「取り扱いたい：高」}}`) : '',
    S18: meets.length ? (en ? `We met {{${meets.length} retailers}}${nexts ? `, with next steps set for ${nexts === meets.length ? 'all of them' : nexts}` : ''}` : `小売店{{${meets.length}件と打ち合わせ}}${nexts ? `、${nexts === meets.length ? 'すべて' : `うち${nexts}件`}で{{次の一歩も決めた}}` : 'をした'}`) : '',
  };
  const out = SLIDES.map((s) => {
    const d = S[s.id] || { ok: true };
    const mine = (v.msgs[s.id] || '').trim();
    const msg = s.divider != null || s.id === 'S1' ? '' : mine || autoMsg[s.id] || '';
    return { ...s, name: s[lang], ...d, ok: s.divider != null ? true : d.ok, msg, msgAuto: !mine && !!autoMsg[s.id], need: NEED[s.id]?.[lang] || '' };
  });
  // 英語版：人が書いた欄に日本語が残っていないか（データの言葉は jaLeft、書いた文は jaText）
  const jaText = en ? textsOf(v).filter((t) => JP.test(t)) : [];
  // 足りないもの（画面は日本語なので、英語版でも日本語で返す）
  const missing = out.filter((s) => s.divider == null && (!s.ok || (s.id !== 'S1' && !s.msg))).map((s) => ({ id: s.id, name: s.ja, what: !s.ok ? `材料がない（${NEED[s.id]?.ja || ''}）` : '結論の1文がない' }));
  // 写真の枠が空のまま（止めはしないが、知らせる）
  const warn = [];
  if (!logo) warn.push('会社のロゴ');
  if (!kindPh('商品', 1).length) warn.push('商品の写真');
  if (!kindPh('工場', 1).length) warn.push('工場の写真');
  if (!kindPh('使い方', 1).length) warn.push('使い方の写真');
  return { lang, project: { client: cname, product: project.product_name || '', country: cty, city }, slides: out, missing, warn, jaLeft: [...jaLeft], jaText, status, parts: PARTS[lang] };
}
// 人が書いた文を全部（英語版の「日本語のまま」を探すのに使う）。辞書（labels）と日付は除く
export function textsOf(v) {
  const out = [];
  const walk = (x, k) => { if (k === 'labels' || k === 'date') return; if (typeof x === 'string') { if (x.trim()) out.push(x); } else if (Array.isArray(x)) x.forEach((y) => walk(y)); else if (x && typeof x === 'object') for (const [kk, y] of Object.entries(x)) walk(y, kk); };
  walk(v); return out;
}

// ファイル名：〔企業名〕_営業資料_〔国〕_日本語版|English_〔yyyymmdd〕.pptx
export function fileNameOf(project, lang, today = new Date().toISOString().slice(0, 10)) {
  const safe = (t) => String(t || '').replace(/[\\/:*?"<>|\s]+/g, '').slice(0, 40);
  return `${safe(project.client_name)}_営業資料_${safe(project.country)}_${lang === 'en' ? 'English' : '日本語版'}_${today.replace(/-/g, '')}.pptx`;
}
export { median, shortQ };
