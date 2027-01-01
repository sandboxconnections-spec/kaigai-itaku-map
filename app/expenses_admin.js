// 立替経費（v53・受付表 No.231・232）：運営の画面。学生が撮ったレシートを確かめて、だれが持つかを決め、支払い済みにする。今までの精算もここで見る
// 協力会社（partner）には出さない。振込先の口座は持たない。決まりと計算は expense.js
import { CUR, asCosts, csvRows, decided, edited, groupBy, missingRates, money, totals, twins, yen, yenOf } from './expense.js';
import { toCsv } from './survey_core.js';
import { esc } from './worldmap.js';

const E = { ctx: null, ready: null, list: [], rates: [], students: [], projects: [], tab: 'check', by: 'month', fy: 'すべて', open: '', ask: '', sure: '', msg: '', err: '', el: null, css: false, demoOn: false };
const CSS = `.exseg{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 14px}.exseg .chip{min-height:44px;font-weight:700;padding:6px 16px}
.exit{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 16px;border-top:1px solid var(--line);padding:14px 0}.exit:first-of-type{border-top:0}.exit .r{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.exit .r b{font-size:18px;display:block}.exit .full{grid-column:1/-1}.exit .row{margin:0;flex-wrap:wrap}
.exit img{max-width:min(420px,100%);max-height:70vh;border:1px solid var(--line);border-radius:8px;display:block}
.extot{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:0 0 14px}.extot div{border:1px solid var(--line);border-radius:12px;padding:12px;background:#fff}.extot .m{background:var(--ink);color:#fff;border-color:var(--ink)}.extot b{display:block;font-size:22px;white-space:nowrap;font-variant-numeric:tabular-nums}.extot .m b{font-size:28px}.extot .m span{color:#fff}
.exg{display:block;width:100%;text-align:left;font:inherit;color:inherit;background:none;border:0;border-top:1px solid var(--line);padding:12px 0;cursor:pointer;min-height:44px}.exg .t{display:flex;justify-content:space-between;gap:12px}.exg .t b{white-space:nowrap;font-variant-numeric:tabular-nums}.exg i{display:block;height:8px;border-radius:4px;background:var(--line);margin:6px 0;overflow:hidden}.exg i u{display:block;height:100%;background:var(--pri,#2C6A7C)}
.exln{display:flex;justify-content:space-between;align-items:center;gap:12px;border-top:1px solid var(--line);padding:10px 0}.exln:first-of-type{border-top:0}.exln>span{min-width:0;flex:1 1 auto}.exln>b{flex:none;white-space:nowrap;font-variant-numeric:tabular-nums}.exsub{padding:0 14px 6px;background:var(--soft,#F4F6F7);border-radius:10px;margin:0 0 10px}
.exfx{display:flex;flex-wrap:wrap;gap:12px;align-items:end}.exfx input{width:130px}.expay{display:flex;flex-wrap:wrap;gap:8px;align-items:end}
@media (max-width:640px){.extot{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.extot div{padding:10px}.extot b{font-size:18px}.extot .m{grid-column:1/-1}.exit .row .btn{flex:1 1 44%}.exfx label,.exfx input{width:100%}}`;
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const addDays = (n) => new Date(Date.now() + 9 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const stu = (id) => E.students.find((s) => s.id === id)?.display_name || '（表示名なし）';
const co = (id) => (id ? E.projects.find((p) => p.id === id)?.client_name || '（企業なし）' : '（企業なし）');
const ym = (m) => `${m.slice(0, 4)}年${Number(m.slice(5))}月`, md = (d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const fyOf = (d) => Number(d.slice(0, 4)) - (Number(d.slice(5, 7)) < 4 ? 1 : 0);
const unit = (c) => (c === 'VND' || c === 'IDR' ? 1000 : 1);   // ドンとルピアは1,000単位で入れる

function demoData(ctx) {
  const P0 = 'pjs2', x = (id, s, d, kind, amount, currency, note, status, yen_ = null, paid = null, o = {}) => ({ id, student_id: s, project_id: P0, spent_on: addDays(d), kind, amount, currency, note, no_receipt_reason: '', photo_path: 'demo', ai_read: {}, status, review_note: '', yen: yen_, paid_on: paid, created_at: addDays(d), ...o });
  E.list = [x('exA1', 'stD1', -1, 'サンプルの購入', 640, 'THB', '競合の商品 4点', '確認待ち'), x('exA2', 'stD1', -2, '交通費', 120, 'THB', '電車', '確認待ち', null, null, { photo_path: '', no_receipt_reason: '券売機で出なかった' }), x('exA3', 'stD2', -3, '聞き取りの謝礼', 450000, 'VND', 'お菓子 3人分', '企業', 2700),
    x('exA4', 'stD1', -5, '交通費', 85, 'THB', '電車', 'SBC', 383), x('exA5', 'stD1', -36, 'サンプルの購入', 1480, 'THB', '調味料 6点', '企業', 6660, addDays(-20)), x('exA6', 'stD2', -40, '交通費', 310000, 'VND', '配車アプリ', 'SBC', 1860, addDays(-20)), x('exA7', 'stD1', -70, '交通費', 540, 'THB', '電車・バス', 'SBC', 2430, addDays(-50))];
  E.rates = [0, -1, -2, -3].flatMap((n) => { const m = addDays(n).slice(0, 7); return [{ month: m, currency: 'THB', rate_jpy: 4.5 }, { month: m, currency: 'VND', rate_jpy: 0.006 }]; }).filter((r, i, a) => a.findIndex((y) => y.month === r.month && y.currency === r.currency) === i);
  E.demoOn = true;
}
/** 読み込む。表がまだ無い（v53 の前）・運営でないときは ready=false（どこにも出さない） */
async function load(ctx) {
  E.ctx = ctx; if (!ctx.internal()) { E.ready = false; return false; }
  if (ctx.demo) { if (!E.demoOn) demoData(ctx); E.ready = true; return true; }
  const out = []; for (let i = 0; ; i += 1000) {   // 1回に読める行に上限があるので、終わりまで読む
    const { data, error } = await ctx.sb.from('student_expenses').select('*').order('spent_on', { ascending: false }).order('id').range(i, i + 999);
    if (error) { if (/does not exist|schema cache/.test(error.message)) { E.ready = false; return false; } throw new Error(error.message); }
    out.push(...data); if (data.length < 1000) break;
  }
  const fx = await ctx.sb.from('fx_monthly').select('*').order('month', { ascending: false }).limit(1000); if (fx.error) throw new Error(fx.error.message);
  E.list = out; E.rates = fx.data; E.ready = true; return true;
}
/** ホームの「今日やること」：確認待ちの件数と、まだ返していない金額 */
export async function summary(ctx) { return (await load(ctx)) ? { wait: E.list.filter((x) => x.status === '確認待ち').length, due: totals(E.list, E.rates).due, dueN: E.list.filter((x) => decided(x) && !x.paid_on).length } : null; }
/** 「コストと成果」に足す費用の行（SBC が持つ分だけ） */
export async function costRows(ctx) { return (await load(ctx)) ? asCosts(E.list) : []; }

async function call(fn, demo) { if (E.ctx.demo) { demo(); return; } const { error } = await fn(E.ctx.sb); if (error) throw new Error(error.message); await load(E.ctx); }
const review = (id, to, note = '') => call((sb) => sb.rpc('review_expense', { p_id: id, p_to: to, p_note: note }), () => { const x = E.list.find((y) => y.id === id); const y = decided(x) ? x.yen : yenOf(x, E.rates); if (['SBC', '企業'].includes(to) && y == null) throw new Error('その月の為替がまだ入っていない'); Object.assign(x, { status: to, review_note: note, yen: ['SBC', '企業'].includes(to) ? y : null }); });
const pay = (ids, on) => call((sb) => sb.rpc('pay_expenses', { p_ids: ids, p_on: on }), () => E.list.filter((x) => ids.includes(x.id)).forEach((x) => { x.paid_on = on; }));
const saveRates = (rows) => call((sb) => sb.from('fx_monthly').upsert(rows.map((r) => ({ ...r, updated_by: E.ctx.email() || '', updated_at: new Date().toISOString() })), { onConflict: 'month,currency' }), () => { for (const r of rows) { const o = E.rates.find((y) => y.month === r.month && y.currency === r.currency); if (o) o.rate_jpy = r.rate_jpy; else E.rates.push(r); } });

function item(x) {
  const y = yenOf(x, E.rates), tw = twins(x, E.list), ai = edited(x);
  return `<article class="exit" data-exid="${esc(x.id)}"><div><b>${esc(stu(x.student_id))}・${esc(x.kind)}</b><br><span class="note">${esc(md(x.spent_on))}${x.note ? `・${esc(x.note)}` : ''}｜${esc(co(x.project_id))}</span>
    ${x.photo_path ? '' : `<p class="note"><b>レシートなし：</b>${esc(x.no_receipt_reason)}</p>`}${ai ? `<p class="note"><b>金額を学生が直した：</b>読み取りは ${esc(money({ amount: x.ai_read.amount, currency: x.ai_read.currency || x.currency }))}</p>` : ''}${tw.length ? `<p class="note warn">同じ日・同じ金額の立替が、ほかに${tw.length}件あります。二重に送っていないか確かめてください。</p>` : ''}</div>
   <div class="r"><b>${esc(money(x))}</b><span class="note">${y == null ? '為替がまだ' : `約${esc(yen(y))}`}</span></div>
   ${x.photo_path ? `<div class="full"><button type="button" class="btn sm" data-expic="${esc(x.photo_path)}">レシートを見る</button></div>` : ''}
   ${E.ask === x.id ? `<form class="row full" data-exback="${esc(x.id)}"><input id="exNote" maxlength="200" aria-label="再提出の理由" placeholder="例：金額が読めるように撮り直してください" style="flex:1 1 260px"><button class="btn primary">再提出を頼む</button><button type="button" class="btn" data-exact="noask">やめる</button></form>`
    : `<div class="row full"><button type="button" class="btn primary" data-exok="SBC"${y == null ? ' disabled' : ''}>SBCが持つ</button><button type="button" class="btn primary" data-exok="企業"${y == null ? ' disabled' : ''}>企業に請求</button><button type="button" class="btn" data-exact="ask">再提出を頼む</button></div>`}</article>`;
}
const rateInputs = (month, curs) => `<form class="exfx" data-exfx="${esc(month)}"><b>${esc(ym(month))}</b>${curs.map((c) => { const r = E.rates.find((y) => y.month === month && y.currency === c); return `<label>${unit(c) > 1 ? '1,000' : '1'}${esc(CUR[c])}は何円か<br><input name="${c}" inputmode="decimal" autocomplete="off" value="${r ? esc(+(r.rate_jpy * unit(c)).toFixed(4)) : ''}"></label>`; }).join('')}<button class="btn primary">保存する</button></form>`;
function checkHtml() {
  const wait = E.list.filter((x) => x.status === '確認待ち'), back = E.list.filter((x) => x.status === '再提出' || x.status === '未入力'), due = E.list.filter((x) => decided(x) && !x.paid_on), miss = missingRates(E.list, E.rates);
  const months = [...new Set(miss.map((m) => m.month))], by = groupBy(due, 'student', E.rates);
  return `${months.length ? `<section class="stsec"><h2>為替を入れる</h2><p class="note">その月の為替が入ると、円の額が出て、確かめられるようになります。</p>${months.map((m) => rateInputs(m, miss.filter((x) => x.month === m).map((x) => x.currency))).join('')}</section>` : ''}
  <section class="stsec"><h2>確認待ち（${wait.length}件）</h2>${wait.length ? wait.map(item).join('') : '<p class="empty">確認待ちの立替はありません。</p>'}${back.length ? `<p class="note">学生の入力待ち・再提出待ち：${back.length}件</p>` : ''}</section>
  <section class="stsec"><h2>これから学生に返すお金（${esc(yen(totals(due, E.rates).all))}）</h2><p class="note">振込先の口座は、このツールには入れません。支払ったあとで「支払い済みにする」を押してください。</p>
   ${by.length ? `<label class="f" for="exOn">支払った日</label><input id="exOn" type="date" value="${today()}" max="${today()}" style="max-width:200px">${by.map((g) => `<div class="exln"><span><b>${esc(stu(g.k))}</b> <span class="note">${g.rows.length}件</span></span><b>${esc(yen(g.yen))}</b><button type="button" class="btn sm" data-expay="${esc(g.k)}">${E.sure === `pay:${g.k}` ? 'もう一度押すと支払い済み' : '支払い済みにする'}</button></div>`).join('')}` : '<p class="empty">返すお金はありません。</p>'}</section>`;
}
const fyList = () => (E.fy === 'すべて' ? E.list : E.list.filter((x) => String(fyOf(x.spent_on)) === E.fy));
function sumHtml() {
  const l = fyList(), t = totals(l, E.rates), rows = groupBy(l, E.by, E.rates), mx = Math.max(1, ...rows.map((r) => r.yen)), fys = [...new Set(E.list.map((x) => fyOf(x.spent_on)))].sort((a, b) => b - a);
  const name = { month: ym, student: stu, project: (k) => co(k), kind: (k) => k }[E.by];
  return `<section class="stsec"><div class="repfil"><label class="f" for="exFy">年度</label><select id="exFy"><option>すべて</option>${fys.map((y) => `<option value="${y}"${String(y) === E.fy ? ' selected' : ''}>${y}年度</option>`).join('')}</select></div>
   <div class="extot"><div class="m"><span>立替の合計</span><b>${esc(yen(t.all))}</b><span>${t.n}件・学生${t.students}人${t.from ? `・${esc(ym(t.from.slice(0, 7)))}から` : ''}</span></div><div><span class="note">精算済み</span><b>${esc(yen(t.paid))}</b></div><div><span class="note">これから返す</span><b>${esc(yen(t.due))}</b></div><div><span class="note">確認待ち</span><b>${esc(yen(t.wait))}</b></div></div>
   ${t.noRate ? `<p class="note warn">為替がまだ入っていない立替が${t.noRate}件あり、合計に入っていません。</p>` : ''}
   <div class="exln"><span>SBCが持つ <span class="note">「コストと成果」の原価に入ります</span></span><b>${esc(yen(t.sbc))}</b></div><div class="exln"><span>企業に請求</span><b>${esc(yen(t.co))}</b></div></section>
  <section class="stsec"><h2>内訳</h2><div class="exseg" role="group" aria-label="分け方">${[['month', '月ごと'], ['student', '学生'], ['project', '企業'], ['kind', '種類']].map(([k, v]) => `<button type="button" class="chip" data-exby="${k}" aria-pressed="${E.by === k}">${v}</button>`).join('')}</div>
   ${rows.map((r) => { const on = E.open === `${E.by}:${r.k}`; return `<button type="button" class="exg" data-exopen="${esc(r.k)}" aria-expanded="${on}"><span class="t"><span>${esc(name(r.k))}</span><b>${esc(yen(r.yen))}</b></span><i><u style="width:${Math.max(2, (r.yen / mx) * 100).toFixed(1)}%"></u></i><span class="note">${r.rows.length}件${r.unpaid ? `・まだ返していない分 ${esc(yen(r.unpaid))}` : '・精算済み'}　${on ? '閉じる' : '1件ずつ見る'}</span></button>${on ? `<div class="exsub">${r.rows.map(line).join('')}</div>` : ''}`; }).join('') || '<p class="empty">まだ立替はありません。</p>'}
   ${rows.length ? '<div class="row"><button type="button" class="btn" data-exact="csv">Excelで開ける表を保存する</button></div>' : ''}</section>`;
}
const line = (x) => `<div class="exln" data-exid="${esc(x.id)}"><span>${esc(md(x.spent_on))} ${esc(stu(x.student_id))}・${esc(x.kind)}${x.note ? `（${esc(x.note)}）` : ''}<br><span class="note">${esc(money(x))}｜${esc(co(x.project_id))}｜${x.status === 'SBC' ? 'SBCが持つ' : x.status === '企業' ? '企業に請求' : '確認待ち'}${x.paid_on ? `｜${esc(md(x.paid_on))} 支払い済み` : ''}</span>${decided(x) ? `<br><button type="button" class="btn sm ghost" data-exact="${x.paid_on ? 'unpay' : 'undo'}">${E.sure === `un:${x.id}` ? 'もう一度押すと戻します' : x.paid_on ? '支払い済みを取り消す' : '確認待ちに戻す'}</button>` : ''}</span><b>${esc(yen(yenOf(x, E.rates)))}</b></div>`;
function rateHtml() {
  const curs = [...new Set(['THB', 'VND', 'INR', ...E.list.map((x) => x.currency)])].filter((c) => c !== 'JPY'), months = [...new Set([today().slice(0, 7), ...E.list.map((x) => x.spent_on.slice(0, 7))])].sort().reverse().slice(0, 12);
  return `<section class="stsec"><h2>月ごとの為替</h2><p class="note">月に1回入れます。その月の立替を、この数字で円にします。確かめたあとの金額は、為替を直しても変わりません。</p>${months.map((m) => `<div style="margin:0 0 18px">${rateInputs(m, curs)}</div>`).join('')}</section>`;
}
function paint() {
  const el = E.el; if (!el || !el.isConnected) return;
  if (!E.ready) { el.innerHTML = `<p class="empty">${esc(E.err || 'データベースの更新（v53）がまだ流れていない。')}</p>`; return; }
  const n = E.list.filter((x) => x.status === '確認待ち').length;
  el.innerHTML = `<h2>立替経費</h2><p class="note">学生が自分で払った調査のお金を確かめて、だれが持つかを決めます。協力会社には見えません。</p><div class="exseg" role="group" aria-label="表示の切り替え">${[['check', `確認と支払い${n ? `（${n}）` : ''}`], ['sum', '今までのまとめ'], ['rate', '為替']].map(([k, v]) => `<button type="button" class="chip" data-extab="${k}" aria-pressed="${E.tab === k}">${v}</button>`).join('')}</div>
   ${E.err ? `<p class="note warn" role="alert">${esc(E.err)}</p>` : ''}${E.msg ? `<p class="note" role="status">${esc(E.msg)}</p>` : ''}${{ check: checkHtml, sum: sumHtml, rate: rateHtml }[E.tab]()}`;
}
async function act(btn, fn, ok) { E.err = ''; E.msg = ''; if (btn) btn.disabled = true; try { await fn(); E.msg = ok; } catch (e) { E.err = e.message || '保存できませんでした。'; } E.sure = ''; paint(); }
async function onClick(e) {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, id = b.closest('[data-exid]')?.dataset.exid;
  if (d.extab) { Object.assign(E, { tab: d.extab, msg: '', err: '', ask: '', sure: '' }); paint(); return; }
  if (d.exby) { E.by = d.exby; E.open = ''; paint(); return; }
  if (d.exopen != null) { const k = `${E.by}:${d.exopen}`; E.open = E.open === k ? '' : k; paint(); return; }
  if (d.expic) { const box = b.parentElement; try { if (E.ctx.demo) throw new Error('デモには写真がない。'); const { data, error } = await E.ctx.sb.storage.from('student-photos').createSignedUrl(d.expic, 600); if (error) throw new Error(error.message); box.innerHTML = `<a href="${esc(data.signedUrl)}" target="_blank" rel="noopener"><img src="${esc(data.signedUrl)}" alt="レシートの写真"></a>`; } catch (err) { box.insertAdjacentHTML('beforeend', ` <span class="note">開けなかった：${esc(err.message)}</span>`); b.disabled = true; } return; }
  if (d.exok) { await act(b, () => review(id, d.exok), d.exok === 'SBC' ? '「SBCが持つ」にしました。' : '「企業に請求」にしました。'); return; }
  if (d.expay) {
    const k = `pay:${d.expay}`, on = document.getElementById('exOn')?.value || today(); if (E.sure !== k) { E.sure = k; E.msg = ''; paint(); const i = document.getElementById('exOn'); if (i) i.value = on; return; }
    const ids = E.list.filter((x) => x.student_id === d.expay && decided(x) && !x.paid_on).map((x) => x.id); await act(b, () => pay(ids, on), `${stu(d.expay)}の${ids.length}件を支払い済みにしました。`); return;
  }
  if (d.exact === 'ask') { E.ask = id; paint(); document.getElementById('exNote')?.focus(); return; }
  if (d.exact === 'noask') { E.ask = ''; paint(); return; }
  if (d.exact === 'undo' || d.exact === 'unpay') { const k = `un:${id}`; if (E.sure !== k) { E.sure = k; paint(); return; } await act(b, () => (d.exact === 'undo' ? review(id, '確認待ち') : pay([id], null)), d.exact === 'undo' ? '確認待ちに戻しました。' : '支払い済みを取り消しました。'); return; }
  if (d.exact === 'csv') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([toCsv(csvRows(fyList(), E.rates, stu, co))], { type: 'text/csv;charset=utf-8' })); a.download = `立替経費_${E.fy === 'すべて' ? '全部' : `${E.fy}年度`}_${today()}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); E.msg = '保存しました。Excelで開けます。'; paint(); }
}
async function onSubmit(e) {
  e.preventDefault(); const f = e.target;
  if (f.dataset.exback) { const v = document.getElementById('exNote').value.trim(); if (!v) { document.getElementById('exNote').focus(); return; } const id = f.dataset.exback; E.ask = ''; await act(null, () => review(id, '再提出', v), '再提出を頼みました。学生のホームに出ます。'); return; }
  if (f.dataset.exfx) {
    const rows = []; for (const i of f.querySelectorAll('input')) { const t = i.value.trim(); if (!t) continue; const v = Number(t.replace(/[０-９．]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248)).replace(/,/g, '')); if (!(v > 0 && v < 100000)) { i.setAttribute('aria-invalid', 'true'); i.focus(); return; } rows.push({ month: f.dataset.exfx, currency: i.name, rate_jpy: v / unit(i.name) }); }
    if (rows.length) await act(null, () => saveRates(rows), `${ym(f.dataset.exfx)}の為替を保存しました。`);
  }
}
/** 「学生」タブの中の置き場所に出す */
export async function mountExpenses(el, ctx, { students, projects }) {
  if (!el) return; E.el = el; E.students = students; E.projects = projects;
  if (!E.css) { E.css = true; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }
  if (!el.dataset.wired) { el.dataset.wired = '1'; el.addEventListener('click', (e) => { e.stopPropagation(); onClick(e); }); el.addEventListener('submit', (e) => { e.stopPropagation(); onSubmit(e); }); el.addEventListener('change', (e) => { e.stopPropagation(); if (e.target.id === 'exFy') { E.fy = e.target.value; E.open = ''; paint(); } }); }
  try { await load(ctx); E.err = ''; } catch (err) { E.ready = false; E.err = '立替経費を読み込めませんでした：' + (err.message || ''); }
  const tab = document.querySelector('#stRoot [data-stview="exp"]'); if (tab) tab.hidden = !E.ready && !E.err;
  paint();
}
