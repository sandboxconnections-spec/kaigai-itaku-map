// 二段階認証の画面（v55・受付表 No.217）：ログインのあとに6桁を入れる所・「ログインの設定」・メンバーの画面が使う通信
// 決まりと言葉は mfa_rules.js。デモでは通信せず、数字6桁なら何でも進む
import { esc } from './worldmap.js';
import { ISSUER, LOST, appLink, cleanCode, codeOk, errText, gateOf, keyText, missing, nudge, qrSrc, unfinished, verified } from './mfa_rules.js';

const $ = (s, r = document) => r.querySelector(s);
const DEMO = { member: true, role: new URLSearchParams(location.search).get('demo') === 'partner' ? 'partner' : 'admin', registered: false, required: false, ok: true, rules: { admin: false, partner: false }, list: ['demo-admin2@example.invalid'] };
const F = { adding: null };

const api = {
  /** 自分の今。v55 の前の本番では何もしない */
  async mine(ctx) { if (ctx.demo) return { ...DEMO }; const { data, error } = await ctx.sb.rpc('my_mfa'); if (error) { if (missing(error)) return { member: false }; throw error; } return data || { member: false }; },
  async factors(ctx) { const { data, error } = await ctx.sb.auth.mfa.listFactors(); if (error) throw error; return data.all || []; },
  async check(ctx, code, id) {
    if (ctx.demo) { DEMO.ok = true; return; }
    // ふつうは1つ。2つの画面で同時に登録した人だけ2つになるので、どれかの番号で合えば通す
    const ids = id ? [id] : verified(await api.factors(ctx)).map((f) => f.id); let last = { code: 'session_not_found' };
    for (const factorId of ids) { const { error } = await ctx.sb.auth.mfa.challengeAndVerify({ factorId, code }); if (!error) return; last = error; }
    throw last;
  },
  async start(ctx) {
    if (ctx.demo) return { id: 'demo', qr: '', key: 'ABCDEFGHIJKLMNOP', uri: '' };
    for (const f of unfinished(await api.factors(ctx))) await ctx.sb.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await ctx.sb.auth.mfa.enroll({ factorType: 'totp', issuer: ISSUER }); if (error) throw error;
    return { id: data.id, qr: qrSrc(data.totp.qr_code), key: data.totp.secret, uri: appLink(data.totp.uri) };
  },
  async cancel(ctx, id) { if (!ctx.demo) await ctx.sb.auth.mfa.unenroll({ factorId: id }).catch(() => {}); },
  async off(ctx, code) {
    await api.check(ctx, code); if (ctx.demo) { DEMO.registered = false; return; }
    for (const f of await api.factors(ctx)) { const { error } = await ctx.sb.auth.mfa.unenroll({ factorId: f.id }); if (error) throw error; }
    await ctx.sb.auth.refreshSession();   // 今のログインの段階を読み直す
  },
};
export const mine = (ctx) => api.mine(ctx);
/** ホームに「二段階認証を登録する」を出すか。読めないときは出さない */
export const wantNudge = async (ctx) => { try { return nudge(await api.mine(ctx)); } catch { return false; } };

// 6桁の欄。6つ入ったら、押さなくても確かめる。やり直しのときは欄を空にする
const codeForm = (label) => `<form class="mfcode"><label class="f" for="mfCode">認証アプリに表示されている6桁の番号</label><div class="row"><input id="mfCode" inputmode="numeric" autocomplete="one-time-code" maxlength="12" placeholder="123456" required><button class="btn primary">${label}</button></div><p class="note" role="status" data-mfmsg></p></form>`;
function wireCode(root, run) {
  const f = $('.mfcode', root), i = $('input', f), b = $('button', f), msg = $('[data-mfmsg]', f); let busy = false;
  const go = async () => {
    if (busy) return; if (!codeOk(i.value)) { msg.textContent = '6桁の番号を入力してください。'; i.focus(); return; }
    busy = true; b.disabled = true; msg.textContent = '確認中…';
    try { await run(cleanCode(i.value)); } catch (e) { if (!f.isConnected) return; msg.textContent = errText(e); i.value = ''; i.focus(); } finally { busy = false; b.disabled = false; }
  };
  f.addEventListener('submit', (e) => { e.preventDefault(); go(); }); i.addEventListener('input', () => { if (codeOk(i.value)) go(); }); i.focus();
}
// 登録の3つの手順。スマホだけの人は QR を読めないので、アプリを開くボタンとキーを先に出す
const PHONE = window.matchMedia('(pointer:coarse)');
function stepsHtml(a, demo) {
  const key = `<p class="mfkey"><span>${esc(keyText(a.key))}</span> <button type="button" class="btn sm" data-mfcopy>キーをコピー</button></p>`;
  const qr = `<li><b>QRコードを読み取る</b>${a.qr ? `<img class="mfqr" src="${esc(a.qr)}" alt="認証アプリで読み取るQRコード" width="190" height="190">` : `<p class="mfqr no">${demo ? 'デモ版では QRコードは表示されません' : 'QRコードを表示できませんでした。下のキーを使ってください'}</p>`}<small>iPhone は、カメラで読み取ると「パスワード」アプリが開きます。Android は、Google Authenticator などの「＋」から読み取ります。</small></li>`;
  const open = `<li><b>このスマホの認証アプリに入れる</b>${a.uri ? `<p><a class="btn primary" href="${esc(a.uri)}">認証アプリを開く</a></p>` : ''}<small>開かないときは、認証アプリの「キーを入力」に、下のキーを貼り付けます。</small>${key}</li>`;
  return `<ol class="mfsteps">${PHONE.matches ? open : qr}<li><b>表示された6桁を入力する</b>${codeForm('確認して登録する')}</li></ol>
    <details class="mfalt"><summary>${PHONE.matches ? 'ほかの画面のスマホで登録する（QRコード）' : 'QRコードを読み取れないとき'}</summary>${PHONE.matches ? `<ol class="mfsteps">${qr}</ol>` : `<p class="note">認証アプリの「キーを入力」に、このキーを入れます。種類は「時間ベース」です。</p>${key}`}</details>`;
}
/** 登録を始める。root に手順を出し、登録できたら done() */
async function setup(ctx, root, done, cancel) {
  root.innerHTML = '<p class="note">準備中…</p>';
  try { F.adding = await api.start(ctx); } catch (e) { root.innerHTML = `<p class="note ng" role="alert">${esc(errText(e))}</p><p><button type="button" class="btn" data-mfretry>もう一度</button></p>`; $('[data-mfretry]', root).onclick = () => setup(ctx, root, done, cancel); return; }
  const a = F.adding; root.innerHTML = stepsHtml(a, ctx.demo) + (cancel ? '<p><button type="button" class="btn ghost" data-mfcancel>やめる</button></p>' : '');
  root.querySelectorAll('[data-mfcopy]').forEach((b) => { b.onclick = async () => { try { await navigator.clipboard.writeText(a.key); b.textContent = 'コピーした'; } catch { b.textContent = '長押しでコピーしてください'; } }; });
  if (cancel) $('[data-mfcancel]', root).onclick = async () => { F.adding = null; await api.cancel(ctx, a.id); cancel(); };
  wireCode(root, async (code) => { await api.check(ctx, code, a.id); if (ctx.demo) { DEMO.registered = true; } F.adding = null; await done(); });
}
/** 入口の画面：6桁を入れる前の人・登録が必須でまだの人に出す。出したら true */
export function paintGate(ctx, st, { msg, box, done }) {
  const g = gateOf(st); if (g === 'none') return false; box.hidden = false;
  msg.textContent = g === 'code' ? 'もう一息です。認証アプリに表示されている6桁の番号を入力してください。' : 'このツールを使うには、二段階認証の登録が必要です。次の手順で登録してください。1〜2分で終わります。';
  if (g === 'setup') { const d = document.createElement('div'); d.className = 'gateReq'; box.replaceChildren(d); setup(ctx, d, done, null); return true; }
  box.innerHTML = `<div class="gateReq">${codeForm('確認する')}<p class="note">${LOST}</p></div>`; wireCode(box, async (code) => { await api.check(ctx, code); await done(); }); return true;
}
/** 「ログインの設定」：パスワードと二段階認証。だれでも自分の分だけ */
export async function openMine(ctx, { password, changed } = {}) {
  let d = $('#dMine');
  if (!d) { d = document.createElement('dialog'); d.id = 'dMine'; d.setAttribute('aria-label', 'ログインの設定'); document.body.appendChild(d); d.addEventListener('close', () => { const a = F.adding; F.adding = null; if (a) api.cancel(ctx, a.id); }); }
  const head = `<div class="dhead"><h2>ログインの設定</h2><button type="button" class="btn" data-mfx aria-label="閉じる">×</button></div><p class="note">${esc(ctx.email())}</p>`;
  const frame = (body, say = '') => { d.innerHTML = `${head}<section class="mfsec"><h3>二段階認証 <span data-mfst></span></h3>${say ? `<p class="mfsay" role="status">${esc(say)}</p>` : ''}<div data-mfbody>${body}</div></section>${password ? '<section class="mfsec"><h3>パスワード</h3><p><button type="button" class="btn" data-mfpw>パスワードを変更する</button></p></section>' : ''}`; $('[data-mfx]', d).onclick = () => d.close(); if (password) $('[data-mfpw]', d).onclick = () => { d.close(); password(); }; return $('[data-mfbody]', d); };
  const tag = (on) => { $('[data-mfst]', d).innerHTML = on ? '<span class="tag ok">登録済み</span>' : '<span class="tag">未登録</span>'; };
  const paint = async (say = '') => {
    let st; frame('<p class="note">読み込み中…</p>', say); try { st = await api.mine(ctx); } catch (e) { frame(`<p class="note ng">${esc(errText(e))}</p>`); return; }
    if (!st.member) { frame('<p class="note">まだ使えません。準備ができると、ここから登録できます。</p>'); return; }
    if (!st.registered) {
      const b = frame('<p>パスワードのあとに、スマホに表示される6桁の番号を入力します。パスワードが人に知られても、あなたのスマホが無ければ入れません。</p><p><button type="button" class="btn primary" data-mfon>登録する</button></p>', say); tag(false);
      $('[data-mfon]', b).onclick = () => setup(ctx, b, async () => { await paint('登録しました。次のログインから、パスワードのあとに6桁の番号を入力します。'); changed?.(); }, () => paint()); return;
    }
    const b = frame(`<p>次のログインから、6桁の番号を入力します。ログインしたままの端末では、毎回は聞かれません。</p><p class="note">スマホを替えるときは、前のスマホが使えるうちに、いったん外してから登録し直してください。${LOST}</p>${st.required ? '<p class="note">このツールでは登録が必須です。外すと、もう一度登録するまで使えません。</p>' : ''}<p><button type="button" class="btn ghost" data-mfoff>登録を外す</button></p>`, say); tag(true);
    $('[data-mfoff]', b).onclick = () => { b.innerHTML = `<p>外すには、今の番号を入力してください。</p>${codeForm('登録を外す')}<p><button type="button" class="btn ghost" data-mfkeep>外さない</button></p>`; $('[data-mfkeep]', b).onclick = () => paint(); wireCode(b, async (code) => { await api.off(ctx, code); await paint('登録を外しました。'); changed?.(st.required); }); };
  };
  if (!d.open) d.showModal(); await paint();
}

/* ---------- メンバーの画面（運営だけ） ---------- */
/** { rules, registered:Set, me } か null（v55 の前・読めないとき） */
export async function status(ctx) {
  if (ctx.demo) return { rules: { ...DEMO.rules }, registered: new Set([...DEMO.list, ...(DEMO.registered ? ['demo-admin@example.invalid'] : [])]), me: DEMO.registered };
  const [s, m] = await Promise.all([ctx.sb.rpc('mfa_status'), api.mine(ctx)]); if (s.error) { if (missing(s.error)) return null; throw s.error; } return { rules: s.data.rules, registered: new Set(s.data.registered), me: !!m.registered };
}
export async function setRule(ctx, role, on) { if (ctx.demo) { DEMO.rules[role] = on; return; } const { error } = await ctx.sb.rpc('set_mfa_rule', { p_role: role, p_required: on }); if (error) throw error; }
export async function reset(ctx, email) { if (ctx.demo) { DEMO.list = DEMO.list.filter((x) => x !== email); return; } const { error } = await ctx.sb.rpc('reset_member_mfa', { p_email: email }); if (error) throw error; }
