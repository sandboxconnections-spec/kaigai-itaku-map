// 現地の立替経費（v53・受付表 No.231・232）の決まり。社内ツールと学生アプリの両方から読む。計算だけの部品
// 試験：supabase/checks/expense_check.mjs。種類・通貨・状態は v53_expenses.sql と同じにする
export const KINDS = ['交通費', 'サンプルの購入', '聞き取りの謝礼', 'その他'];
export const CUR = { THB: 'バーツ', VND: 'ドン', INR: 'ルピー', JPY: '円', USD: 'ドル', MYR: 'リンギット', PHP: 'ペソ', IDR: 'ルピア' };
export const curOf = (country) => ({ タイ: 'THB', ベトナム: 'VND', インド: 'INR', マレーシア: 'MYR', フィリピン: 'PHP', インドネシア: 'IDR' }[country] || 'JPY');
const DECIDED = ['SBC', '企業'];
export const decided = (x) => DECIDED.includes(x.status);
/** 数える行か（撮り間違いの取り消しと、金額がまだの行、再提出を待っている行は数えない） */
export const counts = (x) => decided(x) || x.status === '確認待ち';
export const parseAmount = (t) => { const v = Number(String(t ?? '').replace(/[０-９．]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248)).replace(/[,，\s]/g, '')); return Number.isFinite(v) && v > 0 && v < 1e9 ? Math.round(v * 100) / 100 : null; };
export const rateOf = (rates, month, cur) => (cur === 'JPY' ? 1 : Number(rates.find((r) => r.month === month && r.currency === cur)?.rate_jpy) || null);
/** 円の額。確かめた分は、そのとき決めた額。まだの分は、その月の為替での目安。為替が無ければ null */
export function yenOf(x, rates) {
  if (x.yen != null) return Number(x.yen); if (x.amount == null) return null;
  const r = rateOf(rates, String(x.spent_on).slice(0, 7), x.currency); return r ? Math.round(Number(x.amount) * r) : null;
}
export const yen = (v) => (v == null ? '—' : `${Number(v).toLocaleString('ja-JP')}円`);
export const money = (x) => (x.amount == null ? '金額なし' : `${Number(x.amount).toLocaleString('ja-JP')} ${CUR[x.currency] || x.currency}`);
export const sumYen = (list, rates) => list.reduce((t, x) => t + (yenOf(x, rates) || 0), 0);
/** 為替が入っていない「月・通貨」の組（確かめる前の分だけ） */
export function missingRates(list, rates) {
  const s = new Map(); for (const x of list) if (x.status === '確認待ち' && x.amount != null && yenOf(x, rates) == null) s.set(`${String(x.spent_on).slice(0, 7)} ${x.currency}`, { month: String(x.spent_on).slice(0, 7), currency: x.currency });
  return [...s.values()].sort((a, b) => a.month.localeCompare(b.month));
}
/** 今までのまとめの数字 */
export function totals(list, rates) {
  const l = list.filter(counts), f = (p) => sumYen(l.filter(p), rates);
  return { n: l.length, students: new Set(l.map((x) => x.student_id)).size, from: l.map((x) => x.spent_on).sort()[0] || '', all: f(() => true), paid: f((x) => x.paid_on), due: f((x) => decided(x) && !x.paid_on), wait: f((x) => x.status === '確認待ち'),
    sbc: f((x) => x.status === 'SBC'), co: f((x) => x.status === '企業'), noRate: l.filter((x) => yenOf(x, rates) == null).length };
}
/** 分けて合計する。by：month・student・project・kind。月は新しい順、ほかは金額の多い順 */
export function groupBy(list, by, rates) {
  const key = { month: (x) => String(x.spent_on).slice(0, 7), student: (x) => x.student_id, project: (x) => x.project_id || '', kind: (x) => x.kind }[by]; const g = new Map();
  for (const x of list.filter(counts)) { const k = key(x); g.set(k, [...(g.get(k) || []), x]); }
  const rows = [...g].map(([k, rows]) => ({ k, rows, yen: sumYen(rows, rates), unpaid: sumYen(rows.filter((x) => !x.paid_on), rates) }));
  return rows.sort(by === 'month' ? (a, b) => b.k.localeCompare(a.k) : (a, b) => b.yen - a.yen || String(a.k).localeCompare(String(b.k)));
}
/** 同じレシートを2回送った疑い：同じ学生・同じ日・同じ金額・同じ通貨 */
export const twins = (x, list) => list.filter((y) => y.id !== x.id && counts(y) && y.student_id === x.student_id && y.spent_on === x.spent_on && Number(y.amount) === Number(x.amount) && y.currency === x.currency);
/** AI が読んだ金額を、学生が直したか */
export const edited = (x) => x.ai_read?.amount != null && (Number(x.ai_read.amount) !== Number(x.amount) || (x.ai_read.currency && x.ai_read.currency !== x.currency));
/** 原価に入れる種類（project_costs の種類に合わせる） */
export const costCat = (kind) => ({ 交通費: '現地の交通費', サンプルの購入: 'サンプル・送料', 聞き取りの謝礼: 'その他' }[kind] || 'その他');
/** SBC が持つ分を、「コストと成果」の費用の行にする（企業に請求する分は原価に入れない） */
export const asCosts = (list) => list.filter((x) => x.status === 'SBC' && x.project_id && x.yen != null).map((x) => ({ id: `exp:${x.id}`, project_id: x.project_id, category: costCat(x.kind), amount_yen: Number(x.yen), hours: null, spent_on: x.spent_on, note: `学生の立替：${x.kind}${x.note ? `（${x.note}）` : ''}`, auto: true }));
const ST = { 確認待ち: '確認待ち', SBC: 'SBCが持つ', 企業: '企業に請求' };
/** Excel で開ける表。先頭が記号の文字は、式として動かないようにする */
export function csvRows(list, rates, nameOf, companyOf) {
  const safe = (v) => (/^[=+\-@\t\r]/.test(String(v ?? '')) ? `'${v}` : v ?? '');
  return [['日付', '学生', '企業', '種類', '何に使ったか', '金額', '通貨', '円', 'だれが持つか', 'レシート', '支払った日'],
    ...list.filter(counts).sort((a, b) => a.spent_on.localeCompare(b.spent_on) || a.id.localeCompare(b.id)).map((x) => [x.spent_on, safe(nameOf(x.student_id)), safe(companyOf(x.project_id)), x.kind, safe(x.note), Number(x.amount), x.currency, yenOf(x, rates) ?? '', ST[x.status], x.photo_path ? 'あり' : `なし（${x.no_receipt_reason}）`, x.paid_on || ''])];
}
