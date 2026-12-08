// 概況ブリーフの画面の部品の試験（ブラウザなし）
import { joinBlocks, renderBody, plainText, cleanUrl, briefTitle } from '../../app/brief.js';
const blocks = [
  { text: '## 市場と需要\n- 食品：日本食は伸びている', cites: [1] },
  { text: '\n- 家電：日本ブランドが強い。\n- 化粧品：中間層で伸びている', cites: [2] },   // 1つの出典が2行にまたがる
  { text: '\n- 自動車：（出典なしの行）', cites: [] },
  { text: '\n- 輸入は増える見込み（推測）', cites: [] },
  { text: '\n## まだ確かめること\n- 表示の決まりの最新版', cites: [] },
];
console.log('1 行ごとの番号:\n' + joinBlocks(blocks));
const h = renderBody({ blocks });
console.log('2 家電の行に [2]:', /家電[^<]*<sup class="bfref"><a href="#bf-src-2">\[2\]/.test(h));
console.log('3 化粧品の行にも [2]:', /化粧品[^<]*<sup class="bfref"><a href="#bf-src-2">\[2\]/.test(h));
console.log('4 「出典なし」は自動車の行だけ:', (h.match(/bfnocite/g) || []).length, /自動車[^<]*<span class="bfnocite">/.test(h));
console.log('5 行末の改行の前に番号:', JSON.stringify(joinBlocks([{ text: 'A。\n', cites: [3] }, { text: '- B', cites: [] }])));
console.log('6 「- 」だけの行には付けない:', JSON.stringify(joinBlocks([{ text: 'A。\n- ', cites: [4] }, { text: 'B', cites: [] }])));
console.log('7 URL:', cleanUrl('https://apps.fas.usda.gov/x?fileName=T&gsessionid=abc'));
console.log('8 題（対象なし）:', briefTitle({ topic_kind: '国の概況', country: 'タイ', subject: '' }));
console.log('8b 題（対象あり）:', briefTitle({ topic_kind: '業界・商品', country: 'タイ', subject: '家電' }));
console.log('8c 題（国も対象もなし）:', briefTitle({ topic_kind: '国の概況', country: '', subject: '' }));
const pt = plainText({ topic_kind: '国の概況', country: 'タイ', subject: '', created_at: '2026-12-08', body: { blocks, sources: [{ n: 2, url: 'https://apps.fas.usda.gov/x?fileName=T&gsessionid=abc', title: 'USDA' }] } });
console.log('9 コピーの1行目:', pt.split('\n')[0]); console.log('9b コピーの出典:', pt.split('\n').pop());
