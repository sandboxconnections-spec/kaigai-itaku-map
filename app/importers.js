// 海外インポーター：ジェトロの参加バイヤー一覧＋自社で追加した企業を、品目・国・業種で探す。社内メモもここで残す
import { esc, loadWorld, drawWorld, wirePins } from './worldmap.js';
import { CATS, CAT_WORDS as MAP } from './buyer_match.js';
import { foundHtml, groups, seenOf, toImporter, waiting } from './importer_found.js';

const $ = (s, r = document) => r.querySelector(s);

const REGIONS = ['すべて', 'ASEAN', '南アジア', '東アジア', 'オセアニア', '中東・アフリカ', '欧州', '北米', '中南米', '中央アジア'];
const TYPES = ['すべて', '商社・卸売業', '小売業', '外食', '食品加工業', 'EC'];
const ST = ['未接触', '候補', '連絡済み', '商談中', '取引中', '見送り'];
// 外部検索に使う英語
const EN_CAT = { '調味料・食用油・ドレッシング・スパイス': 'Japanese seasoning soy sauce miso', 菓子類: 'Japanese confectionery snacks', 酒類: 'sake Japanese liquor', 飲料: 'Japanese tea beverages',
  '米・雑穀・麺類': 'Japanese rice noodles', 冷凍食品: 'Japanese frozen food', 冷蔵食品: 'Japanese chilled food', 魚介類: 'Japanese seafood', 水産加工品: 'Japanese processed seafood', 精肉: 'wagyu beef',
  肉加工品: 'processed meat', '野菜・フルーツ': 'Japanese fruit', 健康食品: 'health food vegan organic', '製菓・製パン材料': 'bakery ingredients', '缶詰・瓶詰・粉類・乾物': 'canned food dried food',
  レトルト食品: 'retort pouch ready meals', 'パン・シリアル・ジャム・はちみつ': 'jam honey cereal', 'ベビー・マタニティ食品': 'baby food' };
const EN_COUNTRY = { タイ: 'Thailand', シンガポール: 'Singapore', マレーシア: 'Malaysia', ベトナム: 'Vietnam', インドネシア: 'Indonesia', フィリピン: 'Philippines', カンボジア: 'Cambodia',
  インド: 'India', バングラデシュ: 'Bangladesh', スリランカ: 'Sri Lanka', 中国: 'China', 台湾: 'Taiwan', 香港: 'Hong Kong', 韓国: 'Korea', 米国: 'USA', カナダ: 'Canada',
  英国: 'UK', フランス: 'France', ドイツ: 'Germany', イタリア: 'Italy', スペイン: 'Spain', オランダ: 'Netherlands', UAE: 'UAE', サウジアラビア: 'Saudi Arabia',
  オーストラリア: 'Australia', ブラジル: 'Brazil', メキシコ: 'Mexico' };
const REGION_EN = { ASEAN: 'Southeast Asia', 南アジア: 'India', 東アジア: 'Asia', オセアニア: 'Australia', '中東・アフリカ': 'Middle East', 欧州: 'Europe', 北米: 'USA', 中南米: 'Latin America', 中央アジア: 'Central Asia' };

const I = { list: [], tracking: {}, ctx: null, read: false, only: '', pend: '', q: '', cat: '', region: 'すべて', type: 'すべて', st: 'すべて', field: 'すべて', sel: null, wired: false, loaded: false, obs: [], skips: [], seen: new Map(), fv: 'wait', fbusy: '', fmsg: '', fmax: 3 };

function wanted() {
  const cats = new Set(I.cat ? [I.cat] : []); const words = [];
  for (const raw of I.q.split(/[、,，・\s／/]+/).map((s) => s.trim()).filter(Boolean)) {
    words.push(raw); for (const [re, c] of MAP) if (re.test(raw)) cats.add(c);
  }
  return { cats, words, any: !!(I.cat || words.length) };
}
const stOf = (id) => I.tracking[id]?.status || '未接触';

function scoreAll() {
  const w = wanted();
  return I.list.map((m) => {
    let s = 0; const why = [];
    m.interests.forEach((c, i) => { if (w.cats.has(c)) { s += Math.max(4 - i, 1); why.push(`${c}（${i + 1}位）`); } });
    for (const word of w.words) {
      if ([m.name, m.detail, m.country, m.city, m.category, m.interests.join(' ')].join(' ').toLowerCase().includes(word.toLowerCase())) { s += 2; why.push(word); }
    }
    return { m, s: w.any ? s : 1, why };
  }).filter((x) => (!I.only || x.m.id === I.only) && (!w.any || x.s > 0)
    && (I.region === 'すべて' || x.m.region === I.region || x.m.country === I.region)
    && (I.type === 'すべて' || x.m.buyer_types.some((t) => t.includes(I.type)))
    && (I.field === 'すべて' || x.m.category === I.field)
    && (I.st === 'すべて' || stOf(x.m.id) === I.st))
    .sort((a, b) => (b.s - a.s) || a.m.country.localeCompare(b.m.country, 'ja') || a.m.name.localeCompare(b.m.name));
}

function ownerField(id) {
  const v = I.tracking[id]?.owner_name || ''; const ms = I.ctx.members();
  if (!ms.length) return `<input data-i="owner" maxlength="40" value="${esc(v)}" placeholder="担当者名">`;
  return `<select data-i="owner"><option value="">（未定）</option>${ms.map((m) => `<option${m.name === v ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select>`;
}

function cards(list) {
  const w = wanted();
  const shown = I.sel ? list.filter((x) => (x.m.city || x.m.country) === I.sel) : list;
  $('#iCount').textContent = `${shown.length}社` + (I.sel ? `（${I.sel}）` : '');
  const open = new Set([...document.querySelectorAll('#iList details.edit[open]')].map((d) => d.dataset.id));
  $('#iList').innerHTML = shown.length ? shown.map((x, idx) => {
    const m = x.m; const t = I.tracking[m.id] || {};
    return `<article class="case fair">
      <div class="org">${w.any ? `<span class="rank">${list.indexOf(x) + 1}</span>` : ''}${esc(m.country)}${m.city ? '・' + esc(m.city) : ''}｜${esc(m.buyer_types.join('・'))}${m.category && m.category !== '食品・飲料' ? `｜${esc(m.category)}` : ''}</div>
      <h4>${esc(m.name)}</h4>
      <div class="tags">${m.interests.map((c, i) => `<span class="tag${w.cats.has(c) ? ' fit3' : ''}">${i + 1}. ${esc(c)}</span>`).join('')}</div>
      ${m.detail ? `<p>具体的な関心：${esc(m.detail)}</p>` : ''}
      ${I.seen.get(m.id) ? `<p class="why">${esc(I.seen.get(m.id).text)}</p>` : ''}
      ${x.why.length && w.any ? `<p class="why">合う理由：${x.why.map((s) => `<b>${esc(s)}</b>`).join('・')}</p>` : ''}
      <p class="ftags">出典：${/^https:\/\//.test(m.source_url) ? `<a href="${esc(m.source_url)}" target="_blank" rel="noopener">${esc(m.source || '')}</a>` : esc(m.source || '社内で追加')}</p>
      <div class="row">${/^https?:\/\//.test(m.url) ? `<a href="${esc(m.url)}" target="_blank" rel="noopener">ウェブサイト</a>` : '<span class="note">ウェブサイトの記載なし</span>'}
        <select data-ist="${esc(m.id)}" aria-label="社内の状況">${ST.map((s) => `<option${s === stOf(m.id) ? ' selected' : ''}>${s}</option>`).join('')}</select></div>
      ${t.owner_name || t.memo ? `<div class="track">${t.owner_name ? `<span>担当：${esc(t.owner_name)}</span>` : ''}${t.memo ? '<span>メモあり</span>' : ''}</div>` : ''}
      <details class="edit" data-id="${esc(m.id)}"><summary>担当・メモ</summary>
        <div class="g"><label><span class="f">担当者</span>${ownerField(m.id)}</label></div>
        <label><span class="f">メモ（どの顧客に合いそうか、連絡の記録など）</span><textarea data-i="memo" maxlength="2000">${esc(t.memo || '')}</textarea></label>
        <div class="row"><span class="note" data-msg></span><button class="btn" data-isave="${esc(m.id)}">保存する</button></div>
      </details>
    </article>`;
  }).join('') : '<div class="empty">条件に合う企業がない。地域・業種を「すべて」にするか、下の「外部で探す」から検索してほしい。</div>';
  for (const id of open) document.querySelector(`#iList details.edit[data-id="${CSS.escape(id)}"]`)?.setAttribute('open', '');
}

function links() {
  const w = wanted();
  const prod = [...w.cats].map((c) => EN_CAT[c]).filter(Boolean)[0] || w.words.join(' ') || 'Japanese food';
  const place = EN_COUNTRY[I.region] || REGION_EN[I.region] || '';
  const g = (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;
  const items = [
    ['Google：輸入業者', g(`${prod} importer ${place}`)],
    ['Google：ディストリビューター', g(`${prod} distributor ${place}`)],
    ['LinkedIn の企業ページ', g(`site:linkedin.com/company ${prod} importer ${place}`)],
    ['Europages（欧州の企業名鑑）', g(`site:europages.co.uk ${prod} importer`)],
    ['Kompass（企業名鑑）', g(`site:kompass.com ${prod} importer ${place}`)],
    ['ジェトロの参加バイヤー一覧を探す', g('site:jetro.go.jp 参加バイヤー一覧 ' + (w.words.join(' ') || '食品'))],
  ];
  $('#iLinks').innerHTML = `<p class="note">検索語：<b>${esc(prod)}${place ? ' / ' + esc(place) : ''}</b>（品目と地域の選び方で変わる）</p>` + items.map(([t, u]) => `<a class="btn" href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`).join('');
}

function drawMap(list) {
  const w = wanted(); const byCity = new Map();
  list.forEach((x, i) => { const k = x.m.city || x.m.country; if (x.m.lat == null) return; if (!byCity.has(k)) byCity.set(k, []); byCity.get(k).push({ ...x, rank: i + 1 }); });
  const points = [...byCity.values()].map((arr) => ({ key: arr[0].m.city || arr[0].m.country, lng: arr[0].m.lng, lat: arr[0].m.lat, label: w.any && arr[0].rank <= 10 ? String(arr[0].rank) : (arr.length > 1 ? String(arr.length) : ''), cls: w.any && arr[0].rank <= 10 ? 'top' : '', title: `${arr[0].m.city || arr[0].m.country} ${arr.length}社` }));
  drawWorld($('#imap'), { on: new Set(), points, zoom: I.region !== 'すべて', sel: I.sel });
}

function chipsHtml(items, attr, cur) { return items.map((v) => `<button class="chip" data-${attr}="${esc(v)}" aria-pressed="${cur === v}">${esc(v)}</button>`).join(''); }
const found = () => groups(I.obs, I.list, I.skips);
/** ホームの「対応がいること」に出す数：確かめる待ちの輸入者 */
export async function foundCount(ctx) { I.ctx = ctx; if (!I.read) { await load(); I.read = true; } return waiting(found()).length; }
async function linkObs(ids, id) {
  for (let i = 0; i < ids.length; i += 50) {
    const part = ids.slice(i, i + 50);
    if (I.ctx.demo) lsSet('links', { ...ls('links', {}), ...Object.fromEntries(part.map((o) => [o, id])) });
    else { const { data, error } = await I.ctx.sb.from('field_observations').update({ importer_id: id, updated_at: new Date().toISOString() }).in('id', part).select('id'); if (error) throw error; if (data.length !== part.length) throw new Error('一部の写真をつなげなかった。画面を読み込みなおす'); }
    for (const o of I.obs) if (part.includes(o.id)) o.importer_id = id;
  }
}
/** 棚で見つけた会社を決める：名簿に入れる・名簿の会社につなぐ・対象外・戻す */
async function decideFound(key, act, id) {
  const g = found().find((x) => x.key === key); if (!g || I.fbusy) return; I.fbusy = key; I.fmsg = '保存中…'; paintFound();
  try {
    if (act === 'add') {
      let row = toImporter(g, I.list);
      if (I.ctx.demo) { row = { id: 'u' + Date.now().toString(36), lat: null, lng: null, ...row }; lsSet('added', [...ls('added', []), row]); }
      else { const { data, error } = await I.ctx.sb.from('importers').insert({ ...row, created_by: I.ctx.email() }).select().single(); if (error) throw error; row = { ...data, buyer_types: data.buyer_types || [], interests: data.interests || [] }; }
      I.list.push(row); await linkObs(g.open, row.id); await saveTracking(row.id, { status: '候補' }); I.fmsg = `「${g.name}」を名簿に入れた（状況は「候補」）。`;
    } else if (act === 'link') { await linkObs(g.open, id); I.fmsg = `「${g.name}」の写真を、名簿の会社につないだ。`; }
    else if (act === 'skip') {
      const rows = g.keys.map((k) => ({ key: k.slice(0, 200), name: g.name.slice(0, 200) }));
      if (I.ctx.demo) lsSet('skips', [...I.skips, ...rows]); else { const { error } = await I.ctx.sb.from('importer_skips').upsert(rows, { onConflict: 'key', ignoreDuplicates: true }); if (error) throw error; }
      I.skips = [...I.skips, ...rows]; I.fmsg = `「${g.name}」を対象外にした。「対象外」から戻せる。`;
    } else if (act === 'back') {
      if (!I.ctx.demo) { const { error } = await I.ctx.sb.from('importer_skips').delete().in('key', g.keys); if (error) throw error; }
      I.skips = I.skips.filter((s) => !g.keys.includes(s.key)); if (I.ctx.demo) lsSet('skips', I.skips); I.fmsg = `「${g.name}」を、確かめる待ちに戻した。`;
    }
  } catch (err) { I.fmsg = '保存できなかった：' + (err.message || ''); }
  I.fbusy = ''; render();
}
function paintFound() { $('#iFound').innerHTML = foundHtml(found(), { view: I.fv, can: I.ctx.internal(), busy: I.fbusy, msg: I.fmsg, max: I.fmax }); }

function render() {
  I.seen = seenOf(I.obs); paintFound();
  const list = scoreAll(); const w = wanted();
  $('#iRegions').innerHTML = chipsHtml(REGIONS, 'ireg', I.region);
  $('#iTypes').innerHTML = chipsHtml(TYPES, 'itype', I.type);
  $('#iSts').innerHTML = chipsHtml(['すべて', ...ST], 'ist2', I.st);
  $('#iFields').innerHTML = chipsHtml(['すべて', ...new Set(I.list.map((m) => m.category).filter(Boolean))], 'ifield', I.field);
  if (I.sel && !list.some((x) => (x.m.city || x.m.country) === I.sel)) I.sel = null;
  const nC = new Set(list.map((x) => x.m.country)).size;
  $('#iSum').innerHTML = I.only ? '検索で選んだインポーターだけを出している。<button type="button" class="btn sm" data-ionly>全部のインポーターに戻す</button>' : w.any ? (list.length ? `合いそうな企業は<b>${list.length}社</b>（${nC}か国）。いちばん合うのは<b>${esc(list[0].m.name)}</b>（${esc(list[0].m.country)}）。` : '登録済みの企業には見つからなかった。下の「外部で探す」を使ってほしい。')
    : `登録済みのインポーターは<b>${I.list.length}社</b>。この条件では${list.length}社（${nC}か国）。品目を入れると、関心の高い順に並べ替える。`;
  drawMap(list); cards(list); links();
  $('#iClear').hidden = !I.sel;
}

async function load() {
  if (I.ctx.demo) {
    const d = await fetch('data/importers.json').then((r) => r.json());
    I.list = [...d.importers, ...ls('added', [])]; I.tracking = ls('tracking', {});
    const c = await fetch('data/companies_sample.json').then((r) => r.json()).catch(() => ({})); const link = ls('links', {});
    I.obs = (c.observations || []).map((o) => ({ ...o, reg: o.raw?.label_reg_no || '', importer_id: link[o.id] || o.importer_id || null })); I.skips = ls('skips', []); return;
  }
  const fnd = loadFound(); fnd.catch(() => {});   // 名簿を待たずに始める（ホームも使うので、順番に待つと遅くなる）
  const [a, b] = await Promise.all([I.ctx.sb.from('importers').select('*').order('country'), I.ctx.sb.from('importer_tracking').select('*')]);
  if (a.error) throw a.error; if (b.error) throw b.error;
  I.list = a.data.map((r) => ({ ...r, buyer_types: r.buyer_types || [], interests: r.interests || [] }));
  I.tracking = Object.fromEntries(b.data.map((r) => [r.importer_id, r]));
  await fnd;
}
// 棚で見つけた輸入者（v59）：ラベルに輸入者の名前がある記録だけを読む。1回に1000行までなので、分けて読む
const OBS = 'id,importer_name,importer_address,importer_country,manufacturer_name,country,city,store,product_name,brand,captured_at,importer_id,status,review_status,reg:raw->>label_reg_no';
async function loadFound() {
  const sb = I.ctx.sb, out = [];
  const obs = async () => { for (let from = 0; from < 10000; from += 1000) { const { data, error } = await sb.from('field_observations').select(OBS).neq('importer_name', '').order('id').range(from, from + 999); if (error) throw error; out.push(...data); if (data.length < 1000) break; } };
  const [, k] = await Promise.all([obs(), sb.from('importer_skips').select('key,name')]); I.obs = out; I.skips = k.error ? [] : k.data;
}
const ls = (k, d) => { try { return JSON.parse(localStorage.getItem('imp:' + k)) ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem('imp:' + k, JSON.stringify(v)); } catch { /* 保存できない */ } };

async function saveTracking(id, patch) {
  const row = { ...(I.tracking[id] || { status: '未接触', owner_name: '', memo: '' }), ...patch, importer_id: id, updated_at: new Date().toISOString(), updated_by: I.ctx.email() };
  if (I.ctx.demo) { I.tracking[id] = row; lsSet('tracking', I.tracking); return; }
  const { data, error } = await I.ctx.sb.from('importer_tracking').upsert(row).select().single();
  if (error) throw error; I.tracking[id] = data;
}

async function addImporter(e) {
  e.preventDefault(); const msg = $('#iaMsg');
  const url = $('#iaUrl').value.trim(); if (url && !/^https?:\/\//.test(url)) { msg.textContent = 'URLは http(s):// で始まるものだけ登録できる。'; return; }
  const ints = [$('#iaC1').value, $('#iaC2').value, $('#iaC3').value].filter(Boolean);
  const doc = { name: $('#iaName').value.trim(), country: $('#iaCountry').value.trim(), city: $('#iaCity').value.trim(), region: $('#iaRegion').value,
    buyer_types: [...document.querySelectorAll('#iaTypes input:checked')].map((c) => c.value), interests: ints, detail: $('#iaDetail').value.trim(),
    url, category: '食品・飲料', source: '社内で追加', source_url: '', origin: '追加', lat: null, lng: null };
  if (!doc.name || !doc.country) { msg.textContent = '企業名と国は必須。'; return; }
  $('#iaBtn').disabled = true; msg.textContent = '保存中…';
  try {
    if (I.ctx.demo) { const row = { id: 'u' + Date.now().toString(36), ...doc }; lsSet('added', [...ls('added', []), row]); I.list.push(row); }
    else { const { data, error } = await I.ctx.sb.from('importers').insert({ ...doc, created_by: I.ctx.email() }).select().single(); if (error) throw error; I.list.push({ ...data, buyer_types: data.buyer_types || [], interests: data.interests || [] }); }
    msg.textContent = '追加した（地図には出ないが、一覧と検索には出る）。'; $('#iaForm').reset(); render();
  } catch (err) { msg.textContent = '保存できなかった：' + (err.message || ''); }
  $('#iaBtn').disabled = false;
}

// さがす（find.js）：押すと、そのインポーターだけに絞り込んで開く
export async function findRows(ctx) {
  I.ctx = ctx; if (!I.read) { await load(); I.read = true; }
  return I.list.map((m) => ({ kind: '海外インポーター', tab: 'importers', title: m.name, sub: [m.country, m.city, stOf(m.id)].filter(Boolean).join('・'), text: [m.detail, m.category, ...m.interests].join(' '), pick: () => { I.pend = m.id; } }));
}
export async function show(ctx) {
  I.ctx = ctx;
  if (!I.loaded) { await loadWorld(); if (!I.read) { await load(); I.read = true; } I.loaded = true; }
  if (!I.wired) {
    I.wired = true;
    $('#iCat').innerHTML = '<option value="">選ばない</option>' + CATS.map((c) => `<option>${esc(c)}</option>`).join('');
    ['#iaC1', '#iaC2', '#iaC3'].forEach((s, i) => { $(s).innerHTML = `<option value="">${i + 1}位（任意）</option>` + CATS.map((c) => `<option>${esc(c)}</option>`).join(''); });
    $('#iaRegion').innerHTML = REGIONS.slice(1).map((r) => `<option>${esc(r)}</option>`).join('');
    $('#iaTypes').innerHTML = TYPES.slice(1).map((t) => `<label class="chk"><input type="checkbox" value="${esc(t)}"> ${esc(t)}</label>`).join('');
    $('#iCat').addEventListener('change', (e) => { I.cat = e.target.value; I.sel = null; render(); });
    let t; $('#iQ').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { I.q = e.target.value.trim(); I.sel = null; render(); }, 250); });
    $('#iForm').addEventListener('submit', (e) => { e.preventDefault(); I.q = $('#iQ').value.trim(); render(); });
    document.querySelectorAll('#viewImporters [data-iex]').forEach((b) => b.addEventListener('click', () => { I.q = b.dataset.iex; $('#iQ').value = I.q; I.cat = ''; $('#iCat').value = ''; I.sel = null; render(); }));
    $('#iaForm').addEventListener('submit', addImporter);
    // 絞り込みを触ったら、「さがす」で選んだ1社だけの表示をやめる（ほかの処理より先に）
    $('#viewImporters').addEventListener('input', (e) => { if (['iQ', 'iCat'].includes(e.target.id)) I.only = ''; }, true);
    $('#viewImporters').addEventListener('click', (e) => { if (e.target.closest('[data-ireg],[data-itype],[data-ist2],[data-ifield],[data-iex],#iForm button')) I.only = ''; }, true);
    $('#viewImporters').addEventListener('click', async (e) => {
      if (e.target.closest('[data-ionly]')) { I.only = ''; render(); return; }
      const fv = e.target.closest('[data-ifv]'); if (fv) { I.fv = fv.dataset.ifv; I.fmsg = ''; I.fmax = 3; paintFound(); return; }
      if (e.target.closest('[data-ifmore]')) { I.fmax += 20; paintFound(); return; }
      const fc = e.target.closest('[data-if]'); const fb = fc && e.target.closest('[data-ifadd],[data-iflink],[data-ifskip],[data-ifback]');
      if (fb) { const d = fb.dataset; await decideFound(fc.dataset.if, 'ifadd' in d ? 'add' : 'iflink' in d ? 'link' : 'ifskip' in d ? 'skip' : 'back', d.iflink); return; }
      const r = e.target.closest('[data-ireg]'); if (r) { I.region = r.dataset.ireg; I.sel = null; render(); return; }
      const ty = e.target.closest('[data-itype]'); if (ty) { I.type = ty.dataset.itype; render(); return; }
      const s2 = e.target.closest('[data-ist2]'); if (s2) { I.st = s2.dataset.ist2; render(); return; }
      const fd = e.target.closest('[data-ifield]'); if (fd) { I.field = fd.dataset.ifield; I.sel = null; render(); return; }
      if (e.target.closest('#iClear')) { I.sel = null; render(); return; }
      const sv = e.target.closest('[data-isave]');
      if (sv) {
        e.preventDefault(); const box = sv.closest('details'); const m = box.querySelector('[data-msg]'); m.textContent = '保存中…';
        try { await saveTracking(sv.dataset.isave, { owner_name: box.querySelector('[data-i="owner"]').value, memo: box.querySelector('[data-i="memo"]').value }); render(); }
        catch (err) { m.textContent = '保存できなかった：' + (err.message || ''); }
      }
    });
    $('#viewImporters').addEventListener('change', async (e) => {
      const s = e.target.closest('select[data-ist]'); if (!s) return;
      try { await saveTracking(s.dataset.ist, { status: s.value }); } catch (err) { alertLine(err); }
      render();
    });
    wirePins($('#imap'), $('#itip'), $('#iMapBox .fig'), {
      onPick: (key) => { I.sel = I.sel === key ? null : key; render(); $('#iList').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); },
      tipHtml: (key) => { const l = scoreAll().filter((x) => (x.m.city || x.m.country) === key); return `<b>${esc(key)}</b><br>${l.slice(0, 5).map((x) => esc(x.m.name)).join('<br>')}${l.length > 5 ? `<br>ほか${l.length - 5}社` : ''}`; },
    });
    let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (!$('#viewImporters').hidden) render(); }, 200); });
  }
  if (I.pend) { Object.assign(I, { cat: '', q: '', region: 'すべて', type: 'すべて', field: 'すべて', st: 'すべて', sel: null, only: I.pend, pend: '' }); $('#iCat').value = ''; $('#iQ').value = ''; }
  render();
}
function alertLine(err) { const s = document.querySelector('#state'); if (s) s.textContent = '保存できなかった：' + (err.message || ''); }
