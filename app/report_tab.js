// 「報告書（新しい型）」：材料の確認 → 写真を選ぶ → 文を直す → 書き出す（受付表 No.247・段取り3）
// 中身は report_ku.js、PowerPoint は report_ku_pptx.js。人が直した文は report_drafts（調査1件に1つ・v33）に残す
// 直す・書き出すのは運営（admin）だけ。日本エージェンシー（partner）は見るだけ（設計書9章の1）
import { esc } from './worldmap.js';
import { hasContact } from './contacts.js';
import { PAGES, MARKS, buildReport, fileNameOf, statusOf } from './report_ku.js';
import { typeOf } from './mkt_types.js';
import { evaluate } from './goal.js';
import { fillReport } from './report_fill.js';
import { PICKS, manText, mdJ, standardSteps } from './report_decide.js';
import { renderReport } from './report_ku_pptx.js';
import { pptxBlob } from './zip_clean.js';
import { pick, REPORT_MAX } from './news_stock.js';

const $ = (s, el = document) => el.querySelector(s);
const LSK = 'kaigai-demo-report-drafts';
const TODO_N = 6;
const MAX_BUYERS = 6; // 報告書の表に入る数
const R = { ctx: null, project: null, data: null, draft: null, uses: [], importers: [], news: [], impErr: false, ready: true, model: null };
// 枚数：本編10・扉1・A1〜A8 と、足した4枚（材料があるものだけ。結論の1枚は選んだときだけ）
const sheetsOf = (m) => 19 + [m.decision, m.overview, m.news, m.buyers, m.evidence].filter((x) => x?.ok).length;
const blankDraft = () => ({ status: '下書き', content: { pages: {}, hypotheses: [{}, {}, {}], checks: [{}, {}, {}, {}], todo: [{}, {}, {}, {}, {}, {}], buyers: [], news: [], decide: {}, costs: {}, start: '' } });
const canEdit = () => !!(R.ctx.internal && R.ctx.internal());

// 海外インポーター：この企業の国の会社だけ。読めなくても報告書は開ける（画面に書く）
async function loadImporters() {
  R.importers = []; R.impErr = false; const country = R.project.country; if (!country) return;
  try {
    if (R.ctx.demo) { const d = await fetch('data/importers.json').then((r) => r.json()); let own = []; try { own = JSON.parse(localStorage.getItem('imp:added')) || []; } catch { /* なし */ } R.importers = [...d.importers, ...own].filter((m) => m.country === country); return; }
    const { data, error } = await R.ctx.sb.from('importers').select('id,name,country,city,buyer_types,interests,detail,url,source').eq('country', country).order('name');
    if (error) throw error; R.importers = data || [];
  } catch { R.impErr = true; }
}
async function load() {
  const pid = R.project.id;
  await Promise.all([loadImporters(), import('./news_store.js').then((m) => m.loadNews(R.ctx)).then((l) => { R.news = l || []; }).catch(() => { R.news = []; })]);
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
  for (const [k, n] of [['hypotheses', 3], ['checks', 4], ['todo', TODO_N]]) { c[k] = [...(c[k] || [])]; while (c[k].length < n) c[k].push({}); }
  return { ...b, ...(dr || {}), content: c };
}
function rebuild() { R.model = buildReport({ ...R.data, project: R.project, photoUses: R.uses, importers: R.importers, news: R.news, draft: R.draft, today: dayJ() }); }

// 最近の動き（v57）：確認済みの海外ニュースから、この商品に関わるものを選ぶ。選ぶまで報告書には出ない
function newsHtml(ro) {
  const c = R.draft.content, all = pick(R.news, { countries: [R.project.country], today: dayJ(), about: R.project.product_name }), has = new Set(c.news.map((x) => x.id)), rest = all.filter((x) => !has.has(x.id)), full = c.news.length >= REPORT_MAX;
  return `<h3 class="dsec">4. 最近の動きを選ぶ（海外ニュース）</h3><p class="note">${esc(R.project.country || '（国が未定）')}の確認済みのニュースから、この商品に関わるものを${REPORT_MAX}件まで。<b>選ぶまで、このページは報告書に出ない。</b>「貴社への影響」は、この企業に合わせて直す。</p>
    ${c.news.map((x, i) => { const n = R.news.find((y) => y.id === x.id && y.status === '確認済み'); return `<div class="rkn" data-ni="${i}" data-id="${esc(x.id)}"><span><b>${i + 1}. ${esc(n ? n.title : '（確認済みから外れたニュース。外してください）')}</b><br><small>${n ? `${esc(n.happened_on)}・${esc(n.stage)}・${esc(n.source_name)}` : ''}</small></span><label class="f">貴社への影響<textarea class="rknw" rows="2" maxlength="140"${ro}>${esc(x.why || '')}</textarea></label><button type="button" class="btn sm ghost" data-rkndel="${i}">外す</button></div>`; }).join('')}
    ${c.news.length ? `<div class="rkp" data-pg="NW"><label class="f">最近の動きの、題の下の1文（空なら自動で入る）<input class="rkc" maxlength="60" value="${esc(c.pages.NW?.conclusion || '')}"${ro}></label></div>` : ''}
    ${full ? `<p class="note">${REPORT_MAX}件選んだ。替えるときは、先に「外す」。</p>` : rest.length ? `<label class="f">ニュースを選ぶ（${rest.length}件）<select id="rknSel"><option value="">選ぶ</option>${rest.slice(0, 80).map((x) => `<option value="${esc(x.id)}">${esc(x.happened_on)} ${esc(x.title)}${x.old ? '（今の状況を確かめる）' : ''}</option>`).join('')}</select></label>` : '<p class="note">使えるニュースがまだない。「インテリジェンス › 海外ニュース」で入れて、確認する。</p>'}`;
}
// 取引先の候補：運営が選んだ会社と、合いそうな会社の案。選ぶまで報告書には出ない
function buyersHtml(ro) {
  const c = R.draft.content; const b = R.model.buyers; const has = new Set(c.buyers.map((x) => x.id));
  const nameOf = (id) => R.importers.find((m) => m.id === id);
  const rest = R.importers.filter((m) => !has.has(m.id)); const sug = b.suggested.filter((x) => !has.has(x.id)).slice(0, 5); const full = c.buyers.length >= MAX_BUYERS;
  const chosen = c.buyers.map((x, i) => { const m = nameOf(x.id); return `<div class="row rkb" data-bi="${i}" data-id="${esc(x.id)}"><b class="rkbn">${i + 1}. ${esc(m ? m.name : '（一覧から消えた会社。外してください）')}</b><input class="rkbw" maxlength="60" aria-label="選んだ理由" placeholder="選んだ理由${esc(((w) => (/まだ/.test(w) ? '（品目が合う会社ではないので、必ず書く）' : `（空なら：${w}）`))(b.list.find((y) => y.id === x.id)?.why || 'まだ'))}" value="${esc(x.why || '')}"${ro}><button type="button" class="btn sm" data-rkbup="${i}"${i ? '' : ' disabled'}>上へ</button><button type="button" class="btn sm" data-rkbdel="${i}">外す</button></div>`; }).join('');
  return `<h3 class="dsec">3. 取引先の候補を選ぶ</h3>
    <p class="note">${esc(R.project.country || '（国が未定）')}の海外インポーターから、報告書に載せる会社を${MAX_BUYERS}社まで選ぶ。<b>選ぶまで、このページは報告書に出ない。</b>載せる前に、会社のウェブサイトで今の様子を確かめる。</p>
    ${R.impErr ? '<p class="note ng">海外インポーターを読み込めなかった。通信を確かめて「読み直す」を押す。</p>' : ''}
    ${chosen || '<p class="note">まだ選んでいない。</p>'}
    ${c.buyers.length ? `<div class="rkp" data-pg="BY"><label class="f">取引先の候補の、題の下の1文（空なら自動で入る）<input class="rkc" maxlength="60" value="${esc(c.pages.BY?.conclusion || '')}"${ro}></label></div>` : ''}
    ${full ? `<p class="note">${MAX_BUYERS}社選んだ。替えるときは、先に「外す」。</p>` : `
    ${sug.length ? `<h4>合いそうな会社（関心の品目が合う順・全部で${b.found}社）</h4>${sug.map((x) => `<div class="row rkbs"><span><b>${esc(x.name)}</b><br><small>${esc(x.types)}｜${esc(x.why)}${x.url ? `｜<a href="${esc(x.url)}" target="_blank" rel="noopener">ウェブサイト</a>` : ''}</small></span><button type="button" class="btn sm" data-rkbadd="${esc(x.id)}">載せる</button></div>`).join('')}`
    : R.impErr || has.size ? '' : `<p class="note">商品名「${esc(R.project.product_name || '（未定）')}」に合う会社は見つからなかった。下から選ぶか、「海外インポーター」で会社を足す。</p>`}
    ${rest.length ? `<label class="f">ほかの会社から選ぶ（${rest.length}社）<select id="rkbSel"><option value="">選ぶ</option>${rest.map((m) => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('')}</select></label>` : ''}`}`;
}
const one = (v) => String(v || '').replace(/\s*\n\s*/g, ' ').trim();
const dayJ = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const evalNow = () => (R.data.goal ? evaluate(R.data.goal, { project: R.project, ...R.data }, { today: dayJ(), steps: R.data.steps || [] }) : null);
// 結論の1枚（No.151）：選ぶのは人。判定ラインの見立ては、選ぶための材料として横に出す
function decideHtml(ro) {
  const c = R.draft.content.decide || {}; const d = R.model.decision; const v = evalNow()?.verdict;
  return `<h4>結論の1枚（表紙の次に入る）</h4>
    <p class="note">${d.ok ? (d.need.length ? `<b class="ng">まだのもの：${esc(d.need.join('・'))}</b>` : '<b>そろっている</b>') : '<b class="ng">まだ選んでいない。</b>結論を選び、理由を1つ以上入れるまで、このページは報告書に出ない。'}${v ? `<br>決めておいた線の見立て：<b>${esc(v.text)}</b>（${esc(v.why)}）` : ''}</p>
    <div class="rkd"><div class="rkdp" role="radiogroup" aria-label="結論">${PICKS.map((k) => `<label class="chk"><input type="radio" name="rkPick" value="${k.id}"${c.pick === k.id ? ' checked' : ''}${ro}> ${k.name}</label>`).join('')}</div>
    ${[0, 1, 2].map((i) => `<label class="f">理由${i + 1}<textarea class="rkdr" rows="2" maxlength="80" placeholder="${['例：12名中10名が「買いたい」と答えた', '例：小売店2件のうち1件が、試し売りに前向き', '例：競合より量あたりの価格が高く、説明が要る'][i]}"${ro}>${esc((c.reasons || [])[i] || '')}</textarea></label>`).join('')}
    <label class="f">条件（条件つきで進めるときは必ず）<textarea class="rkdc" rows="2" maxlength="120" placeholder="例：店頭で199バーツに収まる卸価格を出せること"${ro}>${esc(c.cond || '')}</textarea></label>
    <label class="f">次の一手<textarea class="rkdn" rows="2" maxlength="120" placeholder="例：見本を3本送り、売り場の人に試してもらう"${ro}>${esc(c.next || '')}</textarea></label></div>`;
}
// 90日の計画（No.156）：打ち合わせの「次の一歩」（自動）と、足した動き。費用は分かっているものだけ
function planHtml(ro) {
  const c = R.draft.content; const pl = R.model.pages.find((p) => p.id === 'P10').plan; const auto = pl.rows.filter((r) => r.from);
  return `<h4>90日の計画（次のステップに入る）</h4>
    <p class="note">${esc(mdJ(pl.start))}〜${esc(mdJ(pl.end))}：${pl.rows.length}件${pl.total ? `・費用の目安 ${esc(manText(pl.total))}` : ''}${pl.open ? `・費用がまだのもの ${pl.open}件（報告書には「見積もり」と出る）` : ''}</p>
    <div class="row"><label class="f">1日目（報告の日）<input class="rkst" type="date" value="${esc(c.start || pl.start)}"${ro}></label>${canEdit() ? '<button type="button" class="btn" data-rkstd>標準の動きを入れる</button><span class="note">見本の送付・ラベル・商談・展示会の4つを、空いている行に入れる。</span>' : ''}</div>
    ${auto.length ? `<p class="note">打ち合わせの「次の一歩」から（直すときは「調査の記録」で）</p>${auto.map((r) => `<div class="row rkta0" data-from="${esc(r.from)}"><span>${esc(r.what)}<br><small>${esc([r.who, r.due ? `${mdJ(r.due)}まで${r.late ? '（過ぎている）' : ''}` : '時期はまだ'].filter(Boolean).join('｜'))}</small></span><label class="f">費用（万円・税別）<input class="rkco" type="number" min="0" step="0.1" value="${esc(r.cost ?? '')}"${ro}></label></div>`).join('')}` : ''}
    ${c.todo.slice(0, TODO_N).map((x, i) => `<div class="row rkt" data-ti="${i}"><input class="rktw" maxlength="40" placeholder="だれが" aria-label="だれが" value="${esc(x.who || '')}"${ro}><input class="rkta" maxlength="120" placeholder="何を" aria-label="何を" value="${esc(x.what || '')}"${ro}><input class="rktd" type="date" aria-label="いつまでに" value="${esc(x.due || '')}"${ro}><input class="rktc" type="number" min="0" step="0.1" placeholder="万円" aria-label="費用（万円・税別）" value="${esc(x.cost ?? '')}"${ro}></div>`).join('')}`;
}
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
  d.innerHTML = `<div class="dhead"><h2>報告書（新しい型・${sheetsOf(m)}枚）</h2><button class="btn" data-rkclose aria-label="閉じる">×</button></div>
    <p class="dmeta">${esc(R.project.client_name)}｜${esc([R.project.fiscal_year ? R.project.fiscal_year + '年度' : '', R.project.country].filter(Boolean).join('・'))}｜<b>${esc(m.status)}</b>${R.draft.updated_at ? `｜保存 ${esc(R.draft.updated_at.slice(0, 16).replace('T', ' '))}` : ''}</p>
    ${!R.ready ? '<p class="note">データベースの準備がまだ（<code>supabase/v33_report_materials.sql</code>）。</p>' : ''}
    ${canEdit() ? '' : '<p class="note">見るだけです。文を直す・書き出すのは運営（SBC）が行います。</p>'}
    <h3 class="dsec">1. 材料の確認</h3>
    <p class="note">確認済みの記録だけを使う。材料のないページは赤。足りないときは「調査の記録」から学生に課題を出す。</p>
    <table class="stack rk-tbl"><thead><tr><th>No.</th><th>ページ</th><th>材料</th><th>結論の1文</th></tr></thead><tbody>${pages.map(row).join('')}</tbody></table>
    <p class="note">ほかに5枚：<b>結論の1枚</b>（${m.decision.ok ? esc(m.decision.pick.name) : '<b class="ng">まだ選んでいない</b>'}）／<b>調査の概要</b>（自動・「まだ分からないこと」も数から出る）／<b>最近の動き</b>（${m.news.ok ? `${m.news.rows.length}件` : 'まだ選んでいない'}）／<b>取引先の候補</b>（${c.buyers.length ? `${c.buyers.length}社` : 'まだ選んでいない'}）／<b>証拠の一覧</b>（写真${m.evidence.photos.length}枚・声${m.evidence.voicesAll}件・資料${m.evidence.sourcesAll}件）。${m.evidence.noSource ? `<b class="ng">出典のリンクがない資料が${m.evidence.noSource}件ある。</b>机上調査の記録に、資料のリンクを足す。` : ''}</p>
    <p class="note">Appendix（A1〜A9）は、上と同じ材料から表で出す。${m.missing.length ? `<b class="ng">足りないもの ${m.missing.length}か所</b>` : '<b>足りないものはない</b>'}</p>
    <h3 class="dsec">2. 写真を選ぶ</h3>
    <p class="note">報告書に使う写真：<b>${photos}</b>枚（店頭の競合商品に3枚、証拠の一覧に6枚まで入る）。${canEdit() ? '<button type="button" class="chip" data-rkphoto>写真を選ぶ</button> 選んだあとは「読み直す」。' : ''}</p>
    ${canEdit() ? buyersHtml(ro) + newsHtml(ro) : ''}
    <h3 class="dsec">${canEdit() ? 5 : 3}. 文を直す</h3>
    ${typeOf(R.project) ? `<p class="mktend"><b>結論の書き方（目的：${esc(typeOf(R.project).name)}）</b>${esc(typeOf(R.project).end)}<br><small>サマリーの1行目に書く。聞いた結果を並べず、分かった課題 → 根拠の数字 → 次にやること、の順にする。</small></p>` : ''}
    ${canEdit() ? `<p><button type="button" class="btn" data-rkfill>数字から下書きを入れる</button> <span class="note">空いている所だけに、数えた数字${R.data.goal ? 'と、決めておいた線の判定' : ''}から文を入れる。AI は使わない。読んで直してから保存する。${R.data.goal ? '' : '「成果の目標」を決めておくと、結論と◯△×の下書きも入る。'}</span></p>` : ''}
    ${decideHtml(ro)}
    <h4>ページごとの文</h4>
    <div class="rkgrid">${pages.map(pageEd).join('')}</div>
    <h4>仮説3案（事前調査・Appendix A2）</h4>
    ${c.hypotheses.slice(0, 3).map((h, i) => `<div class="row rkh" data-hi="${i}"><label class="chk"><input type="radio" name="rkChosen" value="${i}"${h.chosen ? ' checked' : ''}${ro}> 選ぶ</label><input class="rkht" maxlength="120" placeholder="仮説${'ABC'[i]}：ねらう人・使う場面・価格" value="${esc(h.text || '')}"${ro}></div>`).join('')}
    <h4>仮説の検証（◯△× と根拠）</h4>
    ${c.checks.slice(0, 4).map((x, i) => `<div class="row rkk" data-ki="${i}"><input class="rkki" maxlength="40" placeholder="${esc(typeOf(R.project)?.checks[i] ? `例：${typeOf(R.project).checks[i]}` : '要素（例：ねらう人）')}" value="${esc(x.item || '')}"${ro}><select class="rkkm"${ro}>${MARKS.map((k) => `<option${k === (x.mark || '△') ? ' selected' : ''}>${k}</option>`).join('')}</select><input class="rkkb" maxlength="80" placeholder="根拠（数字）" value="${esc(x.basis || '')}"${ro}></div>`).join('')}
    ${planHtml(ro)}
    ${canEdit() ? `<h3 class="dsec">6. 書き出す</h3>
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
  c.todo = [...document.querySelectorAll('#dReportKu .rkt')].map((el) => ({ who: el.querySelector('.rktw').value.trim(), what: el.querySelector('.rkta').value.trim(), due: el.querySelector('.rktd').value, cost: el.querySelector('.rktc').value }));
  const q = (k) => document.querySelector(`#dReportKu ${k}`);
  c.decide = { pick: q('input[name="rkPick"]:checked')?.value || '', reasons: [...document.querySelectorAll('#dReportKu .rkdr')].map((el) => one(el.value)), cond: one(q('.rkdc').value), next: one(q('.rkdn').value) };
  // 1日目は、日付を変えたときだけ残す（残さなければ、書き出した日から数える）
  const st = q('.rkst').value; if (st !== (c.start || R.model.pages.find((p) => p.id === 'P10').plan.start)) c.start = st;
  c.costs = { ...c.costs }; for (const el of document.querySelectorAll('#dReportKu .rkta0')) { const v = el.querySelector('.rkco').value; if (v === '') delete c.costs[el.dataset.from]; else c.costs[el.dataset.from] = v; }
  const bs = document.querySelectorAll('#dReportKu .rkb'); if (bs.length) c.buyers = [...bs].map((el) => ({ id: el.dataset.id, why: el.querySelector('.rkbw').value.trim() }));
  const ns = document.querySelectorAll('#dReportKu .rkn'); if (ns.length) c.news = [...ns].map((el) => ({ id: el.dataset.id, why: one(el.querySelector('.rknw').value) }));
}
async function save(status) {
  const want = status || R.draft.status;
  readForm(); rebuild();
  const c = R.draft.content;
  const texts = [...Object.values(c.pages).flatMap((p) => [p.conclusion, ...(p.points || [])]), ...c.hypotheses.map((h) => h.text), ...c.checks.flatMap((x) => [x.item, x.basis]), ...c.todo.flatMap((x) => [x.who, x.what]), ...c.buyers.map((x) => x.why), ...c.news.map((x) => x.why), ...(c.decide.reasons || []), c.decide.cond, c.decide.next];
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

function changeBuyers(fn) {
  readForm(); const l = [...R.draft.content.buyers]; fn(l); R.draft.content.buyers = l.slice(0, MAX_BUYERS);
  const d = $('#dReportKu'); const top = d.scrollTop; rebuild(); paint('候補を変えた（まだ保存していない）。'); d.scrollTop = top;
}
function changeNews(fn) { readForm(); const l = [...R.draft.content.news]; fn(l); R.draft.content.news = l.slice(0, REPORT_MAX); const d = $('#dReportKu'); const top = d.scrollTop; rebuild(); paint('最近の動きを変えた（まだ保存していない）。'); d.scrollTop = top; }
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
  const images = await photoData(R.model.evidence.photos.map((x) => x.path)); // 店頭のページの3枚は、この6枚にふくまれる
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
  d.addEventListener('change', (e) => { if (e.target.id === 'rkbSel' && e.target.value && canEdit()) { const id = e.target.value; changeBuyers((l) => l.push({ id, why: '' })); } if (e.target.id === 'rknSel' && e.target.value && canEdit()) { const n = R.news.find((x) => x.id === e.target.value); changeNews((l) => l.push({ id: n.id, why: n.effect || '' })); } });
  d.addEventListener('click', async (e) => {
    const msg = (t) => { const m = $('#rkMsg'); if (m) m.textContent = t; };
    if (e.target.closest('[data-rkclose]')) { d.close(); return; }
    if (!canEdit()) return;
    if (e.target.closest('[data-rkphoto]')) { import('./photo_pick.js').then((m) => m.openPhotoPick(R.ctx, R.project, { records: R.data.records.filter((r) => r.project_id === R.project.id), obs: R.data.obs.filter((o) => o.project_id === R.project.id) })); return; }
    // 写真の選択を読み直す（入れた文はそのまま）
    if (e.target.closest('[data-rkreload]')) { readForm(); const keep = R.draft; await load(); R.draft = keep; rebuild(); paint('読み直した（入れた文はそのまま）。'); return; }
    if (e.target.closest('[data-rkfill]')) {
      readForm(); const ev = evalNow();
      const f = fillReport({ model: R.model, e: ev, content: R.draft.content }); R.draft.content = normalize({ content: f.content }).content; rebuild();
      paint(f.n ? `${f.n}か所に下書きを入れた（まだ保存していない）。読んで直してから「下書きを保存」を押す。` : '入れられる所がない。数字がまだか、もう文が入っている。'); $('#dReportKu .rkgrid')?.scrollIntoView({ block: 'start' }); return; }
    if (e.target.closest('[data-rkstd]')) { // 空いている行にだけ入れる。同じ文がもうあれば入れない
      readForm(); const c = R.draft.content; const has = new Set(c.todo.map((x) => (x.what || '').trim())); let n = 0;
      for (const s of standardSteps({ start: R.model.pages.find((p) => p.id === 'P10').plan.start, buyers: c.buyers.length, road: R.data.road })) { const i = c.todo.findIndex((x) => !(x.what || '').trim()); if (i < 0 || has.has(s.what)) continue; c.todo[i] = { ...s, cost: '' }; n++; }
      const top = d.scrollTop; rebuild(); paint(n ? `${n}件を入れた（まだ保存していない）。だれが・いつまでに・費用を直す。` : '入れられる行がない。'); d.scrollTop = top; return; }
    // 取引先の候補：載せる・上へ・外す（入れた文は残す。保存は「下書きを保存」）
    const bt = e.target.closest('[data-rkbadd],[data-rkbup],[data-rkbdel]');
    if (bt) { const { rkbadd, rkbup, rkbdel } = bt.dataset; changeBuyers((l) => { if (rkbadd) l.push({ id: rkbadd, why: '' }); else if (rkbup) { const i = Number(rkbup); [l[i - 1], l[i]] = [l[i], l[i - 1]]; } else l.splice(Number(rkbdel), 1); }); return; }
    const nd = e.target.closest('[data-rkndel]'); if (nd) { changeNews((l) => l.splice(Number(nd.dataset.rkndel), 1)); return; }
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
