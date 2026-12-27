// 毎朝の活動報告を、縦に学生・横に曜日で見る表（計算だけ。画面は students_admin.js・試験：supabase/checks/report_week_check.mjs）
const D = 86400e3; const num = (iso) => Math.round(Date.parse(iso + 'T00:00:00Z') / D); const iso = (n) => new Date(n * D).toISOString().slice(0, 10);
export const shift = (day, n) => iso(num(day) + n);
export const monday = (day) => { const n = num(day); return iso(n - ((new Date(n * D).getUTCDay() + 6) % 7)); };
export const WD = ['月', '火', '水', '木', '金', '土', '日'];
export const weekDays = (from) => WD.map((wd, i) => ({ day: shift(from, i), wd }));
/** 1マスの状態。rep 報告あり／off 休み／miss 報告なし（過ぎた日）／yet 今日でまだ／future これから／out 登録の前・帰国のあと */
export function cellState({ day, today, report, start = '', ret = '' }) {
  if (report) return report.is_off ? 'off' : 'rep';
  if ((start && day < start) || (ret && day > ret)) return 'out';
  if (day > today) return 'future';
  return day === today ? 'yet' : 'miss';
}
/**
 * 表の行を作る。担当企業のある学生・その週に報告した学生を先に（main）、ほかは rest にたたむ
 * reports はその週の分だけでよい。todayOf(学生のID)＝その学生の現地の今日
 */
export function weekRows({ students, reports, trips = [], deadlines = [], hasProject = () => true, from, todayOf }) {
  const days = weekDays(from).map((x) => x.day); const last = days[6];
  const rows = students.filter((s) => s.active !== false).map((s) => {
    const today = todayOf(s.id); const mine = new Map(reports.filter((r) => r.student_id === s.id).map((r) => [r.report_date, r]));
    const cells = days.map((day) => {
      const report = mine.get(day) || null; const state = cellState({ day, today, report, start: (s.created_at || '').slice(0, 10), ret: s.return_date || '' });
      return { day, state, report, today: day === today,
        trips: trips.filter((t) => t.student_id === s.id && t.status !== '差し戻し' && t.trip_date && t.trip_date <= day && (t.trip_date_end || t.trip_date) >= day),
        due: deadlines.filter((d) => d.student_id === s.id && d.due_on === day), back: s.return_date === day };
    });
    const due = cells.filter((c) => ['rep', 'off', 'miss'].includes(c.state)); const done = due.filter((c) => c.state !== 'miss').length;
    return { s, cells, done, due: due.length, main: hasProject(s.id) || mine.size > 0, gone: !!s.return_date && s.return_date < from };
  }).filter((r) => !r.gone || r.done);   // 帰国したあとの週には出さない
  return { rows: rows.filter((r) => r.main), rest: rows.filter((r) => !r.main), from, last };
}
