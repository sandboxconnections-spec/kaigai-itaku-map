// 二段階認証の決まりと言葉の確かめ：node supabase/checks/mfa_check.mjs（「NG」が1つでもあれば失敗）
import { appLink, cleanCode, codeOk, errText, gateOf, keyText, missing, nudge, qrSrc, unfinished, verified } from '../../app/mfa_rules.js';
const ok = (c, m) => console.log((c ? 'OK ' : 'NG ') + m);
ok(codeOk('123 456') && codeOk('１２３４５６') && cleanCode('１２３ ４５６') === '123456' && !codeOk('12345') && !codeOk('12345a') && !codeOk('1234567'), '6桁：空白・全角は直す。5桁・7桁・文字は通さない');
ok(gateOf({ member: false }) === 'none' && gateOf(null) === 'none' && gateOf({ member: true, ok: true, registered: true }) === 'none', '入口：メンバーでない人・もう見られる人には出さない');
ok(gateOf({ member: true, ok: false, registered: true }) === 'code' && gateOf({ member: true, ok: false, registered: false, required: true }) === 'setup', '入口：登録した人は6桁、必須で未登録の人は登録');
ok(nudge({ member: true, role: 'admin', registered: false }) && !nudge({ member: true, role: 'admin', registered: true }) && !nudge({ member: true, role: 'partner', registered: false }) && !nudge({ member: false }), 'ホームのお願いは、未登録の運営だけ（協力会社には出さない）');
const f = [{ id: 1, factor_type: 'totp', status: 'verified' }, { id: 2, factor_type: 'totp', status: 'unverified' }, { id: 3, factor_type: 'phone', status: 'unverified' }];
ok(unfinished(f).map((x) => x.id).join() === '2' && verified(f).map((x) => x.id).join() === '1' && !unfinished(null).length, '途中でやめた登録だけを片づける');
const svg = '<svg fill="#000"><path d="M0 0"/></svg>'; ok(decodeURIComponent(qrSrc('data:image/svg+xml;utf-8,' + svg).split(',')[1]) === svg && !qrSrc('data:image/svg+xml;utf-8,' + svg).includes('#') && qrSrc('https://example.invalid/x.png') === '', 'QR：# で切れない・外の絵は出さない');
ok(appLink('otpauth://totp/a?secret=x') !== '' && appLink('javascript:alert(1)') === '', '認証アプリを開くリンクだけを通す'); ok(keyText('ABCDEFGHIJ') === 'ABCD EFGH IJ', 'キーは4文字ずつ');
ok(/番号が違う/.test(errText({ code: 'mfa_verification_failed' })) && /番号が違う/.test(errText({ message: 'Invalid TOTP code entered' })) && /少し待って/.test(errText({ status: 429 })) && /つながりません/.test(errText({ message: 'Failed to fetch' })) && /切れました/.test(errText({ code: 'session_not_found' })) && !/undefined/.test(errText(null)), 'だめなときの言葉');
ok(missing({ code: 'PGRST202' }) && !missing({ code: '42501' }) && !missing(null), 'v55 が無い本番では、何も出さない');
