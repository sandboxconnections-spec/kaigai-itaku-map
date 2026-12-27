// EC の在庫の決まり（v40）。数え方・色分け・入力の確かめはここだけに書く（画面は ec_stock.js、DB は supabase/v40_ec_stock.sql）
export const MAX = 100000;
// 理由。sign：+1＝増えるだけ、-1＝減るだけ、0＝どちらも（DB の check と同じ）
export const KINDS = { 入荷: 1, 返品: 1, 販売: -1, '見本・贈り物': -1, '破損・廃棄': -1, 訂正: 0 };
export const FLOW = ['入荷', '返品', '販売', '見本・贈り物', '破損・廃棄'];   // 「入荷・出荷」で選べる理由
// 在庫の状態：off（数えない）／out（在庫切れ）／low（少ない）／ok
export const stateOf = (r) => (!r.managed ? 'off' : r.qty <= 0 ? 'out' : r.alert_on && r.qty <= r.alert_at ? 'low' : 'ok');
// 知らせる商品：数える・通知が入・決めた数以下（在庫切れも含む）
export const needsAlert = (r) => r.managed && r.alert_on && r.qty <= r.alert_at;
// 0以上の整数だけ（全角の数字も読む）。空・小数・マイナス・大きすぎる数は null
export function toQty(v) {
  const s = String(v ?? '').trim().replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
  if (!/^\d{1,6}$/.test(s)) return null;
  return +s <= MAX ? +s : null;
}
export const cleanBarcode = (v) => String(v ?? '').replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/\s/g, '');
export const barcodeOk = (v) => /^[0-9A-Za-z-]{0,48}$/.test(v);
// 合計。評価額は 卸値 × 在庫数。買い取りだけを自社の在庫とし、委託（預かり）は分ける。卸値の無い商品は足さずに数える
export function totals(rows, costOf, supplyOf) {
  const t = { items: 0, qty: 0, out: 0, low: 0, own: 0, held: 0, noCost: 0 };
  for (const r of rows) {
    if (!r.managed) continue;
    t.items++; t.qty += r.qty;
    const s = stateOf(r); if (s === 'out') t.out++; else if (s === 'low') t.low++;
    const c = costOf(r.product_id);
    if (c == null) { if (r.qty > 0) t.noCost++; } else if (supplyOf(r.product_id) === '買い取り') t.own += c * r.qty; else t.held += c * r.qty;
  }
  return t;
}
// さがす：名前・種類・品番・バーコード・会社。空白で区切ると、全部を含むもの
export function filterRows(rows, { q = '', cat = '', show = '' }, textOf, catOf) {
  const words = q.normalize('NFKC').toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((r) => {
    if (cat && catOf(r) !== cat) return false;
    const s = stateOf(r);
    if (show === 'off' ? s !== 'off' : show === 'low' ? !(s === 'low' || s === 'out') : show === 'out' ? s !== 'out' : s === 'off') return false;
    const t = textOf(r).normalize('NFKC').toLowerCase();
    return words.every((w) => t.includes(w));
  });
}
// 理由と増え減りが合わない行（入荷なのに減る、など）
export const wrongSign = (kind, changes) => changes.filter((c) => (KINDS[kind] > 0 && c.delta <= 0) || (KINDS[kind] < 0 && c.delta >= 0));
// 商品ごとの在庫の合計（数える行があるときだけ。無ければ null）
export function qtyOfProduct(rows, pid) {
  const own = rows.filter((r) => r.product_id === pid && r.managed);
  return own.length ? own.reduce((a, r) => a + r.qty, 0) : null;
}
