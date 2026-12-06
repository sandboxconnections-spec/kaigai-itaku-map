// インテリジェンス（2×2海外調査の上位メニュー）の計算だけを置く。画面ごとに計算を書かない
//   納品の予定：メニューの中身から1年分を作る（年n回は1年をn等分した区切りの前日・m か月ごとは m か月ごとの前日）
//   有事対応：上限は「月ごと」（その月の時間）か「年間」（上限×12 を1年でまとめて使う）。契約ごとに切り替える
//   実費：別に請求する。請求した日が無いものを「未請求」として合計する
//   概況報告の下書き：調査の記録・業界の概況・確認済みのAIの下調べ・有事対応・ヒアリングから Markdown を作る（人が直して納品）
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

// 契約の売上（税別）：契約中の月額の合計と、1年分
export function revenue(contracts) {
  const act = contracts.filter((c) => c.status === '契約中');
  const monthly = act.reduce((t, c) => t + Number(c.monthly_yen || 0), 0);
  return { count: act.length, monthly, yearly: monthly * 12 };
}

// 概況報告の期間（報告の予定から：前の報告の翌日〜この報告の期限。最初は契約の開始日から）
export function reportPeriod(contract, dels, del) {
  const reps = dels.filter((d) => d.kind === '報告').sort((a, b) => a.due_on.localeCompare(b.due_on));
  const i = reps.findIndex((d) => d.id === del?.id);
  const from = i > 0 ? addDays(reps[i - 1].due_on, 1) : contract.starts_on;
  return [from, del?.due_on || oneYear(contract.starts_on)];
}
export const pagesOf = (label) => Number((String(label || '').match(/(\d+)\s*ページ/) || [])[1] || 0);

// 概況報告の下書き（Markdown）。人が直して納品する
//   briefs：確認済みのAIの下調べを {country, subject, text} にしたもの（出典つきの文）
export function reportDraft({ contract, project, menu, period, records = [], overviews = [], briefs = [], obs = [], logs = [], dels = [], del = null }) {
  const [from, to] = period; const inP = (d) => d && d.slice(0, 10) >= from && d.slice(0, 10) <= to;
  const cs = contract.countries?.length ? contract.countries : [project?.country].filter(Boolean);
  const L = [];
  const company = project?.client_name || '（企業名）';
  L.push(`# ${company} 様　概況報告（${from} 〜 ${to}）`, '');
  L.push(`- メニュー：${menu?.name || ''}`, `- 作成：まるごと海外事業部（SandBoxConnections × 日本エージェンシー）`, '- 状態：下書き（数字・出典を確かめてから納品する）', '');
  L.push('## 1. 要約（3行）', '- （この期間でいちばん大きな変化を1行で）', '- （御社のサプライチェーンへの影響を1行で）', '- （おすすめの打ち手を1行で）', '');
  L.push('## 2. 見ている国と品目', `- 国：${cs.join('・') || '（未設定）'}`, `- 品目・仕入先・取引先：${contract.watch_items || '（未設定）'}`, '');
  L.push('## 3. 国ごとの概況');
  for (const c of cs) {
    L.push('', `### ${c}`);
    const ov = overviews.filter((o) => o.country === c);
    if (ov.length) for (const o of ov.slice(0, 4)) L.push(`- 業界の概況（${o.industry || o.market || '全体'}）：${firstLine(o.body) || '（本文なし）'}${o.source ? `（出典：${o.source}）` : ''}`);
    const bf = briefs.filter((b) => b.country === c);
    for (const b of bf.slice(0, 3)) L.push(`- AIの下調べ（確認済み）${b.subject ? `｜${b.subject}` : ''}：`, ...b.text.split('\n').map((x) => x.trim()).filter((x) => /^[-・]/.test(x)).slice(0, 6).map((x) => '  ' + x.replace(/^[・]/, '-')));
    const rs = records.filter((r) => r.country === c && r.status !== '差し戻し' && inP(r.recorded_on || r.created_at));
    for (const r of rs.slice(0, 5)) L.push(`- 現地で分かったこと（${(r.recorded_on || r.created_at || '').slice(0, 10)}・${r.place || r.city || ''}）：${r.findings}`);
    const ob = obs.filter((o) => o.country === c && o.price != null && inP(o.captured_at || o.created_at));
    if (ob.length) L.push(`- 店頭の価格：${ob.slice(0, 5).map((o) => `${o.product_name} ${o.price}${o.currency || ''}（${o.store || o.city || ''}）`).join('／')}`);
    if (!ov.length && !bf.length && !rs.length && !ob.length) L.push('- （この国の材料がまだない。業界の概況を足すか、AIの下調べをする）');
  }
  L.push('');
  const lg = logs.filter((l) => l.contract_id === contract.id && inP(l.worked_on)).sort((a, b) => a.worked_on.localeCompare(b.worked_on));
  L.push('## 4. この期間の有事対応');
  if (lg.length) {
    L.push('', '| 日 | 時間 | 中身 |', '|:--|--:|:--|', ...lg.map((l) => `| ${l.worked_on} | ${l.hours} | ${l.what.replace(/\|/g, '／')} |`));
    L.push('', `- 合計 ${Math.round(lg.reduce((t, l) => t + Number(l.hours), 0) * 10) / 10} 時間（上限：${contract.crisis_cap_mode === '年間' ? `年${contract.crisis_cap_hours * 12}時間` : `月${contract.crisis_cap_hours}時間`}）`);
  } else L.push('- この期間はなし');
  L.push('');
  const hs = dels.filter((d) => ['ヒアリング', 'アドバイス', '講演会', '視察ミッション'].includes(d.kind) && d.done_on && inP(d.done_on));
  L.push('## 5. ヒアリング・アドバイスで分かったこと');
  if (hs.length) for (const d of hs) L.push(`- ${d.done_on} ${d.label}：${d.note || '（要点を書く）'}`); else L.push('- この期間はなし');
  L.push('');
  const pages = pagesOf(del?.label);
  L.push(`## 6. 個別レポート${pages ? `（${pages}ページ）` : ''}`, '- 御社のサプライチェーンへの影響：（調達品目・仕入先の国ごとに）', '- 起こりうること（3か月・1年）：', '- 打ち手の候補（代わりの仕入先・在庫・契約・保険）：', '');
  L.push('## 7. 次の期間に見ること', '- ', '');
  L.push('---', '出典は各行のとおり。AIの下調べは人が出典を開いて確かめたもの（確認済み）だけを使っている。');
  return L.join('\n');
}
const firstLine = (s) => String(s || '').split(/\n|。/).map((x) => x.trim()).filter(Boolean)[0]?.slice(0, 160) || '';
