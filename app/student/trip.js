// C-4 出張申請：朝の報告（話した文字）から、出張申請書の下書きを作る部品（画面を持たない。試験しやすいように分けている）
// 仮の書式（2章の17。正式な書式が届くまで）：行き先・日付・費用の内訳と合計・目的・進む課題
// 鍵の要らない決まりで読み取る（AIは使わない）。読み取れなかった項目だけを、画面で学生に尋ねる

export const TRIP_WORDS = /(行きたい|行きます|行く予定|出張|伺いたい|伺います|訪問したい|訪問します|向かいたい|向かいます|視察したい|足を運びたい)/;
const CUR = [
  [/バーツ|THB|฿/i, 'THB'], [/円|JPY|¥/i, 'JPY'], [/ドン|VND|₫/i, 'VND'], [/ルピー|INR|₹/i, 'INR'],
  [/ドル|USD|\$/i, 'USD'], [/リンギット|MYR/i, 'MYR'], [/ペソ|PHP/i, 'PHP'], [/ルピア|IDR/i, 'IDR'],
];
const CUR_WORD = '(?:バーツ|円|ドン|ルピー|ドル|リンギット|ペソ|ルピア|THB|JPY|VND|INR|USD|MYR|PHP|IDR)';
const ITEM = '(交通費|電車代|バス代|タクシー代|移動費|航空券|飛行機代|宿泊費|ホテル代|宿代|食費|食事代|入場料|参加費|その他)';
const WD = { 日: 0, 月: 1, 火: 2, 水: 3, 木: 4, 金: 5, 土: 6 };

const toHalf = (s) => String(s || '').replace(/[０-９．，]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/，/g, ',');
const num = (s) => Number(String(s).replace(/[,\s]/g, '').replace(/万$/, '')) * (/万$/.test(s) ? 10000 : 1);
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const curOf = (s) => (CUR.find(([re]) => re.test(s)) || [null, ''])[1];

// 月日だけのときは、今日以降でいちばん近い日にする
function md(m, d, today) {
  const t = fromIso(today); let y = t.getFullYear();
  let x = new Date(y, m - 1, d);
  if (x < t) x = new Date(y + 1, m - 1, d);
  return x.getMonth() === m - 1 ? iso(x) : '';
}

export function parseDates(text, today) {
  const t = toHalf(text); const out = [];
  const add = (v) => { if (v && !out.includes(v)) out.push(v); };
  // 12月5日〜7日／12月5日から12月7日
  for (const m of t.matchAll(/(\d{1,2})月(\d{1,2})日(?:\s*(?:〜|~|から|－|-)\s*(?:(\d{1,2})月)?(\d{1,2})日)?/g)) {
    add(md(+m[1], +m[2], today));
    if (m[4]) add(md(+(m[3] || m[1]), +m[4], today));
  }
  for (const m of t.matchAll(/(?<![\d/])(\d{1,2})\/(\d{1,2})(?![\d/])/g)) add(md(+m[1], +m[2], today));
  const base = fromIso(today);
  const rel = (n) => { const d = new Date(base); d.setDate(d.getDate() + n); return iso(d); };
  if (/明後日|あさって/.test(t)) add(rel(2)); else if (/明日|あした/.test(t)) add(rel(1));
  const w = t.match(/(来週|今週)の?([日月火水木金土])曜/);
  if (w) {
    const target = WD[w[2]]; const dow = base.getDay();
    if (w[1] === '今週') add(rel((target - dow + 7) % 7));
    else { const toMon = (8 - dow) % 7 || 7; add(rel(toMon + ((target + 6) % 7))); } // 来週＝次の月曜から始まる週
  }
  return out.sort();
}

export function parseCosts(text) {
  const t = toHalf(text); const items = []; let total = null; let currency = '';
  const re = new RegExp(`${ITEM}(?:は|が|に|で|:|：)?\\s*(?:約|およそ|だいたい)?\\s*([\\d,]+(?:\\.\\d+)?万?)\\s*(${CUR_WORD})`, 'g');
  for (const m of t.matchAll(re)) { items.push({ item: m[1], amount: num(m[2]) }); currency = currency || curOf(m[3]); }
  const tot = t.match(new RegExp(`(?:費用|合計|全部で|総額|予算)(?:は|が|で|:|：)?\\s*(?:約|およそ|だいたい)?\\s*([\\d,]+(?:\\.\\d+)?万?)\\s*(${CUR_WORD})`));
  if (tot) { total = num(tot[1]); currency = currency || curOf(tot[2]); }
  if (!items.length && total == null) { // 「1500バーツくらい」だけのとき
    const any = t.match(new RegExp(`([\\d,]+(?:\\.\\d+)?万?)\\s*(${CUR_WORD})`));
    if (any) { total = num(any[1]); currency = curOf(any[2]); }
  }
  const sum = items.reduce((a, x) => a + x.amount, 0);
  return { items, total: total ?? (items.length ? sum : null), currency };
}

export function parseDestination(text) {
  const t = String(text || '');
  const a = t.match(/行き先は\s*([^、。\s]{1,30}?)(?:です|で|、|。|$)/);
  if (a) return a[1];
  const b = t.match(/([^\s、。「」]{1,30}?)(?:に|へ)(?:出張|行きたい|行きます|行く予定|伺いたい|伺います|訪問したい|訪問します|向かいたい|向かいます|視察)/);
  if (b) return b[1].replace(/^.*(?:\d日|曜日|曜|明日|明後日|あした|あさって|来週|今週|再来週|は|も|で|から|に)/, '') || b[1];
  const c = t.match(/([^\s、。「」]{2,30}?)(?:を|の)(?:訪問|視察)/);
  return c ? c[1] : '';
}

export function parsePurpose(text) {
  const t = String(text || '');
  const a = t.match(/目的は\s*([^。]{2,200})/);
  if (a) return a[1].replace(/(?:です|でした)$/, '').trim();
  const sentences = t.split(/[。\n]/).map((s) => s.trim()).filter(Boolean);
  const s = sentences.find((x) => /(会って|会い|聞き|聞く|確かめ|確認し|調べ|話を|商談|見学|視察|取材)/.test(x) && !/^(昨日|本日の予定)/.test(x));
  return (s || '').replace(/(?:です|と思います)$/, '').trim();
}

// 朝の報告の文字から、出張申請書の下書きを作る。isTrip が false なら出張の話は無い
export function draftTrip(text, today) {
  const t = String(text || '');
  const isTrip = TRIP_WORDS.test(t);
  // 出張の話が入っている文から後ろだけを見る（昨日の報告・本日の予定の日付や費用を拾わない）
  const sents = t.split(/(?<=[。\n])/);
  const i = sents.findIndex((s) => TRIP_WORDS.test(s));
  const part = i >= 0 ? sents.slice(i).join('') : t;
  // 今日より前・120日より先の日付は言い間違いとみなし、画面で尋ねる
  const lim = (() => { const x = fromIso(today); x.setDate(x.getDate() + 120); return iso(x); })();
  const dates = parseDates(part, today).filter((d) => d >= today && d <= lim);
  const c = parseCosts(part);
  const d = {
    isTrip,
    destination: parseDestination(part),
    trip_date: dates[0] || '',
    trip_date_end: dates.length > 1 ? dates[dates.length - 1] : '',
    costs: c.items, total: c.total, currency: c.currency,
    purpose: parsePurpose(part),
  };
  d.missing = missingOf(d);
  return d;
}

export function missingOf(d) {
  const m = [];
  if (!d.destination) m.push('destination');
  if (!d.trip_date) m.push('trip_date');
  if (d.total == null || !(d.total >= 0) || !d.currency) m.push('cost');
  if (!d.purpose) m.push('purpose');
  return m;
}

export const FIELD_LABEL = { destination: '行き先', trip_date: '日付', cost: '費用の見込み', purpose: '目的（誰に会うか・何を確かめるか）' };
