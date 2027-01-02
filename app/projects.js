// 参加企業：見込み客 → 契約 → STEP1〜5 → 納品完了 を、SandBoxConnections と日本エージェンシーで一緒に見る
import { stName } from './st_words.js';
import { termOf } from './term.js';
import { PLAN_NAMES, planPriceMan, planLabel, loadMenu } from './menu_store.js';
import { esc, loadWorld, drawWorld, wirePins } from './worldmap.js';
import { isNetErr, NET_MSG } from './net.js';
import { surveyBoxHtml, openSurveyEditor, downloadCsv } from './surveys.js';
import { assemble, openReport } from './report.js';
import { openShares } from './shares.js';
import { boxHtml as backBox, wireBox } from './price_back.js';
import { monthRow, monthSort, monthText, monthLabel, shiftMonth, recDay } from './monthly.js';
import { SIDES2, DITEMS, rowOf, sideDone, waiting, finishNote, stateText } from './delivery.js';
import { curFY, firstSurvey, norm, groupByCompany, surveyLabel, pickerHtml } from './company_pick.js';
import { VENUES, INTEREST, COND, NEXT, CONSENT, cleanMeeting, meetingSummary } from './meeting.js';
import { hasContact } from './contacts.js';
import { evaluate, measure, goalLine, ownHighRate, defaultsOf } from './goal.js';
import { goalCard, goalTiles, goalTable, openGoal } from './goal_ui.js';
import { quality, backNote, STATE_TEXT, summary } from './quality.js';
import { alertMap, alertNote as fixNote } from './record_alerts.js';
import { suggestPlan, isField, overlaps, overlapGroups } from './plan_match.js';
import { openBulk } from './bulk_plan.js';
import { openMerge } from './plan_merge.js';
import { nextSteps } from './next_step.js';
import { afterAsk, afterDue, repeatRates, hasAfter } from './after.js';
import { checkProfile, cleanProfile, shrinkToFit, applyAlt, draftNote, fromForm, kindBars, mergeDraft, PF_NAME, profileForm, readForm as readProfForm, sheetDoc, sheetHtml, SHEET_CSS } from './company_sheet.js';
import { NONE as ROAD_NONE, ROAD_CSS, autoDone, fairLabel, pickRound, plan, roadDoc, roadHtml, roadRow, roadText, rounds } from './road.js';
import { agendaItems, agendaText, buildMeet, meetSection, movedWith, nextMeet, openDec, overdue, readRun, runHtml } from './meets.js';
import { askText, gateFrom, intakeState, intakeSummary, openIntake } from './intake.js';
import { askCount, noteFor, titleOf, unitOf, likeItem } from './assign_text.js';
import { TYPES, TYPE_IDS, FRAME, GATE, GATE_TASKS, typeOf, typeName, suggest } from './mkt_types.js';

const $ = (s, r = document) => r.querySelector(s);
const LEAD = ['問い合わせ', '個別相談', '提案・見積', '契約'];
const RUN = ['STEP1', 'STEP2', 'STEP3', 'STEP4', 'STEP5'];
const END = ['納品完了', '保留', '失注'];
const STEP_NAME = ['国内での事前調査', '仮説の決定・調査計画', '現地調査（toC）', '小売店ヒアリング（toB）', '営業資料の作成'];
const STD_DAYS = [20, 11, 45, 31, 30]; // 報告書サンプルの日程（8/1〜12/15）と同じ長さ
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

// 調査計画と調査の記録（v8）。記録は3種類だけ：インタビュー／店頭調査／机上調査
const RKINDS = ['インタビュー', '店頭調査', '机上調査', 'やり取り', '打ち合わせ']; // やり取り＝企業・インポーターとのメール（調査アプリから入る）／打ち合わせ＝小売店・バイヤーとの打ち合わせ（v33）
const RTARGETS = ['消費者', '小売店・バイヤー', '輸入業者・卸', '飲食店・ホテル', '企業・団体', '行政・公的機関'];
const DECK = ['国の概況', '使用シーン', 'ペルソナ', 'ターゲット市場', '競合・価格', '販路・取扱条件', '展示会', '規制・法律'];
const REC_ST = ['未確認', '確認済み', '差し戻し'];
// 標準の調査計画：調査ステップ（サービス資料）に沿った雛形。件数は目安なので、企業様と決めて直す
const STD_PLAN = [
  { step: 1, kind: '机上調査', target: '', topic: '国の概況（市場規模・成長・主な企業）', goal: 1 },
  { step: 1, kind: '机上調査', target: '', topic: '規制・法律（輸入・表示・認証・関税）', goal: 1 },
  { step: 1, kind: '机上調査', target: '', topic: '該当する展示会', goal: 1 },
  { step: 3, kind: 'インタビュー', target: '消費者', topic: '利用シーン・受容性（グループインタビュー・試食・試飲）', goal: 20 },
  { step: 3, kind: '店頭調査', target: '', topic: '競合商品の価格・棚・輸入業者', goal: 10 },
  { step: 4, kind: 'インタビュー', target: '小売店・バイヤー', topic: '取扱意向と条件（価格・ロット・販路）', goal: 5 },
  { step: 4, kind: 'インタビュー', target: '輸入業者・卸', topic: '輸入・流通の条件', goal: 3 },
];
// 個人の連絡先らしきもの（メール・電話番号）は記録に入れない

// 1社あたりの調査コストと成果（v9）。費用の明細はSandBoxConnectionsだけが見る
const COST_CATS = ['学生への謝礼・日当', '現地の交通費', '宿泊費', '通訳・翻訳', 'サンプル・送料', '社内の人件費', '日本エージェンシーへの配分', 'その他'];
const COST_COLORS = ['#9cc3cd', '#e3cf8a', '#4c8a9b', '#2c566b', '#b3535e', '#3b4650', '#9AA4AD', '#d3e4e8'];
const NEXTS = ['', 'なし', '展示会パッケージ', 'アリババ掲載', '商談中', '取引開始', 'その他'];
const NEXT_OK = ['展示会パッケージ', 'アリババ掲載', '商談中', '取引開始'];
const man = (yen) => `${(Math.round(yen / 1000) / 10).toLocaleString()}万円`;

const P = { roads: [], roadReady: false, profs: [], meets: [], cmeets: [], csReady: false, cphotos: {}, cards: [], intake: [], intakeReady: false, merges: [], mergeReady: false, recLack: false, recAlert: false, recNoItem: false, rv: null, goals: [], goalReady: false, goalF: '調査中', month: '', mnotes: [], dchecks: [], shareReady: false, saving: null, finOk: '', ctx: null, menu: [], projects: [], companies: [], steps: [], tasks: [], overviews: [], plan: [], records: [], obs: [], surveys: [], sresp: [], ritems: [], riReady: false, obsOk: false, pstu: [], studs: [], assigns: [], asReady: false, pushReady: {}, costs: [], cready: true, costYr: 'すべて', rready: true, recPid: '', recKind: 'すべて', recSt: 'すべて', yr: '進行中', mapSel: '', ovInd: 'すべて', ovLevel: 'すべて', ovYr: 'すべて', ovMode: 'card', wloaded: false, view: 'steps', q: '', country: '', org: 'すべて', year: 'すべて', showDone: false, loaded: false, wired: false, editing: null };
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const md = (iso) => (iso ? `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}` : '');
const stepsOf = (pid) => [1, 2, 3, 4, 5].map((n) => P.steps.find((s) => s.project_id === pid && s.step === n) || { project_id: pid, step: n, status: '未着手' });
const tasksOf = (pid) => P.tasks.filter((t) => t.project_id === pid);
const openTasks = (pid) => tasksOf(pid).filter((t) => t.status !== '完了');
const proj = (id) => P.projects.find((p) => p.id === id);
// 企業は1社1つ（v32）。projects の1行は「その企業の、ある年度・ある国の調査」
const groupOf = (p) => groupByCompany(P.projects, P.companies).find((g) => g.surveys.some((x) => x.id === p.id));
const nCo = (list) => groupByCompany(list, P.companies).length;
const dueCls = (t) => (t.status === '完了' || !t.due ? '' : t.due < today() ? 'late' : t.due <= addDays(today(), 7) ? 'due7' : '');
const planOf = (pid) => P.plan.filter((r) => r.project_id === pid).sort((a, b) => (a.step || 9) - (b.step || 9) || a.sort - b.sort);
const recsOf = (pid) => P.records.filter((r) => r.project_id === pid);
// 計画があるのに、どの課題の記録かが付いていない記録。計画の実績にも、成果の数字にも入らない
const noItem = (r) => r.status !== '差し戻し' && !r.plan_item_id && P.plan.some((x) => x.project_id === r.project_id);
// 値札の写真も同じ（学生アプリの課題の件数・成果の数字は、写真も数える）
// 「要確認」の印（No.195）：書きまちがい・二重かもしれない記録。人が確認済みにしたものには出ない
const alertsNow = () => alertMap({ records: P.records, obs: P.obs, countryOf: (pid) => proj(pid)?.country || '', today: today() });
const alertHtml = (a) => (a ? `<small class="qal" title="${esc(a.map((x) => x.how).join('／'))}"><b>要確認</b>${esc(a.map((x) => x.label).join('・'))}</small>` : '');
const noItemObs = (o) => o.review_status !== '差し戻し' && !o.plan_item_id && P.plan.some((x) => x.project_id === o.project_id);
const doneOf = (item) => P.records.filter((r) => r.plan_item_id === item.id && r.status !== '差し戻し').length + P.obs.filter((o) => o.plan_item_id === item.id && o.review_status !== '差し戻し').length;
function progOf(pid) {
  const items = planOf(pid);
  const goal = items.reduce((a, r) => a + (+r.goal || 0), 0);
  const done = items.reduce((a, r) => a + Math.min(doneOf(r), +r.goal || 0), 0);
  return { items: items.length, goal, done, recs: recsOf(pid).length, back: recsOf(pid).filter((r) => r.status === '差し戻し').length, unchecked: recsOf(pid).filter((r) => r.status === '未確認').length };
}
const ovOf = (pid) => P.overviews.filter((o) => o.project_id === pid);
// ---- 調査の型（v36）----
const typeTag = (p) => { const t = typeOf(p); return t ? `<span class="tag mkt m${t.no}">${esc(t.name)}</span>` : ''; };
const planRow = (x) => ({ step: x.step, kind: x.kind, target: x.target, topic: x.topic, goal: x.goal });   // 聞き方・まとめ方は表に入れず、mkt_types.js から出す
const flowHtml = (t) => `<ol class="mktflow">${t.flow.map(([n, f, d]) => `<li class="s${n}"><small>STEP${n}</small><b title="${esc(FRAME[f] || '')}">${esc(f)}</b><span>${esc(d)}</span></li>`).join('')}</ol>`;
function typesPanel() {
  if (!P.typeReady) return '';
  const live = P.projects.filter((p) => RUN.includes(p.stage)); const n = (id) => live.filter((p) => p.survey_type === id).length; const none = live.filter((p) => !typeOf(p)).length;
  return `<details class="mkt3"><summary>調査の目的<span>${TYPES.map((t) => `${esc(t.name)} ${n(t.id)}件`).join('・')}${none ? `・<b>未選択 ${none}件</b>` : ''}</span></summary>
    <p class="note">企業の目的を選ぶと、調べること・聞き方・まとめ方・報告書の結論の書き方がそろう。「編集する」の「調査の目的を選択する」で選ぶ。</p>
    <div class="mktgrid">${TYPES.map((t) => `<section class="mktc m${t.no}"><h4>${esc(t.name)}</h4><p class="g">${esc(t.goal)}</p>${flowHtml(t)}<p><b>納めるもの</b>${esc(t.out)}</p><p><b>結論の書き方</b>${esc(t.end)}</p></section>`).join('')}</div>
    <p class="note">${Object.entries(FRAME).map(([k, v]) => `<b>${esc(k)}</b>：${esc(v)}`).join('　')}</p></details>`;
}
// 編集画面の「調査の型」：最初の確認5つ → すすめる型 → 型を選ぶ
function typeField(p) {
  if (!P.typeReady) return '';
  const a = { ...gateFrom(intakeOf(p.id)), ...(p.type_check || {}) };
  return `<fieldset class="wide mktpick" id="pjTypeBox"><legend>調査の目的を選択する</legend>
    <p class="note">最初の打ち合わせで5つ確認すると、合う目的が表示される。</p>
    <div class="mktq">${GATE.map((g) => `<div data-gate="${g.id}"><span>${esc(g.q)}</span><span class="opts">${['yes', 'no'].map((k) => `<label><input type="radio" name="gt_${g.id}" value="${k}"${a[g.id] === k ? ' checked' : ''}> ${esc(g[k])}</label>`).join('')}</span></div>`).join('')}</div>
    <p id="pjTypeHint" role="status"></p>
    <label class="f" for="pjType">目的</label><select id="pjType"><option value="">（未選択）</option>${TYPE_IDS.map((k) => `<option value="${esc(k)}"${k === p.survey_type ? ' selected' : ''}>${esc(typeName(k))}</option>`).join('')}</select>
    <div id="pjTypeInfo"></div></fieldset>`;
}
const readGate = () => Object.fromEntries(GATE.map((g) => [g.id, document.querySelector(`#pjTypeBox input[name="gt_${g.id}"]:checked`)?.value]).filter(([, v]) => v));
function paintType(pid) {
  const box = $('#pjTypeBox'); if (!box) return;
  const s = suggest(readGate()); const sel = $('#pjType'); const t = typeOf(sel.value);
  const todo = s.before.filter((k) => !pid || !tasksOf(pid).some((x) => x.title === GATE_TASKS[k].title));
  $('#pjTypeHint').innerHTML = `<b>${s.type ? `合う目的：${esc(typeName(s.type))}` : s.state === 'theme' ? 'まだ受けられない' : '答えの途中'}</b>　${esc(s.why)}${s.type && s.type !== sel.value ? ` <button type="button" class="chip" data-tyuse="${esc(s.type)}">この目的にする</button>` : ''}
    ${s.before.length ? `<br>始める前にやること：${s.before.map((k) => esc(GATE_TASKS[k].title)).join('／')}${pid && todo.length ? ` <button type="button" class="chip" data-tytask>確認事項に入れる</button>` : pid ? '（確認事項に入っている）' : ''}` : ''}`;
  $('#pjTypeHint').className = s.state === 'theme' ? 'warnline' : '';
  $('#pjTypeInfo').innerHTML = t ? `<p class="g">${esc(t.goal)}。納めるもの：${esc(t.out)}</p>${flowHtml(t)}` : '';
  $('#pjHyp').placeholder = t ? `書き方：${t.hyp}` : '';
  const b = $('#pjStdPlan'); if (b) b.textContent = t ? `「${t.name}」の計画を入れる` : '標準の計画を入れる';
}
// ---- 報告書の項目（v20）：記録がどの項目の材料か ----
// 付けた項目 → 課題に付いた項目 → 営業資料の行き先と種類から推す、の順で決める
const RITEMS_DEMO = [['調査の目的と仮説', '何を確かめる調査か（企業の仮説）', 1, '', '机上調査', ''], ['国の概況', '人口・経済・消費の傾向', 2, '国の概況', '机上調査', ''],
  ['市場の大きさと伸び', '対象の市場の規模・成長・主な買い手', 2, 'ターゲット市場', '机上調査', ''], ['規制・制度', '輸入・表示・認証・成分の決まり', 2, '規制・法律', '机上調査', ''],
  ['関税・物流', '関税率、運び方と費用の目安', 1, '', '机上調査', ''], ['流通と販路', '小売・EC・卸の流れ', 2, '販路・取扱条件', '店頭調査', '小売店・バイヤー'],
  ['競合商品と価格', '同じ分野の商品・ブランド・価格帯', 5, '競合・価格', '店頭調査', '小売店・バイヤー'], ['売り場の様子', '棚の位置・量・見せ方', 3, '', '店頭調査', '小売店・バイヤー'],
  ['使う場面', 'いつ・どこで・誰と使うか', 3, '使用シーン', 'インタビュー', '消費者'], ['買う人の像（ペルソナ）', '年代・暮らし・買う理由', 3, 'ペルソナ', 'インタビュー', '消費者'],
  ['消費者の評価', '味・価格・見た目の受け止め', 5, '', 'インタビュー', '消費者'], ['輸入業者・バイヤーの条件', '取り扱う量・価格・要る書類', 2, '販路・取扱条件', 'インタビュー', '輸入業者・卸'],
  ['展示会・商談の機会', '出展先・時期・費用', 1, '展示会', '机上調査', ''], ['課題とリスク', '売るうえでの壁と、その手当て', 1, '', '机上調査', ''], ['次の打ち手（提案）', '仮説への答えと、次にやること', 1, '', '机上調査', '']]
  .map(([name, hint, goal, deck_section, task_kind, task_target], i) => ({ id: 'riD' + (i + 1), sort: (i + 1) * 10, name, hint, goal, deck_section, task_kind, task_target, active: true }));
const activeItems = () => P.ritems.filter((x) => x.active !== false).sort((a, b) => a.sort - b.sort);
function itemOf(r) {
  if (r.report_item_id) return r.report_item_id;
  const pi = r.plan_item_id && P.plan.find((x) => x.id === r.plan_item_id);
  if (pi && pi.report_item_id) return pi.report_item_id;
  if (!r.deck_section) return '';
  const c = activeItems().filter((x) => x.deck_section === r.deck_section);
  return (c.find((x) => x.task_kind === r.kind) || c[0] || {}).id || '';
}
// 担当学生に出した課題（v21）
const studName = (id) => (P.studs.find((x) => x.id === id) || {}).display_name || '（学生）';
const stuOf = (pid) => P.pstu.filter((x) => x.project_id === pid).map((x) => P.studs.find((s) => s.id === x.student_id)).filter((s) => s && s.active !== false);
const assignsOfItem = (pid, itemId) => { const ids = new Set(P.plan.filter((x) => x.project_id === pid && x.report_item_id === itemId).map((x) => x.id)); return P.assigns.filter((a) => ids.has(a.plan_item_id) && a.status !== '取り下げ'); };
const asLate = (a) => a.status === '出した' && a.overdue;
// 企業ごとの埋まり具合：確認済みの件数（未確認は添えるだけ）
// 値札の写真がどの項目の材料か：課題に付いた項目 → 「競合・価格」の店頭調査の項目
function obsItemOf(o) {
  const pi = o.plan_item_id && P.plan.find((x) => x.id === o.plan_item_id);
  if (pi && pi.report_item_id) return pi.report_item_id;
  const c = activeItems().filter((x) => x.deck_section === '競合・価格');
  return (c.find((x) => x.task_kind === '店頭調査') || c[0] || {}).id || '';
}
const obsOf = (pid) => P.obs.filter((o) => o.project_id === pid);
function meterOf(pid) {
  const recs = [...recsOf(pid), ...obsOf(pid).map((o) => ({ ...o, status: o.review_status || '未確認', _obs: true }))];
  // 聞き取り票の回答は、票に付けた項目に1人1件で数える（数字の回答なので確認済みとして数える）
  const svItem = Object.fromEntries(P.surveys.filter((s) => s.project_id === pid && s.report_item_id).map((s) => [s.id, s.report_item_id]));
  for (const r of P.sresp) if (r.project_id === pid && svItem[r.survey_id]) recs.push({ status: '確認済み', report_item_id: svItem[r.survey_id] });
  return activeItems().map((it) => {
    const mine = recs.filter((r) => (r._obs ? obsItemOf(r) : itemOf(r)) === it.id);
    const ok = mine.filter((r) => r.status === '確認済み').length, wait = mine.filter((r) => r.status === '未確認').length;
    const task = P.plan.some((x) => x.project_id === pid && x.report_item_id === it.id);
    return { it, ok, wait, task, state: it.goal <= 0 || ok >= it.goal ? 'full' : ok > 0 ? 'part' : 'empty' };
  });
}
// その企業が調査した国：参加企業の国＋その企業の概況・記録に出てくる国
function countriesOf(p) {
  const set = new Set([p.country, ...ovOf(p.id).map((o) => o.country), ...recsOf(p.id).map((r) => r.country)].map((c) => (c || '').trim()).filter((c) => c && c !== '未記入'));
  return [...set];
}
const ovBadge = (p) => { const n = ovOf(p.id).length; return n ? `<span class="ovb-badge" title="この企業の報告書から取り出した概況">概況 ${n}件</span>` : ''; };
const opts = (arr, cur) => arr.map((v) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(stName(v))}</option>`).join('');

/* ---------- データの出入り口（デモはこの端末だけ） ---------- */
const LSK = 'itaku:projects';
const db = {
  async load() {
    const menu = loadMenu(P.ctx).catch(() => []);   // メニュー表（v27）。無ければ予備の値段
    if (P.ctx.demo) {
      P.menu = await menu;
      let d = null; try { d = JSON.parse(localStorage.getItem(LSK)); } catch { /* なし */ }
      if (!d) d = await fetch('data/projects_sample.json').then((r) => r.json()).catch(() => ({ projects: [], steps: [], tasks: [] }));
      Object.assign(P, { projects: d.projects, steps: d.steps, tasks: d.tasks, plan: d.plan || [], records: d.records || [], costs: d.costs || [], obs: d.obs || [], surveys: d.surveys || [], sresp: d.sresp || [] });
      P.svReady = true; P.typeReady = true;
      P.companies = d.companies || (await fetch('data/companies_sample.json').then((r) => r.json()).catch(() => ({}))).companies || [];
      if (!P.overviews.length) P.overviews = d.overviews || (await fetch('data/projects_sample.json').then((r) => r.json()).catch(() => ({}))).overviews || [];
      P.gapStu = 1;   // デモ：報告が途絶えた学生（架空）
      P.shareReady = true; P.mnotes = d.mnotes || []; P.dchecks = d.dchecks || []; P.goalReady = true; P.goals = d.goals || []; P.intakeReady = true; P.intakeMore = true; P.intake = d.intake || [];
      P.roadReady = true; P.roads = d.roads || []; P.csReady = true; P.profs = d.profs || []; P.meets = d.meets || []; P.cmeets = d.cmeets || []; P.cards = d.cards || [];
      if (!P.ritems.length) P.ritems = d.ritems || RITEMS_DEMO.map((x) => ({ ...x }));
      P.riReady = true; P.mergeReady = true; P.merges = d.merges || [];
      // デモ：担当学生（架空）。学生Aだけ通知がオン
      P.studs = [{ id: 'stD1', display_name: '学生A（架空）', active: true, return_date: addDays(today(), 40) }, { id: 'stD2', display_name: '学生B（架空）', active: true, return_date: addDays(today(), 5) }];
      P.pstu = [{ project_id: 'pjs1', student_id: 'stD1' }, { project_id: 'pjs1', student_id: 'stD2' }];
      P.pushReady = { stD1: 1 }; P.assigns = d.assigns || []; P.asReady = true;
      return;
    }
    // 通信はすべて同時に始める（1つずつ待つと、回線の遅い所で20倍待つ。2026-12-31 に直した。試験：scripts/slow_net.mjs）
    const sb = P.ctx.sb, inn = P.ctx.internal(), none = { data: [], error: null };
    // 電波が切れたときは「無い」と見せずに、読み込めなかったと知らせる（表がまだ無いときの error とは分ける）
    const all = async (...qs) => { const rs = await Promise.all(qs); if (rs.some((r) => isNetErr(r?.error))) throw new Error(NET_MSG); return rs; };
    const [[a, b, c, co, o, rp, rr, ri], [ob, sv, sr, mn, dc, gl, ik, iy], [pf, mt, cm, rd], [ps, st, ta, tp, pr, mg, pc], [tr, pg, tq, gp], mn27] = await all(
      all(sb.from('projects').select('*').order('updated_at', { ascending: false }), sb.from('project_steps').select('*'), sb.from('project_tasks').select('*').order('due'),
        sb.from('companies').select('id,name,name_norm,url,prefecture'), sb.from('market_overviews').select('*').order('country').order('industry'),
        sb.from('research_plan_items').select('*'), sb.from('research_records').select('*').order('recorded_on', { ascending: false }), sb.from('report_items').select('*').order('sort')),
      // 店頭の値札の写真（学生アプリ → 写真の読み取り）。参加企業に付いたものだけ
      all(sb.from('field_observations').select('id,project_id,plan_item_id,product_name,brand,store,city,country,price,currency,review_status,captured_at,created_at').not('project_id', 'is', null).order('created_at', { ascending: false }).limit(2000),
        sb.from('surveys').select('*').order('created_at'), sb.from('survey_responses').select('id,survey_id,project_id,answers,respondent,place,created_at').order('created_at', { ascending: false }).limit(5000),
        sb.from('month_notes').select('*'), sb.from('delivery_checks').select('*'), sb.from('project_goals').select('*'), sb.from('project_intake').select('*'), sb.from('project_intake').select('years').limit(1)),
      all(sb.from('company_profiles').select('*'), sb.from('project_meets').select('*'), sb.from('company_meetings').select('*'), sb.from('fair_roads').select('*')),
      // 担当学生への課題（v21）・まとめた課題（v41）・費用：運営だけ
      inn ? all(sb.from('project_students').select('project_id,student_id'), sb.from('students').select('id,display_name,active,return_date'), sb.from('task_assignments').select('*').order('created_at', { ascending: false }), sb.rpc('assignment_progress'), sb.rpc('push_ready_students'),
        sb.from('plan_merges').select('id,project_id,keep_id,keep_before,dropped,made_at').is('undone_at', null).order('id', { ascending: false }), sb.from('project_costs').select('*')) : Array(7).fill(none),
      // 学生の毎朝の活動報告：運営だけ
      inn ? all(sb.rpc('student_report_today'), sb.rpc('student_progress_summary'), sb.from('trip_requests').select('id', { count: 'exact', head: true }).eq('status', '申請中'), sb.rpc('student_report_gaps')) : Array(4).fill(none), menu);
    for (const r of [a, b, c]) if (r.error) throw r.error;
    const list = (r) => (r.error ? [] : r.data || []); P.menu = mn27;
    Object.assign(P, { projects: a.data, steps: b.data, tasks: c.data, companies: list(co), overviews: list(o), plan: list(rp), records: list(rr), ritems: list(ri), obs: list(ob), surveys: list(sv), sresp: list(sr), mnotes: list(mn), dchecks: list(dc), goals: list(gl), intake: list(ik), profs: list(pf), meets: list(mt), cmeets: list(cm), roads: list(rd), cphotos: {} });
    // 表や列がまだ無いとき（移行の前）は、その欄を出さない
    P.typeReady = !!a.data[0] && 'survey_type' in a.data[0]; P.rready = !rp.error && !rr.error; P.riReady = !ri.error; P.svReady = !sv.error; P.shareReady = !mn.error && !dc.error; P.goalReady = !gl.error;
    P.intakeReady = !ik.error; P.intakeMore = P.intakeReady && !iy.error; P.csReady = !pf.error && !mt.error && !cm.error; P.roadReady = !rd.error;
    if (inn) {
      P.asReady = !ta.error; P.pstu = list(ps); P.studs = list(st); const prog = Object.fromEntries(list(tp).map((x) => [x.id, x]));
      P.assigns = list(ta).map((x) => ({ ...x, rec_count: prog[x.id]?.rec_count ?? 0, overdue: !!prog[x.id]?.overdue })); P.pushReady = Object.fromEntries(list(pr).map((x) => [x.student_id, x.devices]));
      P.mergeReady = !mg.error; P.merges = list(mg); P.cready = !pc.error; P.costs = list(pc);
      P.gapStu = gp.error ? 0 : gp.data.length;   // v19 が無ければ出さない
      P.tripPending = tq.error ? 0 : tq.count || 0;
      P.unrep = tr.error ? 0 : tr.data.filter((x) => !x.reported).length;
      P.lateStu = pg.error ? 0 : pg.data.filter((x) => x.late).length;
    }
  },
  keep() { if (P.ctx.demo) try { localStorage.setItem(LSK, JSON.stringify({ merges: P.merges, projects: P.projects, companies: P.companies, steps: P.steps, tasks: P.tasks, plan: P.plan, records: P.records, costs: P.costs, ritems: P.ritems, obs: P.obs, assigns: P.assigns, surveys: P.surveys, sresp: P.sresp, mnotes: P.mnotes, dchecks: P.dchecks, goals: P.goals, intake: P.intake, profs: P.profs, meets: P.meets, cmeets: P.cmeets, cards: P.cards, roads: P.roads })); } catch { /* 保存できない環境 */ } },
  async project(doc) {
    doc.updated_at = new Date().toISOString();
    if (P.ctx.demo) { if (!doc.id) doc.id = 'pj' + Date.now(); const i = P.projects.findIndex((p) => p.id === doc.id); if (i >= 0) P.projects[i] = { ...P.projects[i], ...doc }; else P.projects.unshift(doc); this.keep(); return proj(doc.id); }
    const q = doc.id ? P.ctx.sb.from('projects').update(doc).eq('id', doc.id) : P.ctx.sb.from('projects').insert({ ...doc, created_by: P.ctx.email() });
    const { data, error } = await q.select().single(); if (error) throw error;
    const i = P.projects.findIndex((p) => p.id === data.id); if (i >= 0) P.projects[i] = data; else P.projects.unshift(data); return data;
  },
  // 企業を1社つくる。同じ名前の企業がもうあれば、それを使う
  async company(name) {
    const doc = { name, name_norm: norm(name), origin: '参加企業', verified: true };
    if (P.ctx.demo) { const c = { id: 'c' + Date.now().toString(36), ...doc }; P.companies.push(c); this.keep(); return c; }
    let r = await P.ctx.sb.from('companies').insert(doc).select('id,name,name_norm').single();
    if (r.error?.code === '23505') r = await P.ctx.sb.from('companies').select('id,name,name_norm').eq('name_norm', doc.name_norm).single();
    if (r.error) throw r.error;
    if (!P.companies.some((c) => c.id === r.data.id)) P.companies.push(r.data); return r.data;
  },
  async steps(rows) {
    if (!P.ctx.demo) { const { error } = await P.ctx.sb.from('project_steps').upsert(rows); if (error) throw error; }
    for (const r of rows) { const i = P.steps.findIndex((s) => s.project_id === r.project_id && s.step === r.step); if (i >= 0) P.steps[i] = r; else P.steps.push(r); }
    this.keep();
  },
  // 月1回の共有のメモ・納品前の確認（v38）。key で1行を決める。ほかの人が先に直していたら上書きせずに知らせる
  async shared(table, list, key, doc) {
    const at = P[list].findIndex((x) => Object.keys(key).every((k) => x[k] === key[k])); const old = P[list][at]; let row;
    if (P.ctx.demo) row = { ...old, ...key, ...doc, updated_at: new Date().toISOString() };
    else {
      let q = P.ctx.sb.from(table);
      if (old) { q = q.update(doc); for (const [k, v] of Object.entries(key)) q = q.eq(k, v); q = q.eq('updated_at', old.updated_at); } else q = q.insert({ ...key, ...doc });
      const { data, error } = await q.select(); if (error && error.code !== '23505') throw error;
      if (error || !data.length) throw new Error('ほかの人が先に直した。ページを読み直してから、もう一度入れる（今の文は控えておく）');
      row = data[0];
    }
    if (old) P[list][at] = row; else P[list].push(row); this.keep(); return row;
  },
  async task(t) {
    t.updated_at = new Date().toISOString();
    if (P.ctx.demo) { if (!t.id) t.id = 't' + Date.now() + Math.random().toString(36).slice(2, 6); }
    else { const q = t.id ? P.ctx.sb.from('project_tasks').update(t).eq('id', t.id) : P.ctx.sb.from('project_tasks').insert(t); const { data, error } = await q.select().single(); if (error) throw error; t = data; }
    const i = P.tasks.findIndex((x) => x.id === t.id); if (i >= 0) P.tasks[i] = t; else P.tasks.push(t); this.keep(); return t;
  },
  async delTask(id) { if (!P.ctx.demo) { const { error } = await P.ctx.sb.from('project_tasks').delete().eq('id', id); if (error) throw error; } P.tasks = P.tasks.filter((t) => t.id !== id); this.keep(); },
  async row(table, list, doc, pre) {
    if (table !== 'task_assignments') doc.updated_at = new Date().toISOString();   // 課題の配信の表には更新日時の列がない
    if (P.ctx.demo) { if (!doc.id) doc.id = pre + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
    else { const q = doc.id ? P.ctx.sb.from(table).update(doc).eq('id', doc.id) : P.ctx.sb.from(table).insert(doc); const { data, error } = await q.select().single(); if (error) throw error; doc = data; }
    const arr = P[list]; const i = arr.findIndex((x) => x.id === doc.id); if (i >= 0) arr[i] = { ...arr[i], ...doc }; else arr.push(doc); this.keep(); return doc;
  },
  planItem(doc) { return this.row('research_plan_items', 'plan', doc, 'rp'); },
  record(doc) { return this.row('research_records', 'records', doc, 'rr'); },
  // 重なっている課題をまとめる・戻す（v41）。本番は DB の関数が1回で行い、終わったら読み直す
  async mergePlan(keep, drop, goal) {
    if (!P.ctx.demo) { const { error } = await P.ctx.sb.rpc('merge_plan_items', { p_keep: keep, p_drop: drop, p_goal: goal }); if (error) throw error; return this.load(); }
    const k = P.plan.find((x) => x.id === keep); const move = (l) => l.filter((x) => drop.includes(x.plan_item_id)).map((x) => { const from = x.plan_item_id; x.plan_item_id = keep; return [x.id, from]; });
    P.merges.unshift({ id: Date.now(), project_id: k.project_id, keep_id: keep, keep_before: { ...k }, dropped: P.plan.filter((x) => drop.includes(x.id)), made_at: new Date().toISOString(), moved: [move(P.records), move(P.obs), move(P.assigns)] });
    P.plan = P.plan.filter((x) => !drop.includes(x.id)); k.goal = goal; this.keep();
  },
  async undoMerge(id) {
    if (!P.ctx.demo) { const { error } = await P.ctx.sb.rpc('undo_plan_merge', { p_id: Number(id) }); if (error) throw error; return this.load(); }
    const m = P.merges.find((x) => String(x.id) === String(id)); const k = P.plan.find((x) => x.id === m.keep_id); if (!k) throw new Error('残した課題が、あとでまとめられている。あとからまとめたほうを先に戻す');
    P.plan.push(...m.dropped); k.goal = m.keep_before.goal; [P.records, P.obs, P.assigns].forEach((l, i) => m.moved[i].forEach(([rid, from]) => { const x = l.find((y) => y.id === rid); if (x && x.plan_item_id === m.keep_id) x.plan_item_id = from; }));
    P.merges = P.merges.filter((x) => x !== m); this.keep();
  },
  // 課題をまとめて付ける・外す。今の値が from のままの記録だけを変え、変えられた id を返す（ほかの人が先に直した分は上書きしない）
  async tagPlan(ids, to, from, table = 'research_records', list = 'records') {
    let ok; const now = new Date().toISOString();
    if (P.ctx.demo) ok = P[list].filter((r) => ids.includes(r.id) && (r.plan_item_id || null) === from).map((r) => r.id);
    else { const q = P.ctx.sb.from(table).update({ plan_item_id: to, updated_at: now }).in('id', ids); const { data, error } = await (from ? q.eq('plan_item_id', from) : q.is('plan_item_id', null)).select('id'); if (error) throw error; ok = data.map((r) => r.id); }
    P[list].forEach((r, i) => { if (ok.includes(r.id)) P[list][i] = { ...r, plan_item_id: to, updated_at: now }; }); this.keep(); return ok;
  },
  ritem(doc) { return this.row('report_items', 'ritems', doc, 'ri'); },
  cost(doc) { return this.row('project_costs', 'costs', doc, 'pc'); },
  async delRow(table, list, id) { if (!P.ctx.demo) { const { error } = await P.ctx.sb.from(table).delete().eq('id', id); if (error) throw error; } P[list] = P[list].filter((x) => x.id !== id); this.keep(); },
  async delProject(id) { if (!P.ctx.demo) { const { error } = await P.ctx.sb.from('projects').delete().eq('id', id); if (error) throw error; } P.projects = P.projects.filter((p) => p.id !== id); P.steps = P.steps.filter((s) => s.project_id !== id); P.tasks = P.tasks.filter((t) => t.project_id !== id); this.keep(); },
};

const alertNote = (t) => { const n = document.querySelector('#pjMsg') || document.body.appendChild(Object.assign(document.createElement('p'), { id: 'pjMsg', className: 'note' })); n.textContent = t; };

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
    <div class="org">${esc(p.country || '国未定')}｜${esc(p.plan)}${p.amount_man != null ? `｜<b>${esc(p.amount_man)}万円（税別）</b>` : ''}</div>
    <h4>${esc(p.client_name)}</h4>
    ${p.product_name ? `<p>${esc(p.product_name)}</p>` : ''}
    <p class="who">${esc(p.sales_org === '日本エージェンシー' ? '日本エージェンシー' : 'SBC')}${p.sales_owner ? '・' + esc(p.sales_owner) : ''}${p.referral ? `｜紹介：${esc(p.referral)}` : ''}</p>
    ${p.next_action ? `<p class="next ${late ? 'late' : ''}">次：${esc(p.next_action)}${p.next_action_date ? `（${md(p.next_action_date)}${late ? '・期限切れ' : ''}）` : ''}</p>` : ''}
    ${P.intakeReady && i >= 0 ? (() => { const s = intakeState(intakeOf(p.id), p); return `<p class="itkc${s.ready ? ' ok' : ''}">${s.ready ? '目的・担当者・時期がそろった' : `まだ：${s.lack.join('・')}`} <button type="button" class="chip" data-intake="${esc(p.id)}">受け入れシート</button></p>`; })() : ''}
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
    ${bar(p)}${typeTag(p)}${ovBadge(p)}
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
    ${ovBadge(p)}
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
  return list.filter((p) => String(p.fiscal_year) === P.yr && !LEAD.slice(0, 3).includes(p.stage) && p.stage !== '失注');
}
function yearChips() {
  const years = [...new Set(P.projects.map((p) => p.fiscal_year).filter(Boolean))].sort((a, b) => b - a).map(String);
  return `<div class="chips pyears">${['進行中', ...years, 'すべて'].map((y) => `<button class="chip" data-pyr="${esc(y)}" aria-pressed="${P.yr === y}">${y === '進行中' ? '調査中' : y === 'すべて' ? 'すべての年度' : esc(y) + '年度'}</button>`).join('')}</div>`;
}
function stepsPanel() {
  const cnt = (n) => nCo(P.projects.filter((p) => p.stage === RUN[n - 1]));
  const done = nCo(P.projects.filter((p) => p.stage === '納品完了'));
  return `<ol class="steps5">${STEP_NAME.map((t, i) => `<li class="s${i + 1}"><span class="no">STEP ${i + 1}</span><b>${esc(t)}</b><span class="d">${esc(STEP_DESC[i].d)}</span><span class="out">${esc(STEP_DESC[i].out)}</span><button class="cnt" data-pstep="${i + 1}" aria-label="STEP${i + 1}の企業を見る">${cnt(i + 1)}<small>社</small></button></li>`).join('')}<li class="fin"><span class="no">完了</span><b>納品・報告完了</b><span class="d">過去の参加企業（2023年度〜）</span><button class="cnt" data-pview="end">${done}<small>社</small></button></li></ol>`;
}
// 1社ごとの「次にやること」（決まりは next_step.js）。1つ目をボタンで出し、残りはたたむ
function stepFacts(p) {
  const inn = P.ctx.internal();
  return { stage: p.stage, internal: inn, type: P.typeReady ? !!typeOf(p) : null, plan: P.rready ? planOf(p.id).length : 1, dup: dupOf(p.id).length, field0: field0Of().some((x) => x.id === p.id),
    unchecked: recsOf(p.id).filter((r) => r.status === '未確認').length, noItem: recsOf(p.id).filter(noItem).length + obsOf(p.id).filter(noItemObs).length,
    asLate: P.assigns.filter((a) => a.project_id === p.id && asLate(a)).length, lateTasks: openTasks(p.id).filter((t) => dueCls(t) === 'late').length, goal: P.goalReady ? !!goalOf(p.id) : null, intake: P.intakeReady ? intakeState(intakeOf(p.id), p).lack : null, dlv: P.shareReady && !sideDone(rowOf(P.dchecks, p.id, mySide())) };
}
const intakeOf = (pid) => P.intake.find((x) => x.project_id === pid) || null;
function editIntake(pid) {
  const p = proj(pid); if (!p) return;
  openIntake({ p, name: surveyName(p), row: intakeOf(pid), more: P.intakeMore, save: async (doc) => { if (!P.intakeMore) for (const k of ['years', 'exp', 'fair_wish', 'road']) delete doc[k]; await db.shared('project_intake', 'intake', { project_id: pid }, doc); render(); } });
}
async function copyAsk(b) {
  const p = b.dataset.intakeask ? proj(b.dataset.intakeask) : {}; const old = b.textContent; try { await navigator.clipboard.writeText(askText(intakeOf(p.id), p)); b.textContent = 'コピーした'; } catch { b.textContent = 'コピーできなかった'; } setTimeout(() => { b.textContent = old; }, 2000);
}
const NEXT_GO = { intake: 'data-intake', start: 'data-plan', plan: 'data-plan', type: 'data-nxtype', dup: 'data-dup', field0: 'data-recpid', unchecked: 'data-rreview', noitem: 'data-rbulk', aslate: 'data-recpid', late: 'data-nxtask', goal: 'data-goal', dlv: 'data-dlv' };
function nextHtml(p) {
  const a = nextSteps(stepFacts(p)); const btn = (x, main) => `<div class="nx1"><span>${esc(x.text)}</span><button type="button" class="btn sm${main ? ' primary' : ''}" ${NEXT_GO[x.key]}="${esc(p.id)}">${esc(x.btn)}</button></div>`;
  if (!a.length) return `<span class="note">${p.stage === '納品完了' ? '—' : 'いま残っていることはない'}</span>`;
  return `${btn(a[0], true)}${a.length > 1 ? `<details class="nxmore"><summary>ほか${a.length - 1}つ</summary>${a.slice(1).map((x) => btn(x)).join('')}</details>` : ''}`;
}
function matrixView(list) {
  const rows = yearFilter(list).sort((a, b) => (RUN.indexOf(b.stage) - RUN.indexOf(a.stage)) || ((b.fiscal_year || 0) - (a.fiscal_year || 0)) || a.client_name.localeCompare(b.client_name, 'ja'));
  // 1社を1つにまとめ、その中に年度・国ごとの調査を並べる
  const at = new Map(rows.map((p, i) => [p.id, i])); const first = (g) => Math.min(...g.surveys.map((p) => at.get(p.id)));
  const gs = groupByCompany(rows, P.companies).sort((a, b) => first(a) - first(b));
  const prog = (p) => {
    if (p.stage === '納品完了' && !P.plan.some((r) => r.project_id === p.id)) return '<td class="rprog na">—</td>';
    const g = progOf(p.id);
    if (!g.items) return `<td class="rprog na"><button class="linkish" data-plan="${esc(p.id)}">計画を立てる</button></td>`;
    const pct = g.goal ? Math.round(g.done / g.goal * 100) : 0;
    return `<td class="rprog"><button class="linkish" data-recpid="${esc(p.id)}" title="調査の記録を見る"><b>${g.done}</b>/${g.goal}件</button><span class="bar"><i style="width:${pct}%"></i></span>${g.unchecked ? `<small>未確認 ${g.unchecked}</small>` : ''}${g.back ? `<small class="back">再提出 ${g.back}</small>` : ''}</td>`;
  };
  const card = (p, cg) => { const g = progOf(p.id); const ot = openTasks(p.id); const late = ot.filter((t) => dueCls(t) === 'late').length;
    return `<button class="mxc" data-open="${esc(p.id)}"><span class="nm">${esc(cg.name)}</span><span class="sub">${esc([p.fiscal_year ? `${p.fiscal_year}年度` : '', p.country, p.industry, p.product_name].filter(Boolean).join('・'))}</span>${ovBadge(p)}
      <span class="seg" aria-label="${esc(p.stage)}">${[1, 2, 3, 4, 5].map((n) => `<i class="s${n} ${stateOf(p, n)}">${n}</i>`).join('')}<b>${esc(p.stage === '納品完了' ? '完了' : p.stage)}</b></span>
      ${typeOf(p) ? `<span class="rt">${typeTag(p)}</span>` : ''}
      ${g.items ? `<span class="rp"><span class="bar"><i style="width:${g.goal ? Math.round(g.done / g.goal * 100) : 0}%"></i></span>記録 ${g.done}/${g.goal}件${g.unchecked ? `・未確認 ${g.unchecked}` : ''}${g.back ? `・<em>再提出 ${g.back}</em>` : ''}</span>` : ''}
      ${late ? `<span class="late">期限切れの確認事項 ${late}件</span>` : ''}</button>`; };
  return `${yearChips()}<p class="note">${gs.length}社・調査${rows.length}件。企業名を押すと、くわしい中身が開く。</p>
  <div class="mxwrap"><table class="matrix colist"><thead><tr><th>参加企業</th><th>進み具合</th><th>調査の記録</th><th>次にやること</th></tr></thead>
  <tbody>${gs.flatMap((g) => g.surveys.map((p, i) => `<tr data-open="${esc(p.id)}"${i ? ' class="sub"' : ''}><th scope="row"><button type="button" class="conm" data-open="${esc(p.id)}">${esc(g.name)}</button><small>${esc([p.fiscal_year ? `${p.fiscal_year}年度` : '', p.country, p.product_name].filter(Boolean).join('・'))}</small>${typeOf(p) ? typeTag(p) : ''}${ovBadge(p)}</th>
    <td class="stp">${bar(p)}<small>${esc(p.stage === '納品完了' ? '完了' : RUN.includes(p.stage) ? STEP_NAME[RUN.indexOf(p.stage)] : p.stage)}${nextReport(p) ? `｜${esc(nextReport(p))}` : ''}</small></td>${prog(p)}<td class="nx">${nextHtml(p)}</td></tr>`)).join('') || '<tr><td colspan="4" class="empty">該当する企業がない。</td></tr>'}</tbody></table></div>
  <ul class="mxcards">${gs.map((g) => `<li${g.surveys.length > 1 ? ' class="mxg"' : ''}>${g.surveys.map((p) => `<div class="mxw">${card(p, g)}<div class="nx">${nextHtml(p)}</div></div>`).join('')}</li>`).join('') || '<li class="empty">該当する企業がない。</li>'}</ul>`;
}
function countryStats(list) {
  const m = new Map();
  for (const p of yearFilter(list)) {
    const c = p.country || '未記入'; if (!m.has(c)) m.set(c, { c, n: 0, list: [], run: 0, done: 0, ind: {} });
    const o = m.get(c); o.list.push(p); if (RUN.includes(p.stage)) o.run++; if (p.stage === '納品完了') o.done++;
    if (p.industry) o.ind[p.industry] = (o.ind[p.industry] || 0) + 1;
  }
  for (const o of m.values()) o.n = nCo(o.list);   // 同じ企業は、年度が違っても1社
  return [...m.values()].sort((a, b) => b.n - a.n);
}
function mapView(list) {
  const stats = countryStats(list); const max = Math.max(1, ...stats.map((s) => s.n));
  const sel = P.mapSel && stats.find((s) => s.c === P.mapSel) ? P.mapSel : '';
  const picked = sel ? yearFilter(list).filter((p) => (p.country || '未記入') === sel) : [];
  return `${yearChips()}<div class="pjmap"><section class="fig" aria-label="調査した国の地図"><svg id="pjWorld" class="wmap" role="group" aria-label="調査した国と企業の数"></svg><div class="tip" id="pjTip"></div>
    <p class="legend">円の数字は参加企業の数。色の付いた国が調査した国。</p></section>
    <section class="panel"><h3>国と企業の数</h3><table class="ctab"><thead><tr><th>国</th><th>企業</th><th>調査中</th><th>完了</th><th>概況</th><th>主な業界</th></tr></thead><tbody>${stats.map((s) => `<tr class="${s.c === sel ? 'sel' : ''}" data-pcty="${esc(s.c)}" tabindex="0"><th>${esc(s.c)}</th><td><span class="bar"><i style="width:${(s.n / max * 100).toFixed(0)}%"></i></span><b>${s.n}</b></td><td>${s.run}</td><td>${s.done}</td><td>${P.overviews.filter((o) => o.country === s.c).length || ''}</td><td class="ind">${Object.entries(s.ind).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${esc(k)} ${v}`).join('、')}</td></tr>`).join('')}</tbody></table>
    <p class="note">合計 ${nCo(yearFilter(list))}社（2か国以上で調査した企業は1社と数える）・${stats.filter((s) => s.c !== '未記入').length}か国</p></section></div>
    ${sel ? (() => {
      const ovs = P.overviews.filter((o) => o.country === sel);
      const byInd = Object.entries(ovs.reduce((m, o) => { m[o.industry] = (m[o.industry] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]);
      const lvl1 = ovs.filter((o) => o.level === '国の産業概況');
      return `<h3 class="pyh">${esc(sel)}<span>${nCo(picked)}社・調査${picked.length}件</span><button class="chip" data-pcty="">選択を解除</button></h3><div class="cgrid">${picked.map((p) => (p.stage === '納品完了' ? pastCard(p) : runCard(p))).join('')}</div>
      ${ovs.length ? `<h3 class="pyh">${esc(sel)}の概況調査<span>${ovs.length}件</span></h3>
        <div class="chips">${byInd.map(([i, n]) => `<button class="chip" data-ovgo="${esc(sel)}|${esc(i)}">${esc(i)} ${n}</button>`).join('')}<button class="chip" data-ovgo="${esc(sel)}|すべて">${esc(sel)}の概況をすべて見る</button></div>
        ${lvl1.length ? `<div class="cgrid">${lvl1.map(ovMini).join('')}</div>` : ''}` : ''}`;
    })() : '<p class="note">国（地図の円か表の行）を選ぶと、その国の参加企業と概況調査が下に出る。参加企業を押すと、その企業が調査した国と概況を地図つきで見られる。</p>'}`;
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
function recView() {
  if (!P.rready) return '<div class="empty">データベースの準備がまだ。管理者が Supabase で <code>supabase/v8_research.sql</code> を実行すると使えるようになる。</div>';
  const cands = P.projects.filter((p) => RUN.includes(p.stage) || P.plan.some((r) => r.project_id === p.id) || P.records.some((r) => r.project_id === p.id))
    .sort((a, b) => a.client_name.localeCompare(b.client_name, 'ja'));
  const pid = P.recPid && proj(P.recPid) ? P.recPid : '';
  const p = pid ? proj(pid) : null;
  const lack = (r) => r.status !== '差し戻し' && !quality(r).usable;
  const al = alertsNow(); const alRec = P.records.filter((r) => (!pid || r.project_id === pid) && al.has(r.id)), alObs = P.obs.filter((o) => (!pid || o.project_id === pid) && al.has(o.id));
  const inPid = (r) => !pid || r.project_id === pid; const wait = P.records.filter((r) => inPid(r) && r.status === '未確認').length; const noItemN = P.records.filter((r) => inPid(r) && noItem(r)).length; const noItemP = P.obs.filter((o) => inPid(o) && noItemObs(o)).length;
  const rows = P.records.filter((r) => (!P.recNoItem || noItem(r)) && (!pid || r.project_id === pid) && (P.recKind === 'すべて' || r.kind === P.recKind) && (P.recSt === 'すべて' || r.status === P.recSt) && (!P.recLack || lack(r)) && (!P.recAlert || al.has(r.id)))
    .filter((r) => { const q = P.q.toLowerCase(); return !q || [r.place, r.respondent, r.findings, r.quotes, r.product, r.city, (proj(r.project_id) || {}).client_name].join(' ').toLowerCase().includes(q); })
    .sort((a, b) => (b.recorded_on || '').localeCompare(a.recorded_on || '') || (b.created_at || '').localeCompare(a.created_at || ''));
  const planBox = p ? (() => {
    const items = planOf(pid);
    if (!items.length) return `<div class="empty">${esc(p.client_name)}の調査計画はまだない。<button class="chip" data-plan="${esc(pid)}">計画を立てる</button></div>`;
    const g = progOf(pid); const canAsk = P.ctx.internal() && P.asReady; const f0 = canAsk ? field0Of() : [];
    const f0note = f0.some((x) => x.id === pid) ? `<div class="dupnote"><span>現地の調査（店頭・聞き取り）が、まだ0件。下の計画の「学生に出す」から頼める。</span>${f0.length > 1 ? `<div class="chips">${f0.filter((x) => x.id !== pid).map((x) => `<button class="chip" data-recpid="${esc(x.id)}">${esc(x.client_name)}</button>`).join('')}</div>` : ''}</div>` : '';
    return `<section class="planbox"><h3>${esc(p.client_name)}の調査計画（${esc(surveyLabel(p, groupOf(p)))}）<span>${g.done}/${g.goal}件</span><button class="chip" data-plan="${esc(pid)}">計画を直す</button></h3>
      ${typeOf(p) ? `<div class="mktline">${typeTag(p)}<span>${esc(typeOf(p).goal)}</span></div>${flowHtml(typeOf(p))}` : ''}
      ${p.hypothesis ? `<p class="hyp"><b>仮説</b>${esc(p.hypothesis)}</p>` : ''}
      ${f0note}${dupNote(pid)}<table class="stack plan"><thead><tr><th>STEP</th><th>種類</th><th>相手</th><th>調べること</th><th>実績／目標</th>${canAsk ? '<th>学生に出す</th>' : ''}</tr></thead><tbody>${items.map((r) => { const d = doneOf(r); const pct = r.goal ? Math.min(100, Math.round(d / r.goal * 100)) : 0; return `<tr class="${d >= r.goal ? 'ok' : ''}"><td>${r.step || '—'}</td><td>${esc(r.kind)}</td><td>${esc(r.target || '—')}</td><td>${esc(r.topic)}${canAsk ? asList(assignsOfPlan(r.id)) : ''}</td><td class="rprog"><b>${d}</b>/${r.goal}<span class="bar"><i style="width:${pct}%"></i></span></td>${canAsk ? `<td>${d >= r.goal ? '' : `<button class="btn sm" data-ptask="${esc(r.id)}">学生に出す</button>`}</td>` : ''}</tr>`; }).join('')}</tbody></table></section>`;
  })() : '';
  const meterBox = p && P.riReady ? (() => {
    // 型があるときは、その型で要る項目を先に出し、ほかの項目はたたむ（数え方は変えない）
    const all = meterOf(pid); const ty = typeOf(p); const need = (x) => !ty || ty.items.includes(x.it.name);
    const m = all.filter(need), rest = all.filter((x) => !need(x)); const full = m.filter((x) => x.state === 'full').length;
    const lbl = { full: '足りる', part: '足りない', empty: '空' };
    return `<section class="rmeter" aria-label="報告書の埋まり具合"><h3>報告書の埋まり具合<span>${full}/${m.length}項目${ty ? `（目的「${esc(ty.name)}」で要るもの）` : ''}</span><button class="chip" data-rpdraft="${esc(pid)}">報告書の下書きを開く</button>${P.ctx.internal() ? `<button class="chip" data-share="${esc(pid)}">企業向けの進捗ページ</button><button class="chip" data-riedit>項目を直す</button>` : ''}</h3>
      <p class="note">確認済みの記録の件数で数える（かっこ内は確認待ち）。空・足りない項目は「課題にする」で学生の課題に出せる。項目は仮のもの（確定したら直す）。</p>
      ${[m, rest].filter((g) => g.length).map((g) => `${g === rest ? `<details class="rmrest"><summary>この目的では後回しでよい項目（${rest.length}）</summary>` : ''}<div class="rmgrid">${g.map((x) => `<div class="rmi rm-${x.state}" title="${esc(x.it.hint)}"><b>${esc(x.it.name)}</b><span class="rmn">${x.ok}/${x.it.goal}${x.wait ? `<small>（確認待ち${x.wait}）</small>` : ''}</span><span class="tag ${x.state === 'full' ? 'ok' : x.state === 'empty' ? 'ng' : ''}">${lbl[x.state]}</span>${asLines(pid, x.it.id)}${x.state !== 'full' ? (P.ctx.internal() && P.asReady ? `<button class="chip" data-rtask="${esc(x.it.id)}">${assignsOfItem(pid, x.it.id).length ? 'ほかの学生にも出す' : '学生に課題を出す'}</button>` : x.task ? '<span class="note">課題にした</span>' : `<button class="chip" data-rtask="${esc(x.it.id)}">課題にする</button>`) : ''}</div>`).join('')}</div>${g === rest ? '</details>' : ''}`).join('')}</section>`;
  })() : '';
  const priceBox = p ? priceHtml(pid) : '';
  const svBox = p && P.svReady ? surveyBoxHtml(p, P.surveys, P.sresp, { internal: P.ctx.internal(), itemName: (id) => (P.ritems.find((x) => x.id === id) || {}).name || '' }) : '';
  const qual = (r) => { if (r.status === '差し戻し') return ''; const q = quality(r); return `<br><small class="ql q-${q.state}" title="${esc(q.lack.map((x) => x.how).join('／'))}">${STATE_TEXT[q.state]}${q.lack.length ? `：${esc(q.lack.map((x) => x.label).join('・'))}` : ''}</small>${alertHtml(al.get(r.id))}`; };
  const recRow = (r) => { const pp = proj(r.project_id) || {}; return `<tr class="st-${esc(r.status)}">
    <td>${r.recorded_on ? md(r.recorded_on) : '—'}</td>
    ${pid ? '' : `<td><button class="linkish" data-recpid="${esc(r.project_id)}">${esc(pp.client_name || '')}</button>${pp.id ? `<br><small>${esc(surveyLabel(pp, null))}</small>` : ''}</td>`}
    <td>${esc(r.kind)}${r.target ? `<br><small>${esc(r.target)}</small>` : ''}</td>
    <td>${esc([r.city, r.place].filter(Boolean).join('・') || '—')}${r.respondent ? `<br><small>${esc(r.respondent)}</small>` : ''}${r.kind === '打ち合わせ' && meetingSummary(r) ? `<br><small class="mtg">${esc(meetingSummary(r))}</small>` : ''}</td>
    <td class="fnd">${r.product ? `<b>${esc(r.product)}</b>${r.price != null ? ` ${esc(r.price)} ${esc(r.currency)}` : ''}<br>` : ''}${esc((r.findings || '').slice(0, 140))}${(r.findings || '').length > 140 ? '…' : ''}</td>
    <td>${esc(r.deck_section || '—')}${P.riReady && itemOf(r) ? `<br><small class="rmlbl">報告書：${esc((P.ritems.find((x) => x.id === itemOf(r)) || {}).name || '')}${r.report_item_id ? '' : '（推定）'}</small>` : ''}</td>
    <td><span class="tag ${r.source === 'PASSAGE' || r.source === '調査アプリ' ? 'fit3' : ''}">${esc(r.source)}</span></td>
    <td><select data-rst="${esc(r.id)}" aria-label="確認の状況">${opts(REC_ST, r.status)}</select>${r.status === '差し戻し' && r.review_note ? `<br><small class="back">${esc(r.review_note)}</small>` : ''}${qual(r)}</td>
    <td><button class="chip" data-redit="${esc(r.id)}">開く</button></td></tr>`; };
  return `<p class="note">学生が CrossBorder 調査アプリで入れた記録と、社内で手入力した記録。確認して「確認済み」にするか、修正が必要な点を入力して「再提出」にする。取材相手・学生の氏名や連絡先は入れない。</p>
    <div class="fctl"><div><label class="f" for="recPidCo">参加企業（年度と国は右で選ぶ）</label>${pickerHtml({ id: 'recPid', projects: p && !cands.includes(p) ? [...cands, p] : cands, companies: P.companies, value: pid, empty: 'すべての企業' })}</div>
    <div><span class="f">種類</span><div class="chips">${['すべて', ...RKINDS].map((k) => `<button class="chip" data-rkind="${esc(k)}" aria-pressed="${P.recKind === k}">${esc(k)}</button>`).join('')}</div></div>
    <div><span class="f">確認</span><div class="chips">${['すべて', ...REC_ST].map((k) => `<button class="chip" data-rstf="${esc(k)}" aria-pressed="${P.recSt === k}">${esc(stName(k))}${k === 'すべて' ? '' : ` ${P.records.filter((r) => (!pid || r.project_id === pid) && r.status === k).length}`}</button>`).join('')}</div></div>
    <div><span class="f">そのまま使えるか</span><div class="chips"><button class="chip" data-rlack aria-pressed="${P.recLack}">足りない記録だけ ${P.records.filter((r) => (!pid || r.project_id === pid) && lack(r)).length}</button>${alRec.length + alObs.length || P.recAlert ? `<button class="chip" data-ralert aria-pressed="${P.recAlert}">要確認の印だけ ${alRec.length + alObs.length}</button>` : ''}${noItemN || P.recNoItem ? `<button class="chip" data-rnoitem aria-pressed="${P.recNoItem}">課題が付いていない記録だけ ${noItemN}</button>` : ''}</div></div>
    <div class="row">${noItemN || noItemP ? `<button class="btn${P.recNoItem ? ' primary' : ''}" data-rbulk="${esc(pid)}">まとめて課題を付ける（${[noItemN && `記録${noItemN}件`, noItemP && `写真${noItemP}件`].filter(Boolean).join('・')}）</button>` : ''}${wait ? `<button class="btn${P.recNoItem && (noItemN || noItemP) ? '' : ' primary'}" data-rreview="${esc(pid)}">続けて確認する（${wait}件）</button>` : ''}<button class="btn${wait ? '' : ' primary'}" data-radd="${esc(pid)}">＋ 記録を追加</button></div></div>
    ${planBox}
    ${meterBox}
    ${priceBox}
    ${svBox}
    ${P.recAlert ? `<p class="note">自動で付けた「要確認」の印。まちがいと決まったわけではない。元の写真や記録を見て、合っていれば「確認済み」にすると印は消える。</p>${alObs.length ? `<section class="pricebox" aria-label="要確認の値札の写真"><h3>値札の写真<span>${alObs.length}件</span></h3><p class="note">確認と再提出の依頼は「学生」の画面で、写真を見ながら行う。</p><ul class="qalist">${alObs.map((o) => `<li><b>${esc(o.product_name || '（読めず）')}</b> ${o.price != null ? `${num(o.price)} ${esc(o.currency || '（通貨なし）')}` : ''}<br><small>${esc([pid ? '' : proj(o.project_id)?.client_name, o.store, md((o.captured_at || o.created_at || '').slice(0, 10))].filter(Boolean).join('｜'))}</small><br>${alertHtml(al.get(o.id))}</li>`).join('')}</ul></section>` : ''}` : ''}
    <p class="fsum">${rows.length}件</p>
    ${rows.length ? `<div class="mxwrap"><table class="stack recs"><thead><tr><th>日付</th>${pid ? '' : '<th>参加企業</th>'}<th>種類・相手</th><th>場所・相手の属性</th><th>分かったこと</th><th>営業資料</th><th>入力元</th><th>確認</th><th></th></tr></thead><tbody>${rows.map(recRow).join('')}</tbody></table></div>` : P.recAlert ? '<div class="empty">要確認の印が付いた記録はない。</div>' : '<div class="empty">記録はまだない。学生は CrossBorder 調査アプリ の「記録する」から入れる。社内では「記録を追加」から入れられる。</div>'}`;
}
// 計画に現地の調査があるのに、店頭・聞き取り・打ち合わせの記録も、値札の写真も、聞き取り票の回答も0件の調査
const field0Of = () => P.projects.filter((p) => ['STEP3', 'STEP4'].includes(p.stage) && planOf(p.id).some(isField) && !recsOf(p.id).some((r) => isField(r) || r.respondent) && ![...P.obs, ...P.sresp].some((x) => x.project_id === p.id));
// 今日の確認：押しつけず、気づけるように。0件の項目は出さない（ホームでも同じものを出す）
function nudgeItems() {
  const runIds = new Set(P.projects.filter((p) => RUN.includes(p.stage)).map((p) => p.id));
  const unchecked = P.records.filter((r) => r.status === '未確認' && runIds.has(r.project_id)).length;
  const back = P.records.filter((r) => r.status === '差し戻し' && runIds.has(r.project_id)).length;
  const late = P.tasks.filter((t) => runIds.has(t.project_id) && dueCls(t) === 'late').length;
  const dlv = P.shareReady ? P.projects.filter((p) => p.stage === 'STEP5' && !sideDone(rowOf(P.dchecks, p.id, mySide()))) : [];
  const al = alertsNow(); const alRun = [...P.records, ...P.obs].filter((r) => runIds.has(r.project_id) && al.has(r.id));
  const weekAgo = addDays(today(), -7);
  const quiet = P.projects.filter((p) => ['STEP3', 'STEP4'].includes(p.stage) && planOf(p.id).length && !recsOf(p.id).some((r) => (r.recorded_on || (r.created_at || '').slice(0, 10)) >= weekAgo));
  const noplan = P.projects.filter((p) => ['STEP2', 'STEP3', 'STEP4'].includes(p.stage) && !planOf(p.id).length);
  const field0 = field0Of();
  const noItemPh = P.obs.filter((o) => runIds.has(o.project_id) && noItemObs(o)).length; const noItemRun = P.records.filter((r) => runIds.has(r.project_id) && noItem(r)).length + noItemPh;
  const asLateN = P.asReady ? P.assigns.filter(asLate) : [];
  const rgap = P.riReady ? P.projects.filter((p) => ['STEP3', 'STEP4'].includes(p.stage) && planOf(p.id).length && meterOf(p.id).some((x) => x.state === 'empty' && !x.task)) : [];
  const inn = P.ctx.internal(); const coOf = (rows) => [...new Set(rows.map((r) => proj(r.project_id)?.client_name).filter(Boolean))].join('、');   // どの企業のことか
  const notype = P.typeReady ? P.projects.filter((p) => ['STEP1', 'STEP2'].includes(p.stage) && !typeOf(p)) : [];
  const live = P.goalReady ? P.projects.filter((p) => ['STEP2', 'STEP3', 'STEP4'].includes(p.stage)) : [];
  const nogoal = live.filter((p) => !goalOf(p.id)); const pace = live.filter((p) => p.stage !== 'STEP2' && goalOf(p.id) && evalOf(p).late.length);
  const runP = P.csReady ? P.projects.filter((p) => RUN.includes(p.stage)) : []; const mlate = runP.map((p) => [p, overdue(meetsOf(p.id), today()).length]).filter((x) => x[1]);
  const msoon = runP.filter((p) => { const x = nextMeet(slotOf(p.id), meetsOf(p.id), today()); return x && x <= addDays(today(), 7); }); const nofin = runP.filter((p) => !slotOf(p.id)?.final_on); const one = (l) => (nCo(l) === 1 ? l[0].id : '');
  const rlate = P.roadReady ? P.projects.filter((p) => { const x = p.stage !== '失注' && roadPlan(p); return x && (x.late.length || x.over); }) : [];
  const aft = P.projects.filter((p) => afterDue(p, stepsOf(p.id), today()));
  return [
    aft.length && { nd: 'after', pid: one(aft), n: nCo(aft), unit: '社', label: '納品から3か月たった（その後どうなったかを聞く）', title: aft.map((p) => p.client_name).join('、') },
    rlate.length && { nd: 'road', pid: one(rlate), n: nCo(rlate), unit: '社', label: '展示会に出るまでの準備が、予定より遅れている', warn: 1, title: rlate.map((p) => p.client_name).join('、') },
    mlate.length && { nd: 'mlate', pid: one(mlate.map((x) => x[0])), n: mlate.reduce((a, x) => a + x[1], 0), unit: '件', label: '企業との打ち合わせの約束が、期限を過ぎている', warn: 1, title: mlate.map((x) => x[0].client_name).join('、') },
    msoon.length && { nd: 'msoon', pid: one(msoon), n: nCo(msoon), unit: '社', label: '7日以内に、企業との打ち合わせがある（議題を確かめる）', title: msoon.map((p) => p.client_name).join('、') },
    nofin.length && { nd: 'nofinal', pid: one(nofin), n: nCo(nofin), unit: '社', label: '最終報告会の日がまだ決まっていない', title: nofin.map((p) => p.client_name).join('、') },
    nogoal.length && { nd: 'nogoal', n: nCo(nogoal), unit: '社', label: '成果の目標（何を決めるか・いくつなら進むか）がまだ', title: nogoal.map((p) => p.client_name).join('、') },
    pace.length && { nd: 'pace', n: nCo(pace), unit: '社', label: '今のペースだと情報が目標に足りない', warn: 1, title: pace.map((p) => p.client_name).join('、') },
    notype.length && { nd: 'notype', n: nCo(notype), unit: '社', label: '調査の目的が未選択（STEP1・2）', title: notype.map((p) => p.client_name).join('、') },
    P.rready && field0.length && { nd: 'field0', pid: field0[0].id, n: nCo(field0), unit: '社', label: '現地の調査がまだ0件（店頭・聞き取り）', warn: 1, title: field0.map((p) => p.client_name).join('、') },
    unchecked && { nd: 'unchecked', n: unchecked, unit: '件', label: '確認待ちの記録', title: coOf(P.records.filter((r) => r.status === '未確認' && runIds.has(r.project_id))) },
    alRun.length && { nd: 'alert', n: alRun.length, unit: '件', label: '要確認の印が付いた記録（値段の桁・通貨・二重など）', warn: 1, title: coOf(alRun) },
    noItemRun && { nd: 'noitem', n: noItemRun, unit: '件', label: `課題が付いていない記録${noItemPh ? '・値札の写真' : ''}（計画の実績に入らない）`, warn: 1, title: coOf([...P.records.filter((r) => runIds.has(r.project_id) && noItem(r)), ...P.obs.filter((o) => runIds.has(o.project_id) && noItemObs(o))]) },
    back && { nd: 'back', n: back, unit: '件', label: '再提出を依頼中（学生が修正中）', title: coOf(P.records.filter((r) => r.status === '差し戻し' && runIds.has(r.project_id))) },
    late && { nd: 'late', n: late, unit: '件', label: '期限切れの確認事項', warn: 1, title: coOf(P.tasks.filter((t) => runIds.has(t.project_id) && dueCls(t) === 'late')) },
    quiet.length && { nd: 'quiet', n: nCo(quiet), unit: '社', label: 'この7日間 記録がない（現地調査中）', title: quiet.map((p) => p.client_name).join('、') },
    P.rready && noplan.length && { nd: 'noplan', n: nCo(noplan), unit: '社', label: '調査計画がまだ', title: noplan.map((p) => p.client_name).join('、') },
    asLateN.length && { nd: 'aslate', pid: asLateN[0].project_id, n: asLateN.length, unit: '件', label: '学生に出した課題が期限切れ（記録なし）', warn: 1, title: coOf(asLateN) },
    rgap.length && { nd: 'rgap', pid: rgap[0].id, n: nCo(rgap), unit: '社', label: '報告書に空の項目がある（現地調査中）', warn: 1, title: rgap.map((p) => p.client_name).join('、') },
    dlv.length && { nd: 'dlv', n: nCo(dlv), unit: '社', label: `納品前の確認がまだ（STEP5・${mySide()}の分）`, title: dlv.map((p) => p.client_name).join('、') },
    inn && P.gapStu && { k: 'gap', tab: 'students', n: P.gapStu, unit: '人', label: '2日以上 報告がない学生（安否を確かめる）', warn: 1 },
    inn && P.unrep && { k: 'unrep', tab: 'students', n: P.unrep, unit: '人', label: '本日の活動報告がまだの学生' },
    inn && P.lateStu && { k: 'latestu', tab: 'students', n: P.lateStu, unit: '人', label: '調査課題が遅れている学生', warn: 1 },
    inn && P.tripPending && { k: 'trip', tab: 'students', n: P.tripPending, unit: '件', label: '出張申請の確認待ち' },
  ].filter(Boolean);
}
const nudgeBtn = (x) => `<button class="nd${x.warn ? ' warn' : ''}" ${x.tab ? `data-tab="${x.tab}"` : `data-nd="${x.nd}"`}${x.pid ? ` data-ndpid="${esc(x.pid)}"` : ''}${x.title ? ` title="${esc(x.title)}"` : ''}><b>${x.n}</b>${x.unit}<span>${esc(x.label)}</span></button>`;
function nudge() {
  const items = nudgeItems().map(nudgeBtn);
  return items.length ? `<details class="nudge"><summary>今日の確認 ${items.length}つ<small>（ホームの「今日やること」と同じ）</small></summary><div>${items.join('')}</div></details>` : '';
}
/** 読み込みは1回だけ。ホームと参加企業の画面が同時に頼んでも、同じ読み込みを待つ。失敗したら、次に開いたときにやり直す */
let loading = null;
export function ensure(ctx) {
  P.ctx = ctx; if (P.loaded) return Promise.resolve();
  loading ||= db.load().then(() => { P.loaded = true; }).finally(() => { loading = null; }); return loading;
}
// ホームから：データを読み、今日の確認を返す
export async function todayItems(ctx) {
  await ensure(ctx);
  return nudgeItems();
}
// ホームから押したとき：参加企業の画面を、その確認に合った表示で開く
// さがす（find.js）：1社1件。過去の年度・見込み客もふくめる。押すと、その企業のいちばん新しい調査を開く
export async function findRows(ctx) {
  await ensure(ctx);
  const rows = groupByCompany(P.projects, P.companies).map((g) => ({
    kind: '参加企業', tab: 'projects', title: g.name, sub: g.surveys.map((p) => `${surveyLabel(p, null)}（${p.stage === '納品完了' ? '完了' : p.stage}）`).join('・'),
    text: g.surveys.map((p) => [p.client_name, p.product_name, p.city, p.industry, p.program, p.summary, p.note].join(' ')).join(' '),
    pick: () => { P.pend = g.surveys[0].id; },
  }));
  const stu = ctx.internal() ? P.studs.map((s) => ({ kind: '学生', tab: 'students', title: s.display_name || '（表示名なし）', sub: s.active === false ? '利用を止めている' : '', text: '', pick: async () => (await import('./students_admin.js')).preset('who') })) : [];
  return [...rows, ...stu];
}
export function preset(k, pid) {
  if (k === 'unchecked' || k === 'back') { P.view = 'rec'; P.recPid = ''; P.recKind = 'すべて'; P.recSt = k === 'back' ? '差し戻し' : '未確認'; P.recNoItem = false; P.recLack = false; P.recAlert = false; }
  else if (k === 'rgap' || k === 'aslate') { P.view = 'rec'; P.recPid = pid || ''; P.recKind = 'すべて'; P.recSt = 'すべて'; }
  else if (k === 'field0') { P.view = 'rec'; P.recPid = pid || ''; P.recKind = 'すべて'; P.recSt = 'すべて'; P.recNoItem = false; P.recLack = false; P.recAlert = false; }
  else if (k === 'noitem' || k === 'alert') { P.view = 'rec'; P.recPid = ''; P.recKind = 'すべて'; P.recSt = 'すべて'; P.recNoItem = k === 'noitem'; P.recLack = false; P.recAlert = k === 'alert'; }
  else if (k === 'late') P.view = 'tasks';
  else if (k === 'dlv') P.view = 'month';
  else if (k === 'after') { P.view = 'goal'; P.goalF = '納品のあと'; if (pid) P.pend = pid; }
  else if (k === 'lead' || k === 'cost') P.view = k;
  else { P.view = 'steps'; P.yr = '進行中'; if (['mlate', 'msoon', 'nofinal', 'road'].includes(k) && pid) P.pend = pid; }
}
// 概況の小さなカード（要点を先に、本文は開いたときだけ）
function ovMini(o) {
  return `<article class="case ovc ${o.level === '国の産業概況' ? 'lvl1' : ''}">
    <div class="org">${o.level === '国の産業概況' ? '<span class="tag fit3">国の産業概況</span>' : '<span class="tag">企業別の市場動向</span>'} ${esc(o.country)}｜${esc(o.industry)}${o.fiscal_year ? `｜${esc(o.fiscal_year)}年度` : ''}</div>
    <h4>${esc(o.market)}</h4>
    ${o.key_point ? `<p class="ovkey"><span class="lb">要点</span><span class="mk">${ovText(o.key_point)}</span></p>` : ''}
    <details class="ovd"><summary>くわしく</summary><div class="ovb">${ovText(o.body)}</div>${o.field_notes ? `<p class="f">現地で分かったこと</p><div class="ovb">${ovText(o.field_notes)}</div>` : ''}</details>
    ${/^https?:\/\//.test(o.source_url || '') ? `<a href="${esc(o.source_url)}" target="_blank" rel="noopener">出典：${esc(o.source)}</a>` : `<span class="note">${esc(o.source || '')}</span>`}
  </article>`;
}
// 参加企業の詳細：調査した国（世界地図）・進み具合・概況調査をひとつの画面に
function openDetail(pid) {
  const p = proj(pid); if (!p) return;
  const co = groupOf(p);
  const lead = LEAD.includes(p.stage);   // 契約の前：企業概要・名刺は使える。毎月の打ち合わせは、調査が始まってから
  if (lead && co.surveys.length === 1 && !P.csReady) { openEditor(pid); return; }
  let d = $('#dDetail');
  if (!d) { d = document.createElement('dialog'); d.id = 'dDetail'; d.className = 'wide'; d.setAttribute('aria-label', '参加企業の詳細'); document.body.appendChild(d); }
  const ctys = countriesOf(p);
  const own = ovOf(pid);
  const rel = P.overviews.filter((o) => o.project_id !== pid && ctys.includes(o.country) && (o.industry === p.industry || o.level === '国の産業概況')).sort((a, b) => (b.industry === p.industry) - (a.industry === p.industry));   // 同じ業界を先に
  const relS = rel.filter((o) => o.industry === p.industry), relO = rel.filter((o) => o.industry !== p.industry);
  const g = progOf(pid); const ot = openTasks(pid); const aft = afterDue(p, stepsOf(pid), today());
  const prog = (p.program || '').replace(/^\d{4}年度\s*/, '');
  // この企業の調査（年度・国ごと）。押すと、下の中身がその調査に変わる
  const svRows = co.surveys.map((x) => { const r = progOf(x.id); return `<tr class="${x.id === pid ? 'sel' : ''}"><td><button type="button" class="chip" data-dsv="${esc(x.id)}" aria-pressed="${x.id === pid}">${esc(surveyLabel(x, null))}</button></td><td>${esc(x.product_name || '—')}</td><td>${esc(x.stage)}</td><td>${r.recs ? `${r.recs}件` : '—'}</td></tr>`; }).join('');
  d.innerHTML = `<div class="dhead"><h2>${esc(co.name)}</h2><button class="btn" data-dclose aria-label="閉じる">×</button></div>
    ${aft ? `<section class="aftbox" id="dAfter"><h3>納品から3か月たった：その後を聞く</h3><p>納品した日は ${esc(md(aft.on))}。下の文をコピーして、企業に聞く。聞いた結果は「結果を入れる」から残す（どれか1つ入れると、この知らせは消える）。</p><textarea id="aftText" rows="13" readonly aria-label="企業に聞く文">${esc(afterAsk(p))}</textarea><p class="note">宛名と、送る人の名前は入っていない。送る前に足す。</p><div class="row"><button type="button" class="btn primary" data-aftcopy>文をコピーする</button><button type="button" class="btn" data-aftin="${esc(pid)}">結果を入れる</button></div></section>` : ''}
    ${P.csReady ? `<nav class="dnav" aria-label="この画面の中"><button type="button" class="chip" data-djump="csBox">企業概要</button>${lead ? '' : '<button type="button" class="chip" data-djump="cmWrap">打ち合わせ</button>'}${P.ctx.internal() ? '<button type="button" class="chip" data-djump="ncWrap">名刺</button>' : ''}<button type="button" class="chip" data-djump="dSurv">調査</button>${p.stage === '納品完了' || p.stage === '失注' ? '' : '<button type="button" class="chip" data-djump="fmWrap">展示会</button>'}${lead ? `<button type="button" class="btn primary" data-dedit="${esc(pid)}">商談を編集する</button>` : ''}</nav>
    <div id="csBox" class="csbox"></div>
    ${lead ? '' : `<h3 class="dsec" id="cmWrap">企業との打ち合わせ<span class="cnt">${esc(surveyLabel(p, co))}</span></h3><div id="cmHost"></div>`}
    ${P.ctx.internal() ? '<h3 class="dsec" id="ncWrap">名刺</h3><div id="ncHost"></div>' : ''}` : ''}
    ${p.stage === '失注' ? '' : `${P.roadReady ? '<h3 class="dsec" id="rdWrap">出展までの予定</h3><p class="cmmsg" id="rdMsg" role="status"></p><div id="rdHost"></div>' : ''}<h3 class="dsec" id="fmWrap">合う展示会</h3><div id="fmHost"><p class="note">探している…</p></div><div id="sbWrap" hidden><h3 class="dsec">使えそうな補助金</h3><div id="sbHost"></div></div>`}
    <h3 class="dsec" id="dSurv">この企業の調査<span class="cnt">${co.surveys.length}件</span></h3>
    <table class="stack cosv"><thead><tr><th>年度・国</th><th>商品</th><th>段階</th><th>調査の記録</th></tr></thead><tbody>${svRows}</tbody></table>
    <div class="row"><button type="button" class="chip" data-dadd="${esc(pid)}">＋ 別の年度・国の調査を足す</button></div>
    <h3 class="dsec">${esc(surveyLabel(p, co))}の調査</h3>
    <p class="dmeta">${[prog, p.industry, p.product_name].filter(Boolean).map(esc).join('｜')}</p>
    <div class="row dact"><button class="btn primary" data-dedit="${esc(pid)}">編集する</button>${RUN.includes(p.stage) || g.items ? `<button class="btn" data-drec="${esc(pid)}">調査の記録（${g.done}/${g.goal}件）</button>` : ''}${/^https?:\/\//.test(p.report_url || '') ? `<a class="btn" href="${esc(p.report_url)}" target="_blank" rel="noopener">報告書・資料を開く</a>` : ''}${RUN.includes(p.stage) || p.stage === '納品完了' ? `<button class="btn" data-dsales="${esc(pid)}">営業資料（新しい型）</button><button class="btn ghost" data-ddeck="${esc(pid)}">営業資料（前の型・7ページ）</button>` : ''}${RUN.includes(p.stage) || p.stage === '納品完了' ? `<button class="btn" data-dreport="${esc(pid)}">報告書（新しい型）</button>` : ''}${P.ctx.internal() && (RUN.includes(p.stage) || p.stage === '納品完了') ? `<button class="btn" data-dphoto="${esc(pid)}">写真を選ぶ（報告書・営業資料）</button>` : ''}${P.shareReady && (RUN.includes(p.stage) || p.stage === '納品完了') ? `<button class="btn" data-ddlv="${esc(pid)}">納品前の確認</button>` : ''}<button class="btn" data-dbrief="${esc(pid)}">概況ブリーフ（AI）</button></div>
    <div class="dgrid">
      <section class="dmap" aria-label="調査した国"><svg id="dtWorld" class="wmap" preserveAspectRatio="xMidYMid slice" role="img" aria-label="調査した国：${esc(ctys.join('、') || '未記入')}"></svg>
        <p class="legend">${lead ? '考えている国' : '調査した国'}：<b>${esc(ctys.join('、') || '未記入')}</b>${p.city ? `（${esc(p.city)}）` : ''}</p></section>
      <section class="dside">
        <h3>調査の進み具合</h3>${bar(p)}<p><b>${esc(p.stage === '納品完了' ? '納品・報告完了' : RUN.includes(p.stage) ? `STEP${RUN.indexOf(p.stage) + 1}　${STEP_NAME[RUN.indexOf(p.stage)]}` : p.stage)}</b></p>
        ${g.items ? `<p class="rprog">調査の記録 <b>${g.done}</b>/${g.goal}件<span class="bar"><i style="width:${g.goal ? Math.round(g.done / g.goal * 100) : 0}%"></i></span></p>` : ''}
        ${ot.length ? `<p class="${ot.some((t) => dueCls(t) === 'late') ? 'late' : ''}">確認事項 ${ot.length}件${ot.some((t) => dueCls(t) === 'late') ? `（期限切れ ${ot.filter((t) => dueCls(t) === 'late').length}件）` : ''}</p>` : ''}
        ${typeOf(p) ? `<div class="mktline">${typeTag(p)}<span>納めるもの：${esc(typeOf(p).out)}</span></div>` : ''}
        ${p.hypothesis ? `<p class="hyp"><b>仮説</b>${esc(p.hypothesis)}</p>` : ''}
        ${p.summary ? `<p class="sum">${esc(p.summary)}</p>` : ''}
      </section>
    </div>
    ${P.intakeReady && p.stage !== '納品完了' && p.stage !== '失注' ? `<h3 class="dsec">企業の受け入れシート<span class="cnt">${intakeState(intakeOf(pid), p).done}/6</span></h3>${intakeSummary(intakeOf(pid), p)}` : ''}
    ${P.goalReady && (RUN.includes(p.stage) || p.stage === '納品完了') ? `<h3 class="dsec">成果の目標</h3>${goalRow(p)}` : ''}
    <h3 class="dsec">値段の目安</h3>${backBox()}
    <h3 class="dsec">この企業の概況調査<span class="cnt">${own.length}件</span></h3>
    ${own.length ? `<div class="cgrid">${own.sort((a, b) => (a.level === '国の産業概況' ? -1 : 0) - (b.level === '国の産業概況' ? -1 : 0)).map(ovMini).join('')}</div>` : `<p class="note">この企業の報告書から取り出した概況はまだない。${RUN.includes(p.stage) ? '調査が進んだら、机上調査の記録や報告書から追加する。' : ''}</p>`}
    ${rel.length ? `<h3 class="dsec">同じ国・業界の概況（ほかの参加企業の調査から）<span class="cnt">${rel.length}件</span></h3>
      <p class="note">事前調査（STEP1）の出発点に使える。</p>
      <div class="row"><button class="chip" data-ovgo="${esc(ctys[0] || '')}|${esc(p.industry || 'すべて')}">業界の概況一覧で開く</button></div>
      ${relS.length ? `<div class="cgrid">${relS.slice(0, 4).map(ovMini).join('')}</div>${relS.length > 4 ? `<p class="note">ほか${relS.length - 4}件は「業界の概況一覧で開く」から見られる。</p>` : ''}` : '<p class="note">同じ業界の概況はまだ無い。</p>'}
      ${relO.length ? `<details class="pback"><summary>同じ国の、ほかの業界の概況（${relO.length}件）</summary><div class="cgrid">${relO.slice(0, 4).map(ovMini).join('')}</div></details>` : ''}` : ''}`;
  if (!d.open) d.showModal(); d.scrollTop = 0; wireBox(d); if (P.csReady) openCompanyParts(p); paintFairs(p);
  const svg = $('#dtWorld');
  const paint = () => drawWorld(svg, { on: new Set(ctys.map((c) => CINFO[c]?.iso).filter(Boolean)), points: ctys.filter((c) => CINFO[c]).map((c) => ({ key: c, lat: CINFO[c].lat, lng: CINFO[c].lng, title: c })), zoom: true });
  delete svg.dataset.ready;
  if (P.wloaded) paint(); else loadWorld().then(() => { P.wloaded = true; paint(); });
  if (!d.dataset.wired) {
    d.dataset.wired = '1'; d.addEventListener('change', (e) => { const x = e.target.closest('[data-rddue]'); if (x) onRoad(x); });
    d.addEventListener('click', (e) => {
      if (e.target.closest('[data-dclose]')) { d.close(); return; }
      const jp = e.target.closest('[data-djump]'); if (jp) { document.getElementById(jp.dataset.djump)?.scrollIntoView({ block: 'start' }); return; }
      if (e.target.closest('[data-fmall]')) { d.close(); document.querySelector('.nav [data-tab="fairs"]')?.click(); return; }
      if (e.target.closest('[data-suball]')) { d.close(); import('./subsidies.js').then((m) => { m.setPref(SB.pref); document.querySelector('.nav [data-tab="map"]')?.click(); document.querySelector('.pviews [data-mview="sub"], .sbhero [data-mview="sub"]')?.click(); }); return; }
      const sc = e.target.closest('[data-subcopy]'); if (sc) { navigator.clipboard.writeText(SB.text).then(() => { sc.textContent = 'コピーした'; }, () => { sc.textContent = 'コピーできなかった'; }).finally(() => setTimeout(() => { sc.textContent = '企業に送る文をコピー'; }, 2000)); return; }
      const fc = e.target.closest('[data-fmcopy]'); if (fc) { navigator.clipboard.writeText(FM.text).then(() => { fc.textContent = 'コピーした'; }, () => { fc.textContent = 'コピーできなかった'; }).finally(() => setTimeout(() => { fc.textContent = '企業に送る提案の文をコピー'; }, 2000)); return; }
      const rb = e.target.closest('[data-rd]'); if (rb) { onRoad(rb); return; }
      const cb = e.target.closest('#csBox button,#cmHost button'); if (cb) { onCompany(cb); return; }
      const sv = e.target.closest('[data-dsv]'); if (sv) { openDetail(sv.dataset.dsv); return; }
      const ad = e.target.closest('[data-dadd]'); if (ad) { const x = proj(ad.dataset.dadd); d.close(); openEditor(null, { client_name: groupOf(x).name, industry: x.industry || '', sales_org: x.sales_org || 'SandBoxConnections', country: '', stage: 'STEP1' }); return; }
      const dv = e.target.closest('[data-ddlv]'); if (dv) { d.close(); openDelivery(dv.dataset.ddlv); return; }
      const ac = e.target.closest('[data-aftcopy]'); if (ac) { navigator.clipboard.writeText($('#aftText').value).then(() => { ac.textContent = 'コピーした'; }, () => { $('#aftText').select(); ac.textContent = 'コピーできなかった'; }).finally(() => setTimeout(() => { ac.textContent = '文をコピーする'; }, 1600)); return; }
      const ai = e.target.closest('[data-aftin]'); if (ai) { d.close(); openEditor(ai.dataset.aftin); $('#pjNextO')?.scrollIntoView({ block: 'center' }); return; }
      const ed = e.target.closest('[data-dedit]'); if (ed) { d.close(); openEditor(ed.dataset.dedit); return; }
      const ik = e.target.closest('[data-intake]'); if (ik) { d.close(); editIntake(ik.dataset.intake); return; }
      const ia = e.target.closest('[data-intakeask]'); if (ia) { copyAsk(ia); return; }
      const ge = e.target.closest('[data-goal]'); if (ge) { d.close(); editGoal(ge.dataset.goal); return; }
      const gc = e.target.closest('[data-goalcopy]'); if (gc) { copyGoal(gc); return; }
      const rc = e.target.closest('[data-drec],[data-recpid]'); if (rc) { d.close(); P.view = 'rec'; P.recPid = rc.dataset.drec || rc.dataset.recpid; render(); document.querySelector('.pviews')?.scrollIntoView({ block: 'start' }); return; }
      const og = e.target.closest('[data-ovgo]'); if (og) { d.close(); goOv(og.dataset.ovgo); }
      const bf = e.target.closest('[data-dbrief]'); if (bf) { const pj = proj(bf.dataset.dbrief); d.close(); import('./brief.js').then((m) => m.openBriefs(P.ctx, pj, countriesOf(pj))).catch((err) => alertNote('概況ブリーフを開けなかった：' + err.message)); }
      const sk = e.target.closest('[data-dsales]'); if (sk) { const pj = proj(sk.dataset.dsales); d.close(); import('./sales_tab.js').then((m) => m.openSales22(P.ctx, pj, { records: P.records, obs: P.obs, plan: P.plan, surveys: P.surveys, sresp: P.sresp })).catch((err) => alertNote('営業資料を開けなかった：' + err.message)); return; }
      const rk = e.target.closest('[data-dreport]'); if (rk) { const pj = proj(rk.dataset.dreport); d.close(); import('./report_tab.js').then((m) => m.openReportKu(P.ctx, pj, reportData(pj))).catch((err) => alertNote('報告書を開けなかった：' + err.message)); return; }
      const ph = e.target.closest('[data-dphoto]'); if (ph) { const pj = proj(ph.dataset.dphoto); d.close(); import('./photo_pick.js').then((m) => m.openPhotoPick(P.ctx, pj, { records: recsOf(pj.id), obs: P.obs.filter((o) => o.project_id === pj.id) })).catch((err) => alertNote('写真を開けなかった：' + err.message)); return; }
      const dk = e.target.closest('[data-ddeck]'); if (dk) { const pj = proj(dk.dataset.ddeck); d.close(); import('./deck.js').then((m) => m.openDeck(P.ctx, pj, recsOf(pj.id), countriesOf(pj))).catch((err) => alertNote('営業資料を開けなかった：' + err.message)); }
    });
  }
}
// ---- 企業概要の1枚・企業との打ち合わせ・名刺（v45）----
const CS = { pid: '', form: null, url: '', extra: '', alt: [], note: '', msg: '', busy: false, edit: '', cmsg: '' };   // 詳細の画面の書きかけ。別の企業を開くと消える
const RUNF = {};   // 打ち合わせの書きかけ（調査ごと）。閉じても残る
const slotOf = (pid) => P.meets.find((x) => x.project_id === pid) || null; const meetsOf = (pid) => P.cmeets.filter((x) => x.project_id === pid);
const profOf = (cid) => (cid && P.profs.find((x) => x.company_id === cid)) || null; const compOf = (p) => { const g = groupOf(p); return P.companies.find((c) => c.id === (g.id || g.key)) || null; };
// 合う展示会：企業概要の商品 → 調査の商品 → 事業 → 業界の順に見て選ぶ
const fairQuery = (p) => { const b = profOf(compOf(p)?.id)?.body || {}; return { goods: [p.product_name, ...(b.goods || []).map((g) => g.name)].filter(Boolean), text: [b.business, b.lead].filter(Boolean).join('、'), industry: p.industry || '', country: p.country || '' }; };
async function paintFairs(p) {
  const box = () => ($('#dDetail')?.open || $('#fmHost') ? $('#fmHost') : null); if (!box()) return; FM.pid = p.id;
  try { const [f, m] = await Promise.all([import('./fairs.js').then((x) => x.allFairs(P.ctx)), import('./fair_match.js')]); if (FM.pid !== p.id || !box()) return; const q = fairQuery(p); FM.rows = m.matchFairs(f, q, today()); FM.text = m.fairsText(groupOf(p).name, FM.rows); FM.fairs = f; box().innerHTML = m.fairsHtml(FM.rows, q, true, P.roadReady ? roadOf(p.id)?.fair_name || '' : null); paintRoad(p); paintSubs(p); }
  catch (e) { if (FM.pid === p.id && box()) box().textContent = '展示会を読み込めなかった：' + e.message; }
}
const FM = { pid: '', rows: [], text: '', fairs: [] };
// 使えそうな補助金：登録済みの補助金から、所在地・人数・目標の展示会の時期で選ぶ（subsidy_match.js）。読めないときは欄を出さない
const SB = { text: '', pref: '' };
async function paintSubs(p) {
  const w = $('#sbWrap'); if (!w) return;
  try {
    const [s, m] = await Promise.all([import('./subsidies.js'), import('./subsidy_match.js')]); const rows = await s.allRows(P.ctx); if (FM.pid !== p.id || !$('#sbWrap')) return; if (!rows) { w.hidden = true; return; }
    const c = compOf(p), b = profOf(c?.id)?.body || {}; const f = m.companyFacts({ place: b.place || c?.address || '', pref: c?.prefecture || '', staff: b.staff || '' }); const r = roadOf(p.id); const goal = r?.fair_name && r.apply_on ? { name: fairLabel(r), apply: r.apply_on } : null;
    const list = m.matchSubsidies(rows, f, today(), goal); SB.pref = f.pref; SB.text = m.subsText(groupOf(p).name, list, goal); $('#sbHost').innerHTML = m.subsHtml(list, f, { total: rows.filter((x) => x.state !== '対象外').length, goal, canCopy: !!SB.text, out: m.leftOut(rows, f, today(), goal) }); w.hidden = false;
  } catch (e) { if (FM.pid === p.id && $('#sbWrap')) { w.hidden = false; $('#sbHost').textContent = '補助金を読み込めなかった：' + (e.message || ''); } }
}
// 出展までの逆算の予定（v50）。計算と画面は road.js
const roadOf = (pid) => P.roads.find((x) => x.project_id === pid) || null;
const roadPlan = (p) => plan(roadOf(p.id), autoDone(p, intakeOf(p.id)), today());
function paintRoad(p, msg = '') {
  const h = $('#rdHost'); if (!h || FM.pid !== p.id) return; const r = roadOf(p.id), x = roadPlan(p); if (!document.querySelector('#rdCss')) { const s = document.createElement('style'); s.id = 'rdCss'; s.textContent = ROAD_CSS; document.head.append(s); }
  $('#rdMsg').textContent = msg; h.innerHTML = x ? roadHtml(r, x, rounds(r.fair_name, FM.fairs, today()), today()) : ROAD_NONE;
}
async function onRoad(b) {
  const p = proj(FM.pid); if (!p) return; const r = roadOf(p.id), d = b.dataset; const name = groupOf(p).name;
  const put = async (doc, msg) => { b.disabled = true; try { await db.shared('fair_roads', 'roads', { project_id: p.id }, doc); await paintFairs(p); paintRoad(p, msg); if (d.rd === 'set') $('#rdWrap')?.scrollIntoView({ block: 'start' }); } catch (e) { b.disabled = false; $('#rdMsg').textContent = '保存できなかった：' + (e.message || ''); } };
  if (d.rddue) { if (/^20\d\d-\d\d-\d\d$/.test(b.value)) await put({ due: { ...r.due, [d.rddue]: b.value } }, '期限を直した。'); return; }
  if (d.rd === 'set') { const list = rounds(d.n, FM.fairs, today()); const q = pickRound(list, today(), { year: +p.fiscal_year || 0, surveyed: !!autoDone(p).survey }); if (!q) { $('#rdMsg').textContent = 'この展示会は会期が分からないので、予定を作れない。'; return; } await put(roadRow(d.n, q, r), `「${d.n}」を目標にした。`); }
  else if (d.rd === 'round') { const q = rounds(r.fair_name, FM.fairs, today()).find((x) => x.apply === d.a); if (q) await put(roadRow(r.fair_name, q, r), '出る回に合わせて、期限を計算し直した。'); }
  else if (d.rd === 'done') await put({ done: { ...r.done, [d.k]: today() } }, '済みにした。');
  else if (d.rd === 'undo') { const done = { ...r.done }; delete done[d.k]; await put({ done }, 'まだにもどした。'); }
  else if (d.rd === 'stop') { if (d.sure) await put({ fair_name: '' }, '目標をやめた。済んだ印は残してある。'); else { d.sure = '1'; b.textContent = 'もう一度押すと、やめる'; } }
  else if (d.rd === 'copy') { try { await navigator.clipboard.writeText(roadText(name, r, roadPlan(p))); b.textContent = 'コピーした'; } catch { b.textContent = 'コピーできなかった'; } setTimeout(() => { b.textContent = '企業に送る文をコピー'; }, 2000); }
  else if (d.rd === 'print') { const w = window.open('', '_blank'); if (!w) { $('#rdMsg').textContent = '新しい画面を開けなかった。ポップアップを許可する。'; return; } w.document.open(); w.document.write(roadDoc(name, r, roadPlan(p), today())); w.document.close(); w.focus(); setTimeout(() => w.print(), 400); }
}
const lackOf = (p) => (P.intakeReady ? intakeState(intakeOf(p.id), p).items.filter((x) => !x.ok && (!/^STEP[345]$/.test(p.stage) || ['owner', 'how'].includes(x.key))) : []);   // 調査が始まったあとは、担当者と進め方だけ
const planDone = (pid) => planOf(pid).map((x) => ({ kind: x.kind, target: x.target, step: x.step, goal: +x.goal || 0, done: doneOf(x) }));
function sheetData(p) {
  const c = compOf(p); const plan = planDone(p.id); const step = RUN.indexOf(p.stage) + 1; const cur = stepsOf(p.id).find((x) => x.step === step); const rows = meetsOf(p.id); const slot = slotOf(p.id);
  const lead = LEAD.includes(p.stage) ? { stage: p.stage, product: p.product_name, plan: p.plan, org: p.sales_org, referral: p.referral, action: p.next_action, date: p.next_action_date || '', late: !!p.next_action_date && p.next_action_date < today(), intake: P.intakeReady, lack: P.intakeReady ? intakeState(intakeOf(p.id), p).lack : [] } : null;
  return { lead, name: groupOf(p).name, prof: profOf(c?.id), pref: c?.prefecture || '', country: p.country || '', stepLabel: step ? `STEP${step}` : p.stage === '納品完了' ? '納品完了' : p.stage, photos: P.cphotos[c?.id] || [], today: today(),
    study: { bars: kindBars(plan), finished: p.stage === '納品完了', step, late: !!(cur?.end_date && cur.end_date < today() && !['報告済み', '確定'].includes(cur.status)) || plan.some((x) => x.step && x.step < step && x.done < x.goal) },
    meet: { next: nextMeet(slot, rows, today()), tm: slot?.wk ? slot.tm : '', final: slot?.final_on || '', late: overdue(rows, today()), open: openDec(rows).length, lack: lackOf(p).map((x) => x.name) } };
}
function paintSheet() {
  const p = proj(CS.pid), box = $('#csBox'); if (!p || !box) return; const c = compOf(p); const pr = profOf(c?.id); const inn = P.ctx.internal();
  if (!document.getElementById('csCss')) { const st = document.createElement('style'); st.id = 'csCss'; st.textContent = SHEET_CSS; document.head.appendChild(st); }
  box.innerHTML = `${sheetHtml(sheetData(p))}<div class="row csact">${inn && pr && pr.status !== '確認済み' && !CS.form ? '<button type="button" class="btn primary" data-cs="ok">内容を確かめた</button>' : ''}${inn && c && !CS.form ? `<button type="button" class="btn${pr ? '' : ' primary'}" data-cs="edit">${pr ? '概要を直す・取り直す' : '概要を作る'}</button>` : ''}<button type="button" class="btn" data-cs="print">A3で印刷・PDF</button></div>
    ${inn && !c ? '<p class="note">この企業は「関連企業・商品」に登録されていないので、概要を入れられない。先に登録する。</p>' : ''}${CS.msg && !CS.form ? `<p class="cmmsg" role="status">${esc(CS.msg)}</p>` : ''}${CS.form ? profileForm(CS.form, CS) : ''}`;
}
const paintMeet = () => { const p = proj(CS.pid), h = $('#cmHost'); if (p && h) h.innerHTML = meetSection({ p, slot: slotOf(p.id), rows: meetsOf(p.id), today: today(), hint: intakeOf(p.id)?.meet_slot || '', edit: CS.edit, msg: CS.cmsg }); };
async function openCompanyParts(p) {
  Object.assign(CS, { pid: p.id, form: null, url: '', extra: '', alt: [], note: '', msg: '', busy: false, edit: '', cmsg: '' }); paintSheet(); paintMeet(); const c = compOf(p);
  if (P.ctx.internal() && $('#ncHost')) { if (c) import('./namecards.js').then((m) => m.mountCards(P.ctx, $('#ncHost'), { id: c.id, name: c.name }, today(), P.cards)).catch((e) => { $('#ncHost').textContent = '名刺を開けなかった：' + e.message; }); else $('#ncHost').innerHTML = '<p class="note">「関連企業・商品」に登録すると、名刺を入れられる。</p>'; }
  if (P.ctx.demo || !c || P.cphotos[c.id]) return;   // 企業の写真：資料に使ってよいと確かめたものだけ
  try { const r = await P.ctx.sb.from('company_photos').select('path,caption,kind').eq('company_id', c.id).eq('use_ok', true).neq('kind', 'ロゴ').order('created_at').limit(3); if (r.error || !r.data.length) { P.cphotos[c.id] = []; return; }
    const u = await P.ctx.sb.storage.from('company-assets').createSignedUrls(r.data.map((x) => x.path), 3600); P.cphotos[c.id] = r.data.map((x) => ({ caption: x.caption || x.kind, url: (u.data || []).find((y) => y.path === x.path)?.signedUrl })).filter((x) => x.url); if (CS.pid === p.id && !CS.form) paintSheet(); } catch { /* 写真が無くても1枚は読める */ }
}
async function saveMeets(pid, doc) { await db.shared('project_meets', 'meets', { project_id: pid }, doc); }
async function onCompany(b) {
  const p = proj(CS.pid); if (!p) return; const c = compOf(p); const f = $('#csForm'); if (f && CS.form) { CS.form = { ...fromForm(readProfForm(f), CS.form) }; CS.url = $('#csUrl').value.trim(); CS.extra = $('#csExtra').value.trim(); }
  const v = (id) => $(id)?.value || ''; const k = b.dataset.cs || b.dataset.cm; const d = b.dataset; CS.msg = ''; CS.cmsg = '';
  try {
    if (d.cs === 'print') { const w = window.open('', '_blank'); if (!w) { CS.msg = '印刷の画面を開けなかった（ポップアップの許可を確かめる）。'; paintSheet(); return; } w.document.open(); w.document.write(sheetDoc(sheetHtml(sheetData(p)), `${groupOf(p).name}_企業概要`)); w.document.close(); w.focus(); setTimeout(() => { const e = w.document.querySelector('.cs'); if (e) shrinkToFit(e); w.print(); }, 500); return; }
    if (d.cs === 'edit') { const pr = profOf(c.id); Object.assign(CS, { form: cleanProfile(pr?.body || {}), url: pr?.source_url || c.url || '', extra: '', alt: [], note: '', fetched: null }); paintSheet(); $('#csForm')?.scrollIntoView({ block: 'start' }); return; }
    if (d.cs === 'close') { CS.form = null; paintSheet(); return; }
    if (d.cs === 'ok') { await db.shared('company_profiles', 'profs', { company_id: c.id }, { status: '確認済み' }); CS.msg = '確認済みにした。'; paintSheet(); return; }
    if (d.csalt) { const x = CS.alt[+d.csalt]; if (!x) return; const r = applyAlt(CS.form, x); CS.form = r.body; CS.fetched = today(); if (r.left) { CS.alt[+d.csalt] = r.left; CS.msg = `${PF_NAME[x.k]}は数がいっぱい。いらない行を消すと足せる。`; } else CS.alt = CS.alt.filter((y) => y !== x); paintSheet(); return; }
    if (d.cs === 'ai') {
      if (!/^https?:\/\/.+/.test(CS.url)) { CS.msg = 'ホームページの URL を入れる（http(s):// で始まるもの）。'; paintSheet(); return; }
      if (CS.extra && !/^https?:\/\/.+/.test(CS.extra)) { CS.msg = 'いっしょに読むページは、http(s):// で始まる URL を入れる。'; paintSheet(); return; }
      CS.busy = true; CS.alt = []; paintSheet(); const pid = CS.pid;
      try { const r = await (await import('./ocr.js')).readSite(P.ctx, CS.url, c.name, CS.extra); if (CS.pid !== pid || !CS.form) return; const f2 = $('#csForm'); const m = mergeDraft(f2 ? fromForm(readProfForm(f2), CS.form) : CS.form, r.body); CS.form = m.body; CS.alt = m.alt; if (m.filled.length) CS.fetched = today(); CS.note = draftNote(m, r.pages.length, r.missed); }
      finally { CS.busy = false; } paintSheet(); $('#csForm')?.scrollIntoView({ block: 'start' }); return;
    }
    if (d.cs === 'save') {
      const ng = checkProfile(CS.form, CS.url); if (ng) { CS.msg = `${ng}。`; paintSheet(); return; } b.disabled = true;
      await db.shared('company_profiles', 'profs', { company_id: c.id }, { body: CS.form, source_url: CS.url, ...(CS.fetched ? { fetched_on: CS.fetched } : {}), ...(P.ctx.demo ? { status: '下書き' } : {}) });
      if (CS.url && !c.url) { if (!P.ctx.demo) await P.ctx.sb.from('companies').update({ url: CS.url }).eq('id', c.id); c.url = CS.url; }
      CS.form = null; CS.msg = '保存した。中身を確かめたら「内容を確かめた」を押す。'; paintSheet(); paintFairs(p); $('#csBox')?.scrollIntoView({ block: 'start' }); return;
    }
    if (d.cm === 'run') { openRun(p.id); return; }
    if (d.cmed) CS.edit = CS.edit === d.cmed ? '' : d.cmed;
    if (d.cm === 'slot') { const g = (x) => $(`#cmHost [data-mk="${x}"]`).value; const wk = +g('wk') || null, wd = +g('wd') || null; if (!wk || !wd) CS.cmsg = '何週目と曜日を、両方選ぶ。'; else { const o = slotOf(p.id); await saveMeets(p.id, { wk, wd, tm: g('tm'), ...(o && (o.wk !== wk || o.wd !== wd) ? { moved: {} } : {}) }); CS.cmsg = '毎月の枠を決めた。'; } }
    if (d.cm === 'final') { const x = v('#cmFin'); if (x && x < today()) CS.cmsg = '最終報告会の日は、今日より後の日にする。'; else { await saveMeets(p.id, { final_on: x || null }); CS.cmsg = x ? '最終報告会の日を決めた。' : '最終報告会の日を空にした。'; } }
    if (d.cmmv) { const x = v('#cmMv'); if (!x || x < today()) CS.cmsg = '今日より後の日を選ぶ。'; else { const o = slotOf(p.id); await saveMeets(p.id, { moved: { ...(o.moved || {}), [d.cmmv]: x } }); CS.edit = ''; CS.cmsg = '日を変えた。企業への連絡は、人がする。'; } }
    if (d.cmdone) { const [on, i] = d.cmdone.split(':'); const m = meetsOf(p.id).find((x) => x.met_on === on); await db.shared('company_meetings', 'cmeets', { project_id: p.id, met_on: on }, { decisions: m.decisions.map((x, n) => (n === +i ? { ...x, done: true } : x)) }); CS.cmsg = '約束を「済み」にした。'; }
    paintMeet(); if (!CS.form) paintSheet();
  } catch (e) { if (d.cs) { CS.msg = 'できなかった：' + (e.message || e); paintSheet(); } else { CS.cmsg = 'できなかった：' + (e.message || e); paintMeet(); } }
}
/** 打ち合わせ1回分：議題 → 決まったこと → 次回の日 */
function openRun(pid) {
  const p = proj(pid); if (!p) return; let d = $('#dRun'); if (!d) { d = document.createElement('dialog'); d.id = 'dRun'; d.className = 'wide'; d.setAttribute('aria-label', '企業との打ち合わせ'); document.body.appendChild(d); }
  const slot = () => slotOf(pid), rows = () => meetsOf(pid); const next = nextMeet(slot(), rows(), today()); const step = RUN.indexOf(p.stage) + 1; let msg = '';
  const nextOf = (on) => nextMeet(slot(), [...rows(), { met_on: on || today(), next_on: null }], today());
  RUNF[pid] ||= { ag: agendaItems({ rows: rows(), records: recsOf(pid), plan: planDone(pid), lack: lackOf(p), step, today: today() }).map((x) => ({ ...x, on: true })), on: today(), next: slot()?.wk ? nextOf(today()) : '', dec: [{ who: '企業', what: '', due: '' }, { who: 'SandBox', what: '', due: '' }] };
  const paint = () => { d.innerHTML = runHtml({ name: groupOf(p).name, next, slot: slot(), f: RUNF[pid], msg, today: today() }); d.querySelectorAll('.cmags textarea').forEach((x) => { x.style.height = 'auto'; x.style.height = x.scrollHeight + 4 + 'px'; }); };
  d.onclose = () => { if (d.querySelector('#crOn') && RUNF[pid]) RUNF[pid] = readRun(d, RUNF[pid]); };
  d.onclick = async (e) => {
    const b = e.target.closest('[data-cr]'); if (!b) return; const f = RUNF[pid] = readRun(d, RUNF[pid]); msg = ''; const k = b.dataset.cr;
    if (k === 'x') { d.close(); return; }
    if (k === 'copy') { const m = d.querySelector('#crCopy'); const a = f.ag.filter((x) => x.on && x.text.trim()).map((x) => x.text.trim()); if (!a.length) { m.textContent = '議題がまだない。'; return; } const t = agendaText(next, slot()?.tm || '', a); try { await navigator.clipboard.writeText(t); m.textContent = '議題の文をコピーした。メールに貼って送る。'; } catch { m.textContent = 'コピーできなかった。もう一度押す。'; } return; }
    if (k === 'ag') f.ag.push({ on: true, src: '足した議題', text: '' }); if (k === 'dec') f.dec.push({ who: '企業', what: '', due: '' });
    if (k === 'save') {
      const { row, err } = buildMeet(pid, f, rows(), today()); if (err.length) msg = err.join('。') + '。';
      else { b.disabled = true; try { const mv = movedWith(slot(), row.next_on); const { met_on, ...doc } = row; await db.shared('company_meetings', 'cmeets', { project_id: pid, met_on }, doc); delete RUNF[pid]; d.querySelector('#crOn').remove(); if (mv) await saveMeets(pid, { moved: mv }); d.close(); CS.cmsg = '打ち合わせを残した。'; } catch (x) { if (RUNF[pid]) msg = '残せなかった：' + (x.message || x); else { d.close(); CS.cmsg = '打ち合わせは残した。次回の日は入らなかったので、下の表で直す：' + (x.message || x); } } if (!RUNF[pid]) { if (CS.pid === pid) { paintMeet(); if (!CS.form) paintSheet(); } return; } }
    }
    paint();
  };
  d.onchange = (e) => { if (e.target.id === 'crOn' && slot()?.wk) { RUNF[pid] = readRun(d, RUNF[pid]); RUNF[pid].next = nextOf(e.target.value); paint(); } };
  paint(); if (!d.open) d.showModal(); paint(); d.scrollTop = 0;
}
/** ホームの企業カード：進行中の企業を1社1枚 */
export async function homeCompanies(ctx) {
  await ensure(ctx); if (!P.csReady) return [];
  return groupByCompany(P.projects.filter((p) => RUN.includes(p.stage)), P.companies).map((g) => {
    const p = g.surveys[0], ds = g.surveys.map(sheetData); const next = ds.map((x) => x.meet.next).filter(Boolean).sort()[0] || '';
    return { pid: p.id, name: g.name, prof: ds[0].prof, pref: ds[0].pref, study: g.surveys.map((x) => `${x.country || '国未定'} ${x.stage}`).join('・'), next, late: ds.reduce((a, x) => a + x.meet.late.length, 0), noFinal: ds.some((x) => !x.meet.final), canEdit: ctx.internal() };
  }).sort((a, b) => (b.late ? 1 : 0) - (a.late ? 1 : 0) || (a.next || '9').localeCompare(b.next || '9'));
}
export function pick(pid) { P.pend = pid; }
/** ホーム：納品は終わったが、成果（商談・取引など）が1つも入っていない調査の数。公募に書く実績になる（v59） */
export const noResult = () => P.projects.filter((p) => p.stage === '納品完了' && !hasAfter(p)).length;
/** ホームの「1社ごとの進み」と事業のカードのもと：1社1行（見込み客・失注も入る。出すかどうかは business.js が決める） */
export async function bizRows(ctx) {
  await ensure(ctx);
  return groupByCompany(P.projects, P.companies).map((g) => {
    const roads = g.surveys.map((p) => roadOf(p.id)).filter((r) => r?.fair_name);
    return { pid: firstSurvey(g).id, name: g.name, cid: g.surveys.map((p) => p.company_id).find(Boolean) || '', pids: g.surveys.map((p) => p.id), stages: g.surveys.map((p) => p.stage), fair: roads.length > 0, applyOn: roads.map((r) => r.apply_on).filter(Boolean).sort()[0] || '', run: g.surveys.some((p) => RUN.includes(p.stage)) };
  });
}
// 業界の概況一覧を国・業界で絞って開く
function goOv(v) {
  const [c, i] = v.split('|');
  P.view = 'ov'; P.ovInd = i || 'すべて'; P.ovLevel = 'すべて'; P.ovYr = 'すべて';
  P.country = COUNTRIES.includes(c) ? c : ''; const sel = $('#pjCountryF'); if (sel) sel.value = P.country;
  render(); document.querySelector('.pviews')?.scrollIntoView({ block: 'start' });
}
// 立替（v53）は、費用を見る画面を開いたときに読む（1分は読み直さない）。読めたら描き直す
let autoAt = 0;
function pullAuto(done) { if (!P.ctx.internal() || Date.now() - autoAt < 60000) return; autoAt = Date.now(); import('./expenses_admin.js').then((m) => m.costRows(P.ctx)).then((r) => { P.autoCosts = r; if (r.length) done(); }).catch(() => { autoAt = 0; }); }
// 手で入れた費用と、学生の立替のうち SBC が持つ分（v53・自動で入る。直すのは「学生 › 立替経費」）
const costsOf = (pid) => [...P.costs, ...(P.autoCosts || [])].filter((c) => c.project_id === pid);
// 1社の数字：売上・原価・粗利・記録1件あたりの原価・期間・外部委託との差
function metricsOf(p) {
  const cs = costsOf(p.id);
  const cost = cs.reduce((a, c) => a + (+c.amount_yen || 0), 0);
  const hours = cs.reduce((a, c) => a + (+c.hours || 0), 0);
  const byCat = Object.fromEntries(COST_CATS.map((k) => [k, cs.filter((c) => c.category === k).reduce((a, c) => a + (+c.amount_yen || 0), 0)]));
  const rev = (+p.amount_man || 0) * 10000;
  const recs = recsOf(p.id).filter((r) => r.status !== '差し戻し').length;
  const st = stepsOf(p.id);
  const from = p.start_date || st[0].start_date; const to = st[4].report_date || st[4].end_date;
  const days = from && to ? Math.round((new Date(to) - new Date(from)) / 864e5) + 1 : null;
  return { cs, cost, hours, byCat, rev, gross: rev - cost, rate: rev ? (rev - cost) / rev : null, recs, perRec: recs && cost ? cost / recs : null, days,
    saving: p.benchmark_man != null && p.benchmark_man !== '' ? (+p.benchmark_man * 10000) - rev : null, hasCost: cs.length > 0 };
}
function costView() {
  if (!P.ctx.internal()) return '<div class="empty">この表示はSandBoxConnectionsのメンバーだけが見られる。</div>';
  pullAuto(() => { if (P.view === 'cost') render(); });
  if (!P.cready) return '<div class="empty">データベースの準備がまだ。管理者が Supabase で <code>supabase/v9_costs.sql</code> を実行すると使えるようになる。</div>';
  const base = P.projects.filter((p) => [...RUN, '契約', '納品完了'].includes(p.stage) && (P.costYr === 'すべて' || String(p.fiscal_year) === P.costYr) && visible().includes(p));
  const years = [...new Set(P.projects.filter((p) => costsOf(p.id).length || RUN.includes(p.stage)).map((p) => p.fiscal_year).filter(Boolean))].sort((a, b) => b - a).map(String);
  const rows = base.map((p) => ({ p, m: metricsOf(p) })).filter((x) => x.m.hasCost || RUN.includes(x.p.stage) || x.p.benchmark_man != null || x.p.outcome_next)
    .sort((a, b) => (b.p.fiscal_year || 0) - (a.p.fiscal_year || 0) || (b.m.cost - a.m.cost));
  const withCost = rows.filter((x) => x.m.hasCost);
  const sum = (arr, f) => arr.reduce((a, x) => a + (f(x) || 0), 0);
  const avg = (arr, f) => { const v = arr.map(f).filter((n) => n != null && Number.isFinite(n)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const rev = sum(withCost, (x) => x.m.rev); const cost = sum(withCost, (x) => x.m.cost); const recs = sum(withCost, (x) => x.m.recs);
  const done = rows.filter((x) => x.p.stage === '納品完了' || x.p.outcome_next);
  const nextRate = done.length ? done.filter((x) => NEXT_OK.includes(x.p.outcome_next)).length / done.length : null;
  const savings = rows.filter((x) => x.m.saving != null); const rep = repeatRates(visible(), P.companies, curFY(), (p) => [...RUN, '契約', '納品完了'].includes(p.stage));
  const pct = (v) => (v == null ? '—' : `${Math.round(v * 100)}%`);
  const tiles = [
    ['費用を入れた調査', `${withCost.length}件`, `対象 ${rows.length}件（${nCo(rows.map((x) => x.p))}社）`],
    ['調査1件あたりの原価', withCost.length ? man(cost / withCost.length) : '—', `売上 ${withCost.length ? man(rev / withCost.length) : '—'}`],
    ['粗利率', rev ? pct((rev - cost) / rev) : '—', `粗利 ${man(rev - cost)}`],
    ['記録1件あたりの原価', recs ? man(cost / recs).replace('万円', '万円') : '—', `記録 ${recs}件`],
    ['調査の期間（平均）', avg(withCost, (x) => x.m.days) != null ? `${Math.round(avg(withCost, (x) => x.m.days))}日` : '—', `現地 ${avg(rows, (x) => (x.p.travel_days != null ? +x.p.travel_days : null)) != null ? Math.round(avg(rows, (x) => (x.p.travel_days != null ? +x.p.travel_days : null))) + '日' : '—'}`],
    ['次の段階に進んだ割合', pct(nextRate), '展示会・アリババ・商談・取引'],
    ['翌年も続けた企業の割合', rep.length ? pct(rep[0].rate) : '—', rep.length ? `${rep[0].y}年度 ${rep[0].base}社のうち${rep[0].kept}社` : '2年分の調査がまだない'],
    ['企業様の節約（外部委託との差）', savings.length ? man(sum(savings, (x) => x.m.saving) / savings.length) : '—', savings.length ? `調査1件の平均・${savings.length}件` : '外部委託の目安が未入力'],
  ];
  const totalCat = COST_CATS.map((k, i) => ({ k, i, v: sum(withCost, (x) => x.m.byCat[k]) })).filter((x) => x.v > 0);
  const stack = (byCat, total) => `<span class="cstack" aria-hidden="true">${COST_CATS.map((k, i) => (byCat[k] ? `<i style="width:${(byCat[k] / total * 100).toFixed(1)}%;background:${COST_COLORS[i]}" title="${esc(k)} ${man(byCat[k])}"></i>` : '')).join('')}</span>`;
  return `<p class="note">調査1件（企業・年度・国）ごとの売上（受注額・税別）、原価（費用の明細の合計）、粗利と、調査の成果。費用の明細はSandBoxConnectionsだけが見られる。費用は参加企業の「編集する」→「コストと成果」で入れる。</p>
    <div class="chips pyears">${['すべて', ...years].map((y) => `<button class="chip" data-cyr="${esc(y)}" aria-pressed="${P.costYr === y}">${y === 'すべて' ? 'すべての年度' : esc(y) + '年度'}</button>`).join('')}</div>
    <div class="ctiles">${tiles.map(([a, b, c]) => `<div class="kpi"><span>${a}</span><b>${b}</b><span>${c}</span></div>`).join('')}</div>
    ${totalCat.length ? `<section class="cmix"><h3>原価の内訳</h3>${stack(Object.fromEntries(totalCat.map((x) => [x.k, x.v])), cost)}<ul>${totalCat.map((x) => `<li><i style="background:${COST_COLORS[x.i]}"></i>${esc(x.k)} <b>${man(x.v)}</b>（${Math.round(x.v / cost * 100)}%）</li>`).join('')}</ul></section>` : ''}
    ${rep.length ? `<section class="crep"><h3>翌年も続けた企業</h3><ul>${rep.map((x) => `<li><b>${x.y}年度 → ${x.y + 1}年度</b><span class="crb" aria-hidden="true"><i style="width:${Math.round(x.rate * 100)}%"></i></span><span>${pct(x.rate)}（${x.base}社のうち${x.kept}社）</span>${x.names.length ? `<small>${esc(x.names.join('・'))}</small>` : ''}${x.open ? '<small>今年度は、まだ増えることがある</small>' : ''}</li>`).join('')}</ul></section>` : ''}
    ${rows.length ? `<div class="mxwrap"><table class="stack ctable"><thead><tr><th>参加企業</th><th>年度</th><th>国</th><th>売上</th><th>原価</th><th>粗利率</th><th>記録</th><th>記録1件あたり</th><th>現地日数</th><th>期間</th><th>外部委託との差</th><th>その後</th></tr></thead><tbody>${rows.map(({ p, m }) => `<tr data-cost="${esc(p.id)}" tabindex="0">
      <td><b>${esc(p.client_name)}</b>${p.product_name ? `<br><small>${esc(p.product_name)}</small>` : ''}</td><td>${esc(p.fiscal_year || '')}</td><td>${esc(p.country || '—')}</td>
      <td>${m.rev ? man(m.rev) : '—'}</td>
      <td>${m.hasCost ? `${man(m.cost)}${stack(m.byCat, m.cost)}` : '<span class="na">未入力</span>'}</td>
      <td class="${m.rate != null && m.hasCost && m.rate < 0.3 ? 'low' : ''}">${m.hasCost && m.rate != null ? pct(m.rate) : '—'}</td>
      <td>${m.recs || '—'}</td><td>${m.perRec ? man(m.perRec) : '—'}</td>
      <td>${p.travel_days != null ? p.travel_days + '日' : '—'}</td><td>${m.days ? m.days + '日' : '—'}</td>
      <td>${m.saving != null ? man(m.saving) : '—'}</td>
      <td>${esc(p.outcome_next || '—')}${p.outcome_meetings ? `<br><small>商談 ${p.outcome_meetings}件</small>` : ''}${p.outcome_trade_man ? `<br><small>取引 ${esc(p.outcome_trade_man)}万円</small>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">対象の企業がない。</div>'}
    <p class="note">粗利率が30%を下回る企業は赤で示す。「外部委託との差」は、同じ調査を外部の調査会社に頼んだ場合の目安から受注額を引いたもの（企業様にとっての節約）。</p>`;
}
function paintCosts(pid) {
  const box = $('#pjCosts'); if (!box) return;
  pullAuto(() => { if (!box.contains(document.activeElement)) paintCosts(pid); });
  const all = costsOf(pid), cs = all.filter((c) => !c.auto), auto = all.filter((c) => c.auto), sum = (l) => l.reduce((a, c) => a + (+c.amount_yen || 0), 0);
  const total = sum(all);
  box.innerHTML = (auto.length ? `<p class="note">学生の立替（SBCが持つ分）<b>${auto.length}件・${sum(auto).toLocaleString('ja-JP')}円</b>は、「学生 › 立替経費」から自動で入る。ここに同じものを入れない。</p>` : '') + (cs.length ? `<table class="stack pcosts"><thead><tr><th>費目</th><th>金額（円）</th><th>社内の時間</th><th>日付</th><th>メモ</th><th></th></tr></thead><tbody>${cs.map((c) => `<tr data-pc="${esc(c.id)}">
    <td><select data-k="category" aria-label="費目">${opts(COST_CATS, c.category)}</select></td>
    <td><input data-k="amount_yen" type="number" min="0" step="1" value="${esc(c.amount_yen)}" aria-label="金額"></td>
    <td><input data-k="hours" type="number" min="0" step="0.5" value="${esc(c.hours ?? '')}" aria-label="社内の作業時間" placeholder="時間"></td>
    <td><input data-k="spent_on" type="date" value="${esc(c.spent_on || '')}" aria-label="日付"></td>
    <td><input data-k="note" maxlength="200" value="${esc(c.note || '')}" aria-label="メモ"></td>
    <td><button type="button" class="chip" data-pcdel="${esc(c.id)}">削除</button></td></tr>`).join('')}</tbody></table><p class="note">原価の合計 <b>${man(total)}</b></p>` : '<p class="note">費用はまだない。「費用を追加」で1行ずつ入れる。</p>');
}
function readCosts() {
  return [...document.querySelectorAll('#pjCosts tr[data-pc]')].map((tr) => {
    const g = (k) => tr.querySelector(`[data-k="${k}"]`).value;
    return { id: tr.dataset.pc, category: g('category'), amount_yen: Math.max(0, +g('amount_yen') || 0), hours: g('hours') === '' ? null : Math.max(0, +g('hours')), spent_on: g('spent_on') || null, note: g('note').trim() };
  });
}
async function saveCosts() {
  for (const r of readCosts()) {
    const o = P.costs.find((x) => x.id === r.id);
    if (o && ['category', 'amount_yen', 'hours', 'spent_on', 'note'].some((k) => String(o[k] ?? '') !== String(r[k] ?? ''))) await db.cost(r);
  }
}
/* ---------- 成果の目標（v39）：計算は goal.js、画面は goal_ui.js ---------- */
const goalOf = (pid) => (P.goals || []).find((g) => g.project_id === pid) || null;
const evalOf = (p) => evaluate(goalOf(p.id), { project: p, records: P.records, obs: P.obs, plan: P.plan, surveys: P.surveys, sresp: P.sresp }, { today: today(), steps: stepsOf(p.id) });
const reportData = (p) => ({ records: P.records, obs: P.obs, plan: P.plan, surveys: P.surveys, sresp: P.sresp, goal: goalOf(p.id), steps: stepsOf(p.id), road: P.roadReady ? roadOf(p.id) : null });   // 報告書に渡す材料（判定も渡す）
const goalRow = (p, open = true) => goalCard({ p, name: surveyName(p), goal: goalOf(p.id), e: evalOf(p), tag: `<span class="tag">${esc(p.stage)}</span>${typeTag(p)}`, open });
const VORD = { unset: 0, wait: 1, stop: 2, fix: 3, go: 4 };
function goalView() {
  if (!P.goalReady) return '<div class="empty">データベースの準備がまだ。管理者が Supabase で <code>supabase/v39_project_goals.sql</code> を実行すると使えるようになる。</div>';
  const all = visible().filter((p) => (P.goalF === '納品のあと' ? p.stage === '納品完了' && (goalOf(p.id) || p.outcome_next || p.outcome_meetings != null || afterDue(p, stepsOf(p.id), today())) : RUN.includes(p.stage)));
  const rows = all.map((p) => ({ p, goal: goalOf(p.id), e: evalOf(p) })).sort((a, b) => (b.e.late.length - a.e.late.length) || (VORD[a.e.verdict.id] - VORD[b.e.verdict.id]) || a.p.client_name.localeCompare(b.p.client_name, 'ja'));
  const extra = [];
  if (P.ctx.internal() && P.cready !== false) { const c = all.filter((p) => costsOf(p.id).length); const ids = new Set(c.map((p) => p.id)); const use = summary(P.records.filter((x) => ids.has(x.project_id) && x.status === '確認済み'), P.obs.filter((o) => ids.has(o.project_id) && o.review_status === '確認済み')).ok + P.sresp.filter((x) => ids.has(x.project_id)).length;
    const cost = c.reduce((a, p) => a + metricsOf(p).cost, 0); if (cost && use) extra.push(['使える情報1件あたりの費用', `${Math.round(cost / use).toLocaleString()}円`, `費用を入れた ${c.length}件の調査・情報 ${use}件（聞き取り票は1人1件）`]); }
  return `<p class="note">企業の目標（KGI）から、答えの線、集める情報までを1本につなぐ。今の数字は記録から自動で数える。目標と線を決めるのは SandBoxConnections と日本エージェンシー、情報を集めるのは学生。</p>
    <div class="chips pyears">${['調査中', '納品のあと'].map((y) => `<button type="button" class="chip" data-goalf="${y}" aria-pressed="${P.goalF === y}">${y}</button>`).join('')}</div>
    ${rows.length ? `<div class="ctiles">${goalTiles(rows, extra)}</div>${rows.map((x) => goalRow(x.p)).join('')}
    <p class="note">「幅」は、その人数だと本当の割合がどのあたりか（95%の目安）。通りがかりの人に聞いた調査では、選び方のかたよりまでは入っていない。見立ては材料で、決めるのは人。</p>` : '<div class="empty">対象の調査はない。</div>'}`;
}
async function copyGoal(b) {
  const p = proj(b.dataset.goalcopy); try { await navigator.clipboard.writeText(goalTable(goalOf(p.id), evalOf(p))); b.textContent = 'コピーした'; } catch { b.textContent = 'コピーできなかった'; } setTimeout(() => { b.textContent = '判定の表をコピー'; }, 2000);
}
function editGoal(pid) {
  const p = proj(pid); if (!p) return;
  openGoal({ p, name: surveyName(p), type: p.survey_type || '', goal: goalOf(pid), m: measure({ project: p, records: P.records, obs: P.obs, plan: P.plan, surveys: P.surveys, sresp: P.sresp }), own: ownHighRate(P.records),
    save: async (doc) => {
      if (P.ctx.demo) { const L = (g) => JSON.stringify((g?.kpis || []).filter((k) => (k.id ? !['resp_n', 'plan_ok', 'quality', 'meet_n', 'deals', 'trade'].includes(k.id) : k.layer === 'answer')).map(({ actual, unit, ...k }) => k)); if (L(goalOf(pid)) !== L(doc)) doc.lines_set_at = new Date().toISOString(); }
      await db.shared('project_goals', 'goals', { project_id: pid }, doc); render(); } });
}
/* ---------- 月1回の共有・納品前の確認（v38） ---------- */
const mySide = () => (P.ctx.internal() ? SIDES2[0] : SIDES2[1]);
const surveyName = (p) => `${p.client_name}（${surveyLabel(p, null)}）`;
function monthRows() {
  return visible().filter((p) => RUN.includes(p.stage)).map((p) => monthRow({ p, steps: P.steps.filter((s) => s.project_id === p.id), tasks: tasksOf(p.id), records: recsOf(p.id),
    month: P.month, today: today(), note: P.mnotes.find((x) => x.project_id === p.id && x.month === P.month), checks: P.dchecks })).map((x) => ({ ...x, goal: P.goalReady && goalOf(x.p.id) ? goalLine(evalOf(x.p)) : '' })).sort(monthSort);
}
const dlvLine = (pid) => SIDES2.map((s) => { const r = rowOf(P.dchecks, pid, s); return `<span class="dlvs${sideDone(r) ? ' ok' : ''}">${esc(s)}：${esc(stateText(r))}</span>`; }).join('');
function monthView() {
  const now = today().slice(0, 7); if (!P.month || P.month > now) P.month = now;
  const rows = monthRows(); const late = rows.filter((r) => r.lateDays).length;
  const li = (t) => `<li class="${dueCls(t)}">${esc(t.title)}<small>${esc(t.side)}${t.due ? `・${md(t.due)}まで` : ''}${dueCls(t) === 'late' ? '・<b>期限切れ</b>' : ''}</small></li>`;
  return `<div class="monbar"><button type="button" class="btn" data-mon="-1" aria-label="前の月">←</button><h2>${monthLabel(P.month)}</h2><button type="button" class="btn" data-mon="1" aria-label="次の月"${P.month >= now ? ' disabled' : ''}>→</button>
    <span class="note">調査中 ${rows.length}件${late ? `・予定より遅れ <b>${late}件</b>` : ''}</span>${rows.length ? '<button type="button" class="btn" data-moncopy>会議のあとに送る文をコピー</button>' : ''}</div>
  <p class="note">日本エージェンシーと SandBoxConnections の月1回の打ち合わせで見る画面。遅れている企業から並ぶ。記録の件数だけが選んだ月のもので、進み具合と確認事項は今日の状況。${P.shareReady ? '「見つかった課題」と「決まったこと」は、書いて欄の外を押すと保存される。' : ''}</p>
  ${rows.length ? '' : '<div class="empty">調査中の企業はない。</div>'}
  ${rows.map((r) => { const pid = r.p.id; const g = progOf(pid); const m = P.riReady ? meterOf(pid) : []; const full = m.filter((x) => x.state === 'full').length;
    return `<article class="moncard" data-monpid="${esc(pid)}">
    <header><h3>${esc(surveyName(r.p))}</h3>${r.p.product_name ? `<span class="tag">${esc(r.p.product_name)}</span>` : ''}${r.p.survey_type ? `<span class="tag">${esc(typeName(r.p.survey_type))}</span>` : ''}<button type="button" class="btn sm" data-open="${esc(pid)}">くわしく</button></header>
    <div class="monnum"><div${r.lateDays ? ' class="late"' : ''}><small>進み具合</small><b>STEP${r.step}</b><span>${esc(STEP_NAME[r.step - 1])}${r.lateDays ? `<br><em>予定より${r.lateDays}日遅れ</em>` : r.end ? `<br>${md(r.end)}まで` : ''}</span></div>
      <div><small>${+P.month.slice(5)}月の記録</small><b>${r.count}件</b><span>確認済み ${r.ok}件${g.items ? `<br>全体 ${g.done}/${g.goal}件` : ''}</span></div>
      ${m.length ? `<div><small>報告書の材料</small><b>${full}/${m.length}</b><span>そろった項目${m.length - full ? `<br>${esc(m.filter((x) => x.state !== 'full').slice(0, 2).map((x) => x.it.name).join('・'))}${m.length - full > 2 ? 'ほか' : ''}がまだ` : ''}</span></div>` : ''}</div>
    ${P.goalReady ? `<div class="mongoal"><b>成果の目標</b>${r.goal ? `<span>${goalOf(pid).kgi ? `${esc(goalOf(pid).kgi)}　` : ''}${esc(r.goal)}</span>` : '<span class="na">まだ決めていない</span>'}<button type="button" class="btn sm" data-goalgo="${esc(pid)}">${r.goal ? '成果で見る' : '目標を決める'}</button></div>` : ''}
    <div class="moncols"><section><h4>${+P.month.slice(5)}月に分かったこと</h4>${r.found.length ? `<ul>${r.found.slice(0, 3).map((x) => `<li>${esc(x.findings)}<small>${md(recDay(x))}・${esc(x.kind)}</small></li>`).join('')}</ul>${r.found.length > 3 ? `<button type="button" class="linkish" data-recpid="${esc(pid)}">ほか${r.found.length - 3}件</button>` : ''}` : '<p class="note">この月の確認済みの記録はない。</p>'}</section>
      <section><h4>確認事項</h4>${r.lateTasks.length + r.nextTasks.length ? `<ul>${[...r.lateTasks, ...r.nextTasks].slice(0, 5).map(li).join('')}</ul>${r.lateTasks.length + r.nextTasks.length > 5 ? `<p class="note">ほか${r.lateTasks.length + r.nextTasks.length - 5}件</p>` : ''}` : '<p class="note">残っていない。</p>'}${r.p.next_action ? `<p><b>次にやること</b>　${esc(r.p.next_action)}${r.p.next_action_date ? `（${md(r.p.next_action_date)}）` : ''}</p>` : ''}</section></div>
    ${P.shareReady ? `<div class="moncols"><label><span class="f">見つかった課題（1行に1つ）</span><textarea data-mnote="issues" rows="3" maxlength="2000" placeholder="例：店頭価格が競合の1.5倍になる">${esc(r.issues)}</textarea></label>
      <label><span class="f">会議で決まったこと（1行に1つ）</span><textarea data-mnote="decided" rows="3" maxlength="2000" placeholder="例：小さい容量でも聞いてみる">${esc(r.decided)}</textarea></label></div>` : ''}
    <div class="monask"><label><span class="f">もう少し調べたいこと・頼むこと</span><input data-ask="title" maxlength="200" placeholder="例：日本食の店でも3店に聞く"></label><label><span class="f">担当</span><select data-ask="side">${opts(SIDES, '調査担当')}</select></label><label><span class="f">期限</span><input type="date" data-ask="due" value="${addDays(today(), 14)}"></label><button type="button" class="btn" data-askadd>確認事項に足す</button></div>
    ${P.shareReady && r.wait ? `<div class="mondlv"><b>納品前の確認</b>${dlvLine(pid)}<button type="button" class="btn sm" data-dlv="${esc(pid)}">確認する</button></div>` : ''}
    <p class="note" data-monmsg role="status"></p></article>`; }).join('')}`;
}
async function saveNote(el) {
  const card = el.closest('[data-monpid]'); const pid = card.dataset.monpid; const msg = card.querySelector('[data-monmsg]'); const month = P.month;
  const v = (k) => card.querySelector(`[data-mnote="${k}"]`).value.trim(); const doc = { issues: v('issues'), decided: v('decided') };
  if (hasContact(doc.issues) || hasContact(doc.decided)) { msg.textContent = '保存していない：メールアドレスか電話番号が入っている。消してから、もう一度欄の外を押す。'; return; }
  msg.textContent = '保存中…';
  try { await db.shared('month_notes', 'mnotes', { project_id: pid, month }, doc); msg.textContent = '保存した。'; } catch (err) { msg.textContent = '保存できなかった：' + (err.message || ''); }
}
async function addAsk(btn) {
  const card = btn.closest('[data-monpid]'); const msg = card.querySelector('[data-monmsg]'); const g = (k) => card.querySelector(`[data-ask="${k}"]`).value.trim(); const title = g('title'); const pid = card.dataset.monpid;
  if (!title) { msg.textContent = '頼むことを書いてから押す。'; return; }
  if (hasContact(title)) { msg.textContent = 'メールアドレスか電話番号が入っている。消してから、もう一度押す。'; return; }
  btn.disabled = true;
  try { await db.task({ project_id: pid, step: +String(proj(pid).stage).replace('STEP', '') || null, title, side: g('side'), owner_name: '', due: g('due') || null, status: '要確認' }); await P.saving; const keep = msg.textContent; if (/保存できなかった|保存していない/.test(keep)) { msg.textContent = `確認事項に足した：${title}　／　${keep}`; card.querySelector('[data-ask="title"]').value = ''; btn.disabled = false; return; } render(); const m2 = document.querySelector(`[data-monpid="${CSS.escape(pid)}"] [data-monmsg]`); if (m2) m2.textContent = `確認事項に足した：${title}`; }
  catch (err) { btn.disabled = false; msg.textContent = '足せなかった：' + (err.message || ''); }
}
// 納品前の確認：自分の会社の欄だけを付けられる（DB でも同じ決まり）
function openDelivery(pid) {
  const p = proj(pid); if (!p) return; const me = mySide();
  let d = $('#dDelivery'); if (!d) { d = document.createElement('dialog'); d.id = 'dDelivery'; d.className = 'wide'; d.setAttribute('aria-label', '納品前の確認'); document.body.appendChild(d); }
  const col = (side) => { const r = rowOf(P.dchecks, pid, side); const mine = side === me;
    return `<section class="dlvc"><h3>${esc(side)}<span class="dlvs${sideDone(r) ? ' ok' : ''}">${esc(stateText(r))}${r ? `（${md(recDay({ created_at: r.updated_at }))}）` : ''}</span></h3>
      ${DITEMS.map((x) => `<label class="chk"><input type="checkbox"${mine ? ` name="dlv" value="${x.id}"` : ' disabled'}${r?.items?.includes(x.id) ? ' checked' : ''}> ${esc(x.label)}</label>`).join('')}
      ${mine ? `<label><span class="f">修正依頼・連絡事項</span><textarea id="dlvNote" rows="3" maxlength="1000">${esc(r?.note || '')}</textarea></label>` : r?.note ? `<p class="sum"><b>修正依頼・連絡事項</b><br>${esc(r.note).replace(/\n/g, '<br>')}</p>` : ''}</section>`; };
  d.innerHTML = `<div class="dhead"><h2>納品前の確認</h2><button class="btn" data-dlx aria-label="閉じる">×</button></div><p><b>${esc(surveyName(p))}</b></p>
    <p class="note">企業へ納品する前に、調査報告書と営業資料を両方の会社で確認する。付けられるのは自分の会社（${esc(me)}）の欄だけ。付けたあとに資料を直したら、外して見直す。<b>両社の確認が終わったら、日本エージェンシーから企業へ納品する。</b></p>
    <div class="row dact"><button type="button" class="btn" data-dlrep>報告書を開く</button><button type="button" class="btn" data-dlsal>営業資料を開く</button></div>
    <div class="moncols">${col(me)}${col(SIDES2.find((s) => s !== me))}</div>
    <div class="row"><span class="note" id="dlvMsg" role="status"></span><button type="button" class="btn primary" data-dlsave>自分の会社の確認を保存する</button></div>`;
  d.onclick = async (e) => {
    if (e.target.closest('[data-dlx]')) { d.close(); return; }
    const mat = { records: P.records, obs: P.obs, plan: P.plan, surveys: P.surveys, sresp: P.sresp };
    if (e.target.closest('[data-dlrep]')) { d.close(); import('./report_tab.js').then((m) => m.openReportKu(P.ctx, p, reportData(p))).catch((err) => alertNote('報告書を開けなかった：' + err.message)); return; }
    if (e.target.closest('[data-dlsal]')) { d.close(); import('./sales_tab.js').then((m) => m.openSales22(P.ctx, p, mat)).catch((err) => alertNote('営業資料を開けなかった：' + err.message)); return; }
    const sv = e.target.closest('[data-dlsave]'); if (!sv) return;
    const msg = $('#dlvMsg'); const note = $('#dlvNote').value.trim(); if (hasContact(note)) { msg.textContent = 'メールアドレスか電話番号が入っている。消してから保存する。'; return; }
    sv.disabled = true; msg.textContent = '保存中…';
    try { await db.shared('delivery_checks', 'dchecks', { project_id: pid, side: me }, { items: [...d.querySelectorAll('[name="dlv"]:checked')].map((x) => x.value), note }); await P.saving; render(); openDelivery(pid); const w = waiting(P.dchecks, pid); $('#dlvMsg').textContent = `保存した。${w.length ? `まだ：${w.join('・')}` : '両方の確認がそろった。企業に出せる。'}`; }
    catch (err) { sv.disabled = false; msg.textContent = '保存できなかった：' + (err.message || ''); }
  };
  if (!d.open) d.showModal();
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
    ['見込み客', `${nCo(P.projects.filter((p) => LEAD.slice(0, 3).includes(p.stage)))}社`, `相談・見積中 ${pipe.toLocaleString()}万円`],
    ['調査中の企業', `${nCo(P.projects.filter((p) => RUN.includes(p.stage)))}社`, `契約待ち ${nCo(P.projects.filter((p) => p.stage === '契約'))}社・過去の参加企業 ${P.projects.filter((p) => p.stage === '納品完了').length}件`],
    ['受注額（税別）', `${won.toLocaleString()}万円`, '進行中＋納品完了'],
    ['確認事項', `${open.length}件`, `期限切れ ${open.filter((t) => dueCls(t) === 'late').length}件・7日以内 ${open.filter((t) => dueCls(t) === 'due7').length}件`],
  ].map(([a, b, c]) => `<div class="kpi"><span>${a}</span><b>${b}</b><span>${c}</span></div>`).join('');
  document.querySelectorAll('#viewProjects [data-pview]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.pview === P.view));
  document.querySelectorAll('#viewProjects [data-porg]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.porg === P.org));
  $('#pjDoneBox').hidden = P.view !== 'tasks'; $('#pjOrgBox').hidden = P.view === 'ov' || P.view === 'rec';
  $('#pjNudge').hidden = P.view === 'month'; $('#pjGuide').hidden = P.view !== 'steps';   // 会議で見せる画面には、社内の「今日の確認」を出さない
  // あまり使わない表示は「ほかの表示」にまとめる。その中を見ているあいだは開いたまま
  { const box = $('#pjMoreBox'); const inside = !!box.querySelector(`[data-pview="${P.view}"]`); box.hidden = !P.more && !inside; const b = $('#pjMore'); b.setAttribute('aria-expanded', !box.hidden); b.textContent = box.hidden ? 'ほかの表示 ▾' : 'ほかの表示 ▴'; }
  const cchip = document.querySelector('.pviews [data-pview="cost"]'); if (cchip) cchip.hidden = !P.ctx.internal();
  const gchip = document.querySelector('.pviews [data-pview="goal"]'); if (gchip) gchip.hidden = !P.goalReady;   // v39 の表ができるまで出さない
  // 絞り込んだ言葉に当たる企業が、いま出していない年度・段階にもあるとき、気づけるようにする
  const rest = P.q && P.view === 'steps' ? nCo(list) - nCo(yearFilter(list)) : 0;
  $('#pjElse').innerHTML = rest > 0 ? `<p class="else" role="status">「${esc(P.q)}」は、いま出していない年度・段階にも<b>${rest}社</b>ある。<button type="button" class="btn sm" data-find="${esc(P.q)}">すべての中から見る</button></p>` : '';
  const box = $('#pjList');
  const tOpen = $('#pjSteps .mkt3')?.open; $('#pjSteps').innerHTML = stepsPanel() + typesPanel(); if (tOpen) $('#pjSteps .mkt3').open = true;
  { const op = $('#pjNudge details')?.open; $('#pjNudge').innerHTML = nudge(); if (op && $('#pjNudge details')) $('#pjNudge details').open = true; }
  if (P.view === 'steps') box.innerHTML = matrixView(list);
  else if (P.view === 'map') { box.innerHTML = mapView(list); if (!P.wloaded) loadWorld().then(() => { P.wloaded = true; paintMap(visible()); }); else paintMap(list); }
  else if (P.view === 'ov') box.innerHTML = ovView();
  else if (P.view === 'rec') box.innerHTML = recView();
  else if (P.view === 'cost') box.innerHTML = costView();
  else if (P.view === 'lead') box.innerHTML = `${(() => { const t = termOf(today()); return `<p class="rdn${t.open && t.left > 30 ? '' : ' rd-late'}" id="termLine">${esc(t.text)}</p>`; })()}${P.intakeReady ? '<div class="row"><button type="button" class="btn" data-askall>申し込みの質問をコピー</button><span class="note">新しい企業に送る文。どの企業にも使える</span></div>' : ''}<div class="kanban">${LEAD.map((s) => { const c = leads.filter((p) => p.stage === s); return `<section class="col"><h3>${esc(s)}<span>${c.length}</span></h3>${c.map(leadCard).join('') || '<p class="empty">なし</p>'}</section>`; }).join('')}</div>`;
  else if (P.view === 'run') box.innerHTML = runs.length ? `<div class="cgrid">${runs.sort((a, b) => RUN.indexOf(b.stage) - RUN.indexOf(a.stage)).map(runCard).join('')}</div>` : '<div class="empty">調査中の企業はない。「見込み客」で契約に進んだら「STEP1を始める」を押す。</div>';
  else if (P.view === 'tasks') box.innerHTML = tasksTable();
  else if (P.view === 'month') box.innerHTML = monthView();
  else if (P.view === 'goal') box.innerHTML = goalView();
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
function openEditor(id, preset = {}) {
  const p = id ? proj(id) : { industry: '', client_name: '', stage: '問い合わせ', plan: '海外調査', amount_man: planPriceMan(P.menu, '海外調査'), alibaba: 'なし', sales_org: 'SandBoxConnections', country: 'タイ', fiscal_year: curFY(), ...preset };
  if (!p) return;
  P.editing = p.id || null;
  const st = p.id ? stepsOf(p.id) : [];
  const d = $('#dProject');
  d.innerHTML = `<form id="pjForm" method="dialog">
   <div class="dhead"><h2>${p.id ? `${esc(p.client_name)}<small>　${esc(surveyLabel(p, null))}</small>` : preset.client_name ? '別の年度・国の調査を足す' : '新しい見込み客'}</h2><button class="btn" value="cancel" formnovalidate aria-label="閉じる">×</button></div>
   <div class="form">
    <div class="wide"><label class="f" for="pjClient">企業名（必須）</label><input id="pjClient" required maxlength="120" list="pjCoList" autocomplete="off" value="${esc(p.client_name)}"${p.company_id || preset.client_name ? ' readonly' : ''}><datalist id="pjCoList">${allCo().map((g) => `<option value="${esc(g.name)}">`).join('')}</datalist>
     <small class="note" id="pjCoHint"></small>${p.id && p.company_id ? '<button type="button" class="chip" id="pjCoChange">別の企業に付け替える</button>' : ''}</div>
    <div><label class="f" for="pjProduct">対象の商品</label><input id="pjProduct" maxlength="120" value="${esc(p.product_name || '')}"></div>
    <div><label class="f" for="pjCountry">国</label><select id="pjCountry"><option value="">（未定）</option>${opts(COUNTRIES, p.country)}${p.country && !COUNTRIES.includes(p.country) ? `<option selected>${esc(p.country)}</option>` : ''}</select></div>
${p.id ? '' : `</div>
   <details class="pjmore"${preset.client_name ? ' open' : ''}><summary>くわしく（段階・金額・担当・次にやることなど。あとで足してもよい）</summary><div class="form">`}
    <div><label class="f" for="pjCity">都市</label><input id="pjCity" maxlength="40" value="${esc(p.city || '')}" placeholder="例：バンコク"></div>
    <div><label class="f" for="pjStage">段階</label><select id="pjStage">${opts([...LEAD, ...RUN, ...END], p.stage)}</select></div>
    <div><label class="f" for="pjPlan">プラン</label><select id="pjPlan">${PLAN_NAMES.map((k) => `<option value="${esc(k)}"${k === p.plan ? ' selected' : ''}>${esc(planLabel(P.menu, k))}</option>`).join('')}</select></div>
    <div><label class="f" for="pjAmount">金額（万円・税別）</label><input id="pjAmount" type="number" min="0" step="1" value="${p.amount_man ?? ''}"><small class="note" id="pjAmtHint"></small></div>
    <div><label class="f" for="pjAli">アリババ掲載</label><select id="pjAli">${opts(ALIBABA, p.alibaba)}</select></div>
    <div><label class="f" for="pjOrg">営業の窓口</label><select id="pjOrg">${opts(ORGS, p.sales_org)}</select></div>
    ${personField('pjSales', '営業担当', p.sales_owner)}
    ${personField('pjResearch', '調査担当', p.research_owner)}
    <div><label class="f" for="pjRef">紹介元</label><input id="pjRef" maxlength="80" value="${esc(p.referral || '')}"></div>
    <div><label class="f" for="pjContact">先方の担当者（役職・氏名）</label><input id="pjContact" maxlength="80" value="${esc(p.contact_person || '')}"></div>
    <div class="wide"><label class="f" for="pjNext">次にやること</label><input id="pjNext" maxlength="200" value="${esc(p.next_action || '')}"></div>
    <div><label class="f" for="pjNextDate">その期限</label><input id="pjNextDate" type="date" value="${esc(p.next_action_date || '')}"></div>
    <div><label class="f" for="pjStart">STEP1の開始日</label><input id="pjStart" type="date" value="${esc(p.start_date || '')}"></div>
    ${typeField(p)}
    <div class="wide"><label class="f" for="pjHyp">決定した仮説（STEP2）</label><textarea id="pjHyp" rows="2" maxlength="400">${esc(p.hypothesis || '')}</textarea></div>
    <div><label class="f" for="pjInd">業界</label><select id="pjInd"><option value="">（未分類）</option>${opts(INDUSTRIES, p.industry)}${p.industry && !INDUSTRIES.includes(p.industry) ? `<option selected>${esc(p.industry)}</option>` : ''}</select></div>
    <div><label class="f" for="pjFy">年度</label><input id="pjFy" type="number" min="2015" max="2100" value="${esc(p.fiscal_year ?? '')}"></div>
    <div class="wide"><label class="f" for="pjProg">プログラム・事業</label><input id="pjProg" maxlength="200" value="${esc(p.program || '')}" placeholder="例：2025年度 2×2インターンシップ"></div>
    <div class="wide"><label class="f" for="pjReport">報告書・資料のリンク</label><input id="pjReport" type="url" value="${esc(p.report_url || '')}" placeholder="https://drive.google.com/..."></div>
    <div class="wide"><label class="f" for="pjSum">調査の内容・成果の要約</label><textarea id="pjSum" rows="3" maxlength="2000">${esc(p.summary || '')}</textarea></div>
    <div class="wide"><label class="f" for="pjNote">メモ</label><textarea id="pjNote" rows="3" maxlength="2000">${esc(p.note || '')}</textarea></div>
   </div>${p.id ? '' : '</details>'}
   ${p.id ? `
   <h3 class="dsec">調査の日程（STEP1〜5）</h3>
   <div class="row"><button type="button" class="chip" id="pjStdSteps">開始日から標準の日程で埋める</button><span class="note">サンプルの報告書と同じ長さ（20・11・45・31・30日）</span></div>
   <table class="stack psteps"><thead><tr><th>STEP</th><th>開始</th><th>終了</th><th>報告日</th><th>状況</th></tr></thead><tbody>${st.map((s) => `<tr data-step="${s.step}">
     <td><span class="sb s${s.step} done">${s.step}</span> ${STEP_NAME[s.step - 1]}</td>
     <td><input type="date" data-k="start_date" value="${esc(s.start_date || '')}" aria-label="STEP${s.step}の開始"></td>
     <td><input type="date" data-k="end_date" value="${esc(s.end_date || '')}" aria-label="STEP${s.step}の終了"></td>
     <td><input type="date" data-k="report_date" value="${esc(s.report_date || '')}" aria-label="STEP${s.step}の報告日"></td>
     <td><select data-k="status" aria-label="STEP${s.step}の状況">${opts(STEP_ST, s.status)}</select></td></tr>`).join('')}</tbody></table>
   <h3 class="dsec" id="pjCostSec">コストと成果</h3>
   <div class="form">
    <div><label class="f" for="pjTravel">現地での調査日数</label><input id="pjTravel" type="number" min="0" max="999" value="${esc(p.travel_days ?? '')}"></div>
    <div><label class="f" for="pjBench">外部の調査会社に頼んだ場合の目安（万円）</label><input id="pjBench" type="number" min="0" step="1" value="${esc(p.benchmark_man ?? '')}"></div>
    <div><label class="f" for="pjNextO">その後の展開</label><select id="pjNextO">${NEXTS.map((v) => `<option value="${esc(v)}"${v === (p.outcome_next || '') ? ' selected' : ''}>${v || '（未定）'}</option>`).join('')}</select></div>
    <div><label class="f" for="pjMeet">調査後の商談件数</label><input id="pjMeet" type="number" min="0" max="9999" value="${esc(p.outcome_meetings ?? '')}"></div>
    <div><label class="f" for="pjSamp">見本を送った件数</label><input id="pjSamp" type="number" min="0" max="9999" value="${esc(p.outcome_samples ?? '')}"></div>
    <div><label class="f" for="pjQuot">見積もりを頼まれた件数</label><input id="pjQuot" type="number" min="0" max="9999" value="${esc(p.outcome_quotes ?? '')}"></div>
    <div><label class="f" for="pjDeal">成約の件数</label><input id="pjDeal" type="number" min="0" max="9999" value="${esc(p.outcome_deals ?? '')}"></div>
    <div><label class="f" for="pjTrade">調査後の取引額（万円）</label><input id="pjTrade" type="number" min="0" step="1" value="${esc(p.outcome_trade_man ?? '')}"></div>
    <div><label class="f" for="pjCite">実績として書いてよいか（企業の了解）</label><select id="pjCite">${[['', '（まだ聞いていない）'], ['社名も', '社名も書いてよい'], ['数字だけ', '数字だけならよい'], ['出さない', '出さない']].map(([v, t]) => `<option value="${v}"${v === (p.cite || '') ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="wide"><label class="f" for="pjOutNote">成果のメモ</label><input id="pjOutNote" maxlength="400" value="${esc(p.outcome_note || '')}" placeholder="例：展示会でディストリビューター2社と商談"></div>
   </div>
   ${P.ctx.internal() ? `<h4 class="dsub">費用の明細（SandBoxConnectionsだけが見る）</h4>
   <div class="row"><button type="button" class="chip" id="pjCostAdd">費用を追加</button><span class="note">学生への謝礼、現地の交通費、社内の人件費など。人件費は時間も入れておくと、作業時間の合計が分かる。</span></div>
   <div id="pjCosts"></div>` : ''}
   <h3 class="dsec" id="pjPlanSec">調査計画（STEP2）</h3>
   <p class="note">決定した仮説を確かめるために、何を・誰に・何件調べるか。学生には、「調査の記録」の画面の「学生に出す」で、課題として届く。</p>
   <div class="row"><button type="button" class="chip" id="pjStdPlan">標準の計画を入れる</button><button type="button" class="chip" id="pjPlanAdd">行を追加</button><span class="note">件数は目安。企業様と決めて直す。</span></div>
   <div id="pjRPlan"></div>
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
  if (p.id) { paintTasks(p.id); paintPlan(p.id); if (P.ctx.internal()) paintCosts(p.id); }
  wirePlanPrice(); wireCompany(p); wireType(p.id);
  d.showModal();
}
function wireType(pid) {
  const box = $('#pjTypeBox'); if (!box) return;
  paintType(pid); box.onchange = () => paintType(pid);
  box.onclick = async (e) => {
    const u = e.target.closest('[data-tyuse]'); if (u) { $('#pjType').value = u.dataset.tyuse; paintType(pid); return; }
    if (e.target.closest('[data-tytask]')) {
      const st = stepsOf(pid); const msg = $('#pjMsg');
      try {
        for (const k of suggest(readGate()).before) { const x = GATE_TASKS[k]; if (!tasksOf(pid).some((y) => y.title === x.title)) await db.task({ project_id: pid, step: x.step, title: x.title, side: x.side, due: [addDays(st[0].start_date || today(), 7), addDays(today(), 7)].sort()[1], status: '要確認', owner_name: '' }); }
        paintTasks(pid); paintType(pid); render(); msg.textContent = '確認事項に入れた。';
      } catch (err) { msg.textContent = '入れられなかった：' + err.message; }
    }
  };
}
// 企業名の欄：登録済みの企業を選ぶか、無いときだけ新しく作る。打っているあいだ、どちらになるかを下に出す
// 調査がまだ1件も無い企業（「関連企業・商品」にだけある企業）も候補に入れる
const allCo = () => { const gs = groupByCompany(P.projects, P.companies); const have = new Set(gs.map((g) => g.key)); return [...gs, ...P.companies.filter((c) => c.name && !have.has(c.id)).map((c) => ({ key: c.id, id: c.id, name: c.name, surveys: [] }))]; };
const findCo = (name) => { const n = norm(name); return n ? allCo().find((g) => norm(g.name) === n || g.surveys.some((x) => norm(x.client_name) === n)) || null : null; };
const likeCo = (name) => { const n = norm(name); return n.length < 2 ? [] : allCo().filter((g) => { const m = norm(g.name); return m !== n && m.length > 1 && (m.includes(n) || n.includes(m)); }).slice(0, 3); };
function wireCompany(p) {
  const inp = $('#pjClient'), hint = $('#pjCoHint'), chg = $('#pjCoChange'); delete inp.dataset.sure;
  const show = () => {
    if (inp.readOnly) { hint.textContent = p.id ? '企業名そのものを直すときは「関連企業・商品」の画面で直す。' : ''; return; }
    const g = findCo(inp.value); const sv = g ? g.surveys.filter((x) => x.id !== p.id) : [];
    hint.textContent = !inp.value.trim() ? '登録済みの企業は、打ち始めると候補に出る。' : g ? `登録済みの企業${sv.length ? `（${sv.map((x) => surveyLabel(x, null)).join('／')}）` : ''}` : `新しい企業として登録する${likeCo(inp.value).length ? `。似た名前の企業：${likeCo(inp.value).map((x) => x.name).join('、')}` : ''}`;
  };
  inp.oninput = () => { delete inp.dataset.sure; show(); }; show();
  if (chg) chg.onclick = () => { inp.readOnly = false; inp.focus(); inp.select(); chg.hidden = true; show(); };
}
// 保存の前に：企業を決める（戻り値 null は「もう一度確かめてほしい」）
async function companyForSave(doc, old, msg) {
  if (old && old.client_name === doc.client_name) return {};                  // 企業は変えていない
  const inp = $('#pjClient'); const g = findCo(doc.client_name);
  const sure = (key, text) => { if (inp.dataset.sure === key) return true; inp.dataset.sure = key; msg.textContent = text; return false; };
  if (!g) {
    if (old && !old.company_id) return {};                                       // まだ企業の表につないでいない行は、名前だけ直す
    const like = likeCo(doc.client_name);
    if (like.length && !sure('like', `似た名前の企業がある：${like.map((x) => x.name).join('、')}。同じ企業なら、上の欄で選びなおす。違う企業なら、もう一度「保存する」を押す。`)) return null;
    const c = await db.company(doc.client_name); return { company_id: c.id, client_name: c.name };
  }
  const twin = g.surveys.find((x) => x.id !== old?.id && x.fiscal_year === doc.fiscal_year && (x.country || '') === (doc.country || ''));
  if (twin && !sure(`twin:${twin.id}`, `${g.name}には、${surveyLabel(twin, null)}の調査がもうある。商品が違うなど、分けるときだけ、もう一度「保存する」を押す。`)) return null;
  const id = g.id || P.companies.find((c) => (c.name_norm || norm(c.name)) === norm(g.name))?.id || (await db.company(g.name)).id;
  return { company_id: id, client_name: g.name };
}
// プランを変えたら、メニュー表の値段を金額に入れる（金額が空か、前のプランの値段のままのときだけ。値引きなどで直した金額は変えない）
function wirePlanPrice() {
  const sel = $('#pjPlan'), amt = $('#pjAmount'), hint = $('#pjAmtHint'); if (!sel || !amt) return;
  let prev = sel.value;
  const show = () => { const v = planPriceMan(P.menu, sel.value); hint.textContent = v == null ? 'メニュー表：見積もり' : `メニュー表：${v}万円（税別）${amt.value !== '' && Number(amt.value) !== v ? '・この企業は別の金額' : ''}`; };
  sel.onchange = () => { const before = planPriceMan(P.menu, prev); const v = planPriceMan(P.menu, sel.value); if (amt.value === '' || Number(amt.value) === before) amt.value = v ?? ''; prev = sel.value; show(); };
  amt.oninput = show; show();
}
function paintPlan(pid) {
  const box = $('#pjRPlan'); if (!box) return;
  if (!P.rready) { box.innerHTML = '<p class="note">データベースの準備がまだ（<code>supabase/v8_research.sql</code>）。</p>'; return; }
  const items = planOf(pid);
  box.innerHTML = dupNote(pid) + (items.length ? `<table class="stack pplan"><thead><tr><th>STEP</th><th>種類</th><th>相手</th><th>調べること・確かめること</th><th>目標</th><th>実績</th><th></th></tr></thead><tbody>${items.map((r) => `<tr data-pi="${esc(r.id)}">
    <td><select data-k="step" aria-label="STEP"><option value="">—</option>${[1, 2, 3, 4, 5].map((n) => `<option${n === r.step ? ' selected' : ''}>${n}</option>`).join('')}</select></td>
    <td><select data-k="kind" aria-label="種類">${opts(RKINDS, r.kind)}</select></td>
    <td><select data-k="target" aria-label="相手"><option value="">—</option>${opts(RTARGETS, r.target)}</select></td>
    <td><input data-k="topic" maxlength="200" value="${esc(r.topic)}" aria-label="調べること"></td>
    <td><input data-k="goal" type="number" min="0" max="999" value="${esc(r.goal)}" aria-label="目標件数"></td>
    <td>${doneOf(r)}</td>
    <td><button type="button" class="chip" data-pidel="${esc(r.id)}">削除</button></td></tr>`).join('')}</tbody></table>` : '<p class="note">まだない。「標準の計画を入れる」で雛形を入れて直すと早い。</p>');
}
function readPlan() {
  return [...document.querySelectorAll('#pjRPlan tr[data-pi]')].map((tr) => {
    const g = (k) => tr.querySelector(`[data-k="${k}"]`).value;
    return { id: tr.dataset.pi, step: g('step') ? +g('step') : null, kind: g('kind'), target: g('target'), topic: g('topic').trim(), goal: Math.max(0, +g('goal') || 0) };
  });
}
async function savePlan() {
  for (const r of readPlan()) {
    const o = P.plan.find((x) => x.id === r.id);
    if (o && ['step', 'kind', 'target', 'topic', 'goal'].some((k) => (o[k] ?? null) !== (r[k] ?? null))) await db.planItem(r);
  }
}

/* ---------- 調査の記録（ダイアログ） ---------- */
// 重なっている課題（plan_merge.js）。運営だけ。まとまりの数と、開くボタン
const dupOf = (pid) => (P.ctx.internal() && P.mergeReady ? overlapGroups(planOf(pid)) : []);
const mergeCtx = (after) => ({
  name: (pid) => { const p = proj(pid) || {}; return `${p.client_name || ''}（${surveyLabel(p, null)}）`; }, items: planOf, done: doneOf,
  assigns: (x) => P.assigns.filter((a) => a.plan_item_id === x.id && a.status !== '取り下げ').length, merges: (pid) => P.merges.filter((m) => m.project_id === pid),
  merge: (k, d, g) => db.mergePlan(k, d, g), undo: (id) => db.undoMerge(id), close: () => { after?.(); render(); },
});
const dupNote = (pid) => { const n = dupOf(pid).length; const m = P.mergeReady && P.merges.some((x) => x.project_id === pid); return n ? `<div class="dupnote"><span>同じことを調べる課題が重なっている（${n}組）。目標の件数が二重になっている。</span><button type="button" class="btn sm" data-dup="${esc(pid)}">重なりをまとめる</button></div>` : m && P.ctx.internal() ? `<p class="note"><button type="button" class="linkish" data-dup="${esc(pid)}">まとめた課題を見る・戻す</button></p>` : ''; };
// 値札の写真を、記録と同じ形の行にする（id の頭に印を付けて見分ける。写真そのものは「学生」タブで見る）
const OBS = 'photo:';
const obsRow = (o) => ({ id: OBS + o.id, _obs: true, project_id: o.project_id, kind: '店頭調査', target: '', status: o.review_status || '未確認', city: o.city, place: o.store, recorded_on: new Date(Date.parse(o.captured_at || o.created_at) + 9 * 3600e3).toISOString().slice(0, 10),
  findings: `${o.product_name || '（商品名がまだ無い）'}${o.brand ? `・${o.brand}` : ''}　${o.price != null ? `${Number(o.price).toLocaleString()} ${o.currency || ''}` : '価格がまだ入っていない'}` });
// まとめて課題を付ける（bulk_plan.js）に渡すもの。進行中の調査を先に、件数が多い順
const bulkCtx = () => ({
  projects: () => P.projects.map((p) => ({ id: p.id, run: RUN.includes(p.stage), co: p.client_name, label: surveyLabel(p, null), rows: [...recsOf(p.id).filter(noItem), ...obsOf(p.id).filter(noItemObs).map(obsRow)] })).filter((x) => x.rows.length)
    .map((x, _, all) => ({ ...x, name: all.filter((y) => y.co === x.co).length > 1 ? `${x.co}（${x.label}）` : x.co })).sort((a, b) => b.run - a.run || b.rows.length - a.rows.length),   // 年度と国は、同じ企業の調査が2つ以上並ぶときだけ添える
  items: planOf, done: doneOf, close: () => render(),
  // 記録と写真は表が別なので、分けて保存する
  tag: async (ids, to, from) => {
    const ph = ids.filter((id) => id.startsWith(OBS)), rec = ids.filter((id) => !id.startsWith(OBS));
    const a = rec.length ? await db.tagPlan(rec, to, from) : [];
    try { return [...a, ...(ph.length ? (await db.tagPlan(ph.map((id) => id.slice(OBS.length)), to, from, 'field_observations', 'obs')).map((id) => OBS + id) : [])]; } catch (err) { err.done = a; throw err; }
  }, dup: dupNote, merge: (pid, after) => openMerge(mergeCtx(after), pid),
  meta: (r) => [r.recorded_on ? md(r.recorded_on) : '', r._obs ? '値札の写真' : r.kind, r.target, [r.city, r.place].filter(Boolean).join('・'), r.respondent, r.status].filter(Boolean).join('｜'),
});
// 続けて確認する：確認待ちの記録を1件ずつ全文で見て、課題を付け、確認済みか差し戻しにする
// 使える記録から先に出す（早く実績になる順）。おすすめの課題は文から推したもので、決めるのは人
function openReview(pid) {
  const rank = { ok: 0, near: 1, ng: 2 }; const al = alertsNow(); const ord = (r) => rank[quality(r).state] + (al.has(r.id) ? 3 : 0);   // 印の無いものから先に
  const ids = P.records.filter((r) => (!pid || r.project_id === pid) && r.status === '未確認').sort((a, b) => ord(a) - ord(b) || (a.recorded_on || '').localeCompare(b.recorded_on || '')).map((r) => r.id);
  if (!ids.length) return;
  P.rv = { ids, i: 0, ok: 0, back: 0 };
  let d = $('#dReview');
  if (!d) {
    d = document.createElement('dialog'); d.id = 'dReview'; d.className = 'wide'; d.setAttribute('aria-label', '続けて確認する'); document.body.appendChild(d);
    d.addEventListener('close', () => render());
    d.addEventListener('click', async (e) => {
      if (e.target.closest('[data-rvx]')) { d.close(); return; }
      if (e.target.closest('[data-rvskip]')) { P.rv.i++; paintReview(); return; }
      const full = e.target.closest('[data-rvfull]'); if (full) { d.close(); openRecord(full.dataset.rvfull); return; }
      if (e.target.closest('[data-rvback]')) { const b = $('#rvBackBox'); b.hidden = false; $('#rvNote').focus(); return; }
      const b = e.target.closest('[data-rvsave]'); if (!b) return;
      const r = P.records.find((x) => x.id === P.rv.ids[P.rv.i]); const to = b.dataset.rvsave; const note = $('#rvNote').value.trim(); const msg = $('#rvMsg');
      if (to === '差し戻し' && !note) { msg.textContent = '修正が必要な点を入力する。'; $('#rvNote').focus(); return; }
      d.querySelectorAll('button').forEach((x) => { x.disabled = true; });
      try {
        await db.record({ id: r.id, status: to, ...($('#rvPlan') ? { plan_item_id: $('#rvPlan').value || null } : {}), ...(to === '差し戻し' ? { review_note: note } : {}), reviewed_by: P.ctx.email() || '', reviewed_at: new Date().toISOString() });
        P.rv[to === '差し戻し' ? 'back' : 'ok']++; P.rv.i++; paintReview();
      } catch (err) { d.querySelectorAll('button').forEach((x) => { x.disabled = false; }); msg.textContent = '保存できなかった：' + (err.message || ''); }
    });
  }
  paintReview(); d.showModal();
}
function paintReview() {
  const d = $('#dReview'); const { ids, i, ok, back } = P.rv; const head = (t) => `<div class="dhead"><h2>${t}</h2><button type="button" class="btn" data-rvx aria-label="閉じる">×</button></div>`;
  if (i >= ids.length) {
    const left = P.records.filter((r) => ids.includes(r.id) && r.status === '未確認').length;
    d.innerHTML = `${head('確認が終わった')}<p>確認済み <b>${ok}件</b>・再提出 <b>${back}件</b>${left ? `・あとで見る <b>${left}件</b>` : ''}</p><div class="row dfoot"><button type="button" class="btn primary" data-rvx>一覧に戻る</button></div>`; return;
  }
  const r = P.records.find((x) => x.id === ids[i]); const p = proj(r.project_id) || {}; const q = quality(r); const al = alertsNow().get(r.id) || null; const good = q.usable && !al; const items = planOf(r.project_id); const sug = r.plan_item_id ? null : suggestPlan(r, items); const cur = r.plan_item_id || sug?.id || '';
  const opt = (x) => `<option value="${esc(x.id)}"${x.id === cur ? ' selected' : ''}>${esc(x.kind)}${x.target ? `・${esc(x.target)}` : ''}：${esc(x.topic)}（${doneOf(x)}/${x.goal}）</option>`;
  d.innerHTML = `${head(`続けて確認する <small>${i + 1}／${ids.length}件</small>`)}
    <p class="rvmeta"><b>${esc(p.client_name || '')}</b> ${esc([surveyLabel(p, null), r.kind, r.target, r.recorded_on ? md(r.recorded_on) : '', [r.city, r.place].filter(Boolean).join('・'), r.respondent].filter(Boolean).join('｜'))}</p>
    ${r.product ? `<p><b>${esc(r.product)}</b>${r.price != null ? ` ${esc(r.price)} ${esc(r.currency)}` : ''}</p>` : ''}
    <div class="rvtext">${esc(r.findings || '（分かったことが空）')}</div>
    ${r.quotes ? `<div class="rvtext q"><b>発言</b>${esc(r.quotes)}</div>` : ''}${r.kind === '打ち合わせ' && meetingSummary(r) ? `<p class="mtg">${esc(meetingSummary(r))}</p>` : ''}
    <ul class="rvq q-${q.state}"><li><b>${STATE_TEXT[q.state]}</b></li>${q.items.map((x) => `<li>${x.ok ? '✓' : '○'} ${esc(x.label)}${x.ok ? '' : `<small>${esc(x.how)}</small>`}</li>`).join('')}</ul>
    ${al ? `<div class="rval"><b>要確認</b><ul>${al.map((x) => `<li>${esc(x.label)}<small>${esc(x.how)}</small></li>`).join('')}</ul></div>` : ''}
    ${items.length ? `<label class="f" for="rvPlan">どの課題の記録か${sug ? '（おすすめを選んである。違えば選び直す）' : ''}</label><select id="rvPlan"><option value="">（課題なし：計画の実績には入らない）</option>${items.map(opt).join('')}</select>` : '<p class="note">この調査には計画がまだない。計画を立てると、課題を付けられる。</p>'}
    <div id="rvBackBox" hidden><label class="f" for="rvNote">修正が必要な点（学生に表示される）</label><textarea id="rvNote" rows="4" maxlength="1000">${esc(r.review_note || [backNote(q), fixNote(al)].filter(Boolean).join('\n'))}</textarea><div class="row"><button type="button" class="btn primary" data-rvsave="差し戻し">この内容で再提出を依頼する</button></div></div>
    <p class="note" id="rvMsg" role="status"></p>
    <div class="row dfoot rvfoot"><button type="button" class="btn${good ? ' primary' : ''}" data-rvsave="確認済み">確認済みにして次へ</button><button type="button" class="btn${good ? '' : ' primary'}" data-rvback>再提出を依頼する</button><button type="button" class="btn ghost" data-rvskip>あとで見る</button><button type="button" class="linkish" data-rvfull="${esc(r.id)}">くわしく直す</button></div>`;
  d.scrollTop = 0;
}
function openRecord(id, pid, preset = {}) {
  const r = id ? P.records.find((x) => x.id === id) : { project_id: pid || '', kind: 'インタビュー', target: '消費者', recorded_on: today(), status: '未確認', source: '手入力', currency: '', ...preset };
  if (!r) return;
  const p0 = proj(r.project_id);
  if (!id && p0) { r.country = r.country || p0.country || ''; r.city = r.city || p0.city || ''; }
  const cands = P.projects.filter((p) => RUN.includes(p.stage) || p.id === r.project_id).sort((a, b) => a.client_name.localeCompare(b.client_name, 'ja'));
  const planOpts = (ppid, cur) => `<option value="">（計画の項目なし）</option>${planOf(ppid).map((x) => `<option value="${esc(x.id)}"${x.id === cur ? ' selected' : ''}>STEP${x.step || '—'} ${esc(x.kind)}${x.target ? '・' + esc(x.target) : ''}：${esc(x.topic)}</option>`).join('')}`;
  let d = $('#dRecord');
  if (!d) { d = document.createElement('dialog'); d.id = 'dRecord'; d.className = 'wide'; d.setAttribute('aria-label', '調査の記録'); document.body.appendChild(d); }
  d.innerHTML = `<form id="rcForm" method="dialog">
   <div class="dhead"><h2>${id ? '調査の記録' : '調査の記録を追加'}</h2><button class="btn" value="cancel" formnovalidate aria-label="閉じる">×</button></div>
   <p class="note warn">取材相手・学生の<b>氏名、電話番号、メールアドレスは書かない</b>。相手は「30代女性・会社員」「輸入業者の購買担当」のように属性で書く。</p>
   ${r.source === 'PASSAGE' || r.source === '調査アプリ' ? `<p class="note">${esc(r.source)}から入った学生の記録。内容の修正は学生に再提出を依頼する。録音・写真・位置は「学生」タブ（運営だけ）で見る。</p>` : ''}
   <div class="form">
    <div class="wide"><label class="f" for="rcPidCo">参加企業（必須・年度と国は右で選ぶ）</label>${pickerHtml({ id: 'rcPid', projects: cands, companies: P.companies, value: r.project_id, required: true })}</div>
    <div class="wide"><label class="f" for="rcPlan">調査計画のどの項目か</label><select id="rcPlan">${planOpts(r.project_id, r.plan_item_id)}</select></div>
    <div><label class="f" for="rcKind">種類</label><select id="rcKind">${opts(RKINDS, r.kind)}</select></div>
    <div data-show="インタビュー 店頭調査 打ち合わせ"><label class="f" for="rcTarget">相手</label><select id="rcTarget"><option value="">—</option>${opts(RTARGETS, r.target)}</select></div>
    <div><label class="f" for="rcDate">日付</label><input id="rcDate" type="date" value="${esc(r.recorded_on || '')}"></div>
    <div><label class="f" for="rcCountry">国</label><input id="rcCountry" maxlength="40" value="${esc(r.country || '')}"${r.id ? '' : ` data-auto="${esc(r.country || '')}"`}></div>
    <div><label class="f" for="rcCity">都市</label><input id="rcCity" maxlength="40" value="${esc(r.city || '')}"${r.id ? '' : ` data-auto="${esc(r.city || '')}"`}></div>
    <div data-show="インタビュー 店頭調査 打ち合わせ"><label class="f" for="rcPlace">店舗・機関・会場の名前</label><input id="rcPlace" maxlength="120" value="${esc(r.place || '')}" placeholder="例：Tops スクンビット店"></div>
    <div class="wide" data-show="インタビュー"><label class="f" for="rcResp">相手の属性</label><input id="rcResp" maxlength="120" value="${esc(r.respondent || '')}" placeholder="例：30代女性・会社員・週3回自炊"></div>
    <div data-show="店頭調査"><label class="f" for="rcProduct">商品・ブランド</label><input id="rcProduct" maxlength="120" value="${esc(r.product || '')}"></div>
    <div data-show="店頭調査"><label class="f" for="rcPrice">価格</label><input id="rcPrice" type="number" min="0" step="0.01" value="${esc(r.price ?? '')}"></div>
    <div data-show="店頭調査"><label class="f" for="rcCur">通貨</label><select id="rcCur">${opts(['', 'THB', 'VND', 'INR', 'JPY', 'USD'], r.currency || '')}</select></div>
    <div class="wide"><label class="f" for="rcFind">分かったこと（必須）</label><textarea id="rcFind" rows="5" maxlength="4000" placeholder="事実と数字を先に。推測は「〜と考えられる」と分けて書く。">${esc(r.findings || '')}</textarea></div>
    ${meetingForm(r)}
    <div class="wide" data-show="インタビュー 打ち合わせ"><label class="f" for="rcQuote">印象に残った発言（原文のまま）</label><textarea id="rcQuote" rows="2" maxlength="1000">${esc(r.quotes || '')}</textarea></div>
    <div><label class="f" for="rcDeck">営業資料のどこに使うか</label><select id="rcDeck"><option value="">—</option>${opts(DECK, r.deck_section)}</select></div>
    ${P.riReady ? `<div><label class="f" for="rcItem">報告書のどの項目か</label><select id="rcItem"><option value="">（推定にまかせる${r.id && itemOf(r) && !r.report_item_id ? '：' + esc((P.ritems.find((x) => x.id === itemOf(r)) || {}).name || '') : ''}）</option>${activeItems().map((x) => `<option value="${esc(x.id)}"${x.id === r.report_item_id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>` : ''}
    <div><label class="f" for="rcPhoto">写真のリンク</label><input id="rcPhoto" type="url" value="${esc(r.photo_url || '')}" placeholder="https://"></div>
    <div data-show="インタビュー"><label class="f" for="rcAudio">録音のリンク</label><input id="rcAudio" type="url" value="${esc(r.audio_url || '')}" placeholder="https://"></div>
   </div>
   <h3 class="dsec">確認</h3>
   <div class="form">
    <div><label class="f" for="rcSt">確認の状況</label><select id="rcSt">${opts(REC_ST, r.status)}</select></div>
    <div class="wide"><label class="f" for="rcNote">再提出を依頼する理由・修正が必要な点</label><textarea id="rcNote" rows="2" maxlength="1000">${esc(r.review_note || '')}</textarea></div>
    ${r.reviewed_by ? `<p class="note wide">最後に確認：${esc(r.reviewed_by)}${r.reviewed_at ? `（${md(r.reviewed_at.slice(0, 10))}）` : ''}</p>` : ''}
   </div>
   <p class="note" id="rcMsg" role="status"></p>
   <div class="row dfoot"><button class="btn primary" value="save">保存する</button>${id ? '<button type="button" class="btn ghost" id="rcDel">この記録を削除</button>' : ''}</div>
  </form>`;
  d.dataset.rid = id || '';
  kindShow2(d);
  if (!d.dataset.wired) {
    d.dataset.wired = '1';
    d.addEventListener('change', (e) => {
      if (e.target.id === 'rcKind') kindShow2(d);
      if (e.target.id === 'rcPid') { const pp = proj(e.target.value); $('#rcPlan').innerHTML = planOpts(e.target.value, ''); if (pp) for (const [el, nv] of [[$('#rcCountry'), pp.country || ''], [$('#rcCity'), pp.city || '']]) if (!el.value || el.value === el.dataset.auto) { el.value = nv; el.dataset.auto = nv; } }   // 自動で入れた国・都市は、調査を選び直したら入れ替える（手で直した値は残す）
      if (e.target.id === 'rcPlan') { const it = P.plan.find((x) => x.id === e.target.value); if (it) { $('#rcKind').value = it.kind; $('#rcTarget').value = it.target || ''; kindShow2(d); } }
    });
    d.addEventListener('submit', (e) => { if (e.submitter?.value === 'save') saveRecord(e); });
    d.addEventListener('click', async (e) => {
      if (e.target.id !== 'rcDel') return;
      const b = e.target; if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'もう一度押すと削除（元に戻せない）'; return; }
      try { await db.delRow('research_records', 'records', d.dataset.rid); d.close(); render(); } catch (err) { $('#rcMsg').textContent = '削除できなかった：' + err.message; }
    });
  }
  d.showModal();
  if (preset.status === '差し戻し') $('#rcNote').focus();
}
// 打ち合わせ（v33・No.251）の欄：売り場・相手の役職・取り扱いたい度合い・条件・次の一歩・同意
function meetingForm(r) {
  const c = r.conditions || {}; const n = r.next_step || {}; const k = r.consent || {};
  return `<div class="wide" data-show="打ち合わせ"><div class="form meetf">
      <div><label class="f" for="mtVen">売り場の種類</label><select id="mtVen"><option value="">—</option>${opts(VENUES, r.venue_type || '')}</select></div>
      <div><label class="f" for="mtRole">相手の役職（氏名は書かない）</label><input id="mtRole" maxlength="60" value="${esc(r.counterpart_role || '')}" placeholder="例：仕入れの担当"></div>
      <div><label class="f" for="mtInt">取り扱いたい度合い</label><select id="mtInt"><option value="">—</option>${opts(INTEREST, r.interest || '')}</select></div>
      ${COND.map(([key, lb]) => `<div><label class="f" for="mtC_${key}">条件：${lb}</label><input id="mtC_${key}" maxlength="200" value="${esc(c[key] || '')}"></div>`).join('')}
      ${NEXT.map(([key, lb]) => `<div><label class="f" for="mtN_${key}">次の一歩：${lb}</label><input id="mtN_${key}" ${key === 'due' ? 'type="date"' : `maxlength="${key === 'who' ? 40 : 200}"`} value="${esc(n[key] || '')}"></div>`).join('')}
      <div class="wide"><span class="f">相手に確かめたこと</span><div class="chips">${CONSENT.map(([key, lb]) => `<label class="chk"><input type="checkbox" id="mtS_${key}"${k[key] ? ' checked' : ''}> ${lb}</label>`).join('')}</div></div>
    </div></div>`;
}
function readMeetingForm() {
  const val = (id) => $('#' + id)?.value ?? '';
  return { venue_type: val('mtVen'), counterpart_role: val('mtRole').trim(), interest: val('mtInt'),
    conditions: Object.fromEntries(COND.map(([key]) => [key, val('mtC_' + key)])), next_step: Object.fromEntries(NEXT.map(([key]) => [key, val('mtN_' + key)])),
    consent: Object.fromEntries(CONSENT.map(([key]) => [key, !!$('#mtS_' + key)?.checked])) };
}
function kindShow2(d) { const k = $('#rcKind').value; d.querySelectorAll('[data-show]').forEach((el) => { el.hidden = !el.dataset.show.split(' ').includes(k); }); }
const asLines = (pid, itemId) => asList(P.asReady ? assignsOfItem(pid, itemId) : []);
const assignsOfPlan = (planId) => P.assigns.filter((a) => a.plan_item_id === planId && a.status !== '取り下げ');
function asList(a) {
  if (!a.length) return '';
  return `<ul class="aslist">${a.slice(0, 4).map((x) => `<li class="${asLate(x) ? 'late' : ''}"><b>${esc(studName(x.student_id))}</b> ${md(x.due_on)}まで・記録${x.rec_count}${asLate(x) ? '・<b>期限切れ</b>' : ''}${x.seen_at ? '' : '・未読'}${x.notify_result ? `<small>（${esc(x.notify_result)}）</small>` : ''} ${x.status === '完了' ? '<span class="tag ok">済み</span>' : `<button class="linkish" data-asok="${esc(x.id)}" title="この課題を済みにする（学生のホームから消える）">済みにする</button> <button class="linkish" data-aswd="${esc(x.id)}" title="この課題を取り下げる">取り下げ</button>`}</li>`).join('')}</ul>`;
}

// 学生に課題を出す：担当学生ごとに課題 → 通知。計画の行から出すときは planId、報告書の項目から出すときは itemId
// 計画の行を増やさない：項目から出すときも、似た課題がもうあればその行を使う。無いときだけ1行足す
function openAssign(pid, itemId, planId = '') {
  const it = P.ritems.find((x) => x.id === itemId); const pj = proj(pid); if (!pj || (!it && !planId)) return;
  const pi = planId ? P.plan.find((x) => x.id === planId) : likeItem(it, planOf(pid)); if (planId && !pi) return;
  const m = it && meterOf(pid).find((x) => x.it.id === it.id);
  const task = pi || { kind: it.task_kind, target: it.task_target, topic: it.name };
  const busy = (sid) => pi && P.assigns.find((a) => a.plan_item_id === pi.id && a.student_id === sid && a.status === '出した');
  let d = $('#dAssign');
  if (!d) { d = document.createElement('dialog'); d.id = 'dAssign'; d.setAttribute('aria-label', '学生に課題を出す'); document.body.appendChild(d); }
  const studs = stuOf(pid);
  const n = askCount(pi ? pi.goal - doneOf(pi) : it.goal - (m ? m.ok : 0), studs.filter((s) => !busy(s.id)).length || 1);
  Object.assign(d.dataset, { pid, item: itemId || '', plan: pi?.id || '', auto: noteFor(task, n) });
  d.innerHTML = `<form method="dialog" id="asForm"><div class="dhead"><h2>学生に課題を出す</h2><button type="button" class="btn" data-asclose aria-label="閉じる">×</button></div>
    <p class="note">${esc(pj.client_name)}／${it ? `報告書の「${esc(it.name)}」（いま ${m ? m.ok : 0}/${it.goal}件）` : ''}${it && pi ? '<br>' : ''}${pi ? `調査計画の「${esc(pi.topic)}」（いま ${doneOf(pi)}/${pi.goal}件）に付ける` : '。調査計画に課題を1行足して付ける'}</p>
    <label class="f" for="asTitle">課題（学生のアプリに出る）</label><input id="asTitle" maxlength="200" value="${esc(it ? `${it.name}：${it.hint}`.slice(0, 200) : titleOf(pi))}">
    <fieldset class="asstu"><legend>担当学生</legend>${studs.length ? studs.map((s) => `<label><input type="checkbox" name="asStu" value="${esc(s.id)}"${busy(s.id) ? '' : ' checked'}> ${esc(s.display_name)}${s.return_date ? ` <small>帰国 ${md(s.return_date)}</small>` : ''}${busy(s.id) ? ` <small>もう出してある（${md(busy(s.id).due_on)}まで）</small>` : ''} <span class="tag ${P.pushReady[s.id] ? 'ok' : ''}">${P.pushReady[s.id] ? '通知オン' : '通知の設定なし'}</span></label>`).join('') : '<p class="note">この企業の担当学生がいない。「学生」タブで担当を決めてから出す。</p>'}</fieldset>
    <div class="asrow"><div><label class="f" for="asDue">期限</label><input id="asDue" type="date" min="${today()}" value="${addDays(today(), isField(task) ? 7 : 3)}"></div>
    <div><label class="f" for="asN">1人に頼む数（${unitOf(task.kind)}）</label><input id="asN" type="number" min="1" max="30" value="${n}"></div></div>
    <label class="f" for="asNote">ひとこと（下書き。読んで直してから出す・300字まで）</label><textarea id="asNote" rows="5" maxlength="300">${esc(noteFor(task, n))}</textarea>
    <label class="chk"><input type="checkbox" id="asPush" checked> プッシュ通知で知らせる（通知の文は「運営から新しい課題が届きました」だけ。企業名や中身は載せない）</label>
    <div class="row"><button type="submit" class="btn primary" id="asGo"${studs.length ? '' : ' disabled'}>課題を出す</button><button type="button" class="btn" data-asclose>やめる</button></div>
    <p class="note" id="asMsg" role="status"></p></form>`;
  if (!d.open) d.showModal();
  if (d.dataset.wired) return; d.dataset.wired = '1';
  d.addEventListener('click', (e) => { if (e.target.closest('[data-asclose]')) { d.close(); render(); } });
  d.addEventListener('input', (e) => {   // 件数を変えたら、下書きの件数も合わせる（人が直した文は触らない）
    if (e.target.id !== 'asN') return; const it = P.ritems.find((x) => x.id === d.dataset.item); const task = P.plan.find((x) => x.id === d.dataset.plan) || { kind: it?.task_kind, target: it?.task_target };
    const v = Math.min(30, Math.max(1, Math.round(+e.target.value) || 1)); const ta = $('#asNote'); if (ta.value === d.dataset.auto) { ta.value = noteFor(task, v); d.dataset.auto = ta.value; }
  });
  d.addEventListener('input', () => { const m = $('#asMsg'); if (m && !$('#asGo').hidden) m.textContent = ''; });
  d.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('#asMsg'); const go = $('#asGo'); const pid = d.dataset.pid; const it = P.ritems.find((x) => x.id === d.dataset.item);
    const title = $('#asTitle').value.trim(), note = $('#asNote').value.trim(), due = $('#asDue').value;
    const sids = [...d.querySelectorAll('input[name="asStu"]:checked')].map((x) => x.value);
    if (!title) { msg.textContent = '課題を書いてほしい。'; return; }
    if (!sids.length) { msg.textContent = '担当学生を1人以上選んでほしい。'; return; }
    if (!due || due < today()) { msg.textContent = '期限は今日以降の日付にしてほしい。'; return; }
    const gone = sids.map((id) => P.studs.find((s) => s.id === id)).filter((s) => s?.return_date && s.return_date < due);
    if (gone.length && go.dataset.sure !== due) { go.dataset.sure = due; msg.textContent = `期限が帰国の日より後になっている：${gone.map((s) => `${s.display_name}（帰国 ${md(s.return_date)}）`).join('、')}。よければ、もう一度「課題を出す」を押す。`; return; }
    if (hasContact(title) || hasContact(note)) { msg.textContent = 'メールアドレスか電話番号のようなものが入っている。学生のアプリに出るので外してほしい。'; return; }
    go.disabled = true; msg.textContent = '課題を出しています。';
    try {
      let pi = P.plan.find((x) => x.id === d.dataset.plan);
      if (pi && it && !pi.report_item_id) pi = await db.planItem({ id: pi.id, report_item_id: it.id });   // この項目の材料として数える
      if (!pi) { const m = meterOf(pid).find((x) => x.it.id === it.id); pi = await db.planItem({ project_id: pid, step: 3, kind: it.task_kind, target: it.task_target, topic: `【報告書：${it.name}】${title.replace(/^.*?：/, '')}`, goal: Math.max(1, it.goal - (m ? m.ok : 0)), sort: 900 + it.sort, report_item_id: it.id }); }
      const made = [];
      for (const sid of sids) made.push(await db.row('task_assignments', 'assigns', { project_id: pid, plan_item_id: pi.id, student_id: sid, title, note, due_on: due, status: '出した', created_by: P.ctx.email() || '' }, 'ta'));
      made.forEach((a) => { a.rec_count = a.rec_count || 0; a.overdue = false; });
      let res = `${made.length}人に課題を出した（期限 ${md(due)}）。`;
      if ($('#asPush').checked) {
        if (P.ctx.demo) { const on = sids.filter((x) => P.pushReady[x]).length; res += `デモなので通知は送らない（本番なら通知オンの${on}人に送る）。`; }
        else {
          const r = await P.ctx.sb.functions.invoke('web-push', { body: { assignment_ids: made.map((a) => a.id) } });
          let err = r.error ? (r.data?.error || '') : ''; if (r.error && !err) { try { err = (await r.error.context?.json?.())?.error || ''; } catch { /* そのまま */ } }
          if (r.error) res += `通知は送れなかった（${err || '通知のしくみが未設定の可能性'}）。課題はアプリに出ている。`;
          else {
            const j = r.data || {}; res += `通知：${j.sent || 0}人に送った${j.no_device ? `・${j.no_device}人は通知の設定がない（アプリを開くと課題は見える）` : ''}。`;
            for (const a of made) { const t = (j.results || {})[a.id]; if (t) a.notify_result = t; a.notified_at = new Date().toISOString(); }
          }
        }
      }
      db.keep();
      msg.textContent = res; go.hidden = true; d.querySelector('[data-asclose].btn:not(.primary)').textContent = '閉じる';
    } catch (err) { go.disabled = false; msg.textContent = '出せなかった：' + (err.message || ''); }
  });
}

// ---- 店頭の価格表（提案4）：学生が撮った値札の写真から ----
// 差し戻しは除く。「確認済みだけ」に切り替えられる。通貨ごとに最安・中央・最高（通貨をまたいだ換算はしない）
const median = (a) => { const v = [...a].sort((x, y) => x - y); const m = v.length >> 1; return v.length ? (v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2) : null; };
const num = (v) => (v == null ? '—' : Number(v).toLocaleString('ja-JP', { maximumFractionDigits: 2 }));
function priceRows(pid) {
  return obsOf(pid).filter((o) => o.review_status !== '差し戻し' && (!P.priceOk || o.review_status === '確認済み'))
    .sort((a, b) => (a.price == null) - (b.price == null) || (a.currency || '').localeCompare(b.currency || '') || (a.price ?? 0) - (b.price ?? 0));
}
function priceHtml(pid) {
  const all = obsOf(pid).filter((o) => o.review_status !== '差し戻し');
  if (!all.length) return `<section class="pricebox"><h3>店頭の価格表</h3><p class="note">値札の写真はまだない。学生アプリで店頭調査の課題のときに値札を撮ると、商品名と価格を読み取ってここに並ぶ。</p></section>`;
  const rows = priceRows(pid);
  const cur = [...new Set(rows.filter((o) => o.price != null).map((o) => o.currency || '（通貨なし）'))];
  const stats = cur.map((c) => { const v = rows.filter((o) => o.price != null && (o.currency || '（通貨なし）') === c).map((o) => +o.price); return { c, n: v.length, min: Math.min(...v), med: median(v), max: Math.max(...v) }; });
  const nop = rows.filter((o) => o.price == null).length;
  const al = alertsNow(); const stores = new Set(rows.map((o) => (o.store || '').trim()).filter(Boolean)).size;
  return `<section class="pricebox" aria-label="店頭の価格表"><h3>店頭の価格表<span>${rows.length}件・${stores}店</span>
      <label class="chk"><input type="checkbox" id="priceOk"${P.priceOk ? ' checked' : ''}> 確認済みだけ</label>
      <button class="chip" data-pcopy="${esc(pid)}">表をコピー</button><button class="chip" data-pcsv="${esc(pid)}">CSVで保存</button></h3>
    <p class="note">学生の値札の写真をAIが読んだもの。運営が「確認済み」にした行だけを報告書に使う（再提出の分は出さない）。価格は現地通貨のまま（円の換算はしない）。</p>
    ${stats.length ? `<table class="sttable pstat"><thead><tr><th>通貨</th><th>件数</th><th>最安</th><th>中央</th><th>最高</th></tr></thead><tbody>${stats.map((x) => `<tr><td>${esc(x.c)}</td><td class="num">${x.n}</td><td class="num">${num(x.min)}</td><td class="num">${num(x.med)}</td><td class="num">${num(x.max)}</td></tr>`).join('')}</tbody></table>` : ''}
    ${nop ? `<p class="note">価格が読めなかった写真 ${nop}件（下の表で「—」。学生の画面か写真で確かめる）</p>` : ''}
    <div class="tscroll"><table class="sttable ptable"><thead><tr><th>撮った日</th><th>商品</th><th>ブランド</th><th>お店</th><th>都市</th><th>価格</th><th>通貨</th><th>確認</th></tr></thead><tbody>
    ${rows.map((o) => `<tr><td>${md((o.captured_at || o.created_at || '').slice(0, 10)) || '—'}</td><td>${esc(o.product_name || '（読めず）')}${al.has(o.id) ? `<br>${alertHtml(al.get(o.id))}` : ''}</td><td>${esc(o.brand || '—')}</td><td>${esc(o.store || '—')}</td><td>${esc(o.city || '—')}</td><td class="num">${num(o.price)}</td><td>${esc(o.currency || '—')}</td><td><span class="tag ${o.review_status === '確認済み' ? 'ok' : ''}">${esc(stName(o.review_status) || '未確認')}</span></td></tr>`).join('')}
    </tbody></table></div></section>`;
}
function priceTable(pid) {
  const head = ['撮った日', '商品', 'ブランド', 'お店', '都市', '国', '価格', '通貨', '確認'];
  return [head, ...priceRows(pid).map((o) => [(o.captured_at || o.created_at || '').slice(0, 10), o.product_name || '', o.brand || '', o.store || '', o.city || '', o.country || '', o.price ?? '', o.currency || '', o.review_status || '未確認'])];
}

// 報告書の項目（設定）：運営だけ。名前・説明・目標件数・営業資料の行き先・課題にするときの種類と相手・使うか
function openItems(note = '') {
  let d = $('#dItems');
  if (!d) { d = document.createElement('dialog'); d.id = 'dItems'; d.className = 'wide'; d.setAttribute('aria-label', '報告書の項目'); document.body.appendChild(d); }
  const row = (x) => `<tr data-riid="${esc(x.id || '')}"><td><input class="riSort" type="number" value="${esc(x.sort ?? (P.ritems.length + 1) * 10)}" aria-label="順"></td>
    <td><input class="riName" value="${esc(x.name || '')}" maxlength="40" aria-label="項目の名前"></td><td><input class="riHint" value="${esc(x.hint || '')}" maxlength="120" aria-label="説明"></td>
    <td><input class="riGoal" type="number" min="0" max="50" value="${esc(x.goal ?? 1)}" aria-label="目標件数"></td>
    <td><select class="riDeck" aria-label="営業資料のどこ"><option value="">—</option>${opts(DECK, x.deck_section)}</select></td>
    <td><select class="riKind" aria-label="課題にするときの種類">${opts(['机上調査', '店頭調査', 'インタビュー'], x.task_kind || '机上調査')}</select></td>
    <td><input class="riTarget" value="${esc(x.task_target || '')}" maxlength="40" aria-label="相手"></td>
    <td><label><input type="checkbox" class="riActive"${x.active === false ? '' : ' checked'}> 使う</label></td>
    <td><button type="button" class="btn ${x.id ? '' : 'primary'} sm" data-risave>${x.id ? '保存' : '足す'}</button></td></tr>`;
  d.innerHTML = `<div class="dhead"><h2>報告書の項目（設定）</h2><button class="btn" data-riclose aria-label="閉じる">×</button></div>
    <p class="note">企業ごとの「報告書の埋まり具合」で使う項目。いまは仮の15項目。使わない項目は「使う」を外す（消すと、付けた記録から項目が外れる）。</p>
    <div class="tscroll"><table class="sttable"><thead><tr><th>順</th><th>項目</th><th>説明</th><th>目標</th><th>営業資料</th><th>課題の種類</th><th>相手</th><th></th><th></th></tr></thead><tbody>${[...activeItems(), ...P.ritems.filter((x) => x.active === false), {}].map(row).join('')}</tbody></table></div>
    <p class="note" id="riMsg" role="status">${esc(note)}</p>`;
  if (!d.open) d.showModal();
  if (d.dataset.wired) return; d.dataset.wired = '1';
  d.addEventListener('click', async (e) => {
    if (e.target.closest('[data-riclose]')) { d.close(); render(); return; }
    const b = e.target.closest('[data-risave]'); if (!b) return;
    const tr = b.closest('tr'); const g = (c) => tr.querySelector(c);
    const doc = { sort: Number(g('.riSort').value) || 0, name: g('.riName').value.trim(), hint: g('.riHint').value.trim(), goal: Math.max(0, Math.min(50, Number(g('.riGoal').value) || 0)),
      deck_section: g('.riDeck').value, task_kind: g('.riKind').value, task_target: g('.riTarget').value.trim(), active: g('.riActive').checked };
    if (!doc.name) { $('#riMsg').textContent = '項目の名前を入れてほしい。'; return; }
    if (tr.dataset.riid) doc.id = tr.dataset.riid;
    try { await db.ritem(doc); openItems(`「${doc.name}」を保存した。`); } catch (err) { $('#riMsg').textContent = '保存できなかった：' + err.message; }
  });
}

async function saveRecord(e) {
  e.preventDefault();
  const d = $('#dRecord'); const msg = $('#rcMsg'); const v = (id) => $('#' + id).value.trim();
  const id = d.dataset.rid; const old = id ? P.records.find((x) => x.id === id) : null;
  const kind = v('rcKind'); const sh = (k) => ({ インタビュー: ['target', 'place', 'respondent', 'quotes', 'audio_url'], 店頭調査: ['target', 'place', 'product', 'price', 'currency'], 机上調査: [], やり取り: ['target', 'respondent'], 打ち合わせ: ['target', 'place', 'quotes'] }[kind] || []).includes(k);
  const doc = { project_id: v('rcPid'), plan_item_id: v('rcPlan') || null, kind, target: sh('target') ? v('rcTarget') : '', recorded_on: v('rcDate') || null, country: v('rcCountry'), city: v('rcCity'),
    place: sh('place') ? v('rcPlace') : '', respondent: sh('respondent') ? v('rcResp') : '', product: sh('product') ? v('rcProduct') : '', price: sh('price') && v('rcPrice') !== '' ? Number(v('rcPrice')) : null, currency: sh('currency') ? v('rcCur') : '',
    findings: v('rcFind'), quotes: sh('quotes') ? v('rcQuote') : '', deck_section: v('rcDeck'), ...(P.riReady ? { report_item_id: v('rcItem') || null } : {}), photo_url: v('rcPhoto'), audio_url: sh('audio_url') ? v('rcAudio') : '', status: v('rcSt'), review_note: v('rcNote') };
  // 打ち合わせの欄（v33）。打ち合わせ以外にしたときは空に戻す。v33 の前の記録には送らない
  if (kind === '打ち合わせ' || old?.kind === '打ち合わせ') Object.assign(doc, cleanMeeting(kind === '打ち合わせ' ? readMeetingForm() : {}));
  if (!doc.project_id) { msg.textContent = '参加企業を選んでほしい。'; return; }
  if (!doc.findings) { msg.textContent = '「分かったこと」は必須。'; return; }
  if ([doc.place, doc.respondent, doc.findings, doc.quotes, doc.product, doc.counterpart_role || '', ...Object.values(doc.conditions || {}), doc.next_step?.who || '', doc.next_step?.what || ''].some((t) => hasContact(t))) { msg.textContent = 'メールアドレスか電話番号のようなものが入っている。個人の連絡先は記録に入れず、別に管理してほしい。'; return; }
  for (const k of ['photo_url', 'audio_url']) if (doc[k] && !/^https?:\/\//.test(doc[k])) { msg.textContent = 'リンクは http(s):// で始まるものだけ。'; return; }
  if (doc.status === '差し戻し' && !doc.review_note) { msg.textContent = '再提出を依頼するときは、修正が必要な点を入力する。'; $('#rcNote').focus(); return; }
  if (!old || old.status !== doc.status || old.review_note !== doc.review_note) { if (doc.status !== '未確認') { doc.reviewed_by = P.ctx.email() || ''; doc.reviewed_at = new Date().toISOString(); } }
  if (!old) doc.created_by = P.ctx.email() || '';
  try { await db.record(id ? { id, ...doc } : doc); d.close(); P.recPid = doc.project_id; render(); } catch (err) { msg.textContent = '保存できなかった：' + (err.message || ''); }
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
    hypothesis: v('pjHyp'), note: v('pjNote'), fiscal_year: v('pjFy') ? Number(v('pjFy')) : null, program: v('pjProg'), report_url: v('pjReport'), summary: v('pjSum'), industry: v('pjInd'), ...($('#pjTypeBox') ? { survey_type: v('pjType'), type_check: readGate() } : {}), ...outcomeForm() };
}
// コストと成果の欄（既存の参加企業の編集画面にだけある）
function outcomeForm() {
  if (!$('#pjTravel')) return {};
  const n = (id) => { const x = $('#' + id).value.trim(); return x === '' ? null : Number(x); };
  return { travel_days: n('pjTravel'), benchmark_man: n('pjBench'), outcome_next: $('#pjNextO').value, outcome_meetings: n('pjMeet'), outcome_samples: n('pjSamp'), outcome_quotes: n('pjQuot'), outcome_deals: n('pjDeal'), cite: $('#pjCite').value, outcome_trade_man: n('pjTrade'), outcome_note: $('#pjOutNote').value.trim() };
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
  const fin = P.shareReady && P.editing ? finishNote(P.dchecks, P.editing, proj(P.editing)?.stage, doc.stage) : '';
  if (fin && P.finOk !== P.editing) { P.finOk = P.editing; msg.textContent = fin; return; }
  P.finOk = '';
  try {
    const co = await companyForSave(doc, P.editing ? proj(P.editing) : null, msg); if (!co) return;
    Object.assign(doc, co);
    const saved = await db.project(P.editing ? { id: P.editing, ...doc } : doc);
    if (P.editing) { await db.steps(readSteps(saved.id)); if (P.rready) await savePlan(); if (P.ctx.internal() && P.cready && $('#pjCosts')) await saveCosts(); }
    const wasNew = !P.editing;
    render();
    if (wasNew) { openEditor(saved.id); $('#pjMsg').textContent = '保存した。日程と確認事項を入れられる。'; } else { $('#dProject').close(); }
  } catch (err) { msg.textContent = '保存できなかった：' + (err.message || ''); }
}

/* ---------- 画面の起動 ---------- */
window.addEventListener('itaku:projects', () => { P.loaded = false; });   // 「学生」タブで今年度の調査を作ったら、次に開いたとき読みなおす
export async function show(ctx) {
  P.ctx = ctx;
  if (!P.loaded) {
    try { await ensure(ctx); } catch (err) {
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
    root.addEventListener('change', (e) => { if (e.target.matches('[data-mnote]')) { const el = e.target; P.saving = Promise.resolve(P.saving).then(() => saveNote(el)); } });
    root.addEventListener('click', async (e) => {
      const mo = e.target.closest('[data-mon]'); if (mo) { await P.saving; const ng = [...document.querySelectorAll('[data-monmsg]')].find((x) => /保存できなかった|保存していない/.test(x.textContent)); if (ng) { ng.scrollIntoView({ block: 'center' }); return; } P.month = shiftMonth(P.month, +mo.dataset.mon); render(); return; }
      const ak = e.target.closest('[data-askadd]'); if (ak) { addAsk(ak); return; }
      const dv = e.target.closest('[data-dlv]'); if (dv) { openDelivery(dv.dataset.dlv); return; }
      const ik = e.target.closest('[data-intake]'); if (ik) { editIntake(ik.dataset.intake); return; }
      const ge = e.target.closest('[data-goal]'); if (ge) { editGoal(ge.dataset.goal); return; }
      const gy = e.target.closest('[data-goalcopy]'); if (gy) { copyGoal(gy); return; }
      const gf = e.target.closest('[data-goalf]'); if (gf) { P.goalF = gf.dataset.goalf; render(); return; }
      const gg = e.target.closest('[data-goalgo]'); if (gg) { await P.saving; const id = gg.dataset.goalgo; P.view = 'goal'; P.goalF = '調査中'; render(); if (goalOf(id)) document.querySelector(`#pjList [data-goalpid="${id}"]`)?.scrollIntoView({ block: 'start' }); else editGoal(id); return; }
      const mc = e.target.closest('[data-moncopy]');
      if (mc) { await P.saving; try { await navigator.clipboard.writeText(monthText(monthRows(), P.month, surveyName)); mc.textContent = 'コピーした'; } catch { mc.textContent = 'コピーできなかった'; } setTimeout(() => { mc.textContent = '会議のあとに送る文をコピー'; }, 2000); return; }
      const v = e.target.closest('[data-pview]'); if (v) { P.view = v.dataset.pview; render(); return; }
      const o = e.target.closest('[data-porg]'); if (o) { P.org = o.dataset.porg; render(); return; }
      const yy = e.target.closest('[data-pyear]'); if (yy) { P.year = yy.dataset.pyear; render(); return; }
      const yr = e.target.closest('[data-pyr]'); if (yr) { P.yr = yr.dataset.pyr; P.mapSel = ''; render(); return; }
      const ct = e.target.closest('[data-pcty]'); if (ct) { P.mapSel = P.mapSel === ct.dataset.pcty ? '' : ct.dataset.pcty; render(); return; }
      const oi = e.target.closest('[data-ovind]'); if (oi) { P.ovInd = oi.dataset.ovind; P.view = 'ov'; render(); return; }
      const ol = e.target.closest('[data-ovlv]'); if (ol) { P.ovLevel = ol.dataset.ovlv; render(); return; }
      const oy = e.target.closest('[data-ovyr]'); if (oy) { P.ovYr = oy.dataset.ovyr; render(); return; }
      const om = e.target.closest('[data-ovmode]'); if (om) { P.ovMode = om.dataset.ovmode; render(); return; }
      const cy = e.target.closest('[data-cyr]'); if (cy) { P.costYr = cy.dataset.cyr; render(); return; }
      const cr = e.target.closest('tr[data-cost]'); if (cr) { openEditor(cr.dataset.cost); $('#pjCostSec')?.scrollIntoView({ block: 'start' }); return; }
      // 「次にやること」から：編集の画面を、その欄まで開く
      const nt = e.target.closest('[data-nxtype],[data-nxtask]'); if (nt) { const id = nt.dataset.nxtype || nt.dataset.nxtask; openEditor(id); const to = $(nt.dataset.nxtype ? '#pjType' : '#pjTasks'); if (to) { (to.closest('section') || to).scrollIntoView({ block: 'start' }); } return; }
      if (e.target.closest('.nxmore summary')) return;   // 「ほか◯つ」を開くだけ（行は開かない）
      const pm = e.target.closest('#pjMore'); if (pm) { P.more = !P.more; render(); return; }
      const nd = e.target.closest('[data-nd]');
      if (nd) {
        const k = nd.dataset.nd;
        if (k === 'unchecked' || k === 'back') { P.view = 'rec'; P.recPid = ''; P.recKind = 'すべて'; P.recSt = k === 'back' ? '差し戻し' : '未確認'; P.recNoItem = false; P.recLack = false; P.recAlert = false; }
        else if (k === 'rgap' || k === 'aslate') { P.view = 'rec'; P.recPid = nd.dataset.ndpid; P.recKind = 'すべて'; P.recSt = 'すべて'; render(); $('.rmeter')?.scrollIntoView({ block: 'start' }); return; }
        else if (k === 'field0') { P.view = 'rec'; P.recPid = nd.dataset.ndpid || ''; P.recKind = 'すべて'; P.recSt = 'すべて'; P.recNoItem = false; P.recLack = false; P.recAlert = false; }
        else if (k === 'noitem' || k === 'alert') { P.view = 'rec'; P.recPid = ''; P.recKind = 'すべて'; P.recSt = 'すべて'; P.recNoItem = k === 'noitem'; P.recLack = false; P.recAlert = k === 'alert'; }
        else if (k === 'late') { P.view = 'tasks'; }
        else if (k === 'dlv') { P.view = 'month'; }
        else if (k === 'nogoal' || k === 'pace') { P.view = 'goal'; P.goalF = '調査中'; }
        else { P.view = 'steps'; P.yr = '進行中'; }
        render(); document.querySelector('.pviews')?.scrollIntoView({ block: 'start' }); return;
      }
      const rp = e.target.closest('[data-recpid]'); if (rp) { e.stopPropagation(); P.view = 'rec'; P.recPid = rp.dataset.recpid; render(); return; }
      const pl = e.target.closest('[data-plan]'); if (pl) { e.stopPropagation(); openEditor(pl.dataset.plan); $('#pjPlanSec')?.scrollIntoView({ block: 'start' }); return; }
      const rk = e.target.closest('[data-rkind]'); if (rk) { P.recKind = rk.dataset.rkind; render(); return; }
      const rt = e.target.closest('[data-rtask]');
      if (rt && P.ctx.internal() && P.asReady) { openAssign(P.recPid, rt.dataset.rtask); return; }
      const tp = e.target.closest('[data-ptask]'); if (tp) { openAssign(P.recPid, '', tp.dataset.ptask); return; }
      const ok = e.target.closest('[data-asok]');
      if (ok) { ok.disabled = true; try { await db.row('task_assignments', 'assigns', { id: ok.dataset.asok, status: '完了' }, 'ta'); render(); } catch (err) { ok.disabled = false; alertNote('済みにできなかった：' + (err.message || '')); } return; }
      const wd = e.target.closest('[data-aswd]');
      if (wd) { const a = P.assigns.find((x) => x.id === wd.dataset.aswd); if (!a) return; wd.disabled = true; try { await db.row('task_assignments', 'assigns', { id: a.id, status: '取り下げ' }, 'ta'); render(); } catch (err) { wd.disabled = false; alertNote('取り下げられなかった：' + err.message); } return; }
      if (rt) {
        const it = P.ritems.find((x) => x.id === rt.dataset.rtask); const pid = P.recPid; if (!it || !pid) return;
        const m = meterOf(pid).find((x) => x.it.id === it.id);
        rt.disabled = true;
        try {
          await db.planItem({ project_id: pid, step: 3, kind: it.task_kind, target: it.task_target, topic: `【報告書：${it.name}】${it.hint}`, goal: Math.max(1, it.goal - (m ? m.ok : 0)), sort: 900 + it.sort, report_item_id: it.id });
          render();
        } catch (err) { rt.disabled = false; alertNote('課題にできなかった：' + err.message); }
        return;
      }
      if (e.target.closest('[data-riedit]')) { openItems(); return; }
      const svn = e.target.closest('[data-svnew],[data-svedit]');
      if (svn) {
        const sv = svn.dataset.svedit ? P.surveys.find((x) => x.id === svn.dataset.svedit) : null; const pj = proj(sv ? sv.project_id : svn.dataset.svnew);
        openSurveyEditor({ ctx: P.ctx, project: pj, survey: sv, ritems: P.ritems,
          save: async (doc) => { const r = await db.row('surveys', 'surveys', doc, 'sv'); render(); return r; },
          remove: async (id) => { await db.delRow('surveys', 'surveys', id); P.sresp = P.sresp.filter((x) => x.survey_id !== id); db.keep(); render(); } });
        return;
      }
      const shr = e.target.closest('[data-share]');
      if (shr) { const pj = proj(shr.dataset.share); if (pj) openShares(P.ctx, pj); return; }
      const rpd = e.target.closest('[data-rpdraft]');
      if (rpd) {
        const pj = proj(rpd.dataset.rpdraft); if (!pj) return;
        let briefs = [];
        if (!P.ctx.demo) { const r = await P.ctx.sb.from('research_briefs').select('id,project_id,topic_kind,country,subject,body,status,created_at').eq('project_id', pj.id).eq('status', '確認済み'); briefs = r.error ? [] : r.data; }
        const A = assemble({ project: pj, items: activeItems(), records: P.records, obs: P.obs, surveys: P.surveys, sresp: P.sresp, briefs, itemOf, obsItemOf });
        if (!openReport(A)) alertNote('新しいタブを開けなかった。ブラウザのポップアップの設定を確かめてほしい。');
        return;
      }
      const svc = e.target.closest('[data-svcsv]');
      if (svc) { const sv = P.surveys.find((x) => x.id === svc.dataset.svcsv); if (sv) downloadCsv(sv, P.sresp, (proj(sv.project_id) || {}).client_name); return; }
      const pcp = e.target.closest('[data-pcopy]');
      if (pcp) { const t = priceTable(pcp.dataset.pcopy).map((r) => r.map((c) => String(c).replace(/[\t\n]/g, ' ')).join('\t')).join('\n'); try { await navigator.clipboard.writeText(t); pcp.textContent = 'コピーした'; } catch { pcp.textContent = 'コピーできなかった'; } setTimeout(() => { pcp.textContent = '表をコピー'; }, 2000); return; }
      const pcv = e.target.closest('[data-pcsv]');
      if (pcv) {
        const pj = proj(pcv.dataset.pcsv) || {}; const q = (c) => { const v = String(c); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
        const blob = new Blob(['\ufeff' + priceTable(pcv.dataset.pcsv).map((r) => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' });
        const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `価格表_${(pj.client_name || '企業').replace(/[\\/:*?"<>|]/g, '')}_${today()}.csv` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); return;
      }
      if (e.target.closest('[data-rlack]')) { P.recLack = !P.recLack; render(); return; }
      if (e.target.closest('[data-ralert]')) { P.recAlert = !P.recAlert; render(); return; }
      if (e.target.closest('[data-rnoitem]')) { P.recNoItem = !P.recNoItem; render(); return; }
      const rrv = e.target.closest('[data-rreview]'); if (rrv) { openReview(rrv.dataset.rreview); return; }
      const dup = e.target.closest('[data-dup]'); if (dup) { openMerge(mergeCtx(), dup.dataset.dup); return; }
      const rbk = e.target.closest('[data-rbulk]'); if (rbk) { openBulk(bulkCtx(), rbk.dataset.rbulk); return; }
      const rsf = e.target.closest('[data-rstf]'); if (rsf) { P.recSt = rsf.dataset.rstf; render(); return; }
      const ra = e.target.closest('[data-radd]'); if (ra) { openRecord(null, ra.dataset.radd); return; }
      const re = e.target.closest('[data-redit]'); if (re) { openRecord(re.dataset.redit); return; }
      const ps = e.target.closest('[data-pstep]'); if (ps) { P.view = 'steps'; P.yr = '進行中'; render(); return; }
      const mv = e.target.closest('[data-move]');
      if (mv) {
        e.stopPropagation(); const p = proj(mv.dataset.move); const to = mv.dataset.to;
        const doc = { id: p.id, stage: to };
        if (to === 'STEP1' && !p.start_date) doc.start_date = today();
        try { await db.project(doc); if (to === 'STEP1') { P.view = 'run'; openEditor(p.id); $('#pjMsg').textContent = 'STEP1を開始した。「標準の日程で埋める」「標準の確認事項を入れる」で準備できる。'; } render(); } catch (err) { $('#pjStatus').textContent = '変更できなかった：' + err.message; }
        return;
      }
      const og = e.target.closest('[data-ovgo]'); if (og) { goOv(og.dataset.ovgo); return; }
      const op = e.target.closest('[data-open]'); if (op && !e.target.closest('select,button:not([data-open]),a[target]')) { e.preventDefault(); openDetail(op.dataset.open); }
    });
    root.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('[data-open].pj, tr[data-open]')) openDetail(e.target.dataset.open); if (e.key === 'Enter' && e.target.matches('tr[data-pcty]')) { P.mapSel = e.target.dataset.pcty; render(); } });
    const taskStatus = async (e) => {
      const s = e.target.closest('select[data-tst]'); if (!s) return;
      const t = P.tasks.find((x) => x.id === s.dataset.tst);
      try { await db.task({ ...t, status: s.value }); } catch (err) { s.value = t.status; return; }
      render(); if (dlg.open && P.editing) paintTasks(P.editing);
    };
    root.addEventListener('change', taskStatus); dlg.addEventListener('change', taskStatus);
    root.addEventListener('change', async (e) => {
      if (e.target.id === 'recPid') { P.recPid = e.target.value; render(); return; }
      if (e.target.id === 'priceOk') { P.priceOk = e.target.checked; render(); return; }
      const s = e.target.closest('select[data-rst]'); if (!s) return;
      const r = P.records.find((x) => x.id === s.dataset.rst);
      if (s.value === '差し戻し') { const prev = r.status; s.value = prev; openRecord(r.id, null, { status: '差し戻し' }); $('#rcSt').value = '差し戻し'; if (!$('#rcNote').value.trim()) { $('#rcNote').value = backNote(quality(r)); if ($('#rcNote').value) $('#rcMsg').textContent = '足りないものから理由の下書きを入れた。直してから保存する。'; } return; }
      try { await db.record({ id: r.id, status: s.value, reviewed_by: P.ctx.email() || '', reviewed_at: new Date().toISOString() }); render(); } catch (err) { s.value = r.status; }
    });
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
      if (e.target.id === 'pjStdPlan' || e.target.id === 'pjPlanAdd') {
        try {
          await savePlan();
          const have = planOf(pid); let n = have.length;
          const ty = typeOf($('#pjType')?.value || '');
          const add = e.target.id === 'pjStdPlan' ? (ty ? ty.plan.map(planRow) : STD_PLAN) : [{ step: 3, kind: 'インタビュー', target: '消費者', topic: '', goal: 5 }];
          // もう似た課題がある分は入れない（目標が二重になる。学生に割り当てたときの計画に、標準の計画を重ねて入れてしまうのを防ぐ）
          const std = e.target.id === 'pjStdPlan'; const skip = std ? add.filter((x) => have.some((h) => overlaps(h, x))) : [];
          for (const x of add) if (!skip.includes(x)) await db.planItem({ project_id: pid, ...x, sort: n++ });
          paintPlan(pid); render(); msg.textContent = e.target.id === 'pjStdPlan' ? `${ty ? `「${ty.name}」の` : '標準の'}計画を入れた${add.length - skip.length ? '' : '（足すものは無かった）'}。${skip.length ? `似た課題がもうある${skip.length}件は入れていない。` : ''}件数と内容を直して「保存する」。` : '行を追加した。';
        } catch (err) { msg.textContent = '入れられなかった：' + err.message; }
      }
      const dup = e.target.closest('[data-dup]');   // 打ちかけの計画を保存してから開く。閉じたら、計画の表を作り直す
      if (dup) { try { await savePlan(); openMerge(mergeCtx(() => { if (dlg.open) paintPlan(pid); }), pid); } catch (err) { msg.textContent = '保存できなかった：' + err.message; } return; }
      const pdel = e.target.closest('[data-pidel]');
      if (e.target.id === 'pjCostAdd') {
        try { await saveCosts(); await db.cost({ project_id: pid, category: '学生への謝礼・日当', amount_yen: 0, hours: null, spent_on: null, note: '', created_by: P.ctx.email() || '' }); paintCosts(pid); msg.textContent = '費用の行を追加した。金額を入れて「保存する」。'; } catch (err) { msg.textContent = '追加できなかった：' + err.message; }
      }
      const cdel = e.target.closest('[data-pcdel]');
      if (cdel) { try { await saveCosts(); await db.delRow('project_costs', 'costs', cdel.dataset.pcdel); paintCosts(pid); } catch (err) { msg.textContent = '削除できなかった：' + err.message; } }
      if (pdel && !pdel.dataset.sure) {   // 行を消すと、記録の課題は空になり、学生に出した課題は一緒に消える
        const x = P.plan.find((y) => y.id === pdel.dataset.pidel) || {}; const n = P.records.filter((r) => r.plan_item_id === x.id).length + P.obs.filter((o) => o.plan_item_id === x.id).length, a = P.assigns.filter((y) => y.plan_item_id === x.id).length;
        if (n || a) { pdel.dataset.sure = '1'; pdel.textContent = 'もう一度押すと削除'; msg.textContent = `この課題には${n ? `記録が${n}件` : ''}${n && a ? '、' : ''}${a ? `学生に出した課題が${a}件` : ''}ある。消すと、${[n && '記録から課題が外れる', a && '学生に出した課題も消える'].filter(Boolean).join('。')}（元に戻せない）。`; return; }
      }
      if (pdel) { try { await savePlan(); await db.delRow('research_plan_items', 'plan', pdel.dataset.pidel); paintPlan(pid); render(); } catch (err) { msg.textContent = '削除できなかった：' + err.message; } }
      const del = e.target.closest('[data-tdel]');
      if (del) { try { await db.delTask(del.dataset.tdel); paintTasks(pid); render(); } catch (err) { msg.textContent = '削除できなかった：' + err.message; } }
      if (e.target.id === 'pjDel') {
        if (!$('#pjDel').dataset.sure) { $('#pjDel').dataset.sure = '1'; $('#pjDel').textContent = 'もう一度押すと削除（元に戻せない）'; return; }
        try { await db.delProject(pid); dlg.close(); render(); } catch (err) { msg.textContent = '削除できなかった：' + err.message; }
      }
    });
  }
  render();
  if (P.pend) { const id = P.pend; P.pend = ''; if (!document.querySelector('dialog[open]')) openDetail(id); }   // 「さがす」で選んだ企業
}
