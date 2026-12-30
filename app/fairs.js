// 海外展示会：ジェトロの展示会・商談会（全件）と出展支援の見本市を、業態・商品から探して世界地図と一覧に出す
import { applyText, calendar } from './fair_apply.js';
import { esc, loadWorld, drawWorld, wirePins } from './worldmap.js';

const $ = (s, r = document) => r.querySelector(s);

// 業態 → ジェトロの産業分類と、合いやすい品目タグ
const BIZ = [
  ['', '選ばない（キーワードだけで探す）', [], []],
  ['food', '食品メーカー（加工食品・調味料・菓子）', ['農林水産物・食品'], ['加工食品', '調味料', '菓子', '食品全般', '冷凍食品', 'インスタント食品']],
  ['drink', '酒類・飲料・お茶', ['農林水産物・食品'], ['酒類', '茶', '梅酒']],
  ['sea', '水産・水産加工', ['農林水産物・食品'], ['水産物', 'ホタテ', 'ハマチ', 'マグロ', 'サバ', 'カニカマ', '海藻', '海苔', '寿司']],
  ['agri', '農産物・果物・畜産（和牛など）', ['農林水産物・食品'], ['果物', '牛肉', 'コメ', '農業・水産業']],
  ['health', '健康食品・ビーガン・オーガニック', ['農林水産物・食品'], ['健康志向', 'ビーガン', 'オーガニック', 'グルテンフリー', 'サプリメント', '有機JAS', 'ハラール']],
  ['beauty', '化粧品・美容', ['デザイン（日用品）'], ['化粧品・美容']],
  ['craft', '工芸品・雑貨・インテリア・ギフト', ['デザイン（日用品）', '消費財・ライフスタイル'], ['雑貨・インテリア', '工芸', 'ギフト', '食器', '日用品', '消費財', '文具', '玩具']],
  ['textile', 'ファッション・繊維', ['ファッション・繊維'], ['繊維']],
  ['machine', '機械・部品・電子', ['機械・機器'], ['工作機械', '産業機械', '自動化', '電子部品', '半導体', '自動車部品', '金属加工']],
  ['med', '医療・介護・ヘルスケア', ['ライフサイエンス'], ['医療機器', '介護・高齢者', 'バイオ', '介護食', '健康志向']],
  ['tech', 'IT・スタートアップ・サービス', ['イノベーション', 'サービス'], ['テック']],
  ['content', 'アニメ・ゲーム・コンテンツ', ['コンテンツ'], ['コンテンツ']],
  ['env', '環境・エネルギー・インフラ', ['環境・エネルギー', 'インフラ・プラント'], ['環境・エネルギー', 'インフラ']],
  ['inbound', 'インバウンド・越境EC', [], ['インバウンド', '越境EC']],
];

// 入力された言葉 → 品目タグ
export const SYN = [
  [/日本酒|酒|焼酎|ウイスキー|ワイン|ビール|泡盛|ジン|リキュール|サワー/, ['酒類']],
  [/梅酒/, ['梅酒', '酒類']],
  [/茶|抹茶|煎茶|ほうじ茶|玉露/, ['茶']],
  [/醤油|しょうゆ|味噌|みそ|だし|出汁|ソース|たれ|タレ|ドレッシング|ぽん酢|酢|調味料|スパイス/, ['調味料']],
  [/菓子|米菓|せんべい|煎餅|チョコ|スナック|スイーツ|羊羹|ようかん/, ['菓子']],
  [/ゆず|柚子/, ['ゆず']],
  [/わさび/, ['わさび']],
  [/麺|うどん|そば|蕎麦|ラーメン|パスタ/, ['麺類']],
  [/米|コメ|ごはん|ご飯/, ['コメ']],
  [/和牛|牛肉|肉/, ['牛肉']],
  [/水産|魚|鮮魚|ホタテ|帆立|ブリ|ぶり|ハマチ|マグロ|まぐろ|サバ|さば|カニ|かに|蟹|ウニ|イクラ|牡蠣|カキ|かき|タコ|たこ|鯛/, ['水産物']],
  [/海苔|のり|海藻|昆布|わかめ/, ['海苔', '海藻']],
  [/果物|フルーツ|いちご|苺|りんご|もも|桃|みかん|ぶどう|梨|柿/, ['果物']],
  [/冷凍/, ['冷凍食品']],
  [/缶詰/, ['缶詰']],
  [/寿司|すし/, ['寿司']],
  [/ビーガン|ヴィーガン|プラントベース|植物性|大豆ミート|代替肉/, ['ビーガン', '健康志向']],
  [/オーガニック|有機/, ['オーガニック', '有機JAS']],
  [/グルテンフリー|米粉/, ['グルテンフリー', '健康志向']],
  [/健康|機能性|サプリ|発酵|麹|こうじ|甘酒|酵素|プロテイン|ダイエット|ウェルネス/, ['健康志向', 'サプリメント']],
  [/ハラール|ハラル|ムスリム/, ['ハラール']],
  [/介護食|やわらか/, ['介護食']],
  [/加工食品|総菜|惣菜|レトルト|インスタント|食品/, ['加工食品', 'インスタント食品', '食品全般']],
  [/OEM|PB|プライベートブランド/, ['OEM']],
  [/外食|レストラン|業務用/, ['外食']],
  [/化粧品|コスメ|スキンケア|美容|ヘアケア|ネイル|香水/, ['化粧品・美容']],
  [/雑貨|インテリア|家具|照明|ギフト|日用品|生活用品|ライフスタイル/, ['雑貨・インテリア', 'ギフト', '日用品']],
  [/工芸|伝統工芸|漆|陶器|陶磁器|焼き物|焼物|九谷|輪島|金箔|和紙|木工|器|クラフト/, ['工芸', '雑貨・インテリア']],
  [/食器|テーブルウェア|箸|包丁|刃物/, ['食器', '雑貨・インテリア']],
  [/文具|文房具/, ['文具']],
  [/玩具|おもちゃ|ホビー/, ['玩具']],
  [/ペット/, ['ペット']],
  [/真珠|パール|宝飾|ジュエリー/, ['宝飾']],
  [/繊維|生地|テキスタイル|アパレル|衣料|服|着物|和装/, ['繊維']],
  [/工作機械|機械|設備|ロボット|自動化/, ['工作機械', '産業機械', '自動化']],
  [/部品|金属加工|板金|鋳造|樹脂/, ['金属加工', '産業機械']],
  [/電子|半導体|センサー|基板/, ['電子部品', '半導体']],
  [/自動車/, ['自動車部品']],
  [/医療|医療機器|病院|診断/, ['医療機器']],
  [/介護|高齢者|シルバー|福祉|見守り/, ['介護・高齢者']],
  [/バイオ|創薬|再生医療/, ['バイオ']],
  [/アニメ|ゲーム|マンガ|漫画|キャラクター|コンテンツ/, ['コンテンツ']],
  [/IT|DX|AI|アプリ|スタートアップ|テック|ソフトウェア/i, ['テック']],
  [/環境|エネルギー|水素|再エネ|太陽光|インフラ|建設|復興|水処理/, ['環境・エネルギー', 'インフラ']],
  [/インバウンド|観光|クルーズ/, ['インバウンド']],
  [/越境EC|EC|ネット通販|SNS/, ['越境EC']],
  [/フードテック/, ['フードテック']],
];

const REGIONS = ['すべて', 'ASEAN', '南アジア', '東アジア', '中東・アフリカ', '欧州', '北米', '中南米', 'オセアニア', '中央アジア', '日本', 'オンライン・複数'];
const KINDS = ['すべて', '展示会', '商談会', '販促・テスト販売', 'ミッション', '支援プログラム'];
const F = { data: null, cache: null, only: null, pend: null, biz: '', q: '', region: 'すべて', kind: 'すべて', when: 'future', open: false, sel: null, ctx: null, wired: false };
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

const endOf = (f) => f.end || (f.start ? (f.start.length === 7 ? f.start + '-28' : f.start) : null);
const isFuture = (f) => { const e = endOf(f); return e ? e >= today : f.status !== '受付終了'; };
const fmtDate = (f) => {
  if (!f.start) return '会期はジェトロのページで確認';
  const d = (s) => { const [y, m, dd] = s.split('-'); return dd ? `${y}年${+m}月${+dd}日` : `${y}年${+m}月`; };
  if (!f.end) return d(f.start);
  const [y1, m1] = f.start.split('-'); const [y2, m2, d2] = f.end.split('-');
  return y1 === y2 && m1 === m2 ? `${d(f.start)}〜${+d2}日` : `${d(f.start)}〜${d(f.end)}`;
};

export function expand(text) {
  const tags = new Set(); const words = [];
  for (const raw of text.split(/[、,，・\s／/]+/).map((s) => s.trim()).filter(Boolean)) {
    words.push(raw);
    for (const [re, ts] of SYN) if (re.test(raw)) ts.forEach((t) => tags.add(t));
  }
  return { tags, words };
}
function wanted() {
  const b = BIZ.find((x) => x[0] === F.biz) || BIZ[0];
  const { tags, words } = expand(F.q);
  b[3].forEach((t) => tags.add(t));
  return { cats: b[2], tags, words, any: !!(F.biz || words.length) };
}

function scoreAll() {
  const w = wanted();
  return F.data.fairs.map((f) => {
    let s = 0; const why = [];
    const catHit = f.cats.filter((c) => w.cats.includes(c));
    if (catHit.length) { s += 3; why.push(...catHit); }
    const hit = f.tags.filter((t) => w.tags.has(t));
    s += Math.min(hit.length, 5) * 2; why.push(...hit);
    if (f.tags.includes('総合') && w.any) s += 1;
    for (const word of w.words) {
      if ((f.name + f.note + f.country + f.city + f.market).toLowerCase().includes(word.toLowerCase())) { s += 2; why.push(word); }
    }
    return { f, s: w.any ? s : 1, why: [...new Set(why)], fut: isFuture(f) };
  }).filter((x) => (!F.only || x.f === F.only) && (!w.any || x.s > 0)
    && (F.region === 'すべて' || x.f.region === F.region || x.f.market_region === F.region || x.f.country === F.region)
    && (F.kind === 'すべて' || x.f.kind === F.kind)
    && (!F.open || x.f.status === '受付中')
    && (F.when === 'all' || F.apply || x.fut))
    .sort((a, b) => (b.s - a.s) || (Number(b.f.status === '受付中') - Number(a.f.status === '受付中')) || (Number(b.fut) - Number(a.fut)) || String(a.f.start || '9').localeCompare(String(b.f.start || '9')));
}

function drawMap(list) {
  const w = wanted();
  const byCity = new Map();
  list.forEach((x, i) => { if (x.f.lat == null) return; const k = x.f.city; if (!byCity.has(k)) byCity.set(k, []); byCity.get(k).push({ ...x, rank: i + 1 }); });
  const points = [...byCity.values()].map((arr) => {
    const best = arr[0].rank; const top = w.any && best <= 10;
    return { key: arr[0].f.city, lng: arr[0].f.lng, lat: arr[0].f.lat, label: top ? String(best) : (arr.length > 1 ? String(arr.length) : ''), cls: `${top ? 'top' : ''}${arr.some((a) => a.fut) ? '' : ' past'}${arr[0].f.country === '日本' ? ' jp' : ''}`, title: `${arr[0].f.city} ${arr.length}件` };
  });
  drawWorld($('#wmap'), { on: new Set(list.map((x) => String(x.f.iso))), points, zoom: F.region !== 'すべて' && F.region !== 'オンライン・複数', sel: F.sel });
}

function cards(list) {
  const w = wanted();
  const shown = F.sel ? list.filter((x) => x.f.city === F.sel) : list;
  $('#fCount').textContent = `${shown.length}件` + (F.sel ? `（${F.sel}）` : '');
  const stCls = { 受付中: 'fit3', 受付開始予定: 'money' };
  $('#fList').innerHTML = shown.length ? shown.slice(0, 200).map((x) => {
    const f = x.f; const rank = list.indexOf(x) + 1; const ap = applyText(f, jst());
    return `<article class="case fair${x.fut ? '' : ' past'}">
      <div class="org">${w.any ? `<span class="rank">${rank}</span>` : ''}${esc(f.country)}${f.city ? '・' + esc(f.city) : ''}｜${esc(f.kind)}｜${esc(f.cats.join('・'))}</div>
      <h4>${esc(f.name)}</h4>
      <div class="tags"><span class="tag money">${esc(fmtDate(f))}</span>${f.status ? `<span class="tag ${stCls[f.status] || ''}">${esc(f.status)}</span>` : ''}${f.market ? `<span class="tag">対象：${esc(f.market)}</span>` : ''}${ap.text ? `<span class="tag${ap.al ? ' apal' : ''}">${esc(ap.text)}</span>` : ''}${x.fut ? '' : '<span class="tag">終了（次回は公式サイトで確認）</span>'}</div>
      ${f.note ? `<p>${esc(f.note)}</p>` : ''}
      ${x.why.length && w.any ? `<p class="why">合う理由：${x.why.map((t) => `<b>${esc(t)}</b>`).join('・')}</p>` : ''}
      ${f.tags.length ? `<p class="ftags">品目・分野：${f.tags.map((t) => `<span${w.tags.has(t) ? ' class="hit"' : ''}>${esc(t)}</span>`).join('、')}</p>` : ''}
      <div class="row">${/^https:\/\//.test(f.jetro) ? `<a href="${esc(f.jetro)}" target="_blank" rel="noopener">ジェトロのページ</a>` : ''}${/^https?:\/\//.test(f.url) ? `<a href="${esc(f.url)}" target="_blank" rel="noopener">公式サイト</a>` : ''}${f.contact ? `<span class="note">問合せ：ジェトロ${esc(f.contact)}</span>` : ''}</div>
    </article>`;
  }).join('') + (shown.length > 200 ? '<div class="empty">上位200件まで表示。条件を絞ってほしい。</div>' : '')
    : '<div class="empty">条件に合うものがない。地域・種類を「すべて」にするか、「終了分も表示」を選ぶか、言葉を変えてみてほしい。</div>';
}

const jst = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
/** 申込の時期順：いつ申し込むかを、月ごとに出す。前の回も見て時期を決めるので、「これから開催」でしぼる前の一覧から作る */
function applyCards(list) {
  const t = jst(); const names = new Set(list.map((x) => x.f)); const g = calendar(F.data.fairs, t).map(([h, l]) => [h, l.filter((x) => names.has(x.f) && (!F.sel || x.f.city === F.sel))]).filter(([, l]) => l.length); const n = g.reduce((s, [, l]) => s + l.length, 0);
  $('#fCount').textContent = `${n}件${F.sel ? `（${F.sel}）` : ''}`;
  $('#fList').innerHTML = `<p class="note">ジェトロの出展支援に申し込む時期。受付が終わったものは、前回と同じ月を「目安」に出している。毎年あるとは限らず、時期が変わることもあるので、ジェトロのページで確かめる。時期の分からない展示会は出していない。</p>${n ? g.map(([h, l]) => `<section class="fap"><h3 class="cdh">${esc(h)}<span>${l.length}件</span></h3><ul class="cdl">${l.map((x) => { const f = x.f, a = applyText(f, t, x.was); return `<li class="cd"><div><p class="cdt">${esc(f.name)}</p><p class="cds"><b class="cdn ap0${a.al ? ' al' : ''}">${esc(a.text)}</b></p><p class="cds">${esc([f.country, f.city !== f.country ? f.city : ''].filter(Boolean).join('・'))}　会期 ${esc(fmtDate(f))}${f.tags.length ? `　${esc(f.tags.slice(0, 5).join('・'))}` : ''}</p></div><div class="row">${/^https:\/\//.test(f.jetro) ? `<a class="btn" href="${esc(f.jetro)}" target="_blank" rel="noopener">募集のページ</a>` : ''}${/^https?:\/\//.test(f.url) ? `<a class="btn ghost" href="${esc(f.url)}" target="_blank" rel="noopener">公式サイト</a>` : ''}</div></li>`; }).join('')}</ul></section>`).join('') : '<div class="empty">条件に合うものがない。地域・種類を「すべて」にするか、「終了分も表示」を選んでほしい。</div>'}`;
}

function summary(list) {
  if (F.only) { $('#fSum').innerHTML = `「さがす」で選んだ展示会だけを出している。<button type="button" class="btn sm" data-fonly>全部の展示会に戻す</button>`; return; }
  const w = wanted(); const open = list.filter((x) => x.f.status === '受付中').length;
  if (!w.any) { $('#fSum').innerHTML = `ジェトロの展示会・商談会と出展支援の見本市、計<b>${F.data.fairs.length}件</b>。この条件では<b>${list.length}件</b>（うち受付中${open}件）。業態か商品を入れると、合う順に並べ替える。`; return; }
  const top = list.find((x) => x.fut) || list[0];
  $('#fSum').innerHTML = list.length
    ? `合いそうなものは<b>${list.length}件</b>（うち受付中${open}件）。いちばん合うのは<b>${esc(top.f.name)}</b>（${esc(top.f.country)}、${esc(fmtDate(top.f))}）。`
    : '合うものが見つからなかった。';
}

function chipsHtml(items, attr, cur) { return items.map((v) => `<button class="chip" data-${attr}="${esc(v)}" aria-pressed="${cur === v}">${esc(v)}</button>`).join(''); }
function render() {
  const list = scoreAll();
  $('#fRegions').innerHTML = chipsHtml(REGIONS, 'freg', F.region);
  $('#fKinds').innerHTML = chipsHtml(KINDS, 'fkind', F.kind);
  $('#fWhen').innerHTML = [['future', 'これから開催'], ['all', '終了分も表示']].map(([v, t]) => `<button class="chip" data-fwhen="${v}" aria-pressed="${F.when === v}">${t}</button>`).join('')
    + `<button class="chip" data-fopen="1" aria-pressed="${F.open}">受付中だけ</button><button class="chip" data-fapply="1" aria-pressed="${!!F.apply}">申込の時期順</button>`;
  if (F.sel && !list.some((x) => x.f.city === F.sel)) F.sel = null;
  $('#fMapBox').parentElement.classList.toggle('apply', !!F.apply); drawMap(list); if (F.apply) applyCards(list); else cards(list); summary(list);
  $('#fClear').hidden = !F.sel;
}

// ほかの画面（企業の画面の「合う展示会」）から使う一覧
export async function allFairs(ctx) { F.cache ??= load(ctx).catch((e) => { F.cache = null; throw e; }); return (F.data || await F.cache).fairs; }
async function load(ctx) {
  if (ctx.demo) return fetch('data/fairs.json').then((r) => r.json());
  const { data, error } = await ctx.sb.from('fairs').select('*').order('start_date', { nullsFirst: false });
  if (error) throw error;
  return { meta: { asOf: data.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), '').slice(0, 10) }, fairs: data.map((r) => ({ ...r, start: r.start_date, end: r.end_date, cats: r.cats || [], tags: r.tags || [] })) };
}

// さがす（find.js）：押すと、その展示会だけに絞り込んで開く（終わったものもふくめる）
export async function findRows(ctx) {
  F.cache ??= load(ctx).catch((e) => { F.cache = null; throw e; });
  const d = F.data || await F.cache;
  return d.fairs.map((f) => ({ kind: '海外展示会', tab: 'fairs', title: f.name, sub: [f.country, f.city, fmtDate(f), isFuture(f) ? '' : '終了'].filter(Boolean).join('・'), text: [f.kind, f.market, ...f.cats, ...f.tags].join(' '), pick: () => { F.pend = f; } }));
}
function applyPend() {
  if (!F.pend) return;
  Object.assign(F, { biz: '', q: '', region: 'すべて', kind: 'すべて', when: 'all', open: false, sel: null, only: F.pend, pend: null });
  $('#fBiz').value = ''; $('#fQ').value = '';
}
export async function show(ctx) {
  F.ctx = ctx;
  if (F.data) applyPend();
  if (F.data) { render(); return; }
  await loadWorld();
  F.data = await (F.cache || load(ctx));
  $('#fBiz').innerHTML = BIZ.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('');
  if (F.data.meta.asOf) { const [y, m, d] = F.data.meta.asOf.split('-'); $('#fAsOf').textContent = `${y}年${+m}月${+d}日`; }
  if (!F.wired) {
    F.wired = true;
    $('#fBiz').addEventListener('change', (e) => { F.biz = e.target.value; F.sel = null; render(); });
    let t; $('#fQ').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { F.q = e.target.value.trim(); F.sel = null; render(); }, 250); });
    $('#fForm').addEventListener('submit', (e) => { e.preventDefault(); F.q = $('#fQ').value.trim(); render(); $('#fMapBox').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    document.querySelectorAll('#viewFairs [data-ex]').forEach((b) => b.addEventListener('click', () => { const [biz, q] = b.dataset.ex.split('|'); F.biz = biz; F.q = q; $('#fBiz').value = biz; $('#fQ').value = q; F.sel = null; render(); }));
    // 絞り込みを触ったら、「さがす」で選んだ1件だけの表示をやめる（ほかの処理より先に）
    $('#viewFairs').addEventListener('input', (e) => { if (['fQ', 'fBiz'].includes(e.target.id)) F.only = null; }, true);
    $('#viewFairs').addEventListener('click', (e) => { if (e.target.closest('[data-freg],[data-fkind],[data-fwhen],[data-fopen],[data-fapply],[data-ex],#fForm button')) F.only = null; }, true);
    $('#viewFairs').addEventListener('click', (e) => {
      if (e.target.closest('[data-fonly]')) { F.only = null; F.when = 'future'; render(); return; }
      const r = e.target.closest('[data-freg]'); if (r) { F.region = r.dataset.freg; F.sel = null; render(); return; }
      const k = e.target.closest('[data-fkind]'); if (k) { F.kind = k.dataset.fkind; render(); return; }
      const wv = e.target.closest('[data-fwhen]'); if (wv) { F.when = wv.dataset.fwhen; render(); return; }
      if (e.target.closest('[data-fapply]')) { F.apply = !F.apply; render(); return; }
      if (e.target.closest('[data-fopen]')) { F.open = !F.open; render(); return; }
      if (e.target.closest('#fClear')) { F.sel = null; render(); }
    });
    wirePins($('#wmap'), $('#wtip'), $('#fMapBox .fig'), {
      onPick: (key) => { F.sel = F.sel === key ? null : key; render(); $('#fList').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); },
      tipHtml: (key) => { const l = scoreAll().filter((x) => x.f.city === key); return `<b>${esc(key)}</b><br>${l.slice(0, 4).map((x) => esc(x.f.name)).join('<br>')}${l.length > 4 ? `<br>ほか${l.length - 4}件` : ''}`; },
    });
    let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (!$('#viewFairs').hidden) render(); }, 200); });
  }
  applyPend(); render();
}
