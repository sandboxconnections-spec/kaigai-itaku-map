import { classify, cleanMail, toResearchRecord } from '../../app/student/records.js';
const mail = `差出人: 山田 太郎 <yamada@example.co.jp>
宛先: student@example.com
件名: 見積もりの件
日時: 2026/11/30

ABC商事 山田様

お世話になっております。
ご質問の件、最小ロットは500箱、価格はFOBで1箱12ドルです。
必要な書類は原産地証明と成分表です。

--
ABC商事 輸入部 山田
TEL 03-1234-5678 / mobile +66 81 234 5678
yamada@example.co.jp`;
const ai = `あなた:
タイのみその市場規模は？
ChatGPT:
約20億円と言われています（出典不明）。`;
const cases = [
  ['写真', classify({ photoCount: 2, text: 'メモ' })],
  ['写真（店頭調査の課題中）', classify({ photoCount: 1, taskKind: '店頭調査' })],
  ['写真（机上調査の課題中）', classify({ photoCount: 1, taskKind: '机上調査' })],
  ['写真＋メモ（机上調査）', classify({ photoCount: 2, text: 'ジェトロの資料', taskKind: '机上調査' })],
  ['録音', classify({ hasAudio: true })],
  ['メール', classify({ text: mail })],
  ['AI（会話の貼り付け）', classify({ text: ai })],
  ['AI（共有リンク）', classify({ text: 'https://chatgpt.com/share/abc-123' })],
  ['リンク', classify({ text: 'https://www.jetro.go.jp/world/asia/th/' })],
  ['メモ', classify({ text: 'スーパーで日本のみそは3種類だけだった。' })],
  ['英語のメール', classify({ text: 'Dear Mr. Tanaka,\n\nThank you for your email. MOQ is 500 cartons.\n\nBest regards,\nSomchai' })],
];
for (const [k, v] of cases) console.log(k.padEnd(14), '→', v);
const cleaned = cleanMail(mail);
console.log('---- 取り込んだメール ----\n' + cleaned);
console.log('---- 相手の連絡先が残っているか ----', /@|\d{2,4}-\d{3,4}-\d{3,4}|\+66|山田|yamada/.test(cleaned) ? '残っている（NG）' : '残っていない');
console.log('メモ（店頭調査の課題中）→', toResearchRecord('memo', { text: '売場の写真なし', taskKind: '店頭調査' }).kind);
const mat = toResearchRecord('material', { text: '見本の商品。担当 x@y.jp' });
console.log('資料・見本の写真 →', mat.kind, '/', JSON.stringify(mat.findings));
console.log('資料・見本の写真（文字なし） →', JSON.stringify(toResearchRecord('material', {}).findings));
console.log('AI →', toResearchRecord('ai', { text: ai }).findings.split('\n')[0]);
