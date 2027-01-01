// 企業との毎月の打ち合わせ（v45）：日程・議題・決まったこと・最終報告会の日。計算と画面の組み立てだけ（読み書きは projects.js）
// 試験：supabase/checks/meets_check.mjs ／ 学生との面談は meetings.js・小売店との商談の記録は meeting.js（別のもの）
import { hasContact } from './contacts.js';
import { esc } from './worldmap.js';

export const PARTY = ['企業', 'SandBox', '日本エージェンシー'];
const WD = '日月火水木金土'; const MAX_DEC = 12;
const utc = (d) => new Date(d + 'T00:00:00Z');
export const dw = (d) => (d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}（${WD[utc(d).getUTCDay()]}）` : '');
export const daysTo = (d, today) => Math.round((utc(d) - utc(today)) / 864e5);
export const okDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '');

/** 第wk・wd曜日（1＝月…5＝金）の日付 */
export function slotDate(ym, wk, wd) { const [y, m] = ym.split('-').map(Number); const f = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); return `${ym}-${String(1 + ((wd - f + 7) % 7) + (wk - 1) * 7).padStart(2, '0')}`; }
export const slotText = (s) => (s?.wk ? `第${s.wk}${WD[s.wd]}曜${s.tm ? ` ${s.tm}` : ''}` : '');
const fyOf = (d) => +d.slice(0, 4) - (+d.slice(5, 7) >= 4 ? 0 : 1);
/** 今月から年度の終わり（3月）まで。3月は、次の年度の終わりまで出す。記録を残した月は飛ばす */
export function upcoming(slot, rows, today) {
  if (!slot?.wk) return [];
  const last = `${fyOf(today) + (today.slice(5, 7) === '03' ? 2 : 1)}-03`; const out = []; let [y, m] = today.slice(0, 7).split('-').map(Number);
  for (;;) { const ym = `${y}-${String(m).padStart(2, '0')}`; if (ym > last) break; const mv = slot.moved?.[ym]; const d = mv || slotDate(ym, slot.wk, slot.wd); if (d >= today && !rows.some((r) => r.met_on === d || r.met_on.slice(0, 7) === ym)) out.push({ ym, d, moved: !!mv }); if (++m > 12) { m = 1; y++; } }
  return out.sort((a, b) => a.d.localeCompare(b.d));
}
export const sortMeets = (rows) => [...rows].sort((a, b) => b.met_on.localeCompare(a.met_on));
/** 次の打ち合わせの日。枠が無いときは、前の打ち合わせで決めた「次回の日」を使う */
export function nextMeet(slot, rows, today) { const n = sortMeets(rows)[0]?.next_on; const a = upcoming(slot, rows, today)[0]?.d; const c = [a, n && n >= today && !slot?.wk ? n : ''].filter(Boolean).sort(); return c[0] || ''; }
/** 済んでいない約束。期限の早い順（期限なしは最後） */
export const openDec = (rows) => rows.flatMap((r) => (r.decisions || []).map((x, i) => ({ ...x, i, met_on: r.met_on, project_id: r.project_id }))).filter((x) => !x.done).sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || a.met_on.localeCompare(b.met_on));
export const overdue = (rows, today) => openDec(rows).filter((x) => x.due && x.due < today);
/** 次回の日を、枠の「変えた月」に入れる。枠どおりなら何もしない */
export function movedWith(slot, next) { if (!slot?.wk || !okDate(next)) return null; const ym = next.slice(0, 7); const now = slot.moved?.[ym] || slotDate(ym, slot.wk, slot.wd); return next === now ? null : { ...(slot.moved || {}), [ym]: next }; }

// 受け入れシートの項目を、企業に聞く言い方にする
const ASK = { aim: '調査で実現したいこと', owner: '日本側のご担当（部署・役職）', when: '進出する時期か、判断する時期', where: '対象の国', what: '商品を今のまま売るか、現地に合わせて直すか', how: '調査のあとの進め方（自社で売る・輸入業者に任せる）' };
const KIND = { インタビュー: '聞き取り', 打ち合わせ: '小売店などとの打ち合わせ' };
/**
 * 議題の下書き。企業に送る文なので、社内だけの言葉・学生の名前・連絡先は入れない
 * plan：{ kind, target, step, goal, done }／records：その調査の記録／lack：受け入れシートでまだの項目（{ name, q }）
 */
export function agendaItems({ rows, records = [], plan = [], lack = [], step = 0, today }) {
  const out = openDec(rows).map((x) => ({ src: `前の約束（${dw(x.met_on)}・${x.who}）`, text: `${x.what}${x.due ? (x.due < today ? `（期限の${dw(x.due)}を過ぎている）` : `（${dw(x.due)}まで）`) : ''}` }));
  const since = sortMeets(rows)[0]?.met_on || new Date(utc(today) - 31 * 864e5).toISOString().slice(0, 10);
  const ok = records.filter((r) => r.status === '確認済み' && (r.recorded_on || (r.created_at || '').slice(0, 10)) > since); const by = {};
  for (const r of ok) { const k = KIND[r.kind] || r.kind; (by[k] ||= { n: 0, c: new Set() }).n++; if (r.city || r.country) by[k].c.add(r.city || r.country); }
  const done = Object.entries(by).map(([k, v]) => `${k} ${v.n}件${v.c.size ? `（${[...v.c].slice(0, 3).join('・')}）` : ''}`);
  if (done.length) out.push({ src: '前回からあとに終わった調査', text: `調査のご報告：${done.join('、')}` });
  const late = plan.filter((x) => x.goal > 0 && x.done < x.goal && (!x.step || x.step <= step)).slice(0, 4).map((x) => `${KIND[x.kind] || x.kind}${x.target ? `（${x.target}）` : ''} ${x.done}／${x.goal}件`);
  if (late.length) out.push({ src: '目標に届いていない調査', text: `残りの調査と進め方：${late.join('、')}` });
  if (lack.length) out.push({ src: '受け入れシートでまだの項目', text: `決めていただきたいこと：${lack.map((x) => ASK[x.key] || x.name).join('、')}` });
  return out;
}
export const agendaText = (d, tm, items) => `${d ? `${dw(d)}${tm ? ` ${tm}` : ''} の` : ''}打ち合わせの議題です。\n\n${items.map((x, i) => `${i + 1}. ${x}`).join('\n')}\n\n追加したい議題がありましたら、前日までにお知らせください。`;
/** 書きかけ → 保存する行。止める理由は err に出す */
export function buildMeet(pid, f, rows, today) {
  const err = []; const agenda = (f.ag || []).filter((x) => x.on && x.text.trim()).map((x) => x.text.trim());
  const decisions = (f.dec || []).map((x) => ({ who: PARTY.includes(x.who) ? x.who : PARTY[0], what: String(x.what || '').trim(), due: okDate(x.due) ? x.due : '', done: false })).filter((x) => x.what);
  if (!okDate(f.on)) err.push('打ち合わせをした日を入れる'); else if (f.on > today) err.push('打ち合わせをした日が、先の日になっている'); else if (rows.some((r) => r.met_on === f.on)) err.push(`${dw(f.on)}の記録はもうある`);
  if (!decisions.length) err.push('決まったことを1つは入れる'); if ((f.dec || []).some((x) => !String(x.what || '').trim() && x.due)) err.push('期限だけの行がある。何をするかを書く');
  if (f.next && f.on && f.next <= f.on) err.push('次回の日を、打ち合わせをした日より後にする'); if (decisions.some((x) => x.what.length > 200)) err.push('決まったことは1つ200字まで'); if (agenda.join('\n').length > 3000) err.push('議題は合わせて3000字まで');
  if ([...agenda, ...decisions.map((x) => x.what)].some(hasContact)) err.push('電話番号・メールアドレスらしい文字がある。消してから残す');
  return { row: { met_on: f.on, agenda: agenda.join('\n'), decisions, next_on: f.next || null }, err };
}

/* ---------- 画面 ---------- */
const dec = (x, today) => `<b>${esc(x.what)}</b><small class="${!x.done && x.due && x.due < today ? 'al' : ''}">${esc(x.who)}${x.due ? `・${dw(x.due)}まで` : ''}</small>`;
export function meetSection({ p, slot, rows, today, hint = '', edit = '', msg = '' }) {
  const id = esc(p.id); const up = upcoming(slot, rows, today); const next = nextMeet(slot, rows, today); const todo = openDec(rows); const s = slot || {};
  const sel = (k, l, a, cur) => `<label class="f">${l}<select data-mk="${k}"><option value="">—</option>${a.map(([v, t]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
  return `<section class="cmt" id="cmtBox" data-pid="${id}">
    <div class="cmnext"><div><small>次の打ち合わせ</small><strong>${next ? `${dw(next)}${s.tm ? ` ${esc(s.tm)}` : ''}` : 'まだ決まっていない'}</strong>${next ? `<span>あと${daysTo(next, today)}日</span>` : '<span>毎月の枠を決めると、日付が自動で並ぶ</span>'}</div><button type="button" class="btn primary" data-cm="run">議題と決まったこと</button></div>
    ${msg ? `<p class="cmmsg" role="status">${esc(msg)}</p>` : ''}
    ${todo.length ? `<h4>まだ済んでいない約束</h4><ul class="cmtodo">${todo.map((x) => `<li><span>${dec(x, today)}</span><button type="button" class="btn sm" data-cmdone="${esc(x.met_on)}:${x.i}">完了にする</button></li>`).join('')}</ul>` : ''}
    <h4>毎月の枠</h4>${hint && !s.wk ? `<p class="note">受け入れシートには「${esc(hint)}」とある。</p>` : ''}
    <div class="cmslot">${sel('wk', '何週目', [1, 2, 3, 4].map((i) => [i, `第${i}`]), s.wk)}${sel('wd', '曜日', [1, 2, 3, 4, 5].map((i) => [i, `${WD[i]}曜`]), s.wd)}<label class="f">時刻<input type="time" data-mk="tm" value="${esc(s.tm || '')}"></label><button type="button" class="btn" data-cm="slot">この枠にする</button></div>
    ${up.length ? `<ul class="cmmon">${up.map((x) => `<li><span class="m">${+x.ym.slice(5)}月</span><b>${dw(x.d)}${x.d === next ? ' <span class="tag nx">次</span>' : ''}${x.moved ? ' <span class="tag">変更した</span>' : ''}</b><button type="button" class="btn sm" data-cmed="${x.ym}">変える</button>${edit === x.ym ? `<div class="cmed"><input type="date" id="cmMv" value="${x.d}" min="${today}" aria-label="${+x.ym.slice(5)}月の日"><button type="button" class="btn sm primary" data-cmmv="${x.ym}">この日にする</button></div>` : ''}</li>`).join('')}</ul>` : ''}
    <div class="cmfin${s.final_on ? '' : ' warn'}"><h4>最終報告会</h4><p>${s.final_on ? `<b>${dw(s.final_on)}</b>　${s.final_on >= today ? `あと${daysTo(s.final_on, today)}日` : '終わった'}` : '<b>日がまだ決まっていない。</b>先に決めて、企業に案内する。'}</p><div class="cmed"><input type="date" id="cmFin" value="${esc(s.final_on || '')}" aria-label="最終報告会の日"><button type="button" class="btn sm" data-cm="final">この日にする</button></div></div>
    ${rows.length ? `<h4>これまでの打ち合わせ</h4>${sortMeets(rows).map((r) => `<details class="cmpast"><summary>${dw(r.met_on)}<small>決まったこと ${r.decisions.length}件（済み ${r.decisions.filter((x) => x.done).length}件）</small></summary>${r.agenda ? `<p class="cmag">${esc(r.agenda)}</p>` : ''}<ul class="cmtodo">${r.decisions.map((x) => `<li class="${x.done ? 'dn' : ''}"><span>${dec(x, today)}</span></li>`).join('')}</ul></details>`).join('')}` : ''}</section>`;
}
export function runHtml({ name, next, slot, f, msg = '', today }) {
  return `<div class="dhead"><h2>${esc(name)}　打ち合わせ</h2><button type="button" class="btn" data-cr="x" aria-label="閉じる">×</button></div>
    <h3 class="dsec">議題</h3><p class="note">ツールの記録から並べた下書き。文は直せる。使わないものは印を外す。</p>
    <ul class="cmags">${f.ag.map((x, i) => `<li class="${x.on ? '' : 'off'}"><input type="checkbox" data-cron="${i}"${x.on ? ' checked' : ''} aria-label="議題に入れる"><div><small>${esc(x.src)}</small><textarea rows="2" maxlength="600" data-crag="${i}" aria-label="議題">${esc(x.text)}</textarea></div></li>`).join('') || '<li class="non">記録から出せる議題はまだない。「議題を足す」で書く。</li>'}</ul>
    <div class="row"><button type="button" class="btn" data-cr="ag">議題を足す</button><button type="button" class="btn primary" data-cr="copy">議題の文をコピー</button></div><p class="note" id="crCopy" role="status">自動では送らない。コピーした文を、人がメールに貼って送る${next ? `（${dw(next)}${slot?.tm ? ` ${esc(slot.tm)}` : ''}の分）` : ''}。</p>
    <h3 class="dsec">決まったこと</h3><p class="note">打ち合わせのあとに残す。担当の方の氏名・電話・メールは書かない。</p>
    <label class="f cmw">打ち合わせをした日<input type="date" id="crOn" value="${esc(f.on)}" max="${today}"></label>
    ${f.dec.map((x, i) => `<div class="cmdec" data-crd="${i}"><select aria-label="だれが">${PARTY.map((w) => `<option${w === x.who ? ' selected' : ''}>${w}</option>`).join('')}</select><input type="text" maxlength="200" aria-label="何を" placeholder="例：サンプルを20個送る" value="${esc(x.what)}"><input type="date" aria-label="いつまでに" value="${esc(x.due)}"></div>`).join('')}
    ${f.dec.length < MAX_DEC ? '<button type="button" class="btn sm" data-cr="dec">行を足す</button>' : ''}
    <label class="f cmw">次回の日${slot?.wk ? '（毎月の枠から入っている）' : ''}<input type="date" id="crNext" value="${esc(f.next)}"></label>
    <p class="cmmsg" role="alert"${msg ? '' : ' hidden'}>${esc(msg)}</p><div class="row dfoot"><button type="button" class="btn primary" data-cr="save">この打ち合わせを残す</button><button type="button" class="btn ghost" data-cr="x">閉じる</button></div>`;
}
export function readRun(d, f) {
  return { ag: f.ag.map((x, i) => ({ ...x, on: d.querySelector(`[data-cron="${i}"]`)?.checked ?? x.on, text: d.querySelector(`[data-crag="${i}"]`)?.value ?? x.text })), on: d.querySelector('#crOn')?.value ?? f.on, next: d.querySelector('#crNext')?.value ?? f.next,
    dec: f.dec.map((x, i) => { const r = d.querySelector(`[data-crd="${i}"]`); if (!r) return x; const [w, h, e] = r.children; return { who: w.value, what: h.value, due: e.value }; }) };
}
