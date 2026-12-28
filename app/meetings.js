// 学生の面談の記録と、面談の型（v44）。計算と文の組み立てだけ。画面のつなぎは students_admin.js・試験：supabase/checks/meetings_check.mjs
// 型の中身（見出しと聞くこと）は、ここに書かない。運営が画面で貼る（決まるまでは、見出し1つ「聞いたこと」だけで残せる）
import { hasContact } from './contacts.js';
import { esc } from './worldmap.js';

export const WHO = ['学生', '運営']; const MAX_ITEM = 12, MAX_ACT = 6;
const FREE = [{ h: '聞いたこと', q: '' }];
const md = (d) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : '');

/** 型の文を読む。1行に1つ「見出し：聞くこと」。先頭の番号・点は外す */
export function parseForm(text) {
  const items = [], err = [];
  for (const raw of String(text || '').split('\n')) {
    const line = raw.replace(/^[\s・●○■□*-]+/, '').replace(/^(?:[(（]\d{1,2}[)）]|\d{1,2}[.．、)）]|[①-⑳][.．、]?)\s*/, '').trim(); if (!line) continue;
    const m = line.match(/^([^：:]+)[：:]\s*(.*)$/); const h = (m ? m[1] : line).trim(), q = (m ? m[2] : '').trim();
    if (h.length > 60) { err.push(`見出しが長い（60字まで）：${h.slice(0, 20)}…`); continue; }
    if (q.length > 300) { err.push(`「${h}」の聞くことが長い（300字まで）`); continue; }
    if (hasContact(line)) { err.push(`「${h.slice(0, 20)}」に連絡先らしい文字がある`); continue; }
    items.push({ h, q });
  }
  if (items.length > MAX_ITEM) err.push(`項目は${MAX_ITEM}個まで（いま${items.length}個）`);
  if (!items.length && !err.length) err.push('1行に1つ、「見出し：聞くこと」の形で書く');
  return { items, err };
}
export const formText = (items) => (items || []).map((x) => (x.q ? `${x.h}：${x.q}` : x.h)).join('\n');
export const formItems = (form) => (form?.items?.length ? form.items : FREE);

/** 打ちかけの1回分 → 保存する行。足りないもの・入れてはいけないものは err に出す */
export function buildMeeting(sid, draft, items, today) {
  const err = [];
  const answers = items.map((x, i) => ({ h: x.h, t: String(draft.t?.[i] || '').trim() })).filter((x) => x.t);
  const actions = (draft.a || []).map((x) => ({ who: WHO.includes(x.who) ? x.who : WHO[0], what: String(x.what || '').trim(), due: x.due || '', done: false })).filter((x) => x.what);
  if (!draft.on) err.push('面談した日を入れる'); else if (draft.on > today) err.push('面談した日が先の日になっている');
  if (!answers.length && !actions.length) err.push('聞いたことか、次の約束を1つは入れる');
  if ((draft.a || []).some((x) => !String(x.what || '').trim() && x.due)) err.push('期限だけの約束がある。何をするかを書く');
  if (draft.next && draft.on && draft.next < draft.on) err.push('次の面談の日が、面談した日より前になっている');
  if (answers.some((x) => x.t.length > 1000)) err.push('1つの欄は1000字まで'); if (actions.some((x) => x.what.length > 200)) err.push('約束は1つ200字まで');
  if ([...answers.map((x) => x.t), ...actions.map((x) => x.what)].some(hasContact)) err.push('電話番号・メールアドレスらしい文字がある。消してから残す');
  return { row: { student_id: sid, met_on: draft.on, answers, actions, next_on: draft.next || null }, err };
}
// 新しい順（同じ日は、あとから残した方が上）
export const sortMeetings = (rows) => [...rows].sort((a, b) => b.met_on.localeCompare(a.met_on) || String(b.created_at || '').localeCompare(String(a.created_at || '')));
/** まだ済んでいない約束を、前の面談から集める。期限の早い順（期限なしは最後） */
export function openActions(rows) {
  return sortMeetings(rows).flatMap((m) => m.actions.map((x, i) => ({ ...x, i, id: m.id, met_on: m.met_on }))).filter((x) => !x.done).sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || a.met_on.localeCompare(b.met_on));
}
/** 「聞くこと」の先頭に足す文：前に決めた約束がどうなったか */
export const askFrom = (rows, today) => openActions(rows).slice(0, 4).map((x) => `前の約束（${md(x.met_on)}・${x.who}）「${x.what}」はどうなったか${x.due && x.due < today ? `。期限の${md(x.due)}を過ぎている` : ''}`);
export const emptyDraft = (today) => ({ on: today, t: [], a: [{ who: WHO[0], what: '', due: '' }], next: '' });

const act = (x) => `<b>${esc(x.who)}</b>${esc(x.what)}${x.due ? `<small>${md(x.due)}まで</small>` : ''}`;
export function meetingsHtml({ sid, rows, form, draft, open, formOpen, formDraft, msg, today }) {
  const items = formItems(form); const list = sortMeetings(rows); const todo = openActions(rows); const last = list[0];
  const next = last?.next_on ? `次の面談 ${md(last.next_on)}${last.next_on < today ? '（過ぎている）' : ''}` : last ? '次の面談の日が決まっていない' : '';
  const say = `<p class="mtmsg" id="mtMsg" role="status"${msg ? '' : ' hidden'}>${esc(msg || '')}</p>`;   // 押したボタンのそばに出す（スマホで見えなくならないように）
  const f = !open ? '' : `<div class="mtf" id="mtForm">
    <div class="mt2"><label class="f">面談した日<input type="date" id="mtOn" value="${esc(draft.on || '')}" max="${esc(today)}"></label></div>
    ${items.map((x, i) => `<label class="f">${esc(x.h)}${x.q ? `<small>${esc(x.q)}</small>` : ''}<textarea data-mta="${i}" rows="3" maxlength="1000">${esc(draft.t?.[i] || '')}</textarea></label>`).join('')}
    <h4>次の約束（だれが・何を・いつまでに）</h4>
    ${draft.a.map((x, i) => `<div class="mtr" data-mtr="${i}"><select aria-label="だれが">${WHO.map((w) => `<option${w === x.who ? ' selected' : ''}>${w}</option>`).join('')}</select><input type="text" aria-label="何を" maxlength="200" placeholder="例：スーパーを3店回り、値札を撮る" value="${esc(x.what)}"><input type="date" aria-label="いつまでに" value="${esc(x.due)}"></div>`).join('')}
    ${draft.a.length < MAX_ACT ? '<button type="button" class="btn sm" data-mt="row">約束を足す</button>' : ''}
    <div class="mt2"><label class="f">次の面談の日<input type="date" id="mtNext" value="${esc(draft.next || '')}"></label></div>
    <p class="note">体調・病気のこと、連絡先は書かない。見えるのは運営だけで、学生と日本エージェンシーには出ない。</p>
    ${say}<div class="row"><button type="button" class="btn primary" data-mt="save">この面談を残す</button><button type="button" class="btn" data-mt="close">やめる</button></div></div>`;
  const past = list.map((m, k) => `<details${k ? '' : ' open'}><summary>${esc(m.met_on)} の面談<small>約束 ${m.actions.length}件（済み ${m.actions.filter((x) => x.done).length}件）</small></summary>${m.answers.map((x) => `<p class="mta"><b>${esc(x.h)}</b>${esc(x.t)}</p>`).join('')}${m.actions.length ? `<ul>${m.actions.map((x) => `<li${x.done ? ' class="dn"' : ''}>${act(x)}</li>`).join('')}</ul>` : ''}</details>`).join('');
  return `<section class="mtbox" id="mtBox" data-sid="${esc(sid)}"><div class="mnhead"><h3>面談の記録</h3>${next ? `<span class="tag${last && (!last.next_on || last.next_on < today) ? ' ng' : ''}">${next}</span>` : ''}${open ? '' : '<button type="button" class="btn primary" data-mt="open">面談を記録する</button>'}</div>
   ${open ? '' : say}
   ${todo.length ? `<h4>まだ済んでいない約束</h4><ul class="mtodo">${todo.map((x) => `<li class="${x.due && x.due < today ? 'over' : ''}"><span>${act(x)}</span><button type="button" class="btn sm" data-mtdone="${esc(x.id)}:${x.i}">できた</button></li>`).join('')}</ul>` : ''}
   ${f}${past ? `<div class="mnweeks">${past}</div>` : open ? '' : '<p class="note">まだ記録がない。</p>'}
   <details class="rmd mtfm"${formOpen ? ' open' : ''}><summary><b>面談の型${form?.items?.length ? `（${form.items.length}項目）` : '（まだ入っていない）'}</b></summary>
    <p class="note">1行に1つ、「見出し：聞くこと」の形で貼る。次の記録から欄がこの順に並ぶ。前に残した記録は変わらない。</p>
    <label class="f">面談の型<textarea id="mtFormText" rows="6" maxlength="4000">${esc(formDraft ?? formText(form?.items))}</textarea></label><button type="button" class="btn" data-mt="form">この型にする</button></details></section>`;
}
/** 画面の打ちかけを読む（描き直しても消さないため） */
export function readDraft(box) {
  const f = box.querySelector('#mtForm');
  return { formOpen: !!box.querySelector('.mtfm')?.open, formDraft: box.querySelector('#mtFormText')?.value ?? null,
    draft: f ? { on: f.querySelector('#mtOn').value, next: f.querySelector('#mtNext').value, t: [...f.querySelectorAll('[data-mta]')].map((x) => x.value), a: [...f.querySelectorAll('[data-mtr]')].map((r) => { const [w, h, d] = r.children; return { who: w.value, what: h.value, due: d.value }; }) } : null };
}
