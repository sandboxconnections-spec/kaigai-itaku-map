// インテリジェンス（年間契約。参加企業は無料・2027-01-01 決定）の計算だけを置く。画面ごとに計算を書かない
//   納品の予定：メニューの中身から1年分を作る（年n回は1年をn等分した区切りの前日・m か月ごとは m か月ごとの前日）
//   有事対応：上限は「月ごと」（その月の時間）か「年間」（上限×12 を1年でまとめて使う）。契約ごとに切り替える
//   実費：別に請求する。請求した日が無いものを「未請求」として合計する
//   概況報告の下書きは overview_report.js
// 日付はすべて 'YYYY-MM-DD'（日本時間の日付）で扱う

export const KINDS = ['アドバイス', '報告', 'ヒアリング', '講演会', '視察ミッション', 'その他'];
export const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const d0 = (iso) => new Date(iso + 'T00:00:00Z');
const iso = (d) => d.toISOString().slice(0, 10);
export const addDays = (s, n) => iso(new Date(d0(s).getTime() + n * 864e5));
// 月を足す（月末をこえるときは、その月の末日にそろえる：1月31日 + 1か月 = 2月28日）
export function addMonths(s, n) {
  const d = d0(s); const day = d.getUTCDate();
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(day, last)); return iso(t);
}
export const oneYear = (from) => addDays(addMonths(from, 12), -1);
export const yen = (v) => (v == null || v === '' ? '見積もり' : `${Number(v).toLocaleString('ja-JP')}円`);
export const ym = (s) => String(s || '').slice(0, 7);

// 年額に直す（税別）。見積もりは null
export function annualYen(menu) {
  if (!menu || menu.price_yen == null) return null;
  if (menu.unit === '月額') return menu.price_yen * (menu.min_months || 12);
  return menu.price_yen;
}

// 含まれるものを言葉に（「年2回」「3か月ごと（年4回）」）
export function itemTimes(it) {
  if (it.every_months) return `${it.every_months}か月ごと（年${Math.floor(12 / it.every_months)}回）`;
  if (it.per_year) return `年${it.per_year}回`;
  return '';
}

// 納品の予定（1年分）。返すのは保存する形 {kind,label,due_on,cost_yen}
export function schedule(contract, menu) {
  const start = contract.starts_on; const end = oneYear(start); const out = [];
  for (const it of menu?.items || []) {
    const kind = KINDS.includes(it.kind) ? it.kind : 'その他';
    if (it.every_months > 0) {
      const n = Math.floor(12 / it.every_months);
      for (let k = 1; k <= n; k++) out.push({ kind, label: `${it.label}（${k}/${n}）`, due_on: addDays(addMonths(start, k * it.every_months), -1), cost_yen: it.cost_yen ?? null });
    } else if (it.per_year > 0) {
      const n = it.per_year;
      for (let k = 1; k <= n; k++) out.push({ kind, label: n > 1 ? `${it.label}（${k}/${n}）` : it.label, due_on: addDays(addMonths(start, Math.round((12 * k) / n)), -1), cost_yen: it.cost_yen ?? null });
    }
  }
  return out.map((x) => ({ ...x, due_on: x.due_on > end ? end : x.due_on })).sort((a, b) => a.due_on.localeCompare(b.due_on) || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
}

// 納品の進み具合
export function progress(dels, on = today()) {
  const done = dels.filter((d) => d.done_on).length;
  const late = dels.filter((d) => !d.done_on && d.due_on < on);
  const soon = dels.filter((d) => !d.done_on && d.due_on >= on && d.due_on <= addDays(on, 30));
  const next = dels.filter((d) => !d.done_on).sort((a, b) => a.due_on.localeCompare(b.due_on))[0] || null;
  return { total: dels.length, done, late, soon, next, rate: dels.length ? done / dels.length : 0 };
}

// 有事対応の時間（その日を含む月 or 契約の1年）
export function crisisUsage(contract, logs, on = today()) {
  const mine = logs.filter((l) => l.contract_id === contract.id);
  const capM = Number(contract.crisis_cap_hours || 0);
  const yearly = contract.crisis_cap_mode === '年間';
  const cap = yearly ? capM * 12 : capM;
  const inScope = yearly ? mine : mine.filter((l) => ym(l.worked_on) === ym(on));
  const used = Math.round(inScope.reduce((t, l) => t + Number(l.hours || 0), 0) * 10) / 10;
  const months = monthsOf(contract).map((m) => {
    const ls = mine.filter((l) => ym(l.worked_on) === m);
    return { ym: m, hours: Math.round(ls.reduce((t, l) => t + Number(l.hours || 0), 0) * 10) / 10, expense: ls.reduce((t, l) => t + Number(l.expense_yen || 0), 0) };
  });
  return { mode: yearly ? '年間' : '月ごと', cap, used, left: Math.round((cap - used) * 10) / 10, over: cap > 0 ? used > cap : used > 0, rate: cap > 0 ? used / cap : (used > 0 ? 1 : 0), months, capMonth: capM };
}
export function monthsOf(contract) {
  const out = []; let m = ym(contract.starts_on); const last = ym(contract.ends_on || oneYear(contract.starts_on));
  while (m <= last && out.length < 13) { out.push(m); m = ym(addMonths(m + '-01', 1)); }
  return out;
}

// 実費（別に請求）
export function expenses(logs) {
  const withExp = logs.filter((l) => Number(l.expense_yen) > 0);
  const unbilled = withExp.filter((l) => !l.billed_on);
  return { total: withExp.reduce((t, l) => t + Number(l.expense_yen), 0), unbilled: unbilled.reduce((t, l) => t + Number(l.expense_yen), 0), unbilledRows: unbilled };
}

// 請求に使う CSV（実費）
export function expenseCsv(rows, companyOf) {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['企業', '日', '時間', '中身', '実費（税別・円）', '実費のメモ', '請求した日'];
  return '﻿' + [head, ...rows.map((l) => [companyOf(l.contract_id), l.worked_on, l.hours, l.what, l.expense_yen, l.expense_note, l.billed_on || ''])].map((r) => r.map(q).join(',')).join('\r\n');
}

/** 契約の年額（税別）。yearly_yen が無いのは、前の月額の契約 */
export const yearlyOf = (c) => (c?.yearly_yen ?? Number(c?.monthly_yen || 0) * 12);
// 契約の売上（税別）：契約中の数・無料（参加企業）の数・1年分
export function revenue(contracts) {
  const act = contracts.filter((c) => c.status === '契約中');
  return { count: act.length, free: act.filter((c) => !yearlyOf(c)).length, yearly: act.reduce((t, c) => t + Number(yearlyOf(c)), 0) };
}

// 概況報告の期間（報告の予定から：前の報告の翌日〜この報告の期限。最初は契約の開始日から）
export function reportPeriod(contract, dels, del) {
  const reps = dels.filter((d) => d.kind === '報告').sort((a, b) => a.due_on.localeCompare(b.due_on));
  const i = reps.findIndex((d) => d.id === del?.id);
  const from = i > 0 ? addDays(reps[i - 1].due_on, 1) : contract.starts_on;
  return [from, del?.due_on || oneYear(contract.starts_on)];
}
// 概況報告の下書き・確かめ・紙の見た目は overview_report.js
export { pagesOf } from './overview_report.js';
