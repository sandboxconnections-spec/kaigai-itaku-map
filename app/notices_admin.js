// 企業からのお知らせ（v26・社内ツール「学生」タブ・運営だけ）
//   参加企業（特典）：無料。参加企業を選ぶ／年間契約：参加企業以外。1年30万円の契約を先に登録し、その期間の中だけ出せる
//   見せる先：調査アプリ・留学アプリ（学生）。押された回数だけ数える（誰が押したかは持たない）
import { esc } from './worldmap.js';
import { noticeCard, NOTICE_CSS } from './notice_card.js';

const $ = (s, r = document) => r.querySelector(s);
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const yen = (v) => `${Number(v || 0).toLocaleString('ja-JP')}円`;
const N = { ctx: null, projects: [], list: [], contracts: [], loaded: false, ready: true, msg: '' };

async function load() {
  if (N.ctx.demo) {
    if (!N.loaded) {
      N.contracts = [{ id: 'ncD1', company: 'サンプル物流株式会社（架空）', amount_yen: 300000, starts_on: addDays(today(), -30), ends_on: addDays(today(), 334), status: '契約中', note: '請求済み（デモ）' }];
      N.list = [
        { id: 'ntD1', payer: '参加企業', project_id: 'pjs1', kind: '採用・インターン', company: 'サンプル食品株式会社（架空）', title: '春の海外営業インターン（5日間）', body: '輸出の現場を体験できます。調査に参加した学生は書類選考なし（デモ）。', url: 'https://example.com/intern', link_label: '募集を見る', starts_on: addDays(today(), -3), ends_on: addDays(today(), 25), apps: ['survey', 'study'], sort: 10, status: '公開', clicks: 12 },
        { id: 'ntD2', payer: '年間契約', contract_id: 'ncD1', kind: 'イベント・説明会', company: 'サンプル物流株式会社（架空）', title: 'オンライン会社説明会：海外物流の仕事', body: '1時間・顔出しなしで参加できます（デモ）。', url: 'https://example.com/event', link_label: '申し込む', starts_on: addDays(today(), -1), ends_on: addDays(today(), 14), apps: ['survey', 'study'], sort: 5, status: '公開', clicks: 4 },
      ];
    }
    N.loaded = true; return;
  }
  const [a, b] = await Promise.all([N.ctx.sb.from('notices').select('*').order('created_at', { ascending: false }), N.ctx.sb.from('notice_contracts').select('*').order('starts_on', { ascending: false })]);
  N.ready = !a.error; N.list = a.error ? [] : a.data; N.contracts = b.error ? [] : b.data; N.loaded = true;
}
async function save(table, list, doc) {
  if (N.ctx.demo) {
    if (doc.id) { const x = N[list].find((r) => r.id === doc.id); Object.assign(x, doc); return x; }
    const x = { ...doc, id: (table === 'notices' ? 'nt' : 'nc') + Math.random().toString(36).slice(2, 10), clicks: 0 }; N[list].unshift(x); return x;
  }
  const q = doc.id ? N.ctx.sb.from(table).update(doc).eq('id', doc.id).select().single() : N.ctx.sb.from(table).insert(doc).select().single();
  const { data, error } = await q; if (error) throw new Error(error.message);
  const i = N[list].findIndex((r) => r.id === data.id); if (i >= 0) N[list][i] = data; else N[list].unshift(data); return data;
}
const live = (n) => n.status === '公開' && today() >= n.starts_on && today() <= n.ends_on && (n.payer === '参加企業' || (N.contracts.find((c) => c.id === n.contract_id) || {}).status === '契約中');

function html() {
  if (!N.ready) return '<h2>企業からのお知らせ</h2><p class="note">データベースの更新（v26）がまだ流れていない。</p>';
  const ct = N.contracts;
  return `<style>${NOTICE_CSS}</style><h2>企業からのお知らせ（学生アプリに出す）</h2>
    <p class="note"><b>参加企業は特典として無料</b>。それ以外の企業は<b>年間契約（1年30万円）</b>を先に登録し、その期間の中だけ出せる。どのお知らせにも学生の画面で「PR」と出る。押された回数だけを数える（誰が押したかは持たない）。</p>
    <h3>年間契約（参加企業以外）</h3>
    <div class="tscroll"><table class="sttable ntc"><thead><tr><th>企業</th><th>金額</th><th>開始</th><th>終了</th><th>状態</th><th>メモ（請求・入金）</th><th></th></tr></thead><tbody>
    ${[...ct, {}].map((c) => `<tr data-ncid="${esc(c.id || '')}"><td><input class="ncCo" maxlength="60" value="${esc(c.company || '')}" placeholder="企業名" aria-label="企業"></td>
      <td><input class="ncAmt" type="number" min="0" step="10000" value="${esc(c.amount_yen ?? 300000)}" aria-label="金額"></td>
      <td><input class="ncFrom" type="date" value="${esc(c.starts_on || today())}" aria-label="開始"></td><td><input class="ncTo" type="date" value="${esc(c.ends_on || addDays(addDays(today(), 365), -1))}" aria-label="終了"></td>
      <td><select class="ncSt" aria-label="状態">${['契約中', '終了', '取り消し'].map((v) => `<option${(c.status || '契約中') === v ? ' selected' : ''}>${v}</option>`).join('')}</select></td>
      <td><input class="ncNote" maxlength="200" value="${esc(c.note || '')}" aria-label="メモ"></td><td><button type="button" class="btn sm ${c.id ? '' : 'primary'}" data-ncsave>${c.id ? '保存' : '契約を足す'}</button></td></tr>`).join('')}
    </tbody></table></div>
    <p class="note">契約中 ${ct.filter((c) => c.status === '契約中').length}社・${yen(ct.filter((c) => c.status === '契約中').reduce((t, c) => t + Number(c.amount_yen || 0), 0))}（請求書は別に作る。金額の税の扱いは要確認）</p>
    <h3>お知らせ <button type="button" class="btn sm primary" data-ntnew>お知らせを作る</button></h3>
    ${N.list.length ? `<div class="tscroll"><table class="sttable"><thead><tr><th>状態</th><th>企業</th><th>種類</th><th>題名</th><th>期間</th><th>出す先</th><th>押された</th><th></th></tr></thead><tbody>${N.list.map((n) => `<tr>
      <td>${live(n) ? '<span class="tag ok">表示中</span>' : `<span class="tag">${esc(n.status)}${n.status === '公開' ? '（期間外）' : ''}</span>`}</td><td>${esc(n.company)}<br><small>${n.payer === '参加企業' ? '参加企業（特典）' : '年間契約'}</small></td>
      <td>${esc(n.kind)}</td><td>${esc(n.title)}</td><td>${esc(n.starts_on)}〜<br>${esc(n.ends_on)}</td><td>${(n.apps || []).map((a) => (a === 'survey' ? '調査アプリ' : '留学アプリ')).join('<br>')}</td>
      <td class="num">${n.clicks || 0}</td><td><button type="button" class="btn sm" data-ntedit="${esc(n.id)}">直す</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="note">まだない。</p>'}
    <p class="note" id="ntMsg" role="status">${esc(N.msg)}</p>`;
}

function openEditor(n) {
  let d = $('#dNotice'); if (!d) { d = document.createElement('dialog'); d.id = 'dNotice'; d.className = 'wide'; d.setAttribute('aria-label', 'お知らせ'); document.body.appendChild(d); }
  const E = n ? { ...n, apps: [...(n.apps || [])] } : { payer: '参加企業', project_id: N.projects[0]?.id || '', contract_id: N.contracts.find((c) => c.status === '契約中')?.id || '', kind: '採用・インターン', company: '', title: '', body: '', url: '', link_label: '', starts_on: today(), ends_on: addDays(today(), 30), apps: ['survey', 'study'], sort: 0, status: '下書き' };
  const read = () => {
    const v = (id) => ($('#' + id)?.value ?? '').trim();
    Object.assign(E, { payer: d.querySelector('input[name="ntPayer"]:checked')?.value || E.payer, project_id: $('#ntProj') ? v('ntProj') : E.project_id, contract_id: $('#ntCon') ? v('ntCon') : E.contract_id, kind: v('ntKind'), company: v('ntCo'), title: v('ntTitle'), body: v('ntBody'), url: v('ntUrl'), link_label: v('ntLabel'),
      starts_on: v('ntFrom'), ends_on: v('ntTo'), sort: Number(v('ntSort')) || 0, status: v('ntSt'), apps: [...d.querySelectorAll('input[name="ntApp"]:checked')].map((x) => x.value) });
  };
  const paint = (msg = '') => {
    const con = N.contracts.find((c) => c.id === E.contract_id);
    d.innerHTML = `<div class="dhead"><h2>${E.id ? 'お知らせを直す' : 'お知らせを作る'}</h2><button class="btn" data-ntclose aria-label="閉じる">×</button></div>
      <div class="ntform"><div><fieldset class="ntpayer"><legend>載せる企業</legend>
        <label><input type="radio" name="ntPayer" value="参加企業"${E.payer === '参加企業' ? ' checked' : ''}> 参加企業（特典・無料）</label>
        <label><input type="radio" name="ntPayer" value="年間契約"${E.payer === '年間契約' ? ' checked' : ''}> 年間契約の企業（1年30万円）</label></fieldset>
        ${E.payer === '参加企業' ? `<label>参加企業<select id="ntProj">${N.projects.map((p) => `<option value="${esc(p.id)}"${p.id === E.project_id ? ' selected' : ''}>${esc(p.client_name)}</option>`).join('')}</select></label>`
          : N.contracts.length ? `<label>年間契約<select id="ntCon">${N.contracts.map((c) => `<option value="${esc(c.id)}"${c.id === E.contract_id ? ' selected' : ''}>${esc(c.company)}（${esc(c.status)}・${esc(c.starts_on)}〜${esc(c.ends_on)}）</option>`).join('')}</select></label>${con && con.status !== '契約中' ? '<p class="note err">この契約は「契約中」ではないので公開できない。</p>' : ''}`
          : '<p class="note err">年間契約がまだない。先に「年間契約」の表で契約を足す。</p>'}
        <label>種類<select id="ntKind">${['採用・インターン', 'イベント・説明会', '企業・商品の紹介'].map((v) => `<option${E.kind === v ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>企業名（学生に見える）<input id="ntCo" maxlength="60" value="${esc(E.company)}"></label>
        <label>題名<input id="ntTitle" maxlength="80" value="${esc(E.title)}" placeholder="例：春の海外営業インターン（5日間）"></label>
        <label>本文（400字まで）<textarea id="ntBody" rows="4" maxlength="400">${esc(E.body)}</textarea></label>
        <label>リンク（https のみ）<input id="ntUrl" maxlength="500" value="${esc(E.url)}" placeholder="https://"></label>
        <label>リンクの文字<input id="ntLabel" maxlength="20" value="${esc(E.link_label)}" placeholder="例：募集を見る"></label>
        <div class="row"><label>開始<input id="ntFrom" type="date" value="${esc(E.starts_on)}"></label><label>終了<input id="ntTo" type="date" value="${esc(E.ends_on)}"></label><label>並び順（大きいほど上）<input id="ntSort" type="number" value="${esc(E.sort)}"></label></div>
        <fieldset class="ntpayer"><legend>出す先</legend><label><input type="checkbox" name="ntApp" value="survey"${E.apps.includes('survey') ? ' checked' : ''}> 調査アプリ</label><label><input type="checkbox" name="ntApp" value="study"${E.apps.includes('study') ? ' checked' : ''}> 留学アプリ</label></fieldset>
        <label>状態<select id="ntSt">${['下書き', '公開', '終了'].map((v) => `<option${E.status === v ? ' selected' : ''}>${v}</option>`).join('')}</select></label></div>
        <div><p class="note">学生の画面での見え方</p><div id="ntPrev">${noticeCard({ ...E, company: E.company || '（企業名）', title: E.title || '（題名）' }, { preview: true })}</div></div></div>
      <div class="row"><button type="button" class="btn primary" data-ntsave>保存する</button><button type="button" class="btn" data-ntclose>やめる</button></div><p class="note" id="ntdMsg" role="status">${esc(msg)}</p>`;
  };
  // 企業名は、選んだ参加企業・契約から入れる（空のときだけ）
  const fillCo = () => { if (E.company) return; E.company = E.payer === '参加企業' ? (N.projects.find((p) => p.id === E.project_id) || {}).client_name || '' : (N.contracts.find((c) => c.id === E.contract_id) || {}).company || ''; };
  fillCo(); paint(); if (!d.open) d.showModal();
  d.oninput = () => { read(); $('#ntPrev').innerHTML = noticeCard({ ...E, company: E.company || '（企業名）', title: E.title || '（題名）' }, { preview: true }); };
  d.onchange = (e) => { if (e.target.name === 'ntPayer' || e.target.id === 'ntProj' || e.target.id === 'ntCon') { read(); if (e.target.name === 'ntPayer' || e.target.id === 'ntProj' || e.target.id === 'ntCon') E.company = ''; fillCo(); paint(); } };
  d.onclick = async (e) => {
    if (e.target.closest('[data-ntclose]')) { d.close(); return; }
    if (!e.target.closest('[data-ntsave]')) return;
    read(); const m = $('#ntdMsg');
    if (!E.company || !E.title) { m.textContent = '企業名と題名を入れてほしい。'; return; }
    if (E.url && !/^https:\/\/\S+$/.test(E.url)) { m.textContent = 'リンクは https:// で始まるものだけ。'; return; }
    if (!E.apps.length) { m.textContent = '出す先を1つ以上選んでほしい。'; return; }
    if (E.ends_on < E.starts_on) { m.textContent = '終了は開始より後にしてほしい。'; return; }
    if (E.payer === '年間契約') {
      const c = N.contracts.find((x) => x.id === E.contract_id); if (!c) { m.textContent = '年間契約を選んでほしい。'; return; }
      if (E.starts_on < c.starts_on || E.ends_on > c.ends_on) { m.textContent = `期間を契約の期間（${c.starts_on}〜${c.ends_on}）の中にしてほしい。`; return; }
      if (E.status === '公開' && c.status !== '契約中') { m.textContent = '契約が「契約中」ではないので公開できない。'; return; }
    } else if (!E.project_id) { m.textContent = '参加企業を選んでほしい。'; return; }
    const doc = { payer: E.payer, project_id: E.payer === '参加企業' ? E.project_id : null, contract_id: E.payer === '年間契約' ? E.contract_id : null, kind: E.kind, company: E.company, title: E.title, body: E.body, url: E.url, link_label: E.link_label, starts_on: E.starts_on, ends_on: E.ends_on, apps: E.apps, sort: E.sort, status: E.status };
    if (E.id) doc.id = E.id; else doc.created_by = N.ctx.email() || '';
    try { await save('notices', 'list', doc); N.msg = `「${doc.title}」を保存した（${doc.status}）。`; d.close(); paintSec(); } catch (err) { m.textContent = '保存できなかった：' + err.message; }
  };
}

function paintSec() { const el = document.getElementById('ntSec'); if (el) el.innerHTML = html(); }
// 学生タブを描くたびに呼ぶ
export async function mountNotices(ctx, projects) {
  N.ctx = ctx; N.projects = projects || [];
  const el = document.getElementById('ntSec'); if (!el) return;
  if (!N.loaded) { el.innerHTML = '<h2>企業からのお知らせ</h2><p class="note">読み込んでいます。</p>'; try { await load(); } catch (err) { N.ready = false; } }
  paintSec();
  if (el.dataset.wired) return; el.dataset.wired = '1';
  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-ntnew]')) { openEditor(null); return; }
    const ed = e.target.closest('[data-ntedit]'); if (ed) { openEditor(N.list.find((x) => x.id === ed.dataset.ntedit)); return; }
    const ns = e.target.closest('[data-ncsave]');
    if (ns) {
      const tr = ns.closest('tr'); const g = (c) => tr.querySelector(c).value.trim();
      const doc = { company: g('.ncCo'), amount_yen: Number(g('.ncAmt')) || 0, starts_on: g('.ncFrom'), ends_on: g('.ncTo'), status: g('.ncSt'), note: g('.ncNote') };
      if (!doc.company) { N.msg = '契約の企業名を入れてほしい。'; paintSec(); return; }
      if (doc.ends_on < doc.starts_on) { N.msg = '契約の終了は開始より後にしてほしい。'; paintSec(); return; }
      if (tr.dataset.ncid) doc.id = tr.dataset.ncid; else doc.created_by = ctx.email() || '';
      try { await save('notice_contracts', 'contracts', doc); N.msg = `年間契約「${doc.company}」を保存した。`; } catch (err) { N.msg = '保存できなかった：' + err.message; }
      paintSec();
    }
  });
}
