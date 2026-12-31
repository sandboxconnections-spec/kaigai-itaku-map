// 値段の逆算（受付表 No.153）：現地の店頭価格から、小売・輸入業者の取り分、VAT、関税、輸送費を引いて、日本から出すときの値段（出し値）を出す
// 計算だけの部品（試験：supabase/checks/price_back_check.mjs）。割合の決まった値は持たない＝国・品目で大きく違うので、調べた値を人が入れる
import { esc } from './worldmap.js';
export const FIELDS = [
  ['shelf', '店頭価格（現地の通貨・税込）', '例 250'], ['rate', '1単位の円（為替）', '例 タイバーツなら 4.6'], ['vat', '現地の VAT（%）', 'タイは 7'],
  ['retail', '小売店の取り分（店頭価格・税抜の%）', '小売店に聞いた値'], ['importer', '輸入業者・卸の取り分（小売への卸値の%）', '輸入業者に聞いた値'], ['duty', '関税（%）', '品目の税率を調べる'], ['freight', '輸送・保険・通関（1個あたり・円）', 'EC の「送料の目安」も使える'],
];
/** 店頭価格 → 出し値。段ごとの金額（円）も返す。足りない欄があれば null */
export function backPrice(v) {
  const n = Object.fromEntries(FIELDS.map(([k]) => [k, v[k] === '' || v[k] == null ? NaN : Number(String(v[k]).normalize('NFKC').replace(/,/g, ''))]));
  if (Object.values(n).some((x) => !Number.isFinite(x) || x < 0) || n.shelf <= 0 || n.rate <= 0 || n.retail >= 100 || n.importer >= 100) return null;
  const shelf = n.shelf * n.rate, net = shelf / (1 + n.vat / 100), toShop = net * (1 - n.retail / 100), landed = toShop * (1 - n.importer / 100);
  const cif = landed / (1 + n.duty / 100), out = cif - n.freight;   // 関税は、輸送費と保険をふくむ値段（CIF）にかかる
  return { rows: [['店頭価格', shelf], ['現地の VAT', net - shelf], ['小売店の取り分', toShop - net], ['輸入業者・卸の取り分', landed - toShop], ['関税', cif - landed], ['輸送・保険・通関', -n.freight]].map(([t, y]) => [t, Math.round(y)]), out: Math.round(out), times: out > 0 ? Math.round((shelf / out) * 10) / 10 : null };
}
const yen = (v) => `${v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('ja-JP')}円`;
export const resultHtml = (r) => (!r ? '<p class="note">7つの欄を入れると、出し値が出る。</p>'
  : `<table class="intab pbT"><tbody>${r.rows.map(([t, y]) => `<tr><th scope="row">${esc(t)}</th><td>${yen(y)}</td></tr>`).join('')}<tr class="pbOut"><th scope="row">日本から出す値段（出し値）</th><td>${yen(r.out)}</td></tr></tbody></table>
    <p class="note${r.out <= 0 ? ' warn' : ''}">${r.out <= 0 ? 'この店頭価格では、出し値が残らない。店頭価格を上げるか、まとめて送って輸送費を下げる。' : `店頭価格は、出し値の約${r.times}倍。企業の卸値がこれより安ければ、この店頭価格で並べられる見込みがある。`}</p>`);
export const boxHtml = () => `<details class="pback" id="pbBox"><summary>いくらで出せばよいか（店頭価格からの逆算）</summary>
  <p class="note">店頭調査の価格から、日本から出すときの値段の目安を出す。取り分と関税は国・品目で違うので、調べた値を入れる。保存はしない。</p>
  <div class="ecGrid">${FIELDS.map(([k, t, ph]) => `<div><label class="f" for="pb_${k}">${esc(t)}</label><input id="pb_${k}" data-pb="${k}" inputmode="decimal" placeholder="${esc(ph)}"></div>`).join('')}</div><div id="pbOut" aria-live="polite">${resultHtml(null)}</div></details>`;
export function wireBox(root) {
  const box = root.querySelector('#pbBox'); if (!box) return;
  box.addEventListener('input', () => { box.querySelector('#pbOut').innerHTML = resultHtml(backPrice(Object.fromEntries([...box.querySelectorAll('[data-pb]')].map((i) => [i.dataset.pb, i.value])))); });
}
