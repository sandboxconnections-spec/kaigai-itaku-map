// 立替の記録（v53・受付表 No.231）：レシートを撮るだけで、金額・日付・種類が入り、運営に届く
// 撮った写真は、送り終わるまでこの端末の中に残す（電波が無くても撮れる）。読み取れなかったときだけ、金額を入力してもらう
import { CUR, KINDS, counts, curOf, decided, money, parseAmount, sumYen, yen, yenOf } from '../expense.js';
import { shrinkPhoto, maskContacts } from './records.js';
import { saveDraft, loadDraft, clearDraft } from './draft.js';
import { isNetErr } from '../net.js';
import { say } from './words.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CAM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/></svg>';
const COLS = 'id,project_id,spent_on,kind,amount,currency,note,no_receipt_reason,photo_path,status,review_note,yen,paid_on,created_at';
const MAX = 10;   // 1回に選べる枚数
// C：student.js から渡してもらうもの（sb・demo・me・projects・today・project・repaint）
const X = { c: null, ready: false, list: [], rates: [], box: [], fresh: [], form: null, msg: '', ok: '', busy: false, err: '', shot: 0 };
const boxKey = () => 'expense:' + X.c.me.login_no;
const keepBox = () => (X.box.length ? saveDraft(boxKey(), X.box) : clearDraft(boxKey()));
const newId = () => 'ex' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const expenseReady = () => X.ready;

const DEMO_ROWS = (d) => [
  { id: 'exD1', project_id: 'pjD1', spent_on: d(-1), kind: 'サンプルの購入', amount: 640, currency: 'THB', note: '競合の商品 4点', photo_path: 'demo', no_receipt_reason: '', status: '確認待ち', review_note: '', yen: null, paid_on: null },
  { id: 'exD2', project_id: 'pjD1', spent_on: d(-3), kind: '交通費', amount: 120, currency: 'THB', note: '電車', photo_path: '', no_receipt_reason: '券売機で出なかった', status: '再提出', review_note: '乗った区間も書いてください', yen: null, paid_on: null },
  { id: 'exD3', project_id: 'pjD1', spent_on: d(-40), kind: '交通費', amount: 360, currency: 'THB', note: 'タクシー', photo_path: 'demo', no_receipt_reason: '', status: 'SBC', review_note: '', yen: 1620, paid_on: d(-9) }];
const DEMO_SHOT = [{ is_receipt: true, amount: 275, kind: 'サンプルの購入', what: 'みそ 2点' }, { is_receipt: true, amount: null, kind: 'その他', what: 'コピー店' }, { is_receipt: true, amount: 62, kind: '交通費', what: '電車' }];

/** 読み込む。表がまだ無い（v53 の前）ときは、入口も画面も出さない */
export async function loadExpenses(c) {
  X.c = c;
  if (c.demo) { if (!X.ready) { X.list = DEMO_ROWS(c.addDays); X.rates = [0, -31, -62].map((n) => ({ month: c.addDays(n).slice(0, 7), currency: 'THB', rate_jpy: 4.5 })); } X.ready = true; }
  else {
    const [a, b] = await Promise.all([c.sb.from('student_expenses').select(COLS).order('spent_on', { ascending: false }).order('created_at', { ascending: false }).limit(500), c.sb.from('fx_monthly').select('month,currency,rate_jpy').order('month', { ascending: false }).limit(60)]);
    if (a.error) { if (isNetErr(a.error)) throw a.error; X.ready = false; return; }
    X.ready = true; X.list = a.data; X.rates = b.error ? [] : b.data;
  }
  if (!X.box.length) { const k = await loadDraft(boxKey()); if (Array.isArray(k)) X.box = k; }
}
/** ログアウトしたとき：前の人の中身を画面に残さない（送っていない写真は、その人の番号で端末に残る） */
export function resetExpenses() { Object.assign(X, { ready: false, list: [], rates: [], box: [], fresh: [], form: null, msg: '', ok: '', err: '' }); }
export const expenseAlert = () => X.ready && (X.box.length > 0 || X.list.some((x) => x.status === '未入力' || x.status === '再提出'));
/** ホームに出す知らせ（再提出・金額の入力・まだ送れていない写真） */
export function expenseNote() {
  if (!X.ready) return '';
  const back = X.list.filter((x) => x.status === '再提出').length, no = X.list.filter((x) => x.status === '未入力').length;
  const t = [back ? `再提出の立替が${back}件` : '', no ? `金額の入力が必要な立替が${no}件` : '', X.box.length ? `まだ送れていないレシートが${X.box.length}件` : ''].filter(Boolean);
  return t.length ? `<section class="card alert"><p><b>${t.join('・')}</b>あります。</p><button type="button" class="btn sm" data-go="exp">立替の記録を開く</button></section>` : '';
}
export const expenseEntry = () => (X.ready ? `<button type="button" class="btn wide expgo" data-go="exp">${CAM}レシートを撮る（立替の記録）</button>` : '');

const tag = (x) => (x.status === '再提出' ? ['ng', '再提出'] : x.status === '未入力' ? ['ng', '金額を入力'] : x.paid_on ? ['ok', '支払い済み'] : decided(x) ? ['ok', '確認済み'] : ['wait', '確認待ち']);
const md = (d) => `${Number(d.slice(5, 7))}月${Number(d.slice(8, 10))}日`;
function row(x, fresh = false) {
  const [c, t] = tag(x), y = yenOf(x, X.rates), open = !decided(x);
  return `<li class="exrow"><div class="ext"><b>${esc(x.kind)}</b><b class="exm">${esc(money(x))}</b></div>
    <p class="note">${esc(md(x.spent_on))}${x.note ? `・${esc(x.note)}` : ''}${x.photo_path ? '' : '・レシートなし'}${y != null && x.currency !== 'JPY' ? `<span class="exy">${x.yen == null ? '約' : ''}${esc(yen(y))}</span>` : ''}</p>
    <span class="tag ${c}">${t}</span>${x.paid_on ? `<span class="note">${esc(md(x.paid_on))}</span>` : ''}${x.status === '再提出' ? `<p class="exback"><b>運営から：</b>${esc(x.review_note)}</p>` : ''}
    ${x.status === '未入力' ? `<form class="exam" data-exam="${esc(x.id)}"><label class="sr" for="am-${esc(x.id)}">金額</label><input id="am-${esc(x.id)}" inputmode="decimal" autocomplete="off" placeholder="金額（${esc(CUR[x.currency] || '')}）"><button class="btn primary">送る</button></form>` : ''}
    ${open ? `<button type="button" class="link" data-ex="edit" data-id="${esc(x.id)}">${x.status === '再提出' ? '修正して再提出する' : fresh ? '違っていたら修正する' : '修正・取り消し'}</button>` : ''}</li>`;
}
export function expenseHtml() {
  if (X.form) return formHtml();
  const fresh = X.fresh.map((id) => X.list.find((x) => x.id === id)).filter(Boolean), rest = X.list.filter((x) => !X.fresh.includes(x.id) && x.status !== '取り消し'), open = rest.filter((x) => !x.paid_on), paid = rest.filter((x) => x.paid_on);
  const live = X.list.filter(counts), n = X.box.length, noYen = live.filter((x) => !x.paid_on && yenOf(x, X.rates) == null).length;
  return `<h1 class="pt">立替の記録</h1>
  <p class="kind-hint">調査のために自分で払ったお金は、レシートを撮るだけで運営に届きます。金額・日付・種類は自動で入ります。</p>
  <label class="excam${X.busy ? ' busy' : ''}" for="exPhoto">${X.busy ? `<span role="status">読み取っています…${n > 1 ? `（残り${n}枚）` : ''}</span>` : `${CAM}<b>レシートを撮る</b><small>まとめて${MAX}枚まで選べます</small>`}</label><input type="file" id="exPhoto" accept="image/*" multiple${X.busy ? ' disabled' : ''}>
  <p class="note">お店の名前・日付・合計が写るように撮ってください。<b>名前やカードの控えは写さない</b>でください。写真は、金額を読み取るためにAIへ送ります。</p>
  <p class="exnone"><button type="button" class="link" data-ex="none">レシートがないとき</button></p>
  ${X.err ? `<p class="msg err" role="alert">${esc(X.err)}</p>` : ''}${X.ok ? `<p class="msg ok" role="status">${esc(X.ok)}</p>` : ''}
  ${n && !X.busy ? `<section class="card alert"><p><b>まだ送れていないレシートが${n}件あります。</b>写真はこのスマホに残っています。電波が戻ると、自動で送ります。</p><button type="button" class="btn sm" data-ex="send">今すぐ送る</button></section>` : ''}
  ${fresh.length ? `<section class="card exnew" aria-live="polite"><h2>${fresh.some((x) => x.status === '未入力') ? '金額だけ、入力してください' : '運営に送りました'}</h2><ul class="exlist">${fresh.map((x) => row(x, true)).join('')}</ul></section>` : ''}
  <section class="card exsum"><div><p class="note">これから戻る（目安）</p><p class="sv">${esc(yen(sumYen(live.filter((x) => !x.paid_on), X.rates)))}</p>${noYen ? `<p class="note">ほかに${noYen}件（円の額は、運営が為替を登録すると表示されます）</p>` : ''}</div><div><p class="note">今までに戻った</p><p class="sv">${esc(yen(sumYen(live.filter((x) => x.paid_on), X.rates)))}</p></div></section>
  ${rest.length ? `<section class="card">${open.length ? `<ul class="exlist">${open.map((x) => row(x)).join('')}</ul>` : '<p class="note">確認待ちの立替はありません。</p>'}${paid.length ? `<details class="mat"><summary>支払い済みの${paid.length}件を見る</summary><ul class="exlist">${paid.map((x) => row(x)).join('')}</ul></details>` : ''}</section>` : ''}`;
}
function formHtml() {
  const f = X.form, multi = X.c.projects.length > 1;
  return `<h1 class="pt">${f.id ? '立替を修正する' : 'レシートがないとき'}</h1><form class="card" id="exForm">
    ${f.photo_path ? '<p class="note">レシートから読み取った内容です。違うところだけ修正してください。</p>' : `<label class="f" for="exWhy">レシートがない理由</label><input id="exWhy" maxlength="80" placeholder="例：券売機で出なかった" value="${esc(f.no_receipt_reason)}">`}
    ${f.id ? `<label class="btn sm exre" for="exRe">${f.file ? '新しい写真を選びました' : f.photo_path ? '写真を撮り直す' : 'レシートの写真を追加する'}</label><input type="file" id="exRe" accept="image/*">` : ''}
    <span class="f" id="exKl">種類</span><div class="exkinds" role="group" aria-labelledby="exKl">${KINDS.map((k) => `<button type="button" class="btn" data-exk="${k}" aria-pressed="${k === f.kind}">${k}</button>`).join('')}</div>
    <div class="extwo"><div><label class="f" for="exAm">金額</label><input id="exAm" inputmode="decimal" autocomplete="off" value="${esc(f.amount ?? '')}"></div><div><label class="f" for="exCu">通貨</label><select id="exCu">${Object.entries(CUR).map(([k, v]) => `<option value="${k}"${k === f.currency ? ' selected' : ''}>${v}</option>`).join('')}</select></div></div>
    <label class="f" for="exDt">払った日</label><input id="exDt" type="date" max="${esc(X.c.today())}" value="${esc(f.spent_on)}">
    ${multi ? `<label class="f" for="exPj">どの企業の調査か</label><select id="exPj">${X.c.projects.map((p) => `<option value="${esc(p.project_id)}"${p.project_id === f.project_id ? ' selected' : ''}>${esc(p.client_name)}</option>`).join('')}</select>` : ''}
    <label class="f" for="exWh">何に使ったか</label><input id="exWh" maxlength="80" placeholder="例：スーパー2店を回った電車代" value="${esc(f.note)}"><p class="note">謝礼を渡した相手の名前は書かないでください。</p>
    ${X.msg ? `<p class="msg err" role="alert">${esc(X.msg)}</p>` : ''}
    <button class="btn primary wide"${X.busy ? ' disabled' : ''}>${X.busy ? '送っています…' : '送る'}</button><button type="button" class="btn wide" data-ex="close">やめる</button>
    ${f.id ? `<button type="button" class="link" data-ex="drop">${f.sure ? 'もう一度押すと、この立替を取り消します' : 'この立替を取り消す'}</button>` : ''}</form>`;
}
function readForm() { const v = (id) => document.getElementById(id)?.value; const f = X.form; if (!f || v('exAm') == null) return; f.amount = v('exAm'); f.currency = v('exCu'); f.spent_on = v('exDt') || f.spent_on; f.note = v('exWh').trim(); if (v('exPj') != null) f.project_id = v('exPj'); if (v('exWhy') != null) f.no_receipt_reason = v('exWhy').trim(); }

const b64of = (blob) => new Promise((ok, ng) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => ng(r.error); r.readAsDataURL(blob); });
const dupErr = (e) => /exists|duplicate|23505|409/i.test(`${e?.message || ''} ${e?.code || ''} ${e?.statusCode || ''}`);
/** 端末に残した1枚を送る：読み取り → 写真を置く → 行を入れる。途中で切れても、続きから送れる（同じものが2つできない） */
async function sendOne(it) {
  const c = X.c;
  if (c.demo) { await new Promise((r) => setTimeout(r, 500)); const a = DEMO_SHOT[X.shot++ % 3]; X.list.unshift({ id: it.id, project_id: it.project_id, spent_on: it.day, kind: a.kind, amount: a.amount, currency: it.currency, note: a.what, no_receipt_reason: '', photo_path: 'demo', status: a.amount == null ? '未入力' : '確認待ち', review_note: '', yen: null, paid_on: null }); return; }
  if (!it.ai) {
    const r = await c.sb.functions.invoke('ocr-extract', { body: { mode: 'receipt', image_base64: await b64of(it.blob), media_type: 'image/jpeg', country_hint: it.country } });
    if (r.error && isNetErr(r.error)) throw r.error;
    it.ai = r.error || r.data?.error ? {} : r.data; await keepBox();   // 読み取れなくても止めない。金額は学生が入力する
  }
  if (!it.up) { const u = await c.sb.storage.from('student-photos').upload(it.path, it.blob, { contentType: 'image/jpeg', upsert: false }); if (u.error && !dupErr(u.error)) throw u.error; it.up = true; await keepBox(); }
  const a = it.ai; const { error } = await c.sb.from('student_expenses').insert({ id: it.id, student_id: c.me.id, project_id: it.project_id, spent_on: a.date || it.day, kind: KINDS.includes(a.kind) ? a.kind : 'その他', amount: a.amount ?? null, currency: a.currency || it.currency, note: maskContacts(a.what || '').slice(0, 80), photo_path: it.path, ai_read: a });
  if (error && !dupErr(error)) throw error;
}
/** 送っていない分を、古い順に全部送る */
export async function flushExpenses() {
  if (X.busy || !X.ready || !X.box.length) return;
  X.busy = true; X.err = ''; X.c.repaint(); const done = [];
  try { while (X.box.length) { const it = X.box[0]; await sendOne(it); done.push(it.id); X.box.shift(); await keepBox(); X.c.repaint(); } }
  catch (e) { X.err = isNetErr(e) ? '' : `送れませんでした：${say(e.message || '')}`; }
  X.busy = false; if (done.length) { X.fresh = [...done, ...X.fresh]; await loadExpenses(X.c).catch(() => {}); } X.c.repaint();
}
async function addPhotos(files) {
  const c = X.c, p = c.project(); X.ok = ''; X.err = ''; X.fresh = []; let ng = 0;
  for (const f of [...files].slice(0, MAX)) {
    try { const s = await shrinkPhoto(f); const id = newId(); X.box.push({ id, blob: s.blob, path: `${c.me.id}/receipts/${id}.jpg`, day: c.today(), project_id: p?.project_id || null, country: p?.country || '', currency: curOf(p?.country), up: false, ai: null }); }
    catch { ng += 1; }
  }
  const more = files.length > MAX ? `1回に送れるのは${MAX}枚までです。残りの${files.length - MAX}枚は、もう一度選んでください。` : '';
  if (X.box.length && (await keepBox()) === false) X.err = '写真をこのスマホに残せませんでした。送り終わるまで、画面を閉じないでください。';
  const msg = [ng ? `開けない写真が${ng}枚ありました。` : '', more].filter(Boolean).join(''); await flushExpenses(); if (msg) { X.err = [msg, X.err].filter(Boolean).join(' '); c.repaint(); }
}
async function update(id, doc) {
  const c = X.c; if (c.demo) { const x = X.list.find((y) => y.id === id); Object.assign(x, doc, { status: doc.status === '取り消し' ? '取り消し' : '確認待ち', review_note: '' }); return; }
  const { data, error } = await c.sb.from('student_expenses').update(doc).eq('id', id).select('id'); if (error) throw error; if (!data.length) throw new Error('この立替は、もう修正できません。'); await loadExpenses(c);
}
async function saveForm() {
  const c = X.c, f = X.form; readForm(); const amount = parseAmount(f.amount);
  const lack = [amount == null ? '金額' : '', !f.note ? '何に使ったか' : '', !f.photo_path && !f.file && !f.no_receipt_reason ? 'レシートがない理由' : ''].filter(Boolean);
  if (lack.length) { X.msg = `まだ入っていません：${lack.join('・')}`; c.repaint(); return; }
  X.busy = true; X.msg = ''; c.repaint();
  try {
    const doc = { kind: f.kind, amount, currency: f.currency, spent_on: f.spent_on, project_id: f.project_id || null, note: maskContacts(f.note).slice(0, 80), no_receipt_reason: maskContacts(f.no_receipt_reason || '').slice(0, 80) };
    if (f.file && !c.demo) { const path = `${c.me.id}/receipts/${newId()}.jpg`; const s = await shrinkPhoto(f.file); const u = await c.sb.storage.from('student-photos').upload(path, s.blob, { contentType: 'image/jpeg', upsert: false }); if (u.error) throw u.error; doc.photo_path = path; } else if (f.file) doc.photo_path = 'demo';
    if (f.id) await update(f.id, doc);
    else if (c.demo) X.list.unshift({ ...doc, id: newId(), photo_path: '', status: '確認待ち', review_note: '', yen: null, paid_on: null });
    else { const { error } = await c.sb.from('student_expenses').insert({ id: f.newId, student_id: c.me.id, ...doc }); if (error && !dupErr(error)) throw error; await loadExpenses(c); }
    X.ok = f.id ? '修正して送りました。' : '運営に送りました。'; X.fresh = X.fresh.filter((x) => x !== f.id); X.form = null;
  } catch (e) { X.msg = isNetErr(e) ? '送れませんでした。電波のよい所で、もう一度「送る」を押してください。' : say(e.message || '送れませんでした。'); }
  X.busy = false; c.repaint();
}
/** この画面の中のクリック・入力。自分の分を扱ったら true */
export async function onExpense(e) {
  const t = e.target, b = t.closest?.('[data-ex],[data-exk]');
  if (e.type === 'change' && t.id === 'exPhoto') { const fs = [...t.files]; t.value = ''; if (fs.length) await addPhotos(fs); return true; }
  if (e.type === 'change' && t.id === 'exRe') { readForm(); X.form.file = t.files[0] || null; X.c.repaint(); return true; }
  if (e.type === 'submit' && t.id === 'exForm') { e.preventDefault(); if (!X.busy) await saveForm(); return true; }
  if (e.type === 'submit' && t.dataset.exam) {
    e.preventDefault(); const inp = t.querySelector('input'), v = parseAmount(inp.value); if (v == null) { inp.setAttribute('aria-invalid', 'true'); inp.focus(); return true; }
    t.querySelector('button').disabled = true; try { await update(t.dataset.exam, { amount: v }); X.ok = ''; X.err = ''; } catch (err) { X.err = isNetErr(err) ? '送れませんでした。電波のよい所で、もう一度送ってください。' : say(err.message); } X.c.repaint(); return true;
  }
  if (e.type !== 'click' || !b) return false;
  if (b.dataset.exk) { readForm(); X.form.kind = b.dataset.exk; X.c.repaint(); return true; }
  const k = b.dataset.ex; X.msg = ''; const p = X.c.project();
  if (k === 'send') { await flushExpenses(); return true; }
  if (k === 'none') { X.ok = ''; X.form = { id: '', newId: newId(), photo_path: '', no_receipt_reason: '', kind: '交通費', amount: '', currency: curOf(p?.country), spent_on: X.c.today(), project_id: p?.project_id || '', note: '' }; }
  else if (k === 'edit') { const x = X.list.find((y) => y.id === b.dataset.id); if (!x) return true; X.ok = ''; X.form = { ...x, file: null }; }
  else if (k === 'close') X.form = null;
  else if (k === 'drop') {
    readForm(); if (!X.form.sure) { X.form.sure = true; X.c.repaint(); return true; }
    try { await update(X.form.id, { status: '取り消し' }); X.ok = '取り消しました。'; X.fresh = X.fresh.filter((y) => y !== X.form.id); X.form = null; } catch (err) { X.msg = isNetErr(err) ? '取り消せませんでした。電波のよい所で、もう一度押してください。' : say(err.message); }
  }
  X.c.repaint(); window.scrollTo(0, 0); return true;
}
