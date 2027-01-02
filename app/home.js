// ホーム：今日やることと、締切が近いものだけを集める。押すとその画面が開く
// 数え方は各画面と同じ（参加企業の「今日の確認」・国内自治体案件の「締切が近い案件」・メンバーの承認待ち・新着候補・EC）
import { esc } from './worldmap.js';
import { isNetErr } from './net.js';
import { ROLES, forRole, rankItems, roleName, roleOk, shortNames } from './next_step.js';
import { homeCard, SHEET_CSS } from './company_sheet.js';
import { BIZ, MARK, cardLines, isWarn, nextCount, rowsOf } from './business.js';

const $ = (s, r = document) => r.querySelector(s);
const H = { ctx: null, wired: false, turn: 0, role: 'all', last: null };
const WD = ['日', '月', '火', '水', '木', '金', '土'];
// 担当がよく使う画面（岡本さんの表 v5 の「赤字＝今のアプリでできる部分」から）。学生担当は大学担当を兼ね、社内ツール（調査）と学生の管理画面（渡航手続き）の2つを使う。[行き先, 名前, 何をするか, preset]
const KANRI = 'https://ryugaku-admin-trial.netlify.app', KANRI_DEMO = 'https://ryugaku-admin-demo.netlify.app';   // 管理画面の置き場所が変わったら、ここだけ直す
const USE = {
  lead: [['社内ツール', [['intel', '契約と報告', '契約・請求の状況と、企業への報告を見る'], ['projects', 'コストと成果', '1社ごとの原価・受注額・成果を見る', 'cost'], ['students', '立替経費', '学生の立替を確かめて、支払い済みにする', 'exp'], ['members', 'メンバー', '使う人を承認する・止める'], ['inbox', '新着候補', '自治体の公募を確かめる']]],
    ['学生の管理画面（渡航手続き）', [['/chat', 'チャット', 'SOS が来たときに状況を見る'], ['/accounts', '登録と職員', '職員を招待する・止める'], ['/purge', '情報を消す', '帰国した学生のパスポートなどを消す']]]],
  stu: [['社内ツール（調査）', [['students', '毎日の活動報告・出張申請', '毎朝の報告を読む。出張の申請を承認する', 'day'], ['students', '立替経費', '学生が撮ったレシートを確かめる', 'exp'], ['students', '学生と担当企業', '誰がどの企業を調べるかを決める', 'who'], ['students', '渡航前の学習', '提出された要点を確認する', 'learn'], ['projects', '調査の記録', '学生の提出を確認する・再提出を頼む', 'unchecked']]],
    ['学生の管理画面（渡航手続き）', [['/review', '書類審査', '提出された書類を確認する'], ['/chat', 'チャット', '相談と SOS に返事をする'], ['/stay', '滞在延長', 'ビザと外国人登録の期限を見る'], ['/students', '学生一覧', '書類がどこまで進んだかを見る']]],
    ['大学の仕事（学生の管理画面）', [['/procedures', '派遣大学の手続き', '大学に出す手続きの進みを見る'], ['/drive', 'ドライブ共有', '受入大学と書類をやり取りする'], ['/flights', 'フライト', '航空券と出国・帰国の日を確かめる'], ['/jasso', 'JASSOリスト', '精算に使う一覧を出す']]]],
  co: [['社内ツール', [['projects', '参加企業', '調査計画を入れる。進み具合を見る', 'steps'], ['projects', '調査の記録', '学生の提出を確認する', 'unchecked'], ['fairs', '海外展示会', '次に出る展示会を探す'], ['intel', '契約と報告', '契約の状況と、企業への報告'], ['projects', '見込みの企業', '申し込みを引き継ぎ、受けるかを見極める', 'lead']]]],
  ec: [['社内ツール', [['ec', 'EC', '商品ページ・出品項目・在庫'], ['companies', '関連企業・商品', '企業と商品を登録する']]]],
};
const useHtml = (role) => (USE[role] || []).map(([tool, rows]) => {
  const on = rows.filter(([to]) => to[0] === '/' || tabOn(to)); if (!on.length) return '';
  return `<h3 class="hgh">${esc(tool)}</h3><div class="hlist">${on.map(([to, name, sub, pre]) => (to[0] === '/'
    ? `<a class="hrow" href="${H.ctx.demo ? KANRI_DEMO : KANRI}${to}" target="_blank" rel="noopener noreferrer"><span><b>${esc(name)}</b><small>${esc(sub)}</small></span><span class="ha">別の画面<i aria-hidden="true">↗</i></span></a>`
    : `<button type="button" class="hrow" data-hgo="${to}"${pre ? ` data-hpre="${pre}"` : ''}><span><b>${esc(name)}</b><small>${esc(sub)}</small></span><span class="ha">開く<i aria-hidden="true">›</i></span></button>`)).join('')}</div>`;
}).join('');
const tabOn = (t) => { const b = document.querySelector(`.nav .tab[data-tab="${t}"]`); return !!b && !b.hidden; };
const card = (x) => `<button class="hcard${x.g === 0 ? ' warn' : ''}" ${x.go ? `data-hgo="${x.go}"` : ''}${x.nd ? ` data-hnd="${x.nd}"` : ''}${x.pre ? ` data-hpre="${x.pre}"` : ''}${x.pid ? ` data-hpid="${esc(x.pid)}"` : ''}${x.title ? ` title="${esc(x.title)}"` : ''}>
  <span class="hn"><b>${x.n}</b>${esc(x.unit)}</span><span class="hm"><span class="hl">${esc(x.label)}</span><span class="hw">${esc([x.where, shortNames(x.title)].filter(Boolean).join('｜'))}</span></span><span class="ha">${esc(x.act)}<i aria-hidden="true">›</i></span></button>`;

async function gather() {
  const ctx = H.ctx, out = [];
  const ec = ctx.internal() ? import('./ec.js').then((m) => m.summary(ctx)).catch((e) => (isNetErr(e) ? Promise.reject(e) : null)) : Promise.resolve(null); ec.catch(() => {});   // 参加企業を待たずに始める
  const ex = ctx.internal() ? import('./expenses_admin.js').then((m) => m.summary(ctx)).catch((e) => (isNetErr(e) ? Promise.reject(e) : null)) : Promise.resolve(null); ex.catch(() => {});
  const fd = ctx.internal() ? import('./importers.js').then((m) => m.foundCount(ctx)).catch((e) => (isNetErr(e) ? Promise.reject(e) : 0)) : Promise.resolve(0); fd.catch(() => {});
  try {
    const p = await import('./projects.js');
    for (const x of await p.todayItems(ctx)) out.push({ ...x, k: x.k || x.nd, go: x.tab || 'projects', where: x.tab === 'students' ? '学生' : '参加企業' });
    if (ctx.internal()) { const k = p.noResult(); if (k) out.push({ k: 'norec', go: 'map', pre: 'rec', n: k, unit: '件', label: '納品は終わったが、成果がまだの調査（公募に書く実績）', where: '自治体の仕事 › 実績の1枚' }); }
  } catch (e) { if (isNetErr(e)) throw e; /* 参加企業の表がまだのとき */ }
  if (ctx.internal()) {
    const world = import('./news_store.js').then((m) => m.waiting(ctx)).catch((e) => (isNetErr(e) ? Promise.reject(e) : 0)); world.catch(() => {});
    const news = import('./newsletter.js').then((m) => m.summary(ctx)).catch((e) => (isNetErr(e) ? Promise.reject(e) : null)); news.catch(() => {});
    const mf = import('./mfa.js').then((m) => m.wantNudge(ctx)).catch(() => false);
    await ctx.badge();   // 承認待ちの人数は app.js が読む
    const mb = $('#mbN'); const pend = mb && !mb.hidden ? +mb.textContent || 0 : 0;
    if (pend) out.push({ k: 'members', go: 'members', n: pend, unit: '人', label: '承認待ちのメンバー', where: 'ほか › メンバー' });
    const nNew = ctx.inboxNew();
    if (nNew) out.push({ k: 'inbox', go: 'inbox', n: nNew, unit: '件', label: '新着候補（募集中・これから確かめる公募）', where: '自治体・補助金 › 新着候補' });
    if (await mf) out.push({ k: 'mfa', go: 'me', n: 1, unit: '件', label: '自分の二段階認証がまだ（1〜2分で終わる）', where: 'ログインの設定' });
    { const k = await world; if (k) out.push({ k: 'world', go: 'world', n: k, unit: '件', label: '確認待ちの海外ニュース', where: 'インテリジェンス › 海外ニュース' }); }
    { const k = await fd; if (k) out.push({ k: 'found', go: 'importers', n: k, unit: '社', label: '棚で見つけた輸入者（確かめて名簿に入れる）', where: '展示会 › 海外インポーター' }); }
    { const nw = await news; if (nw) out.push({ k: 'news', go: 'news', n: 1, unit: '号', label: nw.label, where: 'インテリジェンス › 海外まるごと新聞' }); }
    { const x = await ex;
      if (x?.wait) out.push({ k: 'expense', go: 'students', pre: 'exp', n: x.wait, unit: '件', label: '確認待ちの立替経費', where: '学生 › 立替経費' });
      if (x?.dueN) out.push({ k: 'expdue', go: 'students', pre: 'exp', n: x.dueN, unit: '件', label: `まだ学生に返していない立替（${x.due.toLocaleString('ja-JP')}円）`, where: '学生 › 立替経費' });
    }
    { const e = await ec;
      if (e?.low) out.push({ k: 'low', go: 'ec', n: e.low, unit: '種類', label: '在庫が少ない・切れている商品', where: 'EC › 在庫' });
      if (e?.toCheck) out.push({ k: 'eccheck', go: 'ec', n: e.toCheck, unit: '項目', label: '人が確かめていない出品項目', where: 'EC' });
      if (e?.lines) out.push({ k: 'eclines', go: 'ec', n: e.lines, unit: '商品', label: '商品ページの5行がそろっていない', where: 'EC' });
    }
  }
  return out;
}

/** 5つの事業のカードと、1社ごとの進み。読めないものは、その数だけを出さない（ほかは出す） */
async function gatherBiz(items) {
  const ctx = H.ctx, d = { soon: ctx.soonCases().length, inbox: ctx.internal() ? ctx.inboxNew() : 0 }; const get = (p) => p.catch(() => null);
  const [rows0, ec, it] = await Promise.all([get(import('./projects.js').then((m) => m.bizRows(ctx))), ctx.internal() ? get(import('./ec.js').then((m) => m.summary(ctx))) : null, get(import('./intel.js').then((m) => m.summary(ctx)))]);
  const rows = rowsOf((rows0 || []).map((r) => ({ ...r, ec: ec?.byCompany?.[r.cid] || 0, intel: r.pids.map((p) => it?.byProject.get(p)).find((s) => s === '契約中' || s === '準備中') || '' })));
  if (rows0) { const near = rows0.map((r) => r.applyOn).filter((x) => x >= today()).sort()[0]; Object.assign(d, { run: rows0.filter((r) => r.run).length, unchecked: items.find((x) => x.k === 'unchecked')?.n || 0, fairOn: rows0.filter((r) => r.fair).length, fairDays: near ? Math.round((Date.parse(near) - Date.parse(today())) / 864e5) : null, fairNext: nextCount(rows, 'fair') }); }
  if (ec) Object.assign(d, { ecOn: ec.onEc, ecLoss: ec.loss, ecCheck: ec.toCheck });
  if (it) Object.assign(d, { intelOn: it.on, intelLate: it.late, intelDays: it.days, intelNext: nextCount(rows, 'intel') });
  return { rows, d };
}
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
function bizHtml(biz) {
  const cards = BIZ.filter((b) => b.tabs.some(tabOn));
  return `<div class="hbiz">${cards.map((b) => { const l = biz ? cardLines(b.k, biz.d).filter(Boolean) : [], w = biz && isWarn(b.k, biz.d); return `<button type="button" class="hbz${w ? ' warn' : ''}" data-hgo="${b.tabs.find(tabOn)}"><b>${esc(b.name)}</b><small>${esc(b.get)}</small>${biz ? l.map((t, i) => `<span${w && i ? ' class="w"' : ''}>${esc(t)}</span>`).join('') : '<span>…</span>'}</button>`; }).join('')}</div>`;
}
function rowsHtml(biz) {
  if (!biz?.rows.length) return '';
  const cols = BIZ.filter((b) => b.k !== 'pub' && b.tabs.some(tabOn));
  const li = (x) => `<li><button type="button" class="hpn" data-hco="${esc(x.pid)}">${esc(x.name)}</button><span class="hpv">${cols.map((b) => `<i class="m-${x.p[b.k]}">${esc(b.short)}<small>${MARK[x.p[b.k]]}</small></i>`).join('')}</span></li>`;
  return `<section class="hsec" aria-labelledby="hProg"><h2 id="hProg">1社ごとの進み<small>次に何を提案できるか・${biz.rows.length}社</small></h2><ul class="hprog">${biz.rows.slice(0, 8).map(li).join('')}</ul>${biz.rows.length > 8 ? `<details class="hg"><summary>ほかの企業 <small>${biz.rows.length - 8}社</small></summary><ul class="hprog">${biz.rows.slice(8).map(li).join('')}</ul></details>` : ''}</section>`;
}

async function render() {
  const root = $('#homeRoot');
  const d = new Date();
  $('#hmDate').textContent = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日（${WD[d.getDay()]}）`;
  // すぐ出せるもの（締切が近い案件・画面を開く）を先に出し、「今日やること」は読めたら入れる。もう一度開いたときは、前の中身を出したまま入れ替える
  const turn = ++H.turn; const paint = (x) => { if (turn === H.turn) { H.last = x; root.innerHTML = frame(x); } };
  if (!root.querySelector('.hsec')) paint({ items: [], cos: [], wait: true });
  try {
    const items = await gather(); let cos = []; try { cos = await (await import('./projects.js')).homeCompanies(H.ctx); } catch { /* 参加企業の表がまだのとき */ }
    paint({ items, cos, biz: H.last?.biz });
    paint({ items, cos, biz: await gatherBiz(items) });
  } catch (err) { paint({ items: [], cos: [], fail: err.message || '読み込めませんでした。' }); }
}

function frame({ items: all, cos: allCos, biz = null, wait = false, fail = '' }) {
  const inn = H.ctx.internal(), role = inn ? H.role : 'all', name = roleName(role);   // 担当の切り替えは運営だけ
  const items = forRole(all, role), rest = all.length - items.length, cos = ['all', 'co'].includes(role) ? allCos : [];
  const groups = rankItems(items), soon = H.ctx.soonCases();
  if (cos.length && !document.getElementById('csCss')) { const st = document.createElement('style'); st.id = 'csCss'; st.textContent = SHEET_CSS; document.head.appendChild(st); }
  const urgent = groups.find((g) => g.rows[0]?.g === 0)?.rows || [];   // 人の安全と期限切れは、事業のカードより先に知らせる
  return `${urgent.length ? `<button type="button" class="hurg" data-hurg><b>優先して確認する ${urgent.length}つ</b><span>${esc(urgent[0].label)}${urgent.length > 1 ? ' ほか' : ''}</span></button>` : ''}
    <section class="hsec" aria-labelledby="hBiz"><h2 id="hBiz">事業ごとに見る</h2>${bizHtml(biz)}</section>
    <section class="hsec" aria-labelledby="hTodo"${wait ? ' aria-busy="true"' : ''}><h2 id="hTodo">今日やること${items.length ? `<span class="hcount">${items.length}</span>` : ''}</h2>
      ${inn ? `<div class="hrole" role="group" aria-label="担当で絞る">${ROLES.map(([k, t]) => `<button type="button" class="chip" data-hrole="${k}" aria-pressed="${k === role}">${t}</button>`).join('')}</div>` : ''}
      ${groups.map((g) => (g.rows[0].g === 2 ? `<details class="hg"><summary>${esc(g.name)} <small>${g.rows.length}つ</small></summary><div class="hgrid">${g.rows.map(card).join('')}</div></details>` : `<h3 class="hgh g${g.rows[0].g}">${esc(g.name)}</h3><div class="hgrid">${g.rows.map(card).join('')}</div>`)).join('') || (wait ? '<div class="empty" role="status">読み込み中…</div>' : fail ? `<div class="empty" role="alert">${esc(fail)}</div><button type="button" class="btn" data-hretry>もう一度読み込む</button>` : `<div class="empty">${role === 'all' ? '' : `${name}の、`}今日の確認はありません。</div>`)}${rest && !wait ? `<p class="note">ほかの担当の分が ${rest}つあります。<button type="button" class="btn" data-hrole="all">すべて見る</button></p>` : ''}</section>
    ${role === 'all' ? rowsHtml(biz) : `<section class="hsec" aria-labelledby="hUse"><h2 id="hUse">${name}が使う画面</h2>${useHtml(role)}</section>`}
    ${cos.length ? `<section class="hsec" aria-labelledby="hCo"><h2 id="hCo">参加企業の概要<small>進行中の${cos.length}社</small></h2><div class="hcos">${cos.slice(0, 6).map(homeCard).join('')}</div>${cos.length > 6 ? `<details class="hg"><summary>ほかの企業 <small>${cos.length - 6}社</small></summary><div class="hcos">${cos.slice(6).map(homeCard).join('')}</div></details>` : ''}</section>` : ''}
    ${role !== 'all' ? '' : `<section class="hsec" aria-labelledby="hSoon"><h2 id="hSoon">締切が近い自治体案件<small>30日以内・検討中と応募予定</small></h2>
      ${soon.length ? `<div class="hlist">${soon.slice(0, 6).map((c) => `<button class="hrow" data-hgo="map"><span><b>${esc(c.title)}</b><small>${esc(c.place)}｜${esc(c.status)}｜担当：${esc(c.owner)}</small></span><span class="hd${c.days <= 7 ? ' near' : ''}">${c.days === 0 ? '今日' : `あと${c.days}日`}</span></button>`).join('')}</div>${soon.length > 6 ? `<p class="note">ほか ${soon.length - 6}件は「自治体の仕事」で見る。</p>` : ''}`
        : '<div class="empty">締切が30日以内の、検討中・応募予定の案件はありません。</div>'}</section>`}`;
}

export async function show(ctx) {
  H.ctx = ctx; try { H.role = roleOk(localStorage.getItem('itaku:homeRole')); } catch { /* 覚えられない端末は、毎回「すべて」から */ }
  if (!H.wired) {
    H.wired = true;
    $('#homeRoot').addEventListener('click', async (e) => {
      if (e.target.closest('[data-hretry]')) { $('#homeRoot').innerHTML = ''; render(); return; }
      if (e.target.closest('[data-hurg]')) { $('#homeRoot .hgh.g0')?.scrollIntoView({ block: 'start' }); return; }
      const ro = e.target.closest('[data-hrole]');
      if (ro) {   // 読み直さず、並べ替えるだけ
        H.role = roleOk(ro.dataset.hrole); try { localStorage.setItem('itaku:homeRole', H.role); } catch { /* 覚えられない端末 */ }
        if (H.last) $('#homeRoot').innerHTML = frame(H.last); $(`#homeRoot .hrole [data-hrole="${H.role}"]`)?.focus({ preventScroll: true }); return;
      }
      const hc = e.target.closest('[data-hco]'); if (hc) { (await import('./projects.js')).pick(hc.dataset.hco); H.ctx.go('projects'); return; }
      const b = e.target.closest('[data-hgo]'); if (!b) return;
      if (b.dataset.hgo === 'me') { H.ctx.openMe(); return; }
      if (b.dataset.hnd) (await import('./projects.js')).preset(b.dataset.hnd, b.dataset.hpid);
      const pre = b.dataset.hpre; if (b.dataset.hgo === 'map') { H.ctx.view(pre || 'map'); H.ctx.go('map'); return; } if (pre) (await import(b.dataset.hgo === 'students' ? './students_admin.js' : './projects.js')).preset(pre);
      if (b.dataset.hgo === 'students' && !pre && b.classList.contains('hcard')) (await import('./students_admin.js')).preset('day');   // 報告・出張申請・課題は「毎日の確認」
      H.ctx.go(b.dataset.hgo);
    });
  }
  await render();
}
