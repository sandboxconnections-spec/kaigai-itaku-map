// 小売店・バイヤーとの「打ち合わせ」の記録（v33・受付表 No.251）。社内ツールと学生アプリの両方から読む
// 相手の氏名は持たない（役職だけ）。条件・次の一歩・同意は決めた項目だけ（データベースでも同じ決まり）
import { maskContacts } from './contacts.js';

export const VENUES = ['スーパー', '百貨店', '専門店', 'コンビニ', 'EC', '卸・商社', '飲食店', 'その他'];
export const INTEREST = ['高', '中', '低'];
export const INTEREST_HINT = { 高: '前向き（見本・見積もりがほしい）', 中: '条件しだい', 低: '今は見送り' };
export const COND = [['price', '価格'], ['label', 'ラベル・表示'], ['lot', 'ロット・量'], ['promo', '販促・売場']];
export const NEXT = [['who', 'だれが'], ['what', '何を'], ['due', 'いつまで']];
export const CONSENT = [['recording', '録音してよい'], ['photo', '写真を撮ってよい'], ['in_store_photo', '店の中を撮ってよい'], ['store_name', '店名を資料に出してよい']];

const clip = (v, n) => maskContacts(v ?? '', { mail: '［伏せ字］', phone: '［伏せ字］' }).trim().slice(0, n);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// 画面から集めた値を、保存する列の形にする（決めた項目だけ・長さを切る・連絡先を伏せる）
export function cleanMeeting(m = {}) {
  const conditions = {}; for (const [k] of COND) { const v = clip(m.conditions?.[k], 200); if (v) conditions[k] = v; }
  const next_step = {}; for (const [k] of NEXT) { const v = k === 'due' ? (DATE.test(String(m.next_step?.due || '')) ? m.next_step.due : '') : clip(m.next_step?.[k], k === 'who' ? 40 : 200); if (v) next_step[k] = v; }
  const consent = {}; for (const [k] of CONSENT) if (typeof m.consent?.[k] === 'boolean') consent[k] = m.consent[k];
  return {
    venue_type: VENUES.includes(m.venue_type) ? m.venue_type : '',
    counterpart_role: clip(m.counterpart_role, 60),
    interest: INTEREST.includes(m.interest) ? m.interest : '',
    conditions, next_step, consent,
  };
}

// 打ち合わせの欄に何か入っているか（写真を付けたときに、入れた条件や次の一歩を捨てないため）
export function hasMeeting(m) {
  const c = cleanMeeting(m || {});
  return !!(c.venue_type || c.counterpart_role || c.interest || Object.keys(c.conditions).length || Object.keys(c.next_step).length || Object.values(c.consent).some(Boolean));
}

// 一覧に出す1行（例：「スーパー・仕入れの担当／取り扱い 高／次：SBC が見本を送る（8/1）」）
export function meetingSummary(r) {
  if (!r) return '';
  const head = [r.venue_type, r.counterpart_role].filter(Boolean).join('・');
  const ns = r.next_step || {};
  const next = ns.what ? `次：${ns.who ? ns.who + ' が' : ''}${ns.what}${ns.due ? `（${Number(ns.due.slice(5, 7))}/${Number(ns.due.slice(8, 10))}）` : ''}` : '';
  return [head, r.interest ? `取り扱い ${r.interest}` : '', next].filter(Boolean).join('／');
}

// 書いた条件の数（報告書の「取り扱う条件」が埋まっているかを見るため）
export const condCount = (r) => COND.filter(([k]) => String(r?.conditions?.[k] || '').trim()).length;
