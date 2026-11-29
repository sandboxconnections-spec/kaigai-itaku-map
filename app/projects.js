// 参加企業：見込み客 → 契約 → STEP1〜5 → 納品完了 を、SandBoxConnections と日本エージェンシーで一緒に見る
import { esc, loadWorld, drawWorld, wirePins } from './worldmap.js';

const $ = (s, r = document) => r.querySelector(s);
const LEAD = ['問い合わせ', '個別相談', '提案・見積', '契約'];
const RUN = ['STEP1', 'STEP2', 'STEP3', 'STEP4', 'STEP5'];
const END = ['納品完了', '保留', '失注'];
const STEP_NAME = ['国内での事前調査', '仮説の決定・調査計画', '現地調査（toC）', '小売店ヒアリング（toB）', '営業資料の作成'];
const STD_DAYS = [20, 11, 45, 31, 30]; // 報告書サンプルの日程（8/1〜12/15）と同じ長さ
const PLANS = { 海外調査: 100, 展示会パッケージ: null, ビーガン商品づくり: 500, アリババ掲載のみ: null, その他: null };
const ALIBABA = ['なし', '検討中', '月払い', '年払い'];
const ORGS = ['SandBoxConnections', '日本エージェンシー'];
const SIDES = ['企業様', '調査担当', 'SandBoxConnections', '日本エージェンシー'];
const TASK_ST = ['要確認', '対応中', '完了'];
const STEP_ST = ['未着手', '進行中', '報告済み', '確定'];
const COUNTRIES = ['タイ', 'ベトナム', 'インド', 'その他'];
// まるごと海外事業部が提示する調査のステップ（サービス資料・報告書サンプルと同じ）
const STEP_DESC = [
  { d: '市場・競合・規制・販路を国内で調べ、現地で検証する仮説を3案提案する', out: '報告①　事前調査・仮説3案' },
  { d: '企業様と仮説を決め、対象者・手法・日程の調査計画を作る', out: '報告②　決定した仮説・調査計画' },
  { d: 'ターゲット層へのグループインタビュー・受容性調査と、店頭の競合商品調査', out: '報告③　利用シーン・受容性・競合' },
  { d: '消費者の声と商品の実物を見せ、どんな条件なら取り扱うかを小売店に聞く', out: '報告④　取扱意向と条件' },
  { d: '調査結果をもとに、ディストリビューター向けの営業資料（日・英）を作る', out: '納品　現地で使える営業資料' },
];
const INDUSTRIES = ['食品・飲料', '伝統工芸・アート・雑貨', '介護・医療・福祉', '観光・宿泊', '機械・設備・IT', '住宅・建材・不動産', '化粧品・美容', '士業・コンサル', '広告・メディア・出版', 'アパレル', '葬祭', '環境・農業', 'その他'];
// 国ごとの地図上の位置（首都・主要都市）と、地図データの国コード
const CINFO = { タイ: { iso: '764', lat: 13.75, lng: 100.5 }, ベトナム: { iso: '704', lat: 16.05, lng: 108.2 }, インド: { iso: '356', lat: 21.0, lng: 78.9 }, インドネシア: { iso: '360', lat: -6.2, lng: 106.8 }, マレーシア: { iso: '458', lat: 3.14, lng: 101.7 }, シンガポール: { iso: '702', lat: 1.35, lng: 103.8 }, フィリピン: { iso: '608', lat: 14.6, lng: 121.0 }, カンボジア: { iso: '116', lat: 11.56, lng: 104.9 }, 台湾: { iso: '158', lat: 25.03, lng: 121.5 }, 中国: { iso: '156', lat: 31.2, lng: 121.5 }, 韓国: { iso: '410', lat: 37.5, lng: 127.0 }, アメリカ: { iso: '840', lat: 39.0, lng: -98.0 } };
// 報告書の「確認事項と担当」の標準形（期限は各STEPの終わりからの日数）
const STD_TASKS = [
  { step: 1, title: '検証する仮説の選択', side: '企業様', from: 1, off: 0 },
  { step: 2, title: '商品サンプルの発送（30本）', side: '企業様', from: 2, off: 10 },
  { step: 3, title: '小売店ヒアリングで聞きたい点', side: '企業様', from: 3, off: -5 },
  { step: 5, title: '取引条件（卸価格・ロット・支払条件・リードタイム）', side: '企業様', from: 5, off: 5 },
  { step: 5, title: '営業資料の最終確認・ディストリビューターへの送付', side: '調査担当', from: 5, off: 10 },
];

const P = { ctx: null, projects: [], steps: [], tasks: [], overviews: [], yr: '進行中', mapSel: '', ovInd: 'すべて', ovLevel: 'すべて', ovYr: 'すべて', ovMode: 'card', wloaded: false, view: 'steps', q: '', country: '', org: 'すべて', year: 'すべて', showDone: false, loaded: false, wired: false, editing: null };
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const md = (iso) => (iso ? `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}` : '');
const stepsOf = (pid) => [1, 2, 3, 4, 5].map((n) => P.steps.find((s) => s.project_id === pid && s.step === n) || { project_id: pid, step: n, status: '未着手' });
const tasksOf = (pid) => P.tasks.filter((t) => t.project_id === pid);
const openTasks = (pid) => tasksOf(pid).filter((t) => t.status !== '完了');
const proj = (id) => P.projects.find((p) => p.id === id);
const dueCls = (t) => (t.status === '完了' || !t.due ? '' : t.due < today() ? 'late' : t.due <= addDays(today(), 7) ? 'due7' : '');
const opts = (arr, cur) => arr.map((v) => `<option${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');

/* ---------- データの出入り口（デモはこの端末だけ） ---------- */
const LSK = 'itaku:projects';
const db = {
  async load() {
    if (P.ctx.demo) {
      let d = null; try { d = JSON.parse(localStorage.getItem(LSK)); } catch { /* なし */ }
      if (!d) d = await fetch('data/projects_sample.json').then((r) => r.json()).catch(() => ({ projects: [], steps: [], tasks: [] }));
      Object.assign(P, { projects: d.projects, steps: d.steps, tasks: d.tasks });
      if (!P.overviews.length) P.overviews = d.overviews || (await fetch('data/projects_sample.json').then((r) => r.json()).catch(() => ({}))).overviews || [];
      return;
    }
    const sb = P.ctx.sb;
    const [a, b, c] = await Promise.all([sb.from('projects').select('*').order('updated_at', { ascending: false }), sb.from('project_steps').select('*'), sb.from('project_tasks').select('*').order('due')]);
    for (const r of [a, b, c]) if (r.error) throw r.error;
    Object.assign(P, { projects: a.data, steps: b.data, tasks: c.data });
    const o = await sb.from('market_overviews').select('*').order('country').order('industry');
    P.overviews = o.error ? [] : o.data;
  },
  keep() { if (P.ctx.demo) try { localStorage.setItem(LSK, JSON.stringify({ projects: P.projects, steps: P.steps, tasks: P.tasks })); } catch { /* 保存できない環境 */ } },
  async project(doc) {
    doc.updated_at = new Date().toISOString();
    if (P.ctx.demo) { if (!doc.id) doc.id = 'pj' + Date.now(); const i = P.projects.findIndex((p) => p.id === doc.id); if (i >= 0) P.projects[i] = { ...P.projects[i], ...doc }; else P.projects.unshift(doc); this.keep(); return proj(doc.id); }
    const q = doc.id ? P.ctx.sb.from('projects').update(doc).eq('id', doc.id) : P.ctx.sb.from('projects').insert({ ...doc, created_by: P.ctx.email() });
    const { data, error } = await q.select().single(); if (error) throw error;
    const i = P.projects.findIndex((p) => p.id === data.id); if (i >= 0) P.projects[i] = data; else P.projects.unshift(data); return data;
  },
  async steps(rows) {
    if (!P.ctx.demo) { const { error } = await P.ctx.sb.from('project_steps').upsert(rows); if (error) throw error; }
    for (const r of rows) { const i = P.steps.findIndex((s) => s.project_id === r.project_id && s.step === r.step); if (i >= 0) P.steps[i] = r; else P.steps.push(r); }
    this.keep();
  },
  async task(t) {
    t.updated_at = new Date().toISOString();
    if (P.ctx.demo) { if (!t.id) t.id = 't' + Date.now() + Math.random().toString(36).slice(2, 6); }
    else { const q = t.id ? P.ctx.sb.from('project_tasks').update(t).eq('id', t.id) : P.ctx.sb.from('project_tasks').insert(t); const { data, error } = await q.select().single(); if (error) throw error; t = data; }
    const i = P.tasks.findIndex((x) => x.id === t.id); if (i >= 0) P.tasks[i] = t; else P.tasks.push(t); this.keep(); return t;
  },
  async delTask(id) { if (!P.ctx.demo) { const { error } = await P.ctx.sb.from('project_tasks').delete().eq('id', id); if (error) throw error; } P.tasks = P.tasks.filter((t) => t.id !== id); this.keep(); },
  async delProject(id) { if (!P.ctx.demo) { const { error } = await P.ctx.sb.from('projects').delete().eq('id', id); if (error) throw error; } P.projects = P.projects.filter((p) => p.id !== id); P.steps = P.steps.filter((s) => s.project_id !== id); P.tasks = P.tasks.filter((t) => t.project_id !== id); this.keep(); },
};

/* ---------- 一覧 ---------- */
function visible() {
  const q = P.q.toLowerCase();
  return P.projects.filter((p) => (!P.country || p.country === P.country || (P.country === 'その他' && !COUNTRIES.slice(0, 3).includes(p.country)))
    && (P.org === 'すべて' || p.sales_org === P.org)
    && (!q || [p.client_name, p.product_name, p.country, p.city, p.plan, p.sales_owner, p.research_owner, p.note, p.hypothesis, p.summary, p.program, p.fiscal_year, p.industry].join(' ').toLowerCase().includes(q)));
}
function bar(p) {
  const st = stepsOf(p.id); const cur = RUN.indexOf(p.stage) + 1;
  return `<div class="stepbar" aria-label="進み具合：${esc(p.stage)}">${st.map((s) => {
    const done = s.status === '確定' || s.status === '報告済み' || (cur && s.step < cur) || p.stage === '納品完了';
    const now = s.step === cur;
    return `<span class="sb s${s.step}${done ? ' done' : ''}${now ? ' now' : ''}" title="STEP${s.step} ${STEP_NAME[s.step - 1]}｜${esc(s.status)}${s.report_date ? '｜報告 ' + md(s.report_date) : ''}">${s.step}</span>`;
  }).join('')}</div>`;
}
function nextReport(p) {
  const s = stepsOf(p.id).find((x) => x.report_date && x.status !== '確定' && x.status !== '報告済み');
  return s ? `報告${'①②③④⑤'[s.step - 1]} ${md(s.report_date)}` : '';
}
function leadCard(p) {
  const late = p.next_action_date && p.next_action_date < today();
  const i = LEAD.indexOf(p.stage);
  return `<article class="case pj" data-open="${esc(p.id)}" tabindex="0">
    <div class="org">${esc(p.country || '国未定')}｜${esc(p.plan)}${p.amount_man != null ? `｜<b>${esc(p.amount_man)}万円</b>` : ''}</div>
    <h4>${esc(p.client_name)}</h4>
    ${p.product_name ? `<p>${esc(p.product_name)}</p>` : ''}
    <p class="who">${esc(p.sales_org === '日本エージェンシー' ? '日本エージェンシー' : 'SBC')}${p.sales_owner ? '・' + esc(p.sales_owner) : ''}${p.referral ? `｜紹介：${esc(p.referral)}` : ''}</p>
    ${p.next_action ? `<p class="next ${late ? 'late' : ''}">次：${esc(p.next_action)}${p.next_action_date ? `（${md(p.next_action_date)}${late ? '・期限切れ' : ''}）` : ''}</p>` : ''}
    <div class="mv">${i > 0 ? `<button class="chip" data-move="${esc(p.id)}" data-to="${esc(LEAD[i - 1])}" aria-label="${esc(LEAD[i - 1])}に戻す">◀</button>` : ''}${i < LEAD.length - 1 ? `<button class="chip" data-move="${esc(p.id)}" data-to="${esc(LEAD[i + 1])}">${esc(LEAD[i + 1])}へ ▶</button>` : `<button class="chip" data-move="${esc(p.id)}" data-to="STEP1">STEP1を始める ▶</button>`}</div>
  </article>`;
}
function runCard(p) {
  const ot = openTasks(p.id); const late = ot.filter((t) => dueCls(t) === 'late');
  const next = [...ot].filter((t) => t.due).sort((a, b) => a.due.localeCompare(b.due))[0];
  const k = RUN.indexOf(p.stage);
  return `<article class="case pj" data-open="${esc(p.id)}" tabindex="0">
    <div class="org">${esc(p.country || '')}${p.city ? '・' + esc(p.city) : ''}｜${esc(p.plan)}${p.alibaba !== 'なし' ? `｜アリババ${esc(p.alibaba)}` : ''}</div>
    <h4>${esc(p.client_name)}${p.product_name ? `<small> / ${esc(p.product_name)}</small>` : ''}</h4>
    ${bar(p)}
    <p><b>${k >= 0 ? `STEP${k + 1}　${STEP_NAME[k]}` : esc(p.stage)}</b>${nextReport(p) ? `｜${esc(nextReport(p))}` : ''}</p>
    <p class="who">営業 ${esc(p.sales_org === '日本エージェンシー' ? '日本エージェンシー' : 'SBC')}${p.sales_owner ? '・' + esc(p.sales_owner) : ''}｜調査 ${esc(p.research_owner || '未定')}</p>
    <p class="next ${late.length ? 'late' : ''}">確認事項 ${ot.length}件${late.length ? `（期限切れ ${late.length}件）` : ''}${next ? `｜次の期限 ${md(next.due)} ${esc(next.title)}（${esc(next.side)}）` : ''}</p>
  </article>`;
}
function pastCard(p) {
  const prog = (p.program || '').replace(/^\d{4}年度\s*/, '');
  return `<article class="case pj past" data-open="${esc(p.id)}" tabindex="0">
    <div class="org">${p.fiscal_year ? esc(p.fiscal_year) + '年度｜' : ''}${esc(p.country || '国未記入')}${prog ? '｜' + esc(prog) : ''}</div>
    <h4>${esc(p.client_name)}</h4>
    ${p.product_name ? `<p><b>${esc(p.product_name)}</b></p>` : ''}
    ${p.summary ? `<p class="sum">${esc(p.summary)}</p>` : ''}
    <div class="row">${/^https?:\/\//.test(p.report_url || '') ? `<a href="${esc(p.report_url)}" target="_blank" rel="noopener">報告書・資料を開く</a>` : '<span class="note">報告書リンクなし</span>'}${p.stage !== '納品完了' ? `<span class="tag">${esc(p.stage)}</span>` : ''}</div>
  </article>`;
}
function pastView(ends) {
  const years = [...new Set(ends.map((p) => p.fiscal_year).filter(Boolean))].sort((a, b) => b - a);
  const chipsHtml = ['すべて', ...years.map(String)].map((y) => `<button class="chip" data-pyear="${esc(y)}" aria-pressed="${P.year === y}">${y === 'すべて' ? 'すべての年度' : esc(y) + '年度'}</button>`).join('');
  const list = ends.filter((p) => P.year === 'すべて' || String(p.fiscal_year) === P.year);
  const groups = new Map();
  for (const p of list.sort((a, b) => (b.fiscal_year || 0) - (a.fiscal_year || 0) || a.client_name.localeCompare(b.client_name, 'ja'))) {
    const k = p.fiscal_year ? `${p.fiscal_year}年度` : '年度未記入'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p);
  }
  const byCountry = (arr) => Object.entries(arr.reduce((m, p) => { const c = p.country || '未記入'; m[c] = (m[c] || 0) + 1; return m; }, {})).map(([c, n]) => `${c} ${n}`).join('・');
  return `<div class="chips pyears">${chipsHtml}</div>${list.length ? [...groups].map(([k, arr]) => `<h3 class="pyh">${esc(k)}<span>${arr.length}件（${esc(byCountry(arr))}）</span></h3>${arr[0].program ? `<p class="note">${esc(arr[0].program)}</p>` : ''}<div class="cgrid">${arr.map((p) => (p.stage === '納品完了' && p.fiscal_year ? pastCard(p) : p.stage === '納品完了' ? runCard(p) : leadCard(p))).join('')}</div>`).join('') : '<div class="empty">まだない。</div>'}`;
}
/* ---------- 調査のステップ・進み具合・国別マップ・業界の概況 ---------- */
function stateOf(p, n) {
  if (p.stage === '納品完了') return 'done';
  const k = RUN.indexOf(p.stage) + 1;
  if (!k) return 'todo';
  const st = stepsOf(p.id)[n - 1].status;
  if (n < k || st === '確定' || st === '報告済み') return 'done';
  return n === k ? 'now' : 'todo';
}
function yearFilter(list) {
  if (P.yr === 'すべて') return list.filter((p) => !LEAD.slice(0, 3).includes(p.stage) && p.stage !== '失注');
  if (P.yr === '進行中') return list.filter((p) => RUN.includes(p.stage) || p.stage === '契約');
  return list.filter((p) => String(p.fiscal_year) === P.yr);
}
function yearChips() {
  const years = [...new Set(P.projects.map((p) => p.fiscal_year).filter(Boolean))].sort((a, b) => b - a).map(String);
  return `<div class="chips pyears">${['進行中', ...years, 'すべて'].map((y) => `<button class="chip" data-pyr="${esc(y)}" aria-pressed="${P.yr === y}">${y === '進行中' ? '調査中' : y === 'すべて' ? 'すべての年度' : esc(y) + '年度'}</button>`).join('')}</div>`;
}
function stepsPanel() {
  const cnt = (n) => P.projects.filter((p) => p.stage === RUN[n - 1]).length;
  const done = P.projects.filter((p) => p.stage === '納品完了').length;
  return `<ol class="steps5">${STEP_NAME.map((t, i) => `<li class="s${i + 1}"><span class="no">STEP ${i + 1}</span><b>${esc(t)}</b><span class="d">${esc(STEP_DESC[i].d)}</span><span class="out">${esc(STEP_DESC[i].out)}</span><button class="cnt" data-pstep="${i + 1}" aria-label="STEP${i + 1}の企業を見る">${cnt(i + 1)}<small>社</small></button></li>`).join('')}<li class="fin"><span class="no">完了</span><b>納品・報告完了</b><span class="d">過去の参加企業（2023年度〜）</span><button class="cnt" data-pview="end">${done}<small>社</small></button></li></ol>`;
}
function matrixView(list) {
  const rows = yearFilter(list).sort((a, b) => (RUN.indexOf(b.stage) - RUN.indexOf(a.stage)) || ((b.fiscal_year || 0) - (a.fiscal_year || 0)) || a.client_name.localeCompare(b.client_name, 'ja'));
  const cell = (p, n) => { const s = stateOf(p, n); return `<td class="mx ${s} s${n}" title="STEP${n} ${STEP_NAME[n - 1]}：${s === 'done' ? '完了' : s === 'now' ? '進行中' : '未着手'}">${s === 'done' ? '✓' : s === 'now' ? '進行中' : ''}</td>`; };
  return `${yearChips()}<p class="note">${rows.length}社。行を押すと詳細を開く。2023・2024年度は当時のプログラム（ブラッシュアップシート・調査報告書）で完了したものを「完了」と表示。</p>
  <div class="mxwrap"><table class="matrix"><thead><tr><th>参加企業</th><th>国</th><th>業界</th>${STEP_NAME.map((t, i) => `<th class="s${i + 1}"><span>STEP${i + 1}</span><small>${esc(t)}</small></th>`).join('')}<th>状況</th></tr></thead>
  <tbody>${rows.map((p) => `<tr data-open="${esc(p.id)}" tabindex="0"><th scope="row">${esc(p.client_name)}${p.product_name ? `<small>${esc(p.product_name)}</small>` : ''}</th><td>${esc(p.country || '—')}</td><td>${esc(p.industry || '—')}</td>${[1, 2, 3, 4, 5].map((n) => cell(p, n)).join('')}<td class="stg">${esc(p.stage === '納品完了' ? (p.fiscal_year ? p.fiscal_year + '年度 完了' : '完了') : p.stage)}</td></tr>`).join('') || '<tr><td colspan="9" class="empty">該当する企業がない。</td></tr>'}</tbody></table></div>`;
}
function countryStats(list) {
  const m = new Map();
  for (const p of yearFilter(list)) {
    const c = p.country || '未記入'; if (!m.has(c)) m.set(c, { c, n: 0, run: 0, done: 0, ind: {} });
    const o = m.get(c); o.n++; if (RUN.includes(p.stage)) o.run++; if (p.stage === '納品完了') o.done++;
    if (p.industry) o.ind[p.industry] = (o.ind[p.industry] || 0) + 1;
  }
  return [...m.values()].sort((a, b) => b.n - a.n);
}
function mapView(list) {
  const stats = countryStats(list); const max = Math.max(1, ...stats.map((s) => s.n));
  const sel = P.mapSel && stats.find((s) => s.c === P.mapSel) ? P.mapSel : '';
  const picked = sel ? yearFilter(list).filter((p) => (p.country || '未記入') === sel) : [];
  return `${yearChips()}<div class="pjmap"><section class="fig" aria-label="調査した国の地図"><svg id="pjWorld" class="wmap" role="group" aria-label="調査した国と件数"></svg><div class="tip" id="pjTip"></div>
    <p class="legend">円の数字は参加企業の数。色の付いた国が調査した国。</p></section>
    <section class="panel"><h3>国と件数</h3><table class="ctab"><thead><tr><th>国</th><th>件数</th><th>調査中</th><th>完了</th><th>主な業界</th></tr></thead><tbody>${stats.map((s) => `<tr class="${s.c === sel ? 'sel' : ''}" data-pcty="${esc(s.c)}" tabindex="0"><th>${esc(s.c)}</th><td><span class="bar"><i style="width:${(s.n / max * 100).toFixed(0)}%"></i></span><b>${s.n}</b></td><td>${s.run}</td><td>${s.done}</td><td class="ind">${Object.entries(s.ind).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${esc(k)} ${v}`).join('、')}</td></tr>`).join('')}</tbody></table>
    <p class="note">合計 ${stats.reduce((a, s) => a + s.n, 0)}社・${stats.filter((s) => s.c !== '未記入').length}か国</p></section></div>
    ${sel ? `<h3 class="pyh">${esc(sel)}<span>${picked.length}社</span><button class="chip" data-pcty="">選択を解除</button></h3><div class="cgrid">${picked.map((p) => (p.stage === '納品完了' ? pastCard(p) : runCard(p))).join('')}</div>` : '<p class="note">国（地図の円か表の行）を選ぶと、その国の参加企業が下に出る。</p>'}`;
}
function paintMap(list) {
  const svg = $('#pjWorld'); if (!svg || !P.wloaded) return;
  const stats = countryStats(list).filter((s) => CINFO[s.c]);
  drawWorld(svg, { on: new Set(stats.map((s) => CINFO[s.c].iso)), points: stats.map((s) => ({ key: s.c, lat: CINFO[s.c].lat, lng: CINFO[s.c].lng, label: String(s.n), cls: s.c === P.mapSel ? 'top' : '', title: `${s.c} ${s.n}社` })), zoom: true, sel: P.mapSel });
  if (!svg.dataset.wired) {
    svg.dataset.wired = '1';
    wirePins(svg, $('#pjTip'), svg.parentElement, { onPick: (k) => { P.mapSel = P.mapSel === k ? '' : k; render(); }, tipHtml: (k) => { const s = countryStats(visible()).find((x) => x.c === k); return s ? `<b>${esc(k)}</b> ${s.n}社（調査中 ${s.run}・完了 ${s.done}）` : esc(k); } });
  }
}
// 数字（％・億・万・ドル など単位つき）を太字にして、根拠の数字を拾い読みしやすくする
const NUM_RE = /([約＋+]?\d[\d,，.．]*\s*(?:[万億兆千])?\s*(?:%|％|倍|米ドル|ドル|バーツ|ルピー|ドン|円|戸|室|軒|店舗|社|件|人|名|床)|[約＋+]?\d[\d,，.．]*\s*[万億兆])/g;
const ovText = (t) => esc(t).replace(NUM_RE, '<b class="num">$1</b>').replace(/\n/g, '<br>');
const ovKey = (o) => o.key_point || '';
function ovFiltered() {
  const q = P.q.toLowerCase();
  return P.overviews.filter((o) => (!P.country || o.country === P.country || (P.country === 'その他' && !COUNTRIES.slice(0, 3).includes(o.country)))
    && (P.ovInd === 'すべて' || o.industry === P.ovInd) && (P.ovLevel === 'すべて' || o.level === P.ovLevel)
    && (P.ovYr === 'すべて' || String(o.fiscal_year) === P.ovYr)
    && (!q || [o.market, o.key_point, o.body, o.field_notes, o.company, o.product, o.industry, o.country].join(' ').toLowerCase().includes(q)));
}
function ovView() {
  const all = P.overviews;
  if (!all.length) return '<div class="empty">概況はまだ入っていない（データベースの準備：supabase/v6_overviews.sql）。</div>';
  const list = ovFiltered();
  const inds = INDUSTRIES.filter((i) => all.some((o) => o.industry === i));
  const ctys = [...new Set(all.map((o) => o.country))];
  const grid = `<table class="ovgrid"><thead><tr><th>業界＼国</th>${ctys.map((c) => `<th>${esc(c)}</th>`).join('')}<th>計</th></tr></thead><tbody>${inds.map((i) => { const r = ctys.map((c) => all.filter((o) => o.industry === i && o.country === c).length); return `<tr><th><button class="linkish" data-ovind="${esc(i)}">${esc(i)}</button></th>${r.map((n) => `<td>${n || ''}</td>`).join('')}<td><b>${r.reduce((a, b) => a + b, 0)}</b></td></tr>`; }).join('')}</tbody></table>`;
  const groups = new Map();
  for (const o of list) { const k = `${o.country}｜${o.industry}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(o); }
  const src = (o) => (/^https?:\/\//.test(o.source_url || '') ? `<a href="${esc(o.source_url)}" target="_blank" rel="noopener">出典：${esc(o.source)}</a>` : `<span class="note">${esc(o.source)}</span>`);
  const card = (o) => `<article class="case ovc ${o.level === '国の産業概況' ? 'lvl1' : ''}">
    <div class="org">${o.level === '国の産業概況' ? '<span class="tag fit3">国の産業概況</span>' : '<span class="tag">企業別の市場動向</span>'}${o.company ? ` ${esc(o.company)}` : ''}${o.product ? `（${esc(o.product)}）` : ''}${o.fiscal_year ? `｜${esc(o.fiscal_year)}年度` : ''}</div>
    <h4>${esc(o.market)}</h4>
    ${ovKey(o) ? `<p class="ovkey"><span class="lb">要点</span><span class="mk">${ovText(ovKey(o))}</span></p>` : ''}
    <details class="ovd"><summary>くわしく（机上調査）</summary><div class="ovb">${ovText(o.body)}</div></details>
    ${o.field_notes ? `<details class="ovd"><summary>現地で分かったこと</summary><div class="ovb">${ovText(o.field_notes)}</div></details>` : ''}
    <div class="row">${src(o)}${o.project_id ? `<button class="chip" data-open="${esc(o.project_id)}">参加企業を開く</button>` : ''}</div>
  </article>`;
  const table = (arr) => `<table class="stack ovtab"><thead><tr><th>年度</th><th>国</th><th>業界</th><th>市場・テーマ</th><th>要点</th><th>参加企業</th><th>出典</th></tr></thead><tbody>${arr.map((o) => `<tr><td>${esc(o.fiscal_year || '')}</td><td>${esc(o.country)}</td><td>${esc(o.industry)}</td><td><b>${esc(o.market)}</b>${o.level === '国の産業概況' ? '<br><span class="tag fit3">国の産業概況</span>' : ''}</td><td class="k"><span class="mk">${ovText(ovKey(o) || '')}</span></td><td>${o.project_id ? `<button class="linkish" data-open="${esc(o.project_id)}">${esc(o.company || '開く')}</button>` : esc(o.company || '')}</td><td>${src(o)}</td></tr>`).join('')}</tbody></table>`;
  const yrs = [...new Set(all.map((o) => o.fiscal_year).filter(Boolean))].sort();
  const byYr = yrs.map((y) => `${y}年度 ${all.filter((o) => o.fiscal_year === y).length}件`).join('・');
  const sorted = [...list].sort((a, b) => (a.level === '国の産業概況' ? -1 : 0) - (b.level === '国の産業概況' ? -1 : 0));
  return `<p class="note">調査報告書から「対象国の産業概況」と「企業別の対象市場の動向」を取り出した一覧。全${all.length}件（${byYr}）。各概況は<b>要点（結論）を先に</b>、根拠の数字は<b class="num">太字</b>で示す。</p>
    <details class="ovsum" open><summary>業界×国の件数</summary>${grid}</details>
    <div class="fctl"><div><span class="f">業界</span><div class="chips">${['すべて', ...inds].map((i) => `<button class="chip" data-ovind="${esc(i)}" aria-pressed="${P.ovInd === i}">${esc(i)}</button>`).join('')}</div></div>
    <div><span class="f">種類</span><div class="chips">${['すべて', '国の産業概況', '企業別の市場動向'].map((i) => `<button class="chip" data-ovlv="${esc(i)}" aria-pressed="${P.ovLevel === i}">${esc(i)}</button>`).join('')}</div></div>
    <div><span class="f">年度</span><div class="chips">${['すべて', ...yrs.map(String)].map((y) => `<button class="chip" data-ovyr="${esc(y)}" aria-pressed="${P.ovYr === y}">${y === 'すべて' ? y : esc(y) + '年度'}</button>`).join('')}</div></div>
    <div><span class="f">表示</span><div class="chips"><button class="chip" data-ovmode="card" aria-pressed="${P.ovMode === 'card'}">カード</button><button class="chip" data-ovmode="table" aria-pressed="${P.ovMode === 'table'}">表（要点だけ）</button></div></div></div>
    <p class="fsum">${list.length}件</p>
    ${!list.length ? '<div class="empty">条件に合う概況がない。</div>' : P.ovMode === 'table' ? table(sorted) : [...groups].map(([k, arr]) => `<h3 class="pyh">${esc(k)}<span>${arr.length}件</span></h3><div class="cgrid">${arr.sort((a, b) => (a.level === '国の産業概況' ? -1 : 0) - (b.level === '国の産業概況' ? -1 : 0)).map(card).join('')}</div>`).join('')}`;
}
function tasksTable() {
  const ids = new Set(visible().map((p) => p.id));
  const rows = P.tasks.filter((t) => ids.has(t.project_id) && (P.showDone || t.status !== '完了'))
    .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  if (!rows.length) return '<div class="empty">確認事項はない。</div>';
  return `<table class="stack ptasks"><thead><tr><th>期限</th><th>参加企業</th><th>STEP</th><th>内容</th><th>担当</th><th>状況</th></tr></thead><tbody>${rows.map((t) => {
    const p = proj(t.project_id) || {};
    return `<tr class="${dueCls(t)}"><td>${t.due ? md(t.due) : '—'}${dueCls(t) === 'late' ? '<br><b>期限切れ</b>' : ''}</td><td><a href="#projects" data-open="${esc(p.id)}">${esc(p.client_name || '')}</a></td><td>${t.step || ''}</td><td>${esc(t.title)}</td><td>${esc(t.side)}${t.owner_name ? '・' + esc(t.owner_name) : ''}</td>
      <td><select data-tst="${esc(t.id)}" aria-label="状況">${opts(TASK_ST, t.status)}</select></td></tr>`;
  }).join('')}</tbody></table>`;
}

function render() {
  const list = visible();
  const leads = list.filter((p) => LEAD.includes(p.stage));
  const runs = list.filter((p) => RUN.includes(p.stage));
  const ends = list.filter((p) => END.includes(p.stage));
  const open = P.tasks.filter((t) => t.status !== '完了' && list.some((p) => p.id === t.project_id));
  const won = P.projects.filter((p) => [...RUN, '納品完了'].includes(p.stage) && !String(p.id).startsWith('past')).reduce((a, p) => a + (+p.amount_man || 0), 0);
  const pipe = P.projects.filter((p) => ['個別相談', '提案・見積'].includes(p.stage)).reduce((a, p) => a + (+p.amount_man || 0), 0);
  $('#pjKpis').innerHTML = [
    ['見込み客', `${P.projects.filter((p) => LEAD.slice(0, 3).includes(p.stage)).length}社`, `相談・見積中 ${pipe.toLocaleString()}万円`],
    ['調査中の企業', `${P.projects.filter((p) => RUN.includes(p.stage)).length}社`, `契約待ち ${P.projects.filter((p) => p.stage === '契約').length}社・過去の参加企業 ${P.projects.filter((p) => p.stage === '納品完了').length}件`],
    ['受注額（税別）', `${won.toLocaleString()}万円`, '進行中＋納品完了'],
    ['確認事項', `${open.length}件`, `期限切れ ${open.filter((t) => dueCls(t) === 'late').length}件・7日以内 ${open.filter((t) => dueCls(t) === 'due7').length}件`],
  ].map(([a, b, c]) => `<div class="kpi"><span>${a}</span><b>${b}</b><span>${c}</span></div>`).join('');
  document.querySelectorAll('#viewProjects [data-pview]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.pview === P.view));
  document.querySelectorAll('#viewProjects [data-porg]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.porg === P.org));
  $('#pjDoneBox').hidden = P.view !== 'tasks'; $('#pjOrgBox').hidden = P.view === 'ov';
  const box = $('#pjList');
  $('#pjSteps').innerHTML = stepsPanel();
  if (P.view === 'steps') box.innerHTML = matrixView(list);
  else if (P.view === 'map') { box.innerHTML = mapView(list); if (!P.wloaded) loadWorld().then(() => { P.wloaded = true; paintMap(visible()); }); else paintMap(list); }
  else if (P.view === 'ov') box.innerHTML = ovView();
  else if (P.view === 'lead') box.innerHTML = `<div class="kanban">${LEAD.map((s) => { const c = leads.filter((p) => p.stage === s); return `<section class="col"><h3>${esc(s)}<span>${c.length}</span></h3>${c.map(leadCard).join('') || '<p class="empty">なし</p>'}</section>`; }).join('')}</div>`;
  else if (P.view === 'run') box.innerHTML = runs.length ? `<div class="cgrid">${runs.sort((a, b) => RUN.indexOf(b.stage) - RUN.indexOf(a.stage)).map(runCard).join('')}</div>` : '<div class="empty">調査中の企業はない。「見込み客」で契約に進んだら「STEP1を始める」を押す。</div>';
  else if (P.view === 'tasks') box.innerHTML = tasksTable();
  else box.innerHTML = pastView(ends);
}

/* ---------- 編集（ダイアログ） ---------- */
function memberOptions(cur) {
  const ms = P.ctx.members();
  if (!ms.length) return null;
  return `<option value="">（未定）</option>${ms.map((m) => `<option value="${esc(m.name)}"${m.name === cur ? ' selected' : ''}>${esc(m.name)}（${esc(m.org || '')}）</option>`).join('')}${cur && !ms.some((m) => m.name === cur) ? `<option selected>${esc(cur)}</option>` : ''}`;
}
function personField(id, label, cur) {
  const o = memberOptions(cur);
  return `<div><label class="f" for="${id}">${label}</label>${o ? `<select id="${id}">${o}</select>` : `<input id="${id}" maxlength="40" value="${esc(cur || '')}">`}</div>`;
}
function openEditor(id) {
  const p = id ? proj(id) : { industry: '', client_name: '', stage: '問い合わせ', plan: '海外調査', amount_man: 100, alibaba: 'なし', sales_org: 'SandBoxConnections', country: 'タイ' };
  if (!p) return;
  P.editing = p.id || null;
  const st = p.id ? stepsOf(p.id) : [];
  const d = $('#dProject');
  d.innerHTML = `<form id="pjForm" method="dialog">
   <div class="dhead"><h2>${p.id ? esc(p.client_name) : '新しい見込み客'}</h2><button class="btn" value="cancel" formnovalidate aria-label="閉じる">×</button></div>
   <div class="form">
    <div class="wide"><label class="f" for="pjClient">企業名（必須）</label><input id="pjClient" required maxlength="120" value="${esc(p.client_name)}"></div>
    <div><label class="f" for="pjProduct">対象の商品</label><input id="pjProduct" maxlength="120" value="${esc(p.product_name || '')}"></div>
    <div><label class="f" for="pjCountry">国</label><select id="pjCountry"><option value="">（未定）</option>${opts(COUNTRIES, p.country)}${p.country && !COUNTRIES.includes(p.country) ? `<option selected>${esc(p.country)}</option>` : ''}</select></div>
    <div><label class="f" for="pjCity">都市</label><input id="pjCity" maxlength="40" value="${esc(p.city || '')}" placeholder="例：バンコク"></div>
    <div><label class="f" for="pjStage">段階</label><select id="pjStage">${opts([...LEAD, ...RUN, ...END], p.stage)}</select></div>
    <div><label class="f" for="pjPlan">プラン</label><select id="pjPlan">${opts(Object.keys(PLANS), p.plan)}</select></div>
    <div><label class="f" for="pjAmount">金額（万円・税別）</label><input id="pjAmount" type="number" min="0" step="1" value="${p.amount_man ?? ''}"></div>
    <div><label class="f" for="pjAli">アリババ掲載</label><select id="pjAli">${opts(ALIBABA, p.alibaba)}</select></div>
    <div><label class="f" for="pjOrg">営業の窓口</label><select id="pjOrg">${opts(ORGS, p.sales_org)}</select></div>
    ${personField('pjSales', '営業担当', p.sales_owner)}
    ${personField('pjResearch', '調査担当', p.research_owner)}
    <div><label class="f" for="pjRef">紹介元</label><input id="pjRef" maxlength="80" value="${esc(p.referral || '')}"></div>
    <div><label class="f" for="pjContact">先方の担当者（役職・氏名）</label><input id="pjContact" maxlength="80" value="${esc(p.contact_person || '')}"></div>
    <div class="wide"><label class="f" for="pjNext">次にやること</label><input id="pjNext" maxlength="200" value="${esc(p.next_action || '')}"></div>
    <div><label class="f" for="pjNextDate">その期限</label><input id="pjNextDate" type="date" value="${esc(p.next_action_date || '')}"></div>
    <div><label class="f" for="pjStart">STEP1の開始日</label><input id="pjStart" type="date" value="${esc(p.start_date || '')}"></div>
    <div class="wide"><label class="f" for="pjHyp">決定した仮説（STEP2）</label><textarea id="pjHyp" rows="2" maxlength="400">${esc(p.hypothesis || '')}</textarea></div>
    <div><label class="f" for="pjInd">業界</label><select id="pjInd"><option value="">（未分類）</option>${opts(INDUSTRIES, p.industry)}${p.industry && !INDUSTRIES.includes(p.industry) ? `<option selected>${esc(p.industry)}</option>` : ''}</select></div>
    <div><label class="f" for="pjFy">年度</label><input id="pjFy" type="number" min="2015" max="2100" value="${esc(p.fiscal_year ?? '')}"></div>
    <div class="wide"><label class="f" for="pjProg">プログラム・事業</label><input id="pjProg" maxlength="200" value="${esc(p.program || '')}" placeholder="例：2025年度 2×2インターンシップ"></div>
    <div class="wide"><label class="f" for="pjReport">報告書・資料のリンク</label><input id="pjReport" type="url" value="${esc(p.report_url || '')}" placeholder="https://drive.google.com/..."></div>
    <div class="wide"><label class="f" for="pjSum">調査の内容・成果の要約</label><textarea id="pjSum" rows="3" maxlength="2000">${esc(p.summary || '')}</textarea></div>
    <div class="wide"><label class="f" for="pjNote">メモ</label><textarea id="pjNote" rows="3" maxlength="2000">${esc(p.note || '')}</textarea></div>
   </div>
   ${p.id ? `
   <h3 class="dsec">調査の日程（STEP1〜5）</h3>
   <div class="row"><button type="button" class="chip" id="pjStdSteps">開始日から標準の日程で埋める</button><span class="note">サンプルの報告書と同じ長さ（20・11・45・31・30日）</span></div>
   <table class="stack psteps"><thead><tr><th>STEP</th><th>開始</th><th>終了</th><th>報告日</th><th>状況</th></tr></thead><tbody>${st.map((s) => `<tr data-step="${s.step}">
     <td><span class="sb s${s.step} done">${s.step}</span> ${STEP_NAME[s.step - 1]}</td>
     <td><input type="date" data-k="start_date" value="${esc(s.start_date || '')}" aria-label="STEP${s.step}の開始"></td>
     <td><input type="date" data-k="end_date" value="${esc(s.end_date || '')}" aria-label="STEP${s.step}の終了"></td>
     <td><input type="date" data-k="report_date" value="${esc(s.report_date || '')}" aria-label="STEP${s.step}の報告日"></td>
     <td><select data-k="status" aria-label="STEP${s.step}の状況">${opts(STEP_ST, s.status)}</select></td></tr>`).join('')}</tbody></table>
   <h3 class="dsec">確認事項と担当</h3>
   <div class="row"><button type="button" class="chip" id="pjStdTasks">標準の確認事項を入れる</button></div>
   <div id="pjTasks"></div>
   <div class="form taskadd">
    <div class="wide"><label class="f" for="tTitle">確認事項を追加</label><input id="tTitle" maxlength="200" placeholder="例：タイ語ラベル案の確認"></div>
    <div><label class="f" for="tStep">STEP</label><select id="tStep"><option value="">—</option>${[1, 2, 3, 4, 5].map((n) => `<option>${n}</option>`).join('')}</select></div>
    <div><label class="f" for="tSide">担当</label><select id="tSide">${opts(SIDES, '企業様')}</select></div>
    <div><label class="f" for="tDue">期限</label><input id="tDue" type="date"></div>
    <div><button type="button" class="btn" id="tAdd">追加</button></div>
   </div>` : '<p class="note">保存すると、STEP1〜5の日程と確認事項を入れられる。</p>'}
   <p class="note" id="pjMsg" role="status"></p>
   <div class="row dfoot"><button class="btn primary" value="save" id="pjSave">保存する</button>${p.id ? '<button type="button" class="btn ghost" id="pjDel">この参加企業を削除</button>' : ''}</div>
  </form>`;
  if (p.id) paintTasks(p.id);
  d.showModal();
}
function paintTasks(pid) {
  const ts = tasksOf(pid).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  $('#pjTasks').innerHTML = ts.length ? `<table class="stack ptasks"><thead><tr><th>確認事項</th><th>STEP</th><th>担当</th><th>期限</th><th>状況</th><th></th></tr></thead><tbody>${ts.map((t) => `<tr class="${dueCls(t)}">
    <td>${esc(t.title)}</td><td>${t.step || ''}</td><td>${esc(t.side)}</td><td>${t.due ? md(t.due) : '—'}</td>
    <td><select data-tst="${esc(t.id)}" aria-label="状況">${opts(TASK_ST, t.status)}</select></td>
    <td><button type="button" class="chip" data-tdel="${esc(t.id)}" aria-label="削除">削除</button></td></tr>`).join('')}</tbody></table>` : '<p class="note">まだない。</p>';
}
function readForm() {
  const v = (id) => $('#' + id).value.trim();
  const amt = v('pjAmount');
  return { client_name: v('pjClient'), product_name: v('pjProduct'), country: v('pjCountry'), city: v('pjCity'), stage: v('pjStage'), plan: v('pjPlan'),
    amount_man: amt === '' ? null : Number(amt), alibaba: v('pjAli'), sales_org: v('pjOrg'), sales_owner: v('pjSales'), research_owner: v('pjResearch'),
    referral: v('pjRef'), contact_person: v('pjContact'), next_action: v('pjNext'), next_action_date: v('pjNextDate') || null, start_date: v('pjStart') || null,
    hypothesis: v('pjHyp'), note: v('pjNote'), fiscal_year: v('pjFy') ? Number(v('pjFy')) : null, program: v('pjProg'), report_url: v('pjReport'), summary: v('pjSum'), industry: v('pjInd') };
}
function readSteps(pid) {
  return [...document.querySelectorAll('#dProject tr[data-step]')].map((tr) => {
    const g = (k) => tr.querySelector(`[data-k="${k}"]`).value;
    const old = stepsOf(pid)[+tr.dataset.step - 1];
    return { project_id: pid, step: +tr.dataset.step, start_date: g('start_date') || null, end_date: g('end_date') || null, report_date: g('report_date') || null, status: g('status'), note: old.note || '' };
  });
}
async function save(e) {
  e.preventDefault(); const msg = $('#pjMsg');
  const doc = readForm();
  if (!doc.client_name) { msg.textContent = '企業名は必須。'; return; }
  if (doc.report_url && !/^https?:\/\//.test(doc.report_url)) { msg.textContent = '報告書のリンクは http(s):// で始まるものだけ。'; return; }
  try {
    const saved = await db.project(P.editing ? { id: P.editing, ...doc } : doc);
    if (P.editing) await db.steps(readSteps(saved.id));
    const wasNew = !P.editing;
    render();
    if (wasNew) { openEditor(saved.id); $('#pjMsg').textContent = '保存した。日程と確認事項を入れられる。'; } else { $('#dProject').close(); }
  } catch (err) { msg.textContent = '保存できなかった：' + (err.message || ''); }
}

/* ---------- 画面の起動 ---------- */
export async function show(ctx) {
  P.ctx = ctx;
  if (!P.loaded) {
    try { await db.load(); P.loaded = true; } catch (err) {
      const notReady = /projects|relation|does not exist|schema cache/i.test(err.message || '');
      $('#pjList').innerHTML = `<div class="empty">${notReady ? 'データベースの準備がまだ。管理者が Supabase で <code>supabase/v4_projects.sql</code> を実行すると使えるようになる。' : '参加企業を読み込めなかった：' + esc(err.message || '')}</div>`;
      return;
    }
  }
  if (!P.wired) {
    P.wired = true;
    $('#pjCountryF').innerHTML = `<option value="">すべての国</option>${opts(COUNTRIES, '')}`;
    let t; $('#pjQ').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { P.q = e.target.value.trim(); render(); }, 250); });
    $('#pjCountryF').addEventListener('change', (e) => { P.country = e.target.value; render(); });
    $('#pjDone').addEventListener('change', (e) => { P.showDone = e.target.checked; render(); });
    $('#pjNew').addEventListener('click', () => openEditor(null));
    const root = $('#viewProjects'); const dlg = $('#dProject');
    root.addEventListener('click', async (e) => {
      const v = e.target.closest('[data-pview]'); if (v) { P.view = v.dataset.pview; render(); return; }
      const o = e.target.closest('[data-porg]'); if (o) { P.org = o.dataset.porg; render(); return; }
      const yy = e.target.closest('[data-pyear]'); if (yy) { P.year = yy.dataset.pyear; render(); return; }
      const yr = e.target.closest('[data-pyr]'); if (yr) { P.yr = yr.dataset.pyr; P.mapSel = ''; render(); return; }
      const ct = e.target.closest('[data-pcty]'); if (ct) { P.mapSel = P.mapSel === ct.dataset.pcty ? '' : ct.dataset.pcty; render(); return; }
      const oi = e.target.closest('[data-ovind]'); if (oi) { P.ovInd = oi.dataset.ovind; P.view = 'ov'; render(); return; }
      const ol = e.target.closest('[data-ovlv]'); if (ol) { P.ovLevel = ol.dataset.ovlv; render(); return; }
      const oy = e.target.closest('[data-ovyr]'); if (oy) { P.ovYr = oy.dataset.ovyr; render(); return; }
      const om = e.target.closest('[data-ovmode]'); if (om) { P.ovMode = om.dataset.ovmode; render(); return; }
      const ps = e.target.closest('[data-pstep]'); if (ps) { P.view = 'steps'; P.yr = '進行中'; render(); return; }
      const mv = e.target.closest('[data-move]');
      if (mv) {
        e.stopPropagation(); const p = proj(mv.dataset.move); const to = mv.dataset.to;
        const doc = { id: p.id, stage: to };
        if (to === 'STEP1' && !p.start_date) doc.start_date = today();
        try { await db.project(doc); if (to === 'STEP1') { P.view = 'run'; openEditor(p.id); $('#pjMsg').textContent = 'STEP1を開始した。「標準の日程で埋める」「標準の確認事項を入れる」で準備できる。'; } render(); } catch (err) { $('#pjStatus').textContent = '変更できなかった：' + err.message; }
        return;
      }
      const op = e.target.closest('[data-open]'); if (op && !e.target.closest('select,button,a[target]')) { e.preventDefault(); openEditor(op.dataset.open); }
    });
    root.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('[data-open].pj, tr[data-open]')) openEditor(e.target.dataset.open); if (e.key === 'Enter' && e.target.matches('tr[data-pcty]')) { P.mapSel = e.target.dataset.pcty; render(); } });
    const taskStatus = async (e) => {
      const s = e.target.closest('select[data-tst]'); if (!s) return;
      const t = P.tasks.find((x) => x.id === s.dataset.tst);
      try { await db.task({ ...t, status: s.value }); } catch (err) { s.value = t.status; return; }
      render(); if (dlg.open && P.editing) paintTasks(P.editing);
    };
    root.addEventListener('change', taskStatus); dlg.addEventListener('change', taskStatus);
    dlg.addEventListener('submit', (e) => { if (e.submitter?.value === 'save') save(e); });
    dlg.addEventListener('click', async (e) => {
      const pid = P.editing; const msg = $('#pjMsg');
      if (e.target.id === 'pjStdSteps') {
        let d = $('#pjStart').value || proj(pid).start_date;
        if (!d) { msg.textContent = '先に「STEP1の開始日」を入れてほしい。'; return; }
        document.querySelectorAll('#dProject tr[data-step]').forEach((tr, i) => {
          const end = addDays(d, STD_DAYS[i] - 1);
          tr.querySelector('[data-k="start_date"]').value = d; tr.querySelector('[data-k="end_date"]').value = end; tr.querySelector('[data-k="report_date"]').value = end;
          d = addDays(end, 1);
        });
        msg.textContent = '日程を入れた。「保存する」で確定する。';
      }
      if (e.target.id === 'pjStdTasks') {
        const st = readSteps(pid);
        if (!st.every((s) => s.end_date)) { msg.textContent = '先にSTEP1〜5の終了日を入れて保存してほしい（標準の日程で埋めると早い）。'; return; }
        const have = new Set(tasksOf(pid).map((t) => t.title));
        try {
          for (const x of STD_TASKS) if (!have.has(x.title)) await db.task({ project_id: pid, step: x.step, title: x.title, side: x.side, due: addDays(st[x.from - 1].end_date, x.off), status: '要確認', owner_name: '' });
          paintTasks(pid); render(); msg.textContent = '標準の確認事項を入れた。';
        } catch (err) { msg.textContent = '入れられなかった：' + err.message; }
      }
      if (e.target.id === 'tAdd') {
        const title = $('#tTitle').value.trim(); if (!title) { msg.textContent = '確認事項の内容を入れてほしい。'; return; }
        try { await db.task({ project_id: pid, title, step: $('#tStep').value ? +$('#tStep').value : null, side: $('#tSide').value, due: $('#tDue').value || null, status: '要確認', owner_name: '' }); $('#tTitle').value = ''; paintTasks(pid); render(); } catch (err) { msg.textContent = '追加できなかった：' + err.message; }
      }
      const del = e.target.closest('[data-tdel]');
      if (del) { try { await db.delTask(del.dataset.tdel); paintTasks(pid); render(); } catch (err) { msg.textContent = '削除できなかった：' + err.message; } }
      if (e.target.id === 'pjDel') {
        if (!$('#pjDel').dataset.sure) { $('#pjDel').dataset.sure = '1'; $('#pjDel').textContent = 'もう一度押すと削除（元に戻せない）'; return; }
        try { await db.delProject(pid); dlg.close(); render(); } catch (err) { msg.textContent = '削除できなかった：' + err.message; }
      }
    });
  }
  render();
}
