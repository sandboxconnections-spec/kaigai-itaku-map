// 営業資料（新しい型・21枚）を PowerPoint にする（受付表 No.248・段取り4）
// 中身は sales22.js の buildSales() が作る。ここは見た目だけ。ブラウザ（pptxgenjs の bundle）と node の両方で動く
// 決まり：まるごと海外事業部の名前・ロゴは入れない（参加企業の資料のため）。色は企業の色（3つまで）。グラフは直せるグラフ。写真は埋め込み、URL は残さない
import { makeKit, palette, onColor, containOpts } from './pptx_kit.js';

const W = 13.333, MX = 0.6, CW = W - 2 * MX;

export function renderSales(PptxGen, model, { draftMark = true, images = {}, brandColors = [] } = {}) {
  const en = model.lang === 'en';
  const t = (ja, e) => (en ? e : ja);
  const FONT = en ? 'Arial' : 'Yu Gothic';
  const C = palette(brandColors);
  const pres = new PptxGen();
  pres.layout = 'LAYOUT_WIDE';
  pres.theme = { headFontFace: FONT, bodyFontFace: FONT };
  pres.title = `${model.project.client} ${t('営業資料', 'Sales deck')}`;
  pres.company = model.project.client.replace(/&/g, '&amp;');
  pres.author = model.project.client; // ファイルの「作成者」（入れないと部品の名前が出る）
  const K = makeKit(pres, { font: FONT, C, en });
  const { T, rect, card, kpi, chartHead, bars, donut, table, quote, chevrons } = K;
  const S = Object.fromEntries(model.slides.map((s) => [s.id, s]));
  let page = 0;
  const img = (ph) => (ph && images[ph.path]) || null;
  const photo = (s, ph, o) => K.photo(s, { ...o, data: img(ph), empty: t('写真', 'Photo') });

  const logoAt = (s, x, y, w, h, logo, align) => {
    if (img(logo)) s.addImage({ ...containOpts(img(logo), x, y, w, h, align), altText: t('会社のロゴ', 'Company logo') });
    else if (draftMark) { s.addShape(pres.shapes.RECTANGLE, { x, y, w, h, fill: { color: 'FFFFFF' }, line: { color: '9CA3AF', width: 0.75, dashType: 'dash' } }); T(s, t('会社のロゴ', 'Company logo'), { x, y, w, h, size: 9, color: C.sub, align: 'center', valign: 'middle' }); }
  };
  const draftTag = (s, x = W - MX - 2.75) => { if (draftMark) T(s, t('下書き', 'DRAFT'), { x, y: 0.32, w: 1.0, h: 0.3, size: 10, bold: true, color: 'C00000', align: 'center', valign: 'middle', fill: 'FDECEC' }); };
  const foot = (s, src) => {
    if (src) T(s, src, { x: MX, y: 6.42, w: CW, h: 0.42, size: 9, color: C.sub, valign: 'bottom' });
    s.addShape(pres.shapes.LINE, { x: MX, y: 6.9, w: CW, h: 0, line: { color: C.line, width: 0.5 } });
    T(s, `© ${model.project.client}`, { x: MX, y: 6.98, w: 9, h: 0.28, size: 9, color: C.sub, valign: 'middle' });
    T(s, String(page), { x: W - MX - 1, y: 6.98, w: 1, h: 0.28, size: 10, color: C.sub, align: 'right', valign: 'middle' });
  };
  // 題・まとまりの名前・結論の1文・ロゴ・（出所）・ページ番号
  const head = (sl, { src = '', notes = '' } = {}) => {
    const s = pres.addSlide(); page += 1; s.background = { color: 'FFFFFF' };
    if (sl.part != null) T(s, `${sl.part + 1}　${model.parts[sl.part]}`, { x: MX, y: 0.3, w: 8, h: 0.26, size: 10.5, bold: true, color: C.main, valign: 'middle' });
    T(s, sl.name, { x: MX, y: 0.56, w: 9.5, h: 0.46, size: 20, bold: true, valign: 'middle' });
    s.addShape(pres.shapes.LINE, { x: MX, y: 1.08, w: CW, h: 0, line: { color: C.text, width: 1 } });
    logoAt(s, W - MX - 1.45, 0.3, 1.45, 0.66, S.S1.logo, 'right');
    draftTag(s);
    T(s, sl.msg || t('（結論の1文がまだ）', '(key message missing)'), { x: MX, y: 1.18, w: CW, h: 0.5, size: 16, bold: true, color: sl.msg ? C.text : 'C00000', valign: 'middle' });
    foot(s, src);
    if (notes) s.addNotes(notes);
    return s;
  };
  const empty = (s, sl, y = 1.85, h = 4.5) => K.empty(s, `${t('必要なもの', 'Needed')}：${sl.need}`, { x: MX, y, w: CW, h, title: t('材料がまだありません', 'No material yet') });
  const cw3 = (CW - 0.5) / 3, col3 = (i) => MX + i * (cw3 + 0.25);
  const cw4 = (CW - 0.6) / 4, col4 = (i) => MX + i * (cw4 + 0.2);
  const titleBar = (s, x, y, w, label, fill = C.main) => { rect(s, x, y, w, 0.42, fill); T(s, label, { x: x + 0.1, y, w: w - 0.2, h: 0.42, size: 13, bold: true, color: onColor(fill), align: 'center', valign: 'middle' }); };

  // 扉：左に主の色の帯（いまのまとまり）、右に4つのまとまり
  const divider = (sl) => {
    const s = pres.addSlide(); page += 1; s.background = { color: 'FFFFFF' };
    const cur = sl.divider;
    rect(s, 0, 0, 4.6, 7.5, C.main);
    T(s, t('ご提案のポイント', 'Key points'), { x: 0.6, y: 0.8, w: 3.6, h: 0.4, size: 14, bold: true, color: C.onMain });
    T(s, String(cur + 1), { x: 0.6, y: 2.2, w: 3.6, h: 1.6, size: 96, bold: true, color: C.onMain });
    T(s, model.parts[cur], { x: 0.6, y: 3.9, w: 3.6, h: 1.2, size: 22, bold: true, color: C.onMain });
    model.parts.forEach((p, i) => {
      const y = 1.5 + i * 1.15; const on = i === cur;
      rect(s, 5.4, y, 0.06, 0.8, on ? C.main : C.line);
      T(s, String(i + 1), { x: 5.7, y, w: 0.7, h: 0.8, size: 26, bold: true, color: on ? C.main : 'B8BEC6', valign: 'middle' });
      T(s, p, { x: 6.5, y, w: 6.2, h: 0.8, size: 20, bold: true, color: on ? C.text : 'B8BEC6', valign: 'middle' });
    });
    draftTag(s);
    T(s, String(page), { x: W - MX - 1, y: 6.98, w: 1, h: 0.28, size: 10, color: C.sub, align: 'right', valign: 'middle' });
  };

  // ===== S1 表紙
  { const sl = S.S1; const s = pres.addSlide(); page += 1; s.background = { color: 'FFFFFF' };
    logoAt(s, MX, 0.55, 2.0, 0.8, sl.logo);
    T(s, sl.lead, { x: MX, y: 1.95, w: 7.0, h: 0.36, size: 14, bold: true, color: C.main });
    T(s, (sl.title || t('（題がまだ）', '(title missing)')).split('\n'), { x: MX, y: 2.45, w: 7.0, h: 2.2, size: 30, bold: true, gap: 4, valign: 'top', color: sl.title ? C.text : 'C00000' });
    T(s, [en ? new Date(`${sl.date}T00:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', timeZone: 'UTC' }) : `${sl.date.slice(0, 4)}年${Number(sl.date.slice(5, 7))}月`, sl.company].join(en ? '   ' : '　'), { x: MX, y: 4.95, w: 7.0, h: 0.36, size: 13 });
    if (sl.person) T(s, sl.person, { x: MX, y: 5.35, w: 7.0, h: 0.32, size: 12, color: C.sub });
    photo(s, sl.photo, { x: 8.1, y: 0, w: W - 8.1, h: 7.3, label: t('商品と料理の写真', 'Product with food') });
    [C.main, C.mark, C.hi].forEach((c, i) => rect(s, i * W / 3, 7.3, W / 3, 0.2, c));
    draftTag(s, MX + 2.3);
    s.addNotes(t('自社の商品を現地のディストリビューターに提案する資料。', 'Sales deck for distributors.'));
  }
  // ===== S2 エグゼクティブサマリー
  { const sl = S.S2; const s = head(sl);
    if (!sl.ok) empty(s, sl);
    sl.lines.slice(0, 5).forEach((str, i) => {
      const y = 1.95 + i * 0.86;
      s.addShape(pres.shapes.OVAL, { x: MX + 0.6, y: y + 0.08, w: 0.56, h: 0.56, fill: { color: C.main }, line: { color: C.main, width: 0 } });
      T(s, String(i + 1), { x: MX + 0.6, y: y + 0.08, w: 0.56, h: 0.56, size: 16, bold: true, color: C.onMain, align: 'center', valign: 'middle' });
      rect(s, MX + 1.4, y, CW - 2.0, 0.72, C.soft);
      T(s, str, { x: MX + 1.6, y, w: CW - 2.4, h: 0.72, size: 14, valign: 'middle' });
    });
  }
  divider(S.S3);
  // ===== S4 会社概要
  { const sl = S.S4; const s = head(sl, { notes: t('だれが作っているかを最初に伝える。', 'Introduce the maker first.') });
    if (!sl.ok) empty(s, sl);
    else {
      sl.facts.slice(0, 4).forEach((f, i) => kpi(s, { x: col4(i), y: 1.85, w: cw4, h: 1.05, value: f.value, label: f.label, size: 26 }));
      const y0 = sl.facts.length ? 3.15 : 1.85;
      table(s, [[t('項目', 'Item'), t('内容', 'Details')], ...sl.rows], { x: MX, y: y0, w: 6.6, colW: [1.9, 4.7], rowH: 0.46, firstBold: true });
      [0, 1, 2].forEach((i) => photo(s, sl.photos[i], { x: 7.55 + (i === 2 ? 0 : i * 2.64), y: y0 + (i === 2 ? 1.6 : 0), w: i === 2 ? CW - 6.95 : (CW - 7.15) / 2, h: 1.45, label: [t('工場', 'Factory'), t('原料・畑', 'Ingredients'), t('つくる様子', 'Production')][i] }));
    }
  }
  // ===== S5 商品の特長
  { const sl = S.S5; const s = head(sl);
    if (!sl.ok) empty(s, sl);
    else sl.items.slice(0, 3).forEach((f, i) => {
      const x = col3(i);
      photo(s, sl.photos[i], { x, y: 1.85, w: cw3, h: 2.0, label: f.title });
      titleBar(s, x, 3.98, cw3, f.title || '');
      card(s, { x, y: 4.4, w: cw3, h: 1.85, bar: false });
      if (f.sub) T(s, f.sub, { x: x + 0.18, y: 4.52, w: cw3 - 0.36, h: 0.45, size: 14, bold: true, color: C.main, align: 'center', valign: 'middle' });
      T(s, f.body, { x: x + 0.2, y: f.sub ? 5.0 : 4.55, w: cw3 - 0.4, h: f.sub ? 1.15 : 1.6, size: 12, align: 'center' });
    });
  }
  // ===== S6 数字で見る特長（自社＝強い色、ほか＝薄い色）
  { const sl = S.S6; const s = head(sl, { src: sl.note });
    if (!sl.ok) empty(s, sl);
    else {
      const y = chartHead(s, { x: MX, y: 1.85, w: 7.6, title: sl.title || t('比べた数字', 'Comparison'), note: sl.unit ? `${t('単位', 'Unit')}：${sl.unit}` : '' });
      bars(s, { x: MX, y, w: 7.6, h: 6.2 - y, labels: sl.items.map((x) => x.label), values: sl.items.map((x) => x.value), hiIndex: 0, fmt: sl.items.some((x) => !Number.isInteger(x.value)) ? '0.0' : 'General', catSize: 12 });
      card(s, { x: 8.7, y: 1.95, w: CW - 8.1, h: 4.2 });
      T(s, sl.big || '', { x: 8.7, y: 2.2, w: CW - 8.1, h: 0.95, size: 40, bold: true, color: C.hi, align: 'center', valign: 'middle' });
      T(s, sl.bigLabel || '', { x: 8.9, y: 3.15, w: CW - 8.5, h: 0.45, size: 13, align: 'center' });
      s.addShape(pres.shapes.LINE, { x: 9.1, y: 3.75, w: CW - 8.9, h: 0, line: { color: C.line, width: 0.75 } });
      T(s, sl.points, { x: 9.0, y: 3.9, w: CW - 8.7, h: 2.1, size: 12.5, gap: 8, bullet: true });
    }
  }
  // ===== S7 使い方
  { const sl = S.S7; const s = head(sl, { src: sl.note });
    if (!sl.ok) empty(s, sl);
    else {
      sl.items.slice(0, 4).forEach((u, i) => {
        const x = col4(i);
        photo(s, sl.photos[i], { x, y: 1.85, w: cw4, h: 2.55, label: u.title });
        titleBar(s, x, 4.5, cw4, u.title);
        T(s, u.body, { x, y: 4.98, w: cw4, h: 0.55, size: 12, align: 'center', valign: 'middle' });
      });
      if (sl.quote) quote(s, { x: MX, y: 5.62, w: CW, h: 0.72, text: `「${sl.quote.text}」`, who: sl.quote.who, size: 13 });
    }
  }
  // ===== S8 商品の規格
  { const sl = S.S8; const s = head(sl);
    if (!sl.ok) empty(s, sl);
    else {
      [0, 1, 2].forEach((i) => photo(s, sl.photos[i], { x: MX + i * 1.6, y: 1.85, w: 1.5, h: 2.1, label: [t('商品の表', 'Front'), t('ラベル', 'Label'), t('ケース', 'Case')][i] }));
      if (sl.nut.length) table(s, [[sl.nutHead, ''], ...sl.nut], { x: MX, y: 4.15, w: 4.7, colW: [2.9, 1.8], rowH: 0.4, align: ['l', 'r'] });
      table(s, [[t('項目', 'Item'), t('内容', 'Details')], ...sl.rows], { x: 5.6, y: 1.85, w: CW - 5.0, colW: [2.4, CW - 7.4], rowH: 0.5, firstBold: true });
    }
  }
  // ===== S9 製造と品質
  { const sl = S.S9; const s = head(sl);
    if (!sl.ok) empty(s, sl);
    else {
      const n = Math.min(5, sl.steps.length); const w = CW / n;
      sl.steps.slice(0, n).forEach((p, i) => {
        const x = MX + i * w;
        photo(s, sl.photos[i], { x: x + 0.05, y: 1.85, w: w - 0.25, h: 1.75, label: p.title });
        s.addShape(pres.shapes.CHEVRON, { x, y: 3.75, w: w - 0.05, h: 0.5, fill: { color: C.main }, line: { color: 'FFFFFF', width: 0 } });
        T(s, `${i + 1}. ${p.title}`, { x: x + 0.3, y: 3.75, w: w - 0.6, h: 0.5, size: 12, bold: true, color: C.onMain, align: 'center', valign: 'middle' });
        T(s, p.body, { x: x + 0.05, y: 4.33, w: w - 0.25, h: 0.65, size: 11, align: 'center' });
      });
      sl.quality.slice(0, 3).forEach(([k, v], i) => card(s, { x: col3(i), y: 5.15, w: cw3, h: 1.1, title: k, body: v, size: 11.5, titleSize: 12, titleColor: C.main }));
    }
  }
  divider(S.S10);
  // ===== S11 市場の機会
  { const sl = S.S11; const s = head(sl, { src: sl.src });
    if (!sl.ok) empty(s, sl);
    else {
      sl.cols.forEach((c, i) => {
        const x = col3(i);
        titleBar(s, x, 1.85, cw3, c.title);
        card(s, { x, y: 2.27, w: cw3, h: 2.85, bar: false });
        T(s, c.bullets, { x: x + 0.2, y: 2.4, w: cw3 - 0.4, h: 1.5, size: 12, gap: 6, bullet: true });
        s.addShape(pres.shapes.LINE, { x: x + 0.3, y: 3.98, w: cw3 - 0.6, h: 0, line: { color: C.line, width: 0.75 } });
        T(s, c.big || '', { x: x + 0.2, y: 4.05, w: cw3 - 0.4, h: 0.6, size: 24, bold: true, color: i === 1 ? C.hi : C.main, align: 'center', valign: 'middle' });
        T(s, c.small || '', { x: x + 0.2, y: 4.65, w: cw3 - 0.4, h: 0.38, size: 11.5, color: C.sub, align: 'center' });
      });
      if (sl.conclusion) {
        s.addShape(pres.shapes.DOWN_ARROW, { x: W / 2 - 0.25, y: 5.2, w: 0.5, h: 0.3, fill: { color: 'B8BEC6' }, line: { color: 'B8BEC6', width: 0 } });
        s.addShape(pres.shapes.RECTANGLE, { x: MX, y: 5.58, w: CW, h: 0.66, fill: { color: 'FFFFFF' }, line: { color: C.main, width: 1.5 } });
        T(s, sl.conclusion, { x: MX + 0.2, y: 5.58, w: CW - 0.4, h: 0.66, size: 14, bold: true, color: C.main, align: 'center', valign: 'middle' });
      }
    }
  }
  // ===== S12 競合の商品との違い
  { const sl = S.S12; const s = head(sl, { src: [sl.rows.length ? t('（注）◯＝あてはまる、△＝一部、×＝あてはまらない。比べ表の競合は名前を伏せた', 'Note: ◯ = yes, △ = partly, × = no. Competitor names withheld in the table.') : '', sl.src].filter(Boolean).join(en ? '   ' : '　') });
    if (!sl.ok) empty(s, sl);
    else {
      const hasT = sl.rows.length > 0; const tw = sl.prices.length ? 7.2 : CW;
      if (hasT) table(s, [[t('比べる軸', 'Point'), ...sl.names], ...sl.rows], { x: MX, y: 1.85, w: tw, colW: [tw * 0.24, ...[0, 1, 2, 3].map(() => tw * 0.19)], rowH: 0.62, usCol: 1, marks: true, align: ['l', 'c', 'c', 'c', 'c'], size: 11.5 });
      if (sl.prices.length) {
        const x = hasT ? 8.2 : MX; const w = hasT ? CW - 7.6 : CW;
        const y = chartHead(s, { x, y: 1.85, w, title: t(`店頭の価格（${sl.currency}）`, `Shelf price (${sl.currency})`), note: sl.median != null ? t(`競合の中央値 ${sl.median}${sl.currency}${sl.own != null ? '・赤＝自社の予定の価格' : ''}`, `Competitor median ${sl.median} ${sl.currency}${sl.own != null ? ' · red = our planned price' : ''}`) : '' });
        bars(s, { x, y, w, h: 6.2 - y, labels: sl.prices.map((p) => p.label), values: sl.prices.map((p) => p.value), colors: sl.prices.map((p) => (p.own ? C.hi : C.mute)), catSize: 10 });
      }
    }
  }
  // ===== S13 店頭で撮った競合商品
  { const sl = S.S13; const s = head(sl, { src: [t('（注）写真は学生が現地で撮影（店の了解あり・人の顔は写さない）。価格は撮影日の店頭の表示', 'Note: photos taken on site by students with store permission and no faces. Prices as displayed on the day.'), sl.src].join(en ? '   ' : '　'), notes: t('店の了解があり、人の顔が写っていない写真だけを使っている。価格は撮影した日の表示。', 'Photos taken with store permission, no faces. Prices as displayed on the day.') });
    if (!sl.ok) empty(s, sl);
    else {
      const w = (CW - 0.4) / 3;
      [0, 1, 2, 3, 4, 5].forEach((i) => {
        const ph = sl.photos[i]; if (!ph && i >= sl.photos.length && i > 2) return;
        const x = MX + (i % 3) * (w + 0.2), y = 1.85 + Math.floor(i / 3) * 2.3;
        photo(s, ph, { x, y, w, h: 1.75, label: t('店頭の写真', 'Shelf photo') });
        if (ph?.caption) T(s, ph.caption, { x, y: y + 1.8, w, h: 0.4, size: 10, color: C.text });
      });
    }
  }
  // ===== S14 調査の方法（まとまり3の扉を兼ねる）
  { const sl = S.S14; const s = head(sl, { notes: t('この資料の数字が、だれに・何件・いつ・どう調べたものかを先に示す。', 'Show how the evidence was gathered before the results.') });
    if (!sl.ok) empty(s, sl);
    else {
      sl.kpis.forEach((k, i) => kpi(s, { x: col4(i), y: 1.85, w: cw4, h: 1.0, value: k.value, label: k.label, size: i === 3 ? 18 : 26 }));
      table(s, [[t('調べ方', 'Method'), t('だれに・どこで', 'Who / where'), t('数', 'Count'), t('時期', 'When'), t('確かめたこと', 'What we checked')], ...sl.rows.map((r) => [r.how, r.who, r.n, r.when, r.what])],
        { x: MX, y: 3.1, w: CW, colW: [2.2, 3.9, 1.7, 1.9, CW - 9.7], rowH: 0.5, firstBold: true, align: ['l', 'l', 'r', 'l', 'l'] });
      rect(s, MX, 5.75, CW, 0.55, C.soft);
      T(s, t('記録は学生が現地で取り、運営（事務局）が1件ずつ内容を確かめたもの（確認済み）だけを使っています。人の名前は記録していません。', 'All figures come only from records taken on site by students and checked one by one by the programme team. No personal names are recorded.'), { x: MX + 0.2, y: 5.75, w: CW - 0.4, h: 0.55, size: 11, valign: 'middle' });
    }
  }
  // ===== S15 消費者の声
  { const sl = S.S15; const s = head(sl, { src: sl.src });
    if (!sl.ok) empty(s, sl);
    else {
      let x = MX;
      if (sl.buy) {
        const y = chartHead(s, { x, y: 1.85, w: 4.3, title: t('買いたいか', 'Would you buy it?'), note: `n=${sl.buy.n}` });
        donut(s, { x, y: y + 0.1, w: 4.3, h: 6.15 - y - 0.1, labels: sl.buy.labels, values: sl.buy.values, center: `${Math.round(sl.buy.rate * 100)}%`, centerLabel: '', unit: t('名', '') });
        x += 4.6;
      }
      if (sl.price) {
        const y = chartHead(s, { x, y: 1.85, w: 4.0, title: t('いくらなら買うか', 'Price they would pay'), note: `n=${sl.price.n}・${t('人数', 'people')}` });
        bars(s, { x, y, w: 4.0, h: 6.2 - y, dir: 'col', labels: sl.price.labels, values: sl.price.values, colors: sl.price.values.map((_, i) => (i === sl.price.mode ? C.main : C.mute)), catSize: 10, gap: 30 });
        x += 4.3;
      }
      const qw = W - MX - x; const n = Math.min(3, sl.quotes.length);
      if (qw > 2 && n) sl.quotes.slice(0, n).forEach((q, i) => quote(s, { x, y: 1.95 + i * 1.4, w: qw, h: 1.2, text: `「${q.text}」`, who: q.who, size: 12 }));
    }
  }
  // ===== S16 使う場面と評価（いちばん低い項目は強い色で、手当てを書く）
  { const sl = S.S16; const s = head(sl, { src: sl.src });
    if (!sl.ok) empty(s, sl);
    else {
      const both = sl.scene && sl.scales.length; const lw = both ? 6.0 : CW;
      if (sl.scene) {
        const y = chartHead(s, { x: MX, y: 1.85, w: lw, title: t('使いたい場面', 'How they would use it'), note: `n=${sl.scene.n}・${t('複数回答・人数', 'multiple answers, people')}` });
        bars(s, { x: MX, y, w: lw, h: 6.2 - y, labels: sl.scene.labels, values: sl.scene.values, colors: sl.scene.values.map((_, i) => (i === 0 ? C.main : C.mute)) });
      }
      if (sl.scales.length) {
        const x = both ? MX + 6.5 : MX; const w = both ? CW - 6.5 : CW;
        const y = chartHead(s, { x, y: 1.85, w, title: t('評価（5段階の平均）', 'Scores (average of 5)'), note: `n=${sl.scales[0].n}・${t('5＝とてもよい', '5 = very good')}` });
        const lowI = sl.low ? sl.scales.findIndex((x2) => x2.label === sl.low.label) : -1;
        const h = sl.low ? 5.45 - y : 6.2 - y;
        bars(s, { x, y, w, h, labels: sl.scales.map((x2) => x2.label), values: sl.scales.map((x2) => x2.mean), max: 5.6, fmt: '0.0', colors: sl.scales.map((_, i) => (i === lowI ? C.hi : C.main)) });
        if (sl.low) { s.addShape(pres.shapes.RECTANGLE, { x, y: 5.6, w, h: 0.55, fill: { color: 'FFFFFF' }, line: { color: C.hi, width: 1.25 } }); T(s, t(`いちばん低いのは「${sl.low.label}」（${sl.low.mean}）${S.S20.support.length ? '→ 「お取引の進め方」の販促の支援で補う' : ''}`, `Lowest: “${sl.low.label}” (${sl.low.mean})${S.S20.support.length ? ' → addressed in our sales support' : ''}`), { x: x + 0.1, y: 5.6, w: w - 0.2, h: 0.55, size: 11, bold: true, color: C.hi, align: 'center', valign: 'middle' }); }
      }
    }
  }
  // ===== S17 小売店の声
  { const sl = S.S17; const s = head(sl, { src: sl.src + (sl.more ? t(`。ほか${sl.more}件は次のページの表`, `. ${sl.more} more on the next page`) : '') });
    if (!sl.ok) empty(s, sl);
    else {
      const n = sl.shops.length; const w = (CW - 0.25 * (n - 1)) / Math.max(n, 1);
      sl.shops.forEach((sh, i) => {
        const x = MX + i * (w + 0.25);
        titleBar(s, x, 1.85, w, sh.venue);
        card(s, { x, y: 2.27, w, h: 2.9, bar: false });
        const ic = sh.interest === '高' ? C.main : sh.interest === '中' ? C.mute : 'C9CED6';
        rect(s, x + 0.2, 2.42, w - 0.4, 0.42, ic);
        T(s, `${t('取り扱いたい度合い', 'Interest')}：${sh.interestText}`, { x: x + 0.2, y: 2.42, w: w - 0.4, h: 0.42, size: 12, bold: true, color: onColor(ic), align: 'center', valign: 'middle' });
        if (sh.role) T(s, `${t('相手', 'Contact')}：${sh.role}`, { x: x + 0.2, y: 2.95, w: w - 0.4, h: 0.3, size: 10.5, color: C.sub });
        T(s, sh.conds.length ? sh.conds.map(([k, v]) => `**${k}**：${v}`) : [sh.word], { x: x + 0.2, y: 3.3, w: w - 0.4, h: 1.75, size: 11.5, gap: 5, bullet: !!sh.conds.length });
      });
      if (sl.quote) quote(s, { x: MX, y: 5.4, w: CW, h: 0.85, text: `「${sl.quote.text}」`, who: sl.quote.who, size: 14 });
    }
  }
  // ===== S18 打ち合わせの記録
  { const sl = S.S18; const s = head(sl, { src: [t('（注）相手の氏名は書かない（役職だけ）。内容は学生の記録を運営が確かめたもの', 'Note: contact names are not recorded (job titles only). Notes checked by the programme team.'), sl.src + (sl.more ? t(`。ほか${sl.more}件`, `. ${sl.more} more not shown`) : '')].join(en ? '   ' : '　'), notes: t('内容を確かめた打ち合わせの記録だけを使っている。', 'Filled from confirmed meeting records.') });
    if (!sl.ok) empty(s, sl);
    else {
      table(s, [[t('日付', 'Date'), t('売り場', 'Store type'), t('相手', 'Contact'), t('度合い', 'Interest'), t('分かったこと', 'What we learned'), t('次の一歩', 'Next step')], ...sl.rows],
        { x: MX, y: 1.85, w: CW, colW: [0.9, 1.7, 1.7, 1.0, 4.4, CW - 9.7], rowH: 0.6, size: 11, align: ['l', 'l', 'l', 'c', 'l', 'l'] });
      if (sl.quote && sl.rows.length <= 3) quote(s, { x: MX, y: 5.25, w: CW, h: 0.95, text: `「${sl.quote.text}」`, who: sl.quote.who, size: 14 });
    }
  }
  divider(S.S19);
  // ===== S20 お取引の進め方と条件
  { const sl = S.S20; const s = head(sl, { src: sl.note });
    if (!sl.ok) empty(s, sl);
    else {
      chevrons(s, sl.steps.slice(0, 4), { x: MX, y: 1.85, w: CW, h: 0.6, hiIndex: sl.hiStep, size: 12.5 });
      table(s, [[t('項目', 'Item'), t('条件（案）', 'Proposed terms')], ...sl.rows], { x: MX, y: 2.75, w: 7.6, colW: [2.6, 5.0], rowH: 0.55, firstBold: true });
      titleBar(s, 8.5, 2.75, CW - 7.9, t('販促の支援', 'Sales support'));
      card(s, { x: 8.5, y: 3.17, w: CW - 7.9, h: 2.85, bar: false });
      T(s, sl.support, { x: 8.7, y: 3.32, w: CW - 8.3, h: 2.6, size: 12.5, gap: 9, bullet: true });
    }
  }
  // ===== S21 お問い合わせ
  { const sl = S.S21; const s = head(sl);
    if (!sl.ok) empty(s, sl);
    else {
      logoAt(s, MX, 2.0, 2.8, 1.2, sl.logo);
      table(s, [[t('項目', 'Item'), t('内容', 'Details')], ...sl.rows], { x: 4.0, y: 2.0, w: 7.0, colW: [1.8, 5.2], rowH: 0.55, firstBold: true });
    }
  }
  return pres;
}
