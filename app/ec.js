// EC — HAKKOU JAPAN（越境EC）の商品ページの5行・作り手の了解・預かり、AI の文言の案、売り場の出品項目の記入代行（v35）
// SandBoxConnections（admin）だけが見るタブ。商品そのもの（名前・写真・素材）は「関連企業・商品」の products を使う
// 写真・PDF・文字起こしから入れるのは ec_read.js、送料の目安は ec_ship.js（v52）
// AI は ocr-extract（mode ec_copy / ec_fill / ec_read）。AI に渡すのは決まった項目だけ（作り手の名前・製法は了解があるときだけ）
// 買った人の名前・住所・電話は持たない。メールアドレス・電話番号は DB でもはじく
import { esc } from './worldmap.js';
import * as stock from './ec_stock.js';
import * as reader from './ec_read.js';
import * as ship from './ec_ship.js';
import { parseSize, parseWeight, quote } from './ship_rules.js';

const $ = (s, r = document) => r.querySelector(s);
const E = { materials: new Map(), ctx: null, wired: false, view: 'items', pid: '', channel: 'lazada', products: [], companies: new Map(), items: new Map(), copies: [], fields: [], ready: true, opts: null, busy: false, msg: '' };

export const LINES = [['who', 'だれが（作り手）'], ['where', 'どこで（土地）'], ['how', 'どうやって（作り方）'], ['price', 'なぜこの値段か'], ['pick', '選んだ理由']];
export const USES = ['商品ページ', 'SNS', 'バイヤーへのメール', '展示会'];
export const CHANNELS = { lazada: 'Lazada', shopee: 'Shopee', alibaba: 'Alibaba.com' };
export const FILL_KEYS = [['title', '商品名'], ['category', 'カテゴリ'], ['brand', 'ブランド'], ['material', '素材'], ['size', '大きさ'], ['weight', '重さ'], ['origin', '原産地'], ['price', '値段'], ['stock', '在庫'], ['care', 'お手入れ'], ['ship_days', '発送までの日数'], ['hs_code', 'HSコード'], ['description', '説明']];
// アリババは会社どうしの取引なので、最低の注文数・出荷までの日数・こん包などが要る（v52。Edge Function の EC_ALI_KEYS と同じ順）
export const ALI_KEYS = [['title', '商品名'], ['keywords', '検索キーワード（3つまで）'], ['category', 'カテゴリ'], ['brand', 'ブランド'], ['material', '素材'], ['size', '大きさ'], ['weight', '重さ'], ['origin', '原産地'], ['price', '値段（目安）'], ['moq', '最低の注文数'], ['lead_time', '出荷までの日数'], ['packaging', 'こん包・入り数'], ['supply', '月に作れる数'], ['sample', '見本の条件'], ['certs', '認証'], ['care', 'お手入れ'], ['hs_code', 'HSコード'], ['description', '説明']];
export const keysOf = (channel) => (channel === 'alibaba' ? ALI_KEYS : FILL_KEYS);
const STATE_TAG = { 'AI': '', '推測': 'warn', '空欄': 'ng', '確認済み': 'ok' };
const when = (t) => (t ? new Date(t).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
const yen = (v) => (v == null ? '' : Number(v).toLocaleString('ja-JP') + '円');
const cur = () => E.products.find((p) => p.id === E.pid);
const itemOf = (pid) => E.items.get(pid) || { product_id: pid, lines: {}, consent_name: false, consent_photo: false, consent_method: false, consent_on: null, consent_note: '', supply: '委託', consigned_qty: 0, _new: true };

// ---- AI に渡す事実（決まった項目だけ。了解の無いものは渡さない） ----
export function factsOf(p, item, company, chosen) {
  const L = item.lines || {};
  const lines = {};
  for (const [k] of LINES) {
    if (k === 'who' && !item.consent_name) { lines.who = { en: '', ja: '' }; continue; }
    if (k === 'how' && !item.consent_method) { lines.how = { en: '', ja: '' }; continue; }
    lines[k] = { en: L[k]?.en || '', ja: L[k]?.ja || '' };
  }
  return {
    name_ja: p.name_ja || '', name_en: p.name_en || '', maker: item.consent_name ? (company?.name || '') : '', region: company?.prefecture || '',
    materials: (E.materials.get(p.id) || []).join(', ').slice(0, 300), size_text: item.size_text || '', weight_text: item.weight_text || '',
    care: item.care || '', made_in: item.made_in || '', usage: (p.usage || '').slice(0, 300), moq: p.min_order_qty || '', lead_time: p.lead_time || '', case_text: p.units_per_case ? `1箱に${p.units_per_case}個` : '', certifications: (p.certifications || '').slice(0, 200),
    price_yen: p.retail_price ?? null, stock: stock.productQty(p.id) ?? (item.supply === '委託' ? (item.consigned_qty ?? null) : null),   // 在庫（v40）があればその合計
    chosen_title: chosen?.title || '', chosen_body: chosen?.body || '', lines,
  };
}
/** 大きさ・重さの文字から、送料の計算に使う数字を作る。文字が前と同じなら、人が直した数字を残す */
export function specFrom(it, size, weight) {
  const o = { size_text: size, weight_text: weight };
  if (size !== (it.size_text || '')) { const d = parseSize(size); [o.width_mm, o.depth_mm, o.height_mm] = d || [null, null, null]; }
  if (weight !== (it.weight_text || '')) o.weight_g = parseWeight(weight);
  return o;
}
export const linesFilled = (item) => LINES.filter(([k]) => (item.lines?.[k]?.ja || item.lines?.[k]?.en || '').trim()).length;
// 出品項目の数え上げ。書き出せるのは全部が「確認済み」のときだけ
export function fillCount(rows, channel = 'lazada') {
  const keys = keysOf(channel);
  const n = { 'AI': 0, '推測': 0, '空欄': 0, '確認済み': 0 };
  for (const [k] of keys) n[rows.find((r) => r.key === k)?.state || '空欄']++;
  return { ...n, ready: n['確認済み'] === keys.length };
}
// AI の下書きを重ねる：人が確かめた行は上書きしない
export function mergeDraft(rows, draft) {
  const old = new Map(rows.map((r) => [r.key, r]));
  return draft.map((d) => (old.get(d.key)?.state === '確認済み' ? old.get(d.key) : d));
}

// ---- デモの AI（本番の AI は呼ばない） ----
function demoCopy(use, lang, facts) {
  const n = lang === 'ja' ? facts.name_ja : (facts.name_en || facts.name_ja);
  const l = (k) => facts.lines[k]?.[lang] || facts.lines[k]?.ja || '';
  const base = [l('where'), l('how'), l('pick')].filter(Boolean).join(lang === 'ja' ? '。' : '. ');
  const t = use === '商品ページ' ? n : use === 'バイヤーへのメール' ? (lang === 'ja' ? `${n}のご紹介` : `Introducing ${n}`) : '';
  return { model: 'デモ', options: [
    { title: t, body: `${base}${lang === 'ja' ? '。' : '.'}`, warn: [] },
    { title: t, body: lang === 'ja' ? `毎日の台所で使える${n}。${l('pick')}` : `${n} for everyday cooking. Naturally antibacterial.`, warn: lang === 'ja' ? [] : ['効き目をうたう言葉「antibacterial」があります。消すか、言い換えてください。'] },
    { title: t, body: lang === 'ja' ? `${n}を、大切な人への贈り物に。` : `${n}, a gift from Hokuriku, Japan.`, warn: [] },
  ] };
}
function demoFill(facts, channel) {
  const v = { title: facts.name_en || facts.name_ja, category: 'Home & Living > Kitchen', brand: 'HAKKOU JAPAN', material: facts.materials, size: facts.size_text, weight: facts.weight_text, origin: 'Japan', price: facts.price_yen != null ? `${facts.price_yen} JPY` : '', stock: facts.stock != null ? String(facts.stock) : '', care: facts.care || 'Hand wash and dry in the shade.', ship_days: '', hs_code: '4419.90', description: facts.chosen_body || [facts.lines.where?.en, facts.lines.how?.en, facts.lines.pick?.en].filter(Boolean).join('. '),
    keywords: 'Japanese craft, handmade, kitchen', moq: facts.moq, lead_time: facts.lead_time, packaging: facts.case_text, supply: '', sample: '', certs: facts.certifications };
  const guess = new Set(['category', 'hs_code', 'keywords', 'moq', 'lead_time', ...(facts.care ? [] : ['care']), ...(channel === 'alibaba' ? ['price'] : [])]);
  return { model: 'デモ', fields: keysOf(channel).map(([key]) => ({ key, value: v[key] || '', source: key === 'ship_days' ? '人が決めて入れる' : !v[key] ? '情報が無い' : ['category', 'hs_code', 'keywords'].includes(key) ? 'AI が選んだ' : key === 'stock' ? '預かりの数' : key === 'price' ? '値付け' : key === 'brand' ? '決まったブランド名' : '商品の情報', state: !v[key] ? '空欄' : guess.has(key) ? '推測' : 'AI' })) };
}

// ---- 読み書き ----
const db = {
  async load() {
    const c = E.ctx;
    if (c.demo) {
      if (E.products.length) return;
      const d = await fetch('data/ec_sample.json').then((r) => r.json()).catch(() => ({ companies: [], products: [], ec_items: [], ec_copies: [], ec_fields: [] }));
      E.companies = new Map(d.companies.map((x) => [x.id, x])); E.products = d.products;
      E.items = new Map(d.ec_items.map((x) => [x.product_id, x])); E.copies = d.ec_copies; E.fields = d.ec_fields;
      E.materials = new Map(Object.entries(d.materials || {})); return;
    }
    const sb = c.sb;
    const [p, co, m, i, cp, f] = await Promise.all([sb.from('products').select('*').order('name_ja'), sb.from('companies').select('id,name,prefecture'), sb.from('product_materials').select('product_id,part,material').order('sort_order'),
      sb.from('ec_items').select('*'), sb.from('ec_copies').select('*').order('created_at', { ascending: false }).limit(500), sb.from('ec_fields').select('*')]);
    if (p.error) throw p.error;
    E.products = p.data || []; E.companies = new Map((co.data || []).map((x) => [x.id, x]));
    E.materials = new Map(); if (!m.error) for (const r of m.data) { const a = E.materials.get(r.product_id) || []; a.push([r.part, r.material].filter(Boolean).join(' ')); E.materials.set(r.product_id, a); }
    // v35 をまだ流していないとき：表が無い
    if (i.error) { E.ready = false; if (!/ec_items|relation|does not exist|schema cache/i.test(i.error.message || '')) throw i.error; return; }
    E.v52 = !(await sb.from('ec_items').select('size_text').limit(1)).error;
    E.ready = true; E.items = new Map((i.data || []).map((x) => [x.product_id, x])); E.copies = cp.data || []; E.fields = f.data || [];
  },
  async saveItem(row) {
    const { _new, updated_by, updated_at, ...v } = row;
    if (E.ctx.demo) { E.items.set(v.product_id, { ...v, updated_by: E.ctx.email(), updated_at: new Date().toISOString() }); return; }
    const q = _new ? E.ctx.sb.from('ec_items').insert(v) : E.ctx.sb.from('ec_items').update(v).eq('product_id', v.product_id);
    const { data, error } = await q.select().single();
    if (error) throw error; E.items.set(data.product_id, data);
  },
  async addCopy(c) {
    const group = (x) => x.product_id === c.product_id && x.use === c.use && x.channel === c.channel && x.lang === c.lang;
    if (E.ctx.demo) {
      if (c.chosen) E.copies.filter(group).forEach((x) => { x.chosen = false; });
      E.copies.unshift({ ...c, id: 'ec' + Date.now(), created_by: E.ctx.email(), created_at: new Date().toISOString() }); return;
    }
    const sb = E.ctx.sb;
    if (c.chosen) { // 「使う」は1つだけ（DB の一意の索引）。先に前のを外す
      const { error } = await sb.from('ec_copies').update({ chosen: false }).match({ product_id: c.product_id, use: c.use, channel: c.channel, lang: c.lang, chosen: true });
      if (error) throw error;
    }
    const { data, error } = await sb.from('ec_copies').insert(c).select().single();
    if (error) throw error;
    if (c.chosen) E.copies.filter(group).forEach((x) => { x.chosen = false; });
    E.copies.unshift(data);
  },
  async choose(id) {
    const c = E.copies.find((x) => x.id === id); if (!c) return;
    const group = (x) => x.product_id === c.product_id && x.use === c.use && x.channel === c.channel && x.lang === c.lang;
    if (!E.ctx.demo) {
      const sb = E.ctx.sb;
      let r = await sb.from('ec_copies').update({ chosen: false }).match({ product_id: c.product_id, use: c.use, channel: c.channel, lang: c.lang, chosen: true });
      if (r.error) throw r.error;
      r = await sb.from('ec_copies').update({ chosen: true }).eq('id', id);
      if (r.error) throw r.error;
    }
    E.copies.filter(group).forEach((x) => { x.chosen = x.id === id; });
  },
  async saveFields(rows) {
    const clean = rows.map(({ product_id, channel, key, value, source, state }) => ({ product_id, channel, key, value, source, state }));
    if (E.ctx.demo) {
      const now = new Date().toISOString();
      for (const r of clean) {
        const i = E.fields.findIndex((x) => x.product_id === r.product_id && x.channel === r.channel && x.key === r.key);
        const old = i >= 0 ? E.fields[i] : null;
        const ok = r.state === '確認済み';
        const row = { ...r, checked_by: ok ? (old?.state === '確認済み' && old.value === r.value ? old.checked_by : E.ctx.email()) : '', checked_at: ok ? (old?.checked_at && old.state === '確認済み' && old.value === r.value ? old.checked_at : now) : null, updated_at: now };
        if (i >= 0) E.fields[i] = row; else E.fields.push(row);
      }
      return;
    }
    const { data, error } = await E.ctx.sb.from('ec_fields').upsert(clean, { onConflict: 'product_id,channel,key' }).select();
    if (error) throw error;
    for (const d of data) {
      const i = E.fields.findIndex((x) => x.product_id === d.product_id && x.channel === d.channel && x.key === d.key);
      if (i >= 0) E.fields[i] = d; else E.fields.push(d);
    }
  },
  async ai(body) {
    if (E.ctx.demo) { await new Promise((r) => setTimeout(r, 500)); return body.mode === 'ec_copy' ? demoCopy(body.use, body.lang, body.facts) : demoFill(body.facts, body.channel); }
    const { data, error } = await E.ctx.sb.functions.invoke('ocr-extract', { body });
    if (error) {
      let m = error.message || '';
      try { const j = await error.context?.json?.(); if (j?.error) m = j.error; } catch { /* 本文が読めないときは上の文のまま */ }
      throw new Error(m);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  },
};

// ---- 画面 ----
function pickerHtml() {
  const opts = E.products.map((p) => {
    const it = E.items.get(p.id);
    return `<option value="${esc(p.id)}"${p.id === E.pid ? ' selected' : ''}>${it ? '● ' : '　'}${esc(p.name_ja || p.name_en || p.id)}${E.companies.get(p.company_id)?.name ? `（${esc(E.companies.get(p.company_id).name)}）` : ''}</option>`;
  }).join('');
  const onEc = [...E.items.keys()].filter((k) => E.products.some((p) => p.id === k)).length;
  return `<div class="ecPick"><div><label class="f" for="ecPid">商品（● は EC に載せている）</label><select id="ecPid">${opts}</select></div>
    <div class="kpis ecK"><div class="kpi"><b>${onEc}</b><span>EC に載せている商品</span></div>
    <div class="kpi"><b>${E.copies.filter((c) => c.chosen).length}</b><span>「使う」にした文言</span></div>
    <div class="kpi"><b>${E.fields.filter((f) => f.state === '確認済み').length}</b><span>確かめた出品項目</span></div></div></div>
    <p class="note" id="ecMsg" role="status">${esc(E.msg)}</p>`;
}

function itemsHtml(p) {
  const it = itemOf(p.id);
  const co = E.companies.get(p.company_id);
  const row = ([k, t]) => `<tr><th scope="row">${t}${(k === 'who' && !it.consent_name) || (k === 'how' && !it.consent_method) ? '<small>了解が無いので AI に渡さない</small>' : ''}</th>
    <td><textarea data-ln="${k}" data-lang="ja" maxlength="300" rows="2">${esc(it.lines?.[k]?.ja || '')}</textarea></td>
    <td><textarea data-ln="${k}" data-lang="en" maxlength="300" rows="2">${esc(it.lines?.[k]?.en || '')}</textarea></td></tr>`;
  return `<h2>${esc(p.name_ja || p.name_en)}<small class="note">　${esc([co?.name, yen(p.retail_price)].filter(Boolean).join('・'))}</small></h2>
    ${it._new ? '<p class="note warn">この商品はまだ EC に載せていない。下を埋めて「保存」すると EC の商品になる。</p>' : `<p class="note">最後に直した人：${esc(it.updated_by || '')}　${when(it.updated_at)}</p>`}
    <form id="ecItem" class="ecForm">
    <h3>商品ページの5行（${linesFilled(it)}／5）</h3>
    <p class="note">5行が文言の案と出品項目の元になる。書いていないことは AI も書かない。メールアドレス・電話番号は入れない。</p>
    ${it.consent_name && it.consent_method ? '' : `<p class="note warn" id="ecLeak">了解をもらうまで、${[it.consent_name ? '' : '作り手の名前', it.consent_method ? '' : '作り方'].filter(Boolean).join('と')}は、ほかの行（どこで・なぜこの値段か・選んだ理由）にも書かない。書くと、そのまま AI に渡って文言に出る。</p>`}
    <div class="tscroll"><table class="intab ecLines"><thead><tr><th>行</th><th>日本語</th><th>英語</th></tr></thead><tbody>${LINES.map(row).join('')}</tbody></table></div>
    <h3>大きさ・重さ・お手入れ</h3>
    ${E.v52 === false ? '' : `<div class="ecGrid">
      <div><label class="f" for="ecSize">大きさ（例：幅36×奥行20×高さ2cm）</label><input id="ecSize" maxlength="200" value="${esc(it.size_text || '')}"></div>
      <div><label class="f" for="ecWeight">重さ（例：750g）</label><input id="ecWeight" maxlength="100" value="${esc(it.weight_text || '')}"></div>
      <div><label class="f" for="ecMade">作った国</label><input id="ecMade" maxlength="80" value="${esc(it.made_in || '')}"></div>
      <div class="wide"><label class="f" for="ecCare">お手入れ</label><input id="ecCare" maxlength="300" value="${esc(it.care || '')}"></div>
    </div><p class="note">大きさと重さがあると、「送料の目安」が自動で出る。</p>`}
    <h3>作り手の了解</h3>
    <div class="ecChecks">
      <label><input type="checkbox" id="ecCN"${it.consent_name ? ' checked' : ''}> 名前を載せてよい</label>
      <label><input type="checkbox" id="ecCP"${it.consent_photo ? ' checked' : ''}> 写真を載せてよい</label>
      <label><input type="checkbox" id="ecCM"${it.consent_method ? ' checked' : ''}> 製法を載せてよい</label>
    </div>
    <div class="ecGrid">
      <div><label class="f" for="ecCOn">了解をもらった日</label><input type="date" id="ecCOn" value="${esc(it.consent_on || '')}"></div>
      <div class="wide"><label class="f" for="ecCNote">どうやって了解をもらったか（例：電話・訪問で口頭）</label><input id="ecCNote" maxlength="200" value="${esc(it.consent_note || '')}"></div>
    </div>
    <h3>仕入れと預かり</h3>
    <div class="ecGrid">
      <div><label class="f" for="ecSup">仕入れの形</label><select id="ecSup">${['委託', '買い取り'].map((s) => `<option${it.supply === s ? ' selected' : ''}>${s}</option>`).join('')}</select></div>
      <div><label class="f" for="ecQty">預かった数（委託）</label><input type="number" id="ecQty" min="0" max="100000" value="${Number(it.consigned_qty || 0)}"></div>
    </div>
    <p><button class="btn primary" type="submit">保存</button></p>
    </form>`;
}

function copyHtml(p) {
  const it = itemOf(p.id);
  const o = E.opts;
  const form = E.copyForm || (E.copyForm = { use: '商品ページ', channel: 'lazada', lang: 'en', tone: 'soft' });
  const saved = E.copies.filter((c) => c.product_id === p.id);
  const tagUse = (c) => `${esc(c.use)}${c.channel ? '・' + esc(CHANNELS[c.channel]) : ''}・${c.lang === 'ja' ? '日本語' : '英語'}`;
  return `<h2>AI 文言作成<small class="note">　${esc(p.name_ja || p.name_en)}</small></h2>
    ${linesFilled(it) ? '' : '<p class="note warn">先に「商品と5行」で5行を入れる。5行が空だと AI は案を作らない。</p>'}
    <form id="ecCopyF" class="ecGrid">
      <div><label class="f" for="ecUse">用途</label><select id="ecUse">${USES.map((u) => `<option${form.use === u ? ' selected' : ''}>${u}</option>`).join('')}</select></div>
      <div><label class="f" for="ecCh">売り場（商品ページのとき）</label><select id="ecCh"${form.use === '商品ページ' ? '' : ' disabled'}>${Object.entries(CHANNELS).map(([k, t]) => `<option value="${k}"${form.channel === k ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
      <div><label class="f" for="ecLang">言葉</label><select id="ecLang"><option value="en"${form.lang === 'en' ? ' selected' : ''}>英語</option><option value="ja"${form.lang === 'ja' ? ' selected' : ''}>日本語</option></select></div>
      <div><label class="f" for="ecTone">口調</label><select id="ecTone"><option value="soft"${form.tone === 'soft' ? ' selected' : ''}>やわらかく</option><option value="formal"${form.tone === 'formal' ? ' selected' : ''}>きちんと</option></select></div>
      <div class="wide"><button class="btn primary" type="submit"${E.busy || !linesFilled(it) ? ' disabled' : ''}>${E.busy ? 'AI が作っています…' : 'AI で案を3つ作る'}</button>
      <span class="note">　5行・商品名・値段だけを渡す。「だれが」「どうやって」の行は、了解があるときだけ。</span></div>
    </form>
    ${o && o.pid === p.id ? `<h3>案（${esc(o.model || '')}）— 1つを選び、必要なら直して保存</h3>
      <div class="ecOpts">${o.options.map((x, i) => `<div class="ecOpt">
        ${o.form.use === '商品ページ' || o.form.use === 'バイヤーへのメール' ? `<label class="f" for="ecOT${i}">${o.form.use === '商品ページ' ? '題' : '件名'}</label><input id="ecOT${i}" maxlength="255" value="${esc(x.title)}">` : ''}
        <label class="f" for="ecOB${i}">本文</label><textarea id="ecOB${i}" rows="5" maxlength="3000">${esc(x.body)}</textarea>
        ${x.warn.map((w) => `<p class="note warn">${esc(w)}</p>`).join('')}
        <p><button class="btn sm primary" data-ec="use" data-i="${i}">これを使う</button> <button class="btn sm" data-ec="keep" data-i="${i}">案として残す</button></p></div>`).join('')}</div>` : ''}
    <h3>保存した文言（${saved.length}件）</h3>
    ${saved.length ? `<div class="tscroll"><table class="intab"><thead><tr><th>用途</th><th>文言</th><th>作った</th><th></th></tr></thead><tbody>${saved.map((c) => `<tr>
      <td>${tagUse(c)}${c.chosen ? '<br><span class="tag ok">使う</span>' : ''}</td>
      <td>${c.title ? `<b>${esc(c.title)}</b><br>` : ''}<span class="ecBody">${esc(c.body)}</span></td>
      <td>${esc(c.made_by)}${c.model ? `<small>${esc(c.model)}</small>` : ''}<small>${esc(c.created_by || '')} ${when(c.created_at)}</small></td>
      <td>${c.chosen ? '' : `<button class="btn sm" data-ec="choose" data-id="${esc(c.id)}">使う</button>`}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">まだ無い。</div>'}`;
}

function fillRows(pid, channel = E.channel) {
  return keysOf(channel).map(([key]) => E.fields.find((f) => f.product_id === pid && f.channel === channel && f.key === key) || { product_id: pid, channel, key, value: '', source: '', state: '空欄' });
}
function fillHtml(p) {
  const rows = fillRows(p.id);
  const n = fillCount(rows, E.channel); const KEYS = keysOf(E.channel);
  const chosen = E.copies.find((c) => c.product_id === p.id && c.use === '商品ページ' && c.channel === E.channel && c.lang === 'en' && c.chosen);
  return `<h2>記入代行（売り場の出品項目）<small class="note">　${esc(p.name_ja || p.name_en)}</small></h2>
    <div class="chips" role="group" aria-label="売り場">${['lazada', 'shopee', ...(E.v52 !== false ? ['alibaba'] : [])].map((c) => `<button class="chip" data-ecch="${c}" aria-pressed="${E.channel === c}">${CHANNELS[c]}</button>`).join('')}</div>
    <p class="note">${chosen ? `「使う」にした${CHANNELS[E.channel]}の英語の文言を説明に使う。` : `${CHANNELS[E.channel]}の英語の文言で「使う」にしたものが無い。先に「AI 文言作成」で選ぶと、説明にそれを使う。`}
      AI が入れた値は「AI」、AI が選んだ値は「推測」、情報が無い欄は「空欄」。HS コードは人が確かめるまで「推測」のまま。${E.channel === 'alibaba' ? '最低の注文数・出荷までの日数・値段は取引の約束になるので、AI が入れても「推測」のまま。人が決める。' : '発送までの日数は AI が入れないので、人が決めて入れる。'}人が確かめた行は AI の下書きで上書きしない。</p>
    <div class="kpis ecK"><div class="kpi"><b>${n['確認済み']}／${KEYS.length}</b><span>確認済み</span></div><div class="kpi"><b>${n['AI']}</b><span>AI（見てから確かめる）</span></div>
      <div class="kpi${n['推測'] ? ' warn' : ''}"><b>${n['推測']}</b><span>推測</span></div><div class="kpi${n['空欄'] ? ' warn' : ''}"><b>${n['空欄']}</b><span>空欄</span></div></div>
    <p><button class="btn primary" data-ec="draft"${E.busy || !linesFilled(itemOf(p.id)) ? ' disabled' : ''}>${E.busy ? 'AI が下書きしています…' : 'AI で下書きする'}</button>
      <button class="btn" data-ec="csv"${n.ready ? '' : ' disabled title="全部を確認済みにすると書き出せる"'}>出品用に書き出す（CSV）</button></p>
    <div class="tscroll"><table class="intab ecFill"><thead><tr><th>項目</th><th>値</th><th>出どころ</th><th>状態</th><th></th></tr></thead><tbody>
    ${rows.map((r) => `<tr><th scope="row">${esc(KEYS.find(([k]) => k === r.key)[1])}</th>
      <td>${r.key === 'description' ? `<textarea data-fv="${r.key}" rows="3" maxlength="3000">${esc(r.value)}</textarea>` : `<input data-fv="${r.key}" maxlength="1000" value="${esc(r.value)}">`}</td>
      <td><small>${esc(r.source || '')}</small></td>
      <td><span class="tag ${STATE_TAG[r.state] || ''}">${esc(r.state)}</span>${r.checked_by ? `<small>${esc(r.checked_by)}</small>` : ''}</td>
      <td><button class="btn sm${r.state === '確認済み' ? ' ghost' : ''}" data-ec="ok" data-k="${r.key}">${r.state === '確認済み' ? '直して確かめ直す' : '確かめた'}</button></td></tr>`).join('')}
    </tbody></table></div>`;
}

function render() {
  const root = $('#ecRoot');
  document.querySelectorAll('[data-ecv]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.ecv === E.view));
  if (!E.ready) { root.innerHTML = '<div class="empty">EC の表がまだ無い。データベースに supabase/v35_ec.sql を流すと使える（README「v35」）。</div>'; return; }
  const old = E.v52 === false && (E.view === 'read' || E.view === 'ship') ? '<div class="empty">この表示の置き場がまだ無い。データベースに supabase/v52_ec_read.sql を流すと使える（README「v52」）。</div>' : '';
  if (old) { root.innerHTML = old; return; }
  if (E.view === 'read') { reader.show(E, { db, itemOf, draftFill, linesFilled, render }); return; }
  if (!E.products.length) { root.innerHTML = '<div class="empty">商品がまだ無い。「資料から入れる」か「関連企業・商品」で商品を足すと、ここで EC の準備ができる。</div>'; return; }
  if (!E.products.some((p) => p.id === E.pid)) E.pid = ([...E.items.keys()].find((k) => E.products.some((p) => p.id === k))) || E.products[0].id;
  if (E.view === 'stock') { stock.show(E); return; }
  if (E.view === 'ship') { ship.show(E, { db, itemOf, pickerHtml }); return; }
  const p = cur();
  root.innerHTML = pickerHtml() + (E.view === 'copy' ? copyHtml(p) : E.view === 'fill' ? fillHtml(p) : itemsHtml(p));
}
const say = (m) => { E.msg = m; const el = $('#ecMsg'); if (el) el.textContent = m; };
const errText = (err) => (err?.message || String(err || '')).replace(/violates check constraint.*/i, '決まりに合わない値がある（メールアドレス・電話番号・長すぎる文など）');

/** 出品項目を AI で下書きして保存する（記入代行と、写真・PDF から入れたあとの両方が使う） */
async function draftFill(pid, channel) {
  const p = E.products.find((x) => x.id === pid);
  const chosen = E.copies.find((c) => c.product_id === pid && c.use === '商品ページ' && c.channel === channel && c.lang === 'en' && c.chosen);
  const r = await db.ai({ mode: 'ec_fill', channel, facts: factsOf(p, itemOf(pid), E.companies.get(p.company_id), chosen) });
  const merged = mergeDraft(fillRows(pid, channel), r.fields.map((f) => ({ ...f, ...(f.key === 'ship_days' ? { value: '', state: '空欄', source: '人が決めて入れる' } : {}), product_id: pid, channel })));
  await db.saveFields(merged.filter((m) => m.state !== '確認済み'));
}

async function onSubmit(e) {
  if (e.target.id === 'ecItem') {
    e.preventDefault();
    const p = cur(); const it = itemOf(p.id);
    const lines = {};
    e.target.querySelectorAll('[data-ln]').forEach((t) => { const v = t.value.trim(); if (v) (lines[t.dataset.ln] ||= {})[t.dataset.lang] = v; });
    const row = { ...it, lines, consent_name: $('#ecCN').checked, consent_photo: $('#ecCP').checked, consent_method: $('#ecCM').checked, consent_on: $('#ecCOn').value || null, consent_note: $('#ecCNote').value.trim(), supply: $('#ecSup').value, consigned_qty: Math.max(0, Math.round(+$('#ecQty').value || 0)), ...($('#ecSize') ? specFrom(it, $('#ecSize').value.trim(), $('#ecWeight').value.trim()) : {}), ...($('#ecSize') ? { care: $('#ecCare').value.trim(), made_in: $('#ecMade').value.trim() } : {}) };
    try { await db.saveItem(row); E.msg = '保存した。'; render(); } catch (err) { say('保存できなかった：' + errText(err)); }
  }
  if (e.target.id === 'ecCopyF') {
    e.preventDefault();
    const p = cur(); const it = itemOf(p.id);
    const form = E.copyForm = { use: $('#ecUse').value, channel: $('#ecCh').value, lang: $('#ecLang').value, tone: $('#ecTone').value };
    const channel = form.use === '商品ページ' ? form.channel : '';
    // 商品ページ以外（SNS・メール・展示会）は、「使う」にした商品ページの文言も手がかりに渡す
    const chosen = form.use === '商品ページ' ? null : E.copies.find((c) => c.product_id === p.id && c.use === '商品ページ' && c.lang === form.lang && c.chosen);
    E.busy = true; E.msg = ''; render();
    try {
      const r = await db.ai({ mode: 'ec_copy', use: form.use, channel, lang: form.lang, tone: form.tone, facts: factsOf(p, it, E.companies.get(p.company_id), chosen) });
      E.opts = { pid: p.id, form: { ...form, channel }, model: r.model, options: r.options.map((x) => ({ ...x, warn: x.warn || [] })) };
      E.msg = `案を${r.options.length}つ作った。そのまま使う前に、書いてあることが本当か確かめる。`;
    } catch (err) { E.msg = 'AI で作れなかった：' + errText(err); }
    E.busy = false; render();
  }
}

async function onClick(e) {
  const v = e.target.closest('[data-ecv]');
  if (v) { E.view = v.dataset.ecv; E.msg = ''; render(); return; }
  const ch = e.target.closest('[data-ecch]');
  if (ch) { E.channel = ch.dataset.ecch; E.msg = ''; render(); return; }
  const b = e.target.closest('[data-ec]'); if (!b) return;
  e.preventDefault();
  const p = cur(); const k = b.dataset.ec;
  try {
    if (k === 'use' || k === 'keep') {
      const i = +b.dataset.i; const o = E.opts; const x = o.options[i];
      const title = $('#ecOT' + i)?.value.trim() || ''; const body = $('#ecOB' + i).value.trim();
      if (!body) { say('本文が空。'); return; }
      const edited = title !== x.title || body !== x.body;
      await db.addCopy({ product_id: p.id, use: o.form.use, channel: o.form.channel, lang: o.form.lang, tone: o.form.tone, title, body, chosen: k === 'use', made_by: edited ? '人' : 'AI', model: o.model === 'デモ' ? '' : (o.model || '') });
      E.msg = k === 'use' ? '「使う」にして保存した。' : '案として保存した。'; render(); return;
    }
    if (k === 'choose') { await db.choose(b.dataset.id); E.msg = '「使う」を入れ替えた。'; render(); return; }
    if (k === 'draft') {
      E.busy = true; E.msg = ''; render();
      try { await draftFill(p.id, E.channel); E.msg = '下書きした。「推測」と「空欄」を埋めて、1行ずつ「確かめた」を押す。'; } finally { E.busy = false; }
      render(); return;
    }
    if (k === 'ok') {
      const key = b.dataset.k; const val = $(`[data-fv="${key}"]`).value.trim();
      if (!val) { say('空欄のままでは確かめられない。値を入れてから押す。'); return; }
      const old = fillRows(p.id).find((r) => r.key === key);
      await db.saveFields([{ ...old, value: val, source: old.value === val ? old.source : '人が入れた', state: '確認済み' }]);
      E.msg = '確かめた。'; render(); return;
    }
    if (k === 'csv') {
      const rows = fillRows(p.id);
      if (!fillCount(rows, E.channel).ready) return;
      const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
      const csv = '\ufeff' + ['key,label,value', ...rows.map((r) => [r.key, keysOf(E.channel).find(([kk]) => kk === r.key)[1], r.value].map(q).join(','))].join('\r\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      a.download = `${E.channel}_${p.id}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      say('書き出した。売り場の画面に貼る前に、もう一度見比べる。');
    }
  } catch (err) { say('できなかった：' + errText(err)); E.busy = false; }
}

function onChange(e) {
  if (e.target.id === 'ecPid' && E.view !== 'stock') { E.pid = e.target.value; E.opts = null; E.msg = ''; render(); }
  if (e.target.id === 'ecUse') { const c = $('#ecCh'); c.disabled = e.target.value !== '商品ページ'; }
}

export async function show(ctx) {
  E.ctx = ctx;
  const root = $('#ecRoot');
  if (!ctx.internal()) { root.innerHTML = '<div class="empty">この画面は SandBoxConnections のメンバーだけが見られる。</div>'; return; }
  if (!E.wired) {
    E.wired = true;
    $('#viewEc').addEventListener('click', onClick);
    root.addEventListener('submit', onSubmit);
    root.addEventListener('change', onChange);
  }
  try { await Promise.all([db.load(), stock.load(E)]); render(); } catch (err) { root.innerHTML = `<div class="empty">読み込めなかった：${esc(err.message || '')}</div>`; }
}

// ホームから：EC で人が確かめる残り（運営だけ）
export async function summary(ctx) {
  E.ctx = ctx;
  await Promise.all([db.load(), stock.load(E).catch(() => {})]);
  if (!E.ready) return null;
  const items = [...E.items.values()].filter((i) => E.products.some((p) => p.id === i.product_id));
  const byCompany = {}; for (const i of items) { const c = E.products.find((p) => p.id === i.product_id)?.company_id; if (c) byCompany[c] = (byCompany[c] || 0) + 1; }
  const loss = items.filter((i) => { const p = E.products.find((x) => x.id === i.product_id), s = ship.specOf(i), q = s && quote(s, 'TH', 1), b = q && (q.best || q.cheapest); const l = b ? ship.leftOf(p.retail_price, stock.wholesaleOf(p.id), b.each) : null; return l != null && l < 0; }).length;   // タイへ1個送るとき
  return { byCompany, loss, low: stock.lowCount(), onEc: items.length, toCheck: E.fields.filter((f) => f.state !== '確認済み').length, lines: items.filter((i) => linesFilled(i) < LINES.length).length };
}
