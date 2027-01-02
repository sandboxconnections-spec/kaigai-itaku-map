// 聞き取りの相手の層（受付表 No.193）：年代・性別を選んで入れ、まだ聞けていない層を数えて見せる。学生アプリと社内ツールで同じ決まり
// 目標（だれに何人）はここでは決めない。数えて見せるだけ。氏名は持たない。計算だけの部品。試験：supabase/checks/resp_layers_check.mjs
// 保存する文は今までと同じ形（「30代女性・会社員」）。報告書・営業資料の集計（report_ku.js・sales22.js）がそのまま読める
export const AGES = ['10代', '20代', '30代', '40代', '50代', '60代', '70代'];
export const ageLabel = (a) => (a === '70代' ? '70代以上' : a);
export const SEXES = ['女性', '男性'];
export const CORE = ['20代', '30代', '40代', '50代', '60代'];   // 「まだ0人」を知らせる年代
export const MIN_N = 3;   // これより少ないうちは、まだ知らせない
const t = (v) => String(v ?? '').trim();
/** 「30代女性・会社員」→ { age, sex, job }。形がちがう文は、全部 job に入れる */
export function parseResp(s) { const m = t(s).normalize('NFKC').match(/^(\d0代)?(?:以上)?\s*(女性|男性)?\s*[・,、]?\s*([\s\S]*)$/); const age = AGES.includes(m[1]) ? m[1] : ''; return m[1] && !age ? { age: '', sex: '', job: t(s) } : { age, sex: m[2] || '', job: t(m[3]) }; }
export const joinResp = ({ age = '', sex = '', job = '' }) => [`${age}${sex}`, t(job)].filter(Boolean).join('・').slice(0, 80);
/** この課題の相手は、年代・性別で分けて数える人か（輸入業者・バイヤーなどは、仕事で書く） */
export const isPerson = (task) => !task || (task.kind === 'インタビュー' && !/小売|輸入|卸|バイヤー|業者|商社|企業|専門家/.test(task.target || ''));
/** 数える。list は相手の属性の文の並び */
export function layers(list) {
  const age = Object.fromEntries(AGES.map((a) => [a, 0])), sex = Object.fromEntries(SEXES.map((s) => [s, 0])); let n = 0;
  for (const s of list) { const r = parseResp(s); if (!r.age && !r.sex) continue; n += 1; if (r.age) age[r.age] += 1; if (r.sex) sex[r.sex] += 1; }
  const some = (o) => Object.values(o).some(Boolean);
  return { n, age, sex, lack: n < MIN_N ? [] : [...(some(age) ? CORE.filter((a) => !age[a]) : []), ...(some(sex) ? SEXES.filter((s) => !sex[s]) : [])] };
}
/** 「20代 3・30代 1／女性 3・男性 1」 */
export const layerText = (l) => [AGES.filter((a) => l.age[a]).map((a) => `${ageLabel(a)} ${l.age[a]}`).join('・'), SEXES.filter((s) => l.sex[s]).map((s) => `${s} ${l.sex[s]}`).join('・')].filter(Boolean).join('／');
