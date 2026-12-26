// 「報告書（新しい型）」：材料の確認 → 写真を選ぶ → 文を直す → 書き出す（受付表 No.247・段取り3）
// 中身は report_ku.js、PowerPoint は report_ku_pptx.js。人が直した文は report_drafts（調査1件に1つ・v33）に残す
// 直す・書き出すのは運営（admin）だけ。日本エージェンシー（partner）は見るだけ（設計書9章の1）
import { esc } from './worldmap.js';
import { hasContact } from './contacts.js';
import { PAGES, MARKS, buildReport, fileNameOf, statusOf } from './report_ku.js';
import { typeOf } from './mkt_types.js';
import { evaluate } from './goal.js';
import { fillReport } from './report_fill.js';
import { renderReport } from './report_ku_pptx.js';
import { pptxBlob } from './zip_clean.js';

const $ = (s, el = document) => el.querySelector(s);
const LSK = 'kaigai-demo-report-drafts';
const R = { ctx: null, project: null, data: null, draft: null, uses: [], ready: true, model: null };
const blankDraft = () => ({ status: '下書き', content: { pages: {}, hypotheses: [{}, {}, {}], checks: [{}, {}, {}, {}], todo: [{}, {}, {}] } });
const canEdit = () => !!(R.ctx.internal && R.ctx.internal());

async function load() {
  const pid = R.project.id;
  if (R.ctx.demo) {
    let all = {}; try { all = JSON.parse(localStorage.getItem(LSK)) || {}; } catch { /* なし */ }
    R.draft = all[pid] || null;
    let pu = {}; try { pu = (JSON.parse(localStorage.getItem('kaigai-demo-photo-uses')) || {})[pid] || {}; } catch { /* なし */ }
    R.uses = Object.values(pu).map((u) => ({ ...u, project_id: pid }));
    return;
  }
  const [d, u] = await Promise.all([
    R.ctx.sb.from('report_drafts').select('*').eq('project_id', pid).maybeSingle(),
    canEdit() ? R.ctx.sb.from('photo_uses').select('*').eq('project_id', pid) : Promise.resolve({ data: [] }),
  ]);
  if (d.error) { R.ready = false; return; }
  R.ready = true; R.draft = d.data || null; R.uses = u.data || [];
}
function normalize(dr) {
  const b = blankDraft(); const c = { ...b.content, ...(dr?.content || {}) };
  for (const [k, n] of [['hypotheses', 3], ['checks', 4], ['todo', 3]]) { c[k] = [...(c[k] || [])]; while (c[k].length < n) c[k].push({}); }
  return { ...b, ...(dr || {}), content: c };
}
function rebuild() { R.model = buildReport({ ...R.data, project: R.project, photoUses: R.uses, draft: R.draft }); }

function paint(msg = '') {
  const d = $('#dReportKu'); const m = R.model; const c = R.draft.content; const ro = canEdit() ? '' : ' disabled';
  const pages = m.pages;
  const photos = R.uses.filter((u) => u.use_report && u.no_faces && u.store_ok).length;
  const row = (p) => { const bad = p.id !== 'P1' && !p.ok; const noC = p.id !== 'P1' && !p.conclusion;
    return `<tr class="${bad ? 'rk-ng' : ''}"><td>${esc(p.id.replace('P', ''))}</td><td>${esc(p.name)}</td><td>${p.id === 'P1' ? '自動' : bad ? `<b class="ng">材料がない</b><br><small>${esc(p.need)}</small>` : 'あり'}</td><td>${p.id === 'P1' ? '—' : noC ? '<span class="ng">まだ</span>' : '入れた'}</td></tr>`; };
  const pageEd = (p) => { const v = c.pages[p.id] || {};
    return `<div class="rkp" data-pg="${p.id}"><b>${esc(p.name)}</b>
      <label class="f">${p.id === 'P1' ? '表紙の副題（～ ～ の中）' : '題の「～結論」の1文'}<input class="rkc" maxlength="60" value="${esc(v.conclusion || '')}"${ro}></label>
      ${p.id === 'P1' ? '' : `<label class="f">■ の要点（1行に1つ・2つまで）${p.id === 'P2' ? '　1行目＝結論、2行目＝条件' : ''}<textarea class="rkpt" rows="2" maxlength="300"${ro}>${esc((v.points || []).join('\n'))}</textarea></label>`}</div>`; };
  d.innerHTML = `<div class="dhead"><h2>報告書（新しい型・19枚）</h2><button class="btn" data-rkclose aria-label="閉じる">×</button></div>
    <p class="dmeta">${esc(R.project.client_name)}｜${esc([R.project.fiscal_year ? R.project.fiscal_year + '年度' : '', R.project.country].filter(Boolean).join('・'))}｜<b>${esc(m.status)}</b>${R.draft.updated_at ? `｜保存 ${esc(R.draft.updated_at.slice(0, 16).replace('T', ' '))}` : ''}</p>
    ${!R.ready ? '<p class="note">データベースの準備がまだ（<code>supabase/v33_report_materials.sql</code>）。</p>' : ''}
    ${canEdit() ? '' : '<p class="note">見るだけです。文を直す・書き出すのは運営（SBC）が行います。</p>'}
    <h3 class="dsec">1. 材料の確認</h3>
    <p class="note">確認済みの記録だけを使う。材料のないページは赤。足りないときは「調査の記録」から学生に課題を出す。</p>
    <table class="stack rk-tbl"><thead><tr><th>No.</th><th>ページ</th><th>材料</th><th>結論の1文</th></tr></thead><tbody>${pages.map(row).join('')}</tbody></table>
    <p class="note">Appendix（A1〜A7）は、上と同じ材料から表で出す。${m.missing.length ? `<b class="ng">足りないもの ${m.missing.length}か所</b>` : '<b>足りないものはない</b>'}</p>
    <h3 class="dsec">2. 写真を選ぶ</h3>
    <p class="note">報告書に使う写真：<b>${photos}</b>枚（店頭の競合商品のページに3枚まで入る）。${canEdit() ? '<button type="button" class="chip" data-rkphoto>写真を選ぶ</button> 選んだあとは「読み直す」。' : ''}</p>
    <h3 class="dsec">3. 文を直す</h3>
    ${typeOf(R.project) ? `<p class="mktend"><b>${esc(typeOf(R.project).id)}の結論の書き方</b>${esc(typeOf(R.project).end)}<br><small>サマリーの1行目に書く。聞いた結果を並べず、分かった課題 → 根拠の数字 → 次にやること、の順にする。</small></p>` : ''}
    ${canEdit() ? `<p><button type="button" class="btn" data-rkfill>数字から下書きを入れる</button> <span class="note">空いている所だけに、数えた数字${R.data.goal ? 'と、決めておいた線の判定' : ''}から文を入れる。AI は使わない。読んで直してから保存する。${R.data.goal ? '' : '「成果の目標」を決めておくと、結論と◯△×の下書きも入る。'}</span></p>` : ''}
    <div class="rkgrid">${pages.map(pageEd).join('')}</div>
    <h4>仮説3案（事前調査・Appendix A2）</h4>
    ${c.hypotheses.slice(0, 3).map((h, i) => `<div class="row rkh" data-hi="${i}"><label class="chk"><input type="radio" name="rkChosen" value="${i}"${h.chosen ? ' checked' : ''}${ro}> 選ぶ</label><input class="rkht" maxlength="120" placeholder="仮説${'ABC'[i]}：ねらう人・使う場面・価格" value="${esc(h.text || '')}"${ro}></div>`).join('')}
    <h4>仮説の検証（◯△× と根拠）</h4>
    ${c.checks.slice(0, 4).map((x, i) => `<div class="row rkk" data-ki="${i}"><input class="rkki" maxlength="40" placeholder="${esc(typeOf(R.project)?.checks[i] ? `例：${typeOf(R.project).checks[i]}` : '要素（例：ねらう人）')}" value="${esc(x.item || '')}"${ro}><select class="rkkm"${ro}>${MARKS.map((k) => `<option${k === (x.mark || '△') ? ' selected' : ''}>${k}</option>`).join('')}</select><input class="rkkb" maxlength="80" placeholder="根拠（数字）" value="${esc(x.basis || '')}"${ro}></div>`).join('')}
    <h4>確認事項（次のステップに入る。打ち合わせの「次の一歩」は自動で入る）</h4>
    ${c.todo.slice(0, 3).map((x, i) => `<div class="row rkt" data-ti="${i}"><input class="rktw" maxlength="40" placeholder="だれが" value="${esc(x.who || '')}"${ro}><input class="rkta" maxlength="120" placeholder="何を" value="${esc(x.what || '')}"${ro}><input class="rktd" type="date" value="${esc(x.due || '')}"${ro}></div>`).join('')}
    ${canEdit() ? `<h3 class="dsec">4. 書き出す</h3>
    <p class="note">下書きのまま書き出すと、各ページに「下書き」の印が入る。「確認済みにする」は、足りないものがなくなってから。ファイル名：${esc(fileNameOf(R.project))}</p>
    <div class="row dfoot"><button class="btn" data-rksave>下書きを保存</button><button class="btn" data-rkok${m.missing.length ? ' disabled title="足りないものがある"' : ''}>確認済みにする</button><button class="btn primary" data-rkpptx>PowerPoint を書き出す</button><button class="btn ghost" data-rkreload>読み直す</button></div>` : ''}
    <p class="note" id="rkMsg" role="status">${esc(msg)}</p>`;
}
function readForm() {
  const c = R.draft.content;
  for (const el of document.querySelectorAll('#dReportKu .rkp')) {
    const id = el.dataset.pg; const pts = el.querySelector('.rkpt');
    c.pages[id] = { conclusion: el.querySelector('.rkc').value.trim(), ...(pts ? { points: pts.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 2) } : {}) };
  }
  const chosen = document.querySelector('#dReportKu input[name="rkChosen"]:checked')?.value;
  c.hypotheses = [...document.querySelectorAll('#dReportKu .rkh')].map((el, i) => ({ text: el.querySelector('.rkht').value.trim(), chosen: String(i) === chosen }));
  c.checks = [...document.querySelectorAll('#dReportKu .rkk')].map((el) => ({ item: el.querySelector('.rkki').value.trim(), mark: el.querySelector('.rkkm').value, basis: el.querySelector('.rkkb').value.trim() }));
  c.todo = [...document.querySelectorAll('#dReportKu .rkt')].map((el) => ({ who: el.querySelector('.rktw').value.trim(), what: el.querySelector('.rkta').value.trim(), due: el.querySelector('.rktd').value }));
}
async function save(status) {
  const want = status || R.draft.status;
  readForm(); rebuild();
  const c = R.draft.content;
  const texts = [...Object.values(c.pages).flatMap((p) => [p.conclusion, ...(p.points || [])]), ...c.hypotheses.map((h) => h.text), ...c.checks.flatMap((x) => [x.item, x.basis]), ...c.todo.flatMap((x) => [x.who, x.what])];
  if (texts.some((t) => hasContact(t || ''))) throw new Error('メールアドレスか電話番号のようなものが入っている。人の連絡先は報告書に入れない。');
  const row = { project_id: R.project.id, content: c, status: statusOf(want, R.model.missing) }; // 足りないものがあれば「下書き」に戻る
  if (R.ctx.demo) {
    let all = {}; try { all = JSON.parse(localStorage.getItem(LSK)) || {}; } catch { /* なし */ }
    all[R.project.id] = { ...row, updated_at: new Date().toISOString() };
    try { localStorage.setItem(LSK, JSON.stringify(all)); } catch { /* 保存できない環境 */ }
    R.draft = normalize(all[R.project.id]); return;
  }
  const { data, error } = await R.ctx.sb.from('report_drafts').upsert(row, { onConflict: 'project_id' }).select('*').single();
  if (error) throw error;
  R.draft = normalize(data);
}

let pptxLib = null;
function loadPptx() {
  if (window.PptxGenJS) return Promise.resolve(window.PptxGenJS);
  if (pptxLib) return pptxLib;
  pptxLib = new Promise((ok, ng) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/pptxgenjs@4.0.1/dist/pptxgen.bundle.js'; s.onload = () => ok(window.PptxGenJS); s.onerror = () => { pptxLib = null; ng(new Error('PowerPoint の部品を読み込めなかった（通信を確かめる）')); }; document.head.appendChild(s); });
  return pptxLib;
}
// 写真は署名つき URL から読み、PowerPoint の中に埋め込む（URL は資料に残さない）
async function photoData(paths) {
  const out = {}; if (R.ctx.demo || !paths.length) return out;
  const { data } = await R.ctx.sb.storage.from('student-photos').createSignedUrls(paths, 300);
  for (const x of data || []) {
    if (!x.signedUrl) continue;
    try { const b = await fetch(x.signedUrl).then((r) => r.blob()); out[x.path] = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.readAsDataURL(b); }); } catch { /* 読み込めない写真は枠のまま */ }
  }
  return out;
}
async function exportPptx() {
  readForm(); rebuild();
  const Lib = await loadPptx();
  const p8 = R.model.pages.find((p) => p.id === 'P8');
  const images = await photoData((p8.photos || []).map((x) => x.path));
  const pres = renderReport(Lib, R.model, { draftMark: R.model.status !== '確認済み', images });
  // 名前を確実に付けるため、自分でダウンロードする（営業資料と同じ）
  const blob = await pptxBlob(pres); // 共同編集（OneDrive など）でも開けるよう、フォルダの項目を外す
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: fileNameOf(R.project) });
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

export async function openReportKu(ctx, project, data) {
  Object.assign(R, { ctx, project, data, draft: null, uses: [], ready: true });
  let d = $('#dReportKu');
  if (!d) { d = document.createElement('dialog'); d.id = 'dReportKu'; d.className = 'wide'; d.setAttribute('aria-label', '報告書（新しい型）'); document.body.appendChild(d); }
  d.innerHTML = '<p class="note">読み込んでいます…</p>'; d.showModal();
  await load(); R.draft = normalize(R.draft); rebuild(); paint();
  if (d.dataset.wired) return; d.dataset.wired = '1';
  d.addEventListener('click', async (e) => {
    const msg = (t) => { const m = $('#rkMsg'); if (m) m.textContent = t; };
    if (e.target.closest('[data-rkclose]')) { d.close(); return; }
    if (!canEdit()) return;
    if (e.target.closest('[data-rkphoto]')) { import('./photo_pick.js').then((m) => m.openPhotoPick(R.ctx, R.project, { records: R.data.records.filter((r) => r.project_id === R.project.id), obs: R.data.obs.filter((o) => o.project_id === R.project.id) })); return; }
    // 写真の選択を読み直す（入れた文はそのまま）
    if (e.target.closest('[data-rkreload]')) { readForm(); const keep = R.draft; await load(); R.draft = keep; rebuild(); paint('読み直した（入れた文はそのまま）。'); return; }
    if (e.target.closest('[data-rkfill]')) {
      readForm(); const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
      const ev = R.data.goal ? evaluate(R.data.goal, { project: R.project, ...R.data }, { today: day, steps: R.data.steps || [] }) : null;
      const f = fillReport({ model: R.model, e: ev, content: R.draft.content }); R.draft.content = normalize({ content: f.content }).content; rebuild();
      paint(f.n ? `${f.n}か所に下書きを入れた（まだ保存していない）。読んで直してから「下書きを保存」を押す。` : '入れられる所がない。数字がまだか、もう文が入っている。'); $('#dReportKu .rkgrid')?.scrollIntoView({ block: 'start' }); return; }
    if (e.target.closest('[data-rksave]')) { const was = R.draft.status; try { await save(); rebuild(); paint(was === '確認済み' && R.model.status !== '確認済み' ? '保存した。足りないものがあるので「下書き」に戻した。' : was === '確認済み' ? '保存した（確認済みのまま）。' : '下書きを保存した。'); } catch (err) { msg('保存できなかった：' + (err.message || '')); } return; }
    if (e.target.closest('[data-rkok]')) {
      readForm(); rebuild();
      if (R.model.missing.length) { paint(); msg(`足りないものがある：${R.model.missing.map((x) => `${x.name}（${x.what}）`).join('、')}`); return; }
      try { await save('確認済み'); rebuild(); paint('確認済みにした。書き出すと「下書き」の印は入らない。'); } catch (err) { msg('保存できなかった：' + (err.message || '')); } return;
    }
    if (e.target.closest('[data-rkpptx]')) {
      msg('書き出しています…');
      try { await save(); await exportPptx(); rebuild(); paint(`書き出した：${fileNameOf(R.project)}${R.draft.status !== '確認済み' ? '（下書きの印つき）' : ''}`); } catch (err) { msg('書き出せなかった：' + (err.message || '')); }
    }
  });
}
