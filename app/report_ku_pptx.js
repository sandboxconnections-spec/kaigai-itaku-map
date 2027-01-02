// 調査報告書（金沢大学の紺・本編10枚＋Appendix 9枚）を PowerPoint にする（受付表 No.247・段取り3／見直し No.257）
// 中身は report_ku.js の buildReport() が作る。ここは見た目だけ。ブラウザ（pptxgenjs の bundle）と node の両方で動く
// 決まり：金沢大学のロゴは使わない（紺の色だけ・12/13 決定）。グラフは PowerPoint の中で直せるグラフで出す。写真は埋め込み、URL は残さない
// 12/13 の見直し（No.257「図表が稚拙」「手法が見えない」）：
// - グラフと表は営業資料と同じ部品（pptx_kit.js）：題はグラフの外に「何の数字か＋母数」、目立たせたいものだけ強い色、表は頭の行だけ色
// - P4 を「仮説と調査の方法」にし、調べ方ごとに だれに・どこで・目標・実績・時期・確かめたこと を1つの表に
// - Appendix A8「数字の出し方」：割合・中央値・平均の出し方、除いた記録の数、回答が少ないときの読み方
import { makeKit, palette } from './pptx_kit.js';
import { PICKS, manText, mdJ } from './report_decide.js';
import { fit } from './news_stock.js';

const W = 13.333, MX = 0.6, CW = W - 2 * MX, FONT = 'Yu Gothic';
const RED = 'C00000';

export function renderReport(PptxGen, model, { draftMark = true, images = {} } = {}) {
  const C = palette(['#063F60', '#D9B44A', '#B42318']);
  const pres = new PptxGen();
  pres.layout = 'LAYOUT_WIDE';
  pres.theme = { headFontFace: FONT, bodyFontFace: FONT };
  pres.title = `${model.project.client} 海外調査報告書`;
  pres.company = 'SandBoxConnections'; pres.author = 'SandBoxConnections';
  const K = makeKit(pres, { font: FONT, C });
  const { T, rect, card, kpi, chartHead, bars, donut, table, quote, chevrons } = K;
  let page = 0;
  const draftTag = (s) => { if (draftMark) T(s, '下書き', { x: W - MX - 1.1, y: 0.3, w: 1.1, h: 0.3, size: 10, bold: true, color: RED, align: 'center', valign: 'middle', fill: 'FDECEC' }); };
  const foot = (s, src) => {
    if (src) T(s, src, { x: MX, y: 6.38, w: CW, h: 0.46, size: 9, color: C.sub, valign: 'bottom' });
    s.addShape(pres.shapes.LINE, { x: MX, y: 6.9, w: CW, h: 0, line: { color: C.line, width: 0.5 } });
    T(s, `金沢大学 2×2海外調査プログラム｜${model.project.client}`, { x: MX, y: 6.98, w: 9, h: 0.28, size: 9, color: C.sub, valign: 'middle' });
    T(s, String(page), { x: W - MX - 1, y: 6.98, w: 1, h: 0.28, size: 10, color: C.sub, align: 'right', valign: 'middle' });
    draftTag(s);
  };
  // 報告の段（報告①など）・題・結論の1文・■ の要点・（出所）。中身を置き始める高さを返す
  const head = (p, { lead = [], src = '', notes = '' } = {}) => {
    const s = pres.addSlide(); page += 1; s.background = { color: 'FFFFFF' };
    const m = p.name.match(/^(.*?)（(報告.)）$/);
    if (m) T(s, m[2], { x: MX, y: 0.3, w: 4, h: 0.26, size: 10.5, bold: true, color: C.main, valign: 'middle' });
    T(s, m ? m[1] : p.name, { x: MX, y: 0.56, w: 10, h: 0.46, size: 20, bold: true, color: C.main, valign: 'middle' });
    s.addShape(pres.shapes.LINE, { x: MX, y: 1.08, w: CW, h: 0, line: { color: C.main, width: 1.25 } });
    const conc = p.conclusion || '';
    T(s, conc || '（結論の1文がまだ）', { x: MX, y: 1.16, w: CW, h: 0.5, size: 16, bold: true, color: conc ? C.text : RED, valign: 'middle' });
    const pts = (p.points && p.points.length ? p.points : lead).slice(0, 2);
    if (pts.length) T(s, pts, { x: MX, y: 1.7, w: CW, h: 0.3 * pts.length, size: 12, bullet: true, color: C.sub, gap: 2 });
    foot(s, src);
    if (notes) s.addNotes(notes);
    s.y0 = pts.length ? 1.82 + 0.3 * pts.length : 1.85;
    return s;
  };
  const empty = (s, need, y, h) => K.empty(s, `必要なもの：${need}`, { x: MX, y, w: CW, h, title: '材料がまだありません' });
  const label = (s, t, x, y, w) => T(s, t, { x, y, w, h: 0.28, size: 11.5, bold: true, color: C.main, valign: 'middle' });
  const photo = (s, ph, x, y, w, h) => {
    K.photo(s, { x, y, w, h, data: ph && images[ph.path], empty: ph ? '写真（読み込めなかった）' : '写真', label: ph ? '' : '選んだ写真がない' });
    if (ph?.caption) T(s, ph.caption, { x, y: y + h + 0.04, w, h: 0.32, size: 9.5, color: C.sub });
  };
  // 聞き取り票の質問ごとの「グラフの種類」で描く（donut / column / bar / dist / none）
  const qchart = (s, kind, o) => {
    if (kind === 'none') return;
    if (kind === 'donut') { donut(s, { ...o, center: o.center, unit: '名' }); return; }
    bars(s, { ...o, dir: kind === 'bar' ? 'bar' : 'col', gap: kind === 'dist' ? 20 : 45, catSize: 10 });
  };
  const P = Object.fromEntries(model.pages.map((p) => [p.id, p]));
  const A = model.appendix;

  // P1 表紙
  { const s = pres.addSlide(); page += 1; s.background = { color: 'FFFFFF' };
    const p = P.P1;
    rect(s, 0, 0, 0.32, 7.5, C.main);
    T(s, '金沢大学 2×2海外調査プログラム｜調査結果のご報告', { x: 1.0, y: 1.0, w: 11, h: 0.36, size: 14, bold: true, color: C.main });
    T(s, [`${p.client} 様`, `${p.country}${p.city ? `（${p.city}）` : ''}における`, `「${p.product || '貴社の商品'}」の販売可能性の調査`], { x: 1.0, y: 1.6, w: 11.4, h: 2.1, size: 28, bold: true, gap: 4 });
    if (p.conclusion) { rect(s, 1.0, 3.95, 0.06, 0.6, C.mark); T(s, p.conclusion, { x: 1.25, y: 3.95, w: 11, h: 0.6, size: 16, bold: true, color: C.main, valign: 'middle' }); }
    T(s, [`最終報告｜${p.date.slice(0, 4)}年${Number(p.date.slice(5, 7))}月${Number(p.date.slice(8, 10))}日`, '発表：金沢大学 2×2海外調査プログラムの学生チーム', '事務局：まるごと海外事業部（合同会社SandBoxConnections）'], { x: 1.0, y: 4.95, w: 11, h: 1.1, size: 12, color: C.sub, gap: 4 });
    draftTag(s);
    s.addNotes('表紙。学生が企業様に発表する資料。各ページのノートに話す要点を書く。');
  }
  // 結論の1枚（No.151）：進める・条件つき・見送るのどれか → 理由3つ → 条件と次の一手。運営が選ぶまで出ない
  if (model.decision?.ok) {
    const d = model.decision; const s = head({ name: '結論（ご提案）', conclusion: d.pick.lead, points: [] }, { src: '（注）調査で分かったことからのご提案。最後に決めるのは貴社。数字の根拠は、このあとの各ページと Appendix', notes: '最初に結論を言う。理由は3つだけ。くわしい数字は次のページから。' });
    const y = s.y0; const pw = (CW - 0.4) / 3;
    PICKS.forEach((k, i) => { const on = k.id === d.pick.id; rect(s, MX + i * (pw + 0.2), y, pw, 0.72, on ? C.main : C.gray); T(s, on ? `✓ ${k.name}` : k.name, { x: MX + i * (pw + 0.2), y, w: pw, h: 0.72, size: on ? 20 : 14, bold: on, color: on ? C.onMain : C.sub, align: 'center', valign: 'middle' }); });
    label(s, 'そう考える理由', MX, y + 0.92, 6);
    const n = d.reasons.length, cw = (CW - 0.25 * (n - 1)) / n, yr = y + 1.26, hr = 1.45;
    d.reasons.forEach((r, i) => { const x = MX + i * (cw + 0.25); rect(s, x, yr, cw, hr, C.soft); T(s, String(i + 1), { x: x + 0.18, y: yr, w: 0.5, h: hr, size: 30, bold: true, color: C.main, valign: 'middle' }); T(s, r, { x: x + 0.75, y: yr, w: cw - 0.95, h: hr, size: 13.5, valign: 'middle' }); });
    const two = [d.cond && { t: d.pick.id === 'stop' ? '見直すときの条件' : '進めるための条件', b: d.cond, c: C.mark }, d.next && { t: '次の一手', b: d.next, c: C.hi }].filter(Boolean);
    const yb = yr + hr + 0.25, hb = 6.28 - yb, bw = (CW - 0.25 * (two.length - 1)) / (two.length || 1);
    two.forEach((k, i) => { const x = MX + i * (bw + 0.25); rect(s, x, yb, bw, hb, 'FFFFFF'); s.addShape(pres.shapes.RECTANGLE, { x, y: yb, w: bw, h: hb, fill: { type: 'none' }, line: { color: C.line, width: 0.75 } }); rect(s, x, yb, 0.07, hb, k.c); T(s, [`{{${k.t}}}`, k.b], { x: x + 0.28, y: yb, w: bw - 0.48, h: hb, size: 14, gap: 4, valign: 'middle' }); });
  }
  // P2 サマリー：5つの段の流れと、段ごとの数字1つ。下に結論と条件
  { const p = P.P2; const s = head(p, { lead: ['5つの段で確かめた結果を、段ごとの数字1つで示す（くわしくは各ページ）'], notes: '結論を1枚で。左から右へ読むと話がつながるようにする。' });
    const y = s.y0; const cw = (CW - 0.6) / 5;
    chevrons(s, p.stats.map((c) => c.label.replace(/^報告.\s*/, '')), { x: MX, y, w: CW, h: 0.5, size: 11.5 });
    p.stats.forEach((c, i) => {
      const x = MX + i * (cw + 0.15);
      kpi(s, { x, y: y + 0.68, w: cw, h: 1.55, value: c.big, label: c.small, size: 30, color: c.red && c.big !== '—' ? C.hi : C.main, accent: c.red && c.big !== '—' ? C.hi : C.main });
      T(s, c.label.match(/^報告./)?.[0] || '', { x: x + 0.2, y: y + 2.28, w: cw - 0.3, h: 0.26, size: 9.5, color: C.sub });
    });
    const yb = y + 2.7;
    rect(s, MX, yb, CW, 6.3 - yb, C.soft); rect(s, MX, yb, 0.07, 6.3 - yb, C.main);
    T(s, p.points.length ? p.points.map((x, i) => (i === 0 ? `**結論**　${x}` : `**条件**　${x}`)) : ['**結論**　（運営が書く）', '**条件**　（運営が書く）'], { x: MX + 0.3, y: yb, w: CW - 0.6, h: 6.3 - yb, size: 14, gap: 8, valign: 'middle', color: p.points.length ? C.text : RED });
  }
  // 調査の概要：何を決めるための調査か・どれだけ調べたか・どこまで言えるか（くわしい方法は P4）
  if (model.overview?.ok) {
    const o = model.overview; const s = head({ name: '調査の概要', conclusion: o.auto, points: [] }, { src: '（注）件数は、事務局が内容を確かめた記録だけを数えた。調べ方の詳細は「仮説と調査の方法」、数字の出し方は Appendix A8', notes: 'どれだけ調べたかと、分からないことを先に言う。分からないことは、次の調査や試し売りで確かめる。' });
    const y = s.y0; const lw = 4.9; const rx = MX + lw + 0.35; const rw = CW - lw - 0.35;
    table(s, o.rows, { x: MX, y, w: lw, colW: [1.15, lw - 1.15], rowH: [1.35, 0.6, 0.6, 0.75, 1.1], header: false, firstBold: true, size: 12 });
    const kw = (rw - 0.45) / 4;
    o.counts.forEach((k, i) => kpi(s, { x: rx + i * (kw + 0.15), y, w: kw, h: 1.25, value: k.big, label: k.label, size: 26 }));
    const yb = y + 1.5; const cw = (rw - 0.25) / 2; const h = 6.28 - yb;
    card(s, { x: rx, y: yb, w: cw, h, title: 'この調査で分かること', titleColor: C.main, body: o.can, bullet: true, size: 12 });
    card(s, { x: rx + cw + 0.25, y: yb, w: cw, h, top: C.mark, title: 'まだ分からないこと', body: o.cannot, bullet: true, size: 12 });
  }
  // P3 事前調査
  { const p = P.P3; const s = head(p, { src: p.src, notes: '報告①。表は5項目まで。仮説3案の比べは Appendix A2。' });
    const y = s.y0;
    if (!p.ok) empty(s, p.need, y, 6.3 - y);
    else {
      label(s, `事前調査の要点（確認済みの机上調査 ${p.n}件から）`, MX, y, 7.4);
      table(s, [['No.', '調べた結果'], ...p.facts.map((t, i) => [String(i + 1), t])], { x: MX, y: y + 0.36, w: 7.6, colW: [0.6, 7.0], rowH: 0.55, align: ['c', 'l'] });
      label(s, '仮説3案', 8.6, y, 4);
      const hs = p.hypotheses.length ? p.hypotheses : [{ text: '（仮説3案は「文を直す」で入れる）' }];
      hs.forEach((h, i) => card(s, { x: 8.6, y: y + 0.36 + i * 1.12, w: CW - 8.0, h: 1.0, top: h.chosen ? C.hi : C.line, title: `仮説${'ABC'[i]}${h.chosen ? '（選んだ仮説）' : ''}`, titleColor: h.chosen ? C.hi : C.sub, titleSize: 11.5, body: h.text, size: 11 }));
    }
  }
  // 最近の動き（v57）：運営が選んだ海外ニュースだけ。企業への影響は当社の見立てとして分ける
  if (model.news?.ok) {
    const m = model.news; const s = head({ name: '最近の動き（報告①）', conclusion: m.conclusion, points: [] }, { src: `（出所）${m.rows.map((r, i) => `${i + 1}：${r.src}`).join('　')}　（注）「貴社への影響」は当社の見立て。制度は変わることがあるため、取引の前に最新の内容を確かめる`, notes: '国の制度や市場の動きのうち、この商品に関わるものだけ。決まったことと、検討中のことを分けて話す。' });
    const y = s.y0, n = m.rows.length;
    table(s, [['', 'いつ', '何があったか', '貴社への影響（見立て）'], ...m.rows.map((r, i) => [String(i + 1), `${r.when}${r.stage === '決まったこと' ? '' : `\n（${r.stage}）`}`, `**${r.title}**\n${fit(r.body, n > 3 ? 90 : 130)}`, r.effect || '—'])], { x: MX, y, w: CW, colW: [0.45, 1.75, 5.9, CW - 8.1], rowH: [0.42, ...Array(n).fill(Math.min(1.15, (6.2 - y - 0.42) / n))], size: n > 3 ? 10.5 : 11.5, align: ['c', 'l', 'l', 'l'] });
  }
  // P4 仮説と調査の方法
  { const p = P.P4; const s = head(p, { src: '（注）目標は調査計画の件数。実績は確認済みの記録の件数（未確認・再提出の分は数えない）', notes: '報告②。決めた仮説と、それを確かめるために「だれに・何件・いつ・どう」調べたか。計画の表は Appendix A3、数字の出し方は A8。' });
    const y = s.y0;
    label(s, '確かめる仮説', MX, y, 4);
    rect(s, MX, y + 0.36, 3.1, 6.25 - y - 0.36, C.soft);
    quote(s, { x: MX + 0.15, y: y + 0.5, w: 2.8, h: 6.25 - y - 0.64, size: 14, text: p.hypothesis || '（仮説がまだ）', bar: C.main });
    const tx = MX + 3.4, tw = CW - 3.4;
    label(s, '調査の方法（調べ方ごと）', tx, y, 6);
    if (p.methods.length) {
      table(s, [['調べ方', 'だれに・どこで', '目標', '実績', '時期', '確かめたこと'], ...p.methods.map((m) => [m.how, m.who, m.goal ? String(m.goal) : '—', m.n, m.when, m.what])],
        { x: tx, y: y + 0.36, w: tw, colW: [1.55, 2.35, 0.6, 1.4, 1.15, tw - 7.05], rowH: 0.66, size: 10.5, firstBold: true, align: ['l', 'l', 'r', 'r', 'l', 'l'] });
      T(s, '記録は学生が現地で取り、事務局が1件ずつ内容を確かめたもの（確認済み）だけを使う。人の名前は記録しない。数字の出し方は Appendix A8。', { x: tx, y: 5.7, w: tw, h: 0.55, size: 10.5, color: C.text, valign: 'middle', fill: C.soft, margin: 6 });
    } else empty(s, '調査計画・確認済みの記録', y + 0.36, 3.0);
  }
  // P5 購入意向と価格
  { const p = P.P5; const s = head(p, { src: p.src, notes: '報告③。数字はグラフで。母数（n=）を必ず言う。回答が30名未満なら「傾向」として話す。' });
    const y = s.y0;
    if (!p.ok) empty(s, p.need, y, 6.3 - y);
    else {
      let x = MX;
      if (p.buy) {
        const w = p.price ? 5.4 : CW;
        const y1 = chartHead(s, { x, y, w, title: p.buy.q, note: `n=${p.buy.n}・人数${p.small ? '・参考値' : ''}` });
        qchart(s, p.buy.chart, { x, y: y1, w: Math.min(w, 5.4), h: 6.25 - y1, labels: ['はい（買いたい）', 'いいえ'], values: [p.buy.yes, p.buy.no], center: `${Math.round(p.buy.rate * 100)}%`, hiIndex: 0 });
        x += 5.9;
      }
      if (p.price) {
        const w = W - MX - x;
        const y1 = chartHead(s, { x, y, w, title: p.price.q, note: `n=${p.price.n}・人数・いちばん多い答えを紺で${p.small ? '・参考値' : ''}` });
        const mode = p.price.values.indexOf(Math.max(...p.price.values));
        qchart(s, p.price.chart === 'donut' ? 'column' : p.price.chart, { x, y: y1, w, h: 6.25 - y1, labels: p.price.labels, values: p.price.values, colors: p.price.values.map((_, i) => (i === mode ? C.main : C.mute)) });
      }
    }
  }
  // P6 使う場面と評価
  { const p = P.P6; const s = head(p, { src: p.src, notes: '報告③。いちばん低かった項目が、次の条件につながるように話す。' });
    const y = s.y0;
    if (!p.ok) empty(s, p.need, y, 6.3 - y);
    else {
      const both = p.scene && p.scales.length; const lw = both ? 5.9 : CW;
      if (p.scene) {
        const z = p.scene.labels.map((l, i) => [l, p.scene.values[i]]).sort((a, b) => b[1] - a[1]);
        const y1 = chartHead(s, { x: MX, y, w: lw, title: p.scene.q, note: `n=${p.scene.n}・複数回答・人数（多い順）` });
        bars(s, { x: MX, y: y1, w: lw, h: 6.25 - y1, labels: z.map((x) => x[0]), values: z.map((x) => x[1]), colors: z.map((_, i) => (i === 0 ? C.main : C.mute)) });
      }
      if (p.scales.length) {
        const x0 = both ? MX + 6.4 : MX; const w0 = both ? CW - 6.4 : CW;
        const y1 = chartHead(s, { x: x0, y, w: w0, title: '項目ごとの評価（5段階の平均）', note: `n=${Math.max(...p.scales.map((x) => x.n))}・5＝とてもよい${p.low ? '・いちばん低い項目を赤で' : ''}` });
        const lowI = p.low ? p.scales.findIndex((x) => x.label === p.low.label) : -1;
        // 項目が1つだけなら、棒でなく大きな数字で示す
        if (p.scales.length === 1) kpi(s, { x: x0, y: y1 + 0.1, w: Math.min(w0, 3.6), h: 1.5, value: `${p.scales[0].mean.toFixed(1)} / 5`, label: p.scales[0].label, size: 32 });
        else bars(s, { x: x0, y: y1, w: w0, h: (p.low ? 5.55 : 6.25) - y1, labels: p.scales.map((x) => x.label), values: p.scales.map((x) => x.mean), max: 5.6, fmt: '0.0', colors: p.scales.map((_, i) => (i === lowI ? C.hi : C.main)) });
        if (p.low) { s.addShape(pres.shapes.RECTANGLE, { x: x0, y: 5.7, w: w0, h: 0.55, fill: { color: 'FFFFFF' }, line: { color: C.hi, width: 1.25 } }); T(s, `いちばん低い：${p.low.label}（${p.low.mean}）→ 次の条件で手当てする`, { x: x0 + 0.1, y: 5.7, w: w0 - 0.2, h: 0.55, size: 11, bold: true, color: C.hi, align: 'center', valign: 'middle' }); }
      }
    }
  }
  // P7 仮説の検証
  { const p = P.P7; const s = head(p, { src: '（注）◯＝仮説どおり、△＝一部そのとおり、×＝仮説と違った。根拠は確認済みの記録', notes: '報告③。◯△× と根拠。声は年代・性別つきで。' });
    const y = s.y0;
    label(s, '仮説の要素ごとの結果', MX, y, 6);
    if (p.checks.length) table(s, [['要素', '結果', '根拠'], ...p.checks.map((x) => [x.item, x.mark, x.basis])], { x: MX, y: y + 0.36, w: 7.6, colW: [2.6, 0.9, 4.1], rowH: 0.62, marks: true, firstBold: true, align: ['l', 'c', 'l'] });
    else empty(s, p.need, y + 0.36, 3.0);
    if (p.quotes.length) { label(s, '聞き取りの声（要約）', 8.6, y, 4); p.quotes.forEach((q, i) => quote(s, { x: 8.6, y: y + 0.4 + i * 1.15, w: CW - 8.0, h: 1.0, size: 12, text: `「${q.text}」`, who: q.who })); }
  }
  // P8 店頭の競合商品
  { const p = P.P8; const s = head(p, { src: [p.src, '（注）価格は撮影日の店頭の表示価格。写真は人の顔が写っていない・店の了解があるものだけ'].join('　'), notes: '報告③。写真3枚と、競合の価格。' });
    const y = s.y0;
    if (!p.ok) empty(s, p.need, y, 6.3 - y);
    else {
      label(s, `店頭の様子（${p.stores}店）`, MX, y, 6);
      [0, 1, 2].forEach((i) => photo(s, p.photos[i], MX + i * 2.05, y + 0.36, 1.95, 2.0));
      if (p.prices.length) {
        const x = 6.9; const w = CW - 6.3;
        const y1 = chartHead(s, { x, y, w, title: `店頭の価格（${p.currency}）`, note: `${p.prices.length}商品${p.median != null ? `・中央値 ${p.median}${p.currency}（平均でなく中央値：A8）` : ''}` });
        const sorted = [...p.prices].sort((a, b) => a.value - b.value);
        bars(s, { x, y: y1, w, h: 6.25 - y1, labels: sorted.map((x2) => x2.label), values: sorted.map((x2) => x2.value), colors: sorted.map(() => C.main), catSize: 10 });
      }
    }
  }
  // P9 小売店の声
  { const p = P.P9; const s = head(p, { src: p.src, notes: '報告④。左に店ごとの度合い、右に条件。' });
    const y = s.y0;
    if (!p.ok) empty(s, p.need, y, 6.3 - y);
    else {
      label(s, `取り扱いたい度合い（打ち合わせ${p.shops.length}件）`, MX, y, 6.6);
      table(s, [['売り場（相手の役職）', '度合い', 'ひとこと'], ...p.shops.slice(0, 6).map((x) => [`${x.venue}${x.role ? `（${x.role}）` : ''}`, x.interest, x.word])], { x: MX, y: y + 0.36, w: 6.6, colW: [2.5, 0.9, 3.2], rowH: 0.55, align: ['l', 'c', 'l'], firstBold: true });
      label(s, '取り扱う条件（4つの観点）', 7.6, y, 5);
      p.conds.slice(0, 4).forEach((c, i) => card(s, { x: 7.6 + (i % 2) * 2.4, y: y + 0.36 + Math.floor(i / 2) * 1.4, w: 2.3, h: 1.28, title: c.label, titleSize: 11.5, titleColor: C.main, body: c.items.slice(0, 2), size: 10.5 }));
      if (p.quote) quote(s, { x: MX, y: 5.35, w: CW, h: 0.9, size: 14, text: `「${p.quote.text}」`, who: p.quote.who });
    }
  }
  // 取引先の候補：運営が選んだ会社だけ（自動で選んだまま企業に渡さない）
  if (model.buyers?.ok) {
    const b = model.buyers; const s = head({ name: '取引先の候補（報告④）', conclusion: b.conclusion || `${P.P1.country}の輸入・販売会社から、品目の合う${b.list.length}社を選んだ`, points: [] }, { src: `（出所）${[...new Set(b.list.map((x) => x.source))].slice(0, 2).join('／')}　（注）公開の一覧から選んだ候補で、取引を約束するものではない`, notes: '上から順に連絡する。会社が取引を約束したわけではないことを、はじめに伝える。' });
    const y = s.y0;
    table(s, [['順', '会社', '場所・業種', '関心の品目（上から順）', '選んだ理由'], ...b.list.map((x, i) => [String(i + 1), x.name, `${x.place}　${x.types}`, x.interests.join('、'), x.why])], { x: MX, y, w: CW, colW: [0.5, 2.75, 2.45, 3.1, CW - 8.8], rowH: b.list.length > 5 ? 0.46 : 0.52, size: 10.5, align: ['c', 'l', 'l', 'l', 'l'] });
    const yb = 5.1; if (b.prepare.length) {
      label(s, '連絡の前にそろえるもの（小売店が出した条件から）', MX, yb - 0.02, 8);
      const cw = (CW - 0.2 * (b.prepare.length - 1)) / b.prepare.length;
      b.prepare.forEach((c, i) => { const x = MX + i * (cw + 0.2); rect(s, x, yb + 0.34, cw, 0.82, C.soft); rect(s, x, yb + 0.34, 0.06, 0.82, C.main); T(s, [`{{${c.label}}}`, c.text], { x: x + 0.18, y: yb + 0.34, w: cw - 0.28, h: 0.82, size: 11, gap: 2, valign: 'middle' }); });
    }
  }
  // P10 次のステップ
  { const p = P.P10; const s = head(p, { src: p.ok ? '（注）費用は目安。発注の前に見積もりを取る。日程は、貴社と相手先の都合で変わる' : '', notes: '報告⑤。90日で何をするか（だれが・何を・いつまで・いくら）。' });
    const y = s.y0;
    if (!p.ok) empty(s, p.need, y, 6.3 - y);
    else { // 90日の計画（No.156）：30日ごとの3つの帯と、動きの表。費用は分かっているものだけ
      const pl = p.plan;
      chevrons(s, pl.phases.map((h) => `${h.name}（${mdJ(h.from)}〜${mdJ(h.to)}）`), { x: MX, y, w: CW, h: 0.5, size: 12, numbered: false });
      const n = pl.rows.length, yt = y + 0.68, yn = 5.86, rowH = Math.min(0.5, (yn - 0.12 - yt) / (n + 1)); let prev = '';
      table(s, [['時期', '何を', 'だれが', 'いつまで', '費用の目安'], ...pl.rows.map((r) => { const w = r.when === prev ? '' : r.when; prev = r.when; return [w, r.what, r.who || '—', r.due ? `${mdJ(r.due)}${r.late ? '（すぐに）' : ''}` : '決める', r.cost != null ? manText(r.cost) : '見積もり']; })], { x: MX, y: yt, w: CW, colW: [1.5, CW - 7.4, 2.5, 1.7, 1.7], rowH, size: n > 7 ? 10.5 : 11.5, firstBold: true, align: ['l', 'l', 'l', 'l', 'r'] });
      rect(s, MX, yn, CW, 0.46, C.soft); rect(s, MX, yn, 0.07, 0.46, C.mark);
      T(s, `**費用の目安の合計**　${pl.total ? `${manText(pl.total)}（税別）` : 'まだ出していない'}${pl.open ? `　／　見積もりを取るもの ${pl.open}件` : ''}${p.more ? `　／　このほかの動き ${p.more}件` : ''}`, { x: MX + 0.3, y: yn, w: CW - 0.5, h: 0.46, size: 12, valign: 'middle' });
    }
  }
  // Appendix の扉
  { const s = pres.addSlide(); page += 1; s.background = { color: 'FFFFFF' };
    rect(s, 0, 0, 4.6, 7.5, C.main);
    T(s, 'Appendix', { x: 0.6, y: 2.6, w: 3.6, h: 0.9, size: 34, bold: true, color: C.onMain });
    T(s, '本編の数字の元になった表', { x: 0.6, y: 3.5, w: 3.6, h: 0.5, size: 14, color: C.onMain });
    T(s, ['A1　調査の全体の日程', 'A2　仮説3案の比べ', 'A3　調査計画', 'A4　質問票と回答者', 'A5　店ごとの声', 'A6　取り扱う条件のまとめ', 'A7　営業資料の構成と元になる情報', 'A8　数字の出し方（分析の方法）', ...(model.evidence?.ok ? ['A9　証拠の一覧（写真・声・出典）'] : [])], { x: 5.4, y: 1.3, w: 7.3, h: 5.0, size: 16, gap: 12, valign: 'middle' });
    draftTag(s);
    T(s, String(page), { x: W - MX - 1, y: 6.98, w: 1, h: 0.28, size: 10, color: C.sub, align: 'right', valign: 'middle' });
  }
  const ah = (name) => {
    const s = pres.addSlide(); page += 1; s.background = { color: 'FFFFFF' };
    T(s, 'Appendix', { x: MX, y: 0.3, w: 4, h: 0.26, size: 10.5, bold: true, color: C.main, valign: 'middle' });
    T(s, name, { x: MX, y: 0.56, w: 10, h: 0.46, size: 20, bold: true, color: C.main, valign: 'middle' });
    s.addShape(pres.shapes.LINE, { x: MX, y: 1.08, w: CW, h: 0, line: { color: C.main, width: 1.25 } });
    foot(s); return s;
  };
  { const s = ah('A1　調査の全体の日程');
    const st = [['報告①', '国内での事前調査', '市場・競合・規制・販路を調べ、仮説を3案'], ['報告②', '仮説の決定・調査計画', '仮説を1つに決め、だれに何件調べるかを決める'], ['報告③', '現地調査', '聞き取り・試食と、店頭の競合商品の調査'], ['報告④', '小売店との打ち合わせ', 'どんな条件なら取り扱うかを聞く'], ['報告⑤', '営業資料の作成', '海外の取引先に出す営業資料をつくる']];
    chevrons(s, st.map((r) => r[0]), { x: MX, y: 1.5, w: CW, h: 0.55, size: 13, numbered: false });
    const cw = (CW - 0.6) / 5;
    st.forEach((r, i) => card(s, { x: MX + i * (cw + 0.15), y: 2.25, w: cw, h: 2.2, title: r[1], titleSize: 12.5, body: r[2], size: 11.5 }));
  }
  { const s = ah('A2　仮説3案の比べ');
    if (A.hypotheses.length) table(s, [['', '仮説', '選んだ仮説'], ...A.hypotheses.map((h, i) => [`仮説${'ABC'[i]}`, h.text, h.chosen ? '◯ 選んだ' : ''])], { x: MX, y: 1.4, w: CW, colW: [1.4, CW - 3.0, 1.6], rowH: 0.7, firstBold: true, marks: true, align: ['l', 'l', 'c'] });
    else empty(s, '仮説3案（「文を直す」で入れる）', 1.4, 4.6); }
  { const s = ah('A3　調査計画');
    if (A.plan.length) table(s, [['調べ方', '相手', '調べること', '目標（件）'], ...A.plan.slice(0, 10).map((x) => [x.kind, x.target || '—', x.topic, String(x.goal)])], { x: MX, y: 1.4, w: CW, colW: [1.8, 2.2, CW - 5.4, 1.4], rowH: 0.46, size: 10.5, align: ['l', 'l', 'l', 'r'] });
    else empty(s, '調査計画', 1.4, 4.6); }
  { const s = ah('A4　質問票と回答者');
    if (A.questions.length) { label(s, '質問票', MX, 1.35, 6); table(s, [['No.', '質問', '答え方'], ...A.questions.slice(0, 10).map((q, i) => [`Q${i + 1}`, q.ja, { scale5: '5段階', yesno: 'はい／いいえ', choice: '選択肢' }[q.type] || q.type])], { x: MX, y: 1.7, w: 7.6, colW: [0.6, 5.3, 1.7], rowH: 0.46, size: 10.5, align: ['c', 'l', 'l'] }); }
    if (A.respondents.length) {
      const y1 = chartHead(s, { x: 8.6, y: 1.35, w: CW - 8.0, title: '回答者の属性（年代・性別）', note: `n=${A.n}・人数` });
      bars(s, { x: 8.6, y: y1, w: CW - 8.0, h: 6.2 - y1, labels: A.respondents.slice(0, 8).map((x) => x.label), values: A.respondents.slice(0, 8).map((x) => x.n), colors: A.respondents.slice(0, 8).map(() => C.main) });
    }
    if (!A.questions.length && !A.respondents.length) empty(s, '聞き取り票', 1.4, 4.6); }
  { const s = ah('A5　店ごとの声');
    if (A.shops.length) table(s, [['売り場', '相手の役職', '度合い', '条件'], ...A.shops.slice(0, 10).map((x) => [x.venue, x.role || '—', x.interest, x.cond || '—'])], { x: MX, y: 1.4, w: CW, colW: [2.0, 2.4, 1.2, CW - 5.6], rowH: 0.5, size: 10.5, align: ['l', 'l', 'c', 'l'], firstBold: true });
    else empty(s, '確認済みの打ち合わせの記録', 1.4, 4.6); }
  { const s = ah('A6　取り扱う条件のまとめ');
    if (A.conds.length) A.conds.forEach((c, i) => card(s, { x: MX + (i % 2) * 6.15, y: 1.4 + Math.floor(i / 2) * 2.4, w: 5.95, h: 2.2, title: c.label, titleColor: C.main, body: c.items.slice(0, 5), bullet: true }));
    else empty(s, '打ち合わせの条件', 1.4, 4.6); }
  { const s = ah('A7　営業資料の構成と元になる情報');
    table(s, [['営業資料のページ', '元になる情報'], ['エグゼクティブサマリー', '本報告のサマリー'], ['会社概要・商品の特長・使い方・規格・製造と品質', '企業様の会社と商品の情報（写真を含む）'], ['市場の機会・競合の商品との違い', '報告① 事前調査・報告③ 店頭の調査'], ['調査の方法・消費者の声・使う場面と評価', '報告②③ 調査の方法と現地調査'], ['小売店の声・打ち合わせの記録', '報告④ 小売店との打ち合わせ'], ['お取引の進め方と条件・お問い合わせ', '報告③④と企業様の取引条件・窓口']], { x: MX, y: 1.4, w: CW, colW: [6.0, CW - 6.0], rowH: 0.55, firstBold: true }); }
  { const s = ah('A8　数字の出し方（分析の方法）');
    table(s, [['数字', '出し方', '読むときの注意'], ...A.analysis], { x: MX, y: 1.4, w: CW, colW: [2.2, 5.4, CW - 7.6], rowH: 0.5, size: 10.5, firstBold: true });
    const ex = A.excluded || { records: 0, obs: 0 };
    const yb = 1.4 + 0.5 * (A.analysis.length + 1) + 0.3;
    const note = [
      `**使った記録**　確認済みの記録だけ。未確認・再提出の記録 ${ex.records}件、値札 ${ex.obs}件は数えていない`,
      `**回答の数**　聞き取り票の回答は ${A.n}名。${A.n && A.n < A.smallN ? `${A.smallN}名に届かないため、割合と平均は「傾向」をみる参考値として読む（市場全体を代表する数字ではない）` : '割合と平均は、この回答者の中での数字'}`,
      `**だれに聞いたか**　${A.respondents.length ? A.respondents.slice(0, 4).map((x) => `${x.label} ${x.n}名`).join('・') : '（属性の記録なし）'}。調べた店・街に偏りがあるため、ほかの地域にはそのまま当てはめない`,
    ];
    rect(s, MX, yb, CW, 6.3 - yb, C.soft); rect(s, MX, yb, 0.07, 6.3 - yb, C.main);
    T(s, note, { x: MX + 0.3, y: yb + 0.1, w: CW - 0.6, h: 6.3 - yb - 0.2, size: 11.5, gap: 8, valign: 'middle' });
  }
  if (model.evidence?.ok) { const s = ah('A9　証拠の一覧（写真・声・出典）'); const e = model.evidence;
    label(s, `現地の写真（${e.photos.length}枚）`, MX, 1.25, 5);
    if (e.photos.length) e.photos.forEach((p, i) => photo(s, p, MX + (i % 3) * 1.85, 1.6 + Math.floor(i / 3) * 1.85, 1.75, 1.4));
    else empty(s, '顔が写っておらず、店の了解がある写真', 1.6, 3.4);
    const x = MX + 5.85, w = CW - 5.85;
    label(s, `聞き取りの声（${e.voicesAll}件${e.voicesAll > e.voices.length ? `のうち${e.voices.length}件` : ''}）`, x, 1.25, w);
    if (e.voices.length) table(s, [['だれ', '声（要約）', '時期'], ...e.voices.map((v) => [v.who, `「${v.text}」`, v.on])], { x, y: 1.55, w, colW: [1.7, w - 2.6, 0.9], rowH: [0.34, ...e.voices.map(() => 0.42)], size: 10 });
    const ys = 1.55 + 0.34 + 0.42 * e.voices.length + 0.18;
    label(s, `資料の出典（${e.sourcesAll}件${e.sourcesAll > e.sources.length ? `のうち${e.sources.length}件` : ''}）`, x, ys, w);
    if (e.sources.length) table(s, [['調べたこと', '出典', '時期'], ...e.sources.map((v) => [v.text, v.host || '（出典の記録なし）', v.on])], { x, y: ys + 0.3, w, colW: [w - 2.9, 2.0, 0.9], rowH: [0.34, ...e.sources.map(() => 0.42)], size: 10 });
    rect(s, MX, 5.98, CW, 0.84, C.soft); rect(s, MX, 5.98, 0.07, 0.84, C.mark);
    T(s, e.note, { x: MX + 0.3, y: 5.98, w: CW - 0.5, h: 0.84, size: 10.5, bullet: true, gap: 1, valign: 'middle' });
  }
  return pres;
}
