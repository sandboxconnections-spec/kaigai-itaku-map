// 成果の目標（KGI・KPI）と情報の質の試験：node supabase/checks/goal_check.mjs
import { readFileSync } from 'node:fs';
import { KPIS, DEFAULTS, defaultsOf, evaluate, judge, measure, range, enoughN, reverse, verdict, cleanGoal, goalLine } from '../../app/goal.js';
import { quality, qualityObs, summary, backNote, NEED } from '../../app/quality.js';
import { TYPE_IDS } from '../../app/mkt_types.js';
let bad = 0; const ok = (c, t) => { console.log(`${c ? 'OK' : 'NG'}  ${t}`); if (!c) bad++; };
const d = JSON.parse(readFileSync(new URL('../../dev-data/projects_sample.json', import.meta.url)));
const pj = (id) => d.projects.find((p) => p.id === id); const data = (id, o = {}) => ({ project: pj(id), ...d, ...o });

ok(TYPE_IDS.every((t) => DEFAULTS[t]) && Object.values(DEFAULTS).flat().every(([id]) => KPIS.some((k) => k.id === id)), '3つの型すべてに初めの目安があり、数え方が決まっている');
ok(KPIS.filter((k) => k.layer === 'answer').every((k) => k.need), '答えの KPI には、数字が無いときにやることが書いてある');
// 割合の幅
const r12 = range(8, 12); ok(Math.round(r12[0] * 100) === 39 && Math.round(r12[1] * 100) === 86, `12人中8人（67%）の幅は 39〜86%（${r12.map((x) => Math.round(x * 100))}）`);
ok(range(0, 0) === null, '0人なら幅を出さない');
const need = enoughN(8 / 12, 0.5, 13); ok(need > 12 && range(8 / 12 * need, need)[0] >= 0.5 && range(8 / 12 * (need - 1), need - 1)[0] < 0.5, `67%のまま50%の線を言い切るには ${need}人`);
ok(enoughN(0.51, 0.5) === null, '線との差が小さいときは、人数では言い切れない');
// 判定
const J = (id, target, x, c) => judge({ id, target }, { [id]: x }, c);
ok(J('buy_rate', 50, { value: 66.7, n: 12, yes: 8 }).state === 'near', '線の上でも人数が少なければ「参考」');
ok(J('buy_rate', 50, { value: 70, n: 40, yes: 28 }).state === 'ok', '40人で70%なら、50%の線に届いたと言える');
ok(J('buy_rate', 50, { value: 41.7, n: 12, yes: 5 }).state === 'short' && J('buy_rate', 50, { value: 20, n: 40, yes: 8 }).state === 'ng', '下のときも、人数が少ないか・はっきり下かを分ける');
ok(J('buy_rate', 50, { value: null }).state === 'none' && /聞き取り票/.test(J('buy_rate', 50, { value: null }).todo), '数字が無いときは、何をすれば出るかを言う');
const pr = { value: null, n: 10, labels: ['100未満', '100〜199', '200以上', '買わない'], values: [2, 3, 1, 4] };
ok(judge({ id: 'price_fit', target: 40, opt: 2 }, { price_fit: pr }).value === 40 && judge({ id: 'price_fit', target: 40 }, { price_fit: pr }).state === 'none', '出したい価格：選んだ帯より上を数え「買わない」は入れない。帯を選ぶまでは数えない');
const c = { today: '2026-09-15', from: '2026-09-01', to: '2026-09-30' };
ok(J('resp_n', 30, { value: 6 }, c).pace.end === 12 && J('resp_n', 30, { value: 6 }, c).pace.late, '半分の日で6人なら、終わりの見込みは12人で「足りなくなる」');
ok(!J('resp_n', 30, { value: 16 }, c).pace.late && J('resp_n', 30, { value: 16 }, { ...c, today: '2026-10-05' }).pace.over, 'ペースが足りていれば出さない・期間が過ぎたら過ぎたと言う');
ok(!J('resp_n', 30, { value: 0 }, { ...c, today: '2026-09-02' }).pace.late, '始まってすぐは、遅れと言わない');
// 見立て
const A = (...s) => verdict(s.map((state, i) => ({ layer: 'answer', label: `L${i}`, state })));
ok(A('ok', 'ok').id === 'go' && A('ok', 'ng').id === 'fix' && A('ng', 'ng').id === 'stop' && A('ok', 'none').id === 'wait' && verdict([]).id === 'unset', '見立て：進む・直してから進む・見直す・まだ・線が未定');
ok(/参考/.test(A('ok', 'near').text) && !/参考/.test(A('ok', 'ok').text), '人数が少ない答えが混ざれば「参考」と付ける');
// 逆算
const v = reverse(2, { high: 40, deal: 50, close: 50 }); ok(v.deals === 4 && v.high === 8 && v.meets === 20, '取引先2社 → 商談4 → 前向き8 → 打ち合わせ20件');
ok(reverse(2, { high: 40, deal: 50 }) === null && reverse(0, { high: 1, deal: 1, close: 1 }) === null, '割合がそろわなければ計算しない');
// 情報の質
ok(quality({ kind: 'インタビュー', respondent: '30代女性・会社員', findings: '減塩の調味料を探しているが、店に少ない', quotes: '体に気をつけているから、毎週使いたい' }).usable, 'そろった聞き取りは「そのまま使える」');
const q = quality({ kind: 'インタビュー', findings: 'おいしい' }); ok(q.state === 'ng' && q.lack.map((x) => x.id).join() === 'who,found,word,why' && /相手の属性/.test(backNote(q)), '短い聞き取りは、足りないものと直し方が出る');
const why = (t) => !quality({ kind: 'インタビュー', findings: t }).lack.some((x) => x.id === 'why');
ok(!['辛い料理に合うか分からない', '使い方がわからない', '日本の商品が棚にならぶ', 'かならず見る', '試食をためした', 'からだに塗る'].some(why) && ['安いから買う', '体によいので選ぶ', '家族のために買う', '150バーツなら買う', '説明があれば買う', '小さかったら試す', '体に良いからだと言った', '前に食べたため選んだ'].every(why), '理由・条件の見分け：「分からない」「ならぶ」などを理由に数えない');
ok(quality({ kind: '机上調査', findings: '【AIとの会話の記録】AIの回答は出典にしません。確かめられたものだけを「事実」とします。\n市場は3年で1.4倍に増えているとのことです' }).lack.some((x) => x.id === 'source'), 'AI の答えだけでは、出どころがあることにしない');
// 本番の記録で見つけた間違い（12/27）。文は架空に置き換えた
const desk = (findings, o = {}) => quality({ kind: '机上調査', findings, ...o }); const lk = (q) => q.lack.map((x) => x.id).join();
ok(desk('【見本社｜土産店では小物が売れる】2026年12月20日、見本店の公式サイトを確認（机上調査）。イヤリングは1組450バーツで、箱入りが選べる。').usable, '題と本文が同じ行の記録も、本文を「分かったこと」に数える');
ok(lk(desk('https://ja.example.org/wiki/%E3%83%99%E3%83%B3123')) === 'num,found', 'リンクだけの記録は「そのまま使える」にしない');
ok(lk(desk('今日は25日の打ち合わせに向けて、発表の文を作りました')) === 'source,num', '日付は数字に数えない・作業の報告は足りないと出る');
ok(lk(desk('12月20日、見本省の発表によると、輸入は年1,200トンに増えた')) === '', '日付のほかに数字があればよい');
ok(lk(desk('北の町には夜も開く店が少ないので、家で過ごす人が多いと「家族の時間が大事」と話した', { respondent: '大学の学生' })) === '', '机上調査の課題のまま人に聞いた記録は、聞き取りとして見る');
ok(lk(desk('見本省の資料によると、菓子の輸入には手続きを確認する必要があると整理した。規制の結論は未確認')) === 'num', '結論がまだの決まりは「そのまま使える」にしない');
ok(lk(desk('見本省の資料によると、菓子の輸入には事前の登録と、現地語の表示が必要')) === '', '決まりの中身が書いてあれば、数字がなくてもよい');
ok(lk(desk('見本店の公式サイトを確認。小箱は1個450バーツ。店頭の在庫は未確認')) === '', '数字がある記録の「未確認」という断りは、減点しない');
ok(quality({ kind: '机上調査', findings: '【資料・見本の写真】\nカタログの2ページ目。容量は300mlと500mlの2種類' }).lack.map((x) => x.id).join() === 'source', '資料の写真の印は、題として外す');
ok(qualityObs({ product_name: 'ポン酢', price: 189, store: '店' }).usable && !qualityObs({ product_name: 'ポン酢', price: 0, store: '' }).usable, '値札の写真：商品名・価格・お店');
ok(quality({ kind: '知らない種類', findings: 'x' }).state === 'near' && summary([], []).rate === null && Object.keys(NEED).length === 5, '知らない種類・0件でも落ちない');
// 見本のデータ
const m = measure(data('pjs1')); ok(m.resp_n.value === 12 && m.buy_rate.n === 12 && m.high_n.value === 1, `見本：回答 ${m.resp_n.value}人・買いたい ${Math.round(m.buy_rate.value)}%・前向き ${m.high_n.value}件`);
const e = evaluate({ kpis: defaultsOf('売り込み型'), lines_set_at: '2026-10-01T00:00:00Z' }, data('pjs1'), { today: '2026-12-01', steps: d.steps.filter((s) => s.project_id === 'pjs1') });
ok(e.moved === '2026-10-01', '調査が始まったあとに線を変えたら、その日が出る');
ok(!e.moves.some((x) => /商談の件数/.test(x.todo)), '納品の前は、成果の段の宿題を出さない'); ok(/情報 \d\/3・答え \d\/3／見立て：/.test(goalLine(e)), `1行の文：${goalLine(e)}`);
const x0 = evaluate(null, data('pjs2'), { today: '2026-12-01' }); ok(x0.verdict.id === 'unset' && !x0.list.length, '目標がまだの調査でも落ちない');
const cl = cleanGoal({ kgi: ' a ', kgi_target: '2', kpis: [{ id: 'buy_rate', target: 500 }, { id: 'zzz', target: 1 }, { label: '決まりの上でできる', target: '1', actual: '' }, { label: '', target: 1 }], rates: { high: 40, deal: 0, close: 300 } });
ok(cl.kgi === 'a' && cl.kgi_target === 2 && cl.kpis.length === 2 && cl.kpis[0].target === 100 && cl.kpis[1].actual === null && Object.keys(cl.rates).join() === 'high', '保存する形：上限で止め、知らないもの・空のものは落とす');
// 報告書の下書き（report_fill.js）
{ const { buildReport } = await import('../../app/report_ku.js'); const { fillReport, markOf } = await import('../../app/report_fill.js');
  const goal = d.goals.find((g) => g.project_id === 'pjs1'); const dt = data('pjs1'); const model = buildReport({ ...dt }); const ev = evaluate(goal, dt, { today: '2026-12-26', steps: [] });
  const blank = { pages: {}, hypotheses: [], checks: [{}, {}, {}, {}], todo: [] }; const f = fillReport({ model, e: ev, content: blank });
  ok(/12名中10名（83%）/.test(f.content.pages.P5.conclusion) && /30名より少ない/.test(f.content.pages.P5.points[0]), `下書き P5：${f.content.pages.P5.conclusion}`);
  ok(/見立ては/.test(f.content.pages.P2.conclusion) && f.content.checks.length === 3 && f.content.checks[0].mark === '◯' && f.content.checks[2].mark === '×', `下書き：◯△× が判定から入る（${f.content.checks.map((x) => x.mark).join('')}）`);
  ok(markOf({ state: 'near' }) === '△', '人数が少ないうちは、線に届いていても △');
  ok(Object.values(f.content.pages).every((p) => p.conclusion.length <= 60) && !JSON.stringify(blank).includes('名中'), '60字まで・元の下書きは変えない');
  const kept = fillReport({ model, e: ev, content: { ...blank, pages: { P5: { conclusion: '人が書いた文', points: ['x'] } }, checks: [{ item: '人の', mark: '△', basis: '' }] } });
  ok(kept.content.pages.P5.conclusion === '人が書いた文' && kept.content.pages.P5.points[0] === 'x' && kept.content.checks[0].item === '人の', '人が書いた文は上書きしない');
  const no = fillReport({ model, content: blank }); ok(!no.content.pages.P2 && no.content.pages.P5.conclusion, '目標が無いときは、数えた数字の文だけ');
  ok(fillReport({ model, e: ev, content: f.content }).n === 0, '2回押しても増えない');
  console.log(Object.entries(f.content.pages).map(([k, v]) => `   ${k} ${v.conclusion}｜${v.points.join('／')}`).join('\n')); console.log(f.content.checks); }
console.log(bad ? `\n${bad}件 NG` : '\nすべて OK'); process.exit(bad ? 1 : 0);
