// 補助金をさがす（v47）：国内自治体案件の「補助金をさがす」。Jグランツの公開データと、AI のネット検索で見つけたものを1つの一覧にする
// 決まり：出典を書く・申請の前に公式で確かめる。AI が見つけたものは「確かめる前」と分かるように出す。選ぶのは人
// 計算と組み立ての試験：supabase/checks/subsidies_ui_check.mjs
import { esc } from './worldmap.js';

export const THEMES = ['海外の展示会に出る', '海外で売る・輸出する', '越境EC', '商品をつくる・直す', '何社かで共同で取り組む'];
const TOPICS = [['海外・輸出', /海外|輸出|外国|国際|グローバル|越境/], ['展示会', /展示会|見本市|商談/], ['越境EC', /越境|ＥＣ|EC|ネット通販/], ['商品・ブランドづくり', /ブランド|商品開発|新商品|新製品|開発/]];
export const PREFS = '北海道,青森県,岩手県,宮城県,秋田県,山形県,福島県,茨城県,栃木県,群馬県,埼玉県,千葉県,東京都,神奈川県,新潟県,富山県,石川県,福井県,山梨県,長野県,岐阜県,静岡県,愛知県,三重県,滋賀県,京都府,大阪府,兵庫県,奈良県,和歌山県,鳥取県,島根県,岡山県,広島県,山口県,徳島県,香川県,愛媛県,高知県,福岡県,佐賀県,長崎県,熊本県,大分県,宮崎県,鹿児島県,沖縄県'.split(',');
const BLOCK = { 北海道: ['北海道'], 甲信越: ['新潟県', '山梨県', '長野県'], 東海: ['岐阜県', '静岡県', '愛知県', '三重県'], 沖縄: ['沖縄県'], 東北: PREFS.slice(1, 7), 関東: PREFS.slice(7, 14), 北陸: PREFS.slice(14, 18), 中部: PREFS.slice(14, 24), 近畿: PREFS.slice(23, 30), 中国: PREFS.slice(30, 35), 四国: PREFS.slice(35, 39), 九州: PREFS.slice(39) };
const DAY = 86400e3; const dayNo = (s) => Date.parse(`${s}T00:00:00Z`) / DAY;
export const jstToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

/** open＝受付中・soon＝14日以内・yet＝これから・closed＝終わり・unknown＝締切が分からない */
export function phase(x, today) { if (x.end_on && x.end_on < today) return 'closed'; if (x.start_on && x.start_on > today) return 'yet'; if (!x.end_on) return 'unknown'; return dayNo(x.end_on) - dayNo(today) <= 14 ? 'soon' : 'open'; }
export const inArea = (x, pref) => !pref || !(x.areas || []).length || x.areas.some((a) => a === '全国' || a === pref || Object.entries(BLOCK).some(([b, l]) => a.endsWith('地方') && a.includes(b) && l.includes(pref)));
export const isLocal = (x, pref) => !!pref && (x.areas || []).includes(pref) && x.areas.length <= 3;
export const topics = (x) => { const t = [x.title, x.purpose, ...(x.kw || [])].join(' '); return TOPICS.filter(([, re]) => re.test(t)).map(([n]) => n); };
export const yen = (n) => (!n ? '' : n >= 1e8 ? `${(n / 1e8).toLocaleString('ja-JP', { maximumFractionDigits: 2 })}億円` : n >= 1e4 ? `${(n / 1e4).toLocaleString('ja-JP', { maximumFractionDigits: 1 })}万円` : `${n.toLocaleString('ja-JP')}円`);
/** 並べる順：候補 → その県だけの制度 → 締切が近い順。締切の分からないものは後ろ、これからのものはその後ろ */
export function pick(rows, { pref = '', topic = '', q = '', view = 'open', today }) {
  const words = q.normalize('NFKC').toLowerCase().split(/\s+/).filter(Boolean); const rank = { soon: 0, open: 0, unknown: 1, yet: 2, closed: 3 };
  return rows.filter((x) => { const p = phase(x, today); if (view === 'open' ? p === 'closed' || x.state === '対象外' : view === 'pick' ? x.state !== '候補' : view === 'out' ? x.state !== '対象外' : p !== 'closed' || x.state === '対象外') return false; if (!inArea(x, pref) || (topic && !topics(x).includes(topic))) return false; const t = [x.title, x.org, x.purpose, x.employees, ...(x.areas || [])].join(' ').normalize('NFKC').toLowerCase(); return words.every((w) => t.includes(w)); })
    .sort((a, b) => (b.state === '候補') - (a.state === '候補') || rank[phase(a, today)] - rank[phase(b, today)] || isLocal(b, pref) - isLocal(a, pref) || String(a.end_on || '9').localeCompare(String(b.end_on || '9')) || a.title.localeCompare(b.title, 'ja'));
}
export const needSync = (runs, now = Date.now()) => { const l = runs.filter((r) => r.kind === 'sync').map((r) => Date.parse(r.created_at)); return !l.length || now - Math.max(...l) > DAY; };
export function aiLeft(runs, today, limit = 30) { return Math.max(0, limit - runs.filter((r) => r.kind === 'ai' && new Date(Date.parse(r.created_at) + 9 * 3600e3).toISOString().slice(0, 7) === today.slice(0, 7)).length); }

const md = (s) => { const [y, m, d] = s.split('-').map(Number); return `${y}年${m}月${d}日`; };
const area = (x) => { const a = x.areas || []; return !a.length ? '地域は公式で確かめる' : a.length > 40 ? '全国' : a.length > 4 ? `${a.slice(0, 3).join('・')} ほか${a.length - 3}` : a.join('・'); };
function when(x, today) {
  const p = phase(x, today); if (p === 'closed') return `受付は終わった（${md(x.end_on)}まで）`; if (p === 'yet') return `受付はこれから（${md(x.start_on)}から${x.end_on ? `${md(x.end_on)}まで` : ''}）`;
  if (p === 'unknown') return x.proof?.ai_end ? `締切は公式で確かめる（AI の情報では ${md(x.proof.ai_end)}）` : '締切は公式で確かめる'; const n = dayNo(x.end_on) - dayNo(today); return `締切 ${md(x.end_on)}<b class="sbn${p === 'soon' ? ' al' : ''}">${n ? `あと${n}日` : '今日まで'}</b>`;
}
const proofLine = (x) => { const p = x.proof || {}; if (x.source !== 'AI検索') return ''; const ok = [p.name && '制度の名前', p.max && '上限額', p.end && '締切'].filter(Boolean); return `<p class="sbp">${p.opened ? (ok.length ? `元のページで確かめた：${ok.join('・')}` : '元のページに、同じ名前が見つからない') : '元のページを読めなかった（PDF など）'}。${p.official ? '公的な機関・団体のページ' : '<b>公式のページではないかもしれない</b>'}</p>`; };
export function card(x, today, { canMark = true, canRead = true, open = false } = {}) {
  const max = x.max_yen ? `上限 ${yen(x.max_yen)}` : x.proof?.ai_max ? `上限は公式で確かめる（AI の情報では ${yen(+x.proof.ai_max)}）` : '上限は公式で確かめる'; const url = /^https?:\/\//.test(x.url || '') ? x.url : '';
  return `<li class="sbc${x.state === '候補' ? ' pk' : ''}" data-sb="${esc(x.id)}"><div class="sbt"><b>${esc(x.title)}</b>${x.state === '候補' ? '<span class="tag fit3">候補</span>' : ''}<span class="tag">${x.source === 'AI検索' ? 'AI が見つけた・要確認' : 'Jグランツ'}</span></div>
    <p class="sbw">${when(x, today)}</p><p><b>${esc(max)}</b>${x.rate ? `｜補助率 ${esc(x.rate)}` : ''}</p><p class="sbs">${esc([area(x), x.org, x.employees && `対象：${x.employees}`].filter(Boolean).join('｜'))}</p>${x.purpose ? `<p class="sbs">${esc(x.purpose)}</p>` : ''}${proofLine(x)}
    ${open && x.detail ? `<div class="sbd">${esc(x.detail)}</div>` : ''}<div class="row">${url ? `<a class="btn" href="${esc(url)}" target="_blank" rel="noopener">公式の案内を見る</a>`.replace('公式の案内', x.source === 'AI検索' ? '元のページ' : '公式の案内') : ''}${x.source === 'Jグランツ' && (x.detail || canRead) ? `<button type="button" class="btn ghost" data-sbd>${open ? '内容をとじる' : '内容を読む'}</button>` : ''}
    ${canMark ? (x.state === '未確認' ? '<button type="button" class="btn ghost" data-sbs="候補">候補にする</button><button type="button" class="btn ghost" data-sbs="対象外">対象外</button>' : `<button type="button" class="btn ghost" data-sbs="未確認">${x.state === '候補' ? '候補から外す' : '一覧にもどす'}</button>`) : ''}</div></li>`;
}

/* ---------- 画面 ---------- */
const B = { ctx: null, rows: null, runs: [], pref: '', topic: '', q: '', view: 'open', max: 20, open: new Set(), busy: '', msg: '', city: '', theme: THEMES[0], none: false };
const $ = (s) => document.querySelector(s); const root = () => $('#subRoot');
async function load() {
  if (B.ctx.demo) { const d = await (await fetch('data/subsidies.json')).json(); const t = jstToday(); const at = (n) => (n == null ? null : new Date((dayNo(t) + n) * DAY).toISOString().slice(0, 10)); B.rows = d.rows.map((x) => ({ ...x, start_on: at(x.start_in), end_on: at(x.end_in) })); B.extra = d.ai; B.runs = [{ kind: 'sync', created_at: new Date().toISOString() }]; return; }
  const sb = B.ctx.sb; const [a, r] = await Promise.all([sb.from('subsidies').select('*').order('end_on', { ascending: true, nullsFirst: false }).limit(1000), sb.from('subsidy_runs').select('kind,query,found,created_at').order('created_at', { ascending: false }).limit(100)]);
  if (a.error) { if (/find the table|does not exist|schema cache/.test(a.error.message)) { B.none = true; B.rows = []; return; } throw a.error; } B.rows = a.data; B.runs = r.data || [];
}
async function call(body, ms) { const { askFunction } = await import('./ocr.js'); return askFunction(B.ctx, body, ms); }
async function sync(auto) {
  if (B.busy) return; B.busy = 'sync'; B.msg = ''; paint();
  try { if (B.ctx.demo) await new Promise((r) => setTimeout(r, 300)); else { const r = await call({ mode: 'subsidy_sync' }, 90000); await load(); B.msg = `Jグランツを読みなおした。受付中 ${r.found}件${r.failed?.length ? `（「${r.failed.join('」「')}」は読めなかった）` : ''}。`; } if (B.ctx.demo) B.msg = 'Jグランツを読みなおした（デモ）。'; }
  catch (e) { B.msg = `${auto ? '自動の更新ができなかった' : '読みなおせなかった'}：${e.message}`; } B.busy = ''; paint();
}
async function find() {
  if (B.busy) return; B.busy = 'ai'; B.msg = ''; B.city = $('#sbCity')?.value.trim() || ''; paint();
  try {
    let r; if (B.ctx.demo) { await new Promise((ok) => setTimeout(ok, 400)); const t = jstToday(); const add = (B.extra || []).filter((x) => !B.rows.some((y) => y.id === x.id)).map((x) => ({ ...x, end_on: x.end_in == null ? null : new Date((dayNo(t) + x.end_in) * DAY).toISOString().slice(0, 10) })); B.rows.push(...add); B.runs.push({ kind: 'ai', created_at: new Date().toISOString() }); r = { found: add.length, ids: add.map((x) => x.id) }; }
    else { r = await call({ mode: 'subsidy_find', area: B.pref || '全国', city: B.city, theme: B.theme }, 150000); await load(); }
    B.fresh = new Set(r.ids || []); B.view = 'open'; B.topic = ''; B.q = ''; B.msg = r.found ? `AI が ${r.found}件見つけた。いちばん上に出した。元のページを開いて、確かめてから候補にする。` : 'AI は、合う補助金を見つけられなかった。地域か目的を変えて、もう一度さがす。';
  } catch (e) { B.msg = `AI で探せなかった：${e.message}`; if (!B.ctx.demo) await load().catch(() => {}); } B.busy = ''; paint();
}
async function mark(id, state) { const x = B.rows.find((r) => r.id === id); if (!x) return; if (!B.ctx.demo) { const { error } = await B.ctx.sb.from('subsidies').update({ state }).eq('id', id); if (error) throw error; } x.state = state; paint(); }
async function detail(id) { const x = B.rows.find((r) => r.id === id); if (!x) return; if (B.open.has(id)) { B.open.delete(id); paint(); return; } if (!x.detail) { const r = B.ctx.demo ? { detail: '（デモの見本の文）海外の展示会への出展料と、展示する商品の輸送費の一部を補助する。' } : await call({ mode: 'subsidy_detail', id }, 30000); Object.assign(x, r); } B.open.add(id); paint(); }

function paint() {
  const el = root(); if (!el || !B.rows) return; const t = jstToday(), inn = B.ctx.internal();
  if (B.none) { el.innerHTML = '<h2>補助金をさがす</h2><p class="note">まだ使えない。管理者が supabase/v47_subsidies.sql を流すと使える。</p>'; return; }
  const live = B.rows.filter((x) => phase(x, t) !== 'closed' && x.state !== '対象外'); const l0 = pick(B.rows, { ...B, today: t }); const list = B.fresh?.size ? [...l0.filter((x) => B.fresh.has(x.id)), ...l0.filter((x) => !B.fresh.has(x.id))] : l0;
  const near = live.filter((x) => phase(x, t) === 'soon').length, picks = B.rows.filter((x) => x.state === '候補').length, left = aiLeft(B.runs, t); const last = B.runs.filter((r) => r.kind === 'sync').map((r) => r.created_at).sort().pop();
  const chip = (k, v, l) => `<button type="button" class="chip" data-sbf="${k}" data-v="${esc(v)}" aria-pressed="${B[k] === v}">${esc(l)}</button>`;
  el.innerHTML = `<h2>補助金をさがす：いま使えるもの ${live.length}件</h2><p class="note">参加企業や自社が、海外の仕事に使える補助金・助成金。国のデータを1日1回読み、足りない分は AI がネットで探す。${near ? `<b class="al">締切まで14日以内が ${near}件。</b>` : ''}</p>
    <div class="sbfil two"><label class="f">地域<select id="sbPref"><option value="">全国すべて</option>${PREFS.map((p) => `<option${B.pref === p ? ' selected' : ''}>${p}</option>`).join('')}</select></label><label class="f">言葉でさがす<input id="sbQ" type="search" value="${esc(B.q)}" placeholder="例：展示会、七尾、小規模"></label></div>
    <div class="chips">${chip('topic', '', 'すべての目的')}${TOPICS.map(([n]) => chip('topic', n, n)).join('')}</div>
    ${inn ? `<div class="sbai"><h3>AI でネットを探す</h3><p class="note">市や町、商工会など、国のデータに無いものを探す。1〜2分かかる。今月はあと${left}回。</p><div class="sbfil"><label class="f">目的<select id="sbTheme">${THEMES.map((x) => `<option${B.theme === x ? ' selected' : ''}>${x}</option>`).join('')}</select></label>${B.pref ? `<label class="f">市町村（無くてもよい）<input id="sbCity" maxlength="20" value="${esc(B.city)}" placeholder="例：七尾市"></label>` : ''}<button type="button" class="btn primary" data-sbai${B.busy || !left ? ' disabled' : ''}>${B.busy === 'ai' ? '探している…（1〜2分）' : `${B.pref || '全国'}の補助金を AI で探す`}</button></div></div>` : ''}
    ${B.msg ? `<p class="csnote" role="status">${esc(B.msg)}</p>` : ''}
    <div class="chips sbv">${chip('view', 'open', `使えるもの ${live.length}`)}${chip('view', 'pick', `候補 ${picks}`)}${chip('view', 'closed', '終わったもの')}${chip('view', 'out', '対象外')}<span class="note">${list.length}件${B.pref ? `（${esc(B.pref)}と全国）` : ''}</span></div>
    ${list.length ? `<ul class="sbl">${list.slice(0, B.max).map((x) => card(x, t, { canMark: true, canRead: inn, open: B.open.has(x.id) })).join('')}</ul>${list.length > B.max ? `<button type="button" class="btn" data-sbmore>つづきを見る（あと${list.length - B.max}件）</button>` : ''}` : '<p class="note">合うものが無い。地域や目的を広げるか、AI でネットを探す。</p>'}
    <p class="note sbsrc">出典：Jグランツ（jGrants・デジタル庁）${last ? `｜${new Date(last).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} に読んだ` : '｜まだ読んでいない'}。申請の前に、必ず公式の案内で最新の内容を確かめる。${inn ? `<button type="button" class="btn sm" data-sbsync${B.busy ? ' disabled' : ''}>${B.busy === 'sync' ? '読んでいる…' : '国のデータを読みなおす'}</button>` : ''}</p>`;
}
function wire(el) {
  if (el.dataset.on) return; el.dataset.on = '1'; const fail = (e) => { B.msg = `できなかった：${e.message}`; paint(); };
  el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const id = b.closest('[data-sb]')?.dataset.sb;
    if (b.dataset.sbf) { B[b.dataset.sbf] = b.dataset.v; B.max = 20; paint(); } else if ('sbmore' in b.dataset) { B.max += 20; paint(); } else if ('sbai' in b.dataset) find(); else if ('sbsync' in b.dataset) sync(false);
    else if (b.dataset.sbs) { b.disabled = true; mark(id, b.dataset.sbs).catch(fail); } else if ('sbd' in b.dataset) { b.disabled = true; detail(id).catch(fail); } });
  el.addEventListener('change', (e) => { if (e.target.id === 'sbPref') { B.pref = e.target.value; B.city = ''; B.max = 20; paint(); } if (e.target.id === 'sbTheme') B.theme = e.target.value; });
  let tm; el.addEventListener('input', (e) => { if (e.target.id === 'sbCity') B.city = e.target.value; if (e.target.id !== 'sbQ' || e.isComposing) return; clearTimeout(tm); tm = setTimeout(() => { B.q = $('#sbQ').value; B.max = 20; const p = $('#sbQ').selectionStart; paint(); const i = $('#sbQ'); i.focus(); i.setSelectionRange(p, p); }, 350); });
}
export async function show(ctx) {
  B.ctx = ctx; const el = root(); if (!el) return; wire(el); if (B.rows) { paint(); return; } el.innerHTML = '<p class="note">読み込んでいる…</p>';
  try { await load(); paint(); if (!B.none && !ctx.demo && ctx.internal() && needSync(B.runs)) sync(true); } catch (e) { B.rows = null; el.innerHTML = `<p class="note">補助金を読み込めなかった：${esc(e.message)}</p>`; }
}
