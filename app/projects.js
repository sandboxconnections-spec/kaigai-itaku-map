// 案件：見込み客 → 契約 → STEP1〜5 → 納品完了 を、SandBoxConnections と日本エージェンシーで一緒に見る
import { esc } from './worldmap.js';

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
// 報告書の「確認事項と担当」の標準形（期限は各STEPの終わりからの日数）
const STD_TASKS = [
  { step: 1, title: '検証する仮説の選択', side: '企業様', from: 1, off: 0 },
  { step: 2, title: '商品サンプルの発送（30本）', side: '企業様', from: 2, off: 10 },
  { step: 3, title: '小売店ヒアリングで聞きたい点', side: '企業様', from: 3, off: -5 },
  { step: 5, title: '取引条件（卸価格・ロット・支払条件・リードタイム）', side: '企業様', from: 5, off: 5 },
  { step: 5, title: '営業資料の最終確認・ディストリビューターへの送付', side: '調査担当', from: 5, off: 10 },
];

const P = { ctx: null, projects: [], steps: [], tasks: [], view: 'run', q: '', country: '', org: 'すべて', year: 'すべて', showDone: false, loaded: false, wired: false, editing: null };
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
      Object.assign(P, { projects: d.projects, steps: d.steps, tasks: d.tasks }); return;
    }
    const sb = P.ctx.sb;
    const [a, b, c] = await Promise.all([sb.from('projects').select('*').order('updated_at', { ascending: false }), sb.from('project_steps').select('*'), sb.from('project_tasks').select('*').order('due')]);
    for (const r of [a, b, c]) if (r.error) throw r.error;
    Object.assign(P, { projects: a.data, steps: b.data, tasks: c.data });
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
    && (!q || [p.client_name, p.product_name, p.country, p.city, p.plan, p.sales_owner, p.research_owner, p.note, p.hypothesis, p.summary, p.program, p.fiscal_year].join(' ').toLowerCase().includes(q)));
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
function tasksTable() {
  const ids = new Set(visible().map((p) => p.id));
  const rows = P.tasks.filter((t) => ids.has(t.project_id) && (P.showDone || t.status !== '完了'))
    .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  if (!rows.length) return '<div class="empty">確認事項はない。</div>';
  return `<table class="stack ptasks"><thead><tr><th>期限</th><th>案件</th><th>STEP</th><th>内容</th><th>担当</th><th>状況</th></tr></thead><tbody>${rows.map((t) => {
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
    ['進行中の案件', `${P.projects.filter((p) => RUN.includes(p.stage)).length}社`, `契約待ち ${P.projects.filter((p) => p.stage === '契約').length}社・過去案件 ${P.projects.filter((p) => p.stage === '納品完了').length}件`],
    ['受注額（税別）', `${won.toLocaleString()}万円`, '進行中＋納品完了'],
    ['確認事項', `${open.length}件`, `期限切れ ${open.filter((t) => dueCls(t) === 'late').length}件・7日以内 ${open.filter((t) => dueCls(t) === 'due7').length}件`],
  ].map(([a, b, c]) => `<div class="kpi"><span>${a}</span><b>${b}</b><span>${c}</span></div>`).join('');
  document.querySelectorAll('#viewProjects [data-pview]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.pview === P.view));
  document.querySelectorAll('#viewProjects [data-porg]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.porg === P.org));
  $('#pjDoneBox').hidden = P.view !== 'tasks';
  const box = $('#pjList');
  if (P.view === 'lead') box.innerHTML = `<div class="kanban">${LEAD.map((s) => { const c = leads.filter((p) => p.stage === s); return `<section class="col"><h3>${esc(s)}<span>${c.length}</span></h3>${c.map(leadCard).join('') || '<p class="empty">なし</p>'}</section>`; }).join('')}</div>`;
  else if (P.view === 'run') box.innerHTML = runs.length ? `<div class="cgrid">${runs.sort((a, b) => RUN.indexOf(b.stage) - RUN.indexOf(a.stage)).map(runCard).join('')}</div>` : '<div class="empty">進行中の案件はない。「見込み客」で契約に進んだら「STEP1を始める」を押す。</div>';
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
  const p = id ? proj(id) : { client_name: '', stage: '問い合わせ', plan: '海外調査', amount_man: 100, alibaba: 'なし', sales_org: 'SandBoxConnections', country: 'タイ' };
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
   <div class="row dfoot"><button class="btn primary" value="save" id="pjSave">保存する</button>${p.id ? '<button type="button" class="btn ghost" id="pjDel">この案件を削除</button>' : ''}</div>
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
    hypothesis: v('pjHyp'), note: v('pjNote'), fiscal_year: v('pjFy') ? Number(v('pjFy')) : null, program: v('pjProg'), report_url: v('pjReport'), summary: v('pjSum') };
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
      $('#pjList').innerHTML = `<div class="empty">${notReady ? 'データベースの準備がまだ。管理者が Supabase で <code>supabase/v4_projects.sql</code> を実行すると使えるようになる。' : '案件を読み込めなかった：' + esc(err.message || '')}</div>`;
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
    root.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('[data-open].pj')) openEditor(e.target.dataset.open); });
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
