// ホーム：今日やることと、締切が近いものだけを集める。押すとその画面が開く
// 数え方は各画面と同じ（参加企業の「今日の確認」・国内自治体案件の「締切が近い案件」・メンバーの承認待ち・新着候補・EC）
import { esc } from './worldmap.js';
import { isNetErr } from './net.js';
import { rankItems, shortNames } from './next_step.js';
import { homeCard, SHEET_CSS } from './company_sheet.js';

const $ = (s, r = document) => r.querySelector(s);
const H = { ctx: null, wired: false, turn: 0 };
const WD = ['日', '月', '火', '水', '木', '金', '土'];
const SHORT = [
  ['projects', '参加企業', '調査のステップと記録の確認'],
  ['map', '国内自治体案件', '公募の締切・担当・状況'],
  ['fairs', '海外展示会', '国・業界で展示会を探す'],
  ['importers', '海外インポーター', '品目で輸入業者を探す'],
  ['companies', '関連企業・商品', '企業と商品の登録'],
  ['ec', 'EC', '5行・文言の案・出品項目'],
  ['students', '学生', '毎朝の報告・出張申請・課題'],
  ['intel', 'メニュー・インテリジェンス', '価格と契約'],
];
const tabOn = (t) => { const b = document.querySelector(`.nav .tab[data-tab="${t}"]`); return !!b && !b.hidden; };
const card = (x) => `<button class="hcard${x.g === 0 ? ' warn' : ''}" ${x.go ? `data-hgo="${x.go}"` : ''}${x.nd ? ` data-hnd="${x.nd}"` : ''}${x.pid ? ` data-hpid="${esc(x.pid)}"` : ''}${x.title ? ` title="${esc(x.title)}"` : ''}>
  <span class="hn"><b>${x.n}</b>${esc(x.unit)}</span><span class="hm"><span class="hl">${esc(x.label)}</span><span class="hw">${esc([x.where, shortNames(x.title)].filter(Boolean).join('｜'))}</span></span><span class="ha">${esc(x.act)}<i aria-hidden="true">›</i></span></button>`;

async function gather() {
  const ctx = H.ctx, out = [];
  const ec = ctx.internal() ? import('./ec.js').then((m) => m.summary(ctx)).catch((e) => (isNetErr(e) ? Promise.reject(e) : null)) : Promise.resolve(null); ec.catch(() => {});   // 参加企業を待たずに始める
  try {
    const p = await import('./projects.js');
    for (const x of await p.todayItems(ctx)) out.push({ ...x, k: x.k || x.nd, go: x.tab || 'projects', where: x.tab === 'students' ? '学生' : '参加企業' });
  } catch (e) { if (isNetErr(e)) throw e; /* 参加企業の表がまだのとき */ }
  if (ctx.internal()) {
    await ctx.badge();   // 承認待ちの人数は app.js が読む
    const mb = $('#mbN'); const pend = mb && !mb.hidden ? +mb.textContent || 0 : 0;
    if (pend) out.push({ k: 'members', go: 'members', n: pend, unit: '人', label: '承認待ちのメンバー', where: '設定 › メンバー' });
    const nNew = ctx.inboxNew();
    if (nNew) out.push({ k: 'inbox', go: 'inbox', n: nNew, unit: '件', label: '新着候補（募集中・これから確かめる公募）', where: '案件 › 新着候補' });
    { const e = await ec;
      if (e?.low) out.push({ k: 'low', go: 'ec', n: e.low, unit: '種類', label: '在庫が少ない・切れている商品', where: '商品と販売 › EC › 在庫' });
      if (e?.toCheck) out.push({ k: 'eccheck', go: 'ec', n: e.toCheck, unit: '項目', label: '人が確かめていない出品項目', where: '商品と販売 › EC' });
      if (e?.lines) out.push({ k: 'eclines', go: 'ec', n: e.lines, unit: '商品', label: '商品ページの5行がそろっていない', where: '商品と販売 › EC' });
    }
  }
  return out;
}

async function render() {
  const root = $('#homeRoot');
  const d = new Date();
  $('#hmDate').textContent = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日（${WD[d.getDay()]}）`;
  // すぐ出せるもの（締切が近い案件・画面を開く）を先に出し、「今日やること」は読めたら入れる。もう一度開いたときは、前の中身を出したまま入れ替える
  const turn = ++H.turn; const paint = (x) => { if (turn === H.turn) root.innerHTML = frame(x); };
  if (!root.querySelector('.hsec')) paint({ items: [], cos: [], wait: true });
  try {
    const items = await gather(); let cos = []; try { cos = await (await import('./projects.js')).homeCompanies(H.ctx); } catch { /* 参加企業の表がまだのとき */ }
    paint({ items, cos });
  } catch (err) { paint({ items: [], cos: [], fail: err.message || '読み込めませんでした。' }); }
}

function frame({ items, cos, wait = false, fail = '' }) {
  const groups = rankItems(items), soon = H.ctx.soonCases();
  if (cos.length && !document.getElementById('csCss')) { const st = document.createElement('style'); st.id = 'csCss'; st.textContent = SHEET_CSS; document.head.appendChild(st); }
  return `
    <section class="hsec" aria-labelledby="hTodo"${wait ? ' aria-busy="true"' : ''}><h2 id="hTodo">今日やること${items.length ? `<span class="hcount">${items.length}</span>` : ''}</h2>
      ${groups.map((g) => (g.rows[0].g === 2 ? `<details class="hg"><summary>${esc(g.name)} <small>${g.rows.length}つ</small></summary><div class="hgrid">${g.rows.map(card).join('')}</div></details>` : `<h3 class="hgh g${g.rows[0].g}">${esc(g.name)}</h3><div class="hgrid">${g.rows.map(card).join('')}</div>`)).join('') || (wait ? '<div class="empty" role="status">読み込み中…</div>' : fail ? `<div class="empty" role="alert">${esc(fail)}</div><button type="button" class="btn" data-hretry>もう一度読み込む</button>` : '<div class="empty">今日の確認はありません。</div>')}</section>
    ${cos.length ? `<section class="hsec" aria-labelledby="hCo"><h2 id="hCo">参加企業の概要<small>進行中の${cos.length}社</small></h2><div class="hcos">${cos.slice(0, 6).map(homeCard).join('')}</div>${cos.length > 6 ? `<details class="hg"><summary>ほかの企業 <small>${cos.length - 6}社</small></summary><div class="hcos">${cos.slice(6).map(homeCard).join('')}</div></details>` : ''}</section>` : ''}
    <section class="hsec" aria-labelledby="hSoon"><h2 id="hSoon">締切が近い自治体案件<small>30日以内・検討中と応募予定</small></h2>
      ${soon.length ? `<div class="hlist">${soon.slice(0, 6).map((c) => `<button class="hrow" data-hgo="map"><span><b>${esc(c.title)}</b><small>${esc(c.place)}｜${esc(c.status)}｜担当：${esc(c.owner)}</small></span><span class="hd${c.days <= 7 ? ' near' : ''}">${c.days === 0 ? '今日' : `あと${c.days}日`}</span></button>`).join('')}</div>${soon.length > 6 ? `<p class="note">ほか ${soon.length - 6}件は「国内自治体案件」で見る。</p>` : ''}`
        : '<div class="empty">締切が30日以内の、検討中・応募予定の案件はありません。</div>'}</section>
    <section class="hsec hgo" aria-labelledby="hGo"><h2 id="hGo">画面を開く</h2>
      <div class="hshort">${SHORT.filter(([t]) => tabOn(t)).map(([t, name, sub]) => `<button class="hsc" data-hgo="${t}"><b>${esc(name)}</b><small>${esc(sub)}</small></button>`).join('')}</div></section>`;
}

export async function show(ctx) {
  H.ctx = ctx;
  if (!H.wired) {
    H.wired = true;
    $('#homeRoot').addEventListener('click', async (e) => {
      if (e.target.closest('[data-hretry]')) { $('#homeRoot').innerHTML = ''; render(); return; }
      const hc = e.target.closest('[data-hco]'); if (hc) { (await import('./projects.js')).pick(hc.dataset.hco); H.ctx.go('projects'); return; }
      const b = e.target.closest('[data-hgo]'); if (!b) return;
      if (b.dataset.hnd) (await import('./projects.js')).preset(b.dataset.hnd, b.dataset.hpid);
      if (b.dataset.hgo === 'students' && b.classList.contains('hcard')) (await import('./students_admin.js')).preset('day');   // 報告・出張申請・課題は「毎日の確認」
      H.ctx.go(b.dataset.hgo);
    });
  }
  await render();
}
