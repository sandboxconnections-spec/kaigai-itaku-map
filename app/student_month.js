// 学生の1か月の要約：月1回の面談の前に、さっと読むためのもの（2026-12-27 の打ち合わせ）。計算だけ。画面は students_admin.js・試験：supabase/checks/student_month_check.mjs
// 使うのは、毎朝の活動報告・調査の記録・値札の写真・課題・出張・締切だけ。文章を作り足さない（抜き出すだけ）。AI には送らない
import { cellState, shift } from './report_week.js';

export const SPAN = 30;
const md = (d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const day = (x) => String(x || '').slice(0, 10);
const gapDays = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
// 気になる言葉。見落とさないための印で、決めつけない（元の文をそのまま出して、人が読む）
const WORRY = /体調|具合が悪|発熱|熱が(?:出|ある)|病院|けが|怪我|痛い|眠れ|不安|つらい|辛い(?:です|状況)|困って|困り|トラブル|盗まれ|なくしま|怖い|こわい|連絡が(?:取れ|つか)な|断られ|間に合わな|分からな|わからな/;
const sentences = (t) => String(t || '').split(/[。\n！!？?]/).map((x) => x.trim()).filter(Boolean);
// 期間：today までの30日。back は何回前か（0＝いちばん新しい）
export function monthRange(today, back = 0) { const to = shift(today, -SPAN * back); return { from: shift(to, -(SPAN - 1)), to }; }

/** 1人分の要約。渡す行は、ほかの学生・期間の外が混ざっていてもよい */
export function monthSummary({ student: s, reports = [], records = [], photos = [], trips = [], deadlines = [], progress = null, from, to, today }) {
  const own = (x) => x.student_id === s.id; const inR = (d) => day(d) >= from && day(d) <= to;
  const rep = new Map(reports.filter((r) => own(r) && inR(r.report_date)).map((r) => [r.report_date, r]));
  const cells = []; for (let d = from; d <= to; d = shift(d, 1)) { const r = rep.get(d) || null; cells.push({ day: d, r, st: cellState({ day: d, today, report: r, start: day(s.created_at), ret: s.return_date || '' }) }); }
  const n = (st) => cells.filter((c) => c.st === st).length; const due = n('rep') + n('off') + n('miss');
  // 報告がない日のかたまり
  const gaps = []; for (const c of cells) { if (c.st !== 'miss') continue; const g = gaps[gaps.length - 1]; if (g && shift(g.to, 1) === c.day) { g.to = c.day; g.n++; } else gaps.push({ from: c.day, to: c.day, n: 1 }); }
  const bodies = cells.filter((c) => c.st === 'rep').map((c) => c.r); const len = bodies.map((r) => (r.body || '').length).filter(Boolean); const avg = len.length ? Math.round(len.reduce((a, b) => a + b, 0) / len.length) : 0;
  const rec = records.filter((r) => own(r) && inR(r.recorded_on || r.created_at)); const pho = photos.filter((r) => own(r) && inR(r.captured_at || r.created_at));
  const kinds = {}; for (const r of rec) kinds[r.kind] = (kinds[r.kind] || 0) + 1; if (pho.length) kinds['値札・商品の写真'] = pho.length;
  const field = rec.filter((r) => ['店頭調査', 'インタビュー', '打ち合わせ'].includes(r.kind)).length + pho.length;
  const back = rec.filter((r) => r.status === '差し戻し').length + pho.filter((r) => r.review_status === '差し戻し').length;
  const wait = rec.filter((r) => r.status === '未確認').length + pho.filter((r) => r.review_status === '未確認').length;
  const loose = rec.filter((r) => !r.plan_item_id && r.status !== '差し戻し').length + pho.filter((r) => !r.plan_item_id && r.review_status !== '差し戻し').length;
  const worry = bodies.flatMap((r) => sentences(r.body).filter((x) => WORRY.test(x)).map((x) => ({ day: r.report_date, text: x.slice(0, 120) }))).slice(-5);
  // 週ごと（新しい週が上）：何をしたと書いてあるか。1日1文だけ抜き出す
  const weeks = []; for (let a = 0; a < cells.length; a += 7) { const cs = cells.slice(a, a + 7); weeks.unshift({ from: cs[0].day, to: cs[cs.length - 1].day, rep: cs.filter((c) => c.st === 'rep').length, off: cs.filter((c) => c.st === 'off').length, miss: cs.filter((c) => c.st === 'miss').length,
    lines: cs.filter((c) => c.st === 'rep').map((c) => ({ day: c.day, text: c.r.body ? (sentences(c.r.body)[0] || '').slice(0, 80) : '（録音だけ）' })) }); }
  const left = s.return_date ? gapDays(today, s.return_date) : null;
  const ds = deadlines.filter((d) => own(d) && d.due_on >= today).sort((a, b) => a.due_on.localeCompare(b.due_on));
  const tr = trips.filter((t) => own(t) && t.status !== '差し戻し' && t.trip_date && t.trip_date <= to && (t.trip_date_end || t.trip_date) >= from);

  const ask = []; const big = [...gaps].sort((a, b) => b.n - a.n)[0];
  if (big && big.n >= 2) ask.push(`${big.n === 1 ? md(big.from) : `${md(big.from)}〜${md(big.to)}`}の${big.n}日間、報告がない。何があったか`);
  else if (n('miss') >= 3) ask.push(`報告がない日が${n('miss')}日ある。書けない理由は何か`);
  if (worry.length) ask.push(`気になる言葉がある報告が${new Set(worry.map((w) => w.day)).size}日ある。いまはどうなったか`);
  if (bodies.length >= 5 && !field) ask.push('報告はあるが、店頭調査・聞き取りの記録が0件。どこで止まっているか');
  if (progress?.late) ask.push('調査課題が予定より遅れている。残りをどう進めるか');
  if (back) ask.push(`再提出の依頼が${back}件、直っていない。何が分かりにくいか`);
  if (bodies.length >= 5 && avg && avg < 25) ask.push(`報告が短い（平均${avg}字）。昨日やったことと、今日やることが書けているか`);
  if (left != null && left >= 0 && left <= 30) ask.push(`帰国まであと${left}日。残りの調査は間に合うか`);
  if (!ask.length && due) ask.push('数字の上で気になることはない。よかったことと、次に試すことを聞く');
  return { s, from, to, due, rep: n('rep'), off: n('off'), miss: n('miss'), gaps, avg, kinds, field, total: rec.length + pho.length, back, wait, loose, worry, weeks, left, next: ds[0] || null, trips: tr, progress, ask, voice: bodies.filter((r) => r.audio_path).length };
}

// 面談の進め方（12/27 の打ち合わせの型）。時間は30分
export const FLOW = [['はじめの10分', '学生が話す。この1か月でやったこと・分かったこと・困っていること'], ['次の10分', '「聞くこと」から、話に出なかったところを聞く'], ['終わりの10分', '次の1か月でやることを決める。だれが・何を・いつまでに。次の面談の日も決める']];
// 面談のメモに貼る文
export function toText(m, { company = '' } = {}) {
  const L = [`${m.s.display_name || '（表示名なし）'}｜面談の準備（${md(m.from)}〜${md(m.to)}）`]; if (company) L.push(`担当企業：${company}`);
  L.push(`報告：${m.rep + m.off}／${m.due}日（うち休み ${m.off}日・報告なし ${m.miss}日）`, `記録：${m.total}件${Object.keys(m.kinds).length ? `（${Object.entries(m.kinds).map(([k, v]) => `${k} ${v}`).join('・')}）` : ''}`);
  if (m.left != null && m.left >= 0) L.push(`帰国まで：あと${m.left}日`);
  L.push('', '【聞くこと】', ...m.ask.map((x) => `・${x}`)); if (m.worry.length) L.push('', '【気になる言葉がある報告】', ...m.worry.map((w) => `・${md(w.day)} ${w.text}`));
  L.push('', '【面談で決めたこと】', '・だれが：', '・何を：', '・いつまでに：', '・次の面談の日：');
  return L.join('\n');
}
