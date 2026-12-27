// 情報の質（v39）：学生が取った記録が、そのまま報告書・営業資料に使える形かを確かめる
// 社内ツール（記録の一覧・成果）と学生アプリ（記録する）が同じ決まりを読む。画面も通信も持たない
// 点数で学生を評価するためのものではない。「あと何を足せば使えるか」を、その場で伝えるために使う
const t = (v) => String(v ?? '').trim();
const both = (r) => `${t(r.findings)}\n${t(r.quotes)}`;
// 中身だけを見る：AIの回答の注意書き（その行）・頭の【題】・リンクは、書いた中身に数えない
const body = (v) => t(v).replace(/【AIとの会話の記録】[^\n]*/g, '').replace(/^\s*【[^】]*】/gm, '').replace(/https?:\/\/[^\s、。）)]+/g, '');
const long = (v, n = 10) => body(v).replace(/\s/g, '').length >= n;
// 結論がまだの書き方。数字がある記録の「在庫は未確認」のような正直な断りは、減点しない（決まりの中身だけの記録で見る）
const OPEN = /未確認|(確認|確か|調べ)[^。\n]{0,6}(必要がある|必要があ[りる]|予定)|まだ分から|結論は(まだ|出てい)/;
const DATE = /[0-9０-９]{4}\s*[年/.-](\s*[0-9０-９]{1,2}\s*[月/.-]?)?(\s*[0-9０-９]{1,2}\s*日?)?|[0-9０-９]{1,2}\s*月(\s*[0-9０-９]{1,2}\s*日)?|[0-9０-９]{1,2}\s*日(?!間)|[0-9０-９]{1,2}\/[0-9０-９]{1,2}/g;
const WHY = /((?<![分わ])から(?!だ[をがにのは])|ので|ため(?![しす])|理由|なぜなら|れば|たら(?!し|な)|なら(?![ぶべびんずな])|\bbecause\b|\bsince\b|\bif\b)/i;   // 「分からない」「ためし」「ならぶ」は理由に数えない
const SOURCE = /https?:\/\/|出典|出所|出どころ|ジェトロ|JETRO|統計|白書|公式|(サイト|ページ|記事|資料|論文|報告書)(を確認|で確認|によると|より)|省[のが、）)]|局[のが、）)]|FDA/i;
const NUM = /[0-9０-９]/;

const FOUND = { id: 'found', label: '分かったこと', how: '「だれが・何を・どうした」を1文で書く', test: (r) => long(r.findings) };
export const NEED = {
  インタビュー: [
    { id: 'who', label: '相手の属性', how: '年代・性別・仕事を書く（例：30代女性・会社員）。氏名は書かない', test: (r) => long(r.respondent, 3) },
    FOUND,
    { id: 'word', label: '相手の言葉', how: '相手が言ったとおりの言葉を「」に入れて1つ書く。録音でもよい', test: (r) => long(r.quotes, 5) || /「[^」]{3,}」/.test(t(r.findings)) },
    { id: 'why', label: '理由か条件', how: '「なぜですか」「どうなら買いますか」を1回足して、答えを書く', test: (r) => WHY.test(both(r)) },
  ],
  打ち合わせ: [
    { id: 'who', label: '売り場と役職', how: '売り場の種類と、相手の役職を入れる', test: (r) => !!t(r.venue_type) && !!t(r.counterpart_role) },
    { id: 'interest', label: '取り扱いたい度合い', how: '高・中・低を選ぶ', test: (r) => !!t(r.interest) },
    { id: 'cond', label: '条件', how: '価格・ラベル・量・販促のうち、聞けたものを1つは入れる', test: (r) => Object.values(r.conditions || {}).some((x) => t(x)) },
    { id: 'next', label: '次の一歩', how: 'だれが何をするかを入れる', test: (r) => !!t(r.next_step?.what) },
    FOUND,
  ],
  店頭調査: [
    { id: 'place', label: 'お店の名前', how: 'お店の名前を入れる', test: (r) => !!t(r.place) || !!t(r.store) || /(店|スーパー|モール|マーケット|デパート|市場で)/.test(t(r.findings)) },
    { id: 'price', label: '価格', how: '値札の価格を入れる（通貨も）', test: (r) => (r.price != null && r.price !== '') || /[0-9０-９][\d,，.]*\s*(円|バーツ|ドン|ルピー|ドル|THB|VND|INR|USD)/i.test(both(r)) },
    FOUND,
  ],
  机上調査: [
    { id: 'source', label: '出どころ', how: 'ページのリンクか、資料の名前と年を書く。AI の答えだけでは出どころにならない', test: (r) => SOURCE.test(both(r).replace(/【AIとの会話の記録】[^\n]*/g, '')) },
    { id: 'num', label: '数字か決まりの中身', how: '数字と単位、または決まりの中身を書く（調べた日付だけでは足りない）', test: (r) => NUM.test(body(r.findings).replace(DATE, '')) || (/(必要|禁止|許可|登録|義務|不要)/.test(body(r.findings)) && !OPEN.test(body(r.findings))) },
    FOUND,
  ],
  やり取り: [FOUND],
};
// 値札の写真（field_observations）
export const NEED_OBS = [
  { id: 'name', label: '商品名', how: '商品名が読めるように撮る', test: (o) => !!t(o.product_name) },
  { id: 'price', label: '価格', how: '価格が読めるように撮る', test: (o) => o.price != null && o.price !== '' },
  { id: 'place', label: 'お店の名前', how: 'お店の名前を入れる', test: (o) => !!t(o.store) },
];
const run = (need, r) => {
  const items = need.map((x) => ({ id: x.id, label: x.label, how: x.how, ok: !!x.test(r) }));
  const lack = items.filter((x) => !x.ok);
  return { items, lack, usable: !lack.length, state: !lack.length ? 'ok' : lack.length === 1 ? 'near' : 'ng' };
};
// 机上調査の課題のまま、人から聞いたことを書いた記録は、聞き取りとして見る（出どころは聞いた相手）
const needOf = (r) => (r?.kind === '机上調査' && t(r.respondent) ? NEED.インタビュー : NEED[r?.kind] || [FOUND]);
export const quality = (r) => run(needOf(r), r || {});
export const qualityObs = (o) => run(NEED_OBS, o || {});
export const STATE_TEXT = { ok: 'そのまま使える', near: 'あと1つ', ng: '足りない' };
// 差し戻しの理由の下書き（人が直してから送る）
export const backNote = (q) => (q.lack.length ? `次を足してください。\n${q.lack.map((x) => `・${x.label}：${x.how}`).join('\n')}` : '');
// まとめ：使える割合と、いちばん多い不足
export function summary(records, obs = []) {
  const qs = [...records.map((r) => quality(r)), ...obs.map((o) => qualityObs(o))];
  const m = new Map(); for (const q of qs) for (const x of q.lack) m.set(x.label, (m.get(x.label) || 0) + 1);
  const lack = [...m.entries()].sort((a, b) => b[1] - a[1]).map(([label, n]) => ({ label, n }));
  const ok = qs.filter((q) => q.usable).length;
  return { n: qs.length, ok, rate: qs.length ? ok / qs.length : null, lack };
}
