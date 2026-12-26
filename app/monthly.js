// 月1回の共有：企業ごとの今の状況を、会議でそのまま見せられる形に並べる（計算だけ。表の読み書きと画面の部品は projects.js）
import { waiting } from './delivery.js';

export const monthOf = (iso) => String(iso || '').slice(0, 7);
export const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };
export const monthLabel = (ym) => `${+ym.slice(0, 4)}年${+ym.slice(5, 7)}月`;
const day = (iso) => Date.parse(iso + 'T00:00:00Z') / 86400e3;
const DONE = ['報告済み', '確定'];
// 記録の日付：調べた日。無ければ入れた日（日本時間）
export const recDay = (r) => r.recorded_on || (r.created_at ? new Date(Date.parse(r.created_at) + 9 * 3600e3).toISOString().slice(0, 10) : '');
export const lines = (t) => String(t || '').split('\n').map((x) => x.replace(/^[\s・\-*]+/, '').trim()).filter(Boolean);

/**
 * 1つの調査の、その月の状況。today より先の月は見せない（呼ぶ側で止める）
 * steps・tasks・records はその調査の分だけを渡す
 */
export function monthRow({ p, steps, tasks, records, month, today, note, checks }) {
  const n = +String(p.stage).replace('STEP', '') || 0;
  const cur = steps.find((s) => s.step === n);
  const lateDays = cur && cur.end_date && cur.end_date < today && !DONE.includes(cur.status) ? day(today) - day(cur.end_date) : 0;
  const mine = records.filter((r) => r.status !== '差し戻し' && monthOf(recDay(r)) === month);
  const ok = mine.filter((r) => r.status === '確認済み');
  const open = tasks.filter((t) => t.status !== '完了').sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  const lateTasks = open.filter((t) => t.due && t.due < today);
  return { p, step: n, end: cur?.end_date || '', lateDays, count: mine.length, ok: ok.length,
    found: ok.filter((r) => r.findings).sort((a, b) => recDay(b).localeCompare(recDay(a))),
    lateTasks, nextTasks: open.filter((t) => !lateTasks.includes(t)),
    issues: note?.issues || '', decided: note?.decided || '',
    wait: n === 5 ? waiting(checks || [], p.id) : null };
}
/** 会議で先に話す順：遅れている企業 → 期限切れの確認事項がある企業 → STEP が進んでいる企業 */
export const monthSort = (a, b) => (b.lateDays > 0) - (a.lateDays > 0) || b.lateDays - a.lateDays || b.lateTasks.length - a.lateTasks.length || b.step - a.step;

const md = (iso) => (iso ? `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}` : '');
/** 会議のあとに送る文。金額・学生・取材相手のことは入れない */
export function monthText(rows, month, name) {
  const out = [`まるごと海外事業部　${monthLabel(month)}の状況`];
  for (const r of rows) {
    out.push('', `■ ${name(r.p)}`, `・進み具合：STEP${r.step}${r.lateDays ? `（予定より${r.lateDays}日遅れ）` : r.end ? `（${md(r.end)}まで）` : ''}`, `・この月の調査の記録：${r.count}件`);
    if (r.goal) out.push(`・成果の目標：${r.goal}`);
    if (lines(r.issues).length) out.push('・見つかった課題', ...lines(r.issues).map((x) => `　- ${x}`));
    if (lines(r.decided).length) out.push('・決まったこと', ...lines(r.decided).map((x) => `　- ${x}`));
    const t = [...r.lateTasks.map((x) => [x, '・期限切れ']), ...r.nextTasks.map((x) => [x, ''])];
    if (t.length) out.push('・確認事項', ...t.map(([x, l]) => `　- ${x.title}（${x.side}${x.due ? `・${md(x.due)}まで` : ''}${l}）`));
    if (r.p.next_action) out.push(`・次にやること：${r.p.next_action}${r.p.next_action_date ? `（${md(r.p.next_action_date)}）` : ''}`);
    if (r.wait) out.push(`・納品前の確認：${r.wait.length ? `まだ（${r.wait.join('・')}）` : 'そろった'}`);
  }
  return out.join('\n');
}
