// 事業の5本柱（2026-12-31）：メニューのまとまり・ホームのカード・1社ごとの進み。計算だけの部品（試験：supabase/checks/business_check.mjs）
// 事業を足す・並べ替えるときは BIZ だけを直す（メニューの順・ホームのカードの順・1社ごとの進みの列が、これに合う）
//   tabs：その事業の画面。menu：左のメニューの名前。short：スマホの下のメニューの名前（4字まで）
export const BIZ = [
  { k: 'survey', name: '調査', short: '調査', tabs: ['projects', 'students'], get: '売れるかどうかを現地で確かめる' },
  { k: 'fair', name: '展示会', short: '展示会', tabs: ['fairs', 'importers'], get: '現地の買い手と商談する' },
  { k: 'ec', name: 'EC', short: 'EC', tabs: ['ec'], get: '海外の売り場で売り続ける' },
  { k: 'intel', name: 'インテリジェンス', short: '情勢', tabs: ['intel', 'world', 'news'], get: '海外の変化に備える（参加企業は無料）' },
  { k: 'pub', name: '自治体・補助金', short: '公募', tabs: ['map', 'subs', 'inbox'], get: '国と自治体の仕事を受ける・補助金で企業の負担を軽くする' },
];
export const GROUPS = { home: ['home'], ...Object.fromEntries(BIZ.map((b) => [b.k, b.tabs])), more: ['companies', 'price', 'members'] };

/** 1社の、4つの事業の進み。ok＝済み・on＝進行中・next＝次に提案できる・off＝まだ早い
 * f：stages（その会社の調査の段階）・fair（目標の展示会を決めたか）・ec（EC に載せている商品の数）・intel（契約の状態） */
export function progress(f) {
  const st = f.stages || []; const done = st.includes('納品完了'), run = st.some((s) => s === '契約' || /^STEP/.test(s));
  const o = { survey: run ? 'on' : done ? 'ok' : 'off' };
  o.fair = f.fair ? 'on' : done || run ? 'next' : 'off';                       // 出展は2年目。目標の展示会は1年目の契約のときに決める（2027-01-01 社長決定）
  o.ec = f.ec > 0 ? 'on' : done ? 'next' : 'off';                              // 調査で売れる見込みが分かってから
  o.intel = f.intel === '契約中' || f.intel === '準備中' ? 'on' : done || run ? 'next' : 'off';   // 参加企業は無料（2027-01-01 決定）
  return o;
}
export const MARK = { ok: '済み', on: '進行中', next: '提案できる', off: 'まだ' };
/** 並べ方：進んでいる事業が多い会社 → 提案できることが多い会社 → 名前。調査が動いていない見込み客・失注は出さない */
export function rowsOf(list) {
  return list.map((x) => ({ ...x, p: progress(x) })).filter((x) => Object.values(x.p).some((v) => v === 'on' || v === 'ok'))
    .sort((a, b) => { const n = (x, v) => Object.values(x.p).filter((y) => y === v).length; return n(b, 'on') - n(a, 'on') || n(b, 'next') - n(a, 'next') || a.name.localeCompare(b.name, 'ja'); });
}
export const nextCount = (rows, k) => rows.filter((x) => x.p[k] === 'next').length;
/** ホームのカードの文。d に無いもの（読めなかった・見られない）は、数を出さない */
export function cardLines(k, d) {
  const n = (v, unit, text) => (v == null ? '' : `${text} ${v}${unit}`);
  if (k === 'survey') return [n(d.run, '社', '進行中'), d.unchecked ? `記録の確認待ち ${d.unchecked}件` : ''];
  if (k === 'fair') return [n(d.fairOn, '社', '出展を準備中'), d.fairDays != null ? `申込の締切まで ${d.fairDays}日` : d.fairNext ? `提案できる ${d.fairNext}社` : ''];
  if (k === 'ec') return [n(d.ecOn, '商品', '準備中'), d.ecLoss ? `1個売りだと送料で赤字 ${d.ecLoss}商品` : d.ecCheck ? `確かめる出品項目 ${d.ecCheck}` : ''];
  if (k === 'intel') return [n(d.intelOn, '社', '契約中'), d.intelLate ? `期限を過ぎた納品 ${d.intelLate}件` : d.intelDays != null ? `次の納品まで ${d.intelDays}日` : d.intelNext ? `提案できる ${d.intelNext}社` : ''];
  return [n(d.soon, '件', '30日以内の締切'), d.inbox ? `新着候補 ${d.inbox}件` : ''];
}
/** 赤で出すもの（遅れている・赤字） */
export const isWarn = (k, d) => (k === 'intel' && d.intelLate > 0) || (k === 'ec' && d.ecLoss > 0);
