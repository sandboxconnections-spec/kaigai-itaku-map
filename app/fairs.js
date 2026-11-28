// 海外展示会マップ：業態・商品から、ジェトロが出展支援する海外展示会を探して世界地図に出す
const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// 業態 → 分野と、合いやすい品目タグ
const BIZ = [
  ['', '選ばない（キーワードだけで探す）', [], []],
  ['food', '食品メーカー（加工食品・調味料・菓子）', ['農林水産物・食品'], ['加工食品', '調味料', '菓子', '食品全般', '冷凍食品', 'インスタント食品']],
  ['drink', '酒類・飲料・お茶', ['農林水産物・食品'], ['酒類', '茶', '梅酒']],
  ['sea', '水産・水産加工', ['農林水産物・食品'], ['水産物', 'ホタテ', 'ハマチ', 'マグロ', 'サバ', 'カニカマ', '海藻', '海苔', '寿司']],
  ['agri', '農産物・果物・畜産（和牛など）', ['農林水産物・食品'], ['果物', '牛肉', 'コメ']],
  ['health', '健康食品・ビーガン・オーガニック', ['農林水産物・食品'], ['健康志向', 'ビーガン', 'オーガニック', 'グルテンフリー', 'サプリメント', '有機JAS', 'ハラール']],
  ['beauty', '化粧品・美容', ['デザイン（日用品）'], ['化粧品・美容']],
  ['craft', '工芸品・雑貨・インテリア・ギフト', ['デザイン（日用品）', '消費財・ライフスタイル'], ['雑貨・インテリア', '工芸', 'ギフト', '食器', '日用品', '消費財']],
  ['textile', 'ファッション・繊維', ['ファッション・繊維'], ['繊維']],
  ['machine', '機械・部品・電子', ['機械・機器'], ['工作機械', '産業機械', '自動化', '電子部品', '半導体', '自動車部品', '金属加工']],
  ['med', '医療・介護・ヘルスケア', ['ライフサイエンス'], ['医療機器', '介護・高齢者', 'バイオ', '介護食']],
  ['tech', 'IT・スタートアップ', ['イノベーション'], ['テック']],
  ['content', 'アニメ・ゲーム・コンテンツ', ['コンテンツ'], ['コンテンツ']],
  ['env', '環境・エネルギー・インフラ', ['環境・エネルギー'], ['環境・エネルギー', 'インフラ']],
];

// 入力された言葉 → 品目タグ
const SYN = [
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
  [/健康|機能性|サプリ|発酵|麹|こうじ|甘酒|酵素|プロテイン|ダイエット/, ['健康志向', 'サプリメント']],
  [/ハラール|ハラル|ムスリム/, ['ハラール']],
  [/介護食|やわらか/, ['介護食']],
  [/加工食品|総菜|惣菜|レトルト|インスタント/, ['加工食品', 'インスタント食品']],
  [/OEM|PB|プライベートブランド/, ['OEM']],
  [/外食|レストラン|業務用/, ['外食']],
  [/化粧品|コスメ|スキンケア|美容|ヘアケア|ネイル|香水/, ['化粧品・美容']],
  [/雑貨|インテリア|家具|照明|ギフト|日用品|生活用品/, ['雑貨・インテリア', 'ギフト', '日用品']],
  [/工芸|伝統工芸|漆|陶器|陶磁器|焼き物|焼物|九谷|輪島|金箔|和紙|木工|器/, ['工芸', '雑貨・インテリア']],
  [/食器|テーブルウェア|箸|包丁|刃物/, ['食器', '雑貨・インテリア']],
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
  [/環境|エネルギー|水素|再エネ|太陽光|インフラ|建設|復興/, ['環境・エネルギー', 'インフラ']],
];

const REGIONS = ['すべて', 'ASEAN', '南アジア', '東アジア', '中東・アフリカ', '欧州', '北米', '中南米', '中央アジア'];
const F = { data: null, world: null, biz: '', q: '', region: 'すべて', when: 'future', sel: null, ready: false };
const R = Math.PI / 180;
const today = (() => { const d = new Date(Date.now() + 9 * 3600e3); return d.toISOString().slice(0, 10); })();

function proj(lng, lat) {
  const w = F.world; const l = lng * R; const p = lat * R; const p2 = p * p; const p4 = p2 * p2;
  const x = l * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)));
  const y = p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)));
  return [w.tx + w.k * x, w.ty - w.k * y];
}
const endOf = (f) => f.end || (f.start.length === 7 ? f.start + '-28' : f.start);
const isFuture = (f) => endOf(f) >= today;
const fmtDate = (f) => {
  const d = (s) => { const [y, m, dd] = s.split('-'); return dd ? `${y}年${+m}月${+dd}日` : `${y}年${+m}月`; };
  if (!f.end) return d(f.start);
  const [y1, m1] = f.start.split('-'); const [y2, m2, d2] = f.end.split('-');
  return y1 === y2 && m1 === m2 ? `${d(f.start)}〜${+d2}日` : `${d(f.start)}〜${d(f.end)}`;
};

function wanted() {
  const b = BIZ.find((x) => x[0] === F.biz) || BIZ[0];
  const tags = new Set(b[3]); const words = [];
  for (const raw of F.q.split(/[、,，・\s／/]+/).map((s) => s.trim()).filter(Boolean)) {
    words.push(raw);
    for (const [re, ts] of SYN) if (re.test(raw)) ts.forEach((t) => tags.add(t));
  }
  return { cats: b[2], tags, words, any: !!(F.biz || words.length) };
}

function scoreAll() {
  const w = wanted();
  return F.data.fairs.map((f) => {
    let s = 0; const why = [];
    if (w.cats.includes(f.cat)) { s += 3; why.push(f.cat); }
    const hit = f.tags.filter((t) => w.tags.has(t));
    s += Math.min(hit.length, 5) * 2; why.push(...hit);
    if (f.tags.includes('食品全般') && w.cats.includes('農林水産物・食品') && !hit.includes('食品全般')) { s += 1; why.push('食品全般'); }
    if (f.tags.includes('総合') && w.any) { s += 1; }
    for (const word of w.words) {
      if ((f.name + f.note + f.country + f.city).toLowerCase().includes(word.toLowerCase())) { s += 2; why.push(word); }
    }
    const fut = isFuture(f);
    return { f, s: w.any ? s : 1, why: [...new Set(why)], fut };
  }).filter((x) => (!w.any || x.s > 0)
    && (F.region === 'すべて' || x.f.region === F.region || x.f.country === F.region)
    && (F.when === 'all' || x.fut))
    .sort((a, b) => (b.s - a.s) || (Number(b.fut) - Number(a.fut)) || (a.f.start < b.f.start ? -1 : 1));
}

function drawMap(list) {
  const svg = $('#wmap'); const w = F.world;
  const isoHit = new Map();
  for (const x of list) isoHit.set(String(x.f.iso), (isoHit.get(String(x.f.iso)) || 0) + 1);
  if (!F.ready) {
    svg.innerHTML = `<g id="wc">${w.countries.map((c) => `<path data-iso="${esc(c.id)}" d="${c.d}"><title>${esc(c.n)}</title></path>`).join('')}</g><g id="wp"></g>`;
    F.ready = true;
  }
  svg.querySelectorAll('#wc path').forEach((p) => p.classList.toggle('on', isoHit.has(p.dataset.iso)));
  // 都市ごとにまとめる
  const byCity = new Map();
  list.forEach((x, i) => { const k = x.f.city; if (!byCity.has(k)) byCity.set(k, []); byCity.get(k).push({ ...x, rank: i + 1 }); });
  const pts = [...byCity.values()].map((arr) => ({ arr, xy: proj(arr[0].f.lng, arr[0].f.lat), best: arr[0].rank, fut: arr.some((a) => a.fut) }));
  // 表示範囲：該当する点にあわせて寄せる
  let vb = [0, 0, w.w, w.h];
  if (pts.length && F.region !== 'すべて') {
    const xs = pts.map((p) => p.xy[0]); const ys = pts.map((p) => p.xy[1]);
    let x0 = Math.min(...xs); let x1 = Math.max(...xs); let y0 = Math.min(...ys); let y1 = Math.max(...ys);
    const cw = Math.max(x1 - x0, 160); const ch = Math.max(y1 - y0, 90);
    const cx = (x0 + x1) / 2; const cy = (y0 + y1) / 2; let vw = cw * 1.6; let vh = ch * 1.6;
    if (vw / vh > w.w / w.h) vh = vw * w.h / w.w; else vw = vh * w.w / w.h;
    vb = [cx - vw / 2, cy - vh / 2, vw, vh];
  }
  svg.setAttribute('viewBox', vb.map((v) => v.toFixed(1)).join(' '));
  const k = vb[2] / (svg.clientWidth || w.w); // 画面上の大きさ（px）を保つ
  pts.sort((a, b) => b.best - a.best);
  $('#wp').innerHTML = pts.map((p) => {
    const top = p.best <= 10 && wanted().any; const r = (top ? 11 : 7) * k;
    const label = top ? String(p.best) : (p.arr.length > 1 ? String(p.arr.length) : '');
    return `<g class="pin${top ? ' top' : ''}${p.fut ? '' : ' past'}${F.sel === p.arr[0].f.city ? ' sel' : ''}" data-city="${esc(p.arr[0].f.city)}" tabindex="0" role="button" aria-label="${esc(p.arr[0].f.city)} ${p.arr.length}件">
      <circle cx="${p.xy[0].toFixed(1)}" cy="${p.xy[1].toFixed(1)}" r="${r.toFixed(2)}"></circle>
      ${label ? `<text x="${p.xy[0].toFixed(1)}" y="${p.xy[1].toFixed(1)}" font-size="${(12 * k).toFixed(2)}">${label}</text>` : ''}</g>`;
  }).join('');
}

function cards(list) {
  const w = wanted();
  const shown = F.sel ? list.filter((x) => x.f.city === F.sel) : list;
  $('#fCount').textContent = `${shown.length}件` + (F.sel ? `（${F.sel}）` : '');
  $('#fList').innerHTML = shown.length ? shown.map((x) => {
    const f = x.f; const rank = list.indexOf(x) + 1;
    return `<article class="case fair${x.fut ? '' : ' past'}" id="fair-${esc(f.id)}">
      <div class="org">${w.any ? `<span class="rank">${rank}</span>` : ''}${esc(f.country)}・${esc(f.city)}｜${esc(f.cat)}</div>
      <h4>${esc(f.name)}</h4>
      <div class="tags"><span class="tag money">${esc(fmtDate(f))}</span>${x.fut ? '' : '<span class="tag">終了（次回は公式サイトで確認）</span>'}<span class="tag">募集開始：${esc(f.recruit)}</span><span class="tag fit3">ジェトロ出展支援</span></div>
      <p>${esc(f.note)}</p>
      ${x.why.length && w.any ? `<p class="why">合う理由：${x.why.map((t) => `<b>${esc(t)}</b>`).join('・')}</p>` : ''}
      <p class="ftags">有望品目・分野：${f.tags.map((t) => `<span${w.tags.has(t) ? ' class="hit"' : ''}>${esc(t)}</span>`).join('、')}</p>
      <div class="row">${/^https:\/\//.test(f.jetro) ? `<a href="${esc(f.jetro)}" target="_blank" rel="noopener">ジェトロ募集ページ</a>` : ''}${/^https:\/\//.test(f.url) ? `<a href="${esc(f.url)}" target="_blank" rel="noopener">公式サイト</a>` : ''}${f.contact ? `<span class="note">問合せ：ジェトロ${esc(f.contact)}</span>` : ''}</div>
    </article>`;
  }).join('') : '<div class="empty">条件に合う展示会がない。地域を「すべて」にするか、「終了分も表示」を選ぶか、言葉を変えてみてほしい。</div>';
}

function summary(list) {
  const w = wanted();
  if (!w.any) { $('#fSum').textContent = 'ジェトロが出展を支援する海外展示会の一覧。業態か商品を入れると、合う順に並べ替える。'; return; }
  const fut = list.filter((x) => x.fut);
  const top = fut[0] || list[0];
  $('#fSum').innerHTML = list.length
    ? `合いそうな展示会は<b>${list.length}件</b>${F.when === 'future' ? '（これから開催）' : ''}。いちばん合うのは<b>${esc(top.f.name)}</b>（${esc(top.f.country)}、${esc(fmtDate(top.f))}）。`
    : '合う展示会が見つからなかった。';
}

function render() {
  const list = scoreAll();
  $('#fRegions').innerHTML = REGIONS.map((r) => `<button class="chip" data-freg="${esc(r)}" aria-pressed="${F.region === r}">${esc(r)}</button>`).join('');
  $('#fWhen').innerHTML = [['future', 'これから開催'], ['all', '終了分も表示']].map(([v, t]) => `<button class="chip" data-fwhen="${v}" aria-pressed="${F.when === v}">${t}</button>`).join('');
  if (F.sel && !list.some((x) => x.f.city === F.sel)) F.sel = null;
  drawMap(list); cards(list); summary(list);
  $('#fClear').hidden = !F.sel;
}

export async function show() {
  if (F.data) { render(); return; }
  const [data, world] = await Promise.all([fetch('data/fairs.json').then((r) => r.json()), fetch('data/world.json').then((r) => r.json())]);
  F.data = data; F.world = world;
  $('#fBiz').innerHTML = BIZ.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('');
  $('#fSrc').innerHTML = data.meta.sources.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>`).join('、');
  { const [y, m, d] = data.meta.asOf.split('-'); $('#fAsOf').textContent = `${y}年${+m}月${+d}日`; }
  $('#fBiz').addEventListener('change', (e) => { F.biz = e.target.value; F.sel = null; render(); });
  let t; $('#fQ').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { F.q = e.target.value.trim(); F.sel = null; render(); }, 250); });
  $('#fForm').addEventListener('submit', (e) => { e.preventDefault(); F.q = $('#fQ').value.trim(); render(); $('#fMapBox').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  document.querySelectorAll('[data-ex]').forEach((b) => b.addEventListener('click', () => { const [biz, q] = b.dataset.ex.split('|'); F.biz = biz; F.q = q; $('#fBiz').value = biz; $('#fQ').value = q; F.sel = null; render(); }));
  $('#viewFairs').addEventListener('click', (e) => {
    const r = e.target.closest('[data-freg]'); if (r) { F.region = r.dataset.freg; F.sel = null; render(); return; }
    const wv = e.target.closest('[data-fwhen]'); if (wv) { F.when = wv.dataset.fwhen; render(); return; }
    const p = e.target.closest('.pin'); if (p) { F.sel = F.sel === p.dataset.city ? null : p.dataset.city; render(); $('#fList').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); return; }
    if (e.target.closest('#fClear')) { F.sel = null; render(); }
  });
  $('#wmap').addEventListener('keydown', (e) => { const p = e.target.closest('.pin'); if (p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); p.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
  const tip = $('#wtip'); const fig = $('#fMapBox .fig');
  $('#wmap').addEventListener('pointermove', (e) => {
    const p = e.target.closest('.pin'); if (!p) { tip.style.opacity = 0; return; }
    const list = scoreAll().filter((x) => x.f.city === p.dataset.city);
    const rc = fig.getBoundingClientRect();
    tip.innerHTML = `<b>${esc(p.dataset.city)}</b><br>${list.slice(0, 4).map((x) => esc(x.f.name)).join('<br>')}${list.length > 4 ? `<br>ほか${list.length - 4}件` : ''}`;
    tip.style.left = `${e.clientX - rc.left}px`; tip.style.top = `${e.clientY - rc.top}px`; tip.style.opacity = 1;
  });
  $('#wmap').addEventListener('pointerleave', () => { tip.style.opacity = 0; });
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (!$('#viewFairs').hidden) render(); }, 200); });
  render();
}
