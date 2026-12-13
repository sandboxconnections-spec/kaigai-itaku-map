// 報告書・営業資料に使う写真を選ぶ（v33・受付表 No.249）。運営（admin）だけが開く
// - 候補は、確認済みの店頭の値札の写真（field_observations）と、確認済みの調査の記録の写真（research_records）
// - 写真の元は非公開の置き場 student-photos。画面では10分だけ有効な署名つき URL で見せ、保存するのは置き場の中のパスだけ
// - 「顔が写っていない」「店の了解あり」の2つに印を付けないと「使う」にできない（データベースでも同じ決まり）
import { esc } from './worldmap.js';

const $ = (s, el = document) => el.querySelector(s);
const LSK = 'kaigai-demo-photo-uses';
const T = { ctx: null, project: null, cands: [], uses: {}, urls: {}, ready: true };

const md = (d) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : '');
// 説明の1行（商品名・ブランド・価格・お店・日付から自動で作る。運営が直せる）
export function autoCaption(c) {
  if (c.source_table === 'field_observations') {
    const price = c.price != null && c.price !== '' ? `${c.price} ${c.currency || ''}`.trim() : '';
    return [c.product_name, c.brand, price, c.store, md((c.captured_at || c.created_at || '').slice(0, 10))].filter(Boolean).join('・').slice(0, 120);
  }
  return [c.kind, c.place, c.product, md(c.recorded_on || (c.created_at || '').slice(0, 10))].filter(Boolean).join('・').slice(0, 120);
}
// 2つの印がそろっているか（そろっていなければ「使う」は外す）
export function normalizeUse(u) {
  const ok = !!u.no_faces && !!u.store_ok;
  return { ...u, use_report: ok && !!u.use_report, use_deck: ok && !!u.use_deck };
}
const demoSvg = (label) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="220"><rect width="100%" height="100%" fill="#e8eef6"/><rect x="40" y="40" width="240" height="140" rx="8" fill="#c9d6e8"/><text x="50%" y="52%" font-size="16" text-anchor="middle" fill="#3b4a5c" font-family="sans-serif">${label.replace(/[<&]/g, '')}</text></svg>`);

async function load({ records, obs }) {
  const okObs = obs.filter((o) => o.review_status === '確認済み');
  const okRecs = records.filter((r) => r.status === '確認済み');
  if (T.ctx.demo) {
    T.cands = [...okObs.map((o) => ({ ...o, source_table: 'field_observations', source_id: o.id, photo_path: `demo/${o.id}.jpg` })),
      ...okRecs.filter((r) => r.kind === '店頭調査' || r.photo_url).map((r) => ({ ...r, source_table: 'research_records', source_id: r.id, photo_path: `demo/${r.id}.jpg` }))];
    let all = {}; try { all = JSON.parse(localStorage.getItem(LSK)) || {}; } catch { /* なし */ }
    T.uses = all[T.project.id] || {};
    for (const c of T.cands) T.urls[c.photo_path] = demoSvg(autoCaption(c).slice(0, 24) || '店頭の写真');
    return;
  }
  const sb = T.ctx.sb;
  const ids = [...okObs.map((o) => o.id), ...okRecs.map((r) => r.id)];
  const [pv, pu] = await Promise.all([
    ids.length ? sb.from('student_record_private').select('record_table,record_id,photo_paths').in('record_id', ids) : Promise.resolve({ data: [] }),
    sb.from('photo_uses').select('*').eq('project_id', T.project.id),
  ]);
  if (pu.error) { T.ready = false; return; }
  T.ready = true;
  const byRec = {}; for (const p of pv.data || []) byRec[`${p.record_table}:${p.record_id}`] = p.photo_paths || [];
  T.cands = [];
  for (const o of okObs) for (const path of byRec[`field_observations:${o.id}`] || []) T.cands.push({ ...o, source_table: 'field_observations', source_id: o.id, photo_path: path });
  for (const r of okRecs) for (const path of byRec[`research_records:${r.id}`] || []) T.cands.push({ ...r, source_table: 'research_records', source_id: r.id, photo_path: path });
  T.uses = Object.fromEntries((pu.data || []).map((u) => [u.photo_path, u]));
  const paths = T.cands.map((c) => c.photo_path);
  if (paths.length) {
    const { data } = await sb.storage.from('student-photos').createSignedUrls(paths, 600);
    for (const x of data || []) if (x.signedUrl) T.urls[x.path] = x.signedUrl;
  }
}

function useOf(c) { return T.uses[c.photo_path] || { photo_path: c.photo_path, source_table: c.source_table, source_id: c.source_id, use_report: false, use_deck: false, no_faces: false, store_ok: false, caption: '' }; }
function cardHtml(c, i) {
  const u = useOf(c); const ok = u.no_faces && u.store_ok;
  return `<div class="ppk${u.use_report || u.use_deck ? ' on' : ''}" data-i="${i}">
    <img src="${esc(T.urls[c.photo_path] || '')}" alt="${esc(autoCaption(c) || '店頭の写真')}" loading="lazy">
    <input class="pcap" maxlength="120" aria-label="説明の1行" value="${esc(u.caption || autoCaption(c))}">
    <div class="pchk"><label><input type="checkbox" data-k="no_faces"${u.no_faces ? ' checked' : ''}> 人の顔が写っていない</label><label><input type="checkbox" data-k="store_ok"${u.store_ok ? ' checked' : ''}> 店の了解がある</label></div>
    <div class="puse"><label${ok ? '' : ' class="off"'}><input type="checkbox" data-k="use_report"${u.use_report ? ' checked' : ''}${ok ? '' : ' disabled'}> 報告書に使う</label><label${ok ? '' : ' class="off"'}><input type="checkbox" data-k="use_deck"${u.use_deck ? ' checked' : ''}${ok ? '' : ' disabled'}> 営業資料に使う</label></div>
  </div>`;
}
function paint(msg = '') {
  const d = $('#dPhoto');
  const used = Object.values(T.uses); const nr = used.filter((u) => u.use_report).length; const nd = used.filter((u) => u.use_deck).length;
  d.innerHTML = `<div class="dhead"><h2>写真を選ぶ（報告書・営業資料）</h2><button class="btn" data-ppclose aria-label="閉じる">×</button></div>
    <p class="dmeta">${esc(T.project.client_name)}｜確認済みの記録の写真 ${T.cands.length}枚｜報告書に使う <b>${nr}</b>枚・営業資料に使う <b>${nd}</b>枚</p>
    <p class="note warn">「人の顔が写っていない」「店の了解がある」の2つに印を付けてから選ぶ。印がない写真は資料に入らない。写真の置き場所の URL は保存しない。</p>
    ${!T.ready ? '<p class="note">データベースの準備がまだ（<code>supabase/v33_report_materials.sql</code>）。</p>' : T.cands.length ? `<div class="ppgrid">${T.cands.map(cardHtml).join('')}</div>` : '<p class="empty">確認済みの記録に写真がまだない。学生の記録を確認すると、ここに並ぶ。</p>'}
    <p class="note" id="ppMsg" role="status">${esc(msg)}</p>
    ${T.ready && T.cands.length ? '<div class="row dfoot"><button class="btn primary" data-ppsave>保存する</button></div>' : ''}`;
}
function readCards() {
  for (const el of document.querySelectorAll('#dPhoto .ppk')) {
    const c = T.cands[+el.dataset.i]; const u = { ...useOf(c) };
    for (const k of ['no_faces', 'store_ok', 'use_report', 'use_deck']) u[k] = !!el.querySelector(`[data-k="${k}"]`)?.checked;
    u.caption = el.querySelector('.pcap').value.trim();
    T.uses[c.photo_path] = normalizeUse(u);
  }
}
async function save() {
  readCards();
  const touched = Object.values(T.uses).filter((u) => u.id || u.use_report || u.use_deck || u.no_faces || u.store_ok);
  const rows = touched.map((u) => ({ project_id: T.project.id, source_table: u.source_table, source_id: u.source_id, photo_path: u.photo_path, use_report: u.use_report, use_deck: u.use_deck, no_faces: u.no_faces, store_ok: u.store_ok, caption: u.caption || '' }));
  if (T.ctx.demo) {
    let all = {}; try { all = JSON.parse(localStorage.getItem(LSK)) || {}; } catch { /* なし */ }
    all[T.project.id] = Object.fromEntries(rows.map((r) => [r.photo_path, { ...r, id: 'puD' + r.photo_path }]));
    try { localStorage.setItem(LSK, JSON.stringify(all)); } catch { /* 保存できない環境 */ }
    T.uses = all[T.project.id]; return rows.length;
  }
  if (!rows.length) return 0;
  const { data, error } = await T.ctx.sb.from('photo_uses').upsert(rows, { onConflict: 'project_id,photo_path' }).select('*');
  if (error) throw error;
  for (const u of data || []) T.uses[u.photo_path] = u;
  return rows.length;
}

export async function openPhotoPick(ctx, project, { records = [], obs = [] } = {}) {
  Object.assign(T, { ctx, project, cands: [], uses: {}, urls: {}, ready: true });
  let d = $('#dPhoto');
  if (!d) { d = document.createElement('dialog'); d.id = 'dPhoto'; d.className = 'wide'; d.setAttribute('aria-label', '写真を選ぶ'); document.body.appendChild(d); }
  d.innerHTML = '<p class="note">読み込んでいます…</p>'; d.showModal();
  if (!(ctx.internal && ctx.internal())) { d.innerHTML = '<p class="note">写真を選べるのは運営（SBC）だけです。</p><button class="btn" data-ppclose>閉じる</button>'; }
  else { await load({ records, obs }); paint(); }
  if (d.dataset.wired) return; d.dataset.wired = '1';
  d.addEventListener('change', (e) => {
    const el = e.target.closest('.ppk'); if (!el || !e.target.matches('[data-k="no_faces"],[data-k="store_ok"]')) return;
    // 印を外したら「使う」も外す。2つそろったら「使う」を押せるようにする
    const ok = el.querySelector('[data-k="no_faces"]').checked && el.querySelector('[data-k="store_ok"]').checked;
    for (const k of ['use_report', 'use_deck']) { const b = el.querySelector(`[data-k="${k}"]`); b.disabled = !ok; if (!ok) b.checked = false; b.parentElement.classList.toggle('off', !ok); }
  });
  d.addEventListener('click', async (e) => {
    if (e.target.closest('[data-ppclose]')) { d.close(); return; }
    if (e.target.closest('[data-ppsave]')) {
      try { const n = await save(); paint(n ? `保存した（${n}枚）。` : '選んだ写真がない。'); } catch (err) { const m = $('#ppMsg'); if (m) m.textContent = '保存できなかった：' + (err.message || ''); }
    }
  });
}
