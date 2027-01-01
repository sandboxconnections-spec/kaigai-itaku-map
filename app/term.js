// 申し込みの期（2026-12-31 社長決定）：前期＝12〜5月に申し込み、後期＝6〜9月に申し込み（締切は9月末）。10・11月は受け付けない
// 計算だけの部品（試験：supabase/checks/term_check.mjs）。月を変えるときはここだけを直す
const last = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const day = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const ja = (d) => `${+d.slice(5, 7)}月${+d.slice(8)}日`;
/** today（yyyy-mm-dd）の時点で受け付けている期。{ open, name, close（締切の日）, left, text } */
export function termOf(today) {
  const y = +today.slice(0, 4), m = +today.slice(5, 7);
  if (m === 10 || m === 11) return { open: false, name: '前期', close: '', left: null, text: `いまは申し込みを受け付けていない。次は前期（${y + 1}年度の調査）：12月1日から` };
  const first = m === 12 || m <= 5; const close = first ? day(m === 12 ? y + 1 : y, 5, 31) : day(y, 9, last(y, 9));
  const left = Math.round((Date.parse(close) - Date.parse(today)) / 864e5);
  return { open: true, name: first ? '前期' : '後期', close, left, text: `いま受け付けているのは${first ? '前期' : '後期'}。締切は${ja(close)}（あと${left}日）` };
}
