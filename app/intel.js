// メニュー・インテリジェンス（v27・社内ツールのタブ）
//   メニュー表：売っているもの・値段（税別）・含まれるもの。インテリジェンスは2×2海外調査の上位メニュー（月10万／30万／50万円・年間契約）
//   契約と納品の予定：参加企業ごとに1年。メニューの中身から予定を作り、済んだ日を付ける
//   有事対応：日・時間・中身・実費。上限は契約ごとに「月ごと」か「年間」で数える。実費は別に請求する（未請求の合計とCSV）
//   概況報告：調査の記録・業界の概況・確認済みのAIの下調べ・有事対応・ヒアリングから下書きを作り、人が直して納品する
// 見られるのは SandBoxConnections と日本エージェンシー。直せるのは SandBoxConnections（admin）だけ
// 計算は intel_rules.js だけで行う
import { esc } from './worldmap.js';
import * as R from './intel_rules.js';

const $ = (s, r = document) => r.querySelector(s);
const STATUSES = ['準備中', '契約中', '終了', '取り消し'];
const FAMILIES = ['海外調査', 'インテリジェンス', '展示会', '商品づくり', 'お知らせ', 'その他'];
const VIEWS = [['menu', 'メニュー表'], ['contracts', '契約と納品の予定'], ['crisis', '有事対応'], ['report', '概況報告']];
const I = { ctx: null, view: 'menu', cid: '', menu: [], contracts: [], dels: [], logs: [], reports: [], projects: [], records: [], overviews: [], obs: [], ready: true, loaded: false, rid: '', msg: '' };
const W = () => !!I.ctx?.internal();   // 直せるのは admin だけ
const T = R.today;

/* ---------- デモ（架空の見本。本番に通信しない） ---------- */
const MENU_DEMO = [
  { id: 'survey', family: '海外調査', name: '海外調査（2×2インターン）', price_yen: 1000000, unit: '一式', min_months: null, summary: '国を1つ決め、STEP1〜5で仮説を現地で確かめる。学生が調査し、報告書と企業向けの進捗ページで納品する', items: [], crisis_hours: null, status: '販売中', sort: 10, note: '' },
  { id: 'fair', family: '展示会', name: '展示会パッケージ', price_yen: null, unit: '一式', min_months: null, summary: '海外の展示会・商談会への出展を、準備から商談のあとまで支える', items: [], crisis_hours: null, status: '準備中', sort: 20, note: '値段は見積もり（要確認）' },
  { id: 'vegan', family: '商品づくり', name: 'ビーガン商品づくり', price_yen: 5000000, unit: '一式', min_months: null, summary: 'ビーガン・健康食品向けの商品を作り、越境ECで売るところまで', items: [], crisis_hours: null, status: '販売中', sort: 30, note: '' },
  { id: 'alibaba', family: 'その他', name: 'アリババ掲載のみ', price_yen: null, unit: '一式', min_months: null, summary: 'アリババへの掲載だけを支える', items: [], crisis_hours: null, status: '販売中', sort: 40, note: '値段は見積もり' },
  { id: 'intel10', family: 'インテリジェンス', name: 'インテリジェンス 月10万円', price_yen: 100000, unit: '月額', min_months: 12, summary: '海外情勢とサプライチェーンのリスクを見張る（年間120万円）。2×2海外調査に参加した企業の上位メニュー', items: [{ kind: 'アドバイス', label: '松嶋先生のアドバイス', per_year: 1 }, { kind: '報告', label: '概況報告＋個別レポート（2ページ）', per_year: 2 }, { kind: 'ヒアリング', label: 'ヒアリング', every_months: 3 }], crisis_hours: 0, status: '準備中', sort: 50, note: '対象国の数は要確認' },
  { id: 'intel30', family: 'インテリジェンス', name: 'インテリジェンス 月30万円', price_yen: 300000, unit: '月額', min_months: 12, summary: '月10万円の中身に、専門家の社内講演会と有事対応（月100時間まで）を足す（年間360万円）', items: [{ kind: 'アドバイス', label: '松嶋先生のアドバイス', per_year: 1 }, { kind: '講演会', label: '連携パートナー（専門家）の社内講演会', per_year: 1, cost_yen: 250000 }, { kind: '報告', label: '概況報告＋個別レポート（5ページ）', per_year: 2 }, { kind: 'ヒアリング', label: 'ヒアリング', every_months: 3 }], crisis_hours: 100, status: '準備中', sort: 51, note: '講演会の原価は20〜30万円。有事対応＝仕入先の視察・当該国と周辺国の調査渡航・大使館などへの連絡・代わりの手立ての提案。時間の上限と原価・対象国の数は要確認' },
  { id: 'intel50', family: 'インテリジェンス', name: 'インテリジェンス 月50万円', price_yen: 500000, unit: '月額', min_months: 12, summary: '松嶋先生のアドバイスを年3回、ヒアリングを2か月ごと、企業の視察ミッションの企画と海外視察のアテンド、有事対応（月300時間まで）（年間600万円）', items: [{ kind: 'アドバイス', label: '松嶋先生のアドバイス', per_year: 3 }, { kind: '講演会', label: '連携パートナー（専門家）の社内講演会', per_year: 1, cost_yen: 250000 }, { kind: '報告', label: '概況報告＋個別レポート（5ページ）', per_year: 2 }, { kind: 'ヒアリング', label: 'ヒアリング', every_months: 2 }, { kind: '視察ミッション', label: '企業の視察ミッションの企画＋海外視察のアテンド', per_year: 1 }], crisis_hours: 300, status: '準備中', sort: 52, note: '講演会の原価は20〜30万円。渡航費などの実費は別に請求。時間の上限と原価・対象国の数は要確認' },
  { id: 'notice', family: 'お知らせ', name: '企業からのお知らせ（年間契約）', price_yen: 300000, unit: '年額', min_months: null, summary: '学生アプリに採用・イベント・企業の紹介を載せる。参加企業以外が対象で、1年間・同じ時期に10社まで（参加企業は参加している年度だけ無料）', items: [], crisis_hours: null, status: '販売中', sort: 60, note: '契約書は法務が作って締結してから公開' },
];
const rid = (p) => p + Math.random().toString(36).slice(2, 10);
function demoData(sample) {
  const t = T(); const s1 = R.addDays(t, -120);
  const c1 = { id: 'icD1', project_id: 'pjs1', menu_id: 'intel30', monthly_yen: 300000, starts_on: s1, ends_on: R.oneYear(s1), status: '契約中', signed_on: R.addDays(s1, -6), countries: ['タイ', 'ベトナム'], watch_items: 'ゆず果汁（国内）・ガラス瓶（中国から輸入）・タイの輸入者と物流（架空）', crisis_cap_hours: 100, crisis_cap_mode: '月ごと', note: '契約書は締結済み（デモ）' };
  const s2 = R.addDays(t, 14);
  const c2 = { id: 'icD2', project_id: 'pjs2', menu_id: 'intel10', monthly_yen: 100000, starts_on: s2, ends_on: R.oneYear(s2), status: '準備中', signed_on: null, countries: ['ベトナム'], watch_items: '酒米・瓶・ベトナムの酒類の輸入規制（架空）', crisis_cap_hours: 0, crisis_cap_mode: '月ごと', note: '法務で契約書を作成中（デモ）' };
  const m = Object.fromEntries(MENU_DEMO.map((x) => [x.id, x]));
  const notes = { ヒアリング: '仕入先の瓶の値上げ（1割）の話。代わりの仕入先を探したい（デモ）', アドバイス: '中国の輸出管理の動きは、瓶では当面影響が小さい見立て（デモ）' };
  const dels = [c1, c2].flatMap((c) => R.schedule(c, m[c.menu_id]).map((d) => ({ ...d, id: rid('id'), contract_id: c.id, done_on: c.id === 'icD1' && d.due_on < t ? R.addDays(d.due_on, -5) : null, note: c.id === 'icD1' && d.due_on < t ? (notes[d.kind] || '') : '' })));
  const logs = [
    { id: 'clD1', contract_id: 'icD1', worked_on: R.addDays(t, -2), hours: 6, what: 'ベトナムの港の混雑を調べ、仕入先と代わりの船便を相談（デモ）', expense_yen: 0, expense_note: '', billed_on: null },
    { id: 'clD2', contract_id: 'icD1', worked_on: R.addDays(t, -1), hours: 14.5, what: '中国からの瓶の輸出規制のニュースを調べ、代わりの仕入先の候補を3社出した（デモ）', expense_yen: 0, expense_note: '', billed_on: null },
    { id: 'clD3', contract_id: 'icD1', worked_on: R.addDays(t, -33), hours: 16, what: 'タイの輸入者の倉庫を視察し、在庫の持ち方を提案（デモ）', expense_yen: 185000, expense_note: '航空券・宿（実費）', billed_on: null },
    { id: 'clD4', contract_id: 'icD1', worked_on: R.addDays(t, -70), hours: 3, what: '在タイ日本大使館の窓口に、食品の輸入手続きの変更を問い合わせ（デモ）', expense_yen: 0, expense_note: '', billed_on: null },
  ];
  return { menu: MENU_DEMO.map((x) => ({ ...x, items: x.items.map((i) => ({ ...i })) })), contracts: [c1, c2], dels, logs, reports: [], projects: sample.projects || [], records: sample.records || [], overviews: sample.overviews || [], obs: sample.obs || [] };
}

/* ---------- 読み書き ---------- */
async function load() {
  if (I.ctx.demo) {
    if (!I.loaded) { const sample = await fetch('data/projects_sample.json').then((r) => r.json()).catch(() => ({})); Object.assign(I, demoData(sample)); }
    I.loaded = true; return;
  }
  const sb = I.ctx.sb;
  const [m, c, d, l, r, p] = await Promise.all([sb.from('service_menu').select('*').order('sort'), sb.from('intel_contracts').select('*').order('starts_on', { ascending: false }), sb.from('intel_deliverables').select('*').order('due_on'), sb.from('intel_crisis_logs').select('*').order('worked_on', { ascending: false }), sb.from('intel_reports').select('*').order('updated_at', { ascending: false }), sb.from('projects').select('id,client_name,product_name,country,city,stage,plan').order('client_name')]);
  I.ready = !m.error && !c.error;
  Object.assign(I, { menu: m.data || [], contracts: c.data || [], dels: d.data || [], logs: l.data || [], reports: r.data || [], projects: p.data || [] });
  I.loaded = true;
}
async function save(table, list, doc) {
  if (I.ctx.demo) {
    if (doc.id && I[list].some((x) => x.id === doc.id)) { const x = I[list].find((r) => r.id === doc.id); Object.assign(x, doc); return x; }
    const x = { ...doc, id: doc.id || rid(table.slice(6, 8) || 'x') }; I[list].unshift(x); return x;
  }
  const exists = doc.id && I[list].some((x) => x.id === doc.id);
  const q = exists ? I.ctx.sb.from(table).update(doc).eq('id', doc.id).select().single() : I.ctx.sb.from(table).insert(doc).select().single();
  const { data, error } = await q; if (error) throw new Error(error.message);
  const i = I[list].findIndex((r) => r.id === data.id); if (i >= 0) I[list][i] = data; else I[list].unshift(data); return data;
}
async function insertMany(table, list, rows) {
  if (I.ctx.demo) { const xs = rows.map((r) => ({ ...r, id: rid('id') })); I[list].push(...xs); return xs; }
  const { data, error } = await I.ctx.sb.from(table).insert(rows).select(); if (error) throw new Error(error.message);
  I[list].push(...data); return data;
}
async function remove(table, list, id) {
  if (!I.ctx.demo) { const { error } = await I.ctx.sb.from(table).delete().eq('id', id); if (error) throw new Error(error.message); }
  I[list] = I[list].filter((x) => x.id !== id);
}

/* ---------- 便利 ---------- */
const menuOf = (id) => I.menu.find((m) => m.id === id) || null;
const projOf = (id) => I.projects.find((p) => p.id === id) || null;
const conOf = (id) => I.contracts.find((c) => c.id === id) || null;
const nameOf = (c) => projOf(c?.project_id)?.client_name || '（参加企業が見つからない）';
const delsOf = (cid) => I.dels.filter((d) => d.contract_id === cid).sort((a, b) => a.due_on.localeCompare(b.due_on));
const logsOf = (cid) => I.logs.filter((l) => l.contract_id === cid).sort((a, b) => b.worked_on.localeCompare(a.worked_on));
const intelMenus = () => I.menu.filter((m) => m.family === 'インテリジェンス');
const live = () => I.contracts.filter((c) => c.status !== '取り消し');
const curCon = () => conOf(I.cid) || live().find((c) => c.status === '契約中') || live()[0] || null;
const opts = (arr, v) => arr.map((x) => { const [val, lab] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(val)}"${String(val) === String(v ?? '') ? ' selected' : ''}>${esc(lab)}</option>`; }).join('');
const hrs = (h) => `${Number(h || 0).toLocaleString('ja-JP', { maximumFractionDigits: 1 })}時間`;
const stCls = (s) => ({ 契約中: 'ok', 準備中: 'wait', 終了: 'end', 取り消し: 'end' }[s] || '');
function flash(msg) { I.msg = msg; const n = $('#inMsg'); if (n) n.textContent = msg; }

/* ---------- 画面 ---------- */
function kpis() {
  const rv = R.revenue(I.contracts);
  const late = live().filter((c) => c.status === '契約中').flatMap((c) => R.progress(delsOf(c.id)).late).length;
  const monthH = I.logs.filter((l) => R.ym(l.worked_on) === R.ym(T())).reduce((t, l) => t + Number(l.hours || 0), 0);
  const ex = R.expenses(I.logs);
  const k = (v, l, warn) => `<div class="kpi${warn ? ' warn' : ''}"><b>${v}</b><span>${l}</span></div>`;
  return `<div class="kpis">${k(`${rv.count}<small>社</small>`, 'インテリジェンス 契約中')}${k(R.yen(rv.monthly), '月額の合計（税別）')}${k(R.yen(rv.yearly), '1年分（税別）')}${k(`${late}<small>件</small>`, '期限を過ぎた納品', late > 0)}${k(hrs(Math.round(monthH * 10) / 10), '今月の有事対応')}${k(R.yen(ex.unbilled), '未請求の実費（税別）', ex.unbilled > 0)}</div>`;
}

function menuView() {
  const rows = [...I.menu].sort((a, b) => a.sort - b.sort);
  const im = intelMenus();
  const tierRows = [
    ['月額（税別）', (m) => R.yen(m.price_yen), 'num'],
    ['1年分（税別）', (m) => R.yen(R.annualYen(m)), 'num'],
    ...['アドバイス', '講演会', '報告', 'ヒアリング', '視察ミッション'].map((k) => [k === '報告' ? '概況報告＋個別レポート' : k, (m) => { const it = (m.items || []).filter((i) => i.kind === k); return it.length ? it.map((i) => `${esc(R.itemTimes(i))}${/(\d+)ページ/.test(i.label) ? `・${R.pagesOf(i.label)}ページ` : ''}`).join('<br>') : '<span class="no">—</span>'; }, 'txt']),
    ['有事対応の上限', (m) => (m.crisis_hours ? `月${m.crisis_hours}時間` : '<span class="no">—</span>'), 'num'],
  ];
  return `<section class="insec">
    <h2 class="sech">メニュー表（すべて税別）</h2>
    <p class="note">まるごと海外事業部で売っているものの一覧。インテリジェンスは<b>2×2海外調査に参加した企業の上位メニュー</b>で、単独では売らない（年間契約）。${W() ? '値段や中身を変えたら、ここで直す（契約済みの企業の金額は変わらない）。' : '直すのは SandBoxConnections。'}</p>
    <div class="tscroll"><table class="intab"><thead><tr><th>種類</th><th>メニュー</th><th>値段</th><th>単位</th><th>1年分</th><th>中身</th><th>状態</th>${W() ? '<th></th>' : ''}</tr></thead><tbody>
    ${rows.map((m) => `<tr class="${m.status === '停止' ? 'off' : ''}"><td>${esc(m.family)}</td><th scope="row">${esc(m.name)}</th><td class="num">${R.yen(m.price_yen)}</td><td>${esc(m.unit)}${m.min_months ? `<small>（${m.min_months}か月）</small>` : ''}</td><td class="num">${m.unit === '一式' ? '' : R.yen(R.annualYen(m))}</td>
      <td>${esc(m.summary)}${(m.items || []).length ? `<ul class="initems">${m.items.map((i) => `<li>${esc(i.label)}：${esc(R.itemTimes(i))}${i.cost_yen ? `<small>（原価 ${R.yen(i.cost_yen)}）</small>` : ''}</li>`).join('')}${m.crisis_hours ? `<li>有事対応：月${m.crisis_hours}時間まで（実費は別に請求）</li>` : ''}</ul>` : ''}${m.note ? `<p class="note">${esc(m.note)}</p>` : ''}</td>
      <td><span class="instat ${m.status === '販売中' ? 'ok' : m.status === '準備中' ? 'wait' : 'end'}">${esc(m.status)}</span></td>${W() ? `<td><button class="btn sm" data-inmenu="${esc(m.id)}">直す</button></td>` : ''}</tr>`).join('')}
    </tbody></table></div>
    ${W() ? '<p><button class="btn" data-inmenu="">＋ メニューを足す</button></p>' : ''}
    ${im.length ? `<h3>インテリジェンスの3段階（くらべる）</h3>
    <div class="tscroll"><table class="intab tiers"><thead><tr><th></th>${im.map((m) => `<th>${esc(m.name.replace('インテリジェンス ', ''))}</th>`).join('')}</tr></thead><tbody>
    ${tierRows.map(([lab, f, cls]) => `<tr><th scope="row">${esc(lab)}</th>${im.map((m) => `<td class="${cls}">${f(m)}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div>
    <p class="note">未決（要確認）：有事対応の時間の上限と原価・対象国の数。上限は契約ごとに「月ごと」か「年間（上限×12）」で数えられる。渡航費などの実費は別に請求する。</p>` : ''}
  </section>`;
}

function contractCard(c) {
  const m = menuOf(c.menu_id); const ds = delsOf(c.id); const pg = R.progress(ds);
  return `<article class="incard" data-incid="${esc(c.id)}">
    <div class="inhead"><h3>${esc(nameOf(c))}</h3><span class="instat ${stCls(c.status)}">${esc(c.status)}</span></div>
    <p class="inmeta">${esc(m?.name || c.menu_id)}｜月${R.yen(c.monthly_yen)}（税別・1年 ${R.yen(c.monthly_yen * 12)}）｜${esc(c.starts_on)} 〜 ${esc(c.ends_on)}${c.signed_on ? `｜締結 ${esc(c.signed_on)}` : '｜<b>未締結</b>'}</p>
    <p class="inmeta">見ておく国：${esc((c.countries || []).join('・') || '未設定')}｜品目・仕入先：${esc(c.watch_items || '未設定')}</p>
    <div class="inprog" role="img" aria-label="納品 ${pg.done}／${pg.total}件"><i style="width:${(pg.rate * 100).toFixed(0)}%"></i></div>
    <p class="inmeta">納品 <b>${pg.done}／${pg.total}件</b>${pg.late.length ? `｜<span class="inlate">期限切れ ${pg.late.length}件</span>` : ''}${pg.soon.length ? `｜30日以内 ${pg.soon.length}件` : ''}${pg.next ? `｜次：${esc(pg.next.due_on)} ${esc(pg.next.label)}` : ''}</p>
    ${c.note ? `<p class="note">${esc(c.note)}</p>` : ''}
    <div class="row">${W() ? `<button class="btn sm" data-inedit="${esc(c.id)}">契約を直す</button>` : ''}<button class="btn sm" data-insel="${esc(c.id)}" data-ingo="crisis">有事対応</button><button class="btn sm" data-insel="${esc(c.id)}" data-ingo="report">概況報告</button></div>
    <details${I.cid === c.id ? ' open' : ''}><summary>納品の予定（${ds.length}件）</summary>
    ${ds.length ? `<div class="tscroll"><table class="intab dl"><thead><tr><th>期限</th><th>種類</th><th>中身</th><th>済んだ日</th><th>原価（税別）</th><th>要点のメモ</th>${W() ? '<th></th>' : ''}</tr></thead><tbody>
    ${ds.map((d) => `<tr data-indel="${esc(d.id)}" class="${d.done_on ? 'done' : d.due_on < T() ? 'late' : ''}"><td class="num">${esc(d.due_on)}</td><td>${esc(d.kind)}</td><td>${esc(d.label)}</td>
      ${W() ? `<td><input type="date" class="inDone" value="${esc(d.done_on || '')}" aria-label="済んだ日"></td><td><input type="number" class="inCost" min="0" step="10000" value="${esc(d.cost_yen ?? '')}" aria-label="原価"></td><td><textarea class="inNote" rows="1" maxlength="300" aria-label="要点のメモ" placeholder="聞いたこと・助言の要点（個人の名前は書かない）">${esc(d.note || '')}</textarea></td><td><button class="btn sm" data-indsave="${esc(d.id)}">保存</button></td>`
        : `<td class="num">${esc(d.done_on || '—')}</td><td class="num">${d.cost_yen != null ? R.yen(d.cost_yen) : ''}</td><td>${esc(d.note || '')}</td>`}</tr>`).join('')}
    </tbody></table></div>` : `<p class="note">まだ予定がない。${W() ? `<button class="btn sm" data-ingen="${esc(c.id)}">メニューの中身から1年分の予定を作る</button>` : ''}</p>`}
    ${W() && ds.length ? `<p><button class="btn sm ghost" data-inadddel="${esc(c.id)}">＋ 予定を1つ足す</button></p>` : ''}
    </details>
  </article>`;
}
function contractsView() {
  const cs = [...I.contracts].sort((a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status) || b.starts_on.localeCompare(a.starts_on));
  const order = ['契約中', '準備中', '終了', '取り消し'];
  return `<section class="insec"><h2 class="sech">契約と納品の予定</h2>
    <p class="note">参加企業ごとに1年の契約。契約書を締結した日を入れてから「契約中」にする。予定はメニューの中身から作り、済んだら日付を入れる。${W() ? '' : '直すのは SandBoxConnections。'}</p>
    ${W() ? `<p><button class="btn primary" data-inedit="">＋ 契約を作る</button></p>` : ''}
    ${cs.length ? order.filter((s) => cs.some((c) => c.status === s)).map((s) => `<h3>${esc(s)}</h3><div class="ingrid">${cs.filter((c) => c.status === s).map(contractCard).join('')}</div>`).join('') : '<p class="note">まだ契約がない。</p>'}
  </section>`;
}

function pickBar(view) {
  const cs = live();
  if (!cs.length) return '<p class="note">契約がまだない。「契約と納品の予定」で作る。</p>';
  const c = curCon();
  return `<div class="inpick"><label class="f" for="inPick">企業</label><select id="inPick" data-inpick="${view}">${opts(cs.map((x) => [x.id, `${nameOf(x)}（${menuOf(x.menu_id)?.name.replace('インテリジェンス ', '') || ''}・${x.status}）`]), c?.id)}</select></div>`;
}
function chart(u) {
  const ms = u.months; const max = Math.max(u.capMonth || 0, ...ms.map((m) => m.hours), 1);
  const w = 640, h = 180, pad = 28, bw = (w - pad * 2) / ms.length;
  const y = (v) => h - 24 - (v / max) * (h - 44);
  const bars = ms.map((m, i) => `<g><rect x="${(pad + i * bw + bw * 0.18).toFixed(1)}" y="${y(m.hours).toFixed(1)}" width="${(bw * 0.64).toFixed(1)}" height="${(h - 24 - y(m.hours)).toFixed(1)}" rx="3" class="${u.mode === '月ごと' && u.capMonth && m.hours > u.capMonth ? 'over' : ''}"><title>${m.ym}：${m.hours}時間</title></rect>${m.hours ? `<text x="${(pad + i * bw + bw / 2).toFixed(1)}" y="${(y(m.hours) - 4).toFixed(1)}" text-anchor="middle" class="v">${m.hours}</text>` : ''}<text x="${(pad + i * bw + bw / 2).toFixed(1)}" y="${h - 8}" text-anchor="middle">${+m.ym.slice(5)}月</text></g>`).join('');
  const cap = u.mode === '月ごと' && u.capMonth ? `<line x1="${pad}" x2="${w - pad}" y1="${y(u.capMonth)}" y2="${y(u.capMonth)}" class="cap"/><text x="${w - pad}" y="${y(u.capMonth) - 4}" text-anchor="end" class="capl">上限 月${u.capMonth}時間</text>` : '';
  return `<svg class="inchart" viewBox="0 0 ${w} ${h}" role="img" aria-label="月ごとの有事対応の時間">${bars}${cap}</svg>`;
}
function crisisView() {
  const c = curCon(); if (!c) return `<section class="insec"><h2 class="sech">有事対応</h2>${pickBar('crisis')}</section>`;
  const u = R.crisisUsage(c, I.logs); const ls = logsOf(c.id); const ex = R.expenses(ls);
  const meter = u.cap > 0 ? `<div class="inmeter${u.over ? ' over' : ''}"><i style="width:${Math.min(100, u.rate * 100).toFixed(0)}%"></i></div>` : '';
  return `<section class="insec"><h2 class="sech">有事対応（時間と実費）</h2>
    ${pickBar('crisis')}
    <p class="note">仕入先の視察・当該国と周辺国の調査渡航・大使館などへの連絡・代わりの手立ての提案など。<b>実費（渡航費など）は別に請求</b>する。上限の数え方は契約ごとに「月ごと」か「年間（上限×12）」。</p>
    <div class="inuse"><div><span class="f">${u.mode === '年間' ? 'この契約の1年' : '今月'}（${esc(u.mode)}で数える）</span><b>${hrs(u.used)}</b><span> ／ 上限 ${u.cap ? hrs(u.cap) : 'なし'}</span>${meter}
      <p class="${u.over ? 'inlate' : 'note'}">${u.cap === 0 ? (u.used > 0 ? 'このプランには有事対応が含まれていない。対応した分は別に相談する' : 'このプランには有事対応が含まれていない') : u.over ? `上限を ${hrs(-u.left)} こえている。企業に伝えて、こえた分の扱いを決める` : `残り ${hrs(u.left)}`}</p></div>
      <div><span class="f">実費（税別）</span><b>${R.yen(ex.unbilled)}</b><span> 未請求（合計 ${R.yen(ex.total)}）</span>
      ${ex.unbilledRows.length ? `<p class="row"><button class="btn sm" data-incsv="${esc(c.id)}">未請求の実費をCSVで</button>${W() ? `<button class="btn sm" data-inbill="${esc(c.id)}">未請求をすべて「請求した」にする</button>` : ''}</p>` : ''}</div></div>
    ${chart(u)}
    ${W() ? `<form id="inLogForm" class="inlog"><div><label class="f" for="inLogDay">日</label><input id="inLogDay" type="date" value="${esc(T() > c.ends_on ? c.ends_on : T() < c.starts_on ? c.starts_on : T())}" min="${esc(c.starts_on)}" max="${esc(c.ends_on)}" required></div>
      <div><label class="f" for="inLogH">時間</label><input id="inLogH" type="number" min="0.5" max="24" step="0.5" required placeholder="例：3.5"></div>
      <div class="wide"><label class="f" for="inLogWhat">中身</label><input id="inLogWhat" maxlength="300" required placeholder="例：仕入先の国の港湾ストの影響を調べ、代わりの港を提案（個人の名前は書かない）"></div>
      <div><label class="f" for="inLogExp">実費（税別・円）</label><input id="inLogExp" type="number" min="0" step="1000" value="0"></div>
      <div><label class="f" for="inLogExpN">実費のメモ</label><input id="inLogExpN" maxlength="120" placeholder="例：航空券・宿"></div>
      <div class="go"><button class="btn primary" type="submit">記録する</button></div></form>` : ''}
    <div class="tscroll"><table class="intab"><thead><tr><th>日</th><th>時間</th><th>中身</th><th>実費（税別）</th><th>請求した日</th>${W() ? '<th></th>' : ''}</tr></thead><tbody>
    ${ls.map((l) => `<tr><td class="num">${esc(l.worked_on)}</td><td class="num">${esc(l.hours)}</td><td>${esc(l.what)}</td><td class="num">${Number(l.expense_yen) ? `${R.yen(l.expense_yen)}${l.expense_note ? `<small>（${esc(l.expense_note)}）</small>` : ''}` : ''}</td><td class="num">${esc(l.billed_on || (Number(l.expense_yen) ? 'まだ' : ''))}</td>${W() ? `<td><button class="btn sm ghost" data-inlogdel="${esc(l.id)}" aria-label="${esc(l.worked_on)}の記録を消す">消す</button></td>` : ''}</tr>`).join('') || `<tr><td colspan="${W() ? 6 : 5}" class="note">まだ記録がない</td></tr>`}
    </tbody></table></div></section>`;
}

// ---- Markdown を画面に（見出し・箇条書き・表だけ） ----
function md2html(md) {
  const out = []; let list = 0; let table = null;
  const close = () => { while (list > 0) { out.push('</ul>'); list--; } if (table) { out.push(`<table class="intab">${table.join('')}</table>`); table = null; } };
  for (const raw of String(md || '').split('\n')) {
    const line = raw.replace(/\s+$/, '');
    if (/^\|/.test(line)) {
      if (list) { while (list > 0) { out.push('</ul>'); list--; } }
      if (/^\|\s*:?-/.test(line)) continue;
      const cells = line.replace(/^\||\|$/g, '').split('|').map((x) => esc(x.trim()));
      if (!table) table = [`<thead><tr>${cells.map((x) => `<th>${x}</th>`).join('')}</tr></thead>`]; else table.push(`<tr>${cells.map((x, i) => `<td${i === 1 ? ' class="num"' : ''}>${x}</td>`).join('')}</tr>`);
      continue;
    }
    if (table) { out.push(`<table class="intab">${table.join('')}</table>`); table = null; }
    const m = line.match(/^(\s*)[-・]\s+(.*)$/);
    if (m) { const depth = m[1].length >= 2 ? 2 : 1; while (list < depth) { out.push('<ul>'); list++; } while (list > depth) { out.push('</ul>'); list--; } out.push(`<li>${esc(m[2])}</li>`); continue; }
    close();
    if (!line.trim()) continue;
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) out.push(`<h${Math.min(6, h[1].length + 2)}>${esc(h[2])}</h${Math.min(6, h[1].length + 2)}>`);
    else if (/^---+$/.test(line)) out.push('<hr>');
    else out.push(`<p>${esc(line)}</p>`);
  }
  close();
  return out.join('');
}
function reportView() {
  const c = curCon(); if (!c) return `<section class="insec"><h2 class="sech">概況報告</h2>${pickBar('report')}</section>`;
  const ds = delsOf(c.id); const reps = ds.filter((d) => d.kind === '報告');
  const rs = I.reports.filter((r) => r.contract_id === c.id);
  const cur = rs.find((r) => r.id === I.rid) || rs[0] || null;
  return `<section class="insec"><h2 class="sech">概況報告（下書きから納品まで）</h2>
    ${pickBar('report')}
    <p class="note">下書きは、この企業の<b>調査の記録・店頭の価格・業界の概況・確認済みのAIの下調べ・有事対応・ヒアリングの要点</b>から作る（期間の中のものだけ）。数字と出典を人が確かめ、「確認済み」→「納品済み」にする。AIの下調べは確認済みのものだけを使う。</p>
    ${reps.length ? `<div class="tscroll"><table class="intab"><thead><tr><th>報告</th><th>期間</th><th>期限</th><th>下書き</th>${W() ? '<th></th>' : ''}</tr></thead><tbody>
    ${reps.map((d) => { const [f, t] = R.reportPeriod(c, ds, d); const r = rs.find((x) => x.deliverable_id === d.id); return `<tr><td>${esc(d.label)}</td><td class="num">${esc(f)} 〜 ${esc(t)}</td><td class="num">${esc(d.due_on)}${d.done_on ? `<small>（済み ${esc(d.done_on)}）</small>` : ''}</td><td>${r ? `<button class="btn sm" data-inrep="${esc(r.id)}">${esc(r.status)}を開く</button>` : '—'}</td>${W() ? `<td><button class="btn sm${r ? ' ghost' : ''}" data-indraft="${esc(d.id)}">${r ? '作り直す' : '下書きを作る'}</button></td>` : ''}</tr>`; }).join('')}
    </tbody></table></div>` : '<p class="note">報告の予定がまだない（「契約と納品の予定」で予定を作る）。</p>'}
    ${W() ? `<p class="row"><button class="btn sm" data-inbrief="${esc(c.id)}">AIで国の概況を下調べ（出典つき・確認してから使う）</button></p>` : ''}
    ${cur ? `<div class="inrep"><div class="inrepbar"><b>${esc(cur.title)}</b>${W() ? `<select id="inRepSt" aria-label="状態">${opts(['下書き', '確認済み', '納品済み'], cur.status)}</select><button class="btn sm primary" data-inrepsave="${esc(cur.id)}">保存</button>` : `<span class="instat">${esc(cur.status)}</span>`}<button class="btn sm" data-incopy="${esc(cur.id)}">文をコピー</button><button class="btn sm" data-inmd="${esc(cur.id)}">Markdownで保存</button></div>
      <div class="inrepcols">${W() ? `<textarea id="inRepBody" rows="24" maxlength="20000" aria-label="報告の本文（Markdown）">${esc(cur.body)}</textarea>` : ''}<div class="inprev" id="inPrev">${md2html(cur.body)}</div></div></div>` : ''}
  </section>`;
}

function render() {
  const root = $('#inRoot'); if (!root) return;
  if (!I.ready) { root.innerHTML = '<p class="note">データベースの更新（<code>supabase/v27_intel.sql</code>）がまだ流れていない。管理者が流すと使える。</p>'; return; }
  root.innerHTML = `${kpis()}
    <nav class="inviews" aria-label="表示の切り替え">${VIEWS.map(([k, l]) => `<button type="button" class="chip" data-inview="${k}" aria-pressed="${I.view === k}">${l}</button>`).join('')}</nav>
    <p class="note" id="inMsg" role="status">${esc(I.msg)}</p>
    ${I.view === 'menu' ? menuView() : I.view === 'contracts' ? contractsView() : I.view === 'crisis' ? crisisView() : reportView()}`;
  const prev = $('#inPrev'); const body = $('#inRepBody');
  if (body && prev) body.addEventListener('input', () => { prev.innerHTML = md2html(body.value); });
}

/* ---------- ダイアログ ---------- */
function dlg(id, label) {
  let d = document.getElementById(id);
  if (!d) { d = document.createElement('dialog'); d.id = id; d.className = 'wide'; d.setAttribute('aria-label', label); document.body.appendChild(d); }
  return d;
}
function itemRow(it = {}) {
  return `<tr><td><select class="miKind" aria-label="種類">${opts(R.KINDS, it.kind || 'その他')}</select></td><td><input class="miLabel" maxlength="80" value="${esc(it.label || '')}" aria-label="中身"></td>
    <td><select class="miHow" aria-label="回数の決め方">${opts([['per', '年に○回'], ['every', '○か月ごと']], it.every_months ? 'every' : 'per')}</select></td><td><input class="miN" type="number" min="1" max="12" value="${esc(it.every_months || it.per_year || 1)}" aria-label="回数・か月"></td>
    <td><input class="miCost" type="number" min="0" step="10000" value="${esc(it.cost_yen ?? '')}" aria-label="原価"></td><td><button type="button" class="btn sm ghost" data-midel aria-label="この行を消す">×</button></td></tr>`;
}
function openMenu(id) {
  const m = id ? menuOf(id) : { id: '', family: 'インテリジェンス', name: '', price_yen: null, unit: '一式', min_months: null, summary: '', items: [], crisis_hours: null, status: '準備中', sort: (Math.max(0, ...I.menu.map((x) => x.sort)) + 10), note: '' };
  const d = dlg('dInMenu', 'メニューを直す');
  d.innerHTML = `<form id="inMenuForm" method="dialog"><div class="dhead"><h2>${id ? 'メニューを直す' : 'メニューを足す'}</h2><button class="btn" type="button" data-inclose aria-label="閉じる">×</button></div>
    <div class="form">
      ${id ? '' : '<div><label class="f" for="mId">記号（英小文字・数字）</label><input id="mId" required pattern="[a-z0-9_]{2,30}" placeholder="例：intel100"></div>'}
      <div><label class="f" for="mFam">種類</label><select id="mFam">${opts(FAMILIES, m.family)}</select></div>
      <div class="wide"><label class="f" for="mName">名前</label><input id="mName" required maxlength="60" value="${esc(m.name)}"></div>
      <div><label class="f" for="mPrice">値段（税別・円。空＝見積もり）</label><input id="mPrice" type="number" min="0" step="10000" value="${esc(m.price_yen ?? '')}"></div>
      <div><label class="f" for="mUnit">単位</label><select id="mUnit">${opts(['一式', '月額', '年額'], m.unit)}</select></div>
      <div><label class="f" for="mMin">月額の契約の長さ（か月）</label><input id="mMin" type="number" min="1" max="60" value="${esc(m.min_months ?? '')}"></div>
      <div><label class="f" for="mCrisis">有事対応の上限（月の時間）</label><input id="mCrisis" type="number" min="0" max="1000" value="${esc(m.crisis_hours ?? '')}"></div>
      <div><label class="f" for="mSt">状態</label><select id="mSt">${opts(['販売中', '準備中', '停止'], m.status)}</select></div>
      <div><label class="f" for="mSort">並び順</label><input id="mSort" type="number" value="${esc(m.sort)}"></div>
      <div class="wide"><label class="f" for="mSum">説明</label><textarea id="mSum" rows="2" maxlength="300">${esc(m.summary)}</textarea></div>
      <div class="wide"><span class="f">含まれるもの（契約したとき、ここから1年分の予定を作る）</span>
        <div class="tscroll"><table class="intab"><thead><tr><th>種類</th><th>中身</th><th>回数</th><th>数</th><th>原価（税別）</th><th></th></tr></thead><tbody id="mItems">${(m.items || []).map(itemRow).join('')}</tbody></table></div>
        <button type="button" class="btn sm" data-miadd>＋ 行を足す</button></div>
      <div class="wide"><label class="f" for="mNote">メモ（要確認のことなど）</label><textarea id="mNote" rows="2" maxlength="300">${esc(m.note)}</textarea></div>
    </div>
    <p class="note">変えても、すでに結んだ契約の金額と予定は変わらない。</p>
    <p class="row"><button class="btn primary" type="submit">保存</button><span class="note" id="mMsg" role="status"></span></p></form>`;
  d.showModal();
  d.onclick = (e) => {
    if (e.target.closest('[data-inclose]')) d.close();
    if (e.target.closest('[data-miadd]')) $('#mItems', d).insertAdjacentHTML('beforeend', itemRow());
    const x = e.target.closest('[data-midel]'); if (x) x.closest('tr').remove();
  };
  $('#inMenuForm', d).onsubmit = async (e) => {
    e.preventDefault();
    const num = (v) => (v === '' ? null : Number(v));
    const items = [...d.querySelectorAll('#mItems tr')].map((tr) => { const n = Number($('.miN', tr).value) || 1; const it = { kind: $('.miKind', tr).value, label: $('.miLabel', tr).value.trim() }; if ($('.miHow', tr).value === 'every') it.every_months = n; else it.per_year = n; const cst = num($('.miCost', tr).value); if (cst != null) it.cost_yen = cst; return it; }).filter((it) => it.label);
    const doc = { id: id || $('#mId', d).value.trim(), family: $('#mFam', d).value, name: $('#mName', d).value.trim(), price_yen: num($('#mPrice', d).value), unit: $('#mUnit', d).value, min_months: num($('#mMin', d).value), crisis_hours: num($('#mCrisis', d).value), status: $('#mSt', d).value, sort: Number($('#mSort', d).value) || 0, summary: $('#mSum', d).value.trim(), items, note: $('#mNote', d).value.trim(), updated_by: I.ctx.email(), updated_at: new Date().toISOString() };
    if (!id && I.menu.some((x) => x.id === doc.id)) { $('#mMsg', d).textContent = 'その記号はもう使われている'; return; }
    try { await save('service_menu', 'menu', doc); d.close(); flash(`メニュー「${doc.name}」を保存した`); render(); } catch (err) { $('#mMsg', d).textContent = '保存できなかった：' + err.message; }
  };
}
function openContract(id) {
  const im = intelMenus(); if (!im.length) { flash('インテリジェンスのメニューがない（メニュー表で足す）'); return; }
  const c = id ? conOf(id) : { id: '', project_id: '', menu_id: im[0].id, monthly_yen: im[0].price_yen || 0, starts_on: T(), status: '準備中', signed_on: null, countries: [], watch_items: '', crisis_cap_hours: im[0].crisis_hours || 0, crisis_cap_mode: '月ごと', note: '' };
  const ps = [...I.projects].sort((a, b) => a.client_name.localeCompare(b.client_name, 'ja'));
  const d = dlg('dInCon', 'インテリジェンスの契約');
  d.innerHTML = `<form id="inConForm" method="dialog"><div class="dhead"><h2>${id ? '契約を直す' : '契約を作る'}</h2><button class="btn" type="button" data-inclose aria-label="閉じる">×</button></div>
    <p class="note">インテリジェンスは2×2海外調査の上位メニュー。参加企業から選ぶ。期間は開始日から1年（終了日は自動）。契約書を締結した日を入れてから「契約中」にする。</p>
    <div class="form">
      <div class="wide"><label class="f" for="cPj">参加企業</label><select id="cPj" required><option value="">選ぶ</option>${opts(ps.map((p) => [p.id, `${p.client_name}${p.country ? `（${p.country}）` : ''}`]), c.project_id)}</select></div>
      <div><label class="f" for="cMenu">メニュー</label><select id="cMenu">${opts(im.map((m) => [m.id, m.name]), c.menu_id)}</select></div>
      <div><label class="f" for="cYen">月額（税別・円）</label><input id="cYen" type="number" min="0" step="10000" required value="${esc(c.monthly_yen)}"><small id="cYenY"></small></div>
      <div><label class="f" for="cFrom">開始日</label><input id="cFrom" type="date" required value="${esc(c.starts_on)}"><small id="cTo"></small></div>
      <div><label class="f" for="cSigned">契約書を締結した日</label><input id="cSigned" type="date" value="${esc(c.signed_on || '')}"></div>
      <div><label class="f" for="cSt">状態</label><select id="cSt">${opts(STATUSES, c.status)}</select></div>
      <div class="wide"><label class="f" for="cCty">見ておく国（「・」か「,」で区切る・10か国まで）</label><input id="cCty" maxlength="200" value="${esc((c.countries || []).join('・'))}" placeholder="例：タイ・ベトナム・中国"></div>
      <div class="wide"><label class="f" for="cItems">見ておく調達品目・仕入先の国・取引先の業種（個人の名前は書かない）</label><textarea id="cItems" rows="2" maxlength="300" placeholder="例：ガラス瓶（中国から輸入）・ゆず果汁・タイの輸入者と物流">${esc(c.watch_items)}</textarea></div>
      <div><label class="f" for="cCap">有事対応の上限（月の時間）</label><input id="cCap" type="number" min="0" max="1000" value="${esc(c.crisis_cap_hours)}"></div>
      <div><label class="f" for="cMode">上限の数え方</label><select id="cMode">${opts([['月ごと', '月ごと（使わなかった時間は繰り越さない）'], ['年間', '年間（上限×12 を1年でまとめて使う）']], c.crisis_cap_mode)}</select></div>
      <div class="wide"><label class="f" for="cNote">メモ（契約書・請求・入金）</label><input id="cNote" maxlength="300" value="${esc(c.note)}"></div>
    </div>
    ${id ? '' : '<label class="chk"><input type="checkbox" id="cGen" checked> メニューの中身から1年分の納品の予定を作る</label>'}
    <p class="row"><button class="btn primary" type="submit">保存</button>${id && W() ? `<button class="btn ghost" type="button" data-incondel="${esc(id)}">取り消しにする</button>` : ''}<span class="note" id="cMsg" role="status"></span></p></form>`;
  d.showModal();
  const sync = (fromMenu) => {
    const m = menuOf($('#cMenu', d).value);
    if (fromMenu && m) { $('#cYen', d).value = m.price_yen ?? 0; $('#cCap', d).value = m.crisis_hours ?? 0; }
    $('#cYenY', d).textContent = `1年 ${R.yen(Number($('#cYen', d).value || 0) * 12)}（税込の目安 ${R.yen(Math.round(Number($('#cYen', d).value || 0) * 12 * 1.1))}）`;
    $('#cTo', d).textContent = `終了 ${R.oneYear($('#cFrom', d).value || T())}`;
  };
  sync(false);
  $('#cMenu', d).onchange = () => sync(true); $('#cYen', d).oninput = () => sync(false); $('#cFrom', d).onchange = () => sync(false);
  d.onclick = async (e) => {
    if (e.target.closest('[data-inclose]')) d.close();
    if (e.target.closest('[data-incondel]')) { try { await save('intel_contracts', 'contracts', { id, status: '取り消し' }); d.close(); flash('契約を取り消しにした'); render(); } catch (err) { $('#cMsg', d).textContent = err.message; } }
  };
  $('#inConForm', d).onsubmit = async (e) => {
    e.preventDefault();
    const countries = $('#cCty', d).value.split(/[・,、，\s]+/).map((x) => x.trim()).filter(Boolean).slice(0, 10);
    const doc = { project_id: $('#cPj', d).value, menu_id: $('#cMenu', d).value, monthly_yen: Number($('#cYen', d).value || 0), starts_on: $('#cFrom', d).value, signed_on: $('#cSigned', d).value || null, status: $('#cSt', d).value, countries, watch_items: $('#cItems', d).value.trim(), crisis_cap_hours: Number($('#cCap', d).value || 0), crisis_cap_mode: $('#cMode', d).value, note: $('#cNote', d).value.trim() };
    if (!doc.project_id) { $('#cMsg', d).textContent = '参加企業を選んでください'; return; }
    if (doc.status === '契約中' && !doc.signed_on) { $('#cMsg', d).textContent = '契約書を締結した日を入れてから「契約中」にしてください'; return; }
    doc.ends_on = R.oneYear(doc.starts_on);
    if (id) doc.id = id; else doc.created_by = I.ctx.email();
    try {
      const saved = await save('intel_contracts', 'contracts', doc);
      if (!id && $('#cGen', d)?.checked) await insertMany('intel_deliverables', 'dels', R.schedule(saved, menuOf(saved.menu_id)).map((x) => ({ ...x, contract_id: saved.id })));
      I.cid = saved.id; d.close(); flash(`「${nameOf(saved)}」の契約を保存した`); render();
    } catch (err) { $('#cMsg', d).textContent = '保存できなかった：' + err.message; }
  };
}
function openAddDel(cid) {
  const c = conOf(cid); const d = dlg('dInDel', '予定を足す');
  d.innerHTML = `<form id="inDelForm" method="dialog"><div class="dhead"><h2>予定を1つ足す</h2><button class="btn" type="button" data-inclose aria-label="閉じる">×</button></div>
    <div class="form"><div><label class="f" for="dKind">種類</label><select id="dKind">${opts(R.KINDS, 'その他')}</select></div>
    <div class="wide"><label class="f" for="dLabel">中身</label><input id="dLabel" required maxlength="80"></div>
    <div><label class="f" for="dDue">期限</label><input id="dDue" type="date" required min="${esc(c.starts_on)}" max="${esc(c.ends_on)}" value="${esc(T() < c.starts_on ? c.starts_on : T() > c.ends_on ? c.ends_on : T())}"></div></div>
    <p class="row"><button class="btn primary" type="submit">足す</button><span class="note" id="dMsg" role="status"></span></p></form>`;
  d.showModal(); d.onclick = (e) => { if (e.target.closest('[data-inclose]')) d.close(); };
  $('#inDelForm', d).onsubmit = async (e) => {
    e.preventDefault();
    try { await insertMany('intel_deliverables', 'dels', [{ contract_id: cid, kind: $('#dKind', d).value, label: $('#dLabel', d).value.trim(), due_on: $('#dDue', d).value }]); I.cid = cid; d.close(); render(); } catch (err) { $('#dMsg', d).textContent = err.message; }
  };
}

/* ---------- 概況報告の下書き ---------- */
async function materials(c) {
  const p = projOf(c.project_id); const cs = c.countries?.length ? c.countries : [p?.country].filter(Boolean);
  if (I.ctx.demo) return { records: I.records.filter((r) => r.project_id === c.project_id), overviews: I.overviews.filter((o) => cs.includes(o.country)), obs: I.obs.filter((o) => o.project_id === c.project_id), briefs: [] };
  const sb = I.ctx.sb;
  const [r, o, b, ob] = await Promise.all([
    sb.from('research_records').select('country,city,place,findings,status,recorded_on,created_at').eq('project_id', c.project_id).order('recorded_on', { ascending: false }).limit(200),
    cs.length ? sb.from('market_overviews').select('country,industry,market,body,source').in('country', cs).limit(50) : Promise.resolve({ data: [] }),
    sb.from('research_briefs').select('id,project_id,topic_kind,country,subject,body,status,created_at').eq('project_id', c.project_id).eq('status', '確認済み'),
    sb.from('field_observations').select('product_name,store,city,country,price,currency,captured_at,created_at,review_status').eq('project_id', c.project_id).limit(500),
  ]);
  let briefs = [];
  if (b.data?.length) { const { plainText } = await import('./brief.js'); briefs = b.data.map((x) => ({ country: x.country, subject: x.subject, text: plainText(x) })); }
  return { records: r.data || [], overviews: o.data || [], obs: (ob.data || []).filter((x) => x.review_status !== '差し戻し'), briefs };
}
async function makeDraft(delId) {
  const del = I.dels.find((x) => x.id === delId); const c = conOf(del.contract_id); const ds = delsOf(c.id);
  flash('下書きを作っています…');
  try {
    const mt = await materials(c);
    const body = R.reportDraft({ contract: c, project: projOf(c.project_id), menu: menuOf(c.menu_id), period: R.reportPeriod(c, ds, del), del, dels: ds, logs: I.logs, ...mt });
    const old = I.reports.find((r) => r.deliverable_id === delId);
    const saved = await save('intel_reports', 'reports', { ...(old ? { id: old.id } : {}), contract_id: c.id, deliverable_id: delId, title: `${nameOf(c)}｜${del.label}`.slice(0, 80), body, status: '下書き', updated_by: I.ctx.email(), updated_at: new Date().toISOString() });
    I.rid = saved.id; flash('下書きを作った。数字と出典を確かめて直す'); render();
    document.getElementById('inRepBody')?.scrollIntoView({ block: 'start' });
  } catch (err) { flash('下書きを作れなかった：' + err.message); }
}
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
}

/* ---------- 操作 ---------- */
let wired = false;
function wire() {
  if (wired) return; wired = true;
  const root = document.getElementById('viewIntel');
  root.addEventListener('click', async (e) => {
    const t = (s) => e.target.closest(s);
    let x;
    if ((x = t('[data-inview]'))) { I.view = x.dataset.inview; I.msg = ''; render(); return; }
    if ((x = t('[data-inmenu]'))) { openMenu(x.dataset.inmenu); return; }
    if ((x = t('[data-inedit]'))) { openContract(x.dataset.inedit); return; }
    if ((x = t('[data-insel]'))) { I.cid = x.dataset.insel; I.view = x.dataset.ingo; I.msg = ''; render(); return; }
    if ((x = t('[data-ingen]'))) { const c = conOf(x.dataset.ingen); try { await insertMany('intel_deliverables', 'dels', R.schedule(c, menuOf(c.menu_id)).map((d) => ({ ...d, contract_id: c.id }))); I.cid = c.id; flash('1年分の予定を作った'); render(); } catch (err) { flash(err.message); } return; }
    if ((x = t('[data-inadddel]'))) { openAddDel(x.dataset.inadddel); return; }
    if ((x = t('[data-indsave]'))) {
      const tr = x.closest('tr'); const cost = $('.inCost', tr).value;
      try { const dd = I.dels.find((d) => d.id === x.dataset.indsave); I.cid = dd.contract_id; await save('intel_deliverables', 'dels', { id: dd.id, done_on: $('.inDone', tr).value || null, cost_yen: cost === '' ? null : Number(cost), note: $('.inNote', tr).value.trim(), updated_at: new Date().toISOString() }); flash(`「${dd.label}」を保存した`); render(); } catch (err) { flash('保存できなかった：' + err.message); }
      return;
    }
    if ((x = t('[data-inlogdel]'))) { try { await remove('intel_crisis_logs', 'logs', x.dataset.inlogdel); flash('記録を消した'); render(); } catch (err) { flash(err.message); } return; }
    if ((x = t('[data-incsv]'))) { const c = conOf(x.dataset.incsv); const rows = R.expenses(logsOf(c.id)).unbilledRows; download(`実費_${nameOf(c)}_${T()}.csv`, R.expenseCsv(rows, (id) => nameOf(conOf(id))), 'text/csv'); return; }
    if ((x = t('[data-inbill]'))) {
      const rows = R.expenses(logsOf(x.dataset.inbill)).unbilledRows;
      try { for (const l of rows) await save('intel_crisis_logs', 'logs', { id: l.id, billed_on: T() }); flash(`${rows.length}件を「請求した」にした（${T()}）`); render(); } catch (err) { flash(err.message); }
      return;
    }
    if ((x = t('[data-indraft]'))) { await makeDraft(x.dataset.indraft); return; }
    if ((x = t('[data-inrep]'))) { I.rid = x.dataset.inrep; render(); return; }
    if ((x = t('[data-inrepsave]'))) {
      try { await save('intel_reports', 'reports', { id: x.dataset.inrepsave, body: $('#inRepBody').value, status: $('#inRepSt').value, updated_by: I.ctx.email(), updated_at: new Date().toISOString() }); I.rid = x.dataset.inrepsave; flash('報告を保存した'); render(); } catch (err) { flash('保存できなかった：' + err.message); }
      return;
    }
    if ((x = t('[data-incopy]'))) { const r = I.reports.find((y) => y.id === x.dataset.incopy); const text = $('#inRepBody')?.value ?? r.body; try { await navigator.clipboard.writeText(text); flash('文をコピーした'); } catch { flash('コピーできなかった（本文を選んでコピーしてください）'); } return; }
    if ((x = t('[data-inmd]'))) { const r = I.reports.find((y) => y.id === x.dataset.inmd); download(`${r.title.replace(/[\\/:*?"<>|｜]/g, '_')}.md`, $('#inRepBody')?.value ?? r.body, 'text/markdown'); return; }
    if ((x = t('[data-inbrief]'))) {
      const c = conOf(x.dataset.inbrief); const p = projOf(c.project_id);
      try { const { openBriefs } = await import('./brief.js'); await openBriefs(I.ctx, p, c.countries?.length ? c.countries : [p.country].filter(Boolean)); } catch (err) { flash('AIの下調べを開けなかった：' + err.message); }
    }
  });
  root.addEventListener('change', (e) => {
    const p = e.target.closest('[data-inpick]'); if (p) { I.cid = p.value; I.rid = ''; I.msg = ''; render(); }
  });
  root.addEventListener('submit', async (e) => {
    if (e.target.id !== 'inLogForm') return;
    e.preventDefault();
    const c = curCon();
    const doc = { contract_id: c.id, worked_on: $('#inLogDay').value, hours: Number($('#inLogH').value), what: $('#inLogWhat').value.trim(), expense_yen: Number($('#inLogExp').value || 0), expense_note: $('#inLogExpN').value.trim(), billed_on: null, created_by: I.ctx.email() };
    if (doc.worked_on < c.starts_on || doc.worked_on > c.ends_on) { flash(`契約の期間（${c.starts_on} 〜 ${c.ends_on}）の中の日を入れてください`); return; }
    try { await save('intel_crisis_logs', 'logs', doc); I.cid = c.id; flash(`${doc.worked_on} ${doc.hours}時間を記録した`); render(); } catch (err) { flash('記録できなかった：' + err.message); }
  });
}

export async function show(ctx) {
  I.ctx = ctx; wire();
  const root = $('#inRoot'); if (!I.loaded && root) root.innerHTML = '<p class="note">読み込んでいます…</p>';
  try { await load(); } catch (err) { if (root) root.innerHTML = `<p class="note">読み込めなかった：${esc(err.message)}</p>`; return; }
  render();
}
export const _test = { md2html };
