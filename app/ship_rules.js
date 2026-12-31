// 送料の目安の決まり（v52）。料金の表・荷造りの見込み・大きさと重さの読み方は、ここだけに書く（画面は ec_ship.js）
// 料金は日本郵便の公式の新料金表（2027年2月1日から）：https://www.post.japanpost.jp/service/send/oversea/information/fee_revision_2027/charges.pdf（2026-12-31 に確認）
// 第1地帯＝中国・韓国・台湾、第2地帯＝ほかのアジア。料金が変わったら、ここの表と RATE_FROM・CHECKED を直す
export const RATE_FROM = '2027-02-01', CHECKED = '2026-12-31';
export const RATE_URL = 'https://www.post.japanpost.jp/service/send/oversea/information/fee_revision_2027/charges.pdf';
export const COUNTRY_URL = 'https://www.post.japanpost.jp/cgi-kokusai/index_ja.php';
// tax：国ごとの、送料のほかにかかるもの。確かめた国だけ書く
export const DEST = {
  TH: { name: 'タイ', zone: 2, tax: '2026年1月から、1バーツの物から関税と VAT 7% がかかる。関税の率は品物で違う。' },
  VN: { name: 'ベトナム', zone: 2 }, IN: { name: 'インド', zone: 2 }, SG: { name: 'シンガポール', zone: 2 }, MY: { name: 'マレーシア', zone: 2 },
  ID: { name: 'インドネシア', zone: 2 }, PH: { name: 'フィリピン', zone: 2, maxKg: 20 }, HK: { name: '香港', zone: 2 }, TW: { name: '台湾', zone: 1 },
};
const EMS = {
  1: [2850, 4300, 5550, 6800, 8050, 9600, 10700, 11800, 12900, 14000, 15650, 16800, 17950, 19100, 20250, 21400, 22550, 23700, 24850, 26000, 27150, 28300, 29450, 30600, 31750, 32900, 34050, 35200, 36350, 37500],
  2: [3800, 5450, 6900, 8350, 9800, 11550, 12850, 14150, 15450, 16750, 18600, 19950, 21300, 22650, 24000, 25350, 26700, 28050, 29400, 30750, 32100, 33450, 34800, 36150, 37500, 38850, 40200, 41550, 42900, 44250],
};
const AIR = {
  1: [2570, 3870, 5000, 6120, 7250, 8640, 9630, 10620, 11610, 12600, 14090, 15120, 16160, 17190, 18230, 19260, 20300, 21330, 22370, 23400],
  2: [3420, 4910, 6210, 7520, 8820, 10400, 11570, 12740, 13910, 15080, 16740, 17960, 19170, 20390, 21600, 22820, 24030, 25250, 26460, 27680],
};
const SEA = {
  1: [2050, 2650, 3250, 3850, 4450, 5050, 5650, 6250, 6850, 7450, 8050, 8650, 9250, 9850, 10450, 11050, 11650, 12250, 12850, 13450],
  2: [2400, 3150, 3900, 4650, 5400, 6150, 6900, 7650, 8400, 9150, 9800, 10450, 11100, 11750, 12400, 13050, 13700, 14350, 15000, 15650],
};
// 国際エアパケット：100g ごとに 150円（国際特定記録料 390円を含む）
const packet = (zone, g) => (zone === 1 ? 1010 : 1070) + (Math.ceil(g / 100) - 1) * 150;
const perKg = (t) => (zone, g) => t[zone][Math.ceil(g / 1000) - 1];
// 大きさ：箱の3辺（cm・長い順）で見る。小包と EMS の上限は国で違うので、低いほうの目安（長さ105cm・長さ＋胴回り200cm）で止める
const boxOk = ([a, b, c]) => a <= 105 && a + 2 * (b + c) <= 200;
export const SERVICES = [
  { key: 'packet', name: '国際エアパケット', memo: '航空便・追跡あり・郵便受けに届く（5〜21日ほど）', maxG: 2000, fits: ([a, b, c]) => a <= 60 && a + b + c <= 90, fee: packet },
  { key: 'ems', name: 'EMS', memo: '航空便・いちばん速い・追跡あり', maxG: 30000, fits: boxOk, fee: perKg(EMS) },
  { key: 'air', name: '国際小包（航空便）', memo: '航空便・EMS より安いが遅い', maxG: 20000, fits: boxOk, fee: perKg(AIR) },
  { key: 'sea', name: '国際小包（船便）', memo: '船で運ぶので、ほかより日数がかかる', maxG: 20000, fits: boxOk, fee: perKg(SEA) },
];

const half = (s) => String(s ?? '').normalize('NFKC').replace(/,(?=\d{3})/g, '');
/** 「幅36×奥行20×高さ2cm」「直径12cm・高さ5cm」→ 3辺（mm）。3つそろわなければ null（人が入れる） */
export function parseSize(text) {
  const s = half(text).toLowerCase().replace(/ミリ/g, 'mm').replace(/センチ/g, 'cm').replace(/[χх×✕✖*]/g, 'x').replace(/φ|ø/g, '直径');
  if (!s) return null;
  const all = [...s.matchAll(/(直径|径)?[^\d.]{0,6}?(\d+(?:\.\d+)?)\s*(mm|cm|m(?![a-wyz]))?/g)].map((m) => ({ dia: !!m[1], n: +m[2], u: m[3] || '' }));
  const unit = all.map((x) => x.u).filter(Boolean);
  if (!unit.length || !all.length) return null;
  const last = (i) => all[i].u || all.slice(i + 1).find((x) => x.u)?.u || unit[unit.length - 1];
  const mm = all.map((x, i) => ({ dia: x.dia, v: x.n * { mm: 1, cm: 10, m: 1000 }[last(i)] }));
  const d = mm.find((x) => x.dia); let out;
  if (d) { const h = mm.filter((x) => x !== d); if (h.length !== 1) return null; out = [d.v, d.v, h[0].v]; }
  else { if (mm.length !== 3) return null; out = mm.map((x) => x.v); }
  return out.every((v) => v > 0 && v <= 3000) ? out.map((v) => Math.round(v)) : null;
}
/** 「約1.2kg」「650グラム」→ g */
export function parseWeight(text) {
  const m = half(text).toLowerCase().replace(/キログラム|キロ/g, 'kg').replace(/グラム/g, 'g').match(/(\d+(?:\.\d+)?)\s*(kg|g)(?![a-z])/);
  if (!m) return null; const g = Math.round(+m[1] * (m[2] === 'kg' ? 1000 : 1)); return g > 0 && g <= 100000 ? g : null;
}
/** 「13,800円（税込）」→ { yen, tax }。掛け率は金額にしない */
export function parseYen(text) {
  const s = half(text); if (/掛|%|割/.test(s)) return null;
  const nums = [...s.matchAll(/(\d+(?:\.\d+)?)\s*(万)?/g)]; if (nums.length !== 1) return null;
  const v = Math.round(+nums[0][1] * (nums[0][2] ? 10000 : 1));
  return v >= 10 ? { yen: v, tax: /税込/.test(s) ? 'incl' : /税抜|税別/.test(s) ? 'excl' : '' } : null;
}

/** n個を1つの箱に入れるときの3辺（mm・長い順）。いちばん立方体に近い並べ方 */
export function gridOf(dims, n) {
  let best = null;
  for (let x = 1; x <= n; x++) for (let y = 1; y * x < n + x; y++) {
    const z = Math.ceil(n / (x * y)); const d = [dims[0] * x, dims[1] * y, dims[2] * z]; const s = d[0] + d[1] + d[2];
    if (!best || s < best.s) best = { s, d };
  }
  return best.d.sort((a, b) => b - a);
}
export const PAD_CM = 2;   // 緩衝材と箱の厚さ（片側）
export const packG = (g) => Math.max(100, Math.round(g * 0.2));   // 箱と緩衝材の重さの見込み：商品の2割・100g以上
/** 荷造りしたあとの大きさ（cm・切り上げ）と重さ（g） */
export function packed(spec, n, padCm = PAD_CM) {
  const box = gridOf(spec.dims, n).map((v) => Math.ceil(v / 10 + padCm * 2)); const g = spec.g * n;
  return { box, g: g + packG(g) };
}
/** 民間の宅配便の請求重量（kg・0.5きざみ）：箱の重さと、3辺（cm）÷5000 の大きいほう */
export const courierKg = ({ box, g }) => Math.ceil(Math.max(g / 1000, (box[0] * box[1] * box[2]) / 5000) * 2) / 2;

/** 送り方ごとの目安。n個を、入るだけ1箱に入れて箱を分ける */
export function quote(spec, dest, n = 1, padCm = PAD_CM) {
  const D = DEST[dest]; if (!D || !spec?.dims || !(spec.g > 0) || !(n >= 1)) return null;
  const rows = SERVICES.map((s) => {
    const maxG = Math.min(s.maxG, (D.maxKg || 99) * 1000);
    const ok = (k) => { const p = packed(spec, k, padCm); return p.g <= maxG && s.fits(p.box); };
    if (!ok(1)) { const p = packed(spec, 1, padCm); return { key: s.key, name: s.name, memo: s.memo, ng: p.g > maxG ? `重すぎる（${maxG / 1000}kgまで）` : '箱が大きすぎる' }; }
    let k = 1; while (k < n && ok(k + 1)) k++;
    const full = Math.floor(n / k), rest = n % k;
    const total = full * s.fee(D.zone, packed(spec, k, padCm).g) + (rest ? s.fee(D.zone, packed(spec, rest, padCm).g) : 0);
    return { key: s.key, name: s.name, memo: s.memo, total, boxes: full + (rest ? 1 : 0), perBox: k, each: Math.ceil(total / n) };
  });
  const can = rows.filter((r) => !r.ng); const fast = can.filter((r) => r.key !== 'sea');
  return { rows, pack: packed(spec, Math.min(n, Math.max(1, ...can.map((r) => r.perBox))), padCm), one: packed(spec, 1, padCm), cheapest: can.sort((a, b) => a.total - b.total)[0] || null, best: fast.sort((a, b) => a.total - b.total)[0] || null };
}
