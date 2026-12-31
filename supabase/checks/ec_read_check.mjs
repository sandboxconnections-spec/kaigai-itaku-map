// EC の資料から入れる（v52）の試験（画面の外の決まり）：node supabase/checks/ec_read_check.mjs
import { deflateRawSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
globalThis.document = { querySelector: () => null }; globalThis.window = {};
const { decodeText, stripTimes, docxText, kindOf, textOf } = await import('../../app/ec_files.js');
const { matchProduct, matRows, checkValue, FIELDS } = await import('../../app/ec_read.js');
const { FILL_KEYS, ALI_KEYS, factsOf, fillCount } = await import('../../app/ec.js');
let ng = 0; const eq = (n, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) ng++; console.log(ok ? 'OK' : 'NG', n, ok ? '' : `${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); };
// 小さな docx を作る（圧縮あり・なし）
const docx = (xml, method) => {
  const name = Buffer.from('word/document.xml'), raw = Buffer.from(xml), body = method ? deflateRawSync(raw) : raw;
  const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(method, 8); l.writeUInt16LE(name.length, 26);
  const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(method, 10); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(name.length, 28);
  const cdAt = 30 + name.length + body.length, e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(1, 10); e.writeUInt32LE(cdAt, 16);
  return new Uint8Array(Buffer.concat([l, name, body, c, name, e]));
};
const X = '<w:document><w:body><w:p><w:r><w:t>聞き手：何個から作れますか</w:t></w:r></w:p><w:p><w:r><w:t>作り手：20個</w:t></w:r><w:r><w:t xml:space="preserve">から &amp; 相談</w:t></w:r></w:p><w:del><w:r><w:t>消した文</w:t></w:r></w:del></w:body></w:document>';
for (const m of [8, 0]) eq(`Word から本文（圧縮${m}）`, await docxText(docx(X, m)), '聞き手：何個から作れますか\n作り手：20個から & 相談');
eq('Word でないもの', await docxText(new Uint8Array(100)).catch((e) => e.message), 'Word のファイルとして読めない');
eq('字幕から時刻を外す', stripTimes('WEBVTT\n\n1\n00:00:01.000 --> 00:00:03.000\n<v 話し手1>一個ずつ削る</v>\n\n2\n00:00:03.000 --> 00:00:05.000\n一日30個'), '一個ずつ削る\n一日30個');
eq('Shift_JIS も読む', decodeText(new Uint8Array([0x96, 0xd8])), '木');
eq('txt', await textOf(new TextEncoder().encode(' 木のさじ '), 'a.txt', 'text'), '木のさじ');
eq('種類の見分け', [['a.HEIC', ''], ['b.pdf', ''], ['c.docx', ''], ['d.vtt', ''], ['e', 'image/png']].map(([n, t]) => kindOf(n, t).kind), ['image', 'pdf', 'docx', 'text', 'image']);
eq('録音・Excel は、どうすればよいかを返す', [/文字起こしにして/.test(kindOf('a.m4a').ng), /PDF にして/.test(kindOf('a.xlsx').ng), !!kindOf('a.exe').ng], [true, true, true]);
const P = [{ id: 'a', name_ja: 'ヒバのまな板（見本）' }, { id: 'b', name_ja: '椀' }];
eq('同じ商品を見つける', [matchProduct('ヒバのまな板', P), matchProduct('椀', P), matchProduct('漆の椀セット', P), matchProduct('', P)], ['a', 'b', '', '']);
eq('素材を行に分ける', matRows('本体：ヒバ／仕上げ：みつろう、麻ひも'), [{ part: '本体', material: 'ヒバ' }, { part: '仕上げ', material: 'みつろう' }, { part: '', material: '麻ひも' }]);
eq('掛け率・幅のある金額は保存させない', ['6掛け', '8,000〜9,000円', '720円'].map((v) => !!checkValue('wholesale', v)), [true, true, false]);
eq('入り数は数字だけ', ['20個入り', '20', '10〜20'].map((v) => !!checkValue('units_per_case', v)), [false, false, true]);
// 画面・関数・DB の項目がそろっているか
const h = readFileSync(new URL('../functions/ocr-extract/handler.ts', import.meta.url), 'utf8'), r = readFileSync(new URL('../functions/ocr-extract/ecread.ts', import.meta.url), 'utf8'), q = readFileSync(new URL('../v52_ec_read.sql', import.meta.url), 'utf8');
const list = (s, n) => [...s.match(new RegExp(`${n} = \\[([^\\]]+)\\]`))[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
eq('読み取る項目が画面と同じ', [...list(r, 'READ_KEYS')].sort(), FIELDS.map(([k]) => k).sort());
eq('Lazada・Shopee の項目が関数と同じ', list(h, 'EC_FILL_KEYS'), FILL_KEYS.map(([k]) => k));
eq('アリババの項目が関数と同じ', list(h, 'EC_ALI_KEYS'), ALI_KEYS.map(([k]) => k));
eq('DB がアリババの項目を受け取る', ALI_KEYS.filter(([k]) => !q.includes(`'${k}'`)), []);
eq('確認済みの数え方は売り場ごと', [fillCount(ALI_KEYS.map(([key]) => ({ key, state: '確認済み' })), 'alibaba').ready, fillCount(FILL_KEYS.map(([key]) => ({ key, state: '確認済み' })), 'alibaba').ready], [true, false]);
// 了解が無いと、作り手の名前・作り方・特徴の文は文言づくりに渡らない。仕入れ値はどんなときも渡らない
const f = factsOf({ id: 'x', name_ja: 'さじ', description: '工房の秘伝', retail_price: 1200, wholesale_price: 720, usage: '食卓で' }, { lines: { who: { ja: '見本工房' }, how: { ja: '小刀' }, where: { ja: '石川' } }, size_text: '6cm', care: '水洗い' }, { name: '見本工房' }, null);
eq('了解なしで渡るもの', [f.maker, f.lines.who.ja, f.lines.how.ja, f.lines.where.ja, f.size_text, f.care, f.usage], ['', '', '', '石川', '6cm', '水洗い', '食卓で']);
eq('仕入れ値・特徴の文は渡らない', /720|秘伝|見本工房|小刀/.test(JSON.stringify(f)), false);
console.log(ng ? `NG ${ng}` : 'すべてOK'); process.exit(ng ? 1 : 0);
