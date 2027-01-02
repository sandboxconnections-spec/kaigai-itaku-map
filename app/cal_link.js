// 締切を自分のカレンダーに入れる（受付表 No.70）。Google カレンダーの「予定を作る」画面を、中身を入れて開くだけ
// この道具がカレンダーを読む・書くことはない。保存するかどうかは、開いた画面で本人が決める。社内のメモ・担当・状況は入れない
const ymd = (d) => d.replace(/-/g, '');
const next = (d) => new Date(Date.parse(`${d}T00:00:00Z`) + 86400e3).toISOString().slice(0, 10);
/** title：予定の名前／day：YYYY-MM-DD（終日の予定）／lines：説明。日付の形でなければ空を返す */
export function calUrl({ title, day, lines = [] }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '') || Number.isNaN(Date.parse(`${day}T00:00:00Z`))) return '';
  const q = new URLSearchParams({ action: 'TEMPLATE', text: String(title || '締切').slice(0, 200), dates: `${ymd(day)}/${ymd(next(day))}`, details: lines.filter(Boolean).join('\n').slice(0, 800) });
  return `https://calendar.google.com/calendar/render?${q}`;
}
