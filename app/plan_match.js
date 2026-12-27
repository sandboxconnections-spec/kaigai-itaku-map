// 記録がどの課題（調査計画の行）のものかを、文から推す（社内ツールの「続けて確認する」で、おすすめとして出す）
// 決めるのは人。ここは候補を1つ出すだけ。画面も通信も持たない（試験：supabase/checks/plan_match_check.mjs）
const t = (v) => String(v ?? '').trim();
const WORDS = [
  ['決まり', /規制|法律|輸入(の決|手続|には|条件|でき)|関税|届出|認証|表示|添加物|FDA|許可|出資/],
  ['展示会', /展示会|見本市|博覧会|商談会|出展/],   // 「フェア」は百貨店の催しにも使うので入れない
  ['市場', /市場(の|規模)|人口|統計|成長|伸び|輸入(は|額|量)|ジェトロ|JETRO|GDP|概況/],
  ['競合', /競合|価格|値段|バーツ|ドン(?!キ)|ルピー|[0-9０-９]円|類似|比較|ブランド|すでにいる/],
  ['売り場', /売り?場|棚|店頭|陳列|百貨店|スーパー|書店/],
  ['候補', /候補|卸|輸入業者|代理店|納め先|販路/],
  ['条件', /ロット|取り?扱い?(の|意向|条件)|仕入|支払/],
  ['使う人', /使う場面|買う理由|試食|試飲|受容|消費者|利用シーン|困って/],
];
const groups = (s) => WORDS.filter(([, re]) => re.test(s)).map(([k]) => k);
const FIELD = ['インタビュー', '店頭調査', '打ち合わせ'];
/** いちばん近い課題。言葉が1つも重ならないとき・同じ点が2つ以上あるときは null（まちがった候補を出すより、人に選んでもらう） */
export function suggestPlan(rec, items) {
  if (!rec || !items?.length) return null;
  const kind = rec.kind === '机上調査' && t(rec.respondent) ? 'インタビュー' : rec.kind; const g = groups(`${t(rec.findings)} ${t(rec.quotes)}`);
  const list = items.filter((x) => x.kind === kind || (kind === 'インタビュー' && x.kind === '打ち合わせ')).map((x) => {
    const hit = groups(x.topic).filter((k) => g.includes(k)).length;
    return { x, s: hit * 2 + (x.kind === kind ? 1 : 0) + (rec.target && rec.target === x.target ? 2 : 0), hit };
  }).filter((r) => r.hit || (rec.target && rec.target === r.x.target)).sort((a, b) => b.s - a.s);
  if (!list.length) return items.filter((x) => x.kind === kind).length === 1 && kind !== '机上調査' ? items.find((x) => x.kind === kind) : null;
  return list[1] && list[1].s === list[0].s ? null : list[0].x;
}
export const isField = (x) => FIELD.includes(x?.kind);
/** 調査の記録ではなく、その日の活動報告の文に見えるか（学生アプリで知らせるだけ。送るのは止めない） */
export function looksReport(text) {
  const s = t(text); if (!s || s.length > 220) return false;
  if (/[0-9０-９][\d,，.]*\s*(円|バーツ|ドン|ルピー|ドル|％|%|人|件|種類)/.test(s) || /「[^」]{3,}」/.test(s)) return false;
  return /^(今日|本日|明日|昨日)(は|の予定)/.test(s) && /(行い(ます|ました)|しました|します|予定です|作成|まとめ)/.test(s) || /(連絡|返信|返事)(まち|待ち)/.test(s) || /^(月|火|水|木|金|土|日)曜日?\s*[^。]*(作成|送付|確認)/.test(s);
}
