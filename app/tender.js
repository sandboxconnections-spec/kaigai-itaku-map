// 公募の1枚の画面（v59）：公募要領を入れる → AI が読む → 人が確かめて残す → 出せるかを1つずつ決める
// 資料は読み取りのためだけに AI へ送り、どこにも残さない（公募要領は公開の文書だが、ファイルは保存しない）
// 決まりと組み立ては tender_rules.js。ここは読み書きだけ
import { esc } from './worldmap.js';
import { cleanProfile, countryOf, dueOf, sheetView } from './tender_rules.js';
import { PREFS } from './subsidies.js';

const T = { ctx: null, c: null, h: null, mode: '', sheet: null, files: '', list: [], go: {}, profile: null, facts: {}, busy: '', msg: '', bad: false, seq: 0 };
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); const $ = (s) => document.querySelector(s); const box = () => $('#dTender');
const ls = (k, d) => { try { return JSON.parse(localStorage.getItem('tender:' + k)) ?? d; } catch { return d; } }; const lsSet = (k, v) => { try { localStorage.setItem('tender:' + k, JSON.stringify(v)); } catch { /* 保存できない */ } };
let demo = null; const sample = async () => (demo ??= await fetch('data/tender_sample.json').then((r) => r.json()));
const plus = (n) => new Date(Date.parse(today() + 'T00:00:00Z') + n * 86400e3).toISOString().slice(0, 10);
const demoSheet = (s) => ({ ...s, days: s.days.map(({ in: n, ...d }) => ({ ...d, on: n == null ? '' : plus(n) })) });

/** 1枚がある案件の番号（一覧のボタンの言葉を分けるため）。v59 がまだなら空 */
export async function have(ctx) { if (ctx.demo) return new Set([(await sample()).case.id, ...Object.keys(ls('sheets', {}))]); const { data, error } = await ctx.sb.from('case_sheets').select('case_id'); return new Set(error ? [] : data.map((r) => r.case_id)); }
async function loadAll() {
  const { ctx, c } = T; const inn = ctx.internal();
  if (ctx.demo) { const d = await sample(); const own = ls('sheets', {})[c.id]; T.sheet = own?.sheet || (c.id === d.case.id ? demoSheet(d.sheet) : null); T.files = own?.files || (c.id === d.case.id ? d.files : ''); T.profile = ls('profile', d.profile); }
  else {
    const [s, p] = await Promise.all([ctx.sb.from('case_sheets').select('sheet,files').eq('case_id', c.id).maybeSingle(), inn ? ctx.sb.from('bid_profile').select('body').eq('id', 1).maybeSingle() : { data: null }]); if (s.error) throw s.error; if (p.error) throw p.error;
    T.sheet = s.data?.sheet || null; T.files = s.data?.files || ''; T.profile = p.data?.body || {};
  }
  T.facts = await facts().catch(() => ({}));
}
/** 書く材料：その国の名簿（食品の会社）の数と、中身の分かっている数 */
async function facts() {
  const country = countryOf({ mkt: T.c.mkt, title: `${T.sheet?.title || ''} ${T.c.title}` }); if (!country) return {}; const { ctx } = T; let l, seen;
  if (ctx.demo) { l = (await fetch('data/importers.json').then((r) => r.json())).importers; seen = new Set(((await fetch('data/companies_sample.json').then((r) => r.json())).observations || []).map((o) => o.importer_id)); }
  else { const [a, b] = await Promise.all([ctx.sb.from('importers').select('id,country,category,detail').eq('country', country), ctx.sb.from('field_observations').select('importer_id').eq('importer_country', country).not('importer_id', 'is', null).limit(1000)]); if (a.error) throw a.error; l = a.data; seen = new Set((b.data || []).map((o) => o.importer_id)); }
  l = l.filter((m) => m.country === country && m.category !== 'コンテンツ'); return { importers: l.length, detail: l.filter((m) => m.detail).length, seen: l.filter((m) => seen.has(m.id)).length };
}

/* ---------- 資料を入れる ---------- */
async function addFiles(fs) {
  const { kindOf, textOf, LIMIT } = await import('./ec_files.js'); T.msg = ''; T.bad = false; const ng = (m) => { T.msg = m; T.bad = true; };
  for (const f of fs) {
    const k = kindOf(f.name, f.type); if (k.ng || k.kind === 'image') { ng(`${f.name}：${k.ng || 'PDF か Word で入れる'}`); continue; } const kind = k.kind === 'pdf' ? 'pdf' : 'text';
    if (T.list.filter((x) => x.kind === kind).length >= 3) { ng('一度に入れられるのは、PDF と文字の資料を3つずつまで'); continue; }
    try {
      const o = { id: ++T.seq, name: f.name, kind };
      if (kind === 'pdf') { if (T.list.reduce((a, x) => a + (x.size || 0), f.size) > LIMIT.pdfBytes) { ng('PDF は合わせて8MBまで。様式のファイルは外し、募集要項と仕様書だけにする'); continue; } o.size = f.size; o.data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(r.error); r.readAsDataURL(f); }); }
      else { o.text = await textOf(new Uint8Array(await f.arrayBuffer()), f.name, k.kind); if (o.text.length < 10) { ng(`${f.name}：文字が見つからない`); continue; } }
      T.list.push(o);
    } catch (e) { ng(`${f.name}：${e.message || '読めなかった'}`); }
  }
  paint();
}
async function read() {
  T.busy = 'read'; T.msg = ''; T.bad = false; paint();
  try {
    let r; if (T.ctx.demo) { await new Promise((ok) => setTimeout(ok, 500)); r = { sheet: demoSheet((await sample()).sheet) }; }
    else { const { askFunction } = await import('./ocr.js'); r = await askFunction(T.ctx, { mode: 'tender_read', files: T.list.map((f) => (f.kind === 'text' ? { kind: 'text', text: f.text } : { kind: 'pdf', data: f.data, media_type: 'application/pdf' })) }, 130000); }
    T.sheet = r.sheet; T.files = T.list.map((f) => f.name.replace(/、/g, ' ')).join('、').slice(0, 300); T.mode = 'draft'; T.facts = await facts().catch(() => ({}));
  } catch (e) { T.msg = `読み取れなかった：${e.message}`; T.bad = true; }
  T.busy = ''; paint(); box().scrollTop = 0;
}
async function save() {
  T.busy = 'save'; paint();
  try {
    if (T.ctx.demo) lsSet('sheets', { ...ls('sheets', {}), [T.c.id]: { sheet: T.sheet, files: T.files } });
    else { const { error } = await T.ctx.sb.from('case_sheets').upsert({ case_id: T.c.id, sheet: T.sheet, files: T.files, made_at: new Date().toISOString() }); if (error) throw error; }
    T.mode = 'view'; T.list = []; T.msg = 'この案件の「公募の1枚」として残した。'; T.h.saved(T.c.id);
  } catch (e) { T.msg = `残せなかった：${/check constraint/.test(e.message) ? '電話番号らしい数字が入っているか、長すぎる。資料を分けて、もう一度読み取る' : e.message}`; T.bad = true; }
  T.busy = ''; paint(); box().scrollTop = 0;
}
/** 読み取った締切・上限が、案件の欄と違うとき（空のときも）に、写すものを返す */
function diff() { const due = dueOf(T.sheet || {})?.on || '', yen = T.sheet?.budget?.yen; const out = {}; if (due && due !== (T.c.deadline || '')) out.deadline = due; if (yen && Math.round(yen / 1e4) !== (T.c.budget || 0)) out.budget = Math.round(yen / 1e4); return out; }
const diffText = (d) => [d.deadline ? `締切 ${d.deadline}${T.c.deadline ? `（いまは ${T.c.deadline}）` : ''}` : '', d.budget ? `上限 ${d.budget}万円${T.c.budget ? `（いまは ${T.c.budget}万円）` : ''}` : ''].filter(Boolean).join('・');
async function setGo(patch) { T.go = { ...T.go, ...patch }; try { await T.h.saveGo(T.go); T.msg = '残した。'; T.bad = false; } catch (e) { T.msg = `残せなかった：${e.message}`; T.bad = true; } }

/* ---------- 応募する会社の情報 ---------- */
const PF = { regs: ['入札参加の資格（名簿）', { area: ['県・市', 'pref'], kind: ['区分', 'text', '例：物品等・役務'], until: ['いつまで', 'date'] }], bases: ['現地の拠点', { country: ['国', 'text', '例：ベトナム'], what: ['どんな形か', 'text', '例：関係会社・駐在員'] }], wins: ['国・自治体の仕事を受けた実績', { year: ['年度', 'text', '例：2025'], org: ['発注者', 'text', '例：石川県'], what: ['仕事の名前', 'text', '例：商談会の運営'] }], docs: ['会社の書類', { name: ['書類', 'text', '例：納税証明'], got: ['取った日', 'date'], months: ['使える月数（無期限は0）', 'number'] }] };
const cell = (k, i, f, [t, type, ph], v) => `<label class="f">${t}<input type="${type === 'pref' ? 'text' : type}"${type === 'pref' ? ' list="tnPref"' : ''}${type === 'number' ? ' min="0" max="60"' : ''} data-pf="${k}:${i}:${f}" value="${esc(v ?? '')}"${ph ? ` placeholder="${esc(ph)}"` : ''}></label>`;
function profHtml() {
  const p = T.profile || {};
  return `<div class="dhead"><h2>応募する会社の情報</h2><button type="button" class="btn" data-tnx aria-label="閉じる">×</button></div><p class="note">一度入れると、次の公募からは、名簿・拠点・実績を自動で照らし合わせる。見えるのは運営だけ。担当者の名前・電話・メールは書かない。</p>
    <label class="f tnpn">会社の名前<input type="text" id="tnName" maxlength="60" value="${esc(p.name || '')}"></label><datalist id="tnPref">${PREFS.map((x) => `<option>${x}</option>`).join('')}</datalist>
    ${Object.entries(PF).map(([k, [h, cols]]) => { const l = [...(p[k] || []), {}]; return `<section class="tnsec"><h3>${h}</h3>${l.map((r, i) => `<div class="tnrow">${Object.entries(cols).map(([f, c]) => cell(k, i, f, c, r[f])).join('')}</div>`).join('')}<button type="button" class="btn sm" data-tnadd="${k}">行を足す</button></section>`; }).join('')}
    ${T.msg ? `<p class="csnote" role="status">${esc(T.msg)}</p>` : ''}<div class="row dfoot"><button type="button" class="btn primary" data-tnpsave${T.busy ? ' disabled' : ''}>この内容で残す</button><button type="button" class="btn ghost" data-tnpback>1枚に戻る</button></div>`;
}
function readProf() { const out = { name: $('#tnName')?.value || '' }; for (const k of Object.keys(PF)) out[k] = []; box().querySelectorAll('[data-pf]').forEach((x) => { const [k, i, f] = x.dataset.pf.split(':'); (out[k][+i] ||= {})[f] = x.value; }); return out; }
async function saveProf() {
  T.busy = 'prof'; const body = cleanProfile(readProf());
  try { if (T.ctx.demo) lsSet('profile', body); else { const { error } = await T.ctx.sb.from('bid_profile').upsert({ id: 1, body }); if (error) throw error; } T.profile = body; T.mode = T.sheet ? 'view' : 'none'; T.msg = '応募する会社の情報を残した。'; T.bad = false; }
  catch (e) { T.profile = body; T.msg = `残せなかった：${e.message}`; T.bad = true; } T.busy = ''; paint(); box().scrollTop = 0;
}

/* ---------- 画面 ---------- */
function paint() {
  const d = box(), inn = T.ctx.internal(); if (!d) return; const top = d.scrollTop; const msg = T.msg ? `<p class="csnote" role="status">${esc(T.msg)}</p>` : ''; const x = '<button type="button" class="btn" data-tnx aria-label="閉じる">×</button>';
  if (T.mode === 'load') d.innerHTML = `<div class="dhead"><h2>公募の1枚</h2>${x}</div><p class="note">${T.msg ? esc(T.msg) : '読み込み中…'}</p>`;
  else if (T.mode === 'prof') d.innerHTML = profHtml();
  else if (T.mode === 'none') d.innerHTML = `<div class="dhead"><h2>公募の1枚</h2>${x}</div><p><b>${esc(T.c.title)}</b></p>${inn ? `<p class="note">募集要項（実施要領）と仕様書の PDF を入れると、条件・配点・提出物・日程を1枚にまとめる。1〜2分かかる。様式のファイルは要らない。</p>
      ${/^https?:/.test(T.c.url || '') ? `<p><a href="${esc(T.c.url)}" target="_blank" rel="noopener">公募ページを開いて、PDF を保存する</a></p>` : ''}<label class="btn tnfile">PDF・Word を選ぶ<input type="file" id="tnFile" multiple accept=".pdf,.docx,.txt,application/pdf"></label>
      ${T.list.length ? `<ul class="tnfs">${T.list.map((f, i) => `<li><span>資料${i + 1}：${esc(f.name)}</span><button type="button" class="btn sm" data-tnrm="${f.id}"${T.busy ? ' disabled' : ''}>外す</button></li>`).join('')}</ul>` : ''}${msg}
      <div class="row dfoot"><button type="button" class="btn primary" data-tnread${T.busy || (!T.list.length && !T.ctx.demo) ? ' disabled' : ''}>${T.busy === 'read' ? '読み取っている…（1〜2分）' : 'AI で1枚にまとめる'}</button></div>` : '<p class="note">まだ1枚が作られていない。</p>'}`;
  else {
    const df = T.mode === 'view' && inn ? diff() : {}; const draft = T.mode === 'draft';
    d.innerHTML = `<div class="dhead"><span class="tag">${draft ? '読み取った直後・まだ残していない' : '公募の1枚'}</span>${x}</div>${msg}${draft ? '<p class="tnodd">金額・締切・配点を、元のページと見比べてから残す。</p>' : ''}
      ${Object.keys(df).length ? `<div class="tnodd">案件の欄と違う：${esc(diffText(df))} <button type="button" class="btn sm" data-tncopy>案件の欄を、この値にする</button></div>` : ''}
      ${sheetView({ c: T.c, sheet: T.sheet, files: T.files, profile: T.profile || {}, go: T.go, today: today(), area: T.h.area, facts: T.facts, can: inn && !draft })}
      <div class="row dfoot">${draft ? `<button type="button" class="btn primary" data-tnsave${T.busy ? ' disabled' : ''}>確かめたので、残す</button><button type="button" class="btn ghost" data-tnagain>読み取りなおす</button>` : `<button type="button" class="btn primary" data-tnprint>印刷・PDFにする</button>${inn ? '<button type="button" class="btn ghost" data-tnagain>資料を入れなおす</button>' : ''}`}<button type="button" class="btn ghost" data-tnx>閉じる</button></div>`;
  }
  d.scrollTop = top;
}
function print() {
  const w = window.open('', '_blank'); if (!w) return; const css = [...document.styleSheets].map((s) => s.href).find((h) => h && /style\.css/.test(h)) || 'style.css';
  w.document.open(); w.document.write(`<!DOCTYPE html><html lang="ja" data-theme="light"><head><meta charset="utf-8"><title>${esc(T.sheet.title || T.c.title)}_公募の1枚</title><link rel="stylesheet" href="${esc(css)}"><style>@page{size:A4;margin:12mm}body{background:#fff;font-size:14px;-webkit-print-color-adjust:exact;print-color-adjust:exact}a.btn{display:none}.tnsec{break-inside:avoid}</style></head><body><div class="tnprint">${sheetView({ c: T.c, sheet: T.sheet, files: T.files, today: today(), area: T.h.area, can: false })}</div></body></html>`);
  w.document.close(); w.focus(); setTimeout(() => w.print(), 600);
}
function wire(d) {
  d.addEventListener('click', async (e) => {
    if (e.target === d || e.target.closest('[data-tnx]')) { d.close(); return; }
    const b = e.target.closest('button'); if (!b) return; const k = b.dataset;
    if ('tnread' in k) await read(); else if ('tnsave' in k) await save(); else if ('tnprint' in k) print();
    else if ('tnagain' in k) { T.mode = 'none'; T.msg = ''; paint(); d.scrollTop = 0; } else if ('tnrm' in k) { T.list = T.list.filter((f) => f.id !== +k.tnrm); paint(); }
    else if ('tnprof' in k) { T.mode = 'prof'; T.msg = ''; paint(); d.scrollTop = 0; } else if ('tnpback' in k) { T.mode = T.sheet ? 'view' : 'none'; T.msg = ''; paint(); } else if ('tnpsave' in k) await saveProf();
    else if ('tnadd' in k) { T.profile = readProf(); T.profile[k.tnadd].push({}); paint(); }
    else if ('tnc' in k) { const [key, s] = k.tnc.split(':'); const now = T.go.checks?.[key] || {}; await setGo({ checks: { ...(T.go.checks || {}), [key]: { ...now, s: now.s === s ? '' : s } } }); paint(); }
    else if ('tncopy' in k) { const df = diff(); try { await T.h.update(df); T.msg = `案件の欄を直した（${Object.keys(df).map((x) => (x === 'deadline' ? '締切' : '上限')).join('・')}）。`; T.bad = false; } catch (err) { T.msg = `直せなかった：${err.message}`; } paint(); }
    else if ('tngo' in k) { d.close(); if (k.tngo === 'rec') T.h.record(); else T.ctx.go('importers'); }
  });
  d.addEventListener('change', async (e) => {
    const t = e.target; if (t.id === 'tnFile') { await addFiles([...t.files]); return; }
    if (t.dataset.tnn) { await setGo({ checks: { ...(T.go.checks || {}), [t.dataset.tnn]: { ...(T.go.checks?.[t.dataset.tnn] || {}), note: t.value.trim().slice(0, 200) } } }); return; }
    if (t.dataset.tnd) await setGo({ docs: { ...(T.go.docs || {}), [t.dataset.tnd]: t.checked } });
  });
}
/** c＝案件。h＝{ area（県の名前）, go, saveGo, update, saved, record } */
export async function open(ctx, c, h) {
  Object.assign(T, { ctx, c, h, mode: 'load', sheet: null, files: '', list: [], go: h.go || {}, msg: '', bad: false, busy: '', facts: {} });
  let d = box(); if (!d) { d = document.createElement('dialog'); d.id = 'dTender'; d.className = 'wide'; d.setAttribute('aria-label', '公募の1枚'); document.body.append(d); wire(d); }
  paint(); d.showModal(); d.scrollTop = 0;
  try { await loadAll(); T.mode = T.sheet ? 'view' : 'none'; } catch (e) { T.msg = `読み込めなかった：${/find the table|schema cache|does not exist/.test(e.message) ? 'まだ使えない（管理者が v59 を流すと使える）' : e.message}`; }
  paint();
}
