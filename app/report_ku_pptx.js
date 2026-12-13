// 調査報告書（金沢大学の紺・本編10枚＋Appendix 8枚）を PowerPoint にする（受付表 No.247・段取り3）
// 中身は report_ku.js の buildReport() が作る。ここは見た目だけ。ブラウザ（pptxgenjs の bundle）と node の両方で動く
// 決まり：金沢大学のロゴは使わない（紺の色だけ・12/13 決定）。グラフは PowerPoint の中で直せるグラフで出す。写真は埋め込み、URL は残さない
const NAVY = '063F60', RED = 'C00000', TEXT = '231F20', SUB = '5F6368', LINE = 'BFC9D1', SOFT = 'EEF3F7', TINT = 'E6EEF4', GRAY = 'F3F4F6';
const W = 13.333, MX = 0.6, CW = W - 2 * MX, FONT = 'Yu Gothic';
const SHADE = ['7F9BB0', '9FB4C4'];

export function renderReport(PptxGen, model, { draftMark = true, images = {} } = {}) {
  const pres = new PptxGen();
  pres.layout = 'LAYOUT_WIDE';
  pres.theme = { headFontFace: FONT, bodyFontFace: FONT };
  pres.title = `${model.project.client} 海外調査報告書`;
  pres.company = 'SandBoxConnections';
  let page = 0;
  const chartFont = { catAxisLabelFontFace: FONT, valAxisLabelFontFace: FONT, dataLabelFontFace: FONT, legendFontFace: FONT, titleFontFace: FONT };
  const T = (s, str, o) => {
    const lines = Array.isArray(str) ? str : [str];
    const arr = lines.map((t, i) => ({ text: String(t ?? ''), options: { fontFace: FONT, fontSize: o.size || 12, color: o.color || TEXT, bold: !!o.bold, breakLine: i < lines.length - 1, ...(o.bullet ? { bullet: { code: '25A0', indent: 14 } } : {}) } }));
    s.addText(arr, { x: o.x, y: o.y, w: o.w, h: o.h, margin: o.margin ?? 0, valign: o.valign || 'top', align: o.align || 'left', isTextBox: true, paraSpaceAfter: o.gap ?? 3, lineSpacingMultiple: 1.12, fill: o.fill ? { color: o.fill } : undefined, fit: 'shrink' });
  };
  const label = (s, t, x, y, w) => T(s, t, { x, y, w, h: 0.28, size: 11, bold: true, color: NAVY });
  const foot = (s) => {
    T(s, `金沢大学 2×2海外調査プログラム｜${model.project.client}`, { x: MX, y: 6.97, w: 8, h: 0.3, size: 9, color: SUB, valign: 'middle' });
    T(s, String(page), { x: W - MX - 1, y: 6.97, w: 1, h: 0.3, size: 10, color: SUB, align: 'right', valign: 'middle' });
    if (draftMark) T(s, '下書き', { x: W - MX - 1.1, y: 0.12, w: 1.1, h: 0.28, size: 11, bold: true, color: RED, align: 'center', valign: 'middle', fill: 'FDECEC' });
  };
  // 題「名前　～結論」＋下線、■ の要点、（出所）
  const head = (p, { lead = [], src = '', notes = '' } = {}) => {
    const s = pres.addSlide(); page += 1; s.background = { color: 'FFFFFF' };
    const conc = p.conclusion || '';
    s.addText([{ text: p.name.replace(/（報告.）/, (m) => m), options: { fontFace: FONT, fontSize: 20, bold: true, color: NAVY } },
      { text: conc ? `　～${conc}` : '　～（結論の1文がまだ）', options: { fontFace: FONT, fontSize: 18, bold: true, color: conc ? NAVY : RED } }],
    { x: MX, y: 0.36, w: CW, h: 0.54, valign: 'bottom', margin: 0, isTextBox: true, fit: 'shrink' });
    s.addShape(pres.shapes.LINE, { x: MX, y: 0.94, w: CW, h: 0, line: { color: NAVY, width: 1.25 } });
    const pts = (p.points && p.points.length ? p.points : lead).slice(0, 2);
    if (pts.length) T(s, pts, { x: MX, y: 1.04, w: CW, h: 0.3 * pts.length + 0.08, size: 12, bullet: true });
    if (src) T(s, src, { x: MX, y: 6.4, w: CW, h: 0.45, size: 9, color: SUB, valign: 'bottom' });
    foot(s);
    if (notes) s.addNotes(notes);
    return s;
  };
  const empty = (s, need, y = 1.7, h = 4.4) => {
    s.addShape(pres.shapes.RECTANGLE, { x: MX, y, w: CW, h, fill: { color: GRAY }, line: { color: '9CA3AF', width: 0.75, dashType: 'dash' } });
    T(s, ['材料がまだありません', `必要なもの：${need}`], { x: MX, y, w: CW, h, size: 14, color: SUB, align: 'center', valign: 'middle', gap: 6 });
  };
  const box = (s, o) => {
    s.addShape(pres.shapes.RECTANGLE, { x: o.x, y: o.y, w: o.w, h: o.h, fill: { color: 'FFFFFF' }, line: { color: LINE, width: 0.75 } });
    s.addShape(pres.shapes.RECTANGLE, { x: o.x, y: o.y, w: o.w, h: 0.06, fill: { color: o.top || NAVY }, line: { color: o.top || NAVY, width: 0 } });
    if (o.title) T(s, o.title, { x: o.x + 0.15, y: o.y + 0.14, w: o.w - 0.3, h: 0.3, size: 12, bold: true, color: o.titleColor || NAVY });
    if (o.body) T(s, o.body, { x: o.x + 0.15, y: o.y + (o.title ? 0.48 : 0.16), w: o.w - 0.3, h: o.h - (o.title ? 0.58 : 0.26), size: o.size || 11 });
  };
  const table = (s, rows, o) => {
    const data = rows.map((r, i) => r.map((c) => ({ text: String(c ?? ''), options: { fontFace: FONT, fontSize: o.size || 11, color: TEXT, bold: i === 0, fill: { color: i === 0 ? GRAY : 'FFFFFF' }, valign: 'middle', border: [i === 0 ? { type: 'solid', pt: 2, color: NAVY } : { type: 'none' }, { type: 'none' }, { type: 'solid', pt: 0.75, color: LINE }, { type: 'none' }], margin: [3, 6, 3, 6] } })));
    s.addTable(data, { x: o.x, y: o.y, w: o.w, colW: o.colW, rowH: o.rowH || 0.42, autoPage: false });
  };
  const quote = (s, o) => {
    s.addShape(pres.shapes.RECTANGLE, { x: o.x, y: o.y, w: 0.07, h: o.h, fill: { color: NAVY }, line: { color: NAVY, width: 0 } });
    T(s, `「${o.text}」`, { x: o.x + 0.22, y: o.y, w: o.w - 0.22, h: o.h - (o.who ? 0.28 : 0), size: o.size || 13, bold: true, valign: 'middle' });
    if (o.who) T(s, o.who, { x: o.x + 0.22, y: o.y + o.h - 0.28, w: o.w - 0.22, h: 0.28, size: 10, color: SUB });
  };
  // グラフ（chart の種類：donut / column / bar / dist / none）
  const chart = (s, kind, o) => {
    if (kind === 'none') return;
    const base = { x: o.x, y: o.y, w: o.w, h: o.h, ...chartFont };
    if (kind === 'donut') {
      s.addChart(pres.charts.DOUGHNUT, [{ name: o.name || '人数', labels: o.labels, values: o.values }], { ...base, holeSize: 58, chartColors: [NAVY, '9FB4C4', 'D5DEE5', 'B9C7D3'], showLegend: true, legendPos: 'b', legendFontSize: 11, showPercent: false, showValue: true, dataLabelColor: 'FFFFFF', dataLabelFontSize: 11 });
      return;
    }
    const max = Math.max(1, ...o.values);
    s.addChart(pres.charts.BAR, [{ name: o.name || '値', labels: o.labels, values: o.values }], { ...base, barDir: kind === 'bar' ? 'bar' : 'col', ...(kind === 'bar' ? { catAxisOrientation: 'maxMin' } : {}),
      chartColors: o.colors || [NAVY], showValue: true, dataLabelPosition: 'outEnd', dataLabelFontSize: 11, dataLabelFormatCode: o.fmt || 'General', catAxisLabelFontSize: 10, valAxisHidden: true,
      valGridLine: { style: 'none' }, catGridLine: { style: 'none' }, showLegend: false, valAxisMinVal: 0, valAxisMaxVal: o.max || Math.ceil(max * 1.25), barGapWidthPct: kind === 'dist' ? 10 : 50 });
  };
  const photo = (s, ph, x, y, w, h) => {
    const data = ph && images[ph.path];
    if (data) s.addImage({ data, x, y, w, h, sizing: { type: 'cover', w, h } });
    else { s.addShape(pres.shapes.RECTANGLE, { x, y, w, h, fill: { color: GRAY }, line: { color: '9CA3AF', width: 0.75, dashType: 'dash' } }); T(s, ph ? '写真（読み込めなかった）' : '写真（選んだ写真がない）', { x, y, w, h, size: 10, color: SUB, align: 'center', valign: 'middle' }); }
    if (ph?.caption) T(s, ph.caption, { x, y: y + h + 0.04, w, h: 0.3, size: 9, color: SUB });
  };
  const P = Object.fromEntries(model.pages.map((p) => [p.id, p]));
  const A = model.appendix;

  // P1 表紙
  { const s = pres.addSlide(); page += 1; s.background = { color: 'FFFFFF' };
    s.addShape(pres.shapes.RECTANGLE, { x: 0, y: 0, w: W, h: 0.16, fill: { color: NAVY }, line: { color: NAVY, width: 0 } });
    const p = P.P1;
    T(s, '金沢大学 2×2海外調査プログラム｜調査結果のご報告（学生による発表）', { x: MX, y: 1.0, w: 11, h: 0.36, size: 14, bold: true, color: NAVY });
    T(s, [`${p.client} 様`, `${[p.country, p.city ? `（${p.city}）` : ''].join('')}における「${p.product || '貴社の商品'}」の`, '販売可能性の調査'], { x: MX, y: 1.5, w: 11.5, h: 2.0, size: 26, bold: true, gap: 4 });
    if (p.conclusion) T(s, `～${p.conclusion}～`, { x: MX, y: 3.55, w: 11.5, h: 0.45, size: 16, color: NAVY });
    T(s, [`最終報告｜${p.date.slice(0, 4)}年${Number(p.date.slice(5, 7))}月${Number(p.date.slice(8, 10))}日`, '発表：金沢大学 2×2海外調査プログラムの学生チーム', '事務局：まるごと海外事業部（合同会社SandBoxConnections）'], { x: MX, y: 4.4, w: 11, h: 1.1, size: 12, color: SUB, gap: 4 });
    s.addShape(pres.shapes.RECTANGLE, { x: 0, y: 7.34, w: W, h: 0.16, fill: { color: NAVY }, line: { color: NAVY, width: 0 } });
    if (draftMark) T(s, '下書き', { x: W - MX - 1.1, y: 0.3, w: 1.1, h: 0.28, size: 11, bold: true, color: RED, align: 'center', valign: 'middle', fill: 'FDECEC' });
    s.addNotes('表紙。学生が企業様に発表する資料。各ページのノートに話す要点を書く。');
  }
  // P2 サマリー
  { const p = P.P2; const s = head(p, { lead: ['5つの段階で確かめた結果を、段階ごとの数字1つで示す（詳しくは各ページ）'], notes: '結論を1枚で。左から右へ読むと話がつながるようにする。' });
    const cw = CW / 5;
    p.stats.forEach((c, i) => {
      const x = MX + i * cw;
      s.addShape(pres.shapes.CHEVRON, { x: x + 0.02, y: 1.6, w: cw - 0.04, h: 0.55, fill: { color: SHADE[i % 2] }, line: { color: 'FFFFFF', width: 0 } });
      T(s, c.label, { x: x + 0.3, y: 1.6, w: cw - 0.6, h: 0.55, size: 11, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle' });
      box(s, { x: x + 0.04, y: 2.35, w: cw - 0.08, h: 2.1 });
      T(s, c.big, { x: x + 0.04, y: 2.55, w: cw - 0.08, h: 0.8, size: 28, bold: true, color: c.red && c.big !== '—' ? RED : NAVY, align: 'center', valign: 'middle' });
      T(s, c.small, { x: x + 0.2, y: 3.45, w: cw - 0.4, h: 0.85, size: 11, align: 'center' });
    });
    s.addShape(pres.shapes.RECTANGLE, { x: MX, y: 4.75, w: CW, h: 1.3, fill: { color: SOFT }, line: { color: SOFT, width: 0 } });
    T(s, p.points.length ? p.points.map((x, i) => (i === 0 ? `結論：${x}` : `条件：${x}`)) : ['結論：（運営が書く）', '条件：（運営が書く）'], { x: MX + 0.3, y: 4.85, w: CW - 0.6, h: 1.1, size: 13, gap: 8, valign: 'middle', color: p.points.length ? TEXT : RED });
  }
  // P3 事前調査
  { const p = P.P3; const s = head(p, { src: p.src, notes: '報告①。表は5項目まで。仮説3案の比較は Appendix A2。' });
    if (!p.ok) empty(s, p.need, 1.6, 4.6);
    else {
      label(s, `事前調査の要点（確認済みの机上調査 ${p.n}件から）`, MX, 1.6, 7.4);
      table(s, [['No.', '調べた結果'], ...p.facts.map((t, i) => [String(i + 1), t])], { x: MX, y: 1.9, w: 7.6, colW: [0.6, 7.0], rowH: 0.55 });
      label(s, '仮説3案', 8.6, 1.6, 4);
      (p.hypotheses.length ? p.hypotheses : [{ text: '（仮説3案は「文を直す」で入れる）' }]).forEach((h, i) => box(s, { x: 8.6, y: 1.9 + i * 1.05, w: CW - 8.0, h: 0.92, top: h.chosen ? RED : LINE, title: `仮説${'ABC'[i]}${h.chosen ? '（選択）' : ''}`, titleColor: h.chosen ? RED : SUB, body: h.text }));
    }
  }
  // P4 仮説と調査計画
  { const p = P.P4; const s = head(p, { notes: '報告②。仮説と、調べ方ごとの目標・実績。計画の表は Appendix A3。' });
    label(s, '確かめる仮説', MX, 1.6, 5);
    quote(s, { x: MX, y: 1.95, w: 5.6, h: 2.0, size: 17, text: p.hypothesis || '（仮説がまだ）' });
    label(s, '調べ方ごとの目標と実績（件）', 6.8, 1.6, 5);
    if (p.plan.length) table(s, [['調べ方', '目標', '実績'], ...p.plan.map((x) => [x.kind, x.goal ? String(x.goal) : '—', String(x.done)]), ...(p.respondents ? [['聞き取り票の回答', '—', `${p.respondents}名`]] : [])], { x: 6.8, y: 1.95, w: CW - 6.2, colW: [2.9, 1.5, CW - 10.6], rowH: 0.5 });
    else empty(s, '調査計画', 1.95, 3.0);
  }
  // P5 購入意向と価格
  { const p = P.P5; const s = head(p, { src: p.src, notes: '報告③。数字はグラフで。母数（n=）を必ず書く。' });
    if (!p.ok) empty(s, p.need);
    else {
      if (p.buy) {
        label(s, `${p.buy.q}（n=${p.buy.n}）`, MX, 1.6, 5.4);
        chart(s, p.buy.chart, { x: MX, y: 1.95, w: 4.6, h: 4.2, name: '購入意向', labels: ['はい', 'いいえ'], values: [p.buy.yes, p.buy.no] });
        if (p.buy.chart === 'donut') T(s, `${Math.round(p.buy.rate * 100)}%`, { x: MX + 1.55, y: 3.25, w: 1.5, h: 0.6, size: 24, bold: true, color: RED, align: 'center', valign: 'middle' });
      }
      if (p.price) { label(s, `${p.price.q}（人数・n=${p.price.n}）`, 5.6, 1.6, 7); chart(s, p.price.chart, { x: 5.6, y: 1.95, w: CW - 5.0, h: 4.2, name: '人数', labels: p.price.labels, values: p.price.values }); }
    }
  }
  // P6 使う場面と評価
  { const p = P.P6; const s = head(p, { src: p.src, notes: '報告③。いちばん低かった項目が、次の条件につながるように話す。' });
    if (!p.ok) empty(s, p.need);
    else {
      if (p.scene) { label(s, `${p.scene.q}（人数・n=${p.scene.n}）`, MX, 1.6, 6); chart(s, 'bar', { x: MX, y: 1.95, w: 5.9, h: 4.1, labels: p.scene.labels, values: p.scene.values }); }
      if (p.scales.length) {
        const x0 = p.scene ? 6.9 : MX; const w0 = p.scene ? CW - 6.3 : CW;
        label(s, `項目ごとの評価（5段階の平均・n=${Math.max(...p.scales.map((x) => x.n))}）`, x0, 1.6, w0);
        chart(s, 'bar', { x: x0, y: 1.95, w: w0, h: Math.min(3.55, 0.6 + p.scales.length * 0.55), labels: p.scales.map((x) => x.label), values: p.scales.map((x) => x.mean), max: 5, fmt: '0.0' });
        if (p.low) { s.addShape(pres.shapes.RECTANGLE, { x: x0, y: 5.6, w: w0, h: 0.5, fill: { color: 'FFFFFF' }, line: { color: RED, width: 1.25 } }); T(s, `いちばん低い：${p.low.label}（${p.low.mean}）`, { x: x0, y: 5.6, w: w0, h: 0.5, size: 11, bold: true, color: RED, align: 'center', valign: 'middle' }); }
      }
    }
  }
  // P7 仮説の検証
  { const p = P.P7; const s = head(p, { notes: '報告③。◯△× と根拠。声は年代・性別つきで。' });
    label(s, '仮説の要素ごとの結果', MX, 1.6, 6);
    if (p.checks.length) table(s, [['要素', '結果', '根拠'], ...p.checks.map((x) => [x.item, x.mark, x.basis])], { x: MX, y: 1.9, w: 7.4, colW: [2.6, 0.9, 3.9], rowH: 0.6 });
    else empty(s, p.need, 1.9, 3.0);
    if (p.quotes.length) { label(s, '聞き取りの声（要約）', 8.4, 1.6, 4); p.quotes.forEach((q, i) => quote(s, { x: 8.4, y: 1.9 + i * 0.95, w: CW - 7.8, h: 0.82, size: 12, text: q.text, who: q.who })); }
  }
  // P8 店頭の競合商品
  { const p = P.P8; const s = head(p, { src: [p.src, '（注）価格は店頭の表示価格。写真は人の顔が写っていない・店の了解があるものだけ'], notes: '報告③。写真3枚と、競合の価格。' });
    if (!p.ok) empty(s, p.need);
    else {
      label(s, `店頭の様子（${p.stores}店）`, MX, 1.6, 6);
      [0, 1, 2].forEach((i) => photo(s, p.photos[i], MX + i * 2.05, 1.95, 1.95, 1.6));
      if (p.prices.length) { label(s, `店頭の価格（${p.currency}）${p.median != null ? `・中央値 ${p.median}` : ''}`, 6.9, 1.6, 6); chart(s, 'bar', { x: 6.9, y: 1.95, w: CW - 6.3, h: 4.0, labels: p.prices.map((x) => x.label), values: p.prices.map((x) => x.value) }); }
    }
  }
  // P9 小売店の声
  { const p = P.P9; const s = head(p, { src: p.src, notes: '報告④。左に店ごとの度合い、右に条件。' });
    if (!p.ok) empty(s, p.need);
    else {
      label(s, `取り扱いたい度合い（${p.shops.length}件）`, MX, 1.6, 6);
      table(s, [['売り場（相手の役職）', '度合い', 'ひとこと'], ...p.shops.slice(0, 6).map((x) => [`${x.venue}${x.role ? `（${x.role}）` : ''}`, x.interest, x.word])], { x: MX, y: 1.9, w: 6.6, colW: [2.5, 0.9, 3.2], rowH: 0.5 });
      label(s, '取り扱う条件', 7.6, 1.6, 5);
      p.conds.slice(0, 4).forEach((c, i) => box(s, { x: 7.6 + (i % 2) * 2.3, y: 1.9 + Math.floor(i / 2) * 1.35, w: 2.2, h: 1.2, title: c.label, body: c.items.slice(0, 2).join('／') }));
      if (p.quote) quote(s, { x: MX, y: 5.05, w: CW, h: 0.85, size: 14, text: p.quote.text, who: p.quote.who });
    }
  }
  // P10 次のステップ
  { const p = P.P10; const s = head(p, { notes: '報告⑤。次の一歩（だれが・何を・いつまで）。' });
    if (!p.ok) empty(s, p.need);
    else table(s, [['いつまで', '何を', 'だれが'], ...p.steps.map((x) => [x.due ? `${Number(x.due.slice(5, 7))}/${Number(x.due.slice(8, 10))}` : '—', x.what, x.who || '—'])], { x: MX, y: 1.7, w: CW, colW: [1.6, CW - 4.0, 2.4], rowH: 0.5 });
  }
  // Appendix
  { const s = pres.addSlide(); page += 1; s.background = { color: 'FFFFFF' };
    s.addShape(pres.shapes.RECTANGLE, { x: 0, y: 3.0, w: 0.35, h: 1.2, fill: { color: NAVY }, line: { color: NAVY, width: 0 } });
    T(s, 'Appendix', { x: 1.0, y: 3.0, w: 11, h: 0.65, size: 28, bold: true, color: NAVY, valign: 'middle' });
    T(s, 'A1 全体の日程／A2 仮説3案／A3 調査計画／A4 質問票と回答者／A5 店ごとの声／A6 取り扱う条件／A7 営業資料の構成', { x: 1.0, y: 3.65, w: 11.5, h: 0.5, size: 13, valign: 'middle' });
    foot(s);
  }
  const ah = (name) => { const s = pres.addSlide(); page += 1; s.background = { color: 'FFFFFF' }; T(s, name, { x: MX, y: 0.36, w: CW, h: 0.54, size: 20, bold: true, color: NAVY, valign: 'bottom' }); s.addShape(pres.shapes.LINE, { x: MX, y: 0.94, w: CW, h: 0, line: { color: NAVY, width: 1.25 } }); foot(s); return s; };
  { const s = ah('A1　調査の全体の日程'); const cw = CW / 5;
    [['報告①', '国内での事前調査', '市場・競合・規制・販路を調べ、仮説を3案'], ['報告②', '仮説の決定・調査計画', '仮説を1つに決め、調査の計画を立てる'], ['報告③', '現地調査', '聞き取り・試食と、店頭の競合商品の調査'], ['報告④', '小売店との打ち合わせ', 'どんな条件なら取り扱うかを聞く'], ['報告⑤', '営業資料の作成', '海外の取引先に出す営業資料をつくる']].forEach((r, i) => {
      const x = MX + i * cw;
      s.addShape(pres.shapes.CHEVRON, { x: x + 0.02, y: 1.6, w: cw - 0.04, h: 0.55, fill: { color: SHADE[i % 2] }, line: { color: 'FFFFFF', width: 0 } });
      T(s, r[0], { x: x + 0.3, y: 1.6, w: cw - 0.6, h: 0.55, size: 13, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle' });
      box(s, { x: x + 0.04, y: 2.35, w: cw - 0.08, h: 2.0, title: r[1], body: r[2] });
    }); }
  { const s = ah('A2　仮説3案の比較');
    if (A.hypotheses.length) table(s, [['', '仮説', '選択'], ...A.hypotheses.map((h, i) => [`仮説${'ABC'[i]}`, h.text, h.chosen ? '選択' : ''])], { x: MX, y: 1.3, w: CW, colW: [1.4, CW - 2.6, 1.2], rowH: 0.6 });
    else empty(s, '仮説3案（「文を直す」で入れる）', 1.3, 4.6); }
  { const s = ah('A3　調査計画');
    if (A.plan.length) table(s, [['調べ方', '相手', '調べること', '目標'], ...A.plan.slice(0, 10).map((x) => [x.kind, x.target || '—', x.topic, String(x.goal)])], { x: MX, y: 1.3, w: CW, colW: [1.8, 2.2, CW - 5.0, 1.0], rowH: 0.45, size: 10 });
    else empty(s, '調査計画', 1.3, 4.6); }
  { const s = ah('A4　質問票と回答者');
    if (A.questions.length) { label(s, '質問票', MX, 1.2, 6); table(s, [['No.', '質問', '答え方'], ...A.questions.slice(0, 10).map((q, i) => [`Q${i + 1}`, q.ja, { scale5: '5段階', yesno: 'はい／いいえ', choice: '選択肢' }[q.type] || q.type])], { x: MX, y: 1.5, w: 7.4, colW: [0.6, 5.2, 1.6], rowH: 0.45, size: 10 }); }
    if (A.respondents.length) { label(s, `回答者の属性（n=${A.n}）`, 8.4, 1.2, 4); table(s, [['区分', '人数'], ...A.respondents.slice(0, 8).map((x) => [x.label, `${x.n}名`])], { x: 8.4, y: 1.5, w: CW - 7.8, colW: [CW - 9.2, 1.4], rowH: 0.4, size: 10 }); }
    if (!A.questions.length && !A.respondents.length) empty(s, '聞き取り票', 1.3, 4.6); }
  { const s = ah('A5　店ごとの声');
    if (A.shops.length) table(s, [['売り場', '相手の役職', '度合い', '条件'], ...A.shops.slice(0, 10).map((x) => [x.venue, x.role || '—', x.interest, x.cond || '—'])], { x: MX, y: 1.3, w: CW, colW: [2.0, 2.4, 1.2, CW - 5.6], rowH: 0.48, size: 10 });
    else empty(s, '確認済みの打ち合わせの記録', 1.3, 4.6); }
  { const s = ah('A6　取り扱う条件のまとめ');
    if (A.conds.length) A.conds.forEach((c, i) => box(s, { x: MX + (i % 2) * 6.1, y: 1.3 + Math.floor(i / 2) * 2.1, w: 5.9, h: 1.9, title: c.label, body: c.items.slice(0, 5) }));
    else empty(s, '打ち合わせの条件', 1.3, 4.6); }
  { const s = ah('A7　営業資料の構成と元になる情報');
    table(s, [['営業資料のページ', '元になる情報'], ['エグゼクティブサマリー', '本報告のサマリー'], ['会社概要・商品の特長・使い方・規格・製造と品質', '企業様の会社と商品の情報（写真を含む）'], ['市場の機会・競合の商品との違い', '報告① 事前調査・報告③ 店頭の調査'], ['消費者の声・使う場面と評価', '報告③ 現地調査'], ['小売店の声', '報告④ 小売店との打ち合わせ'], ['お取引の進め方と条件・お問い合わせ', '報告③④と企業様の取引条件・窓口']], { x: MX, y: 1.3, w: CW, colW: [6.0, CW - 6.0], rowH: 0.5 }); }
  return pres;
}
