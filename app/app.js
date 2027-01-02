// まるごと海外事業部社内ツール（旧：委託案件マップ）— Webアプリ本体
// Supabase の設定があれば共有モード、なければデモモード（この端末だけに保存）で動く。

import { countNew, show as showInbox } from './candidates.js';
import { GROUPS } from './business.js';
import { parse as parseCand } from './cand_rules.js';
import { isNetErr, NET_MSG } from './net.js';
import { start as startPhone } from './phone.js';
import { calUrl } from './cal_link.js';
startPhone();

const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CATS = ['展示会・商談会', '販路開拓・PR', '調査・伴走支援', '事務局・執行団体', 'インバウンド', 'スタートアップ', '企業向け補助金'];
const FITS = [[0, 'すべて'], [3, '高いだけ'], [2, 'ふつう以上']];
const ST = ['未検討', '検討中', '応募予定', '応募済み', '受託', '見送り'];
const FITL = { 3: '相性 高', 2: '相性 中', 1: '相性 低' };
const CFG = window.APP_CONFIG || {};
const NOW = new Date();
const TODAY = new Date(NOW.toLocaleString('en-US', { timeZone: 'Asia/Tokyo' }));
TODAY.setHours(0, 0, 0, 0);

const S = {
  prefs: [], cases: [], map: null, tracking: {}, members: [], candidates: [], cfairs: [],
  sel: null, cat: 'all', fit: 0, st: 'all', q: '', mon: null, sort: 'fit', dir: -1, mv: 'map',
  tab: 'projects', inboxState: 'new', sb: null, user: null, member: false, internal: false, demo: false,
};

/* ---------- データの出入り口 ---------- */
const LS = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('itaku:' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('itaku:' + k, JSON.stringify(v)); } catch { /* 保存できない環境 */ } },
};

const api = {
  async cases(seed) {
    if (S.demo) return [...(S.internal ? [await fetch('data/tender_sample.json').then((r) => r.json()).then((d) => d.case).catch(() => null)].filter(Boolean) : []), ...seed, ...LS.get('added', [])].map((c) => ({ ...c, ...(LS.get('caseEdits', {})[c.id] || {}) }));
    const { data, error } = await S.sb.from('cases').select('*').order('id');
    if (error) throw error;
    return data;
  },
  async tracking() {
    if (S.demo) return LS.get('tracking', {});
    if (!S.member) return {};
    const { data, error } = await S.sb.from('case_tracking').select('*');
    if (error) throw error;
    return Object.fromEntries(data.map((r) => [r.case_id, r]));
  },
  // partner（日本エージェンシーなど）には、社内の状況と担当だけを返す（メモ・メールは返さない・v30）
  async trackingShared() {
    if (S.demo) { const t = LS.get('tracking', {}); return Object.fromEntries(Object.entries(t).map(([k, v]) => [k, { status: v.status, owner_name: v.owner_name }])); }
    const { data, error } = await S.sb.rpc('case_status_shared');
    if (error) throw error;
    return Object.fromEntries((data || []).map((r) => [r.case_id, { status: r.status, owner_name: r.owner_name }]));
  },
  async saveTracking(id, patch) {
    const row = { ...(S.tracking[id] || { status: '未検討', owner_name: '', owner_email: '', memo: '' }), ...patch, case_id: id, updated_at: new Date().toISOString(), updated_by: S.user?.email || 'demo' };
    if (S.demo) { const t = LS.get('tracking', {}); t[id] = row; LS.set('tracking', t); return row; }
    const { data, error } = await S.sb.from('case_tracking').upsert(row).select().single();
    if (error) throw error;
    return data;
  },
  async updateCase(id, patch) {
    if (S.demo) { const e = LS.get('caseEdits', {}); e[id] = { ...(e[id] || {}), ...patch }; LS.set('caseEdits', e); return; }
    const { error } = await S.sb.from('cases').update(patch).eq('id', id);
    if (error) throw error;
  },
  async addCase(doc) {
    if (S.demo) { const id = 'u' + Date.now().toString(36); const row = { id, ...doc }; LS.set('added', [...LS.get('added', []), row]); return row; }
    const { data, error } = await S.sb.from('cases').insert({ ...doc, created_by: S.user?.email }).select().single();
    if (error) throw error;
    return data;
  },
  async members() {
    if (S.demo) return [];
    const { data, error } = await S.sb.from('members').select('*').order('name'); if (isNetErr(error)) throw new Error(NET_MSG);   // 電波が切れただけで「登録がまだ」と見せない
    return data || [];
  },
  async candidates() {
    if (!S.member) return [];
    if (S.demo) { S.cfairs = await fetch('data/fairs.json').then((r) => r.json()).then((d) => d.fairs).catch(() => []); const d = await fetch('data/candidates.json').then((r) => r.json()); const day = (n) => new Date(Date.now() + 9 * 3600e3 + n * 86400e3).toISOString().slice(0, 10); const ja = (n) => { const [y, m, x] = day(n).split('-').map(Number); return `${y}年${m}月${x}日`; }; return d.map((c, i) => ({ state: 'new', pref: '00', id: `d${i}`, found_at: day(-9), ...c, title: c.title.replace(/\{(-?\d+)\}/g, (_, n) => ja(+n)).replace(/\{Y([+-]\d+)\}/g, (_, n) => +day(0).slice(0, 4) + +n) })); }
    S.sb.from('fairs').select('name,start_date,end_date,status,recruit').then(({ data: f }) => { S.cfairs = (f || []).map((x) => ({ name: x.name, start: x.start_date, end: x.end_date, status: x.status, recruit: x.recruit })); if (S.candidates.length) inbox(); });   // 展示会の会期で分けるため。読めなくても候補は出す
    const { data, error } = await S.sb.from('candidates').select('*').order('found_at', { ascending: false }).limit(1000);
    if (error) throw error;
    return data;
  },
  async setCandidates(ids, state) {
    if (S.demo) return;
    for (let i = 0; i < ids.length; i += 50) { const { data, error } = await S.sb.from('candidates').update({ state }).in('id', ids.slice(i, i + 50)).select('id'); if (error) throw error; if (data.length !== ids.slice(i, i + 50).length) throw new Error('一部を保存できなかった。画面を読み込みなおす'); }
  },
};

/* ---------- 表示の補助 ---------- */
const PREFS = ['北海道','青森県','岩手県','宮城県','秋田県','山形県','福島県','茨城県','栃木県','群馬県','埼玉県','千葉県','東京都','神奈川県','新潟県','富山県','石川県','福井県','山梨県','長野県','岐阜県','静岡県','愛知県','三重県','滋賀県','京都府','大阪府','兵庫県','奈良県','和歌山県','鳥取県','島根県','岡山県','広島県','山口県','徳島県','香川県','愛媛県','高知県','福岡県','佐賀県','長崎県','熊本県','大分県','宮崎県','鹿児島県','沖縄県'];
const all = () => S.cases;
const pname = (c) => (c === '00' ? '国' : S.prefs[+c - 1] || '');
const stOf = (c) => S.tracking[c.id]?.status || '未検討';
const base = () => all().filter((c) => (S.cat === 'all' || c.cat === S.cat) && c.fit >= S.fit
  && (S.st === 'all' || !S.member || stOf(c) === S.st)
  && (!S.q || [c.title, c.org, c.mkt, c.note, pname(c.pref), S.tracking[c.id]?.owner_name, isGone(c) ? '公募ページなし リンク切れ' : ''].join(' ').toLowerCase().includes(S.q))
  && (!S.mon || c.month === S.mon));
const view = () => base().filter((c) => !S.sel || c.pref === S.sel);
const bin = (n) => (n <= 0 ? 0 : n === 1 ? 1 : n === 2 ? 2 : n <= 4 ? 3 : 4);
const money = (b) => (b || b === 0 ? Number(b).toLocaleString('ja-JP') : '');
const link = (u) => (/^https?:\/\//.test(u || '') ? `<a href="${esc(u)}" target="_blank" rel="noopener">公募ページ</a>` : '');
// 案件の公募ページ。役所側で無くなっていたら（定期の確かめで 404・v37）、開けないリンクの代わりに探し方を出す
const isGone = (c) => c.link_state === 'gone';
const goneOn = (c) => { const d = c.link_checked_at ? new Date(c.link_checked_at) : null; return d && !Number.isNaN(+d) ? `（${d.getMonth() + 1}/${d.getDate()}に確認）` : ''; };
const caseLink = (c) => { if (!isGone(c) || !/^https?:\/\//.test(c.url || '')) return link(c.url);
  const q = encodeURIComponent(`${c.org} ${c.title} 公募`);
  return `<span class="gonebox"><b>公募ページは役所側で無くなっている</b>${goneOn(c)}<span class="golinks"><a href="https://www.google.com/search?q=${q}" target="_blank" rel="noopener">同じ公募を検索する</a><a href="https://web.archive.org/web/2026/${esc(c.url)}" target="_blank" rel="noopener">当時の写しを探す</a></span></span>`; };
const daysLeft = (d) => { if (!d) return null; const t = new Date(d + 'T00:00:00'); return Math.round((t - TODAY) / 86400000); };
const dlText = (d) => { const n = daysLeft(d); if (n === null) return ''; return n < 0 ? `締切 ${d}（終了）` : n === 0 ? `締切 ${d}（今日）` : `締切 ${d}（あと${n}日）`; };
const state = (t) => { $('#state').textContent = t; };

/* ---------- 地図 ---------- */
function buildMap() {
  const m = S.map; const [x, y, w, h] = m.viewBox; const svg = $('#map');
  svg.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
  let s = '';
  for (const [code, p] of Object.entries(m.prefs)) s += `<path class="pf" id="p${code}" data-c="${code}" d="${p.d}" tabindex="0" role="button" aria-label="${esc(pname(code))}"></path>`;
  s += '<rect class="inset" x="174" y="44" width="242" height="82" rx="4"></rect><text class="insetl" x="180" y="56" font-size="9">沖縄</text><g id="bubs"></g>';
  svg.innerHTML = s;
  svg.addEventListener('click', (e) => { const c = e.target.dataset?.c; if (c) pick(S.sel === c ? null : c); });
  svg.addEventListener('keydown', (e) => { const c = e.target.dataset?.c; if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(S.sel === c ? null : c); } });
  const tip = $('#tip'); const fig = $('#fig');
  svg.addEventListener('pointermove', (e) => {
    const c = e.target.dataset?.c; if (!c) { tip.style.opacity = 0; return; }
    const r = fig.getBoundingClientRect(); const n = base().filter((x2) => x2.pref === c).length;
    tip.textContent = `${pname(c)}　${n}件`; tip.style.left = `${e.clientX - r.left}px`; tip.style.top = `${e.clientY - r.top}px`; tip.style.opacity = 1;
  });
  svg.addEventListener('pointerleave', () => { tip.style.opacity = 0; });
  const ro = new ResizeObserver(() => bubbles()); ro.observe(svg);
  $('#legend').innerHTML = [['c0', '0件'], ['c1', '1件'], ['c2', '2件'], ['c3', '3〜4件'], ['c4', '5件以上']].map(([v, t]) => `<span><i style="background:var(--${v})"></i>${t}</span>`).join('') + '<span><i style="background:var(--yel);outline:1.5px solid var(--ink)"></i>選択中</span>';
}
function counts() { const n = {}; for (const c of base()) if (c.pref !== '00') n[c.pref] = (n[c.pref] || 0) + 1; return n; }
function paint() {
  const n = counts();
  for (const code of Object.keys(S.map.prefs)) { const el = $('#p' + code); el.style.fill = `var(--c${bin(n[code] || 0)})`; el.classList.toggle('sel', S.sel === code); }
  bubbles();
}
function bubbles() {
  const svg = $('#map'); if (!S.map || !svg.clientWidth) return;
  const vb = S.map.viewBox; const k = Math.max(vb[2] / svg.clientWidth, vb[3] / svg.clientHeight); const n = counts();
  $('#bubs').innerHTML = Object.entries(n).map(([code, v]) => { const [cx, cy] = S.map.prefs[code].c; return `<g class="bub"><circle cx="${cx}" cy="${cy}" r="${11 * k}"></circle><text x="${cx}" y="${cy}" font-size="${13 * k}">${v}</text></g>`; }).join('');
}

/* ---------- 一覧・カード ---------- */
function statusSel(c) {
  const v = stOf(c);
  if (!S.internal) return `<span class="tag">社内の状況：${esc(v)}</span>`;   // partner は見るだけ（v30）
  return `<select data-st="${esc(c.id)}" aria-label="社内の状況">${ST.map((s) => `<option${s === v ? ' selected' : ''}>${s}</option>`).join('')}</select>`;
}
function ownerField(c) {
  const v = S.tracking[c.id]?.owner_name || '';
  if (!S.members.length) return `<input data-f="owner" maxlength="40" value="${esc(v)}" placeholder="担当者名">`;
  return `<select data-f="owner"><option value="">（未定）</option>${S.members.map((m) => `<option value="${esc(m.name)}" data-email="${esc(m.email)}"${m.name === v ? ' selected' : ''}>${esc(m.name)}（${esc(m.org || '')}）</option>`).join('')}</select>`;
}
// 締切を自分のカレンダーに入れる（No.70）。開いた画面で本人が保存する。社内のメモ・担当・状況は入れない
const calLink = (c) => { const u = c.deadline && daysLeft(c.deadline) >= 0 ? calUrl({ title: `【締切】${c.title}`, day: c.deadline, lines: [c.org, c.url, '時刻と提出のしかたは、公募のページで確かめる'] }) : ''; return u ? `<a class="chip gcal" href="${esc(u)}" target="_blank" rel="noopener">カレンダーに入れる</a>` : ''; };
function memberBlock(c) {
  if (!S.member) return '';
  const t = S.tracking[c.id] || {};
  const bits = [t.owner_name ? `<span>担当：${esc(t.owner_name)}</span>` : '', c.deadline ? `<b>${esc(dlText(c.deadline))}</b>${calLink(c)}` : '', t.memo ? '<span>メモあり</span>' : ''].filter(Boolean);
  if (!S.internal) return bits.length ? `<div class="track">${bits.join('')}</div>` : '';   // partner は担当・締切だけ（メモと編集は SBC だけ）
  return `${bits.length ? `<div class="track">${bits.join('')}</div>` : ''}
  <details class="edit" data-id="${esc(c.id)}"><summary>担当・締切・メモ・公募ページ</summary>
   <div class="g"><label><span class="f">担当者</span>${ownerField(c)}</label>
   <label><span class="f">締切日</span><input type="date" data-f="deadline" value="${esc(c.deadline || '')}"></label></div>
   <label><span class="f">メモ（メンバーだけが見る）</span><textarea data-f="memo" maxlength="2000">${esc(t.memo || '')}</textarea></label>
   <label><span class="f">公募ページのURL${isGone(c) ? '（新しいページが見つかったら入れ替える）' : ''}</span><input type="url" data-f="url" maxlength="500" value="${esc(c.url || '')}"></label>
   <div class="row"><span class="note" data-msg></span><button class="btn" data-save="${esc(c.id)}">保存する</button></div>${tenderBtn(c, true)}
  </details>`;
}
// 公募の1枚（v59）：運営は読み取れる。日本エージェンシーは、できているものを見られる
// まだ1枚が無い案件は、検討中・応募予定のものだけカードの上に出す（ほかは「担当・締切・メモ・公募ページ」の中）
function tenderBtn(c, inside = false) {
  const has = S.sheets?.has(c.id); if (!S.member || (!has && !S.internal)) return '';
  const up = has || ['検討中', '応募予定'].includes(stOf(c)); if (up === inside) return '';
  return `<div class="tnbtn"><button type="button" class="btn sm${has ? ' primary' : ''}" data-tender="${esc(c.id)}">${has ? '公募の1枚を見る' : '公募要領を読み取って1枚にする'}</button></div>`;
}
async function loadSheets() { if (S.sheets) return; S.sheets = new Set(); try { S.sheets = await (await import('./tender.js')).have(ctxOf()); list(); } catch { S.sheets = null; } }
async function openTender(id) {
  const c = S.cases.find((x) => x.id === id); if (!c) return; const m = await import('./tender.js');
  await m.open(ctxOf(), c, { area: pname(c.pref), go: S.tracking[id]?.go || {}, saveGo: async (go) => { S.tracking[id] = await api.saveTracking(id, { go }); }, update: async (patch) => { await api.updateCase(id, patch); Object.assign(c, patch); render(); },
    saved: () => { S.sheets = new Set([...(S.sheets || []), id]); render(); }, record: () => { S.mv = 'rec'; if (S.tab !== 'map') setTab('map'); else render(); } });
}
function list() {
  const v = view().sort((a, b) => (b.fit - a.fit) || ((a.month ?? 13) - (b.month ?? 13)));
  $('#selName').textContent = S.sel ? pname(S.sel) : '全国';
  $('#selCount').textContent = `${v.length}件` + (S.mon ? `（${S.mon}月に公募）` : '') + (v.some(isGone) ? `・うち公募ページが無くなったもの ${v.filter(isGone).length}件` : ''); $('#monClear').hidden = !S.mon;
  const open = new Set([...document.querySelectorAll('#list details.edit[open]')].map((d) => d.dataset.id));
  $('#list').innerHTML = v.length ? v.map((c) => `<article class="case${c.fit === 3 ? ' hi' : ''}">
  <div class="org">${esc(pname(c.pref))}｜${esc(c.org)}</div>
  <h4>${esc(c.title)}</h4>
  <div class="tags"><span class="tag">${esc(c.cat)}</span>${c.mkt ? `<span class="tag">${esc(c.mkt)}</span>` : ''}${c.budget ? `<span class="tag money">${money(c.budget)}万円</span>` : ''}${c.month ? `<span class="tag">例年${c.month}月ごろ</span>` : ''}<span class="tag${c.fit === 3 ? ' fit3' : ''}">${FITL[c.fit] || ''}</span>${c.yr ? `<span class="tag">${esc(c.yr)}</span>` : ''}</div>
  ${c.note || c.winner ? `<p>${esc(c.note)}${c.winner ? `${c.note ? '。' : ''}受託：${esc(c.winner)}` : ''}</p>` : ''}
  <div class="row">${caseLink(c)}${S.member ? statusSel(c) : ''}</div>${tenderBtn(c)}${memberBlock(c)}</article>`).join('')
    : '<div class="empty">この条件の案件はまだない。条件を広げてほしい。</div>';
  for (const id of open) document.querySelector(`#list details.edit[data-id="${CSS.escape(id)}"]`)?.setAttribute('open', '');
}
function table() {
  const cols = [['地域'], ['案件'], ['分野'], ['上限（万円）', 'budget'], ['公募月', 'month'], ['相性', 'fit']];
  if (S.member) cols.push(['締切', 'deadline'], ['担当'], ['状況']);
  $('#thead').innerHTML = cols.map(([t, k]) => `<th>${k ? `<button data-s="${k}">${t}</button>` : t}</th>`).join('');
  const v = view().sort((a, b) => { const k = S.sort; const av = a[k] ?? (S.dir > 0 ? '~' : -1); const bv = b[k] ?? (S.dir > 0 ? '~' : -1); return av === bv ? ((a.month ?? 13) - (b.month ?? 13)) : (av < bv ? -1 : 1) * S.dir; });
  $('#tbody').innerHTML = v.map((c) => `<tr><td>${esc(pname(c.pref))}</td><td><b>${esc(c.title)}</b><br><span class="note">${esc(c.org)}</span> ${caseLink(c)}</td><td>${esc(c.cat)}</td><td class="num">${money(c.budget)}</td><td class="num">${c.month ? c.month + '月' : ''}</td><td>${c.fit === 3 ? '<b>高</b>' : c.fit === 2 ? '中' : '低'}</td>${S.member ? `<td class="num">${esc(c.deadline || '')}</td><td>${esc(S.tracking[c.id]?.owner_name || '')}</td><td>${statusSel(c)}</td>` : ''}</tr>`).join('');
}
function cal() {
  const n = Array(13).fill(0);
  for (const c of all().filter((c2) => (S.cat === 'all' || c2.cat === S.cat) && c2.fit >= S.fit && (!S.sel || c2.pref === S.sel))) if (c.month) n[c.month]++;
  const max = Math.max(1, ...n); const nowM = TODAY.getMonth() + 1;
  $('#cal').innerHTML = Array.from({ length: 12 }, (_, i) => i + 1).map((m) => `<button class="mon${m <= 4 ? ' peak' : ''}${m === nowM ? ' now' : ''}" data-m="${m}" aria-pressed="${S.mon === m}" aria-label="${m}月 ${n[m]}件"><span class="n">${n[m]}</span><span class="bar" style="height:${n[m] / max * 78}%"></span><span class="m">${m === nowM ? '今月' : m + '月'}</span></button>`).join('');
}
function kpis() {
  const cs = all(); const dated = cs.filter((c) => c.month); const early = dated.filter((c) => c.month <= 4).length;
  const prefs = new Set(cs.filter((c) => c.pref !== '00').map((c) => c.pref)).size;
  const k = [[cs.length + '件', '集めた公募'], [prefs + '', '案件があった都道府県（＋国）'], [cs.filter((c) => c.fit === 3).length + '件', '相性が高い案件'], [dated.length ? Math.round(early / dated.length * 100) + '%' : '—', '1〜4月に始まった公募の割合']];
  if (S.member) k.push([cs.filter((c) => stOf(c) === '応募予定').length + '件', '応募予定']);
  $('#kpis').innerHTML = k.map(([b, s]) => `<div class="kpi"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('');
}
function soon() {
  $('#soonBox').hidden = !S.member;
  if (!S.member) return;
  const v = all().filter((c) => ['検討中', '応募予定'].includes(stOf(c)) && c.deadline && daysLeft(c.deadline) >= 0 && daysLeft(c.deadline) <= 30).sort((a, b) => daysLeft(a.deadline) - daysLeft(b.deadline));
  $('#soon').innerHTML = v.length ? v.map((c) => `<div class="soonrow"><span><b>${esc(c.title)}</b><br><span class="note">${esc(pname(c.pref))}｜${esc(stOf(c))}｜担当：${esc(S.tracking[c.id]?.owner_name || '未定')}</span></span><span class="d">${esc(dlText(c.deadline))} ${calLink(c)}</span></div>`).join('')
    : '<div class="empty">締切が30日以内の検討中・応募予定の案件はない。案件の「担当・締切・メモ」で締切日を入れると、ここと通知メールに出る。</div>';
}
function chips() {
  $('#cats').innerHTML = [['all', 'すべて'], ...CATS.map((c) => [c, c])].map(([v, t]) => `<button class="chip" data-cat="${esc(v)}" aria-pressed="${S.cat === v}">${esc(t)}</button>`).join('');
  $('#fits').innerHTML = FITS.map(([v, t]) => `<button class="chip" data-fit="${v}" aria-pressed="${S.fit === v}">${t}</button>`).join('');
  $('#stWrap').hidden = !S.member;
  $('#sts').innerHTML = [['all', 'すべて'], ...ST.map((s) => [s, s])].map(([v, t]) => `<button class="chip" data-stf="${esc(v)}" aria-pressed="${S.st === v}">${esc(t)}</button>`).join('');
  // たたんだままでも、何で絞り込んでいるか分かるようにする
  const on = [S.cat === 'all' ? '' : S.cat, S.fit ? `相性：${FITS.find(([v]) => v === S.fit)[1]}` : '', S.st === 'all' ? '' : S.st].filter(Boolean);
  $('#mOn').textContent = on.length ? `：${on.join('・')}` : '';
  $('#bNat').setAttribute('aria-pressed', S.sel === '00'); $('#bAll').setAttribute('aria-pressed', !S.sel);
}
const nInbox = () => countNew(S.candidates, S.cfairs);
function inbox() {
  const nNew = nInbox();
  $('#tabInbox').hidden = !S.internal; $('#inboxN').hidden = !nNew; $('#inboxN').textContent = nNew; if ($('#gbPub')) syncNav();
  if (S.tab !== 'inbox') return;
  $('#inboxFilter').innerHTML = [['new', '未確認'], ['adopted', '採用'], ['ignored', '対象外']].map(([v, t]) => `<button class="chip" data-inb="${v}" aria-pressed="${S.inboxState === v}">${t}（${S.candidates.filter((c) => c.state === v).length}）</button>`).join('');
  showInbox($('#inbox'), { rows: () => S.candidates, fairs: () => S.cfairs, state: S.inboxState, pref: pname, save: saveCands, repaint: render,
    openFair: async (name) => { const m = await import('./fairs.js'); (await m.findRows(ctxOf())).find((x) => x.title === name)?.pick(); setTab('fairs'); } });
}
function render() {
  if (onMap()) { mapView(); chips(); paint(); list(); table(); cal(); kpis(); soon(); }
  inbox();
  $('#addSec').hidden = !S.internal;
}
// スマホでは切り替えの列が横に長い。別の画面に移ったとき・画面の幅が変わったときに、選んだものが見える所まで送る
function showChip() {
  const on = $('.chip[data-mview][aria-pressed="true"]'), bar = on?.parentElement; if (!bar || bar.scrollWidth <= bar.clientWidth) return;
  bar.scrollLeft += on.getBoundingClientRect().left - bar.getBoundingClientRect().left - (bar.clientWidth - on.offsetWidth) / 2;
}
let wide0 = innerWidth; addEventListener('resize', () => { if (innerWidth !== wide0) { wide0 = innerWidth; showChip(); } });
// 国内自治体案件は、地図・一覧・公募カレンダー・補助金・追加の5つを切り替えて見る。絞り込みは最初の3つで共通
function mapView() {
  if (['add', 'rec'].includes(S.mv) && !S.internal) S.mv = 'map';
  $('#mvAdd').hidden = $('#mvRec').hidden = !S.internal;
  document.querySelectorAll('[data-mv]').forEach((d) => { d.hidden = d.dataset.mv !== S.mv; });
  document.querySelectorAll('[data-mview]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mview === S.mv));
  if (mapView.at !== S.mv) { mapView.at = S.mv; showChip(); }
  $('#mFil').hidden = ['add', 'sub', 'rec'].includes(S.mv); if (S.member) loadSheets();
  if (S.mv === 'rec') import('./track_record.js').then((m) => m.show(ctxOf())).catch((err) => state('実績を数えられなかった：' + (err.message || '')));
  if (S.mv === 'sub' && S.member) import('./subsidies.js').then((m) => m.show(ctxOf())).catch((err) => state('補助金の画面を読み込めなかった：' + (err.message || '')));
}
function pick(c) { S.sel = c; render(); }
function ctxOf() { return { sb: S.sb, demo: S.demo, members: () => S.members, email: () => S.user?.email || 'demo', internal: () => !!S.internal, refreshBadge, badge: () => S.badge, go: (t) => setTab(t), view: (v) => { S.mv = v; }, can: canOpen, caseRows, soonCases, inboxNew: nInbox, openMe }; }
// ホーム：締切が30日以内の、検討中・応募予定の自治体案件（国内自治体案件の「締切が近い案件」と同じ決まり）
function soonCases() {
  return all().filter((c) => ['検討中', '応募予定'].includes(stOf(c)) && c.deadline && daysLeft(c.deadline) >= 0 && daysLeft(c.deadline) <= 30)
    .sort((a, b) => daysLeft(a.deadline) - daysLeft(b.deadline))
    .map((c) => ({ title: c.title, place: pname(c.pref), status: stOf(c), owner: S.tracking[c.id]?.owner_name || '未定', due: dlText(c.deadline), days: daysLeft(c.deadline) }));
}
// さがす（find.js）：自治体案件。押すと、その案件だけを一覧に出す
function caseRows() {
  return all().map((c) => ({ kind: '自治体の仕事', tab: 'map', title: c.title, sub: [pname(c.pref), c.org === pname(c.pref) ? '' : c.org, c.mkt, c.month ? `例年${c.month}月ごろ` : '', stOf(c) === '未検討' ? '' : stOf(c)].filter(Boolean).join('・'), text: [c.cat, c.mkt, c.note, c.winner].join(' '),
    pick: () => { Object.assign(S, { sel: null, cat: 'all', fit: 0, st: 'all', mon: null, q: c.title.toLowerCase(), mv: 'map' }); $('#q').value = c.title; } }));
}
/* ---------- メニュー：事業ごとのまとまり（business.js の BIZ）と、その中の画面 ---------- */
// まとまりは事業ごと（business.js）。ホーム・5つの事業・ほか
const groupOf = (t) => Object.keys(GROUPS).find((g) => GROUPS[g].includes(t)) || 'home';
const onMap = () => S.tab === 'map' || S.tab === 'subs';
const lastIn = {};
const tabBtn = (t) => document.querySelector(`.nav .tab[data-tab="${t}"]`);
const tabOn = (t) => t === 'home' ? !!S.member : !!tabBtn(t) && !tabBtn(t).hidden;
// 広い画面では、メニューを左に固定して全部の画面を並べる。狭い画面では今までどおり上に2段（同じボタンを移すだけ）
const wideNav = window.matchMedia('(min-width:1080px)');
function placeTabs(side) {
  if (document.body.classList.contains('side') === side) return;
  document.body.classList.toggle('side', side);
  if (side) for (const [g, list] of Object.entries(GROUPS)) { if (list.length > 1) document.querySelector(`.nav [data-group="${g}"]`).after(...list.map(tabBtn)); }
  else $('#subnav .wrap').append(...Object.values(GROUPS).flat().map(tabBtn).filter(Boolean));
}
wideNav.addEventListener('change', () => syncNav());
function syncNav() {
  const side = wideNav.matches && !!S.member; placeTabs(side);
  const cur = groupOf(S.tab);
  document.querySelectorAll('.nav .gtab').forEach((b) => {
    const g = b.dataset.group;
    b.hidden = !S.member || !GROUPS[g].some(tabOn);
    b.setAttribute('aria-current', g === cur ? 'page' : 'false');
    b.classList.toggle('solo', GROUPS[g].length < 2);
  });
  const mine = GROUPS[cur].filter(tabOn);
  document.querySelectorAll('.nav .tab').forEach((b) => b.classList.toggle('off', side ? GROUPS[groupOf(b.dataset.tab)].length < 2 : !GROUPS[cur].includes(b.dataset.tab)));
  $('#subnav').hidden = !S.member || side || mine.length < 2;
  const n = (id) => ($(id).hidden ? 0 : +$(id).textContent || 0);
  for (const [id, v] of [['#gbPub', n('#inboxN')], ['#gbMore', n('#mbN')]]) { $(id).hidden = !v; $(id).textContent = v; }
}
function goGroup(g) {
  const t = [lastIn[g], ...GROUPS[g]].find((x) => x && GROUPS[g].includes(x) && tabOn(x));
  if (t) setTab(t);
}
// 日本エージェンシーなどのパートナーは、新着候補・EC・学生・メンバーを見ない。国内自治体案件は見るだけ（2026-12-09・v30）
const canOpen = (t) => (S.internal ? ['home', 'projects', 'intel', 'price', 'map', 'subs', 'inbox', 'fairs', 'importers', 'companies', 'ec', 'students', 'members', 'news', 'world'] : ['home', 'projects', 'intel', 'price', 'map', 'subs', 'fairs', 'importers', 'companies']).includes(t);
function openFind(q = '') {
  if (!S.member || document.querySelector('dialog[open]')) return;
  import('./find.js').then((m) => m.open(ctxOf(), q)).catch((err) => state('検索を開けなかった：' + (err.message || '')));
}
function setTab(t) {
  if (!S.member) { showGate(); return; }
  const prev = S.tab;
  S.tab = canOpen(t) ? t : 'home';
  $('#mapH1').textContent = S.tab === 'subs' ? '補助金を探す' : '自治体の仕事';
  if (S.tab === 'subs') S.mv = 'sub'; else if (S.tab === 'map' && S.mv === 'sub') S.mv = 'map';   // 補助金は、自治体案件と同じ画面の中の1つの表示
  lastIn[groupOf(S.tab)] = S.tab;
  $('#viewGate').hidden = true;
  // タブを替えたら上から開く（前のタブでスクロールした位置のまま開かないように・受付表 No.30）
  if (prev !== S.tab) window.scrollTo(0, 0);
  // 下の注記（出典・0件の県・相性）は国内自治体案件のタブのものなので、そのタブだけに出す（受付表 No.31）
  document.querySelectorAll('.mapOnly').forEach((el) => { el.hidden = S.tab !== 'map'; });
  $('#viewMap').hidden = !onMap(); $('#viewInbox').hidden = S.tab !== 'inbox'; $('#viewFairs').hidden = S.tab !== 'fairs'; $('#viewImporters').hidden = S.tab !== 'importers'; $('#viewProjects').hidden = S.tab !== 'projects'; $('#viewCompanies').hidden = S.tab !== 'companies'; $('#viewStudents').hidden = S.tab !== 'students'; $('#viewIntel').hidden = !['intel', 'price'].includes(S.tab); $('#viewMembers').hidden = S.tab !== 'members'; $('#viewNews').hidden = S.tab !== 'news'; $('#viewWorld').hidden = S.tab !== 'world'; $('#viewEc').hidden = S.tab !== 'ec'; $('#viewHome').hidden = S.tab !== 'home';
  const ctx = ctxOf();
  if (S.tab === 'fairs') import('./fairs.js').then((m) => m.show(ctx)).catch((err) => state('展示会データを読み込めなかった：' + (err.message || '')));
  if (S.tab === 'projects') import('./projects.js').then((m) => m.show(ctx)).catch((err) => state('参加企業を読み込めなかった：' + (err.message || '')));
  if (S.tab === 'companies') import('./companies.js').then((m) => m.show(ctx)).catch((err) => state('関連企業を読み込めなかった：' + (err.message || '')));
  if (S.tab === 'students') import('./students_admin.js').then((m) => m.show(ctx)).catch((err) => state('学生の画面を読み込めなかった：' + (err.message || '')));
  if (S.tab === 'intel' || S.tab === 'price') import('./intel.js').then((m) => m.show(ctx, S.tab)).catch((err) => state('この画面を読み込めなかった：' + (err.message || '')));
  if (S.tab === 'home') import('./home.js').then((m) => m.show(ctx)).catch((err) => state('ホームを読み込めなかった：' + (err.message || '')));
  if (S.tab === 'ec') import('./ec.js').then((m) => m.show(ctx)).catch((err) => state('EC の画面を読み込めなかった：' + (err.message || '')));
  if (S.tab === 'world') import('./news_admin.js').then((m) => m.show(ctx)).catch((err) => state('海外ニュースの画面を読み込めなかった：' + (err.message || '')));
  if (S.tab === 'news') import('./newsletter.js').then((m) => m.show(ctx)).catch((err) => state('海外まるごと新聞の画面を読み込めなかった：' + (err.message || '')));
  if (S.tab === 'members') import('./members_admin.js').then((m) => m.show(ctx)).catch((err) => state('メンバーの画面を読み込めなかった：' + (err.message || '')));
  if (S.tab === 'importers') import('./importers.js').then((m) => m.show(ctx)).catch((err) => state('インポーターを読み込めなかった：' + (err.message || '')));
  document.querySelectorAll('.tab').forEach((b) => b.setAttribute('aria-current', b.dataset.tab === S.tab ? 'page' : 'false'));
  if (location.hash !== '#' + S.tab) history.replaceState(null, '', '#' + S.tab);
  render();
  syncNav();
  window.scrollTo(0, 0);
}

/* ---------- 操作 ---------- */
document.addEventListener('click', async (e) => {
  if (e.target.closest('#bFind')) { openFind(); return; }
  const fd = e.target.closest('[data-find]'); if (fd) { openFind(fd.dataset.find); return; }
  const tn = e.target.closest('[data-tender]'); if (tn) { openTender(tn.dataset.tender).catch((err) => state('公募の1枚を開けなかった：' + (err.message || ''))); return; }
  const mv = e.target.closest('[data-mview]'); if (mv) { S.mv = mv.dataset.mview; const to = S.mv === 'sub' ? 'subs' : 'map'; if (S.tab !== to) setTab(to); else render(); return; }
  if (e.target.closest('#monClear')) { S.mon = null; render(); return; }
  const g = e.target.closest('.nav [data-group]'); if (g) { goGroup(g.dataset.group); return; }
  const t = e.target.closest('[data-cat],[data-fit],[data-m],[data-s],[data-stf],[data-tab],[data-inb],[data-save],[data-adopt]');
  if (!t) return;
  if (t.dataset.tab) { setTab(t.dataset.tab); return; }
  if (t.dataset.save) { e.preventDefault(); await saveEdit(t.dataset.save, t.closest('details')); return; }
  if (t.dataset.adopt) { adopt(t.dataset.adopt); return; }
  if (t.dataset.inb) S.inboxState = t.dataset.inb;
  else if (t.dataset.cat) S.cat = t.dataset.cat;
  else if (t.dataset.stf) S.st = t.dataset.stf;
  else if (t.dataset.fit !== undefined) S.fit = +t.dataset.fit;
  else if (t.dataset.m) { const m = +t.dataset.m; S.mon = S.mon === m ? null : m; if (S.mon) S.mv = 'table'; }
  else if (t.dataset.s) { const k = t.dataset.s; S.dir = S.sort === k ? -S.dir : (k === 'month' || k === 'deadline' ? 1 : -1); S.sort = k; }
  render();
});
$('#bNat').addEventListener('click', () => pick(S.sel === '00' ? null : '00'));
$('#bAll').addEventListener('click', () => { S.mon = null; pick(null); });
let qt; $('#q').addEventListener('input', (e) => { clearTimeout(qt); qt = setTimeout(() => { S.q = e.target.value.trim().toLowerCase(); render(); }, 200); });

document.addEventListener('change', async (e) => {
  const s = e.target.closest('select[data-st]'); if (!s) return;
  const id = s.dataset.st; const prev = stOf({ id });
  try { S.tracking[id] = await api.saveTracking(id, { status: s.value }); state('状況を保存した。'); }
  catch (err) { S.tracking[id] = { ...(S.tracking[id] || {}), status: prev }; state('状況を保存できなかった：' + (err.message || '')); }
  render();
});

async function saveEdit(id, box) {
  const msg = box.querySelector('[data-msg]'); const ownerEl = box.querySelector('[data-f="owner"]');
  const owner = ownerEl.value; const email = ownerEl.selectedOptions?.[0]?.dataset.email || '';
  const deadline = box.querySelector('[data-f="deadline"]').value || null; const memo = box.querySelector('[data-f="memo"]').value;
  const url = box.querySelector('[data-f="url"]').value.trim();
  if (url && !/^https:\/\//.test(url)) { msg.textContent = 'URLは https:// で始まるものだけ登録できる。'; return; }
  msg.textContent = '保存中…';
  try {
    S.tracking[id] = await api.saveTracking(id, { owner_name: owner, owner_email: email, memo });
    const c = S.cases.find((x) => x.id === id);
    if (c && (c.deadline || null) !== deadline) { await api.updateCase(id, { deadline }); c.deadline = deadline; }
    if (c && (c.url || '') !== url) { await api.updateCase(id, S.demo ? { url, link_state: '' } : { url }); c.url = url; if ('link_state' in c) c.link_state = ''; } // 本番の link_state は DB が空に戻す（v37）
    state('担当・締切・メモ・公募ページを保存した。'); render();
  } catch (err) { msg.textContent = '保存できなかった：' + (err.message || ''); }
}

async function saveCands(ids, st) { await api.setCandidates(ids, st); for (const c of S.candidates) if (ids.includes(c.id)) c.state = st; }
async function candState(id, st) { try { await saveCands([id], st); render(); } catch (err) { state('更新できなかった：' + (err.message || '')); } }
let adopting = null;
function adopt(id) {
  const c = S.candidates.find((x) => x.id === id); if (!c) return;
  adopting = id; S.mv = 'add'; setTab('map');
  const p = parseCand(c); $('#addBox').open = true; $('#fTitle').value = p.name; $('#fDl').value = p.due; $('#fMon').value = p.posted ? +p.posted.slice(5, 7) : ''; $('#fUrl').value = /^https:\/\//.test(c.link) ? c.link : '';
  if (/^\d\d$/.test(c.pref || '')) $('#fPref').value = c.pref;
  $('#fOrg').value = c.pref && c.pref !== '00' ? pname(c.pref) : (c.source_label || '').split(' ')[0]; $('#fMsg').textContent = '新着候補から転記した。中身を確かめて「追加する」を押す。';
  $('#addSec').scrollIntoView({ behavior: 'smooth' });
}

function form() {
  $('#fPref').innerHTML = ['00', ...S.prefs.map((_, i) => String(i + 1).padStart(2, '0'))].map((c) => `<option value="${c}">${esc(pname(c))}</option>`).join('');
  $('#fPref').value = '17';
  $('#fCat').innerHTML = CATS.map((c) => `<option>${c}</option>`).join('');
  $('#fMon').innerHTML = '<option value="">わからない</option>' + Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}">${i + 1}月</option>`).join('');
  $('#addForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const msg = $('#fMsg');
    const url = $('#fUrl').value.trim(); if (url && !/^https:\/\//.test(url)) { msg.textContent = 'URLは https:// で始まるものだけ登録できる。'; return; }
    const doc = {
      pref: $('#fPref').value, org: $('#fOrg').value.trim(), title: $('#fTitle').value.trim(), cat: $('#fCat').value, mkt: $('#fMkt').value.trim(),
      budget: $('#fBud').value ? Math.round(+$('#fBud').value) : null, month: $('#fMon').value ? +$('#fMon').value : null, yr: '追加', fit: +$('#fFit').value,
      url, note: $('#fNote').value.trim(), winner: '', deadline: $('#fDl').value || null, source: adopting ? '自動' : '追加',
    };
    $('#fBtn').disabled = true; msg.textContent = '保存中…';
    try {
      const row = await api.addCase(doc); S.cases.push(row);
      if (adopting) { await candState(adopting, 'adopted'); adopting = null; }
      msg.textContent = '追加した。'; $('#addForm').reset(); $('#fPref').value = doc.pref; render();
    } catch (err) { msg.textContent = '保存できなかった：' + (err.message || ''); }
    $('#fBtn').disabled = false;
  });
}

/* ---------- ログイン ---------- */
// メールアドレス＋パスワード。新しい人は自分で登録 → 運営（admin）が「メンバー」のタブで承認・停止する（v28）
let lMode = 'in';
function authUi() {
  $('#who').textContent = S.demo ? 'デモ' : S.user ? `${S.user.email}${S.member ? '' : '（承認待ち）'}` : '';
  $('#bLogin').hidden = S.demo; $('#bMe').hidden = !S.member;
  $('#bLogin').textContent = S.user ? 'ログアウト' : 'ログイン';
}
function setLoginMode(m) {
  lMode = m; const up = m === 'up';
  document.querySelectorAll('[data-lmode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lmode === m)));
  $('#lTitle').textContent = up ? '新規登録' : 'ログイン';
  $('#lLead').textContent = up ? 'メールアドレスとパスワードを決めて登録する。確認のメールは届きません。' : '登録したメールアドレスとパスワードでログインする。';
  $('#lUp').hidden = !up; $('#lName').required = up; $('#lPassHint').hidden = !up;
  $('#lPass').autocomplete = up ? 'new-password' : 'current-password';
  $('#lSend').textContent = up ? '登録する' : 'ログイン';
  $('#lMsg').textContent = '';
}
const openMe = async () => (await import('./mfa.js')).openMine(ctxOf(), { password: S.demo ? null : openPassword, changed: (lock) => { if (lock) refreshPrivate().catch((err) => state(err.message)); else if (S.internal) import('./members_admin.js').then((m) => m.refresh?.(ctxOf())).catch(() => {}); } });
$('#bMe').addEventListener('click', () => openMe().catch((err) => state(err.message)));
function openLogin(m) { if (S.demo) return; setLoginMode(m); $('#dLogin').showModal(); }
document.querySelectorAll('[data-lmode]').forEach((b) => b.addEventListener('click', () => setLoginMode(b.dataset.lmode)));
$('#bLogin').addEventListener('click', async () => {
  if (S.user) { await S.sb.auth.signOut(); return; }
  openLogin('in');
});
$('#gateLogin').addEventListener('click', async () => { if (S.user) await S.sb.auth.signOut(); openLogin('in'); });
$('#gateSignup').addEventListener('click', async () => { if (S.user) await S.sb.auth.signOut(); openLogin('up'); });
$('#lCancel').addEventListener('click', () => $('#dLogin').close());
// 申し込み（名前・所属）を出す。もう出していれば何もしない
async function sendRequest(name, org, note) {
  const { error } = await S.sb.from('member_requests').insert({ email: S.user.email.toLowerCase(), name, org, note });
  if (error && error.code !== '23505') throw error;
}
$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('#lEmail').value.trim().toLowerCase(); const password = $('#lPass').value;
  if (!email || !password) return;
  const msg = $('#lMsg'); $('#lSend').disabled = true;
  try {
    if (lMode === 'in') {
      msg.textContent = 'ログイン中…';
      const { error } = await S.sb.auth.signInWithPassword({ email, password });
      if (error) throw new Error(/invalid login/i.test(error.message) ? 'メールアドレスかパスワードが違います。' : error.message);
      $('#dLogin').close();
    } else {
      const name = $('#lName').value.trim(); if (!name) { msg.textContent = 'お名前を入れてください。'; return; }
      if (password.length < 8) { msg.textContent = 'パスワードは8文字以上にしてください。'; return; }
      msg.textContent = '登録中…';
      const { data, error } = await S.sb.auth.signUp({ email, password });
      if (error) throw new Error(/already registered/i.test(error.message) ? 'このメールアドレスは登録済みです。「ログイン」から入ってください。' : error.message);
      if (!data.session) { msg.textContent = '登録は受け付けましたが、確認のメールが必要な設定になっています。運営（中村）に連絡してください。'; return; }
      S.user = data.session.user;
      await sendRequest(name, $('#lOrg').value.trim(), $('#lNote').value.trim());
      $('#dLogin').close();
      await refreshPrivate();
    }
  } catch (err) { msg.textContent = (lMode === 'in' ? 'ログインできなかった：' : '登録できなかった：') + (err.message || ''); }
  finally { $('#lSend').disabled = false; }
});
// 前からのメンバー（パスワードが無い人）：メールのリンクで一度入って、パスワードを設定してもらう
$('#lLink').addEventListener('click', async () => {
  const email = $('#lEmail').value.trim(); const msg = $('#lMsg');
  if (!email) { msg.textContent = '先にメールアドレスを入れてください。'; $('#lEmail').focus(); return; }
  msg.textContent = '送信中…';
  const { error } = await S.sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: false } });
  if (!error) { try { localStorage.setItem('askPassword', '1'); } catch { /* 使えない環境 */ } }
  msg.textContent = error ? '送れなかった：' + error.message : 'ログイン用のリンクをメールで送った。このブラウザで開いたあと、パスワードを設定してください。';
});
$('#pCancel').addEventListener('click', () => $('#dPass').close());
$('#passForm').addEventListener('submit', async (e) => {
  e.preventDefault(); const pw = $('#pNew').value; const msg = $('#pMsg');
  if (pw.length < 8) { msg.textContent = '8文字以上にしてください。'; return; }
  $('#pSave').disabled = true; msg.textContent = '保存中…';
  const { error } = await S.sb.auth.updateUser({ password: pw });
  $('#pSave').disabled = false;
  if (error) { msg.textContent = '設定できなかった：' + error.message; return; }
  msg.textContent = '設定した。'; setTimeout(() => $('#dPass').close(), 800);
});
function openPassword() { if (S.demo || !S.user || $('#dPass').open) return; $('#pMsg').textContent = ''; $('#pNew').value = ''; $('#dPass').showModal(); }
window.openPassword = openPassword;
// メールのリンクで入った前からのメンバーには、パスワードの設定を出す
function askPasswordIfLinkLogin() {
  if (!S.user || S.demo || !S.member) return;
  let ask = false; try { ask = localStorage.getItem('askPassword') === '1'; localStorage.removeItem('askPassword'); } catch { /* 使えない環境 */ }
  if (ask) openPassword();
}

// 社内ツールなので、メンバー以外には入口だけを見せる
async function showGate() {
  ['#viewMap', '#viewInbox', '#viewFairs', '#viewImporters', '#viewCompanies', '#viewProjects', '#viewIntel', '#viewStudents', '#viewMembers', '#viewEc', '#viewHome'].forEach((v) => { $(v).hidden = true; });
  $('#viewGate').hidden = false;
  const box = $('#gateReq'); box.hidden = true; box.innerHTML = '';
  $('#gateSignup').hidden = !!S.user;
  $('#gateLogin').textContent = S.user ? '別のアドレスでログインし直す' : 'ログインする';
  if (!S.user) { $('#gateMsg').textContent = '社内ツールのため、運営が承認したメンバーだけが使える。初めて利用する人は、新規登録をしてください。'; return; }
  // 二段階認証：登録した人は6桁を入れるまで、必須の役割の人は登録するまで、データベースが何も見せない（v55）
  $('#gateMsg').textContent = '確認中…'; let mf = null, mm = null; try { mm = await import('./mfa.js'); mf = await mm.mine(ctxOf()); } catch (err) { $('#gateMsg').textContent = `${isNetErr(err) ? NET_MSG : 'ログインの状態を確認できなかった。'} ページを開き直してください。`; return; }
  if (mm.paintGate(ctxOf(), mf, { msg: $('#gateMsg'), box, done: () => refreshPrivate() })) { $('#who').textContent = S.user.email; return; }
  let req = null;
  try { const { data } = await S.sb.from('member_requests').select('status,name,created_at').eq('user_id', S.user.id).maybeSingle(); req = data; } catch { /* 表がまだ無いときは申し込みなしとして扱う */ }
  if (req?.status === '停止') { $('#gateMsg').textContent = `${S.user.email} は利用が停止されている。心当たりがなければ運営（中村）に連絡してほしい。`; return; }
  if (req) { $('#gateMsg').textContent = `${S.user.email} の登録を受け付けた（${req.name}）。運営が確かめて承認すると、ここから使えるようになる。承認されたら読み直してほしい。`; return; }
  $('#gateMsg').textContent = `${S.user.email} はまだメンバーではない。名前と所属を送ると、運営が確かめて承認する。`;
  box.hidden = false;
  box.innerHTML = `<form id="gateReqForm" class="gateReq"><label class="f" for="gName">お名前</label><input id="gName" required maxlength="40">
    <label class="f" for="gOrg">所属（会社・団体）</label><input id="gOrg" maxlength="60">
    <label class="f" for="gNote">ひとこと（任意）</label><input id="gNote" maxlength="200">
    <p><button class="btn primary">利用を申し込む</button> <span class="note" id="gMsg" role="status"></span></p></form>`;
  $('#gateReqForm').addEventListener('submit', async (e) => {
    e.preventDefault(); $('#gMsg').textContent = '送信中…';
    try { await sendRequest($('#gName').value.trim(), $('#gOrg').value.trim(), $('#gNote').value.trim()); await showGate(); }
    catch (err) { $('#gMsg').textContent = '送れなかった：' + (err.message || ''); }
  });
}
// 承認待ちの件数をタブに出す（admin だけ）
async function refreshBadge() {
  if (!S.internal) return;
  try { const m = await import('./members_admin.js'); const n = await m.load(ctxOf()); $('#mbN').hidden = !n; $('#mbN').textContent = n; syncNav(); } catch { /* 次の機会に */ }
}
let booted = false;
async function refreshPrivate() {
  S.member = S.demo; let early = null;
  // 前に運営として開いた端末では、メンバーの確かめと同時に案件も読み始める（読めるかどうかは、データベースの権限が決める。運営でなければ使わない）
  if (S.user && !S.demo && LS.get('role') === 'admin') { S.member = true; early = Promise.all([api.cases(), api.tracking(), api.candidates()]); early.catch(() => {}); S.member = false; }
  if (S.user && !S.demo) { S.members = await api.members(); S.members = S.members.filter((m) => m.active !== false); const me = S.members.find((m) => m.email.toLowerCase() === S.user.email.toLowerCase()); S.member = !!me && me.role !== 'student'; S.internal = S.member && (me.role || 'admin') === 'admin'; LS.set('role', S.internal ? 'admin' : ''); }
  if (S.demo) S.internal = DEMO_ROLE !== 'partner';
  document.querySelectorAll('.nav .tab').forEach((b) => { b.hidden = !S.member || (b.id === 'tabInbox' && !S.internal) || (b.hasAttribute('data-internal') && !S.internal); });
  if (!S.member) document.querySelectorAll('.nav .gtab').forEach((b) => { b.hidden = true; });
  if (!S.member) { placeTabs(false); $('#subnav').hidden = true; }
  $('#bFind').hidden = !S.member;
  authUi();
  if (!S.member) { S.cases = []; S.tracking = {}; S.candidates = []; showGate(); return; }
  if (S.internal) {
    [S.cases, S.tracking, S.candidates] = await (early || Promise.all([api.cases(S.seedCases), api.tracking(), api.candidates()]));
  } else {
    // partner：公募の一覧と、社内の状況・担当だけ（v30）
    try { [S.cases, S.tracking] = await Promise.all([api.cases(S.seedCases), api.trackingShared()]); } catch (err) { S.cases = []; S.tracking = {}; state('国内自治体案件を読み込めなかった：' + (err.message || '')); }
    S.candidates = [];
  }
  if (!booted) { buildMap(); form(); booted = true; }
  S.badge = refreshBadge(); setTab(location.hash.slice(1) || 'home'); askPasswordIfLinkLogin();
}

/* ---------- 起動 ---------- */
// ?demo を付けると、本番の設定があっても見本のデータだけで動く（?demo=partner で partner の見え方）
const DEMO_Q = new URLSearchParams(location.search).has('demo');
const DEMO_ROLE = new URLSearchParams(location.search).get('demo') || 'admin';
new MutationObserver(() => { for (const c of document.querySelectorAll('.stack td:not([data-l])')) { let i = 0; let p = c; while ((p = p.previousElementSibling)) i += p.colSpan; c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || ''; } }).observe(document.body, { childList: true, subtree: true });

async function start() {
  try {
    const real = CFG.supabaseUrl && CFG.supabaseAnonKey && !DEMO_Q; const map = fetch('data/japan.json').then((r) => r.json());
    const sbjs = real ? import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm') : null; sbjs?.catch(() => {});   // 地図と同時に読み始める
    S.prefs = PREFS;
    if (real) {
      const { createClient } = await sbjs;
      S.sb = createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);
      const { data, error } = await S.sb.auth.getSession(); if (!data?.session && isNetErr(error)) throw new Error(NET_MSG); S.user = data.session?.user || null; if (S.user) LS.set('staff', 1);   // 調査アプリのログイン欄に、ここのメールを自動で入れさせないための印（中身は入れない・受付表 No.67）
      S.sb.auth.onAuthStateChange((_ev, session) => { const u = session?.user || null; if ((u?.id || null) !== (S.user?.id || null)) { S.user = u; if (u) LS.set('staff', 1); refreshPrivate().catch((err) => state(err.message)); } });
    } else {
      S.demo = true; $('#demo').hidden = false;
      if (DEMO_Q) $('#demo').textContent = `デモ版（${DEMO_ROLE === 'partner' ? '日本エージェンシー（partner）の見え方' : 'SandBoxConnections（admin）の見え方'}）。見本のデータだけで動き、本番のデータには触れません。操作した内容はこの端末にだけ残ります。`;
      S.seedCases = await fetch('data/seed.json').then((r) => r.json()).then((d) => d.cases).catch(() => []);
    }
    S.map = await map;
    await refreshPrivate();
    window.addEventListener('hashchange', () => setTab(location.hash.slice(1)));
    window.addEventListener('focus', async () => { if (S.demo || !S.internal) return; try { [S.cases, S.tracking, S.candidates] = await Promise.all([api.cases(), api.tracking(), api.candidates()]); render(); } catch { /* 次の機会に */ } });
  } catch (err) {
    $('#viewGate').hidden = false; $('#gateMsg').textContent = 'データを読み込めなかった。ページを開き直してほしい。';
    state(String(err.message || err));
  }
}
// 「/」で「さがす」を開く（文字を打っているときは、ふつうの / ）
document.addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.target.closest?.('input,textarea,select,[contenteditable]')) return;
  if (S.member && !document.querySelector('dialog[open]')) { e.preventDefault(); openFind(); }
});
// 画面上の帯：長い説明は畳み、「この画面の説明」で開く
document.querySelectorAll('.band.top:not(.gate)').forEach((band) => {
  const w = band.querySelector('.wrap'); const lead = w && w.querySelector('.lead');
  if (!lead || !(w.querySelector('.meta') || lead.textContent.length > 70)) return;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'bandMore'; b.textContent = 'この画面の説明を開く'; b.setAttribute('aria-expanded', 'false');
  b.addEventListener('click', () => { const o = band.classList.toggle('open'); b.textContent = o ? '説明を閉じる' : 'この画面の説明を開く'; b.setAttribute('aria-expanded', String(o)); });
  (w.querySelector('.meta') || lead).after(b);
});
start();
