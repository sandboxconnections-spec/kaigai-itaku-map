// まとめて課題を付ける：課題（調査計画の行）が付いていない記録と値札の写真を、企業ごとに一覧で見て、選んだ分に一度に付ける
// おすすめは文から推したもの（plan_match.js）。画面を開いただけ・おすすめが出ただけでは保存しない。人が選んだ分だけを保存する
// 変えるのは「どの課題の記録か」だけ。確認の状況（未確認・確認済み）は変えない
import { esc } from './worldmap.js';
import { suggestPlan, looksReport } from './plan_match.js';

/** おすすめの課題ごとに分ける。計画の順に並べ、おすすめが出ない記録は最後 */
export function groupRows(records, items) {
  const by = new Map(items.map((x) => [x.id, []])); const none = [];
  for (const r of [...records].sort((a, b) => (a.recorded_on || '').localeCompare(b.recorded_on || ''))) {
    // 値札の写真は、商品名からではなく、店頭で価格を調べる課題に分ける
    const s = suggestPlan(r._obs ? { kind: '店頭調査', findings: '価格 売場 棚' } : r, items); (s ? by.get(s.id) : none).push(r);
  }
  const g = items.filter((x) => by.get(x.id).length).map((x) => ({ item: x, rows: by.get(x.id) }));
  return none.length ? [...g, { item: null, rows: none }] : g;
}
/** 選んだ記録を、課題ごとに分ける。課題が決まっていない記録は missing に入れ、保存しない */
export function toSave(sel, pick) {
  const by = new Map(); const missing = [];
  for (const id of sel) { const k = pick.get(id); if (!k) missing.push(id); else by.set(k, [...(by.get(k) || []), id]); }
  return { by, missing, n: [...by.values()].reduce((t, a) => t + a.length, 0) };
}

const S = { pid: '', sel: new Set(), pick: new Map(), undo: null, msg: '', busy: false };
let C = null;
const $ = (s) => document.querySelector(s);
const label = (x) => `${x.kind}${x.target ? `・${x.target}` : ''}：${x.topic}`;

/** ctx：projects()＝[{id,name,rows}]（課題が付いていない記録がある調査）・items(pid)・done(item)・meta(r)・tag(ids, to, from)＝変えられた id・close() */
export function openBulk(ctx, pid) {
  C = ctx; const list = C.projects(); if (!list.length) return;
  Object.assign(S, { pid: list.some((p) => p.id === pid) ? pid : list[0].id, sel: new Set(), pick: new Map(), undo: null, msg: '', busy: false });
  let d = $('#dBulk');
  if (!d) {
    d = document.createElement('dialog'); d.id = 'dBulk'; d.className = 'wide'; d.setAttribute('aria-label', 'まとめて課題を付ける'); document.body.appendChild(d);
    d.addEventListener('close', () => C.close());
    d.addEventListener('cancel', (e) => { if (S.busy) e.preventDefault(); });
    d.addEventListener('click', onClick); d.addEventListener('change', onChange);
  }
  paint(); d.showModal();
}
function paint(keep) {
  const d = $('#dBulk'); const top = keep ? d.scrollTop : 0; const list = C.projects(); const cur = list.find((p) => p.id === S.pid);
  const head = `<div class="dhead"><h2>まとめて課題を付ける</h2><button type="button" class="btn" data-bx aria-label="閉じる">×</button></div>`;
  const tabs = list.length ? `<div class="chips bkco" aria-label="参加企業">${list.map((p) => `<button type="button" class="chip" data-bco="${esc(p.id)}" aria-pressed="${p.id === S.pid}">${esc(p.name)} ${p.rows.length}件</button>`).join('')}</div>` : '';
  const undo = S.undo ? '<button type="button" class="btn" data-bundo>元に戻す</button>' : '';
  if (!cur) {
    d.innerHTML = `${head}${tabs}<p>${list.length ? 'この調査の記録には、すべて課題が付いた。上から次の企業を選べる。' : '課題が付いていない記録はもうない。'}</p><p class="note" id="bkMsg" role="status">${esc(S.msg)}</p><div class="row dfoot"><button type="button" class="btn primary" data-bx>一覧に戻る</button>${undo}</div>`; return;
  }
  const items = C.items(S.pid); const groups = groupRows(cur.rows, items);
  for (const g of groups) for (const r of g.rows) if (!S.pick.has(r.id)) S.pick.set(r.id, g.item?.id || '');
  const opts = (v) => `<option value="">課題を選ぶ</option>${items.map((x) => `<option value="${esc(x.id)}"${x.id === v ? ' selected' : ''}>${esc(label(x))}（${C.done(x)}/${x.goal}）</option>`).join('')}`;
  const row = (r) => { const t = String(r.findings || '（分かったことが空）'); const long = t.length > 90;
    return `<li data-brow="${esc(r.id)}"><label class="bkck"><input type="checkbox" data-bsel="${esc(r.id)}"${S.sel.has(r.id) ? ' checked' : ''}><span class="bkmeta">${esc(C.meta(r))}</span></label>
      <div class="bktx">${long ? `<details><summary>${esc(t.slice(0, 90))}…<span class="linkish">全文</span></summary><p>${esc(t)}</p></details>` : `<p>${esc(t)}</p>`}${!r._obs && looksReport(t) ? '<p class="note warn">活動報告の文に見える。調査の記録でなければ、「続けて確認する」で再提出を依頼する。</p>' : ''}</div>
      <select data-bpick="${esc(r.id)}" aria-label="この記録の課題">${opts(S.pick.get(r.id))}</select></li>`; };
  d.innerHTML = `${head}
    <p class="note">選んだ記録・値札の写真に課題を付けると、調査計画の実績に入る。<b>「確認済み」にはならない</b>（確認は「続けて確認する」で行う）。おすすめは文から推したもの。違うときは選び直す。</p>
    ${tabs}${C.dup?.(S.pid) || ''}
    <div class="bkall"><label class="f" for="bkTo">選んだ記録を、まとめて同じ課題にする</label><div class="row"><select id="bkTo">${opts('')}</select><button type="button" class="btn" data-bto>この課題にする</button></div></div>
    ${groups.map((g, i) => `<section class="bkg"><div class="bkh"><h3>${g.item ? `おすすめ：${esc(label(g.item))}` : 'おすすめが出ない記録'} <small>${g.rows.length}件</small></h3><button type="button" class="chip" data-bg="${i}">この${g.rows.length}件を選ぶ</button></div><ul>${g.rows.map(row).join('')}</ul></section>`).join('')}
    <div class="dfoot bkfoot"><p class="note" id="bkMsg" role="status">${esc(S.msg)}</p><div class="row"><button type="button" class="btn primary" data-bsave></button><button type="button" class="btn ghost" data-bclear>選択を外す</button>${undo}</div></div>`;
  d.scrollTop = top; sync();
}
// 選んだ数とボタンだけを直す（一覧は作り直さない。見ていた場所を動かさないため）
function sync() {
  const d = $('#dBulk'); const { missing, n } = toSave(S.sel, S.pick);
  d.querySelectorAll('[data-bsel]').forEach((x) => { x.checked = S.sel.has(x.dataset.bsel); x.closest('li').classList.toggle('on', x.checked); });
  d.querySelectorAll('[data-bpick]').forEach((x) => { x.value = S.pick.get(x.dataset.bpick) || ''; });
  d.querySelectorAll('[data-bg]').forEach((b) => { const ids = idsIn(b); const all = ids.every((id) => S.sel.has(id)); b.setAttribute('aria-pressed', all); b.textContent = all ? 'この選択を外す' : `この${ids.length}件を選ぶ`; });
  const s = d.querySelector('[data-bsave]'); if (s) { s.textContent = n ? `${n}件に課題を付ける` : '付ける記録を選ぶ'; s.disabled = !n || S.busy; }
  const c = d.querySelector('[data-bclear]'); if (c) c.hidden = !S.sel.size;
  const m = $('#bkMsg'); if (m) m.textContent = missing.length ? `選んだ記録のうち ${missing.length}件は、課題がまだ決まっていない（付けずに残る）。` : S.msg;
}
const idsIn = (b) => [...b.closest('.bkg').querySelectorAll('[data-bsel]')].map((x) => x.dataset.bsel);
function onChange(e) {
  const c = e.target.closest('[data-bsel]'); if (c) { if (c.checked) S.sel.add(c.dataset.bsel); else S.sel.delete(c.dataset.bsel); S.msg = ''; sync(); return; }
  const p = e.target.closest('[data-bpick]'); if (p) { S.pick.set(p.dataset.bpick, p.value); if (p.value) S.sel.add(p.dataset.bpick); else S.sel.delete(p.dataset.bpick); S.msg = ''; sync(); }
}
async function onClick(e) {
  const t = (s) => e.target.closest(s); if (S.busy) return;
  if (t('[data-bx]')) { $('#dBulk').close(); return; }
  const dp = t('[data-dup]'); if (dp) { C.merge(dp.dataset.dup, () => { S.pick.clear(); S.sel.clear(); S.undo = null; if ($('#dBulk').open) paint(); }); return; }
  const co = t('[data-bco]'); if (co) { S.pid = co.dataset.bco; S.sel.clear(); S.msg = ''; paint(); return; }
  const g = t('[data-bg]'); if (g) { const ids = idsIn(g); const all = ids.every((id) => S.sel.has(id)); ids.forEach((id) => (all ? S.sel.delete(id) : S.sel.add(id))); S.msg = ''; sync(); return; }
  if (t('[data-bclear]')) { S.sel.clear(); S.msg = ''; sync(); return; }
  if (t('[data-bto]')) {
    const v = $('#bkTo').value; const m = $('#bkMsg');
    if (!S.sel.size) { m.textContent = '先に、下の一覧で記録を選ぶ。'; return; } if (!v) { m.textContent = '課題を選ぶ。'; return; }
    S.sel.forEach((id) => S.pick.set(id, v)); S.msg = ''; sync(); return;
  }
  if (t('[data-bsave]')) { await save(toSave(S.sel, S.pick).by, null); return; }
  if (t('[data-bundo]')) await save(S.undo, 'undo');
}
async function save(by, undo) {
  if (!by?.size) return;
  S.busy = true; $('#dBulk').querySelectorAll('button,select,input').forEach((x) => { x.disabled = true; });
  const did = new Map(); let n = 0, want = 0, err = '';
  // 課題ごとに一度に保存する。ほかの人が先に直した記録は変えない（変えられた分だけが返る）
  for (const [item, ids] of by) {
    want += ids.length;
    try { const ok = await C.tag(ids, undo ? null : item, undo ? item : null); n += ok.length; if (ok.length) did.set(item, ok); ok.forEach((id) => { S.sel.delete(id); if (undo) S.pick.delete(id); }); } catch (e) { err = e.message || '通信できなかった'; if (e.done?.length) { n += e.done.length; did.set(item, e.done); e.done.forEach((id) => { S.sel.delete(id); if (undo) S.pick.delete(id); }); } break; }
  }
  if (undo) { if (err) did.forEach((ids, item) => { const left = S.undo.get(item).filter((id) => !ids.includes(id)); if (left.length) S.undo.set(item, left); else S.undo.delete(item); }); else S.undo = null; } else if (n) S.undo = did;
  S.busy = false;
  S.msg = `${undo ? `${n}件を、課題が付いていない状態に戻した。` : `${n}件に課題を付けた。`}${err ? `残りは保存できなかった：${err}` : n < want ? `${want - n}件は、ほかの人が先に直したので変えていない。` : ''}`;
  if (undo) { const l = C.projects(); const back = l.find((p) => p.rows.some((r) => [...did.values()].flat().includes(r.id))); if (back) S.pid = back.id; }
  paint(true);
}
