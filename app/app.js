// まるごと海外事業部社内ツール（旧：委託案件マップ）— Webアプリ本体
// Supabase の設定があれば共有モード、なければデモモード（この端末だけに保存）で動く。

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
  prefs: [], cases: [], map: null, tracking: {}, members: [], candidates: [],
  sel: null, cat: 'all', fit: 0, st: 'all', q: '', mon: null, sort: 'fit', dir: -1,
  tab: 'projects', inboxState: 'new', sb: null, user: null, member: false, internal: false, demo: false,
};

/* ---------- データの出入り口 ---------- */
const LS = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('itaku:' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('itaku:' + k, JSON.stringify(v)); } catch { /* 保存できない環境 */ } },
};

const api = {
  async cases(seed) {
    if (S.demo) return [...seed, ...LS.get('added', [])].map((c) => ({ ...c, ...(LS.get('caseEdits', {})[c.id] || {}) }));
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
    const { data } = await S.sb.from('members').select('*').order('name');
    return data || [];
  },
  async candidates() {
    if (S.demo || !S.member) return [];
    const { data, error } = await S.sb.from('candidates').select('*').order('found_at', { ascending: false }).limit(300);
    if (error) throw error;
    return data;
  },
  async setCandidate(id, state) {
    const { error } = await S.sb.from('candidates').update({ state }).eq('id', id);
    if (error) throw error;
  },
};

/* ---------- 表示の補助 ---------- */
const PREFS = ['北海道','青森県','岩手県','宮城県','秋田県','山形県','福島県','茨城県','栃木県','群馬県','埼玉県','千葉県','東京都','神奈川県','新潟県','富山県','石川県','福井県','山梨県','長野県','岐阜県','静岡県','愛知県','三重県','滋賀県','京都府','大阪府','兵庫県','奈良県','和歌山県','鳥取県','島根県','岡山県','広島県','山口県','徳島県','香川県','愛媛県','高知県','福岡県','佐賀県','長崎県','熊本県','大分県','宮崎県','鹿児島県','沖縄県'];
const all = () => S.cases;
const pname = (c) => (c === '00' ? '国' : S.prefs[+c - 1] || '');
const stOf = (c) => S.tracking[c.id]?.status || '未検討';
const base = () => all().filter((c) => (S.cat === 'all' || c.cat === S.cat) && c.fit >= S.fit
  && (S.st === 'all' || !S.member || stOf(c) === S.st)
  && (!S.q || [c.title, c.org, c.mkt, c.note, pname(c.pref), S.tracking[c.id]?.owner_name].join(' ').toLowerCase().includes(S.q))
  && (!S.mon || c.month === S.mon));
const view = () => base().filter((c) => !S.sel || c.pref === S.sel);
const bin = (n) => (n <= 0 ? 0 : n === 1 ? 1 : n === 2 ? 2 : n <= 4 ? 3 : 4);
const money = (b) => (b || b === 0 ? Number(b).toLocaleString('ja-JP') : '');
const link = (u) => (/^https?:\/\//.test(u || '') ? `<a href="${esc(u)}" target="_blank" rel="noopener">公募ページ</a>` : '');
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
  return `<select data-st="${esc(c.id)}" aria-label="社内の状況">${ST.map((s) => `<option${s === v ? ' selected' : ''}>${s}</option>`).join('')}</select>`;
}
function ownerField(c) {
  const v = S.tracking[c.id]?.owner_name || '';
  if (!S.members.length) return `<input data-f="owner" maxlength="40" value="${esc(v)}" placeholder="担当者名">`;
  return `<select data-f="owner"><option value="">（未定）</option>${S.members.map((m) => `<option value="${esc(m.name)}" data-email="${esc(m.email)}"${m.name === v ? ' selected' : ''}>${esc(m.name)}（${esc(m.org || '')}）</option>`).join('')}</select>`;
}
function memberBlock(c) {
  if (!S.member) return '';
  const t = S.tracking[c.id] || {};
  const bits = [t.owner_name ? `<span>担当：${esc(t.owner_name)}</span>` : '', c.deadline ? `<b>${esc(dlText(c.deadline))}</b>` : '', t.memo ? '<span>メモあり</span>' : ''].filter(Boolean);
  return `${bits.length ? `<div class="track">${bits.join('')}</div>` : ''}
  <details class="edit" data-id="${esc(c.id)}"><summary>担当・締切・メモ</summary>
   <div class="g"><label><span class="f">担当者</span>${ownerField(c)}</label>
   <label><span class="f">締切日</span><input type="date" data-f="deadline" value="${esc(c.deadline || '')}"></label></div>
   <label><span class="f">メモ（メンバーだけが見る）</span><textarea data-f="memo" maxlength="2000">${esc(t.memo || '')}</textarea></label>
   <div class="row"><span class="note" data-msg></span><button class="btn" data-save="${esc(c.id)}">保存する</button></div>
  </details>`;
}
function list() {
  const v = view().sort((a, b) => (b.fit - a.fit) || ((a.month ?? 13) - (b.month ?? 13)));
  $('#selName').textContent = S.sel ? pname(S.sel) : '全国';
  $('#selCount').textContent = `${v.length}件` + (S.mon ? `（${S.mon}月に公募）` : '');
  const open = new Set([...document.querySelectorAll('#list details.edit[open]')].map((d) => d.dataset.id));
  $('#list').innerHTML = v.length ? v.map((c) => `<article class="case${c.fit === 3 ? ' hi' : ''}">
  <div class="org">${esc(pname(c.pref))}｜${esc(c.org)}</div>
  <h4>${esc(c.title)}</h4>
  <div class="tags"><span class="tag">${esc(c.cat)}</span>${c.mkt ? `<span class="tag">${esc(c.mkt)}</span>` : ''}${c.budget ? `<span class="tag money">${money(c.budget)}万円</span>` : ''}${c.month ? `<span class="tag">例年${c.month}月ごろ</span>` : ''}<span class="tag${c.fit === 3 ? ' fit3' : ''}">${FITL[c.fit] || ''}</span>${c.yr ? `<span class="tag">${esc(c.yr)}</span>` : ''}</div>
  ${c.note || c.winner ? `<p>${esc(c.note)}${c.winner ? `${c.note ? '。' : ''}受託：${esc(c.winner)}` : ''}</p>` : ''}
  <div class="row">${link(c.url)}${S.member ? statusSel(c) : ''}</div>${memberBlock(c)}</article>`).join('')
    : '<div class="empty">この条件の案件はまだない。条件を広げてほしい。</div>';
  for (const id of open) document.querySelector(`#list details.edit[data-id="${CSS.escape(id)}"]`)?.setAttribute('open', '');
}
function table() {
  const cols = [['地域'], ['案件'], ['分野'], ['上限（万円）', 'budget'], ['公募月', 'month'], ['相性', 'fit']];
  if (S.member) cols.push(['締切', 'deadline'], ['担当'], ['状況']);
  $('#thead').innerHTML = cols.map(([t, k]) => `<th>${k ? `<button data-s="${k}">${t}</button>` : t}</th>`).join('');
  const v = view().sort((a, b) => { const k = S.sort; const av = a[k] ?? (S.dir > 0 ? '~' : -1); const bv = b[k] ?? (S.dir > 0 ? '~' : -1); return av === bv ? ((a.month ?? 13) - (b.month ?? 13)) : (av < bv ? -1 : 1) * S.dir; });
  $('#tbody').innerHTML = v.map((c) => `<tr><td>${esc(pname(c.pref))}</td><td><b>${esc(c.title)}</b><br><span class="note">${esc(c.org)}</span> ${link(c.url)}</td><td>${esc(c.cat)}</td><td class="num">${money(c.budget)}</td><td class="num">${c.month ? c.month + '月' : ''}</td><td>${c.fit === 3 ? '<b>高</b>' : c.fit === 2 ? '中' : '低'}</td>${S.member ? `<td class="num">${esc(c.deadline || '')}</td><td>${esc(S.tracking[c.id]?.owner_name || '')}</td><td>${statusSel(c)}</td>` : ''}</tr>`).join('');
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
  $('#soon').innerHTML = v.length ? v.map((c) => `<div class="soonrow"><span><b>${esc(c.title)}</b><br><span class="note">${esc(pname(c.pref))}｜${esc(stOf(c))}｜担当：${esc(S.tracking[c.id]?.owner_name || '未定')}</span></span><span class="d">${esc(dlText(c.deadline))}</span></div>`).join('')
    : '<div class="empty">締切が30日以内の検討中・応募予定の案件はない。案件の「担当・締切・メモ」で締切日を入れると、ここと通知メールに出る。</div>';
}
function chips() {
  $('#cats').innerHTML = [['all', 'すべて'], ...CATS.map((c) => [c, c])].map(([v, t]) => `<button class="chip" data-cat="${esc(v)}" aria-pressed="${S.cat === v}">${esc(t)}</button>`).join('');
  $('#fits').innerHTML = FITS.map(([v, t]) => `<button class="chip" data-fit="${v}" aria-pressed="${S.fit === v}">${t}</button>`).join('');
  $('#stWrap').hidden = !S.member;
  $('#sts').innerHTML = [['all', 'すべて'], ...ST.map((s) => [s, s])].map(([v, t]) => `<button class="chip" data-stf="${esc(v)}" aria-pressed="${S.st === v}">${esc(t)}</button>`).join('');
  $('#bNat').setAttribute('aria-pressed', S.sel === '00'); $('#bAll').setAttribute('aria-pressed', !S.sel);
}
function inbox() {
  const nNew = S.candidates.filter((c) => c.state === 'new').length;
  $('#tabInbox').hidden = !S.internal; $('#inboxN').hidden = !nNew; $('#inboxN').textContent = nNew;
  if (S.tab !== 'inbox') return;
  $('#inboxFilter').innerHTML = [['new', '未確認'], ['adopted', '採用'], ['ignored', '対象外']].map(([v, t]) => `<button class="chip" data-inb="${v}" aria-pressed="${S.inboxState === v}">${t}（${S.candidates.filter((c) => c.state === v).length}）</button>`).join('');
  const v = S.candidates.filter((c) => c.state === S.inboxState);
  $('#inbox').innerHTML = S.demo ? '<div class="empty">定期チェックの結果は、Supabase を設定し、GitHub Actions を動かすとここに届く。</div>'
    : v.length ? v.map((c) => `<div class="cand"><div><div class="t">${esc(c.title)}</div><div class="s">${esc(c.source_label || '')}${c.pref ? '｜' + esc(pname(c.pref)) : ''}｜${esc((c.found_at || '').slice(0, 10))}に発見｜${link(c.link)}</div></div>
      ${c.state === 'new' ? `<div style="display:flex;gap:6px"><button class="btn" data-adopt="${esc(c.id)}">採用して追加</button><button class="btn" data-ignore="${esc(c.id)}">対象外</button></div>` : ''}</div>`).join('')
      : '<div class="empty">この区分の候補はない。</div>';
}
function render() {
  if (S.tab === 'map') { chips(); paint(); list(); table(); cal(); kpis(); soon(); }
  inbox();
  $('#addSec').hidden = !S.internal;
}
function pick(c) { S.sel = c; render(); }
function setTab(t) {
  if (!S.member) { showGate(); return; }
  // 日本エージェンシーなどのパートナーは、国内自治体案件と新着候補を見ない
  const allowed = S.internal ? ['projects', 'intel', 'map', 'inbox', 'fairs', 'importers', 'companies', 'students'] : ['projects', 'intel', 'fairs', 'importers', 'companies'];
  S.tab = allowed.includes(t) ? t : 'projects';
  $('#viewGate').hidden = true;
  $('#viewMap').hidden = S.tab !== 'map'; $('#viewInbox').hidden = S.tab !== 'inbox'; $('#viewFairs').hidden = S.tab !== 'fairs'; $('#viewImporters').hidden = S.tab !== 'importers'; $('#viewProjects').hidden = S.tab !== 'projects'; $('#viewCompanies').hidden = S.tab !== 'companies'; $('#viewStudents').hidden = S.tab !== 'students'; $('#viewIntel').hidden = S.tab !== 'intel';
  const ctx = { sb: S.sb, demo: S.demo, members: () => S.members, email: () => S.user?.email || 'demo', internal: () => !!S.internal };
  if (S.tab === 'fairs') import('./fairs.js').then((m) => m.show(ctx)).catch((err) => state('展示会データを読み込めなかった：' + (err.message || '')));
  if (S.tab === 'projects') import('./projects.js').then((m) => m.show(ctx)).catch((err) => state('参加企業を読み込めなかった：' + (err.message || '')));
  if (S.tab === 'companies') import('./companies.js').then((m) => m.show(ctx)).catch((err) => state('関連企業を読み込めなかった：' + (err.message || '')));
  if (S.tab === 'students') import('./students_admin.js').then((m) => m.show(ctx)).catch((err) => state('学生の画面を読み込めなかった：' + (err.message || '')));
  if (S.tab === 'intel') import('./intel.js').then((m) => m.show(ctx)).catch((err) => state('メニュー・インテリジェンスを読み込めなかった：' + (err.message || '')));
  if (S.tab === 'importers') import('./importers.js').then((m) => m.show(ctx)).catch((err) => state('インポーターを読み込めなかった：' + (err.message || '')));
  document.querySelectorAll('.tab').forEach((b) => b.setAttribute('aria-current', b.dataset.tab === S.tab ? 'page' : 'false'));
  if (location.hash !== '#' + S.tab) history.replaceState(null, '', '#' + S.tab);
  render();
}

/* ---------- 操作 ---------- */
document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-cat],[data-fit],[data-m],[data-s],[data-stf],[data-tab],[data-inb],[data-save],[data-adopt],[data-ignore]');
  if (!t) return;
  if (t.dataset.tab) { setTab(t.dataset.tab); return; }
  if (t.dataset.save) { e.preventDefault(); await saveEdit(t.dataset.save, t.closest('details')); return; }
  if (t.dataset.adopt) { adopt(t.dataset.adopt); return; }
  if (t.dataset.ignore) { await candState(t.dataset.ignore, 'ignored'); return; }
  if (t.dataset.inb) S.inboxState = t.dataset.inb;
  else if (t.dataset.cat) S.cat = t.dataset.cat;
  else if (t.dataset.stf) S.st = t.dataset.stf;
  else if (t.dataset.fit !== undefined) S.fit = +t.dataset.fit;
  else if (t.dataset.m) { const m = +t.dataset.m; S.mon = S.mon === m ? null : m; }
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
  msg.textContent = '保存中…';
  try {
    S.tracking[id] = await api.saveTracking(id, { owner_name: owner, owner_email: email, memo });
    const c = S.cases.find((x) => x.id === id);
    if (c && (c.deadline || null) !== deadline) { await api.updateCase(id, { deadline }); c.deadline = deadline; }
    state('担当・締切・メモを保存した。'); render();
  } catch (err) { msg.textContent = '保存できなかった：' + (err.message || ''); }
}

async function candState(id, st) {
  try { await api.setCandidate(id, st); const c = S.candidates.find((x) => x.id === id); if (c) c.state = st; render(); }
  catch (err) { state('更新できなかった：' + (err.message || '')); }
}
let adopting = null;
function adopt(id) {
  const c = S.candidates.find((x) => x.id === id); if (!c) return;
  adopting = id; setTab('map');
  $('#addBox').open = true; $('#fTitle').value = c.title; $('#fUrl').value = /^https:\/\//.test(c.link) ? c.link : '';
  if (/^\d\d$/.test(c.pref || '')) $('#fPref').value = c.pref;
  $('#fOrg').value = c.pref ? pname(c.pref) : ''; $('#fMsg').textContent = '新着候補から転記した。中身を確かめて「追加する」を押す。';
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
function authUi() {
  $('#who').textContent = S.demo ? 'デモ' : S.user ? `${S.user.email}${S.member ? '' : '（閲覧のみ）'}` : '';
  $('#bLogin').hidden = S.demo;
  $('#bLogin').textContent = S.user ? 'ログアウト' : 'ログイン';
}
$('#bLogin').addEventListener('click', async () => {
  if (S.user) { await S.sb.auth.signOut(); return; }
  $('#lMsg').textContent = ''; $('#dLogin').showModal();
});
$('#gateLogin').addEventListener('click', async () => {
  if (S.user) await S.sb.auth.signOut();
  if (S.demo) return;
  $('#lMsg').textContent = ''; $('#dLogin').showModal();
});
$('#lCancel').addEventListener('click', () => $('#dLogin').close());
$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault(); const email = $('#lEmail').value.trim(); if (!email) return;
  $('#lSend').disabled = true; $('#lMsg').textContent = '送信中…';
  const { error } = await S.sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: true } });
  $('#lMsg').textContent = error ? '送れなかった：' + error.message : 'メールを送った。届いたリンクを開くとログインできる。';
  $('#lSend').disabled = false;
});

// 社内ツールなので、メンバー以外には入口だけを見せる
function showGate() {
  ['#viewMap', '#viewInbox', '#viewFairs', '#viewImporters', '#viewCompanies', '#viewProjects', '#viewIntel', '#viewStudents'].forEach((v) => { $(v).hidden = true; });
  $('#viewGate').hidden = false;
  $('#gateMsg').textContent = S.user
    ? `${S.user.email} はメンバーに登録されていない。管理者（中村）に登録を依頼してほしい。`
    : '社内ツールのため、登録メンバーだけが使える。登録したメールアドレスでログインしてほしい。';
  $('#gateLogin').textContent = S.user ? '別のアドレスでログインし直す' : 'ログインする';
}
let booted = false;
async function refreshPrivate() {
  S.member = S.demo;
  if (S.user && !S.demo) { S.members = await api.members(); const me = S.members.find((m) => m.email.toLowerCase() === S.user.email.toLowerCase()); S.member = !!me && me.role !== 'student'; S.internal = S.member && (me.role || 'admin') === 'admin'; }
  if (S.demo) S.internal = DEMO_ROLE !== 'partner';
  document.querySelectorAll('.nav .tab').forEach((b) => { b.hidden = !S.member || (b.id === 'tabInbox') || (b.hasAttribute('data-internal') && !S.internal); });
  authUi();
  if (!S.member) { S.cases = []; S.tracking = {}; S.candidates = []; showGate(); return; }
  if (S.internal) {
    S.cases = await api.cases(S.seedCases);
    [S.tracking, S.candidates] = await Promise.all([api.tracking(), api.candidates()]);
  }
  if (!booted) { buildMap(); form(); booted = true; }
  setTab(location.hash.slice(1) || 'projects');
}

/* ---------- 起動 ---------- */
// ?demo を付けると、本番の設定があっても見本のデータだけで動く（?demo=partner で partner の見え方）
const DEMO_Q = new URLSearchParams(location.search).has('demo');
const DEMO_ROLE = new URLSearchParams(location.search).get('demo') || 'admin';
new MutationObserver(() => { for (const c of document.querySelectorAll('.stack td:not([data-l])')) { let i = 0; let p = c; while ((p = p.previousElementSibling)) i += p.colSpan; c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || ''; } }).observe(document.body, { childList: true, subtree: true });

async function start() {
  try {
    S.map = await fetch('data/japan.json').then((r) => r.json());
    S.prefs = PREFS;
    if (CFG.supabaseUrl && CFG.supabaseAnonKey && !DEMO_Q) {
      const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm');
      S.sb = createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);
      const { data } = await S.sb.auth.getSession(); S.user = data.session?.user || null;
      S.sb.auth.onAuthStateChange((_ev, session) => { const u = session?.user || null; if ((u?.id || null) !== (S.user?.id || null)) { S.user = u; refreshPrivate().catch((err) => state(err.message)); } });
    } else {
      S.demo = true; $('#demo').hidden = false;
      if (DEMO_Q) $('#demo').textContent = `デモ版（${DEMO_ROLE === 'partner' ? '日本エージェンシー（partner）の見え方' : 'SandBoxConnections（admin）の見え方'}）。見本のデータだけで動き、本番のデータには触れません。操作した内容はこの端末にだけ残ります。`;
      S.seedCases = await fetch('data/seed.json').then((r) => r.json()).then((d) => d.cases).catch(() => []);
    }
    await refreshPrivate();
    window.addEventListener('hashchange', () => setTab(location.hash.slice(1)));
    window.addEventListener('focus', async () => { if (S.demo || !S.internal) return; try { S.cases = await api.cases(); [S.tracking, S.candidates] = await Promise.all([api.tracking(), api.candidates()]); render(); } catch { /* 次の機会に */ } });
  } catch (err) {
    $('#viewGate').hidden = false; $('#gateMsg').textContent = 'データを読み込めなかった。ページを開き直してほしい。';
    state(String(err.message || err));
  }
}
start();
