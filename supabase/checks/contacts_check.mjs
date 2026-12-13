// 連絡先の伏せ字と、写真つきの打ち合わせの確かめ：node supabase/checks/contacts_check.mjs（「NG」が1つでもあれば失敗）
// 例は v34_check.sql と同じ（画面とデータベースで同じ結果になること）
import { maskContacts, hasContact, willMask } from '../../app/contacts.js';
import { cleanMeeting, hasMeeting } from '../../app/meeting.js';
import { classify, cleanMail } from '../../app/student/records.js';
const ok = (c, m) => { console.log((c ? 'OK ' : 'NG ') + m); if (!c) process.exitCode = 1; };
const CASES = [
  ["2027-08-01までに見本を送る", "2027-08-01までに見本を送る", "日付は残す"],
  ["納品は2027.8.1から2027.12.31", "納品は2027.8.1から2027.12.31", "点の日付も残す"],
  ["期間 2027-08-01 2027-08-05", "期間 2027-08-01 2027-08-05", "日付が2つ並んでも残す"],
  ["2026-11-30 10:00 に送信", "2026-11-30 10:00 に送信", "日付と時刻"],
  ["2027-08-01 090-1234-5678", "2027-08-01 ［電話伏せ字］", "日付の隣の電話は伏せる"],
  ["090-1234-5678 2027-08-01", "［電話伏せ字］ 2027-08-01", "電話の隣の日付は残す"],
  ["電話 090-1234-5678 です", "電話 ［電話伏せ字］ です", "携帯の番号"],
  ["+66 81 234 5678", "［電話伏せ字］", "タイの番号"],
  ["(076) 292-7810 へ", "(［電話伏せ字］ へ", "かっこの番号（今までと同じ）"],
  ["0120-2012-05-12", "［電話伏せ字］", "日付に見える番号は伏せる"],
  ["2012-05-1234", "［電話伏せ字］", "日が3けた以上は日付ではない"],
  ["2027-13-45", "［電話伏せ字］", "ありえない月日は日付ではない"],
  ["taro@example.com 2027-08-01", "［メール伏せ字］ 2027-08-01", "メールは伏せる"],
  ["taro.2027-08-01@example.com", "［メール伏せ字］", "日付入りのメールも伏せる"],
  ["みそは3種類・129バーツ", "みそは3種類・129バーツ", "ふつうの文"],
];
for (const [t, want, name] of CASES) { const got = maskContacts(t); ok(got === want, `${name}：${t} → ${got}`); }
ok(!hasContact('2027-08-01までに送る') && !hasContact('2027-08-01 〜 2027-08-05'), '社内ツールの入力欄は日付で止めない');
ok(hasContact('090-1234-5678') && hasContact('2027-08-01 090-1234-5678') && hasContact('a@example.com') && hasContact('taro.2027-08-01@example.com'), '社内ツールの入力欄は電話とメールで止める');
ok(!willMask('2027-08-01に現地へ行った') && willMask('(076) 292-7810') && willMask('a@example.com') && !willMask('') && !willMask(undefined), 'ふりかえり：日付は通し、電話とメールは送る前に知らせる');
ok(/日時: 2026-11-30/.test(cleanMail('日時: 2026-11-30 10:00\n見積もりの件です。')), '取り込んだメールの日付が残る');
const m = cleanMeeting({ conditions: { price: '2027-08-01から149バーツ' }, next_step: { who: 'SBC', what: '2027-08-01までに送る（090-1234-5678）' } });
ok(m.conditions.price === '2027-08-01から149バーツ' && m.next_step.what === '2027-08-01までに送る（［伏せ字］）', '打ち合わせの条件・次の一歩：日付は残し、電話は伏せる：' + m.next_step.what);

// 写真つきの打ち合わせ（入れた条件・次の一歩・録音を捨てない）
const none = { venue_type: '', counterpart_role: '', interest: '', conditions: { price: '', label: ' ' }, next_step: { who: '', what: '', due: '' }, consent: { photo: false } };
ok(!hasMeeting(none) && !hasMeeting({}) && !hasMeeting(null), '欄が空なら「入っていない」');
ok([{ venue_type: 'スーパー' }, { interest: '高' }, { conditions: { lot: '24本' } }, { next_step: { due: '2027-08-01' } }, { consent: { photo: true } }].every(hasMeeting), 'どれか1つでも入れば「入っている」');
const k = '打ち合わせ';
ok(classify({ photoCount: 1, taskKind: k, meetingFilled: true }) === 'meeting', '写真＋欄あり → 打ち合わせ');
ok(classify({ photoCount: 1, taskKind: k, hasAudio: true }) === 'meeting', '写真＋録音 → 打ち合わせ');
ok(classify({ photoCount: 1, taskKind: k, text: 'メモ' }) === 'photo', '写真だけ（欄は空）→ 今までどおり現地の写真');
ok(classify({ photoCount: 1, taskKind: '店頭調査', meetingFilled: true }) === 'photo' && classify({ photoCount: 1, taskKind: '机上調査', meetingFilled: true }) === 'material', 'ほかの課題の写真は今までどおり');
ok(classify({ taskKind: k, meetingFilled: true }) === 'empty', '写真も文字も録音もなければ、今までどおりメモを求める');
