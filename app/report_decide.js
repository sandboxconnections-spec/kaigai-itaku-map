// 報告書の「結論の1枚」と「90日の計画」の中身（受付表 No.151・156）。画面も PowerPoint も持たない。見た目は report_ku_pptx.js
// 決まり：進める／条件つき／見送るは人が選ぶ（自動では決めない）。選ぶまで「結論の1枚」は報告書に出ない／費用は分かっているものだけ書き、無いものは「見積もり」と出す
export const PICKS = [
  { id: 'go', name: '進める', lead: '今の形で、次の段階に進むことをご提案します' },
  { id: 'fix', name: '条件つきで進める', lead: '条件がそろえば、次の段階に進むことをご提案します' },
  { id: 'stop', name: '見送る', lead: '今回は見送り、別の形を考えることをご提案します' },
];
const t = (v) => String(v ?? '').trim();
/** c = 下書きの content.decide（{ pick, reasons[3], cond, next }）。need＝足りないもの（画面に出す） */
export function decisionOf(c = {}) {
  const pick = PICKS.find((x) => x.id === c?.pick) || null; const reasons = (c?.reasons || []).map(t).filter(Boolean).slice(0, 3); const cond = t(c?.cond), next = t(c?.next);
  const need = [!pick && '結論を選ぶ', reasons.length < 3 && `理由をあと${3 - reasons.length}つ`, pick?.id === 'fix' && !cond && '条件', !next && '次の一手'].filter(Boolean);
  return { pick, reasons, cond, next, need, ok: !!pick && reasons.length > 0 };
}
const DAY = 86400e3; const ms = (d) => Date.parse(`${d}T00:00:00Z`); const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
export const addD = (d, n) => new Date(ms(d) + n * DAY).toISOString().slice(0, 10);
export const mdJ = (d) => (isDay(d) ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : '');
export const manOf = (v) => (v === '' || v == null || !Number.isFinite(+v) || +v < 0 ? null : +v);
export const manText = (v) => (v === 0 ? '費用なし' : `${v.toLocaleString('ja-JP', { maximumFractionDigits: 1 })}万円`);
// 企業に渡す紙では、社内の呼び方を言いかえる
const WHO = { 企業: '貴社', 企業様: '貴社', SBC: 'まるごと海外事業部', SandBoxConnections: 'まるごと海外事業部' };
/** 90日の計画。steps = [{ who, what, due, cost }]、start = 1日目（報告の日）。30日ごとの3つに分け、日付の無いものと90日より先のものは分けて出す */
export function plan90(steps, start) {
  const ph = [0, 1, 2].map((i) => ({ name: `${['最初の30日', '31〜60日', '61〜90日'][i]}`, from: addD(start, i * 30), to: addD(start, i * 30 + 29) }));
  const at = (due) => { if (!isDay(due)) return 9; const n = Math.round((ms(due) - ms(start)) / DAY); return n < 30 ? 0 : n < 60 ? 1 : n < 90 ? 2 : 3; };
  const rows = steps.map((s) => ({ who: WHO[t(s.who)] || t(s.who), what: t(s.what), due: isDay(s.due) ? s.due : '', late: isDay(s.due) && s.due < start, ph: at(s.due), cost: manOf(s.cost), from: s.from || '' }))
    .sort((a, b) => a.ph - b.ph || a.due.localeCompare(b.due)).map((r) => ({ ...r, when: r.ph < 3 ? ph[r.ph].name : r.ph === 3 ? '90日より先' : '時期を決める' }));
  const fixed = rows.filter((r) => r.cost != null);
  return { start, end: addD(start, 89), phases: ph.map((p, i) => ({ ...p, n: rows.filter((r) => r.ph === i).length })), rows, total: fixed.reduce((a, r) => a + r.cost, 0), fixed: fixed.length, open: rows.length - fixed.length };
}
/** よくある4つの動き（見本の送付・ラベル・商談・展示会）。空いている行に入れる案で、日付と担当は人が直す */
export function standardSteps({ start, buyers = 0, road = null }) {
  const fair = road?.fair_name ? { what: `目標の展示会「${t(road.fair_name).slice(0, 60)}」の申し込みを準備する`, due: isDay(road.apply_on) && road.apply_on > start ? road.apply_on : addD(start, 85) } : { what: '出展する展示会を決め、申し込みの条件を確かめる', due: addD(start, 85) };
  return [
    { who: '貴社', what: '商品の見本を、関心のある小売店・輸入者に送る', due: addD(start, 14) },
    { who: '貴社・輸入者', what: '現地の言葉の表示ラベルの案を作り、輸入者に確かめる', due: addD(start, 40) },
    { who: 'まるごと海外事業部', what: buyers ? `取引先の候補${buyers}社に連絡し、商談の日を決める` : '取引先の候補に連絡し、商談の日を決める', due: addD(start, 55) },
    { who: '貴社', ...fair },
  ];
}
