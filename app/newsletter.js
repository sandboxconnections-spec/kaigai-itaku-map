// 海外まるごと新聞（v56・運営だけ）：書く → 運営が確認する → 送る。2か月に1回（奇数月）、参加企業と過去の参加企業へ
// このツールからは送らない。確認済みの号だけ、BCC の宛先・件名・本文をコピーでき、人が自分のメールから送る
// だれに送るかは、人が1社ずつ決める（はじめは全社「未定」＝送らない）。メールは名刺（company_contacts）のもの
import { bcc, clean, counts, dueId, esc, labelOf, lackOf, mailHtml, mailText, monthOf, NAME, nextId, PAGE_CSS, pageHtml, RAN, recipients } from './news_core.js';
import { curFY } from './company_pick.js';
import { SAMPLE } from './news_sample.js';

const $ = (s, r = document) => r.querySelector(s), today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), copyOf = (x) => JSON.parse(JSON.stringify(x));
const N = { ctx: null, wired: false, ready: true, loaded: false, view: 'issue', see: 'mail', id: '', issues: [], sender: {}, rows: [], contacts: [], projects: [], companies: [], draft: null, dirty: false, checks: [false, false], msg: '', err: false, demoRows: null };
const ITEM0 = { country: '', mail_title: '', mail_text: '', title: '', text: '', table: '', check: '', sources: '' };
const urlOf = (id) => new URL(`news.html?i=${id}`, location.href.split(/[?#]/)[0]).href;
const cur = () => N.issues.find((x) => x.id === N.id) || null;
const list = () => recipients({ projects: N.projects, companies: N.companies, contacts: N.contacts, rows: N.rows, fy: curFY() });
const names = () => list().map((x) => x.name);
const noTable = (e) => ['42P01', 'PGRST205'].includes(e?.code);

async function load() {
  const c = N.ctx;
  if (c.demo) {
    if (N.loaded) return;
    const [p, k] = await Promise.all(['projects_sample', 'companies_sample'].map((f) => fetch(`data/${f}.json`).then((r) => r.json())));
    N.projects = p.projects; N.companies = [...k.companies, { id: 'csN', name: 'サンプル酒造（架空）' }];
    N.contacts = [...(p.cards || []), { id: 'cnA', company_id: 'cs4', contact_name: '見本 花子', dept: '営業部', email: 'hanako@example.com', is_main: !(p.cards || []).some((x) => x.company_id === 'cs4' && x.is_main && x.email) }, { id: 'cnB', company_id: 'csN', contact_name: '見本 次郎', dept: '海外担当', email: 'jiro@example.net', is_main: true }];
    N.rows = [{ company_id: 'cs4', state: '送る', note: '' }]; N.sender = { sender_org: '見本の会社（架空）', sender_name: '見本 太郎', address: '石川県（架空の住所）1-2-3', tel: '', email: 'news@example.com' };
    N.issues = [{ ...copyOf(SAMPLE), status: '下書き' }]; N.loaded = true; return;
  }
  const sb = c.sb, [i, s, r, k, p, co] = await Promise.all([sb.from('news_issues').select('*').order('id', { ascending: false }), sb.from('news_settings').select('*').maybeSingle(), sb.from('news_recipients').select('*'), sb.from('company_contacts').select('id,company_id,contact_name,dept,title,email,is_main').order('created_at'), sb.from('projects').select('id,client_name,company_id,country,stage,fiscal_year').in('stage', RAN), sb.from('companies').select('id,name,name_norm')]);
  if (noTable(i.error)) { N.ready = false; return; }
  for (const x of [i, s, r, k, p, co]) if (x.error) throw new Error(x.error.message);
  Object.assign(N, { ready: true, loaded: true, issues: i.data, sender: s.data || {}, rows: r.data, contacts: k.data, projects: p.data, companies: co.data });
}
/** ホーム：奇数月に、その月の号をまだ送っていないとき。表がまだ無ければ何も出さない */
export async function summary(ctx) {
  const id = dueId(today()); if (id !== today().slice(0, 7)) return null; let row;
  if (ctx.demo) { if (N.loaded && ctx === N.ctx) row = N.issues.find((x) => x.id === id); row ||= { status: '下書き' }; }
  else { const r = await ctx.sb.from('news_issues').select('id,status').eq('id', id).maybeSingle(); if (r.error) { if (noTable(r.error)) return null; throw r.error; } row = r.data; }
  return row?.status === '送った' ? null : { id, status: row?.status || 'まだ', label: `${NAME} ${monthOf(id)}号（${{ 下書き: '下書き。確認がまだ', 確認済み: '確認済み。送るのがまだ' }[row?.status] || 'まだ作っていない'}）` };
}

// ---- 保存 ----
async function saveIssue(patch) {
  const i = cur(); if (N.ctx.demo) { const edit = 'content' in patch; Object.assign(i, patch); if (edit && i.status !== '送った') i.status = '下書き'; else if (edit) i.corrected_at = new Date().toISOString(); if (patch.status === '確認済み') Object.assign(i, { confirmed_by: 'demo', confirmed_at: new Date().toISOString() }); if (patch.status === '送った') i.sent_on = today(); return; }
  const { data, error } = await N.ctx.sb.from('news_issues').update(patch).eq('id', i.id).eq('updated_at', i.updated_at).select().maybeSingle(); if (error) throw new Error(error.message);
  if (!data) throw new Error('ほかの人が先に直した。画面を開き直してから、もう一度直す'); Object.assign(i, data);
}
async function addIssue(id, src) {
  const doc = { id, subject: src?.subject || '', content: clean(src?.content) }; let row = { ...doc, status: '下書き' };
  if (!N.ctx.demo) { const { data, error } = await N.ctx.sb.from('news_issues').insert(doc).select().single(); if (error) throw new Error(error.code === '23505' ? 'その号は、もうある。画面を開き直す' : error.message); row = data; }
  N.issues.unshift(row); N.issues.sort((a, b) => b.id.localeCompare(a.id)); open(id);
}
async function saveRow(x, patch) {
  const old = N.rows.find((r) => r.company_id === x.id); const doc = { company_id: x.id, state: x.state, contact_id: old?.contact_id || null, note: x.note, ...patch };
  if (old?.state === '配信停止' && doc.state !== '配信停止' && (!doc.note.trim() || doc.note === old.note)) throw new Error('配信停止の企業。再開するときは、先に、依頼があった日と方法をメモに書く');
  let row = { ...doc, stopped_on: doc.state === '配信停止' ? old?.stopped_on || today() : null };
  if (!N.ctx.demo) { const t = N.ctx.sb.from('news_recipients'); const { data, error } = await (old ? t.update(doc).eq('company_id', x.id) : t.insert(doc)).select().single(); if (error) throw new Error(error.message); row = data; }
  if (old) Object.assign(old, row); else N.rows.push(row);
}
async function saveSender(doc) {
  if (doc.email && !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(doc.email)) throw new Error('メールの形が正しくない');
  if (!N.ctx.demo) { const { data, error } = await N.ctx.sb.from('news_settings').upsert({ id: true, ...doc }).select().single(); if (error) throw new Error(error.message); N.sender = data; } else N.sender = doc;
}
function open(id) { N.id = id; const i = cur(); N.draft = i ? { subject: i.subject, content: { ...clean(i.content) } } : null; if (N.draft && !N.draft.content.items.length) N.draft.content.items = [{ ...ITEM0 }]; N.dirty = false; N.checks = [false, false]; }

// ---- 画面 ----
const f = (k, label, v, { rows = 0, hint = '', max = 2000 } = {}) => `<label class="nwf">${label}${hint ? `<small>${hint}</small>` : ''}${rows ? `<textarea data-nwk="${k}" rows="${rows}" maxlength="${max}">${esc(v)}</textarea>` : `<input data-nwk="${k}" maxlength="${max}" value="${esc(v)}">`}</label>`;
function formHtml() {
  const d = N.draft, c = d.content;
  return `<div class="nwform">${f('subject', '件名', d.subject, { max: 120, hint: '読む人の困りごとから書く。30字くらいまで' })}${f('intro', 'メールの書き出し', c.intro, { rows: 4, hint: '3行まで。「お世話になっております。◯◯です。」は自動で入る' })}
    ${c.items.map((x, n) => `<fieldset data-nwi="${n}"><legend>記事${n + 1}</legend>${f('country', '国', x.country, { max: 30 })}${f('mail_title', 'メールの見出し', x.mail_title, { max: 80 })}${f('mail_text', 'メールの文', x.mail_text, { rows: 3, hint: '2文まで' })}
      ${f('title', 'ページの見出し', x.title, { max: 120 })}${f('text', 'ページの文', x.text, { rows: 6, hint: '1行あけると段落が分かれる' })}${f('table', '表（なくてよい）', x.table, { rows: 3, hint: '1行が1段。列は | で区切る。1行目は見出し' })}${f('check', '確認すること', x.check, { rows: 2, hint: '読んだ企業が、今日できること' })}${f('sources', '出典', x.sources, { rows: 2, hint: '1行に1つ。「名前 https://…」' })}
      <button type="button" class="btn sm ghost" data-nw="delitem" data-n="${n}">この記事を消す</button></fieldset>`).join('')}${c.items.length < 6 ? '<div class="row"><button type="button" class="btn sm" data-nw="additem">記事を足す</button><button type="button" class="btn sm" data-nw="pick">海外ニュースから足す</button></div>' : ''}
    ${f('lead', 'ページの書き出し', c.lead, { rows: 2 })}${f('steps', '次にすること（なくてよい）', c.steps, { rows: 3, hint: '1行に1つ' })}${f('fairs', 'これからの展示会（なくてよい）', c.fairs, { rows: 2, hint: '1行に1つ。「名前 https://…」' })}</div>`;
}
const preview = () => { const i = { id: N.id, ...N.draft }; const s = { sender_org: '（送り主の名前）', address: '（住所）', email: '（メール）', ...Object.fromEntries(Object.entries(N.sender).filter(([, v]) => v)) };
  return N.see === 'mail' ? `<p class="nwsub"><small>件名</small><b>${esc(i.subject || '（まだ）')}</b></p><div class="nwmail">${mailHtml(i, s, urlOf(N.id))}</div>` : `<div class="nwpage"><style>${PAGE_CSS}</style>${pageHtml({ ...i, org: N.sender.sender_org, on: cur()?.sent_on || today(), corrected: cur()?.corrected_at?.slice(0, 10) })}</div>`; };
const lackHtml = (l) => (l.length ? `<p><b>確認済みにする前に、足りないもの・直すもの：${l.length}</b></p><ul>${l.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
function stepHtml() {
  const i = cur(), all = list(), n = counts(all), go = all.filter((x) => x.go), lack = lackOf(N.draft, N.sender, names());
  const at = { 下書き: lack.length || N.dirty ? 0 : 1, 確認済み: N.dirty ? 0 : 2, 送った: 3 }[i.status], bar = `<ol class="nwbar">${['書く', '運営が確認する', '送る'].map((t, k) => `<li class="${k < at ? 'ok' : k === at ? 'on' : ''}"${k === at ? ' aria-current="step"' : ''}>${t}</li>`).join('')}</ol>`;
  if (i.status === '送った') return `${bar}<div class="nwbox"><p><b>${esc(i.sent_on || '')} に ${(i.sent_to || []).length}社へ送った。</b></p><p class="note">まちがいを見つけたら、下で直して保存する。ページに「訂正しました」と日付が出る。送ったメールは変わらない。</p><p><a class="btn sm" href="${esc(N.ctx.demo ? 'news.html?demo' : urlOf(i.id))}" target="_blank" rel="noopener">ページを開く</a></p></div>`;
  if (i.status === '確認済み' && !N.dirty) { const g = bcc(all);
    return `${bar}<div class="nwbox"><p><b>${go.length}社に送れる。</b>${n.yet ? `まだ決めていない企業が${n.yet}社ある。` : ''}${n.nomail ? `メールの入った名刺がない企業が${n.nomail}社ある。` : ''} <button type="button" class="linkbtn" data-nw="view" data-v="to">宛先を見る</button></p>
      ${go.length ? `<ol class="nwsend"><li>先に、自分あてに1通送って、見え方とリンクを確かめる。</li><li>メールを新しく作り、宛先（To）に自分のメール、<b>BCC</b> に企業のメールを貼る。To や CC に貼ると、ほかの企業に見えてしまう。<div>${g.map((t, k) => `<button type="button" class="btn" data-nw="bcc" data-n="${k}">BCC用の宛先をコピー${g.length > 1 ? `（${k + 1}回目）` : `（${go.length}社）`}</button>`).join('')}</div></li><li>件名と本文を貼って送る。<div><button type="button" class="btn" data-nw="subject">件名をコピー</button><button type="button" class="btn" data-nw="body">本文をコピー</button></div></li><li>送ったら、ここに記録する。<div><button type="button" class="btn primary" data-nw="sent">送ったと記録する</button></div></li></ol>` : '<p class="note">「送る」にした企業がまだない。宛先を決めると、コピーできるようになる。</p>'}
      <p class="note">確認した人：${esc(i.confirmed_by || '')}　<a href="${esc(N.ctx.demo ? 'news.html?demo' : urlOf(i.id))}" target="_blank" rel="noopener">公開のページを開く</a>。文を直すと、下書きに戻る。</p></div>`; }
  return `${bar}<div class="nwbox">${N.dirty ? '<p><b>まだ保存していない。</b>保存してから確認する。</p>' : ''}${lack.length ? lackHtml(lack) : '<p><b>足りないものはない。</b>運営の人が、中身を読んで確かめる。</p>'}
    <label class="nwck"><input type="checkbox" data-nwc="0"${N.checks[0] ? ' checked' : ''}> 出典のリンクを開いて、数字と日付を確かめた</label><label class="nwck"><input type="checkbox" data-nwc="1"${N.checks[1] ? ' checked' : ''}> 参加企業の調査の結果や、取引のことは入っていない</label>
    <button type="button" class="btn primary" data-nw="confirm"${lack.length || N.dirty || !N.checks.every(Boolean) ? ' disabled' : ''}>確認済みにする</button><p class="note">確認済みにすると、メールからのリンクで、ページを誰でも読めるようになる。企業にはまだ送られない。</p></div>`;
}
function issueHtml() {
  const due = dueId(today()), next = N.issues.length && N.issues[0].id >= due ? nextId(N.issues[0].id) : due; const can = (id) => id === SAMPLE.id;
  const head = `<div class="nwhead">${N.issues.length ? `<label>号 <select id="nwSel">${N.issues.map((x) => `<option value="${x.id}"${x.id === N.id ? ' selected' : ''}>${labelOf(x.id)}（${esc(x.status)}）</option>`).join('')}</select></label>` : ''}<div class="nwnew"><span>${labelOf(next)}を作る</span><button type="button" class="btn sm primary" data-nw="ai" data-id="${next}">AIで作る</button><button type="button" class="btn sm" data-nw="new" data-id="${next}">自分で書く</button>${can(next) ? `<button type="button" class="btn sm" data-nw="new" data-id="${next}" data-sample="1">見本から始める</button>` : ''}</div></div>`;
  if (!cur()) return `${head}<p class="empty">まだ号がない。</p>`;
  return `${head}<div id="nwStep">${stepHtml()}</div><div class="nwcols"><section><div class="nwsee"><h2>文を直す</h2>${cur().status === '送った' ? '' : `<button type="button" class="btn sm" data-nw="ai" data-id="${N.id}">AIで作る</button>`}</div>${formHtml()}<div class="nwsave"><button type="button" class="btn primary" data-nw="save">保存する</button>${cur().status === '下書き' ? '<button type="button" class="btn ghost" data-nw="del">この下書きを消す</button>' : ''}</div></section>
    <section><div class="nwsee"><h2>見え方</h2><button type="button" class="btn sm" data-nw="see" data-v="mail" aria-pressed="${N.see === 'mail'}">メール</button><button type="button" class="btn sm" data-nw="see" data-v="page" aria-pressed="${N.see === 'page'}">ページ</button></div><div id="nwPrev">${preview()}</div></section></div>`;
}
const STATES = ['未定', '送る', '送らない', '配信停止'];
function toHtml() {
  const l = list(), n = counts(l);
  return `<p class="nwsum"><b>送る ${n.go}社</b>　まだ決めていない ${n.yet}社　メールがない ${n.nomail}社　配信停止 ${n.stop}社　（全部で${n.all}社）</p>
    <p class="note">調査に参加している企業と、過去に参加した企業。だれに送るかは、1社ずつ決める。決めるまで送らない。配信停止の連絡が来たら、その日のうちに「配信停止」にする。</p>
    <p><button type="button" class="btn" data-nw="imp">メールをまとめて入れる</button></p>
    <div class="tscroll"><table class="sttable nwto"><thead><tr><th>企業</th><th>送り先</th><th>送るか</th><th>メモ</th></tr></thead><tbody>${l.map((x, k) => `<tr data-nwr="${k}"><td><b>${esc(x.name)}</b><small>${x.now ? '参加中' : '過去に参加'}（${x.years.length ? x.years.map((y) => `${y}年度`).join('・') : '年度なし'}）</small></td>
      <td>${!x.id ? '<small>企業と商品の台帳にまだない。先に登録する</small>' : `${x.options.length > 1 ? `<select data-nwcon aria-label="送り先">${x.options.map((c) => `<option value="${esc(c.id)}"${c.id === x.contact?.id ? ' selected' : ''}>${esc(c.contact_name)}（${esc(c.email)}）</option>`).join('')}</select>` : x.contact ? `${esc(x.contact.contact_name)}<small>${esc(x.contact.email)}</small>` : '<b class="nwno">メールがない</b>'}<button type="button" class="linkbtn" data-nw="card" data-n="${k}">名刺を${x.contact ? '見る' : '登録する'}</button>`}</td>
      <td>${x.id ? `<select data-nwst aria-label="${esc(x.name)}に送るか">${STATES.filter((s) => s !== '未定' || x.state === '未定').map((s) => `<option${s === x.state ? ' selected' : ''}>${s}</option>`).join('')}</select>${x.stopped_on ? `<small>${esc(x.stopped_on)} から</small>` : ''}` : ''}</td>
      <td>${x.id ? `<input data-nwnote maxlength="300" value="${esc(x.note)}" aria-label="メモ">` : ''}</td></tr>`).join('') || '<tr><td colspan="4">参加企業がまだない。</td></tr>'}</tbody></table></div>`;
}
const fromHtml = () => `<p class="note">メールの最後に載る。名前・住所・連絡先を載せることは、法律（特定電子メール法）で決まっている。メールは、配信停止と相談の受け取り先にもなる。</p><div class="nwform one">${[['sender_org', '会社の名前 *', 80], ['sender_name', '担当の名前（なくてよい）', 40], ['address', '住所 *', 160], ['tel', '電話（なくてよい）', 40], ['email', 'メール *', 120]].map(([k, l, m]) => f(k, l, N.sender[k] || '', { max: m })).join('')}</div><div class="nwsave"><button type="button" class="btn primary" data-nw="sender">保存する</button></div>`;
function render() {
  const r = $('#nwRoot'); if (!r) return; if (!N.ready) { r.innerHTML = '<p class="empty">データベースの更新（v56）がまだ流れていない。</p>'; return; }
  const n = counts(list());
  r.innerHTML = `<div class="nwtabs">${[['issue', '号を作る・送る'], ['to', `宛先（${n.go}社）`], ['from', '送り主']].map(([k, l]) => `<button type="button" class="btn sm" data-nw="view" data-v="${k}" aria-pressed="${N.view === k}">${l}</button>`).join('')}</div><p class="note${N.err ? ' err' : ''}" id="nwMsg" role="status">${esc(N.msg)}</p>${{ issue: issueHtml, to: toHtml, from: fromHtml }[N.view]()}`;
}
const say = (t, err = false) => { N.msg = t; N.err = err; const m = $('#nwMsg'); if (m) { m.textContent = t; m.classList.toggle('err', err); } };
const leave = () => !N.dirty || window.confirm('まだ保存していない文がある。消して移るか？');

// ---- 操作 ----
async function copy(text, html) {
  if (html && window.ClipboardItem) { try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]); return; } catch { /* 形つきで写せないブラウザ：文字だけにする */ } }
  await navigator.clipboard.writeText(text);
}
async function cards(x) {
  let d = $('#dNwCard'); if (!d) { d = document.createElement('dialog'); d.id = 'dNwCard'; d.className = 'wide'; document.body.append(d); d.addEventListener('click', (e) => { if (e.target.closest('[data-nwclose]')) d.close(); }); d.addEventListener('close', async () => { try { await load(); } catch (e) { say(`読み直せなかった：${e.message}`, true); } render(); }); }
  d.setAttribute('aria-label', '名刺'); d.innerHTML = `<div class="dhead"><h2>${esc(x.name)}の名刺</h2><button class="btn" data-nwclose aria-label="閉じる">×</button></div><div id="nwCards"></div>`; d.showModal();
  const m = await import('./namecards.js'); await m.mountCards(N.ctx, $('#nwCards'), { id: x.id, name: x.name }, today(), N.contacts);
}
const ACT = {
  view: async (b) => { if (b.dataset.v === N.view || !leave()) return; if (N.dirty) open(N.id); N.view = b.dataset.v; N.msg = ''; render(); },
  see: async (b) => { N.see = b.dataset.v; document.querySelectorAll('[data-nw="see"]').forEach((x) => x.setAttribute('aria-pressed', x === b)); $('#nwPrev').innerHTML = preview(); },
  new: async (b) => { if (!leave()) return; await addIssue(b.dataset.id, b.dataset.sample ? SAMPLE : null); N.msg = '下書きを作った。'; render(); },
  // AI で下書き：新しい号はそのまま下書きとして保存する。今ある号は、画面の文だけを替えて、人が保存する
  ai: async (b) => { const id = b.dataset.id, mine = id === N.id && !!N.draft; if (!mine && !leave()) return; const d = N.draft, has = mine && !!(d.subject || d.content.intro || d.content.items.some((x) => x.title || x.text));
    await (await import('./news_ai.js')).openAi(N.ctx, { id, issues: N.issues, has, done: async (r, m) => { if (mine) { N.draft = { subject: r.subject, content: { ...clean(r.content), fairs: d.content.fairs } }; N.dirty = true; N.msg = `${m}まだ保存していない。`; } else { N.dirty = false; await addIssue(id, r); N.msg = `${m}下書きとして保存した。`; } N.err = false; N.checks = [false, false]; render(); } }); },
  additem: async () => { N.draft.content.items.push({ ...ITEM0 }); N.dirty = true; render(); },
  pick: async () => { const [{ openNewsPick }, { toArticle }] = await Promise.all([import('./news_pick.js'), import('./news_stock.js')]); await openNewsPick(N.ctx, { title: '海外ニュースから、記事にする', label: '記事にする', use: (x) => { const c = N.draft.content; if (c.items.length === 1 && !Object.values(c.items[0]).some(Boolean)) c.items = []; if (c.items.length >= 6) return { ok: false, text: '記事は6つまで。' }; c.items.push(toArticle(x)); N.dirty = true; render(); return { ok: true, text: `「${x.title}」を記事に入れた。文を整えて、保存する。` }; } }); },
  delitem: async (b) => { if (!window.confirm('この記事を消すか？（保存するまで、元に戻せる）')) return; N.draft.content.items.splice(+b.dataset.n, 1); N.dirty = true; render(); },
  save: async () => { const was = cur().status; await saveIssue({ subject: N.draft.subject.trim(), content: clean(N.draft.content) }); open(N.id); N.msg = was === '確認済み' ? '保存した。文を直したので、下書きに戻った。もう一度確認する。' : '保存した。'; render(); },
  del: async () => { if (!window.confirm(`${labelOf(N.id)}の下書きを消す。元に戻せない。よいか？`)) return; if (!N.ctx.demo) { const { data, error } = await N.ctx.sb.from('news_issues').delete().eq('id', N.id).select('id'); if (error) throw new Error(error.message); if (!data.length) throw new Error('消せなかった。画面を開き直す'); } N.issues = N.issues.filter((x) => x.id !== N.id); open(N.issues[0]?.id || ''); N.msg = '消した。'; render(); },
  confirm: async () => { await saveIssue({ status: '確認済み' }); N.msg = '確認済みにした。まだ企業には送られていない。'; render(); N.ctx.refreshBadge?.(); },
  bcc: async (b) => { await copy(bcc(list())[+b.dataset.n]); say('宛先をコピーした。メールの BCC に貼る。'); },
  subject: async () => { await copy(cur().subject); say('件名をコピーした。'); },
  body: async () => { const i = cur(); await copy(mailText(i, N.sender, urlOf(i.id)), mailHtml(i, N.sender, urlOf(i.id))); say('本文をコピーした。メールの本文に貼る。'); },
  sent: async () => { const go = list().filter((x) => x.go); if (!window.confirm(`${go.length}社に送ったと記録する。記録したあとは取り消せない。よいか？`)) return; await saveIssue({ status: '送った', sent_to: go.map((x) => x.id) }); N.msg = '送った記録を残した。'; render(); },
  card: async (b) => cards(list()[+b.dataset.n]),
  imp: async () => (await import('./mail_import_ui.js')).openImport({ ctx: N.ctx, list: list(), contacts: N.contacts, rows: N.rows, done: async (m) => { await load(); N.msg = m; N.err = false; render(); } }),
  sender: async () => { await saveSender(Object.fromEntries([...document.querySelectorAll('#nwRoot [data-nwk]')].map((x) => [x.dataset.nwk, x.value.trim()]))); N.msg = '保存した。'; render(); },
};
function wire() {
  const r = $('#nwRoot'); let t = 0;
  r.addEventListener('click', async (e) => { const b = e.target.closest('[data-nw]'); if (!b || b.disabled) return; b.disabled = true; try { await ACT[b.dataset.nw](b); } catch (err) { say(`できなかった：${err.message || ''}`, true); } finally { if (b.isConnected) b.disabled = false; } });
  r.addEventListener('input', (e) => {
    const k = e.target.dataset.nwk; if (!k || N.view !== 'issue') return; const fs = e.target.closest('[data-nwi]'); const o = fs ? N.draft.content.items[+fs.dataset.nwi] : k === 'subject' ? N.draft : N.draft.content; o[k] = e.target.value;
    clearTimeout(t); t = setTimeout(() => { $('#nwPrev').innerHTML = preview(); $('#nwStep').innerHTML = stepHtml(); }, 300); N.dirty = true;
  });
  r.addEventListener('change', async (e) => {
    const x = e.target; if (x.dataset.nwc != null) { N.checks[+x.dataset.nwc] = x.checked; $('#nwStep').innerHTML = stepHtml(); $(`[data-nwc="${x.dataset.nwc}"]`)?.focus(); return; }
    if (x.id === 'nwSel') { if (!leave()) { x.value = N.id; return; } open(x.value); N.msg = ''; render(); return; }
    const tr = x.closest('[data-nwr]'); if (!tr) return; const row = list()[+tr.dataset.nwr], note = $('[data-nwnote]', tr).value.trim();
    if ('nwnote' in x.dataset && (row.state === '未定' || row.state === '配信停止')) { say(row.state === '未定' ? 'メモは、「送るか」を選ぶと一緒に保存される。' : 'メモは、「送る」に戻すと一緒に保存される。'); return; }
    try { await saveRow(row, 'nwst' in x.dataset ? { state: x.value, note } : 'nwcon' in x.dataset ? { state: row.state === '未定' ? '送る' : row.state, contact_id: x.value, note } : { note }); N.msg = `${row.name}：保存した。`; N.err = false; render(); } catch (err) { if ('nwst' in x.dataset) x.value = row.state; say(err.message, true); }
  });
  window.addEventListener('beforeunload', (e) => { if (N.dirty) e.preventDefault(); });
}
export async function show(ctx) {
  N.ctx = ctx; if (!N.wired) { N.wired = true; wire(); } if (N.dirty) { render(); return; }
  if (!N.loaded) $('#nwRoot').innerHTML = '<p class="note">読み込み中…</p>';
  await load(); if (!N.ready) { render(); return; } if (!N.id || !cur()) open((N.issues.find((x) => x.status !== '送った') || N.issues[0])?.id || ''); else open(N.id); N.msg = ''; N.err = false; render();
}
