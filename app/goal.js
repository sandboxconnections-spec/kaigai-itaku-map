// 成果の目標（v39）：KGI（企業の目標）→ 成果 → 答え（判定ライン）→ 情報 を1本につなぎ、数字は記録から自動で数える
// 決めるのは SandBoxConnections と日本エージェンシー、情報を集めるのは学生（12/26 の打ち合わせ）
// 判定ラインは調査の前に決める。あとから動かすと、都合のよい結論を選べてしまうため、変えた日を残す
// 計算だけの部品（画面も通信も持たない）。試験：supabase/checks/goal_check.mjs
import { buildReport } from './report_ku.js';
import { summary } from './quality.js';
import { condCount } from './meeting.js';

export const LAYERS = [
  { id: 'info', name: '情報', who: '学生が集める', q: '判断できるだけの情報が、きれいな形で集まったか' },
  { id: 'answer', name: '答え', who: '集まった情報で判定する', q: '決めておいた線に届いたか' },
  { id: 'result', name: '成果', who: '納品のあとに企業と確かめる', q: '商談・取引につながったか' },
];
// 数え方の一覧。auto＝記録から自動。unit＝単位、rate＝割合（人数による幅を出す）
export const KPIS = [
  { id: 'resp_n', layer: 'info', label: '聞き取り票に答えた人数', unit: '人', pace: true },
  { id: 'plan_ok', layer: 'info', label: '計画した記録がそろった割合（確認済み）', unit: '%', pace: true, max: 100 },
  { id: 'quality', layer: 'info', label: 'そのまま使える記録の割合', unit: '%', max: 100 },
  { id: 'meet_n', layer: 'info', label: '小売店・バイヤーとの打ち合わせ', unit: '件', pace: true },
  { id: 'buy_rate', layer: 'answer', label: '買いたい人の割合', unit: '%', rate: true, max: 100, need: '「買ってみたいですか」の、はい／いいえの質問を聞き取り票に入れる' },
  { id: 'price_fit', layer: 'answer', label: '出したい価格で買う人の割合', unit: '%', rate: true, max: 100, opt: true, need: '「いくらなら買いますか」の選択肢の質問を入れ、出したい価格に当たる選択肢を選ぶ' },
  { id: 'score_low', layer: 'answer', label: '5段階の評価（いちばん低い項目の平均）', unit: '点', max: 5, dec: 1, need: '5段階の質問を聞き取り票に入れる' },
  { id: 'need_rate', layer: 'answer', label: '最近そのことに困った人の割合', unit: '%', rate: true, max: 100, need: '「最近1年で困りましたか」の選択肢の質問を聞き取り票に入れる' },
  { id: 'high_n', layer: 'answer', label: '取り扱いに前向き（高）な相手', unit: '件', need: '打ち合わせの記録に「取り扱いたい度合い」を入れる' },
  { id: 'cond_n', layer: 'answer', label: '条件を2つ以上聞けた相手', unit: '件', need: '打ち合わせの記録に、価格・ラベル・量・販促の条件を入れる' },
  { id: 'partner_n', layer: 'answer', label: '組める条件を聞けた会社・団体', unit: '件', need: '相手を「企業・団体」か「輸入業者・卸」にした聞き取りの記録を入れる' },
  { id: 'deals', layer: 'result', label: '調査のあとの商談', unit: '件', need: '「編集する」の「成果」に、商談の件数を入れる' },
  { id: 'trade', layer: 'result', label: '調査のあとの取引額', unit: '万円', need: '「編集する」の「成果」に、取引額を入れる' },
];
export const kpiOf = (id) => KPIS.find((k) => k.id === id) || null;
// 型ごとの初めの目安。業界の決まった数字ではないので、企業ごとに決めて直す
export const DEFAULTS = {
  売り込み型: [['resp_n', 30], ['plan_ok', 100], ['quality', 80], ['buy_rate', 50], ['price_fit', 40], ['high_n', 2], ['deals', 2]],
  現地化型: [['resp_n', 30], ['plan_ok', 100], ['quality', 80], ['buy_rate', 50], ['score_low', 3.5], ['cond_n', 3], ['deals', 1]],
  見極め型: [['resp_n', 30], ['plan_ok', 100], ['quality', 80], ['need_rate', 50], ['partner_n', 3]],
  '': [['resp_n', 30], ['plan_ok', 100], ['quality', 80]],
};
export const defaultsOf = (type) => (DEFAULTS[type] || DEFAULTS['']).map(([id, target]) => ({ id, target }));
export const KGI_HINT = {
  売り込み型: '例：タイで、新しい取引先を2社つくる', 現地化型: '例：直した商品で、現地の店に3店置いてもらう', 見極め型: '例：タイに出るかどうかを、社内の会議で決める', '': '例：タイで、新しい取引先を2社つくる',
};
export const DECIDE_HINT = {
  売り込み型: '例：どの売り場に、いくらで出すか', 現地化型: '例：今の形のまま出すか、容量と説明を直すか', 見極め型: '例：進む・条件つきで進む・待つ・やめる のどれにするか', '': '例：どの売り場に、いくらで出すか',
};

// 割合の幅（95%・Wilson）。人数が少ないと広くなる
export function range(yes, n) {
  if (!n) return null; const z = 1.96, p = yes / n, d = 1 + z * z / n; const c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [Math.max(0, (c - m) / d), Math.min(1, (c + m) / d)];
}
// いまの割合のまま人数を増やしたとき、線の上か下かを言い切れる人数（200人までに言い切れなければ null）
export function enoughN(p, line, from = 1) {
  for (let n = Math.max(from, 5); n <= 200; n++) { const r = range(p * n, n); if (r[0] >= line || r[1] < line) return n; }
  return null;
}
const isNo = (t) => /買わな|使わな|払わな|いらない|^ない$|なかった/.test(t || '');

/** 1つの調査の数字を全部数える。d = { project, plan, records, obs, surveys, sresp } */
export function measure(d) {
  const pid = d.project.id; const own = (x) => (x || []).filter((r) => r.project_id === pid);
  const recs = own(d.records), ok = recs.filter((r) => r.status === '確認済み'); const obs = own(d.obs), okObs = obs.filter((o) => o.review_status === '確認済み');
  const surveys = own(d.surveys).filter((s) => s.status !== '下書き' || (d.sresp || []).some((r) => r.survey_id === s.id)); const resp = (d.sresp || []).filter((r) => surveys.some((s) => s.id === r.survey_id));
  const rep = buildReport({ project: d.project, records: d.records || [], obs: d.obs || [], plan: d.plan || [], surveys: d.surveys || [], sresp: d.sresp || [] });
  const pg = (id) => rep.pages.find((x) => x.id === id);
  const out = {}; const set = (id, value, n = null, extra = {}) => { out[id] = { value, n, ...extra }; };
  set('resp_n', surveys.length || resp.length ? resp.length : null);
  // 計画：項目ごとに目標で頭打ちにして数える（1つの項目の取りすぎで、ほかの不足が隠れないように）
  const items = own(d.plan).filter((p) => p.goal > 0);
  const rows = items.map((p) => ({ p, done: ok.filter((r) => r.plan_item_id === p.id).length + okObs.filter((o) => o.plan_item_id === p.id).length }));
  const goal = rows.reduce((a, x) => a + x.p.goal, 0);
  set('plan_ok', goal ? rows.reduce((a, x) => a + Math.min(x.done, x.p.goal), 0) / goal * 100 : null, goal, { rows });
  const q = summary(recs.filter((r) => r.status !== '差し戻し'), obs.filter((o) => o.review_status !== '差し戻し' && o.review_status !== '対象外'));
  set('quality', q.rate == null ? null : q.rate * 100, q.n, { lack: q.lack });
  const meets = ok.filter((r) => r.kind === '打ち合わせ');
  const hasMeetPlan = items.some((p) => p.kind === '打ち合わせ'); set('meet_n', meets.length || hasMeetPlan ? meets.length : null);
  const b = pg('P5').buy; set('buy_rate', b ? b.rate * 100 : null, b?.n ?? null, { yes: b?.yes });
  const pr = pg('P5').price; set('price_fit', null, pr?.n ?? null, { labels: pr?.labels || [], values: pr?.values || [], q: pr?.q || '' });
  const sc = pg('P6').scales || []; const low = sc.length ? sc.reduce((a, x) => (x.mean < a.mean ? x : a)) : null; set('score_low', low ? low.mean : null, low?.n ?? null, { item: low?.label });
  const needQ = surveys.flatMap((s) => (s.questions || []).map((x) => ({ s, x }))).find(({ x }) => x.type === 'choice' && /困/.test(x.ja || ''));
  if (needQ) { const rs = resp.filter((r) => r.survey_id === needQ.s.id && Number.isInteger(r.answers?.[needQ.x.id])); const yes = rs.filter((r) => !isNo(needQ.x.options?.[r.answers[needQ.x.id] - 1]?.ja)).length; set('need_rate', rs.length ? yes / rs.length * 100 : null, rs.length, { yes }); } else set('need_rate', null);
  set('high_n', meets.length ? meets.filter((r) => r.interest === '高').length : null, meets.length);
  set('cond_n', meets.length ? meets.filter((r) => condCount(r) >= 2).length : null, meets.length);
  const part = ok.filter((r) => r.kind === 'インタビュー' && ['企業・団体', '輸入業者・卸'].includes(r.target)); set('partner_n', part.length ? part.length : null, part.length);
  set('deals', d.project.outcome_meetings ?? null); set('trade', d.project.outcome_trade_man == null || d.project.outcome_trade_man === '' ? null : +d.project.outcome_trade_man);
  return out;
}

const round = (v, dec = 0) => (v == null ? null : Math.round(v * 10 ** dec) / 10 ** dec);
const dayN = (iso) => Date.parse(iso + 'T00:00:00Z') / 86400e3;
/** 1つの KPI の今：ok 届いた／near 届いているが人数が少ない／short 人数が少なく、まだ下とも言い切れない／ng 届いていない／none 数字がまだ */
export function judge(k, m, ctx = {}) {
  const def = k.id ? kpiOf(k.id) : null; const target = +k.target || 0;
  if (!def) { const v = k.actual === '' || k.actual == null ? null : +k.actual; return { ...k, layer: k.layer || 'answer', value: v, manual: true, state: v == null ? 'none' : v >= target ? 'ok' : 'ng', todo: v == null ? '数字を人が入れる' : v >= target ? '' : `あと ${round(target - v, 1)}${k.unit || ''}` }; }
  let x = m[def.id] || { value: null }; let yes = x.yes;
  if (def.id === 'price_fit' && x.n) {
    const from = +k.opt || 0; if (from) { yes = x.values.reduce((a, v, i) => a + (i + 1 >= from && !isNo(x.labels[i]) ? v : 0), 0); x = { ...x, value: yes / x.n * 100 }; }
  }
  const base = { ...k, layer: def.layer, label: def.label, unit: def.unit, dec: def.dec || 0, value: round(x.value, def.dec || 0), n: x.n ?? null, item: x.item, target };
  if (x.value == null) return { ...base, state: 'none', todo: def.need || (def.id === 'plan_ok' ? '調査計画を入れる' : def.id === 'resp_n' ? '聞き取り票を作って「使う」にする' : '記録を入れる') };
  const hit = x.value >= target - 1e-9; let state = hit ? 'ok' : 'ng', todo = '', rg = null;
  if (def.rate) {
    rg = range(yes, x.n); const line = target / 100; const sure = hit ? rg[0] >= line : rg[1] < line;
    if (!sure) { state = hit ? 'near' : 'short'; const need = enoughN(yes / x.n, line, x.n + 1); todo = need ? `あと${need - x.n}人に聞くと、言い切れる見込み` : '線との差が小さい。人数だけでなく、聞く相手も見直す'; }
    else if (!hit) todo = '人数は足りている。売り方・価格・相手を見直す';
  } else if (!hit) {
    if (def.id === 'plan_ok') { const w = [...x.rows].filter((r) => r.done < r.p.goal).sort((a, b) => (b.p.goal - b.done) - (a.p.goal - a.done))[0]; todo = w ? `いちばん足りない：${w.p.kind}${w.p.target ? `（${w.p.target}）` : ''}があと${w.p.goal - w.done}件` : ''; }
    else if (def.id === 'quality') todo = x.lack[0] ? `「${x.lack[0].label}」が無い記録が${x.lack[0].n}件` : '';
    else if (def.id === 'score_low') todo = `「${x.item}」の理由を聞き、直す所を決める`;
    else todo = `あと${round(target - x.value, def.dec || 0)}${def.unit}`;
  }
  // 進むペース：現地調査の期間（STEP3 の初日〜STEP4 の最終日）と比べる
  let pace = null;
  if (def.pace && !hit && ctx.from && ctx.to && ctx.today >= ctx.from) {
    const all = dayN(ctx.to) - dayN(ctx.from) + 1, past = Math.min(all, dayN(ctx.today) - dayN(ctx.from) + 1); const e = past / all;
    if (ctx.today > ctx.to) pace = { over: true, late: true };
    else { const f = Math.min(def.max ?? Infinity, x.value / e); pace = { end: round(f), late: e >= 0.2 && f < target * 0.95, left: all - past }; }
  }
  return { ...base, state, todo, range: rg && rg.map((v) => Math.round(v * 100)), pace };
}
export const reached = (k) => ['ok', 'near'].includes(k.state);

/** 答えの段から出す見立て。人が決めるための材料で、自動では決めない */
export function verdict(list) {
  const a = list.filter((k) => k.layer === 'answer'); if (!a.length) return { id: 'unset', text: '判定ラインがまだ', why: '調査の前に、「何がいくつなら進むか」を決める' };
  const none = a.filter((k) => k.state === 'none'); if (none.length === a.length) return { id: 'wait', text: 'まだ判定できない', why: '答えの数字がまだ無い' };
  if (none.length) return { id: 'wait', text: 'まだ判定できない', why: `数字がまだ無い：${none.map((k) => k.label).join('・')}` };
  const hit = a.filter(reached), sure = a.every((k) => ['ok', 'ng'].includes(k.state)); const miss = a.filter((k) => !reached(k));
  const tail = sure ? '' : '（人数が少ないので参考）';
  if (!miss.length) return { id: 'go', text: `進む${tail}`, why: '決めておいた線に、すべて届いた' };
  if (hit.length) return { id: 'fix', text: `直してから進む${tail}`, why: `届いていない：${miss.map((k) => k.label).join('・')}` };
  return { id: 'stop', text: `見直す${tail}`, why: '決めておいた線に、どれも届いていない' };
}
/** 1つの調査の評価。goal は project_goals の1行（無ければ null） */
export function evaluate(goal, d, { today, steps = [] } = {}) {
  const m = measure(d); const s3 = steps.find((s) => s.step === 3), s4 = steps.find((s) => s.step === 4);
  const ctx = { today, from: s3?.start_date || '', to: s4?.end_date || s3?.end_date || '' };
  const list = (goal?.kpis || []).map((k) => judge(k, m, ctx)); const v = verdict(list);
  // 次の一手：情報 → 答え → 成果の順で、まだのもの。納品の前は、成果の段は出さない
  const order = d.project.stage === '納品完了' ? ['info', 'answer', 'result'] : ['info', 'answer'];
  const moves = order.flatMap((l) => list.filter((k) => k.layer === l && k.state !== 'ok' && k.todo)).map((k) => ({ label: k.label, todo: k.todo, late: !!k.pace?.late }));
  const late = list.filter((k) => k.pace?.late);
  const first = [...(d.records || []).filter((r) => r.project_id === d.project.id && r.kind !== '机上調査').map((r) => r.recorded_on || (r.created_at || '').slice(0, 10)), ...(d.sresp || []).filter((r) => r.project_id === d.project.id).map((r) => (r.created_at || '').slice(0, 10))].filter(Boolean).sort()[0] || '';
  const moved = goal?.lines_set_at && first && goal.lines_set_at.slice(0, 10) > first ? goal.lines_set_at.slice(0, 10) : '';
  const kgi = goal?.kgi_target != null && goal.kgi_target !== '' ? { target: +goal.kgi_target, actual: goal.kgi_actual == null || goal.kgi_actual === '' ? null : +goal.kgi_actual, unit: goal.kgi_unit || '' } : null;
  const layers = LAYERS.map((l) => { const ks = list.filter((k) => k.layer === l.id); return { ...l, kpis: ks, hit: ks.filter(reached).length }; });
  return { list, layers, verdict: v, moves, late, moved, kgi, m };
}
/** KGI から逆算：目標の取引先の数に、打ち合わせが何件要るか（割合は%） */
export function reverse(target, rates = {}) {
  const r = ['high', 'deal', 'close'].map((k) => +rates[k] / 100); if (!(target > 0) || r.some((x) => !(x > 0 && x <= 1))) return null;
  const up = (v) => Math.ceil(v - 1e-9); const deals = up(target / r[2]), high = up(deals / r[1]), meets = up(high / r[0]);
  return { deals, high, meets };
}
/** 自社の実績：確認済みの打ち合わせのうち「高」の割合（ほかの2つの割合は、まだ数えられる記録が無い） */
export function ownHighRate(records) { const m = records.filter((r) => r.kind === '打ち合わせ' && r.status === '確認済み' && r.interest); const h = m.filter((r) => r.interest === '高').length; return { n: m.length, h, rate: m.length ? h / m.length * 100 : null }; }
/** 保存する形にそろえる */
export function cleanGoal(g) {
  const s = (v, n) => String(v ?? '').trim().slice(0, n); const num = (v) => (v === '' || v == null || !Number.isFinite(+v) || +v < 0 ? null : +v);
  const kpis = (g.kpis || []).map((k) => { const target = num(k.target); if (target == null) return null;
    if (k.id) { const d = kpiOf(k.id); if (!d) return null; return { id: k.id, target: Math.min(target, d.max ?? 1e9), ...(d.opt && +k.opt ? { opt: +k.opt } : {}) }; }
    const label = s(k.label, 60); if (!label) return null; return { label, unit: s(k.unit, 10), target, layer: LAYERS.some((l) => l.id === k.layer) ? k.layer : 'answer', actual: num(k.actual) }; }).filter(Boolean).slice(0, 15);
  const rates = {}; for (const k of ['high', 'deal', 'close']) { const v = num(g.rates?.[k]); if (v > 0 && v <= 100) rates[k] = v; }
  return { decide: s(g.decide, 300), kgi: s(g.kgi, 300), kgi_target: num(g.kgi_target), kgi_unit: s(g.kgi_unit, 10), kgi_due: /^\d{4}-\d{2}-\d{2}$/.test(g.kgi_due || '') ? g.kgi_due : null, kgi_actual: num(g.kgi_actual), rates, kpis };
}
/** 月1回の共有・コピーする文に入れる1行 */
export const goalLine = (e) => { const p = e.layers.filter((l) => l.id !== 'result' && l.kpis.length).map((l) => `${l.name} ${l.hit}/${l.kpis.length}`).join('・'); return p ? `${p}／見立て：${e.verdict.text}` : ''; };
