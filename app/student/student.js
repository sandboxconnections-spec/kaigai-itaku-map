// CrossBorder for Student（調査アプリ）— 学生専用。社内ツールとは別のURL・別のログイン
// 指示書 v1.1 付録A：S-2 ログイン番号とパスワード（初回に自分で決める）／C-1 毎朝の活動報告／C-2 予定表／C-6 前提知識の学習キットと要点の提出
// 学生の操作を増やさない。画面の言葉は業務の丁寧な言い方にする（「！」は使わない）。
import { startCapture, canRecord, canTranscribe, MAX_SECONDS } from './recorder.js';
const CFG = window.APP_CONFIG || {};
const DEMO = !(CFG.supabaseUrl && CFG.supabaseAnonKey);
const DOMAIN = CFG.studentEmailDomain || 'students.crossborder.invalid'; // student-accounts の STUDENT_EMAIL_DOMAIN と同じにする
const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const daysTo = (d) => (d ? Math.round((new Date(d + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 86400000) : null);
const jdate = (d) => (d ? `${Number(d.slice(5, 7))}月${Number(d.slice(8, 10))}日` : '');
const S = { sb: null, user: null, me: null, projects: [], deadlines: [], materials: [], subs: [], reports: [], rep: { mode: 'idle', cap: null, result: null, text: '', sec: 0, msg: '' } };
// 学生の現地の日付（日付は現地時間で区切る。データベースも同じ区切りで日付を付ける）
const localToday = () => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: S.me?.timezone || 'Asia/Bangkok' }).format(new Date()); } catch { return today(); } };
const hm = (iso) => { try { return new Intl.DateTimeFormat('ja-JP', { timeZone: S.me?.timezone || 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)); } catch { return ''; } };
const mmss = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
const isOffText = (t) => /^(本日は|今日は)?(お)?休み(です)?[。.]?$/.test(t.replace(/\s/g, ''));
const maskDemo = (t) => t.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+/g, '［メール伏せ字］').replace(/\+?\d[\d\s().-]{8,}\d/g, '［電話伏せ字］');

// ---------------------------------------------------------------------------
// データ（デモでは手元だけで動く）
const demo = {
  user: null,
  me: { id: 'stD1', login_no: '2400001', display_name: '学生A', return_date: addDays(40), timezone: 'Asia/Bangkok' },
  projects: [{ project_id: 'pjD1', client_name: 'サンプル醸造（架空）', product_name: '米麹みそ', country: 'タイ', city: 'バンコク' }],
  deadlines: [{ id: 'sd1', title: '中間報告', due_on: addDays(12) }, { id: 'sd2', title: '調査報告書', due_on: addDays(38) }],
  materials: [
    { id: 'lm1', country: 'タイ', title: 'タイの基礎情報（国・地域別に見る）', source: 'ジェトロ', url: 'https://www.jetro.go.jp/world/asia/th/', summary: '人口・経済の規模、日本からの輸出の主な品目、規制の入口を確かめてください。' },
  ],
  subs: [],
  reports: [{ id: 'drD0', report_date: addDays(-1), body: '昨日は机上調査で、タイのみその輸入の統計を確認しました。本日はスーパー2店の店頭調査です。', is_off: false, audio_path: '', transcribed_by: '端末の音声入力', masked: false, created_at: new Date(Date.now() - 86400000).toISOString() }],
};
function addDays(n) { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }

const api = {
  async signIn(no, pw) {
    if (DEMO) { if (no !== demo.me.login_no) throw new Error('ログイン番号かパスワードが違います。'); demo.user = { user_metadata: { must_change_password: true } }; return demo.user; }
    const { data, error } = await S.sb.auth.signInWithPassword({ email: `${no.toLowerCase()}@${DOMAIN}`, password: pw });
    if (error) throw new Error(/invalid/i.test(error.message) ? 'ログイン番号かパスワードが違います。' : error.message);
    return data.user;
  },
  async setPassword(pw) {
    if (DEMO) { demo.user.user_metadata.must_change_password = false; return demo.user; }
    const { data, error } = await S.sb.auth.updateUser({ password: pw, data: { must_change_password: false } });
    if (error) throw new Error(/same/i.test(error.message) ? '初回用と同じパスワードは使えません。' : error.message);
    return data.user;
  },
  async signOut() { if (DEMO) { demo.user = null; return; } await S.sb.auth.signOut(); },
  async load() {
    if (DEMO) { Object.assign(S, { me: demo.me, projects: demo.projects, deadlines: demo.deadlines, materials: demo.materials, subs: demo.subs, reports: demo.reports }); return; }
    const sb = S.sb;
    const [me, p, d, m, s, r] = await Promise.all([
      sb.from('students').select('id,login_no,display_name,return_date,timezone').maybeSingle(),
      sb.rpc('student_projects'),
      sb.from('student_deadlines').select('id,title,due_on').order('due_on'),
      sb.from('learning_materials').select('id,country,title,source,url,summary,sort').order('sort'),
      sb.from('learning_submissions').select('id,country,body,masked,status,review_note,created_at').order('created_at', { ascending: false }),
      sb.from('daily_reports').select('id,report_date,body,is_off,audio_path,transcribed_by,masked,created_at,updated_at').order('report_date', { ascending: false }).limit(14),
    ]);
    if (me.error || !me.data) throw new Error('このアカウントは学生用ではないか、利用が止まっています。運営にご連絡ください。');
    for (const x of [p, d, m, s, r]) if (x.error) throw new Error(x.error.message);
    Object.assign(S, { me: me.data, projects: p.data, deadlines: d.data, materials: m.data, subs: s.data, reports: r.data });
  },
  async submit(country, body) {
    if (DEMO) {
      const masked = body.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+/g, '［メール伏せ字］').replace(/\+?\d[\d\s().-]{8,}\d/g, '［電話伏せ字］');
      demo.subs.unshift({ id: 'ls' + Date.now(), country, body: masked, masked: masked !== body, status: '未確認', review_note: '', created_at: new Date().toISOString() }); return;
    }
    const { error } = await S.sb.from('learning_submissions').insert({ student_id: S.me.id, country, body });
    if (error) throw new Error(error.message);
  },
  // 毎朝の活動報告：録音を先に上げ、うまくいってから報告の行を入れる
  async sendReport({ body, isOff, result, by }) {
    const day = localToday();
    if (DEMO) {
      if (demo.reports.some((r) => r.report_date === day)) throw new Error('本日の報告はもう送っています。');
      const m = maskDemo(body);
      demo.reports.unshift({ id: 'dr' + Date.now(), report_date: day, body: m, is_off: isOff, audio_path: result ? `stD1/daily/${day}.${result.ext}` : '', transcribed_by: by, masked: m !== body, created_at: new Date().toISOString() });
      return;
    }
    let audio_path = '';
    if (result?.blob?.size) {
      audio_path = `${S.me.id}/daily/${day}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.${result.ext}`;
      const up = await S.sb.storage.from('student-audio').upload(audio_path, result.blob, { contentType: result.mime, upsert: false });
      if (up.error) throw new Error('録音を送れませんでした（' + up.error.message + '）。通信の良い所で、もう一度「送信する」を押してください。');
    }
    const { error } = await S.sb.from('daily_reports').insert({ student_id: S.me.id, body, is_off: isOff, audio_path, audio_seconds: result ? Math.min(result.seconds, 900) : null, transcribed_by: by });
    if (error) throw new Error(/duplicate|unique/i.test(error.message) ? '本日の報告はもう送っています。' : error.message);
  },
  async editReport(id, body) {
    if (DEMO) { const r = demo.reports.find((x) => x.id === id); const m = maskDemo(body); Object.assign(r, { body: m, masked: r.masked || m !== body, is_off: isOffText(body) }); return; }
    const { error } = await S.sb.from('daily_reports').update({ body, is_off: isOffText(body) }).eq('id', id);
    if (error) throw new Error(error.message);
  },
};

// ---------------------------------------------------------------------------
// 画面
function setHeader() {
  const signed = !!S.me;
  $('#who').hidden = !signed; $('#logout').hidden = !signed;
  if (signed) $('#who').textContent = S.me.display_name || S.me.login_no;
}

function viewLogin(message = '') {
  S.me = null; setHeader();
  $('#main').innerHTML = `<section class="card login">
   <h1>ログイン</h1>
   <p class="note">運営から受け取ったログイン番号とパスワードを入れてください。${DEMO ? '（デモ：ログイン番号 2400001・パスワードは何でも可）' : ''}</p>
   <form id="fLogin">
    <label class="f" for="lNo">ログイン番号</label><input id="lNo" required autocomplete="username" inputmode="text" autocapitalize="off" spellcheck="false">
    <label class="f" for="lPw">パスワード</label><input id="lPw" type="password" required autocomplete="current-password">
    <p class="msg err" id="lMsg" role="status">${esc(message)}</p>
    <button class="btn primary wide">ログインする</button>
   </form>
   <p class="note">パスワードを忘れたときは、運営にご連絡ください。初期化します。</p>
  </section>`;
  $('#fLogin').addEventListener('submit', async (e) => {
    e.preventDefault();
    const no = $('#lNo').value.normalize('NFKC').trim(), pw = $('#lPw').value;
    $('#lMsg').textContent = '';
    try { S.user = await api.signIn(no, pw); await route(); } catch (err) { $('#lMsg').textContent = err.message; }
  });
}

function viewSetPassword() {
  setHeader();
  $('#main').innerHTML = `<section class="card login">
   <h1>パスワードを決めてください</h1>
   <p class="note">初めてのログインです。ご自身だけが知るパスワードを決めてから、先へ進みます。</p>
   <form id="fPw">
    <label class="f" for="p1">新しいパスワード（8文字以上）</label><input id="p1" type="password" required minlength="8" autocomplete="new-password">
    <label class="f" for="p2">もう一度</label><input id="p2" type="password" required minlength="8" autocomplete="new-password">
    <p class="msg err" id="pMsg" role="status"></p>
    <button class="btn primary wide">このパスワードにする</button>
   </form>
  </section>`;
  $('#fPw').addEventListener('submit', async (e) => {
    e.preventDefault();
    const a = $('#p1').value, b = $('#p2').value;
    if (a.length < 8) { $('#pMsg').textContent = '8文字以上にしてください。'; return; }
    if (a !== b) { $('#pMsg').textContent = '2つのパスワードが一致しません。'; return; }
    try { S.user = await api.setPassword(a); await route(); } catch (err) { $('#pMsg').textContent = err.message; }
  });
}

// ---------------------------------------------------------------------------
// C-1 毎朝の活動報告（学生の操作は、開く・話す・送るの3つ）
const todayReport = () => S.reports.find((r) => r.report_date === localToday());
const GUIDE = '<ol class="guide"><li>昨日の活動報告</li><li>本日の予定（休みのときは「休み」とだけ）</li><li>行きたい場所があれば、行き先・日付・費用の見込み・目的</li></ol>';

function reportHtml() {
  const R = S.rep; const done = todayReport();
  if (done && R.mode === 'idle') {
    return `<h2>本日の活動報告 <span class="tag ok">送信済み</span></h2>
     <p class="note">${esc(jdate(done.report_date))} ${esc(hm(done.created_at))}に送信しました。${done.audio_path ? '録音も届いています。' : ''}${done.masked ? '連絡先らしい文字は自動で伏せました。' : ''}</p>
     <p class="repbody">${done.is_off ? '<span class="tag">本日は休み</span> ' : ''}${done.is_off && isOffText(done.body) ? '' : esc(done.body || '（文字はありません。録音だけ届いています）')}</p>
     <button type="button" class="btn sm" data-rep="edit">文字を直す</button>`;
  }
  if (R.mode === 'edit') {
    return `<h2>本日の活動報告を直す</h2>
     <textarea id="repText" rows="6" maxlength="8000">${esc(R.text)}</textarea>
     <div class="row" style="margin-top:8px"><button type="button" class="btn primary" data-rep="save">保存する</button><button type="button" class="btn" data-rep="cancel">やめる</button></div>
     <p class="msg err" role="status">${esc(R.msg)}</p>`;
  }
  const rec = canRecord();
  if (R.mode === 'rec') {
    return `<h2>本日の活動報告</h2>
     <p class="recnow" aria-live="off"><span class="dot" aria-hidden="true"></span>録音中 <b id="repSec">${mmss(R.sec)}</b><span class="note">（${MAX_SECONDS / 60}分で自動で止まります）</span></p>
     ${GUIDE}
     <p class="live" id="repLive" aria-live="polite">${esc(R.text) || '<span class="note">話した内容が、ここに文字で出ます。</span>'}</p>
     <button type="button" class="btn primary wide big" data-rep="stopsend">話し終えて送信する</button>
     <button type="button" class="btn wide" data-rep="stopcheck" style="margin-top:8px">止めて内容を確認する</button>`;
  }
  if (R.mode === 'review' || R.mode === 'text' || R.mode === 'sending') {
    const r = R.result; const sending = R.mode === 'sending';
    return `<h2>本日の活動報告</h2>
     ${r ? `<p class="note">録音 ${mmss(r.seconds)}${r.textOk ? '。文字にした内容を確かめて、そのまま送信できます（直さなくても送れます）。' : '。この端末では文字にできませんでした。録音はそのまま送れます。必要なら文字を書き足してください。'}</p>
       <audio controls src="${esc(R.url || '')}" class="repaudio"></audio>` : `<p class="note">文字で入力します。</p>${GUIDE}`}
     <label class="f" for="repText">内容</label>
     <textarea id="repText" rows="6" maxlength="8000" placeholder="例：昨日はスーパー2店の店頭調査をしました。本日は輸入業者への聞き取りです。">${esc(R.text)}</textarea>
     <div class="row" style="margin-top:8px"><button type="button" class="btn primary" data-rep="send"${sending ? ' disabled' : ''}>${sending ? '送信しています' : '送信する'}</button>${r ? '<button type="button" class="btn" data-rep="redo">録り直す</button>' : '<button type="button" class="btn" data-rep="cancel">やめる</button>'}</div>
     <p class="msg err" role="status">${esc(R.msg)}</p>`;
  }
  return `<h2>本日の活動報告</h2>
   <p class="note">次の3つを、続けて1回で話してください。</p>${GUIDE}
   ${rec ? '<button type="button" class="btn rec wide big" data-rep="start">話して報告する</button>' : '<p class="note">この端末では録音が使えません。文字で報告してください。</p>'}
   <div class="row" style="margin-top:8px"><button type="button" class="btn sm" data-rep="text">文字で入力する</button><button type="button" class="btn sm" data-rep="off">本日は休み</button></div>
   <p class="msg err" role="status">${esc(R.msg)}</p>`;
}
function renderReport() { const el = $('#repCard'); if (el) el.innerHTML = reportHtml(); }
function setRep(patch) { Object.assign(S.rep, patch); renderReport(); }
function resetRep(msg = '') { const u = S.rep.url; S.rep = { mode: 'idle', cap: null, result: null, text: '', sec: 0, msg, url: '' }; if (u) setTimeout(() => URL.revokeObjectURL(u), 3000); }

async function sendNow() {
  const R = S.rep; const ta = $('#repText');
  const body = (ta ? ta.value : R.text).trim();
  if (!body && !R.result?.blob?.size) { setRep({ msg: '内容を話すか書いてください。' }); return; }
  const by = R.result ? (R.result.textOk && body ? '端末の音声入力' : body ? '文字で入力' : '') : '文字で入力';
  setRep({ mode: 'sending', text: body, msg: '' });
  try {
    await api.sendReport({ body, isOff: isOffText(body), result: R.result, by });
    resetRep(); await api.load(); viewHome();
    const m = $('#repMsg'); if (m) m.textContent = '本日の活動報告を送信しました。';
  } catch (err) { setRep({ mode: R.result ? 'review' : 'text', msg: err.message }); }
}

async function onRep(e) {
  const b = e.target.closest('[data-rep]'); if (!b) return;
  const k = b.dataset.rep; const R = S.rep;
  if (k === 'start') {
    setRep({ msg: '' });
    try {
      const cap = await startCapture({
        onText: (t) => { S.rep.text = t; const el = $('#repLive'); if (el) el.textContent = t; },
        onTick: (n) => { S.rep.sec = n; const el = $('#repSec'); if (el) el.textContent = mmss(n); },
        onLimit: () => stopRec(false),
      });
      setRep({ mode: 'rec', cap, sec: 0, text: '' });
    } catch (err) { setRep({ msg: err.message }); }
    return;
  }
  if (k === 'stopsend') { await stopRec(true); return; }
  if (k === 'stopcheck') { await stopRec(false); return; }
  if (k === 'send') { await sendNow(); return; }
  if (k === 'redo') { resetRep(); renderReport(); return; }
  if (k === 'text') { setRep({ mode: 'text', result: null, text: '', msg: '' }); $('#repText')?.focus(); return; }
  if (k === 'off') { setRep({ result: null, text: '本日は休み' }); await sendNow(); return; }
  if (k === 'cancel') { resetRep(); renderReport(); return; }
  if (k === 'edit') { const d = todayReport(); setRep({ mode: 'edit', text: d?.body || '', msg: '' }); $('#repText')?.focus(); return; }
  if (k === 'save') {
    const body = $('#repText').value.trim(); const d = todayReport();
    if (!body && !d.audio_path) { setRep({ msg: '内容を書いてください。' }); return; }
    try { await api.editReport(d.id, body); resetRep(); await api.load(); viewHome(); const m = $('#repMsg'); if (m) m.textContent = '直しました。'; }
    catch (err) { setRep({ msg: '保存できませんでした：' + err.message }); }
  }
  void R;
}
async function stopRec(andSend) {
  const R = S.rep; if (R.mode !== 'rec' || !R.cap) return;
  const cap = R.cap; S.rep.cap = null;
  const result = await cap.stop();
  setRep({ mode: 'review', result, text: result.text || S.rep.text, url: URL.createObjectURL(result.blob) });
  if (andSend) await sendNow();
}

function pastReports() {
  const past = S.reports.filter((r) => r.report_date !== localToday());
  if (!past.length) return '';
  return `<section class="card"><details class="mat"><summary>これまでの活動報告（${past.length}件）</summary><ul class="plain">${past.map((r) => `<li><b>${esc(jdate(r.report_date))}</b>${r.is_off ? ' <span class="tag">休み</span>' : ''}${r.audio_path ? ' <span class="note">録音あり</span>' : ''}<br>${esc(r.body.length > 160 ? r.body.slice(0, 160) + '…' : r.body)}</li>`).join('')}</ul></details></section>`;
}

function countries() { return [...new Set(S.projects.map((p) => p.country).filter(Boolean))]; }

function viewHome() {
  setHeader();
  const ret = daysTo(S.me.return_date);
  const upcoming = S.deadlines.filter((d) => daysTo(d.due_on) >= 0);
  const next = upcoming[0];
  const cs = countries();
  const mats = S.materials.filter((m) => !m.country || cs.includes(m.country) || !cs.length);
  const back = S.subs.filter((s) => s.status === '差し戻し');
  const countryOpts = (cs.length ? cs : ['']).map((c) => `<option value="${esc(c)}">${esc(c || '（国の指定なし）')}</option>`).join('');
  const speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  const sent = !!todayReport();
  const repCard = `<section class="card rep${sent ? '' : ' pin'}" id="repCard" aria-label="本日の活動報告"></section><p class="msg ok" id="repMsg" role="status"></p>`;
  $('#main').innerHTML = `
  ${sent ? '' : repCard}
  ${back.map((s) => `<section class="card alert" role="alert"><h2>差し戻しがあります</h2><p class="note">${esc(jdate(s.created_at.slice(0, 10)))}に提出した要点（${esc(s.country || '国の指定なし')}）</p><p><b>理由：</b>${esc(s.review_note)}</p><p class="note">下の「要点を提出する」から、直した内容をもう一度提出してください。</p></section>`).join('')}

  ${sent ? repCard : ''}
  <section class="card">
   <h2>予定表</h2>
   <div class="row">
    <div class="stat"><p class="note">帰国まで</p><p class="big">${ret == null ? '—' : ret >= 0 ? `${ret}<small>日</small>` : '<small>帰国済み</small>'}</p><p class="note">${S.me.return_date ? `帰国日 ${esc(jdate(S.me.return_date))}` : '帰国日は運営が登録します'}</p></div>
    <div class="stat"><p class="note">次の締切</p><p class="big">${next ? `${daysTo(next.due_on)}<small>日</small>` : '—'}</p><p class="note">${next ? `${esc(next.title)}（${esc(jdate(next.due_on))}）` : '締切は運営が登録します'}</p></div>
   </div>
   ${upcoming.length > 1 ? `<ul class="plain">${upcoming.slice(1).map((d) => `<li>${esc(d.title)}：${esc(jdate(d.due_on))}（あと${daysTo(d.due_on)}日）</li>`).join('')}</ul>` : ''}
  </section>

  <section class="card">
   <h2>担当企業</h2>
   ${S.projects.length ? `<ul class="plain">${S.projects.map((p) => `<li><b>${esc(p.client_name)}</b>${p.product_name ? `（${esc(p.product_name)}）` : ''}<br><span class="note">${esc([p.country, p.city].filter(Boolean).join('・'))}</span></li>`).join('')}</ul>` : '<p class="note">担当企業は運営が登録します。</p>'}
  </section>

  <section class="card">
   <h2>前提知識の学習キット</h2>
   <p class="note">渡航の前に読んでください。読んだら、下の「要点を提出する」から、分かったことを話すか書いて提出します。これが最初の調査課題です。</p>
   ${mats.map((m) => `<details class="mat"><summary>${esc(m.title)}${m.source ? `<span class="note">（${esc(m.source)}）</span>` : ''}</summary>
     ${m.summary ? `<p><b>運営の要点：</b>${esc(m.summary)}</p>` : ''}
     ${m.url ? `<p><a href="${esc(m.url)}" target="_blank" rel="noopener">公式のページを開く</a></p>` : ''}
   </details>`).join('') || '<p class="note">学習キットは運営が準備しています。</p>'}
   <details class="mat"><summary>調査の記録の決まり</summary>
    <ul class="rules">
     <li>情報は「定量・事実・意見・不明・矛盾」に分けて書きます。</li>
     <li>確からしさを「A（確かめた）・B（ほぼ確か）・C（未確認）」で付けます。</li>
     <li>「思った」ことは仮説として書き、確かめるための問いを添えます。</li>
     <li>AIの回答は出典にしません。確かめられたものだけを「事実」とします。</li>
     <li>取材相手は属性で書きます（例：30代女性・会社員）。氏名・電話番号・メールアドレスは書きません。</li>
    </ul>
   </details>
  </section>

  <section class="card">
   <h2>要点を提出する</h2>
   <form id="fSub">
    ${cs.length > 1 ? `<label class="f" for="sCountry">国</label><select id="sCountry">${countryOpts}</select>` : `<input type="hidden" id="sCountry" value="${esc(cs[0] || '')}">`}
    <label class="f" for="sBody">分かったこと（話して入力するか、書いてください）</label>
    <textarea id="sBody" rows="6" maxlength="8000" placeholder="例：人口は約7000万人（ジェトロ・事実・A）。日本食の店が増えている（意見・C。確かめる問い：店の数は何年で何倍か）"></textarea>
    <div class="row" style="margin-top:8px">
     ${speech ? '<button type="button" class="btn rec" id="sMic" aria-pressed="false">話して入力する</button>' : '<span class="note">この端末では音声入力が使えません。書いて提出してください。</span>'}
     <button class="btn primary">提出する</button>
    </div>
    <p class="msg" id="sMsg" role="status"></p>
   </form>
  </section>

  ${pastReports()}
  <section class="card">
   <h2>提出したもの</h2>
   ${S.subs.length ? `<ul class="plain">${S.subs.map((s) => `<li><span class="tag ${s.status === '確認済み' ? 'ok' : s.status === '差し戻し' ? 'ng' : ''}">${esc(s.status)}</span>${esc(jdate(s.created_at.slice(0, 10)))}・${esc(s.country || '国の指定なし')}${s.masked ? '<br><span class="note">連絡先らしい文字は自動で伏せました。</span>' : ''}<br>${esc(s.body.length > 140 ? s.body.slice(0, 140) + '…' : s.body)}</li>`).join('')}</ul>` : '<p class="note">まだ提出していません。</p>'}
  </section>`;

  renderReport();
  $('#repCard').addEventListener('click', onRep);
  $('#fSub').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = $('#sBody').value.trim(); const msg = $('#sMsg');
    if (!body) { msg.textContent = '内容を話すか書いてください。'; msg.className = 'msg err'; return; }
    try { await api.submit($('#sCountry').value, body); await api.load(); viewHome(); $('#sMsg').textContent = '提出しました。運営が確認します。'; }
    catch (err) { msg.textContent = '提出できませんでした：' + err.message; msg.className = 'msg err'; }
  });
  const mic = $('#sMic');
  if (mic && speech) {
    let rec = null;
    mic.addEventListener('click', () => {
      if (rec) { rec.stop(); return; }
      rec = new speech(); rec.lang = 'ja-JP'; rec.continuous = true; rec.interimResults = false;
      const ta = $('#sBody');
      rec.onresult = (ev) => { for (let i = ev.resultIndex; i < ev.results.length; i++) if (ev.results[i].isFinal) ta.value += (ta.value && !/\s$/.test(ta.value) ? '。' : '') + ev.results[i][0].transcript; };
      rec.onend = () => { rec = null; mic.setAttribute('aria-pressed', 'false'); mic.textContent = '話して入力する'; };
      rec.onerror = (ev) => { $('#sMsg').textContent = ev.error === 'not-allowed' ? 'マイクの使用が許可されていません。端末の設定をご確認ください。' : '音声入力が止まりました。'; };
      rec.start(); mic.setAttribute('aria-pressed', 'true'); mic.textContent = '止める';
    });
  }
}

async function route() {
  const u = S.user;
  if (!u) { viewLogin(); return; }
  if (u.user_metadata?.must_change_password) { viewSetPassword(); return; }
  try { await api.load(); viewHome(); }
  catch (err) { await api.signOut(); S.user = null; viewLogin(err.message); }
}

$('#logout').addEventListener('click', async () => { S.rep.cap?.cancel(); resetRep(); await api.signOut(); S.user = null; viewLogin(); });

(async () => {
  if (!DEMO) {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm');
    // 社内ツールとログインを分ける（同じ端末でも混ざらないように、保存の名前を変える）
    S.sb = createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { storageKey: 'crossborder-student-auth', persistSession: true, detectSessionInUrl: false } });
    const { data } = await S.sb.auth.getSession();
    S.user = data.session?.user || null;
  }
  await route();
})();
