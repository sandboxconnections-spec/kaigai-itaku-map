// 概況ブリーフ（AIの下調べ・出典つき）：参加企業ごとに、国・業界・企業の概況を AI がWeb・ニュースを調べてまとめる
// 作るのは Edge Function ocr-extract の mode "brief"（保存もそこで行う。v18 の表 research_briefs）
// 決まり：
//   - AIの下書き。人が出典を開いて確かめ、「確認済み」にしてから資料に使う
//   - 見られるのはメンバーだけ。学生には見えない（学生の机上調査の代わりにはしない）
//   - 送るのは、この画面の欄に入れた文だけ。学生の情報は送らない
import { stName } from './st_words.js';
import { esc } from './worldmap.js';

const $ = (s, r = document) => r.querySelector(s);
const KINDS = ['国の概況', '業界・商品', '企業'];
const REVIEW = ['未確認', '確認済み', '差し戻し'];
// 費用の目安（要確認・1ドル150円）：Web検索は1,000回で10ドル。文章はモデルの料金（100万トークンあたり 入力・出力のドル）
//   claude-haiku-5-5：0.10・0.50（1回の入力が10万トークンまで。超えると 0.50・2.50）／claude-haiku-4-5：1・5
const YEN = 150, PER_SEARCH = 0.01;
const PRICE = { 'claude-haiku-5-5': [0.10, 0.50], 'claude-haiku-4-5': [1, 5] };
export const costYen = (b) => {
  const [pin, pout] = PRICE[String(b.model || '').replace(/-\d{8}$/, '')] || PRICE['claude-haiku-4-5'];   // 知らないモデルは高いほうで見積もる
  return Math.round(((b.searches || 0) * PER_SEARCH + (b.input_tokens || 0) * pin / 1e6 + (b.output_tokens || 0) * pout / 1e6) * YEN);
};
const B = { ctx: null, project: null, list: [], cur: null, busy: false };

// ---- まとめを画面の形にする（見出し「## 」・箇条書き「- 」・出典の番号）----
const MARK = /⟦([\d,]+)⟧/g;
// 出典の番号は、その出典が付いた文の「行ごと」に付ける。1つの出典が2行にまたがると、前の行に番号が出なかった（2026-12-08・家電の行）
// 見出しの行と、「- 」だけの行には付けない。行末の改行より前に付ける
const markLines = (t, m) => t.split('\n').map((ln) => (!/^\s*#{1,4}\s/.test(ln) && ln.replace(/^[\s\-・*]+/, '').trim()) ? ln.replace(/(\s*)$/, `${m}$1`) : ln).join('\n');
export function joinBlocks(blocks = []) { return blocks.map((b) => (b.cites?.length ? markLines(b.text || '', `⟦${b.cites.join(',')}⟧`) : (b.text || ''))).join(''); }
// 出典のURLから、開くたびに変わる識別子・広告の印を外す（USDA の &gsessionid=… など。そのままだと開けないことがある）
// Edge Function（ocr-extract の cleanUrl）と同じ決まり。保存済みのブリーフにも効くよう、画面でも外す
const DROP = /^(gsessionid|jsessionid|phpsessid|sessionid|sid|utm_[a-z]+|fbclid|gclid|yclid|mc_cid|mc_eid|_ga|_gl)$/i;
export function cleanUrl(url) {
  try {
    const u = new URL(String(url || '').replace(/;jsessionid=[^?#]*/i, ''));
    if (!/^https?:$/.test(u.protocol)) return '';
    for (const k of [...u.searchParams.keys()]) if (DROP.test(k)) u.searchParams.delete(k);
    if (u.hash.startsWith('#:~:')) u.hash = '';
    return u.toString().replace(/\?$/, '');
  } catch { return ''; }
}
// 題：種類｜国｜対象。空の欄は飛ばす（対象が空でも縦棒から始まらない・2026-12-08）
export const briefTitle = (b, noCountry = '国なし') => [b.topic_kind, b.country || noCountry, b.subject].map((x) => String(x || '').replace(/^[｜|\s]+|[｜|\s]+$/g, '')).filter(Boolean).join('｜');
export function renderBody(body, { idPrefix = 'bf' } = {}) {
  const sup = (s) => s.replace(MARK, (_, ns) => ns.split(',').map((n) => `<sup class="bfref"><a href="#${idPrefix}-src-${n}">[${n}]</a></sup>`).join(''));
  const out = []; let ul = false, todo = false;
  // 出典の番号が無い行には「出典なし」と出す（確かめる人が気づけるように）。「まだ確かめること」の節と「（推測）」の行は除く
  const nocite = (l) => (todo || MARK.test(l) || /（推測）|\(推測\)/.test(l) ? '' : ' <span class="bfnocite">出典なし</span>');
  for (const raw of joinBlocks(body?.blocks).split('\n')) {
    const line = raw.trim();
    const li = /^[-・*]\s+/.test(line);
    if (ul && !li) { out.push('</ul>'); ul = false; }
    if (!line) continue;
    MARK.lastIndex = 0;
    if (/^#{1,4}\s+/.test(line)) { const h = line.replace(/^#{1,4}\s+/, '').replace(/^[｜|]\s*/, ''); todo = /まだ確かめる/.test(h); out.push(`<h3>${sup(esc(h))}</h3>`); }
    else if (li) { if (!ul) { out.push('<ul>'); ul = true; } const n = nocite(line); MARK.lastIndex = 0; out.push(`<li>${sup(esc(line.replace(/^[-・*]\s+/, '')))}${n}</li>`); }
    else out.push(`<p>${sup(esc(line))}</p>`);
  }
  if (ul) out.push('</ul>');
  return out.join('');
}
// 貼り付け用の文（前提知識の学習キットや営業資料の下書きに）。出典は [番号] と、最後の一覧
export function plainText(b) {
  const head = `【概況ブリーフ・${b.status || '未確認'}】${briefTitle(b, '国の指定なし')}（${(b.created_at || '').slice(0, 10)}・AIの下書き）`;
  const text = joinBlocks(b.body?.blocks).replace(MARK, (_, ns) => ns.split(',').map((n) => `[${n}]`).join(''));
  const src = (b.body?.sources || []).map((s) => s.internal ? `[${s.n}] 社内：${s.title || ''}` : `[${s.n}] ${s.title || ''} ${cleanUrl(s.url) || s.url}`).join('\n');
  return `${head}\n\n${text.trim()}\n\n出典\n${src}`;
}

// ---- デモ（架空の見本。本番に通信しない）----
const demoBrief = (p, f) => ({
  id: 'rbDEMO' + Math.random().toString(36).slice(2, 6), project_id: p.id, country: f.country, topic_kind: f.topic_kind, subject: f.subject, focus: f.focus,
  status: '未確認', review_note: '', reviewed_by: '', created_by: 'demo', created_at: new Date().toISOString(), model: 'claude-haiku-5-5', searches: 6, input_tokens: 42000, output_tokens: 1900,
  queries: [`${f.country} ${f.subject || ''} 市場`.trim(), `${f.country} 食品 輸入 登録`, `${f.country} ${f.subject || ''} news`.trim()],
  body: {
    blocks: [
      { text: '## 要点（3行）\n- これはデモ用の架空のまとめです。本番では、AIがWebとニュースを調べ、文ごとに出典を付けます', cites: [1] },
      { text: '\n- 出典の番号を押すと、下の「出典」に移ります。必ず元のページを開いて確かめてください', cites: [2] },
      { text: '\n- 確かめたら「確認済み」にします。誤りがあれば「再提出」と理由を残します', cites: [] },
      { text: '\n## 市場と需要\n- （デモ）日本の調味料は都市部の中間層で伸びている、という形で数字と年が入ります', cites: [1] },
      { text: '\n## 規制・手続き（輸入・表示・認証・関税）\n- （デモ）食品の輸入には、輸入者の登録と現地語の表示が要る、という形で入ります', cites: [2] },
      { text: '\n## 競合と流通\n- （デモ）日系スーパーと現地の大手スーパーの2つの流れがある、という形で入ります', cites: [3] },
      { text: '\n- （デモ）社内の過去の調査からの引用には「社内」の印が付きます', cites: f.use_internal === false ? [] : [4] },
      { text: '\n## 最近の動き（日付つき・新しい順）\n- （デモ）2026年◯月：…という報道（日付つき）', cites: [3] },
      { text: '\n## まだ確かめること（担当者が現地や当局に確認すべき点）\n- 表示の決まりの最新版（当局の告示）\n- 主な輸入者の取扱の条件（推測）', cites: [] },
    ],
    sources: [
      { n: 1, url: 'https://example.org/market', title: '（デモ）市場の統計の見本ページ', cited_text: '見本の引用：市場は伸びている…' },
      { n: 2, url: 'https://example.org/regulation', title: '（デモ）輸入の手続きの見本ページ', cited_text: '見本の引用：輸入者の登録が必要…' },
      { n: 3, url: 'https://example.org/news', title: '（デモ）ニュースの見本ページ', cited_text: '見本の引用：大手スーパーが…' },
      ...(f.use_internal === false ? [] : [{ n: 4, url: '', title: '社内の過去の調査：（デモ）タイ・日本食市場（2024年度）', cited_text: '見本の引用：日本食の店は増えている…', internal: true }]),
    ],
    internal_used: f.use_internal === false ? [] : ['moDEMO'],
  },
});

// ---- 読み書き ----
const store = {
  async load(pid) {
    if (B.ctx.demo) return B.list.filter((x) => x.project_id === pid);
    const { data, error } = await B.ctx.sb.from('research_briefs').select('*').eq('project_id', pid).order('created_at', { ascending: false });
    if (error) throw error; return data || [];
  },
  async run(form) {
    if (B.ctx.demo) { await new Promise((r) => setTimeout(r, 600)); const b = demoBrief(B.project, form); B.list.unshift(b); return b; }
    const { data, error } = await B.ctx.sb.functions.invoke('ocr-extract', { body: { mode: 'brief', project_id: B.project.id, ...form } });
    if (error) {
      let m = error.message || '';
      try { const j = await error.context?.json?.(); if (j?.error) m = j.error; } catch { /* 本文が読めないときは上の文のまま */ }
      throw new Error(m);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  },
  async review(id, status, note) {
    if (B.ctx.demo) { const b = B.list.find((x) => x.id === id); Object.assign(b, { status, review_note: note, reviewed_by: 'demo', reviewed_at: new Date().toISOString() }); return b; }
    const { data, error } = await B.ctx.sb.from('research_briefs').update({ status, review_note: note }).eq('id', id).select().single();
    if (error) throw error; return data;
  },
};

// ---- 画面 ----
const tagOf = (s) => `<span class="tag ${s === '確認済み' ? 'ok' : s === '差し戻し' ? 'ng' : ''}">${esc(stName(s || '未確認'))}</span>`;
function listHtml() {
  if (!B.list.length) return '<p class="note">まだ無い。上で題を決めて「調べてまとめる」を押す。</p>';
  return `<ul class="bflist">${B.list.map((b) => `<li><button type="button" class="bfitem${B.cur?.id === b.id ? ' cur' : ''}" data-bfopen="${esc(b.id)}">${tagOf(b.status)} ${esc(briefTitle(b))}<span class="note">　${esc((b.created_at || '').slice(0, 10))}・出典${(b.body?.sources || []).length}件</span></button></li>`).join('')}</ul>`;
}
function viewHtml(b) {
  if (!b) return '';
  const src = (b.body?.sources || []).map((s) => {
    if (s.internal) return `<li id="bf-src-${s.n}"><b>[${s.n}]</b> <span class="tag">社内</span> ${esc(s.title || '社内の過去の調査')}${s.cited_text ? `<br><span class="bfquote">「${esc(s.cited_text)}」</span>` : ''}</li>`;
    const url = cleanUrl(s.url); let host = ''; try { host = new URL(url).hostname; } catch { /* 形のちがうURLは出さない */ }
    return `<li id="bf-src-${s.n}"><b>[${s.n}]</b> <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(s.title || url)}</a> <span class="note">${esc(host)}</span>${s.cited_text ? `<br><span class="bfquote">「${esc(s.cited_text)}」</span>` : ''}</li>`;
  }).join('');
  const errs = b.body?.search_errors?.length ? `｜検索のエラー：${esc(b.body.search_errors.join('・'))}` : '';
  return `<article class="bfview" aria-label="概況ブリーフの中身">
    <div class="org">${tagOf(b.status)} <b>${esc(briefTitle(b))}</b>｜${esc((b.created_at || '').slice(0, 16).replace('T', ' '))}・${esc(b.created_by || '')}</div>
    ${b.focus ? `<p class="note">知りたいこと：${esc(b.focus)}</p>` : ''}
    ${b.body?.truncated ? '<p class="bfwarn">文の長さの上限で、まとめが途中で切れている。必要なら題をしぼって作り直す。</p>' : ''}
    <p class="bfwarn">AIの下書き。数字・制度・日付は、必ず出典を開いて確かめてから使う。${b.status === '差し戻し' && b.review_note ? `<br>再提出を依頼した理由：${esc(b.review_note)}` : ''}</p>
    <div class="bfbody">${renderBody(b.body)}</div>
    <h3>出典</h3><ol class="bfsrc">${src}</ol>
    ${(b.body?.internal_used || []).length ? `<p class="note">社内の過去の調査（業界の概況）を${b.body.internal_used.length}件読んだうえで、Webで足りないところを調べた。</p>` : ''}
    <details><summary>調べた言葉・費用の目安</summary><p class="note">検索 ${b.searches || 0}回｜文章 入力${(b.input_tokens || 0).toLocaleString()}・出力${(b.output_tokens || 0).toLocaleString()}トークン｜約${costYen(b)}円（目安・要確認）｜${esc(b.model || '')}${errs}</p><ul>${(b.queries || []).map((q) => `<li>${esc(q)}</li>`).join('')}</ul></details>
    <div class="row dact">
      <select id="bfSt" aria-label="確認の状況">${REVIEW.map((v) => `<option value="${v}"${v === (b.status || '未確認') ? ' selected' : ''}>${stName(v)}</option>`).join('')}</select>
      <input id="bfNote" value="${esc(b.review_note || '')}" maxlength="300" placeholder="再提出を依頼する理由（依頼するときは必須）" aria-label="再提出を依頼する理由">
      <button type="button" class="btn" id="bfSave">確認の状況を保存</button>
      <button type="button" class="btn" id="bfCopy">文をコピー（出典つき）</button>
    </div>
  </article>`;
}
function paint() {
  const d = $('#dBrief'); if (!d) return;
  $('#bfList').innerHTML = listHtml();
  $('#bfView').innerHTML = viewHtml(B.cur);
}
function readForm() {
  return { topic_kind: $('#bfKind').value, country: $('#bfCty').value.trim(), subject: $('#bfSubj').value.trim(), focus: $('#bfFocus').value.trim(), max_searches: Number($('#bfMax').value), use_internal: $('#bfInternal').checked };
}

export async function openBriefs(ctx, project, countries) {
  Object.assign(B, { ctx, project, cur: null });
  let d = $('#dBrief');
  if (!d) { d = document.createElement('dialog'); d.id = 'dBrief'; d.className = 'wide'; d.setAttribute('aria-label', '概況ブリーフ'); document.body.appendChild(d); }
  d.innerHTML = '<p class="note">読み込んでいます…</p>'; d.showModal();
  try { B.list = await store.load(project.id); } catch (e) {
    d.innerHTML = `<p class="note">概況ブリーフを読み込めなかった：${esc(e.message)}。管理者が <code>supabase/v18_research_briefs.sql</code> を流すと使える。</p><button class="btn" data-bfclose>閉じる</button>`;
    d.querySelector('[data-bfclose]').onclick = () => d.close(); return;
  }
  B.cur = B.list[0] || null;
  const cs = countries.length ? countries : [project.country || ''];
  d.innerHTML = `<div class="dhead"><h2>概況ブリーフ（AIの下調べ）</h2><button class="btn" data-bfclose aria-label="閉じる">×</button></div>
    <p class="dmeta">${esc(project.client_name)}｜AIがWeb・ニュースを調べ、出典つきでまとめる。メンバーだけが見られる（学生には見えない）。</p>
    <form id="bfForm" class="bfform">
      <div><label class="f" for="bfKind">調べる種類</label><select id="bfKind">${KINDS.map((k) => `<option>${k}</option>`).join('')}</select></div>
      <div><label class="f" for="bfCty">国</label><input id="bfCty" list="bfCtyList" value="${esc(cs[0] || '')}" maxlength="40"><datalist id="bfCtyList">${cs.map((c) => `<option value="${esc(c)}">`).join('')}</datalist></div>
      <div><label class="f" for="bfSubj">対象（業界・商品名・企業名）</label><input id="bfSubj" maxlength="100" placeholder="例：日本茶（緑茶）・調味料（醤油）／現地の輸入業者の名前"></div>
      <div class="wide"><label class="f" for="bfFocus">特に知りたいこと（任意）</label><textarea id="bfFocus" maxlength="300" rows="2" placeholder="例：輸入の登録と表示の決まり、価格帯、主な輸入者"></textarea></div>
      <div><label class="f"><input type="checkbox" id="bfInternal" checked> 社内の過去の調査（業界の概況）を先に使う</label></div>
      <div><label class="f" for="bfMax">検索の回数（上限）</label><select id="bfMax"><option value="3">3回（速い・浅い）</option><option value="6" selected>6回（ふつう）</option><option value="10">10回（深い・時間切れになりやすい）</option></select></div>
      <div class="wide"><p class="note">送られるのは上の欄の文だけ（学生の情報は送らない）。<b>参加企業の社名や未公開の商品を入れてよいかは、企業との取り決め（秘密保持）を確かめてから</b>。商品は「調味料（醤油）」のように一般の名前で入れるのが安全。1件あたり十円前後（目安）。1〜2分かかる（2分で止まる）。</p>
      <button type="submit" class="btn primary" id="bfRun">調べてまとめる</button> <span class="note" id="bfMsg" role="status"></span></div>
    </form>
    <div class="bfgrid"><aside><h3>これまでのブリーフ</h3><div id="bfList"></div></aside><div id="bfView"></div></div>`;
  paint();
  if (d.dataset.wired) return; d.dataset.wired = '1';
  d.addEventListener('submit', async (e) => {
    if (e.target.id !== 'bfForm') return; e.preventDefault();
    if (B.busy) return;
    const msg = $('#bfMsg'); const f = readForm();
    if (f.topic_kind !== '国の概況' && !f.subject) { msg.textContent = '対象（業界・商品名・企業名）を入れてほしい。'; $('#bfSubj').focus(); return; }
    if (!f.country && !f.subject) { msg.textContent = '国か対象を入れてほしい。'; return; }
    B.busy = true; $('#bfRun').disabled = true;
    const t0 = Date.now(); const tick = () => { msg.textContent = `AIが調べています…（${Math.round((Date.now() - t0) / 1000)}秒・2分で止まる）`; };
    tick(); const timer = setInterval(tick, 1000);
    try {
      const b = await store.run(f); if (!B.ctx.demo) B.list.unshift(b); B.cur = b; paint();
      msg.textContent = `まとめた（出典${(b.body?.sources || []).length}件・検索${b.searches || 0}回・${Math.round((Date.now() - t0) / 1000)}秒・約${costYen(b)}円）。出典を開いて確かめてほしい。`;
    } catch (err) { msg.textContent = 'まとめられなかった：' + err.message; } finally { clearInterval(timer); B.busy = false; $('#bfRun').disabled = false; }
  });
  d.addEventListener('click', async (e) => {
    if (e.target.closest('[data-bfclose]')) { d.close(); return; }
    const o = e.target.closest('[data-bfopen]'); if (o) { B.cur = B.list.find((x) => x.id === o.dataset.bfopen) || null; paint(); return; }
    const a = e.target.closest('.bfref a'); if (a) { e.preventDefault(); const t = d.querySelector(a.getAttribute('href')); t?.scrollIntoView({ block: 'center' }); t?.classList.add('hit'); setTimeout(() => t?.classList.remove('hit'), 1200); return; }
    if (e.target.id === 'bfSave' && B.cur) {
      const st = $('#bfSt').value, note = $('#bfNote').value.trim();
      if (st === '差し戻し' && !note) { $('#bfNote').focus(); $('#bfNote').placeholder = '再提出を依頼するときは、理由を入力する'; return; }
      try { const b = await store.review(B.cur.id, st, note); Object.assign(B.cur, b); paint(); } catch (err) { $('#bfMsg').textContent = '保存できなかった：' + err.message; }
      return;
    }
    if (e.target.id === 'bfCopy' && B.cur) {
      try { await navigator.clipboard.writeText(plainText(B.cur)); e.target.textContent = 'コピーした'; } catch { e.target.textContent = 'コピーできなかった（ブラウザの許可を確かめてほしい）'; }
      setTimeout(() => { if (e.target.isConnected) e.target.textContent = '文をコピー（出典つき）'; }, 1500);
    }
  });
}
