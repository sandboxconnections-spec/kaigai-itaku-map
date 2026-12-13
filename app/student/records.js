import { cleanMeeting } from '../meeting.js';
import { maskContacts } from '../contacts.js';
export { maskContacts }; // 連絡先らしい文字を伏せる（データベースでも同じことをする。ここは画面に出す前の分）
// C-7「記録する」の振り分けと下ごしらえ（画面を持たない部品。試験しやすいように分けている）
// 学生に種類を選ばせない：写真・録音・文字・貼り付け・リンクを、ここで判定して入る先を決める

const AI_LINK = /(chatgpt\.com|chat\.openai\.com|claude\.ai|gemini\.google\.com|g\.co\/gemini|copilot\.microsoft\.com|perplexity\.ai)\/\S*/i;
const AI_TURN = /^\s*(あなた|自分|You said|You|ChatGPT said|ChatGPT|Gemini|Claude|Copilot|Perplexity)\s*[:：]?\s*$/im;
const MAIL_HEAD = /^\s*(From|To|Cc|Subject|Date|Sent|差出人|宛先|送信者|件名|送信日時|日時|CC)\s*[:：]/im;
const MAIL_GREET = /(お世話になって(おり|い)ます|ご連絡ありがとうございます|Dear\s+\S+|Thank you for your (email|message)|Kind regards|Best regards|Sincerely)/i;
const URL_ONLY = /^\s*(https?:\/\/\S+\s*)+$/i;

// 種類の判定。戻り値：photo（現地の写真）／material（資料・見本の写真）／interview（聞き取り）／meeting（打ち合わせ）／mail（やり取り）／ai（AIとの会話）／link（リンク）／memo（メモ）
// 打ち合わせの課題に取り組んでいるときの録音・メモは「打ち合わせ」にする。写真だけなら現地の写真
// 写真を付けても、打ち合わせの欄（meetingFilled）か録音があれば「打ち合わせ」にして、写真はその記録に付ける（入れた条件・次の一歩・録音を捨てない）
// 机上調査の課題に取り組んでいるときの写真は、資料のスクリーンショットや見本の商品なので「資料・見本」にする（現地の写真にしない）
export function classify({ text = '', hasAudio = false, photoCount = 0, taskKind = '', meetingFilled = false }) {
  if (photoCount > 0 && taskKind === '打ち合わせ' && (meetingFilled || hasAudio)) return 'meeting';
  if (photoCount > 0) return taskKind === '机上調査' ? 'material' : 'photo';
  if (hasAudio) return taskKind === '打ち合わせ' ? 'meeting' : 'interview';
  const t = text.trim();
  if (!t) return 'empty';
  if (AI_LINK.test(t) || AI_TURN.test(t)) return 'ai';
  if (MAIL_HEAD.test(t) || (MAIL_GREET.test(t) && /\n/.test(t))) return 'mail';
  if (URL_ONLY.test(t)) return 'link';
  return taskKind === '打ち合わせ' ? 'meeting' : 'memo';
}

export const LABEL = { photo: '現地の写真', material: '資料・見本（机上調査の写真）', interview: '聞き取り（録音つき）', meeting: '打ち合わせ（小売店・バイヤー）', mail: 'メール（やり取り）', ai: 'AIとの会話の記録', link: 'リンク', memo: 'メモ' };

// 取り込んだメールから、相手の名前・連絡先・署名を落とす
// - 差出人・宛先・CC の行は消す（名前とアドレスが入るため）。件名と日付は残す
// - 宛名の行（「山田様」など）は［宛名］にする
// - 署名の区切り（-- や ――、=== など）より後は消す。電話・FAX・住所・URL の行も消す
export function cleanMail(text) {
  const out = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.replace(/\s+$/, '');
    if (/^\s*(--\s*|[-―─=_*~]{3,}.*)$/.test(line)) break; // 署名の区切り
    if (/^\s*(From|To|Cc|Bcc|Sent|差出人|宛先|送信者|CC|BCC)\s*[:：]/i.test(line)) continue;
    if (/(TEL|Tel|tel|FAX|Fax|fax|Mobile|携帯|電話|E-?mail|e-?mail|〒|https?:\/\/|www\.)/.test(line) && line.length < 120) continue;
    if (/^\s*[^。、\n]{1,40}(様|さま|さん|殿)[、,]?\s*$/.test(line)) { out.push('［宛名］'); continue; }
    if (/^\s*(Dear|Hi|Hello)\s+[^,\n]{1,40},?\s*$/i.test(line)) { out.push('［宛名］'); continue; }
    out.push(line);
  }
  return maskContacts(out.join('\n').replace(/\n{3,}/g, '\n\n').trim());
}

// 資料・見本の写真の記録に付ける印（学生と運営の一覧で、写真の記録だと分かるように）
export const MATERIAL_MARK = '【資料・見本の写真】';

export const AI_NOTE = '【AIとの会話の記録】AIの回答は出典にしません。確かめられたものだけを「事実」とし、ほかは「不明」として扱います。';

// 振り分けた結果を、保存する行の形にする（写真は別。ocr-extract の結果から作る）
export function toResearchRecord(kind, { text = '', transcript = '', respondent = '', taskKind = '', meeting = null }) {
  const t = text.trim();
  if (kind === 'meeting') return { kind: '打ち合わせ', respondent: '', quotes: maskContacts(transcript.trim()), findings: maskContacts(t), ...cleanMeeting(meeting || {}) };
  if (kind === 'interview') return { kind: 'インタビュー', respondent, quotes: transcript.trim(), findings: t };
  if (kind === 'mail') return { kind: 'やり取り', respondent, findings: cleanMail(t) };
  if (kind === 'ai') return { kind: '机上調査', respondent: '', findings: `${AI_NOTE}\n${maskContacts(t)}` };
  if (kind === 'link') return { kind: '机上調査', respondent: '', findings: t };
  if (kind === 'material') return { kind: '机上調査', respondent: '', findings: `${MATERIAL_MARK}${t ? `\n${maskContacts(t)}` : ''}` };
  const k = ['机上調査', '店頭調査', 'インタビュー'].includes(taskKind) ? taskKind : '机上調査';
  return { kind: k, respondent, findings: maskContacts(t) };
}

// 写真を長辺1600px・品質70のJPEGにする（このとき撮影場所などの埋め込み情報も落ちる）
export async function shrinkPhoto(file, max = 1600, quality = 0.7) {
  const bmp = await createImageBitmap(file).catch(() => null);
  let w, h, draw;
  if (bmp) { w = bmp.width; h = bmp.height; draw = (ctx, cw, ch) => ctx.drawImage(bmp, 0, 0, cw, ch); }
  else {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
    w = img.naturalWidth; h = img.naturalHeight; draw = (ctx, cw, ch) => ctx.drawImage(img, 0, 0, cw, ch);
  }
  const s = Math.min(1, max / Math.max(w, h));
  const cw = Math.round(w * s), ch = Math.round(h * s);
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  draw(c.getContext('2d'), cw, ch);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', quality));
  const b64 = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
  return { blob, b64, width: cw, height: ch };
}

// 位置（記録した時点だけ。同意したときだけ呼ぶ）
export function currentPosition(timeout = 8000) {
  return new Promise((resolve) => {
    if (!navigator.geolocation) { resolve(null); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy_m: Math.round(p.coords.accuracy || 0) }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout, maximumAge: 60000 },
    );
  });
}
