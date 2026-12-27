// 重なっている課題をまとめる：調査計画の中で、同じことを調べる課題を見つけて並べ、人が選んで1つにする（運営だけ）
// 見つけ方は plan_match.js の overlapGroups。選んであるのは案で、ボタンを押すまで何も変わらない
// 保存は DB の merge_plan_items（v41）が1回で行う：記録・写真・学生に出した課題・提出の状況を移してから、消すほうの行を消す。undo_plan_merge で戻せる
import { esc } from './worldmap.js';
import { overlapGroups } from './plan_match.js';

const $ = (s) => document.querySelector(s);
const S = { pid: '', busy: false, msg: '', goals: new Map() };
let C = null;

/** ctx：name(pid)・items(pid)・done(item)・assigns(item)＝学生に出した課題の数・merges(pid)＝まとめた記録（新しい順）・merge(keep, drop[], goal)・undo(id)・close() */
export function openMerge(ctx, pid) {
  C = ctx; Object.assign(S, { pid, busy: false, msg: '' });
  let d = $('#dMerge');
  if (!d) {
    d = document.createElement('dialog'); d.id = 'dMerge'; d.className = 'wide'; d.setAttribute('aria-label', '重なっている課題をまとめる'); document.body.appendChild(d);
    d.addEventListener('close', () => C.close()); d.addEventListener('cancel', (e) => { if (S.busy) e.preventDefault(); });
    d.addEventListener('click', onClick); d.addEventListener('change', onChange);
  }
  paint(); d.showModal();
}
const label = (x) => `${x.kind}${x.target ? `・${x.target}` : ''}`;
const count = (x) => { const n = C.done(x), a = C.assigns(x); return `記録 ${n}件${a ? `・学生に出した課題 ${a}件` : ''}`; };
function paint() {
  const d = $('#dMerge'); const items = C.items(S.pid); const groups = overlapGroups(items, C.done); const past = C.merges(S.pid);
  d.innerHTML = `<div class="dhead"><h2>重なっている課題をまとめる <small>${esc(C.name(S.pid))}</small></h2><button type="button" class="btn" data-mx aria-label="閉じる">×</button></div>
    ${groups.length ? '<p class="note">同じことを調べる課題が2つ以上あると、目標の件数が二重になり、記録も分かれる。残す課題を1つ選び、まとめる課題に印を付ける。別の調べなら、印を外して残す。<b>印は文から推した案。ボタンを押すまで何も変わらない</b>。</p>' : '<p>重なっている課題は見つからない。</p>'}
    <p class="note mgmsg" id="mgMsg" role="status">${esc(S.msg)}</p>
    ${groups.map((g, i) => `<section class="mgg" data-mg="${i}"><h3>${esc(g.rows[0].kind)}の課題 ${g.rows.length}つ</h3><ul>${g.rows.map((x) => `<li data-mid="${esc(x.id)}">
        <div class="mgt"><b>${esc(x.topic || '（調べることが空）')}</b><small>${esc(label(x))}｜目標 ${x.goal}件｜${esc(count(x))}</small></div>
        <div class="mgc"><label><input type="radio" name="mk${i}" value="${esc(x.id)}"${x.id === g.keep ? ' checked' : ''}> 残す</label><label><input type="checkbox" data-mdrop value="${esc(x.id)}"${g.drop.includes(x.id) ? ' checked' : ''}> まとめる</label></div></li>`).join('')}</ul>
      <div class="mgf"><label class="f">残す課題の目標（件）<input type="number" min="0" max="999" data-mgoal value="${items.find((x) => x.id === g.keep).goal}"></label><p class="note" data-msum></p><button type="button" class="btn primary" data-mgo></button></div></section>`).join('')}
    ${past.length ? `<details class="mgpast"${groups.length ? '' : ' open'}><summary>これまでにまとめた課題（${past.length}回）</summary><ul>${past.map((m) => `<li><div><b>${esc(items.find((x) => x.id === m.keep_id)?.topic || m.keep_before?.topic || '')}</b> へ、${m.dropped.map((x) => `「${esc(x.topic)}」`).join('')}をまとめた<small>${esc(String(m.made_at || '').slice(0, 10).replaceAll('-', '/'))}</small></div><button type="button" class="btn sm" data-mundo="${esc(m.id)}">元に戻す</button></li>`).join('')}</ul></details>` : ''}
    <div class="row dfoot"><button type="button" class="btn" data-mx>閉じる</button></div>`;
  d.querySelectorAll('[data-mg]').forEach(sync);
}
const read = (sec) => { const keep = sec.querySelector('input[type=radio]:checked')?.value || ''; return { keep, drop: [...sec.querySelectorAll('[data-mdrop]:checked')].map((x) => x.value).filter((id) => id !== keep), goal: Number(sec.querySelector('[data-mgoal]').value) }; };
// 選びかたに合わせて、印・合計・ボタンの文を直す
function sync(sec) {
  const { keep, drop } = read(sec); const items = C.items(S.pid); const of = (id) => items.find((x) => x.id === id);
  sec.querySelectorAll('li[data-mid]').forEach((li) => { const c = li.querySelector('[data-mdrop]'); const me = li.dataset.mid === keep; c.disabled = me; if (me) c.checked = false; li.classList.toggle('keep', me); li.classList.toggle('drop', c.checked); });
  const n = drop.reduce((a, id) => a + C.done(of(id)), 0), a = drop.reduce((t, id) => t + C.assigns(of(id)), 0);
  sec.querySelector('[data-msum]').textContent = drop.length ? `いまの目標は合わせて ${[keep, ...drop].reduce((t, id) => t + (of(id)?.goal || 0), 0)}件。${n || a ? `記録 ${n}件${a ? `・学生に出した課題 ${a}件` : ''}は、残す課題に移る。` : 'まとめる課題には、まだ記録が無い。'}` : 'まとめる課題に印を付ける。';
  const b = sec.querySelector('[data-mgo]'); b.textContent = drop.length ? `${drop.length}つを、残す課題にまとめる` : 'まとめる課題を選ぶ'; b.disabled = !drop.length || S.busy;
}
function onChange(e) {
  const sec = e.target.closest('[data-mg]'); if (!sec) return;
  if (e.target.type === 'radio') sec.querySelector('[data-mgoal]').value = C.items(S.pid).find((x) => x.id === e.target.value)?.goal ?? 1;
  sync(sec);
}
async function onClick(e) {
  if (S.busy) return;
  if (e.target.closest('[data-mx]')) { $('#dMerge').close(); return; }
  const go = e.target.closest('[data-mgo]');
  if (go) {
    const sec = go.closest('[data-mg]'); const { keep, drop, goal } = read(sec);
    if (!Number.isInteger(goal) || goal < 0 || goal > 999 || sec.querySelector('[data-mgoal]').value === '') { sec.querySelector('[data-msum]').textContent = '目標は0〜999件で入れる。'; return; }
    await run(() => C.merge(keep, drop, goal), `${drop.length}つの課題をまとめた。下の「これまでにまとめた課題」から戻せる。`); return;
  }
  const un = e.target.closest('[data-mundo]'); if (un) await run(() => C.undo(un.dataset.mundo), 'まとめる前に戻した。');
}
async function run(f, ok) {
  S.busy = true; $('#dMerge').querySelectorAll('button,input').forEach((x) => { x.disabled = true; });
  try { await f(); S.msg = ok; } catch (err) { S.msg = `できなかった：${err.message || '通信できない'}`; }
  S.busy = false; paint(); $('#mgMsg').scrollIntoView({ block: 'nearest' });
}
