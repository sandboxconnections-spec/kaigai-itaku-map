import { draftTrip, parseDates, missingOf } from '../../app/student/trip.js';
const today = '2026-11-30'; // 月曜
const cases = [
  ['全部そろう', '昨日はスーパー2店の店頭調査をしました。本日は机上調査です。12月5日から7日にチェンマイに出張したいです。交通費は1500バーツ、宿泊費は2400バーツの見込みです。目的は輸入業者の購買担当に会って取扱条件を確かめることです。'],
  ['費用が無い', '本日は聞き取りです。来週の水曜日にアユタヤへ行きたいです。現地の市場で日本の調味料の売場を確かめたいです。'],
  ['音声入力ふう（句点なし）', '昨日は休みでした 明日パタヤに行きたいです 費用は全部で800バーツくらい 目的はホテルの購買担当に話を聞くことです'],
  ['出張の話なし', '昨日は店頭調査で1200バーツの商品を見つけました。本日は机上調査です。'],
  ['日付が過去だけ', '11月3日にバンコクへ行きたいです。交通費は100バーツ。目的は展示会の見学です。'],
];
for (const [k, t] of cases) {
  const d = draftTrip(t, today);
  console.log(`[${k}] 出張=${d.isTrip} 行き先=${d.destination || '—'} 日付=${d.trip_date || '—'}${d.trip_date_end ? '〜' + d.trip_date_end : ''} 費用=${d.costs.map((c) => c.item + c.amount).join('+') || '—'} 合計=${d.total ?? '—'}${d.currency} 目的=${d.purpose || '—'} 尋ねる=${d.missing.join(',') || 'なし'}`);
}
console.log('今週金曜:', parseDates('今週の金曜日', today), '来週月曜:', parseDates('来週の月曜', today), '12/24:', parseDates('12/24に', today), '1月10日:', parseDates('1月10日', today));
