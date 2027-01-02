// 二段階認証（v55・受付表 No.217）の決まりと言葉。画面も通信も持たない。試験：supabase/checks/mfa_check.mjs
// 番号は、スマホの認証アプリに出る6桁。止めるのはデータベース（my_role）で、画面は番号を入れる所へ案内するだけ
export const ISSUER = 'まるごと海外事業部社内ツール';
export const cleanCode = (v) => String(v ?? '').normalize('NFKC').replace(/\s/g, '');
export const codeOk = (v) => /^\d{6}$/.test(cleanCode(v));
/** 途中でやめた登録（次に登録するときに片づける） */
export const unfinished = (all) => (all || []).filter((f) => f.factor_type === 'totp' && f.status !== 'verified');
export const verified = (all) => (all || []).filter((f) => f.factor_type === 'totp' && f.status === 'verified');
/** my_mfa() の返事 → 何を出すか：none（何も出さない）・code（6桁を入れる）・setup（先に登録する） */
export const gateOf = (st) => (!st?.member || st.ok ? 'none' : st.registered ? 'code' : 'setup');
/** ホームの「登録してください」：運営で、まだ登録していない人にだけ。協力会社には、説明が済むまで出さない */
export const nudge = (st) => !!st?.member && st.role === 'admin' && !st.registered;
/** QR の絵：部品は SVG をそのまま返すので、中の # で切れないように直す */
export function qrSrc(v) { const s = String(v || ''), at = s.indexOf(','); return /^data:image\/svg\+xml/.test(s) && s.slice(at + 1).trimStart().startsWith('<') ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s.slice(at + 1))}` : /^data:image\//.test(s) ? s : ''; }
/** スマホの中だけで登録するときに、認証アプリを開くリンク */
export const appLink = (uri) => (/^otpauth:\/\/totp\//.test(uri || '') ? uri : '');
export const keyText = (k) => String(k || '').replace(/(.{4})(?=.)/g, '$1 ');
export const LOST = 'スマホをなくしたときは、運営（中村）に連絡してください。ほかの運営の人が登録を外すと、もう一度登録できます。';
export function errText(e) {
  const c = e?.code || '', m = String(e?.message || '');
  if (e?.status === 429 || c === 'over_request_rate_limit') return '続けて操作したため、いったん止まっています。少し待ってから、もう一度お試しください。';
  if (['mfa_verification_failed', 'mfa_challenge_expired', 'mfa_verification_rejected'].includes(c) || /invalid totp/i.test(m)) return '番号が違うか、時間が過ぎています。認証アプリに今表示されている番号を入力してください。スマホの時刻が合っているかも確認してください。';
  if (/mfa_totp_(enroll|verify)_not_enabled/.test(c)) return '二段階認証を使えない設定になっています。運営（中村）に連絡してください。';
  if (e?.name === 'AuthSessionMissingError' || ['session_not_found', 'bad_jwt', 'no_authorization'].includes(c)) return 'ログインが切れました。ログインし直してください。';
  if (/fetch|network|load failed/i.test(m)) return 'インターネットにつながりませんでした。電波を確認して、もう一度お試しください。';
  return 'できませんでした。少し待ってから、もう一度お試しください。';
}
/** データベースにまだ v55 が無い（関数が無い）ときの返事か */
export const missing = (e) => ['PGRST202', '42883'].includes(e?.code);
