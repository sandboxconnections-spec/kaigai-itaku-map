// 今週の目安（現地の調査）：計画の残りを、帰国までの週で割る。計算だけの部品（試験：supabase/checks/week_check.mjs）
// 最後の7日は、まとめと帰国の準備に空ける。週は月曜始まり。週の途中で記録しても、その週の目安は変わらない（週の初めの残りで割る）
export const FIELD = [['店頭調査', '件'], ['インタビュー', '人'], ['打ち合わせ', '件']];
export const SPARE = 7;
const D = 86400e3; const n = (iso) => Math.round(Date.parse(iso + 'T00:00:00Z') / D); const iso = (x) => new Date(x * D).toISOString().slice(0, 10);
export const weekStart = (day) => { const x = n(day); return iso(x - ((new Date(x * D).getUTCDay() + 6) % 7)); };
/**
 * tasks＝student_tasks の行、logs＝[{ key: 課題のキー, day: 'YYYY-MM-DD' }]（自分の記録と写真）
 * 返り値 state：none 現地の課題が無い／nodate 帰国日が無い／over 帰国日を過ぎた／done すべて届いた／ok 目安あり
 */
export function weekPlan({ tasks = [], logs = [], returnDate = '', day }) {
  const from = weekStart(day); const to = iso(n(from) + 6);
  const rows = FIELD.map(([kind, unit]) => {
    const ts = tasks.filter((t) => t.kind === kind && t.goal > 0); if (!ts.length) return null;
    const left = ts.reduce((a, t) => a + Math.max(0, t.goal - t.record_count), 0); const keys = new Set(ts.map((t) => t.task_key));
    const did = logs.filter((l) => keys.has(l.key) && l.day >= from && l.day <= to).length;
    const next = ts.find((t) => t.record_count < t.goal);
    return { kind, unit, goal: ts.reduce((a, t) => a + t.goal, 0), left, did, next: next?.task_key || '' };
  }).filter(Boolean);
  const total = rows.reduce((a, r) => a + r.left, 0); const base = { rows, left: total, from, to };
  if (!rows.length) return { ...base, state: 'none' };
  if (!total) return { ...base, state: 'done' };
  if (!returnDate) return { ...base, state: 'nodate' };
  const last = n(returnDate) - SPARE;                       // 現地の調査ができる最後の日
  if (n(returnDate) < n(day)) return { ...base, state: 'over' };
  const weeks = Math.max(1, Math.ceil((last - n(from) + 1) / 7));   // 今週もふくめて、あと何週
  for (const r of rows) { r.target = r.left ? Math.ceil((r.left + r.did) / weeks) : r.did; r.todo = Math.max(0, r.target - r.did); }
  const heavy = rows.reduce((a, r) => a + (r.target || 0), 0) > 12;   // 1日2件をこえる量は、1人では難しいことが多い（目安）
  return { ...base, state: 'ok', weeks, last: iso(Math.max(last, n(day))), heavy, clear: rows.every((r) => !r.todo) };
}
