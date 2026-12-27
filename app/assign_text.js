// 学生に出す課題の下書き（件数・ひとこと）。計算と文だけの部品（試験：supabase/checks/assign_text_check.mjs）
// ここで作るのは下書き。人が読んで直してから出す。企業名・学生名・連絡先は入れない（ひとことは学生のアプリに出る）
import { NO_PROMISE, asksTrade } from './mkt_types.js';
import { overlaps } from './plan_match.js';

const TEXT = {
  店頭調査: ['件', 'お店に行き、同じ分野の商品の値札を、価格が読めるように撮ってください。商品名・価格・お店の名前も入れます。お店の了解を取り、人の顔は写さないでください。'],
  インタビュー: ['人', '先に商品の説明をせず、ふだんどうしているかから聞いてください。相手の言葉は、言ったとおりに書きます。名前や連絡先は書かないでください。'],
  打ち合わせ: ['件', '取り扱うときの条件・足りないもの・次に何をするかを分けて書いてください。相手の名前や連絡先は書かないでください。'],
  机上調査: ['件', '数字か決まりの中身と、出どころ（ページのリンクか、資料の名前と年）・調べた日を書いてください。AI の答えだけでは出どころになりません。'],
};
export const unitOf = (kind) => (TEXT[kind] || TEXT.机上調査)[0];
/** 1人に頼む件数の案：残りを人数で割る。1回に頼むのは5件まで。残りが無くても1件 */
export const askCount = (left, people = 1) => Math.min(5, Math.max(1, Math.ceil(Math.max(0, left) / Math.max(1, people))));
export function noteFor(item, n) {
  const [unit, body] = TEXT[item?.kind] || TEXT.机上調査;
  const head = unit === '人' ? `今回は、1人あたり${n}人に聞いてください。` : `今回は、1人あたり${n}${unit}です。`;
  return `${head}${body}${asksTrade(item) ? NO_PROMISE.replace(/つなぐ$/, 'つないでください。') : ''}`;
}
export const titleOf = (item) => `${item.kind}：${String(item.topic || '').replace(/^【報告書：.*?】/, '')}`.slice(0, 200);
/** 報告書の項目から出すとき、もう計画にある似た課題（ほかの項目に使っていないもの）。計画の行を増やさないため */
export const likeItem = (it, plan) => plan.find((x) => x.report_item_id === it.id) || plan.find((x) => !x.report_item_id && overlaps(x, { kind: it.task_kind, target: it.task_target || '', topic: `${it.name} ${it.hint || ''}` })) || null;
