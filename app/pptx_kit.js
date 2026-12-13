// PowerPoint の共通の部品（営業資料22枚の型から使う。報告書も、見直すときにこれへ寄せる）
// 見た目の決まり（12/13 の「図表が稚拙」をうけて）：
// - グラフは PowerPoint の中で直せるグラフ。題はグラフの外に「何の数字か＋母数（n=）」で置き、凡例は自分で描く
// - 色は「主の色」1つを中心に、比べる相手は薄い色、目立たせたいもの（自社・いちばん多い答え）だけ強い色
// - 線は細く少なく。表は頭の行だけ色を付け、数字は右に寄せ、◯△× は色を変える
// ブラウザ（pptxgenjs の bundle）と node の両方で動く

export const hex = (c) => String(c || '').replace('#', '').toUpperCase();
const rgb = (h) => [0, 2, 4].map((i) => parseInt(hex(h).slice(i, i + 2), 16));
const toHex = (a) => a.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
// a と b を t の割合で混ぜる（t=0 で a、1 で b）
export const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
// 明るさ（0〜1）
export const lum = (h) => { const [r, g, b] = rgb(h).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// 塗りの上の文字の色（白か黒）
export const onColor = (h) => (contrast(h, 'FFFFFF') >= 4.5 ? 'FFFFFF' : '231F20');
// 白の上で文字として読める色にする（薄すぎる色は暗くする）
export function readable(h, bg = 'FFFFFF') { let c = hex(h); for (let i = 0; i < 8 && contrast(c, bg) < 4.5; i++) c = mix(c, '000000', 0.18); return c; }

const OK_HEX = /^#?[0-9A-Fa-f]{6}$/;
// 企業の色（3つまで）から、資料の色を作る。ないときはまるごと海外事業部の青・黄・赤
export function palette(brand = []) {
  const b = (brand || []).filter((x) => OK_HEX.test(String(x || ''))).map(hex);
  const main = readable(b[0] || '004CA1');
  const mark = b[1] || 'FFF100';
  const hi = readable(b[2] || 'DE0816');
  return {
    main, mark, hi, text: '231F20', sub: '5F6368', line: 'D5DAE0', soft: mix(main, 'FFFFFF', 0.94), tint: mix(main, 'FFFFFF', 0.86),
    mute: mix(main, 'FFFFFF', 0.62), mute2: mix(main, 'FFFFFF', 0.78), gray: 'F3F4F6', onMain: onColor(main), onMark: onColor(mark), onHi: onColor(hi),
  };
}

// 写真のもとの縦横（PNG・JPEG の頭の部分から読む。分からなければ null）
export function imgSize(data) {
  const m = /^data:image\/(png|jpe?g);base64,(.*)$/s.exec(String(data || '')); if (!m) return null;
  let b; try { b = atob(m[2]); } catch { return null; }
  const u16 = (i) => (b.charCodeAt(i) << 8) | b.charCodeAt(i + 1);
  if (m[1] === 'png') { const w = u16(16) * 65536 + u16(18), h = u16(20) * 65536 + u16(22); return w && h ? { w, h } : null; }
  for (let i = 2; i + 9 < b.length && b.charCodeAt(i) === 0xff;) {
    const k = b.charCodeAt(i + 1);
    if (k >= 0xc0 && k <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(k)) { const h = u16(i + 5), w = u16(i + 7); return w && h ? { w, h } : null; }
    i += 2 + u16(i + 2);
  }
  return null;
}
// 写真を枠いっぱいに置く（はみ出す分は切る）。pptxgenjs は w・h を「もとの縦横」として計算するので、枠の大きさを渡すと写真が伸びる
export function coverOpts(data, x, y, w, h) { const z = imgSize(data); return z ? { data, x, y, w: z.w / z.h, h: 1, sizing: { type: 'cover', w, h } } : { data, x, y, w, h }; }
// ロゴを枠の中に収める（切らない・伸ばさない）。align：'left' | 'right'
export function containOpts(data, x, y, w, h, align = 'left') {
  const z = imgSize(data); if (!z) return { data, x, y, w, h };
  const k = Math.min(w / z.w, h / z.h); const iw = z.w * k, ih = z.h * k;
  return { data, x: align === 'right' ? x + w - iw : x, y: y + (h - ih) / 2, w: iw, h: ih };
}

export function makeKit(pres, { font, C, en = false }) {
  const FONT = font;
  // 英語の資料では、型の中の日本語の記号（（）・：）を半角にする
  const ascii = (t) => (en ? t.replace(/\s*（/g, ' (').replace(/）/g, ')').replace(/：/g, ': ').replace(/・/g, ', ').trimStart() : t);
  const cf = { catAxisLabelFontFace: FONT, valAxisLabelFontFace: FONT, dataLabelFontFace: FONT, legendFontFace: FONT, titleFontFace: FONT };
  // 文：配列なら1行ずつ。"**太字**" と "{{主の色}}" と "<<強い色>>" を使える
  function runs(str0, base) {
    const str = ascii(str0);
    const out = []; const re = /(\*\*[^*]+\*\*|\{\{[^}]+\}\}|<<[^>]+>>)/g; let last = 0, m;
    const push = (t, o) => { if (t) out.push({ text: t, options: { ...base, ...o } }); };
    while ((m = re.exec(str))) {
      push(str.slice(last, m.index), {});
      const t = m[0];
      if (t.startsWith('**')) push(t.slice(2, -2), { bold: true });
      else if (t.startsWith('{{')) push(t.slice(2, -2), { bold: true, color: C.main });
      else push(t.slice(2, -2), { bold: true, color: C.hi });
      last = m.index + t.length;
    }
    push(str.slice(last), {});
    return out;
  }
  function T(s, str, o) {
    const lines = (Array.isArray(str) ? str : [str]).map((x) => String(x ?? ''));
    const base = { fontFace: FONT, fontSize: o.size || 12, color: o.color || C.text, bold: !!o.bold };
    const arr = [];
    lines.forEach((ln, i) => {
      const r = runs(ln, base); if (!r.length) r.push({ text: ' ', options: { ...base } });
      if (o.bullet) r[0].options.bullet = { code: '25A0', indent: 13 };
      if (i < lines.length - 1) r[r.length - 1].options.breakLine = true;
      arr.push(...r);
    });
    s.addText(arr, { x: o.x, y: o.y, w: o.w, h: o.h, margin: o.margin ?? 0, valign: o.valign || 'top', align: o.align || 'left', isTextBox: true, paraSpaceAfter: o.gap ?? 3, lineSpacingMultiple: o.ls || 1.12, fill: o.fill ? { color: o.fill } : undefined, fit: o.fit === false ? undefined : 'shrink', objectName: o.name });
  }
  const rect = (s, x, y, w, h, fill, line) => s.addShape(pres.shapes.RECTANGLE, { x, y, w, h, fill: { color: fill }, line: { color: line || fill, width: line ? 0.75 : 0 } });
  // 枠：白地に細い線、上に主の色の帯（題があれば帯の下に）
  function card(s, o) {
    rect(s, o.x, o.y, o.w, o.h, o.fill || 'FFFFFF', o.border === false ? undefined : C.line);
    if (o.bar !== false) rect(s, o.x, o.y, o.w, 0.05, o.top || C.main);
    let y = o.y + 0.14;
    if (o.title) { T(s, o.title, { x: o.x + 0.16, y, w: o.w - 0.32, h: 0.32, size: o.titleSize || 13, bold: true, color: o.titleColor || C.text, valign: 'middle' }); y += 0.4; }
    if (o.body) T(s, o.body, { x: o.x + 0.16, y, w: o.w - 0.32, h: o.y + o.h - y - 0.1, size: o.size || 11.5, gap: 4, bullet: o.bullet, color: o.color });
  }
  // 大きな数字：数字・説明・（小さな注）
  function kpi(s, o) {
    rect(s, o.x, o.y, o.w, o.h, o.fill || 'FFFFFF', C.line);
    rect(s, o.x, o.y, 0.06, o.h, o.accent || C.main);
    T(s, o.value || '—', { x: o.x + 0.2, y: o.y + 0.1, w: o.w - 0.3, h: o.h * 0.52, size: o.size || 28, bold: true, color: o.color || C.main, valign: 'middle', align: o.align || 'left' });
    T(s, o.label || '', { x: o.x + 0.2, y: o.y + o.h * 0.58, w: o.w - 0.3, h: o.h * 0.36, size: 11, color: C.sub, align: o.align || 'left' });
  }
  // グラフの題（グラフの外に置く）：太字の題＋灰色の注（母数など）
  function chartHead(s, o) {
    T(s, [o.title], { x: o.x, y: o.y, w: o.w, h: 0.3, size: 12, bold: true, valign: 'middle' });
    if (o.note) T(s, o.note, { x: o.x, y: o.y + 0.3, w: o.w, h: 0.26, size: 9.5, color: C.sub, valign: 'middle' });
    s.addShape(pres.shapes.LINE, { x: o.x, y: o.y + (o.note ? 0.6 : 0.36), w: o.w, h: 0, line: { color: C.line, width: 0.75 } });
    return o.y + (o.note ? 0.7 : 0.46);
  }
  // 横棒・縦棒。colors は1本ずつの色（目立たせたいものだけ強い色）
  function bars(s, o) {
    const n = o.values.length; const max = o.max || Math.max(1, ...o.values) * 1.22;
    // 横棒は、項目が少ないときに棒が太くなりすぎないよう、高さを項目の数に合わせる
    const h = o.dir === 'col' ? o.h : Math.min(o.h, 0.62 * n + 0.45);
    const colors = o.colors || o.values.map((_, i) => (o.hiIndex === i ? C.hi : o.hiIndex != null ? C.mute : C.main));
    s.addChart(pres.charts.BAR, [{ name: o.name || '値', labels: o.labels, values: o.values }], {
      x: o.x, y: o.y, w: o.w, h, ...cf, barDir: o.dir || 'bar', ...(o.dir === 'col' ? {} : { catAxisOrientation: 'maxMin' }),
      chartColors: n > 1 ? colors : [colors[0]], barGapWidthPct: o.gap ?? 45,
      showValue: true, dataLabelPosition: 'outEnd', dataLabelFontSize: 11, dataLabelFontBold: true, dataLabelColor: C.text, dataLabelFormatCode: o.fmt || 'General',
      catAxisLabelFontSize: o.catSize || 11, catAxisLabelColor: C.text, catAxisLineShow: true, catAxisLineColor: C.line, catAxisMajorTickMark: 'none',
      valAxisHidden: true, valAxisMinVal: 0, valAxisMaxVal: max, valGridLine: { style: 'none' }, catGridLine: { style: 'none' }, showLegend: false, showTitle: false,
    });
  }
  // ドーナツ：真ん中に大きな数字、凡例は右に自分で描く（色・名前・人数・割合）
  function donut(s, o) {
    const cols = o.colors || [C.main, C.mute, C.mute2, 'C9CED6'];
    const total = o.values.reduce((a, b) => a + b, 0) || 1;
    const d = Math.min(o.w * 0.55, o.h);
    s.addChart(pres.charts.DOUGHNUT, [{ name: o.name || '人数', labels: o.labels, values: o.values }], { x: o.x, y: o.y + (o.h - d) / 2, w: d, h: d, ...cf, holeSize: 62, chartColors: cols.slice(0, o.values.length), showLegend: false, showValue: false, showPercent: false, showTitle: false, dataBorder: { pt: 1.5, color: 'FFFFFF' } });
    if (o.center) T(s, [o.center, o.centerLabel || ''], { x: o.x, y: o.y + o.h / 2 - 0.45, w: d, h: 0.9, size: 26, bold: true, color: C.main, align: 'center', valign: 'middle', gap: 0, ls: 1 });
    const lx = o.x + d + 0.25; const lw = o.w - d - 0.25;
    o.labels.forEach((lb, i) => {
      const y = o.y + (o.h - o.labels.length * 0.52) / 2 + i * 0.52;
      rect(s, lx, y + 0.1, 0.18, 0.18, cols[i % cols.length]);
      T(s, [lb, `${o.values[i]}${o.unit || ''}（${Math.round((o.values[i] / total) * 100)}%）`], { x: lx + 0.28, y, w: lw - 0.28, h: 0.5, size: 11, gap: 0, ls: 1.05 });
    });
  }
  // 表：頭の行は主の色の薄い地＋太字、行の間は細い線。align は列ごと（'l' | 'c' | 'r'）
  function table(s, rows, o) {
    const fs = o.size || 11;
    const markColor = (t) => (/^◯/.test(t) ? C.main : /^△/.test(t) ? 'B45309' : /^[×✕]/.test(t) ? '9CA3AF' : null);
    const data = rows.map((r, i) => r.map((c, j) => {
      const head = o.header !== false && i === 0; const str = String(c ?? '');
      const us = o.usCol != null && j === o.usCol;
      const mc = !head && o.marks ? markColor(str) : null;
      const al = (o.align || [])[j] || 'l';
      return { text: runs(str, { fontFace: FONT, fontSize: fs, color: head ? (us ? C.onMain : C.main) : mc || C.text, bold: head || (o.firstBold && j === 0) || (us && !head) || !!mc }),
        options: { fill: { color: head ? (us ? C.main : C.tint) : us ? C.soft : 'FFFFFF' }, valign: 'middle', align: al === 'c' ? 'center' : al === 'r' ? 'right' : 'left',
          border: [{ type: 'none' }, { type: 'none' }, { type: 'solid', pt: head ? 1.25 : 0.5, color: head ? C.main : C.line }, { type: 'none' }], margin: [3, 7, 3, 7] } };
    }));
    s.addTable(data, { x: o.x, y: o.y, w: o.w, colW: o.colW, rowH: o.rowH || 0.4, autoPage: false });
  }
  // 写真：data があれば埋め込み、なければ点線の枠（何の写真を入れるか）
  function photo(s, o) {
    if (o.data) s.addImage({ ...coverOpts(o.data, o.x, o.y, o.w, o.h), altText: o.alt || o.label || '' });
    else {
      s.addShape(pres.shapes.RECTANGLE, { x: o.x, y: o.y, w: o.w, h: o.h, fill: { color: C.gray }, line: { color: '9CA3AF', width: 0.75, dashType: 'dash' } });
      T(s, [o.empty || '写真', o.label || ''], { x: o.x + 0.08, y: o.y, w: o.w - 0.16, h: o.h, size: 10, color: C.sub, align: 'center', valign: 'middle', gap: 2 });
    }
  }
  // 材料がないページの枠
  function empty(s, need, o) {
    s.addShape(pres.shapes.RECTANGLE, { x: o.x, y: o.y, w: o.w, h: o.h, fill: { color: C.gray }, line: { color: '9CA3AF', width: 0.75, dashType: 'dash' } });
    T(s, [o.title || '材料がまだありません', need], { x: o.x, y: o.y, w: o.w, h: o.h, size: 13, color: C.sub, align: 'center', valign: 'middle', gap: 6 });
  }
  // 発言：左に強い色の縦線
  function quote(s, o) {
    rect(s, o.x, o.y, 0.06, o.h, o.bar || (C.mark === 'FFF100' ? 'E6D800' : C.mark));
    T(s, o.text, { x: o.x + 0.22, y: o.y, w: o.w - 0.22, h: o.h - (o.who ? 0.3 : 0), size: o.size || 13, bold: true, valign: 'middle' });
    if (o.who) T(s, o.who, { x: o.x + 0.22, y: o.y + o.h - 0.3, w: o.w - 0.22, h: 0.3, size: 10, color: C.sub, valign: 'middle' });
  }
  // 段の流れ（山形）
  function chevrons(s, steps, o) {
    const w = o.w / steps.length;
    steps.forEach((t, i) => {
      const fill = o.hiIndex === i ? C.hi : C.main;
      s.addShape(pres.shapes.CHEVRON, { x: o.x + i * w, y: o.y, w: w - 0.04, h: o.h, fill: { color: fill }, line: { color: 'FFFFFF', width: 0 } });
      T(s, o.numbered === false ? t : `${i + 1}. ${t}`, { x: o.x + i * w + 0.3, y: o.y, w: w - 0.64, h: o.h, size: o.size || 12, bold: true, color: onColor(fill), align: 'center', valign: 'middle' });
    });
  }
  return { FONT, cf, runs, T, rect, card, kpi, chartHead, bars, donut, table, photo, empty, quote, chevrons };
}
