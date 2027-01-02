// 棚で見つけた輸入者：学生が撮ったラベルの「輸入者」を会社ごとにまとめ、名簿に入れる前の「確かめる待ち」に並べる
// 名簿を買うのではなく、店を回って調べるたびに、日本の商品を今輸入している会社が増える形にする（2027-01-03 の設計案）
// ここは決まりと画面の組み立てだけ。読み書きは importers.js。試験：supabase/checks/importer_found_check.mjs
import { esc } from './worldmap.js';
import { norm } from './passage_map.mjs';
import { CATS, catsOf } from './buyer_match.js';

const digits = (v) => String(v ?? '').normalize('NFKC').replace(/\D/g, '');
/** ラベルの番号 → 会社の印。タイは13けたの前の8けた（県・輸入の区分 3か4・許可の番号）、インドは14けた（輸入者の許可の番号）。ほかは使わない */
export function regKey(v, country) {
  const d = digits(v);
  if (country === 'タイ') return d.length === 13 && /^\d\d[34]/.test(d) ? 'TH' + d.slice(0, 8) : '';
  if (country === 'インド') return d.length === 14 ? 'IN' + d : '';
  return '';
}
export const regText = (v, country) => { const d = digits(v); return country === 'タイ' && d.length === 13 ? [d.slice(0, 2), d[2], d.slice(3, 8), d[8], d.slice(9)].join('-') : d; };
/** 番号を、だれでも調べられる公式の入口 */
const OFFICIAL = { タイ: ['https://oryor.com/', 'タイの食品局で番号を調べる'], インド: ['https://foscos.fssai.gov.in/', 'インドの食品局で番号を調べる（FBO Search）'] };
export const officialLink = (country) => OFFICIAL[country]?.[0] || '';

// 会社名の照合：passage_map の決まりに、タイ語・ベトナム語・インドの「会社」を表す言葉を足す
const LOCAL = /บริษัท|จำกัด|\(มหาชน\)|ห้างหุ้นส่วน|หจก\.?|công ty|cty|trách nhiệm hữu hạn|tnhh|cổ phần|một thành viên|\bmtv\b|\bprivate\b|\bpvt\b\.?/g;
export const nameKey = (s) => norm(String(s || '').normalize('NFKC').toLowerCase().replace(LOCAL, ' '));
const pairs = (s) => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const k = s.slice(i, i + 2); m.set(k, (m.get(k) || 0) + 1); } return m; };
/** 名前の近さ（0〜1）。となり合う2文字が、どれだけ同じか */
export function alike(a, b) { if (!a || !b) return 0; if (a === b) return 1; const x = pairs(a), y = pairs(b); let hit = 0; for (const [k, v] of x) hit += Math.min(v, y.get(k) || 0); const all = a.length + b.length - 2; return all > 0 ? 2 * hit / all : 0; }
const NEAR = 0.75;
const uniq = (a) => [...new Set(a.filter(Boolean))];
const day = (v) => String(v || '').slice(0, 10);
const JP = /株式会社|有限会社|合同会社|（株）|㈱/;
const countryOf = (o) => String(o.importer_country || o.country || '').trim();

/** ラベルの記録 → 会社ごとのまとまり。state：new＝確かめる待ち・near＝似た名前が名簿にある・listed＝名簿にある・skip＝対象外にした */
export function groups(obs, importers = [], skips = []) {
  const up = new Map(); const find = (k) => { let r = k; while (up.get(r) !== r) r = up.get(r); up.set(k, r); return r; }; const join = (a, b) => { for (const k of [a, b]) if (!up.has(k)) up.set(k, k); up.set(find(a), find(b)); };
  const use = [];
  for (const o of obs || []) {
    const name = String(o.importer_name || '').trim(); const nk = nameKey(name); if (nk.length < 2) continue;
    if (o.review_status === '差し戻し' || o.status === '対象外' || nk === nameKey(o.manufacturer_name)) continue;
    const c = countryOf(o), k = `${c}|${nk}`, rk = regKey(o.reg, c); join(k, k); if (rk) join(k, `${c}|#${rk}`); use.push({ o, name, c, k, rk });
  }
  const by = new Map(); for (const x of use) { const r = find(x.k); by.set(r, [...(by.get(r) || []), x]); }
  const skipped = new Set((skips || []).map((s) => s.key)); const book = (importers || []).map((m) => ({ m, k: nameKey(m.name), regs: new Set((m.reg_nos || []).map((v) => regKey(v, m.country)).filter(Boolean)) }));
  return [...by.values()].map((l) => {
    const c = l[0].c; const cnt = new Map(); for (const x of l) cnt.set(x.name, (cnt.get(x.name) || 0) + 1);
    const names = [...cnt].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).map(([text, n]) => ({ text, n })); const keys = uniq(l.map((x) => x.k)).sort(); const nks = keys.map((k) => k.slice(c.length + 1)); const rks = new Set(l.map((x) => x.rk).filter(Boolean));
    const same = book.filter((b) => b.m.country === c); const linked = l.map((x) => x.o.importer_id).find((id) => id && book.some((b) => b.m.id === id));
    const hit = linked ? book.find((b) => b.m.id === linked).m : (same.find((b) => nks.includes(b.k) || [...b.regs].some((r) => rks.has(r)))?.m || null);
    const near = hit ? [] : same.map((b) => ({ id: b.m.id, name: b.m.name, s: Math.max(...nks.map((k) => alike(k, b.k))) })).filter((x) => x.s >= NEAR).sort((a, b) => b.s - a.s).slice(0, 3);
    const days = l.map((x) => day(x.o.captured_at)).filter(Boolean).sort(); const products = uniq(l.map((x) => String(x.o.product_name || '').trim()));
    return { key: keys[0], keys, name: names[0].text, names, country: c, address: l.map((x) => String(x.o.importer_address || '').trim()).sort((a, b) => b.length - a.length)[0] || '', regs: uniq(l.filter((x) => x.rk).map((x) => regText(x.o.reg, c))).sort(),
      n: l.length, stores: uniq(l.map((x) => String(x.o.store || '').trim())), products, first: days[0] || '', last: days[days.length - 1] || '', ids: l.map((x) => x.o.id), open: l.filter((x) => !x.o.importer_id).map((x) => x.o.id), hit, near,
      warn: names.some((x) => JP.test(x.text)) ? '日本の会社の名前になっている。製造者の読み違いかもしれないので、写真を見て確かめる。' : '',
      state: hit ? 'listed' : keys.some((k) => skipped.has(k)) ? 'skip' : near.length ? 'near' : 'new' };
  }).sort((a, b) => b.stores.length - a.stores.length || b.products.length - a.products.length || b.last.localeCompare(a.last) || a.name.localeCompare(b.name));
}
export const waiting = (gs) => gs.filter((g) => g.state === 'new' || g.state === 'near');

const REGION = { タイ: 'ASEAN', ベトナム: 'ASEAN', マレーシア: 'ASEAN', シンガポール: 'ASEAN', インドネシア: 'ASEAN', フィリピン: 'ASEAN', カンボジア: 'ASEAN', インド: '南アジア', スリランカ: '南アジア', バングラデシュ: '南アジア' };
/** 名簿に入れる行。品目は棚の商品から付ける。「具体的な関心」は、相手に聞くまで空のまま（こちらの推測を書かない） */
export function toImporter(g, importers = []) {
  const n = new Map(); for (const p of g.products) for (const c of catsOf(p)) n.set(c, (n.get(c) || 0) + 1);
  const interests = [...n].sort((a, b) => b[1] - a[1] || CATS.indexOf(a[0]) - CATS.indexOf(b[0])).slice(0, 3).map(([c]) => c);
  return { name: g.name.slice(0, 120), country: g.country, city: '', region: importers.find((m) => m.country === g.country && m.region)?.region || REGION[g.country] || '', buyer_types: ['商社・卸売業'], interests, detail: '', url: '', category: '食品・飲料', source: `店頭のラベル（${g.stores.length}店・${g.products.length}品、最後は ${g.last}）`, source_url: '', origin: 'ラベル', address: g.address.slice(0, 300), reg_nos: g.regs.slice(0, 20), name_norm: norm(g.name) };
}
/** 名簿のカードに出す「棚で確認」。つないだ記録だけを数える */
export function seenOf(obs) {
  const m = new Map(); for (const o of obs || []) { if (!o.importer_id) continue; const x = m.get(o.importer_id) || { stores: new Set(), products: new Set(), last: '' }; if (o.store) x.stores.add(o.store.trim()); if (o.product_name) x.products.add(o.product_name.trim()); if (day(o.captured_at) > x.last) x.last = day(o.captured_at); m.set(o.importer_id, x); }
  for (const x of m.values()) x.text = `棚で確認：${x.stores.size}店・${x.products.size}品${x.last ? `（最後 ${x.last}）` : ''}`; return m;
}

/* ---------- 画面 ---------- */
const some = (a, n, u) => `${a.slice(0, n).map(esc).join('、')}${a.length > n ? ` ほか${a.length - n}${u}` : ''}`;
const q = (s) => `https://www.google.com/search?q=${encodeURIComponent(s)}`;
const a = (u, t) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`;
function checks(g) {
  const no = g.regs[0], off = OFFICIAL[g.country];
  return `<details class="edit"${g.opened ? ' open' : ''}><summary>入れる前に確かめること</summary><ol class="ifk">
    <li><b>今もある会社か</b>${no && off ? `<span>ラベルの番号 ${esc(no)} を、${a(off[0], off[1])}</span>` : ''}<span>${a(q(`"${g.name}" ${g.country}`), '会社名で検索する')}${g.address ? `・${a(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${g.name} ${g.address}`.slice(0, 300))}`, '住所を地図で見る')}` : ''}</span></li>
    <li><b>ほかに何を輸入しているか</b><span>自社のサイトの、取り扱いブランドの一覧を見る</span></li>
    <li><b>冷蔵・冷凍の倉庫があるか</b><span>常温だけの会社に、冷凍の商品は頼めない</span></li></ol></details>`;
}
function card(g, { can, busy }) {
  const off = busy ? ' disabled' : ''; const k = esc(g.key);
  const near = g.near.length ? `<div class="ifn"><p>名簿に、似た名前の会社がある。同じ会社なら、そちらにつなぐ。</p>${g.near.map((x) => (can ? `<button type="button" class="btn sm" data-iflink="${esc(x.id)}"${off}>「${esc(x.name)}」と同じ会社</button>` : `<b>${esc(x.name)}</b>`)).join(' ')}</div>` : '';
  const act = !can ? '' : g.state === 'skip' ? `<button type="button" class="btn ghost" data-ifback${off}>確かめる待ちに戻す</button>` : g.state === 'listed' ? (g.open.length ? `<button type="button" class="btn" data-iflink="${esc(g.hit.id)}"${off}>写真${g.open.length}枚を、名簿の会社につなぐ</button>` : '') : `<button type="button" class="btn primary" data-ifadd${off}>名簿に入れる</button><button type="button" class="btn ghost" data-ifskip${off}>対象外にする</button>`;
  return `<li class="ifc" data-if="${k}"><div class="ifh"><h4>${esc(g.name)}</h4><span class="tag">${esc(g.country || '国が不明')}</span></div>
    <p class="ifm"><span><b>${g.stores.length}</b>店</span><span><b>${g.products.length}</b>品</span><span><b>${g.n}</b>枚</span><small>最後に見た日 ${esc(g.last)}</small></p>
    ${g.products.length ? `<p>棚にあった商品：${some(g.products, 4, '品')}</p>` : ''}${g.stores.length ? `<p>店：${some(g.stores, 3, '店')}</p>` : ''}
    ${g.names.length > 1 ? `<p class="note">ほかの書き方：${some(g.names.slice(1).map((x) => x.text), 3, 'つ')}</p>` : ''}${g.hit ? `<p class="note">名簿：${esc(g.hit.name)}</p>` : ''}
    ${g.warn ? `<p class="ifw">${esc(g.warn)}</p>` : ''}${near}${g.state === 'listed' || g.state === 'skip' ? '' : checks(g)}${act ? `<div class="row">${act}</div>` : ''}</li>`;
}
export function foundHtml(gs, { view = 'wait', can = false, open = '', busy = '', msg = '', max = 20 } = {}) {
  const sets = { wait: waiting(gs), listed: gs.filter((g) => g.state === 'listed'), skip: gs.filter((g) => g.state === 'skip') }; const list = sets[view] || [];
  const chip = (k, t) => `<button type="button" class="chip" data-ifv="${k}" aria-pressed="${view === k}">${t} ${sets[k].length}</button>`;
  return `<h2>棚で見つけた輸入者<small>確かめる待ち ${sets.wait.length}社</small></h2>
    <p class="note">学生が店で撮ったラベルに書いてあった会社。日本の商品を今、輸入しているので、話が早い。多くの店に置かれている順に並ぶ。</p>
    ${gs.length ? `<div class="chips">${chip('wait', '確かめる待ち')}${chip('listed', '名簿にある')}${chip('skip', '対象外')}</div>` : ''}${msg ? `<p class="csnote" role="status">${esc(msg)}</p>` : ''}
    ${list.length ? `<ul class="ifl">${list.slice(0, max).map((g) => card({ ...g, opened: open === g.key }, { can, busy })).join('')}</ul>${list.length > max ? `<button type="button" class="btn" data-ifmore>つづきを見る（あと${list.length - max}社）</button>` : ''}` : gs.length ? '<p class="note">ここに入る会社はまだない。</p>' : '<p class="note">まだない。学生が店で、日本の商品のラベルの裏（輸入者の名前がある面）を撮ると、ここに会社が並ぶ。</p>'}`;
}
