// 使う人が迷わないための決まり：1社ごとの「次にやること」と、ホームの「今日やること」の並べ方。計算だけの部品（試験：supabase/checks/next_step_check.mjs）

/**
 * その調査で、次にやること。先に効くものから順に返す（画面は1つ目をボタンで出し、残りはたたむ）
 * 考え方：計画が無ければ何も始まらない → 現地の調査が進まなければ成果が出ない → 届いた記録を使える形にする → 期限切れ → 決めておくこと
 * f：stage・internal・type（型があるか。欄が無いときは null）・plan（課題の数）・dup（重なりの組）・field0・unchecked・noItem・asLate・lateTasks・goal（目標があるか。欄が無いときは null）・dlv（納品前の確認が残っているか）・intake（受け入れシートで足りないもの。欄が無いときは null）
 */
export function nextSteps(f) {
  const out = []; const add = (key, text, btn) => out.push({ key, text, btn });
  const run = /^STEP[1-5]$/.test(f.stage); const n = run ? +f.stage[4] : 0;
  const lack = () => { if (f.intake?.length) add('intake', `始める前に、企業の${f.intake.join('・')}を決める`, '受け入れシートを書く'); };
  if (f.stage === '契約') { lack(); add('start', '契約がすんだ。日程を入れて STEP1 を始める', '日程を入れる'); return out; }
  if (!run) return out;
  if (n <= 2) lack();
  if (n === 5 && f.dlv) add('dlv', '納品の前に、そろっているかを確かめる', '納品前の確認');
  if (n >= 2 && n <= 4 && !f.plan) add('plan', '調査計画がまだ無い', '計画を立てる');
  if (n <= 2 && f.type === false) add('type', '調査の目的を選んでいない', '目的を選ぶ');
  if (f.internal && f.dup) add('dup', `同じことを調べる課題が ${f.dup}組 重なっている`, '重なりをまとめる');
  if (f.field0) add('field0', '現地の調査（店頭・聞き取り）がまだ0件', f.internal ? '学生に頼む' : '計画を見る');
  if (f.unchecked) add('unchecked', `学生の記録 ${f.unchecked}件が確認待ち`, '確認する');
  if (f.noItem) add('noitem', `課題が付いていない記録・写真が ${f.noItem}件`, '課題を付ける');
  if (f.internal && f.asLate) add('aslate', `学生に出した課題 ${f.asLate}件が期限切れ`, '課題を見る');
  if (f.lateTasks) add('late', `確認事項 ${f.lateTasks}件が期限切れ`, '確認事項を開く');
  if (n >= 2 && n <= 4 && f.goal === false) add('goal', '成果の目標（いくつなら進むか）を決めていない', '目標を決める');
  return out;
}

// ホームの並べ方：[まとまり, 順, 押すと何をするか]。0＝優先して確認する（人の安全・期限切れ・待っている人がいる）／1＝今日対応する／2＝時間のあるとき
export const GROUP_NAME = ['優先して確認する', '今日対応する', '時間のあるとき'];
const RULE = {
  gap: [0, 0, '安否を確かめる'], trip: [0, 1, '申請を見る'], aslate: [0, 2, '課題を見る'], late: [0, 3, '確認事項を見る'], mlate: [0, 3.5, '企業を見る'], road: [0, 3.7, '予定を見る'], members: [0, 4, '承認する'],
  msoon: [1, -1, '議題を確かめる'], after: [1, 6.5, 'その後を聞く'], news: [1, 8.7, '新聞を開く'], world: [1, 8.6, 'ニュースを確かめる'], found: [1, 7.5, '確かめる'], mfa: [1, 9, '登録する'], field0: [1, 0, '学生に頼む'], unchecked: [1, 1, '確認する'], alert: [1, 1.5, '記録を見直す'], noitem: [1, 2, '課題を付ける'], back: [1, 3, '再提出の依頼を確認する'], unrep: [1, 4, '報告を見る'], expense: [1, 4.5, '立替を確かめる'], expdue: [1, 8.5, '支払いを見る'], latestu: [1, 5, '学生を見る'], dlv: [1, 6, '納品前の確認へ'], pace: [1, 7, '成果を見る'], quiet: [1, 8, '企業を見る'], low: [1, 9, '在庫を見る'],
  noplan: [2, 0, '企業を見る'], notype: [2, 1, '企業を見る'], nogoal: [2, 2, '目標を決める'], nofinal: [2, 2.5, '日を決める'], norec: [2, 2.7, '成果を入れる'], rgap: [2, 3, '報告書を見る'], inbox: [2, 4, '候補を見る'], eccheck: [2, 5, '出品項目を見る'], eclines: [2, 6, '商品を見る'],
};
/** items：{k, n, …}。まとまりごとに分けて返す。決まりに無いものは「今日対応する」の最後（見落とさないため） */
export function rankItems(items) {
  const rows = items.map((x, i) => { const [g, o, act] = RULE[x.k] || [1, 90 + i, '開く']; return { ...x, g, o, act }; }).sort((a, b) => a.g - b.g || a.o - b.o);
  return GROUP_NAME.map((name, g) => ({ name, rows: rows.filter((x) => x.g === g) })).filter((x) => x.rows.length);
}
/** 「A社、B社、C社」→「A社・B社 ほか1社」 */
export const shortNames = (title) => { const a = String(title || '').split('、').filter(Boolean); return a.length ? `${a.slice(0, 2).join('・')}${a.length > 2 ? ` ほか${a.length - 2}社` : ''}` : ''; };

// 担当ごとに見る（岡本さんの「担当ごとの年間の役割」v5・2026-12-31）。運営だけの切り替えで、見られる範囲（権限）は変えない
// 学生担当は大学担当を兼ねる。2つの担当にまたがる仕事は、両方に出す
export const ROLES = [['all', 'すべて'], ['lead', '全体統括'], ['stu', '学生'], ['co', '企業'], ['ec', 'EC']];
export const roleName = (r) => (r === 'lead' ? '全体統括' : `${(ROLES.find(([k]) => k === r) || ROLES[0])[1]}担当`);
const WHO = {
  gap: 'lead stu co ec',   // 学生の安否は、どの担当を選んでも出す
  unrep: 'stu', trip: 'stu', latestu: 'stu',
  aslate: 'stu co', field0: 'stu co', unchecked: 'stu co', alert: 'stu co', noitem: 'stu co', back: 'stu co', rgap: 'stu co', dlv: 'stu co',   // 調査の伴走・提出物の確認・まとめの確認は、学生担当と企業担当の2人で見る
  after: 'co', road: 'co', mlate: 'co', msoon: 'co', nofinal: 'co', nogoal: 'co', pace: 'co', notype: 'co', late: 'co', quiet: 'co', noplan: 'co',
  low: 'ec', eccheck: 'ec', eclines: 'ec',
  expense: 'lead stu', expdue: 'lead',
  members: 'lead', inbox: 'lead', news: 'lead co', world: 'lead co', found: 'lead co', norec: 'lead co', mfa: 'lead stu co ec',   // 自分の登録なので、どの担当でも出す
};
export const knownKind = (k) => k in WHO;
/** その担当の仕事だけにする。決まりに無いものは、どの担当にも出す（見落とさないため） */
export const forRole = (items, role) => (role === 'all' ? items : items.filter((x) => !knownKind(x.k) || WHO[x.k].split(' ').includes(role)));
export const roleOk = (r) => (ROLES.some(([k]) => k === r) ? r : 'all');
