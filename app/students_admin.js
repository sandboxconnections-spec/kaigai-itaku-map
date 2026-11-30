// 学生（CrossBorder for Student の運営）— SandBoxConnections（admin）だけが見るタブ
// 指示書 v1.1 段階3：S-2 ログイン番号の発行・初期化／C-2 帰国日と締切／担当企業／C-6 学習キットと要点の提出の確認
import { esc } from './worldmap.js';

const $ = (s, r = document) => r.querySelector(s);
const ST = { ctx: null, loaded: false, wired: false, students: [], links: [], deadlines: [], materials: [], subs: [], projects: [] };
const REVIEW = ['未確認', '確認済み', '差し戻し'];
const today = () => new Date().toISOString().slice(0, 10);
const daysTo = (d) => (d ? Math.round((new Date(d + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 86400000) : null);
const md = (d) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : '');
const rid = (p) => p + Math.random().toString(16).slice(2, 12);
const studentApp = () => new URL('student/', location.href).href;

// ---------------------------------------------------------------------------
const db = {
  async load() {
    const c = ST.ctx;
    if (c.demo) {
      const p = await fetch('data/projects_sample.json').then((r) => r.json()).catch(() => ({ projects: [] }));
      ST.projects = (p.projects || []).map((x) => ({ id: x.id, client_name: x.client_name, country: x.country || '', stage: x.stage || '' }));
      if (!ST.students.length) {
        ST.students = [{ id: 'stD1', login_no: '2400001', display_name: '学生A', active: true, return_date: addDays(40), timezone: 'Asia/Bangkok' }];
        if (ST.projects[0]) ST.links = [{ project_id: ST.projects[0].id, student_id: 'stD1' }];
        ST.deadlines = [{ id: 'sdD1', student_id: 'stD1', title: '中間報告', due_on: addDays(12) }];
        ST.materials = [{ id: 'lmD1', country: 'タイ', title: 'タイの基礎情報（国・地域別に見る）', source: 'ジェトロ', url: 'https://www.jetro.go.jp/world/asia/th/', summary: '人口・経済の規模、日本からの輸出の主な品目、規制の入口を確かめる。', sort: 0, active: true }];
        ST.subs = [{ id: 'lsD1', student_id: 'stD1', country: 'タイ', body: '人口は約7000万人。日本食の店は［電話伏せ字］が多い（例）。', masked: true, status: '未確認', review_note: '', created_at: new Date().toISOString() }];
      }
      return;
    }
    const sb = c.sb;
    const [s, l, d, m, b, p] = await Promise.all([
      sb.from('students').select('*').order('login_no'),
      sb.from('project_students').select('*'),
      sb.from('student_deadlines').select('*').order('due_on'),
      sb.from('learning_materials').select('*').order('country').order('sort'),
      sb.from('learning_submissions').select('*').order('created_at', { ascending: false }),
      sb.from('projects').select('id,client_name,country,stage').order('client_name'),
    ]);
    for (const r of [s, l, d, m, b, p]) if (r.error) throw new Error(r.error.message.includes('does not exist') ? 'データベースの更新（v12）がまだ流れていない。' : r.error.message);
    ST.students = s.data; ST.links = l.data; ST.deadlines = d.data; ST.materials = m.data; ST.subs = b.data; ST.projects = p.data;
  },
  async write(table, op, row, match) {
    if (ST.ctx.demo) return row;
    const q = ST.ctx.sb.from(table);
    const r = op === 'insert' ? await q.insert(row).select().single()
      : op === 'update' ? await q.update(row).match(match).select().single()
        : await q.delete().match(match);
    if (r.error) throw new Error(r.error.message);
    return r.data || row;
  },
  async account(body) {
    if (ST.ctx.demo) {
      if (body.action === 'create') {
        if (ST.students.some((s) => s.login_no === body.login_no)) throw new Error(`ログイン番号 ${body.login_no} はもう発行しています。`);
        const st = { id: rid('st'), login_no: body.login_no, display_name: body.display_name, active: true, return_date: null, timezone: 'Asia/Bangkok' };
        ST.students.push(st); return { student_id: st.id, login_no: st.login_no, temp_password: 'demoPass23' };
      }
      return { login_no: ST.students.find((s) => s.id === body.student_id)?.login_no, temp_password: 'demoPass45' };
    }
    const { data, error } = await ST.ctx.sb.functions.invoke('student-accounts', { body });
    if (error) {
      let msg = error.message;
      try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch { /* そのまま */ }
      throw new Error(msg);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  },
};
function addDays(n) { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }

// ---------------------------------------------------------------------------
const proj = (id) => ST.projects.find((p) => p.id === id);
const linksOf = (sid) => ST.links.filter((l) => l.student_id === sid);
const dlOf = (sid) => ST.deadlines.filter((d) => d.student_id === sid).sort((a, b) => a.due_on.localeCompare(b.due_on));
const stu = (sid) => ST.students.find((s) => s.id === sid);

function studentRow(s) {
  const ps = linksOf(s.id).map((l) => proj(l.project_id)).filter(Boolean);
  const free = ST.projects.filter((p) => !ps.some((x) => x.id === p.id));
  const r = daysTo(s.return_date);
  return `<tr data-sid="${esc(s.id)}"${s.active ? '' : ' class="off"'}>
    <td><b>${esc(s.login_no)}</b><br><input class="stName" value="${esc(s.display_name || '')}" maxlength="40" aria-label="表示名" placeholder="表示名"></td>
    <td><input type="date" class="stReturn" value="${esc(s.return_date || '')}" aria-label="帰国日">${r != null ? `<br><span class="note">${r >= 0 ? `あと${r}日` : '帰国済み'}</span>` : ''}</td>
    <td>${ps.map((p) => `<span class="tag">${esc(p.client_name)}${p.country ? `（${esc(p.country)}）` : ''} <button type="button" class="x" data-unlink="${esc(p.id)}" aria-label="${esc(p.client_name)}を外す">×</button></span>`).join(' ') || '<span class="note">未定</span>'}
      <br><select class="stLink" aria-label="担当企業を足す"><option value="">＋担当企業を足す</option>${free.map((p) => `<option value="${esc(p.id)}">${esc(p.client_name)}${p.country ? `（${esc(p.country)}）` : ''}</option>`).join('')}</select></td>
    <td>${dlOf(s.id).map((d) => `<span class="tag">${esc(d.title)} ${md(d.due_on)}${(() => { const n = daysTo(d.due_on); return n != null && n >= 0 ? `（あと${n}日）` : ''; })()} <button type="button" class="x" data-dldel="${esc(d.id)}" aria-label="${esc(d.title)}を消す">×</button></span>`).join(' ') || '<span class="note">未登録</span>'}
      <div class="dladd"><input class="dlTitle" placeholder="例 中間報告" maxlength="80" aria-label="締切の名前"><input type="date" class="dlDate" aria-label="締切の日"><button type="button" class="btn sm" data-dladd>足す</button></div></td>
    <td><button type="button" class="btn sm" data-reset>パスワードを初期化</button><br><button type="button" class="btn ghost sm" data-active>${s.active ? '利用を止める' : '利用を再開'}</button></td>
  </tr>`;
}

function render() {
  const root = $('#stRoot');
  const pending = ST.subs.filter((x) => x.status === '未確認').length;
  root.innerHTML = `
  <p class="fsum">学生<b>${ST.students.filter((s) => s.active).length}人</b>・学習キット<b>${ST.materials.length}件</b>・要点の提出<b>${ST.subs.length}件</b>（確認待ち ${pending}件）</p>
  <section class="stsec">
   <h2>ログイン番号の発行</h2>
   <form id="stNew" class="form">
    <div><label class="f" for="stNo">ログイン番号（学籍番号を元にする）</label><input id="stNo" required maxlength="20" inputmode="text" placeholder="例 2412345678"></div>
    <div><label class="f" for="stDisp">表示名（氏名は入れない）</label><input id="stDisp" maxlength="40" placeholder="例 学生A"></div>
    <div class="wide"><button class="btn primary">発行する</button> <span class="note" id="stNewMsg" role="status">初回用のパスワードは、発行した直後に1回だけ表示する。</span></div>
   </form>
  </section>
  <section class="stsec">
   <h2>学生と担当企業・帰国日・締切</h2>
   ${ST.students.length ? `<div class="tscroll"><table class="sttable"><thead><tr><th>ログイン番号・表示名</th><th>帰国日</th><th>担当企業</th><th>締切（アウトプット）</th><th>アカウント</th></tr></thead><tbody>${ST.students.map(studentRow).join('')}</tbody></table></div>` : '<p class="empty">まだ学生がいない。上で発行する。</p>'}
   <p class="note" id="stMsg" role="status"></p>
  </section>
  <section class="stsec">
   <h2>前提知識の学習キット</h2>
   <p class="note">公式のページへのリンクと、運営が書いた要点だけを載せる（資料のPDFは写さない）。国を空にすると全員に出る。</p>
   <div class="tscroll"><table class="sttable"><thead><tr><th>国</th><th>題名・出典・リンク</th><th>要点（運営が書く）</th><th></th></tr></thead><tbody>
    ${ST.materials.map((m) => `<tr data-mid="${esc(m.id)}"><td><input class="mCountry" value="${esc(m.country)}" maxlength="20" aria-label="国"></td>
      <td><input class="mTitle" value="${esc(m.title)}" maxlength="120" aria-label="題名"><input class="mSource" value="${esc(m.source || '')}" maxlength="40" placeholder="出典 例 ジェトロ" aria-label="出典"><input class="mUrl" type="url" value="${esc(m.url || '')}" placeholder="https://" aria-label="リンク"></td>
      <td><textarea class="mSummary" rows="3" maxlength="2000" aria-label="要点">${esc(m.summary || '')}</textarea></td>
      <td><button type="button" class="btn sm" data-msave>保存</button><br><button type="button" class="btn ghost sm" data-mdel>消す</button></td></tr>`).join('')}
    <tr data-mid=""><td><input class="mCountry" maxlength="20" placeholder="例 タイ" aria-label="国"></td><td><input class="mTitle" maxlength="120" placeholder="題名" aria-label="題名"><input class="mSource" maxlength="40" placeholder="出典 例 ジェトロ" aria-label="出典"><input class="mUrl" type="url" placeholder="https://" aria-label="リンク"></td><td><textarea class="mSummary" rows="3" maxlength="2000" placeholder="学生に押さえてほしい要点" aria-label="要点"></textarea></td><td><button type="button" class="btn primary sm" data-msave>足す</button></td></tr>
   </tbody></table></div>
  </section>
  <section class="stsec">
   <h2>要点の提出（確認）</h2>
   ${ST.subs.length ? ST.subs.map((x) => { const s = stu(x.student_id) || {}; return `<article class="case subm" data-subid="${esc(x.id)}">
     <div class="org">${esc(s.display_name || '')}（${esc(s.login_no || '')}）｜${esc(x.country || '国なし')}｜${esc((x.created_at || '').slice(0, 10))}${x.masked ? '｜<span class="tag money">連絡先らしい文字を伏せた</span>' : ''}${x.audio_path ? '｜録音あり' : ''}</div>
     <p class="subbody">${esc(x.body)}</p>
     <div class="row"><select class="subSt" aria-label="確認の状況">${REVIEW.map((v) => `<option${v === x.status ? ' selected' : ''}>${v}</option>`).join('')}</select>
      <input class="subNote" value="${esc(x.review_note || '')}" maxlength="1000" placeholder="差し戻しの理由（差し戻すときは必須）" aria-label="差し戻しの理由">
      <button type="button" class="btn sm" data-subsave>保存</button></div></article>`; }).join('') : '<p class="empty">まだ提出は無い。</p>'}
  </section>`;
}

function msg(t, id = '#stMsg') { const el = $(id); if (el) el.textContent = t; }

function showCredentials(r) {
  let d = $('#dStCred');
  if (!d) { d = document.createElement('dialog'); d.id = 'dStCred'; d.setAttribute('aria-label', '初回用のパスワード'); document.body.appendChild(d); }
  d.innerHTML = `<form method="dialog"><h2 style="font-size:20px">学生に渡す内容</h2>
   <p class="note warn">この画面を閉じると、パスワードはもう表示されない。学生に渡したら閉じる。</p>
   <dl class="cred"><dt>アプリ</dt><dd>CrossBorder for Student<br><span class="note">${esc(studentApp())}</span></dd><dt>ログイン番号</dt><dd><b>${esc(r.login_no)}</b></dd><dt>初回用のパスワード</dt><dd><b class="pw">${esc(r.temp_password)}</b></dd></dl>
   <p class="note">学生は最初に入ったとき、自分のパスワードを決める（決めるまで先へ進めない）。</p>
   <div class="row"><button class="btn primary" value="ok">閉じる</button></div></form>`;
  d.showModal();
}

async function onClick(e) {
  const t = e.target;
  const tr = t.closest('tr[data-sid]'); const sid = tr?.dataset.sid;
  try {
    if (t.dataset.unlink && sid) {
      await db.write('project_students', 'delete', null, { project_id: t.dataset.unlink, student_id: sid });
      ST.links = ST.links.filter((l) => !(l.project_id === t.dataset.unlink && l.student_id === sid)); render(); return;
    }
    if (t.dataset.dldel != null && t.dataset.dldel) {
      await db.write('student_deadlines', 'delete', null, { id: t.dataset.dldel });
      ST.deadlines = ST.deadlines.filter((d) => d.id !== t.dataset.dldel); render(); return;
    }
    if (t.hasAttribute('data-dladd') && sid) {
      const title = tr.querySelector('.dlTitle').value.trim(), due = tr.querySelector('.dlDate').value;
      if (!title || !due) { msg('締切の名前と日を入れてほしい。'); return; }
      const row = await db.write('student_deadlines', 'insert', { id: ST.ctx.demo ? rid('sd') : undefined, student_id: sid, title, due_on: due });
      ST.deadlines.push(row); render(); return;
    }
    if (t.hasAttribute('data-reset') && sid) {
      if (!t.dataset.sure) { t.dataset.sure = '1'; t.textContent = 'もう一度押すと初期化'; return; }
      showCredentials(await db.account({ action: 'reset', student_id: sid })); render(); return;
    }
    if (t.hasAttribute('data-active') && sid) {
      const s = stu(sid); const row = await db.write('students', 'update', { active: !s.active, updated_at: new Date().toISOString() }, { id: sid });
      Object.assign(s, { active: row.active ?? !s.active }); render(); return;
    }
    const mtr = t.closest('tr[data-mid]');
    if (mtr && (t.hasAttribute('data-msave') || t.hasAttribute('data-mdel'))) {
      const id = mtr.dataset.mid;
      if (t.hasAttribute('data-mdel')) { await db.write('learning_materials', 'delete', null, { id }); ST.materials = ST.materials.filter((m) => m.id !== id); render(); return; }
      const v = (c) => mtr.querySelector(c).value.trim();
      const doc = { country: v('.mCountry'), title: v('.mTitle'), source: v('.mSource'), url: v('.mUrl'), summary: v('.mSummary'), updated_at: new Date().toISOString() };
      if (!doc.title) { msg('学習キットの題名を入れてほしい。'); return; }
      if (doc.url && !/^https?:\/\//.test(doc.url)) { msg('リンクは http(s):// で始まるものだけ。'); return; }
      if (id) { const row = await db.write('learning_materials', 'update', doc, { id }); Object.assign(ST.materials.find((m) => m.id === id), row); }
      else ST.materials.push(await db.write('learning_materials', 'insert', { ...(ST.ctx.demo ? { id: rid('lm'), active: true } : {}), ...doc, sort: ST.materials.length }));
      render(); return;
    }
    const art = t.closest('[data-subid]');
    if (art && t.hasAttribute('data-subsave')) {
      const x = ST.subs.find((s) => s.id === art.dataset.subid);
      const status = art.querySelector('.subSt').value, note = art.querySelector('.subNote').value.trim();
      if (status === '差し戻し' && !note) { art.querySelector('.subNote').focus(); msg('差し戻すときは理由を書いてほしい。', '#stMsg'); art.querySelector('.subNote').placeholder = '差し戻しの理由（必須）'; return; }
      const row = await db.write('learning_submissions', 'update', { status, review_note: note, reviewed_by: ST.ctx.email(), reviewed_at: new Date().toISOString() }, { id: x.id });
      Object.assign(x, { status, review_note: note, ...(ST.ctx.demo ? {} : row) }); render();
    }
  } catch (err) { msg('できなかった：' + err.message); }
}

async function onChange(e) {
  const t = e.target; const tr = t.closest('tr[data-sid]'); const sid = tr?.dataset.sid;
  try {
    if (t.classList.contains('stLink') && t.value && sid) {
      await db.write('project_students', 'insert', { project_id: t.value, student_id: sid });
      ST.links.push({ project_id: t.value, student_id: sid }); render(); return;
    }
    if ((t.classList.contains('stReturn') || t.classList.contains('stName')) && sid) {
      const s = stu(sid);
      const doc = t.classList.contains('stReturn') ? { return_date: t.value || null } : { display_name: t.value.trim().slice(0, 40) };
      await db.write('students', 'update', { ...doc, updated_at: new Date().toISOString() }, { id: sid });
      Object.assign(s, doc); render(); msg('保存した。');
    }
  } catch (err) { msg('保存できなかった：' + err.message); }
}

async function onSubmit(e) {
  if (e.target.id !== 'stNew') return;
  e.preventDefault();
  const no = $('#stNo').value.normalize('NFKC').trim(), disp = $('#stDisp').value.trim();
  if (!/^[A-Za-z0-9-]{3,20}$/.test(no)) { msg('ログイン番号は、英数字とハイフンで3〜20文字。', '#stNewMsg'); return; }
  msg('発行している…', '#stNewMsg');
  try {
    const r = await db.account({ action: 'create', login_no: no, display_name: disp });
    if (!ST.ctx.demo) await db.load();
    render(); showCredentials(r);
  } catch (err) { render(); msg('発行できなかった：' + err.message, '#stNewMsg'); }
}

export async function show(ctx) {
  ST.ctx = ctx;
  if (!ctx.internal()) { $('#stRoot').innerHTML = '<div class="empty">この画面は SandBoxConnections のメンバーだけが見られる。</div>'; return; }
  if (!ST.wired) {
    ST.wired = true;
    const root = $('#stRoot');
    root.addEventListener('click', onClick); root.addEventListener('change', onChange); root.addEventListener('submit', onSubmit);
    const a = $('#stAppLink'); if (a) a.href = studentApp();
  }
  try { if (!ST.loaded) { await db.load(); ST.loaded = true; } render(); }
  catch (err) { $('#stRoot').innerHTML = `<div class="empty">読み込めなかった：${esc(err.message)}</div>`; }
}
