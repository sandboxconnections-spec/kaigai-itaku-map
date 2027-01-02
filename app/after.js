// 納品のあと（受付表 No.159・237）：3か月たったら「その後を聞く」を知らせる／翌年も続けた企業の割合。計算と文だけの部品
// 知らせるだけで、企業には何も送らない（文は人がコピーして送る）。試験：supabase/checks/after_check.mjs
import { groupByCompany } from './company_pick.js';
export const MONTHS = 3, LIMIT = 12;   // 3か月たったら出し、1年を過ぎたら出さない（古い年度の企業を並べないため）
const empty = (v) => v == null || v === '';
/** n か月後の日。月末をこえるときは月末（11/30 の3か月後は 2/28） */
export function addMonths(iso, n) { const [y, m, d] = iso.split('-').map(Number); const k = y * 12 + m - 1 + n; const Y = Math.floor(k / 12), M = k % 12; const last = new Date(Date.UTC(Y, M + 1, 0)).getUTCDate(); return `${Y}-${String(M + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`; }
/** 納品した日：STEP5 の報告日 → 終了日。入っていなければ ''（日が分からないものは知らせない） */
export const deliveredOn = (steps) => { const s = (steps || []).find((x) => x.step === 5) || {}; return s.report_date || s.end_date || ''; };
/** その後（展開・商談・取引・メモ）が、どれか1つでも入っているか */
export const hasAfter = (p) => !empty(p.outcome_next) || !empty(p.outcome_meetings) || !empty(p.outcome_samples) || !empty(p.outcome_quotes) || !empty(p.outcome_deals) || !empty(p.outcome_trade_man) || !empty(p.outcome_note);
/** その後を聞く時期か。{ on（納品した日）, due（3か月後） } か null */
export function afterDue(p, steps, today) {
  if (p.stage !== '納品完了' || hasAfter(p)) return null; const on = deliveredOn(steps); if (!on) return null;
  const due = addMonths(on, MONTHS); return today >= due && today <= addMonths(on, LIMIT) ? { on, due } : null;
}
/** 企業に聞く文（コピーして使う）。宛名・名乗りは送る人が足す */
export const afterAsk = (p) => `${p.fiscal_year ? `${p.fiscal_year}年度の` : ''}${p.country || '海外'}での調査${p.product_name ? `（${p.product_name}）` : ''}では、大変お世話になりました。
報告書をお渡ししてから3か月ほどたちましたので、その後のご様子をお聞かせいただけますでしょうか。次の4つのうち、分かる範囲で結構です。

1. サンプルの送付や展示会への出展など、動き出したことはありますか。
2. 現地の企業との商談は、何件ありましたか。
3. お取引は始まりましたか。差し支えなければ、おおよその金額もお教えください。
4. 次に調べたいこと、困っていることはありますか（別の国・商品でもかまいません）。

まだ動きが無い場合も、その理由を伺えますと、次のご提案に生かせます。`;
/** 「成果をまとめて入れる」から聞く文。何年前の調査でも使うので、納品からの月数は書かない。聞くものは、入れる欄と同じにする */
export const resultAsk = (p) => `${p.fiscal_year ? `${p.fiscal_year}年度の` : ''}${p.country || '海外'}での調査${p.product_name ? `（${p.product_name}）` : ''}では、大変お世話になりました。
その後のご様子を、分かる範囲でお聞かせいただけますでしょうか。次のご提案と、支援の実績の整理に使わせていただきます。

1. 現地の企業との商談は、何件ありましたか（無かった場合は「なし」で結構です）。
2. 見本を送った件数、見積もりを出した件数、成約した件数を、それぞれお教えください。
3. お取引が始まっている場合は、差し支えなければ、おおよその金額をお教えください。
4. 自治体への提案書などに、支援の実績として書いてもよいでしょうか。「社名も書いてよい」「数字だけなら書いてよい」「書かないでほしい」のどれかをお選びください。
5. 次に調べたいこと、困っていることがありましたら、お書きください。

分からないところは、空のままで結構です。`;
/** 年度ごとの継続：その年度に調査をした企業のうち、次の年度も調査をした企業。新しい年度が先。fy は今の年度 */
export function repeatRates(projects, companies, fy, ran) {
  const gs = groupByCompany(projects.filter((p) => p.fiscal_year && ran(p)), companies).map((g) => ({ name: g.name, years: new Set(g.surveys.map((p) => +p.fiscal_year)) }));
  const ys = [...new Set(gs.flatMap((g) => [...g.years]))].filter((y) => y < fy).sort((a, b) => b - a);
  return ys.map((y) => { const base = gs.filter((g) => g.years.has(y)), kept = base.filter((g) => g.years.has(y + 1)); return { y, base: base.length, kept: kept.length, rate: kept.length / base.length, names: kept.map((g) => g.name), open: y + 1 === fy }; });
}
