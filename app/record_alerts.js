// 記録の「要確認」の印（受付表 No.195）：届いた記録のうち、書きまちがいや二重の記録かもしれないものを自動で見つける
// 印は「見てほしい所」を知らせるだけ。直す・差し戻すのは人が決める。人が「確認済み」にした記録には出さない
// quality.js は「足りないもの」、ここは「おかしいかもしれないもの」。計算だけの部品（画面も通信も持たない）。試験：supabase/checks/record_alerts_check.mjs
export const CUR = { タイ: 'THB', ベトナム: 'VND', インド: 'INR' };
// 店頭の値札として、ふつうは無い値段（その通貨で）。VND は千の位を落として書きやすい
export const RANGE = { THB: [1, 100000], VND: [1000, 100000000], INR: [1, 200000], JPY: [1, 1000000], USD: [0.05, 10000] };
export const FAR = 10, MIN_N = 5;   // ほかの値段の真ん中と、10倍以上ちがうとき。比べる相手が5件より少ないときは見ない
const norm = (s) => String(s ?? '').normalize('NFKC').replace(/[\s・、。,.\-－_（）()「」]/g, '').toLowerCase();
const num = (v) => (v == null || v === '' || !Number.isFinite(+v) ? null : +v);
const show = (v) => v.toLocaleString('ja-JP', { maximumFractionDigits: 2 });
export const median = (a) => { const v = [...a].sort((x, y) => x - y), m = Math.floor(v.length / 2); return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
// 値札の写真（field_observations）と調査の記録（research_records）を、同じ形にそろえる。日付は日本の日
const jst = (iso) => (iso ? new Date(Date.parse(iso) + 9 * 3600e3).toISOString().slice(0, 10) : '');
const fromObs = (o) => ({ id: o.id, pid: o.project_id, st: o.review_status || '未確認', shelf: true, store: o.store, product: o.product_name, price: num(o.price), cur: o.currency || '', country: o.country, day: jst(o.captured_at || o.created_at), at: o.created_at || o.captured_at || '', text: '' });
const fromRec = (r) => ({ id: r.id, pid: r.project_id, st: r.status || '未確認', shelf: r.kind === '店頭調査', kind: r.kind, store: r.place, product: r.product, price: num(r.price), cur: r.currency || '', country: r.country, day: r.recorded_on || jst(r.created_at), at: r.created_at || r.recorded_on || '', text: r.findings });

/** 印の一覧：Map（記録の id → [{ id, label, how }]）。印が無い記録は入らない。countryOf(pid) は調査の国 */
export function alertMap({ records = [], obs = [], countryOf = () => '', today }) {
  const out = new Map(); const rows = [...records.map(fromRec), ...obs.map(fromObs)].filter((x) => x.st !== '差し戻し').sort((a, b) => a.at.localeCompare(b.at));
  const by = new Map(); for (const x of rows) { if (!by.has(x.pid)) by.set(x.pid, []); by.get(x.pid).push(x); }
  for (const [pid, list] of by) {
    const same = new Map(), texts = new Map();
    for (const x of list) {
      const a = []; const add = (id, label, how) => a.push({ id, label, how });
      if (x.price != null) {
        const home = CUR[x.country || countryOf(pid)] || ''; const r = RANGE[x.cur];
        if (!x.cur) add('cur', '通貨がない', '値札の通貨を入れる（例：THB）');
        else if (home && x.cur !== home) add('cur', `通貨が${x.country || countryOf(pid)}とちがう（${x.cur}）`, '値札に書いてある通貨か、円などに直した値段かを確かめる');
        if (x.price <= 0) add('price', '値段が0になっている', '値札の値段を入れ直す');
        else if (r && (x.price < r[0] || x.price > r[1])) add('price', `値段の桁がおかしいかもしれない（${show(x.price)} ${x.cur}）`, x.cur === 'VND' && x.price < 1000 ? '「35」でなく「35,000」のように、千の位まで入れる' : '値札の数字と、小数点の位置を確かめる');
        else if (x.cur) { const v = list.filter((y) => y !== x && y.cur === x.cur && y.price > 0).map((y) => y.price); const m = v.length >= MIN_N ? median(v) : null;
          if (m && (x.price >= m * FAR || x.price <= m / FAR)) add('price', `ほかの商品と値段の桁がちがう（${show(x.price)}・真ん中は${show(m)}）`, '値札の数字と、小数点の位置を確かめる'); }
      }
      // 同じ日に、同じ店の同じ商品が2件（日がちがえば、値段の変化を見る記録なので印を付けない）
      if (x.shelf && norm(x.store) && norm(x.product)) { const k = [x.day, norm(x.store), norm(x.product)].join('|'); if (same.has(k)) add('dup', '同じ日・同じ店・同じ商品の記録がもう1件ある', '二重に送っていないか、どちらを残すかを確かめる'); else same.set(k, x.id); }
      const tx = norm(x.text); if (tx.length >= 15) { const k = `${x.kind}|${tx}`; if (texts.has(k)) add('dup', '同じ文の記録がもう1件ある', '二重に送っていないか、どちらを残すかを確かめる'); else texts.set(k, x.id); }
      if (today && x.day && x.day > today) add('day', `日付が先の日になっている（${x.day}）`, '調べた日を入れ直す');
      if (a.length && x.st !== '確認済み') out.set(x.id, a);
    }
  }
  return out;
}
/** 差し戻しの理由の下書きに足す文 */
export const alertNote = (a) => (a?.length ? `次を確かめてください。\n${a.map((x) => `・${x.label}：${x.how}`).join('\n')}` : '');
