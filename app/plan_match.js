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
const times = (s, k) => { const re = WORDS.find(([x]) => x === k)[1]; return (s.match(new RegExp(re.source, 'g')) || []).length; };
/** いちばん近い課題。言葉が1つも重ならないとき・同じ点が2つ以上あるときは null（まちがった候補を出すより、人に選んでもらう）
 *  いくつもの話をまとめた広い課題より、その話だけの細かい課題を先に出す。細かい課題どうしが並んだら、文に多く出てくる話のほう */
export function suggestPlan(rec, items) {
  if (!rec || !items?.length) return null;
  const kind = rec.kind === '机上調査' && t(rec.respondent) ? 'インタビュー' : rec.kind; const text = `${t(rec.findings)} ${t(rec.quotes)}`; const g = groups(text);
  const list = items.filter((x) => x.kind === kind || (kind === 'インタビュー' && x.kind === '打ち合わせ')).map((x) => {
    const all = groups(x.topic); const on = all.filter((k) => g.includes(k)); const hit = on.length;
    return { x, s: (hit ? 1 + hit / all.length : 0) * 2 + (x.kind === kind ? 1 : 0) + (rec.target && rec.target === x.target ? 2 : 0), hit, n: on.reduce((a, k) => a + times(text, k), 0) };
  }).filter((r) => r.hit || (rec.target && rec.target === r.x.target)).sort((a, b) => b.s - a.s || b.n - a.n);
  if (!list.length) return items.filter((x) => x.kind === kind).length === 1 && kind !== '机上調査' ? items.find((x) => x.kind === kind) : null;
  return list[1] && list[1].s === list[0].s && list[1].n === list[0].n ? null : list[0].x;
}

// ---- 重なっている課題 ----
const topicWords = (x) => { const w = groups(t(x.topic)); if (x.kind !== '机上調査' && /条件/.test(t(x.topic)) && !w.includes('条件')) w.push('条件'); return w; };
/** 2つの課題が同じことを調べているか：種類が同じ・相手が同じ（か、どちらかが空）・調べる話が1つ以上重なる */
export function overlaps(a, b) {
  if (!a || !b || a.id === b.id && a.id || a.kind !== b.kind) return false;
  if (t(a.topic) && t(a.topic) === t(b.topic) && t(a.target) === t(b.target)) return true;
  if (t(a.target) && t(b.target) && a.target !== b.target) return false;
  const w = topicWords(b); return topicWords(a).some((k) => w.includes(k));
}
/** 重なっている課題のまとまり。[{ rows, keep, drop }]。keep・drop は最初に選んでおくもの（決めるのは人）
 *  互いに重ならない細かい課題の、両方にまたがる広い課題は、残すほうに選ばない */
export function overlapGroups(items, done = () => 0) {
  const seen = new Set(); const out = [];
  for (const x of items) {
    if (seen.has(x.id)) continue;
    const rows = [x]; seen.add(x.id);
    for (let i = 0; i < rows.length; i++) for (const y of items) if (!seen.has(y.id) && overlaps(rows[i], y)) { seen.add(y.id); rows.push(y); }
    if (rows.length < 2) continue;
    rows.sort((a, b) => items.indexOf(a) - items.indexOf(b));
    const near = (r) => rows.filter((y) => y !== r && overlaps(r, y));
    const wide = (r) => (r.kind === '机上調査' && topicWords(r).length > 2) || near(r).some((a) => near(r).some((b) => a !== b && !overlaps(a, b)));
    const order = [...rows].sort((a, b) => wide(a) - wide(b) || done(b) - done(a) || b.goal - a.goal);
    const keep = order[0]; out.push({ rows, keep: keep.id, drop: near(keep).map((r) => r.id) });
  }
  return out;
}
export const isField = (x) => FIELD.includes(x?.kind);
/** 調査の記録ではなく、その日の活動報告の文に見えるか（学生アプリで知らせるだけ。送るのは止めない） */
export function looksReport(text) {
  const s = t(text); if (!s || s.length > 220) return false;
  if (/[0-9０-９][\d,，.]*\s*(円|バーツ|ドン|ルピー|ドル|％|%|人|件|種類)/.test(s) || /「[^」]{3,}」/.test(s)) return false;
  return /^(今日|本日|明日|昨日)(は|の予定)/.test(s) && /(行い(ます|ました)|しました|します|予定です|作成|まとめ)/.test(s) || /(連絡|返信|返事)(まち|待ち)/.test(s) || /^(月|火|水|木|金|土|日)曜日?\s*[^。]*(作成|送付|確認)/.test(s);
}
