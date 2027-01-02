// 調査報告書（金沢大学の紺・本編10枚＋Appendix）の中身を、④のデータから組み立てる（受付表 No.247・段取り3）
// 画面も PowerPoint も持たない部品（試験しやすいように分けている）。書き出しは report_ku_pptx.js
// 決まり（設計書7章）：確認済みの記録だけを使う／学生の名前・相手の氏名・写真の URL は入れない／数字のあるページには母数と出所
import { chartOf, optLabelJa, summarize } from './survey_core.js';
import { buyersOf, evidenceOf, overviewOf } from './report_evidence.js';
import { decisionOf, plan90 } from './report_decide.js';
import { pageOf } from './news_stock.js';

export const PAGES = [
  { id: 'P1', name: '表紙', auto: true },
  { id: 'P2', name: 'サマリー', need: '下の各ページの数字' },
  { id: 'P3', name: '事前調査（報告①）', need: '確認済みの机上調査・仮説3案' },
  { id: 'P4', name: '仮説と調査の方法（報告②）', need: '決めた仮説・調査計画' },
  { id: 'P5', name: '購入意向と価格（報告③）', need: '聞き取り票（「買ってみたいか」のはい／いいえ・価格）' },
  { id: 'P6', name: '使う場面と評価（報告③）', need: '聞き取り票（場面・5段階）' },
  { id: 'P7', name: '仮説の検証（報告③）', need: '◯△× と根拠' },
  { id: 'P8', name: '店頭の競合商品（報告③）', need: '確認済みの値札・写真' },
  { id: 'P9', name: '小売店の声（報告④）', need: '確認済みの打ち合わせの記録' },
  { id: 'P10', name: '次のステップ（報告⑤）', need: '次の一歩・確認事項' },
];
export const APPENDIX = ['A1 調査の全体の日程', 'A2 仮説3案の比較', 'A3 調査計画', 'A4 質問票と回答者', 'A5 店ごとの声', 'A6 取り扱う条件', 'A7 営業資料の構成', 'A8 数字の出し方（分析の方法）'];
// 回答がこの数より少ないときは、数字を「参考値」と書く（傾向をみるための数字で、全体を代表しない）
export const SMALL_N = 30;
export const MAX_STEPS = 9; // 90日の計画の表に入る数
export const MARKS = ['◯', '△', '×'];

// 質問の文を、グラフの項目名に短くする（「味はどうですか？」→「味」）
export const shortQ = (q) => String(q || '').replace(/[?？]\s*$/, '').replace(/(は|が)?(どうですか|いかがですか|どうでしたか|どう思いますか)$/, '').trim() || String(q || '');
const first = (t, n = 80) => String(t || '').split(/\r?\n/).map((x) => x.trim()).find(Boolean)?.slice(0, n) || '';
const ym = (d) => (d ? `${d.slice(0, 4)}年${Number(d.slice(5, 7))}月` : '');
const dayOf = (r) => r.recorded_on || r.captured_at?.slice(0, 10) || r.created_at?.slice(0, 10) || '';
export function median(nums) { const a = nums.filter((x) => Number.isFinite(x)).sort((x, y) => x - y); if (!a.length) return null; const m = Math.floor(a.length / 2); return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; }
const pct = (x) => `${Math.round(x * 100)}%`;
// 期間（いちばん早い月〜遅い月）
function span(dates) { const d = dates.filter(Boolean).sort(); if (!d.length) return ''; const a = ym(d[0]), b = ym(d[d.length - 1]); if (a === b) return a; return d[0].slice(0, 4) === d[d.length - 1].slice(0, 4) ? `${a}〜${Number(d[d.length - 1].slice(5, 7))}月` : `${a}〜${b}`; }
const srcOf = (what, dates, n) => { const t = [span(dates), n != null ? `n=${n}` : ''].filter(Boolean).join('・'); return `（出所）金沢大学の学生による${what}${t ? `（${t}）` : ''}`; };

// 「買いたいか」をたずねる質問か。ここが違うと、企業に渡すサマリーに「◯名が買いたい」と誤って出るので、はっきり分かるものだけにする
// ふだんの買い方（ふだん・よく・いつも買いますか）や、経験（買ったことがありますか）は、買いたい人の数に入れない
const WANT = /(?:買|購入).{0,6}(?:たい|意向|おうと|しようと)|\b(?:would|want|like)\b.{0,24}\b(?:buy|purchase)\b/i;
const IF = /(?:なら|たら|れば|くても|っても|この\S{1,12}?[をは、]).{0,24}(?:買|購入)/;
const HABIT = /ふだん|普段|日ごろ|日頃|いつも|よく(?:買|購入)/;
const NOT = /(?:買|購入).{0,12}(?:ことが|ことは|経験|理由)|買わな|買いたくな|\bever\b|have you (?:bought|purchased)/i;
export const isBuyIntent = (ja) => { const t = String(ja || ''); return !NOT.test(t) && (WANT.test(t) || (IF.test(t) && !HABIT.test(t))); };
// 「確認済み」は、足りないものが0のときだけ。確認済みにしたあとで文や材料がなくなったら「下書き」に戻す
export const statusOf = (status, missing) => (status === '確認済み' && !missing.length ? '確認済み' : '下書き');

// 聞き取り票の質問を、役割（購入意向・価格・場面・評価）で選ぶ
function pickQuestions(surveys) {
  const qs = surveys.flatMap((s) => (s.questions || []).map((q) => ({ s, q })));
  const by = (re, type) => qs.find(({ q }) => (!type || q.type === type) && re.test(q.ja || ''));
  return {
    buy: qs.find(({ q }) => q.type === 'yesno' && isBuyIntent(q.ja)),
    price: by(/いくら|価格|値段|円|バーツ|price/i, 'choice'),
    scene: by(/場面|どんな|料理|使い|どこで/i, 'choice'),
    scales: qs.filter(({ q }) => q.type === 'scale5'),
    all: qs,
  };
}

// project・記録などから、報告書の中身（ページごとの数字・表・文・足りないもの）を作る
export function buildReport({ project, records = [], obs = [], plan = [], surveys = [], sresp = [], photoUses = [], importers = [], news = [], draft = null, today = new Date().toISOString().slice(0, 10) }) {
  const c = draft?.content || {};
  const pg = (id) => c.pages?.[id] || {};
  const recs = records.filter((r) => r.project_id === project.id && r.status === '確認済み');
  const fobs = obs.filter((o) => o.project_id === project.id && o.review_status === '確認済み');
  // 使っている票か、回答がある票だけ
  const svs = surveys.filter((s) => s.project_id === project.id && (s.status !== '下書き' || sresp.some((r) => r.survey_id === s.id)));
  const resp = sresp.filter((r) => svs.some((s) => s.id === r.survey_id));
  const Q = pickQuestions(svs);
  const sumOf = (x) => (x ? summarize(x.s, resp).qs.find((y) => y.q.id === x.q.id) : null);
  const pages = {};

  // P1 表紙
  pages.P1 = { client: project.client_name || '', product: project.product_name || '', country: project.country || '', city: project.city || '', fy: project.fiscal_year || '', date: today, ok: !!project.client_name };

  // P3 事前調査：確認済みの机上調査の要点（5つまで）と、仮説3案
  const desk = recs.filter((r) => r.kind === '机上調査').sort((a, b) => dayOf(a).localeCompare(dayOf(b)));
  const hyps = (c.hypotheses || []).filter((h) => (h.text || '').trim()).slice(0, 3);
  pages.P3 = { facts: desk.slice(0, 5).map((r) => first(r.findings, 90)), n: desk.length, hypotheses: hyps, src: srcOf('机上調査', desk.map(dayOf), null), ok: desk.length > 0 };

  // P4 仮説と調査計画：決めた仮説、調べ方ごとの目標と実績
  const kinds = ['机上調査', '店頭調査', 'インタビュー', '打ち合わせ'];
  const items = plan.filter((p) => p.project_id === project.id);
  const plan4 = kinds.map((k) => ({ kind: k, goal: items.filter((p) => p.kind === k).reduce((a, p) => a + (p.goal || 0), 0), done: recs.filter((r) => r.kind === k).length + (k === '店頭調査' ? fobs.length : 0) })).filter((x) => x.goal || x.done);
  const goalOf = (k) => items.filter((p) => p.kind === k).reduce((a, p) => a + (p.goal || 0), 0);
  pages.P4 = { hypothesis: project.hypothesis || (hyps.find((h) => h.chosen) || {}).text || '', plan: plan4, respondents: resp.length,
    methods: researchMethods({ project, recs, fobs, resp }).map((m) => ({ ...m, goal: goalOf(m.kind) })), ok: !!(project.hypothesis || hyps.some((h) => h.chosen)) && plan4.length > 0 };

  // P5 購入意向と価格
  const buy = sumOf(Q.buy); const price = sumOf(Q.price);
  pages.P5 = {
    buy: buy && buy.n ? { q: buy.q.ja, n: buy.n, yes: buy.dist[0], no: buy.dist[1], rate: buy.yes, chart: chartOf(buy.q) } : null,
    price: price && price.n ? { q: price.q.ja, n: price.n, labels: price.dist.map((_, i) => optLabelJa(price.q, i + 1)), values: price.dist, chart: chartOf(price.q) } : null,
    src: srcOf('現地調査（聞き取り票）', resp.map((r) => r.created_at?.slice(0, 10)), resp.length || null) + (resp.length && resp.length < SMALL_N ? `。回答が${SMALL_N}名未満のため、傾向をみる参考値` : ''),
    small: resp.length > 0 && resp.length < SMALL_N,
  };
  pages.P5.ok = !!(pages.P5.buy || pages.P5.price);

  // P6 使う場面と評価（5段階の平均。いちばん低い項目に注意）
  const scene = sumOf(Q.scene);
  const scales = Q.scales.map((x) => sumOf(x)).filter((x) => x && x.n).map((x) => ({ label: shortQ(x.q.ja), mean: Math.round(x.mean * 10) / 10, n: x.n, chart: chartOf(x.q) })).filter((x) => x.chart !== 'none');
  const low = scales.length > 1 ? scales.reduce((a, b) => (b.mean < a.mean ? b : a)) : null;
  pages.P6 = { scene: scene && scene.n ? { q: scene.q.ja, n: scene.n, labels: scene.dist.map((_, i) => optLabelJa(scene.q, i + 1)), values: scene.dist } : null, scales, low, src: pages.P5.src };
  pages.P6.ok = !!(pages.P6.scene || scales.length);

  // P7 仮説の検証（人が ◯△× を付ける。根拠は記録）
  const checks = (c.checks || []).filter((x) => (x.item || '').trim());
  const quotes = recs.filter((r) => r.kind === 'インタビュー' && (r.quotes || '').trim()).slice(0, 3).map((r) => ({ text: first(r.quotes, 60), who: r.respondent ? first(r.respondent, 30) : '' }));
  pages.P7 = { checks: checks.map((x) => ({ item: x.item, mark: MARKS.includes(x.mark) ? x.mark : '△', basis: x.basis || '' })), quotes, ok: checks.length > 0 };

  // P8 店頭の競合商品：値札（確認済み）と、選んだ写真（報告書に使う）
  const priced = fobs.filter((o) => o.price != null && o.price !== '' && o.product_name);
  // いちばん多い通貨で比べる（通貨が混ざると比べられないため）
  const curCount = {}; for (const o of priced) curCount[o.currency || ''] = (curCount[o.currency || ''] || 0) + 1;
  const cur = Object.entries(curCount).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  const sameCur = priced.filter((o) => (o.currency || '') === cur);
  const photos = photoUses.filter((u) => u.project_id === project.id && u.use_report && u.no_faces && u.store_ok).slice(0, 3);
  pages.P8 = {
    stores: new Set(fobs.map((o) => (o.store || '').trim()).filter(Boolean)).size,
    prices: sameCur.slice(0, 6).map((o) => ({ label: first(o.product_name, 28), value: Number(o.price) })), currency: cur,
    median: median(sameCur.map((o) => Number(o.price))), photos: photos.map((u) => ({ path: u.photo_path, caption: u.caption || '' })),
    src: srcOf('店頭調査', fobs.map(dayOf), fobs.length || null), ok: fobs.length > 0,
  };

  // P9 小売店の声：打ち合わせの記録（取り扱いたい度合い・条件）
  const meets = recs.filter((r) => r.kind === '打ち合わせ');
  const condKeys = [['price', '価格'], ['label', 'ラベル・表示'], ['lot', 'ロット・量'], ['promo', '販促・売場']];
  const conds = condKeys.map(([k, lb]) => ({ key: k, label: lb, items: meets.map((m) => (m.conditions || {})[k]).filter(Boolean) })).filter((x) => x.items.length);
  pages.P9 = {
    shops: meets.map((m) => ({ venue: m.venue_type || '—', role: m.counterpart_role || '', interest: m.interest || '—', word: first(m.quotes || m.findings, 40) })),
    conds, quote: meets.find((m) => (m.quotes || '').trim()) ? { text: first(meets.find((m) => (m.quotes || '').trim()).quotes, 70), who: [meets.find((m) => (m.quotes || '').trim()).venue_type, meets.find((m) => (m.quotes || '').trim()).counterpart_role].filter(Boolean).join('・') } : null,
    src: srcOf('小売店との打ち合わせ', meets.map(dayOf), meets.length || null), ok: meets.length > 0,
  };

  // P10 次のステップ：打ち合わせの「次の一歩」と、人が足した確認事項。報告の日から90日の計画にする（費用は運営が入れたものだけ）
  const steps = [...meets.filter((m) => m.next_step?.what).map((m) => ({ who: m.next_step.who || '', what: m.next_step.what, due: m.next_step.due || '', cost: (c.costs || {})[m.id] ?? '', from: m.id })), ...(c.todo || []).filter((t) => (t.what || '').trim())].sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  pages.P10 = { steps: steps.slice(0, MAX_STEPS), more: Math.max(0, steps.length - MAX_STEPS), plan: plan90(steps.slice(0, MAX_STEPS), /^\d{4}-\d{2}-\d{2}$/.test(c.start || '') ? c.start : today), ok: steps.length > 0 };

  // P2 サマリー：5つの数字
  const venuesHigh = new Set(meets.filter((m) => m.interest === '高').map((m) => m.venue_type).filter(Boolean)).size;
  pages.P2 = {
    stats: [
      { label: '報告①　事前調査', big: `${desk.length}件`, small: '確認した資料・統計' },
      { label: '報告②　仮説', big: pages.P4.respondents ? `${pages.P4.respondents}名` : '—', small: '聞き取り票に答えた人' },
      { label: '報告③　消費者', big: pages.P5.buy ? pct(pages.P5.buy.rate) : '—', small: pages.P5.buy ? `${pages.P5.buy.n}名中${pages.P5.buy.yes}名が「買いたい」` : '購入意向の質問なし', red: true },
      { label: '報告③　店頭', big: pages.P8.median != null ? `${pages.P8.median}` : '—', small: pages.P8.median != null ? `競合の価格の中央値（${cur}）` : '値札の記録なし' },
      { label: '報告④　小売店', big: meets.length ? `${venuesHigh}業態` : '—', small: meets.length ? `前向き（打ち合わせ${meets.length}件）` : '打ち合わせの記録なし', red: true },
    ],
  };
  pages.P2.ok = [pages.P3, pages.P5, pages.P8, pages.P9].filter((p) => p.ok).length >= 2;

  // 人が書く文（結論の1文・要点）
  const out = PAGES.map((p) => ({ ...p, ...pages[p.id], conclusion: (pg(p.id).conclusion || '').trim(), points: (pg(p.id).points || []).map((x) => String(x).trim()).filter(Boolean) }));
  // 足りないもの：材料のないページ（赤）と、結論の1文がないページ（P1 を除く）
  const missing = out.filter((p) => p.id !== 'P1' && (!p.ok || !p.conclusion)).map((p) => ({ id: p.id, name: p.name, what: !p.ok ? `材料がない（${p.need}）` : '結論の1文がない' }));
  // Appendix
  const app = {
    plan: items.map((p) => ({ kind: p.kind, target: p.target || '', topic: p.topic || '', goal: p.goal || 0 })),
    questions: Q.all.map(({ q }) => ({ ja: q.ja, type: q.type })), respondents: tally(resp.map((r) => r.respondent).filter(Boolean)), n: resp.length,
    shops: meets.map((m) => ({ venue: m.venue_type || '—', role: m.counterpart_role || '', interest: m.interest || '—', cond: condKeys.map(([k]) => (m.conditions || {})[k]).filter(Boolean).join('／') })),
    conds, hypotheses: hyps,
    // A8 数字の出し方：どう数えたか・何を除いたか・どこまで言えるか
    analysis: [
      ['買いたい人の割合', '「はい」と答えた人数 ÷ その質問に答えた人数（n）', '答えのない人は n に入れない'],
      ['価格の上限', '選んだ価格の帯ごとの人数（分布）', 'いちばん多い帯を強い色で示す'],
      ['使う場面', '選んだ人数（複数回答）', '割合を足すと100%を超える'],
      ['5段階の評価', '1〜5 の平均（小数1けた）', 'いちばん低い項目を、次の条件につなげる'],
      ['店頭の価格', '確認済みの値札の価格の中央値（いちばん多い通貨だけ）', '平均は高い商品に引っぱられるため中央値を使う'],
      ['小売店の度合い', '打ち合わせごとの「高・中・低」の件数', '相手の氏名は持たない（売り場と役職だけ）'],
    ],
    excluded: {
      records: records.filter((r) => r.project_id === project.id && r.status !== '確認済み').length,
      obs: obs.filter((o) => o.project_id === project.id && o.review_status !== '確認済み').length,
    },
    smallN: SMALL_N,
  };
  // 足した3枚：調査の概要（サマリーの次）・取引先の候補（小売店の声の次）・A9 証拠の一覧
  const extra = {
    decision: decisionOf(c.decide),
    news: pageOf(news, c.news || [], { product: project.product_name, country: project.country, note: pg('NW').conclusion }),   // 最近の動き（v57）：運営が選んだときだけ
    overview: overviewOf({ project, recs, fobs, resp, small: SMALL_N, span: span([...recs.map(dayOf), ...fobs.map(dayOf), ...resp.map((r) => r.created_at?.slice(0, 10))]), buy: pages.P5.buy, price: pages.P5.price, median: pages.P8.median, currency: cur }),
    buyers: { ...buyersOf({ project, importers, picks: c.buyers || [], conds }), conclusion: (pg('BY').conclusion || '').trim() },
    evidence: evidenceOf({ recs, resp, small: SMALL_N, photos: photoUses.filter((u) => u.project_id === project.id && u.use_report && u.no_faces && u.store_ok).map((u) => ({ path: u.photo_path, caption: u.caption || '' })) }),
  };
  return { project: pages.P1, pages: out, ...extra, missing, appendix: app, status: statusOf(draft?.status, missing) };
}
// 調べ方ごとに、だれに・どこで・何件・いつ・何を確かめたか（報告書の P4 と営業資料の「調査の方法」で同じ数え方）
export function researchMethods({ project, recs, fobs, resp }) {
  const where = project.city || project.country || '';
  const desk = recs.filter((r) => r.kind === '机上調査');
  const cons = recs.filter((r) => r.kind === 'インタビュー' && r.target === '消費者');
  const meets = recs.filter((r) => r.kind === '打ち合わせ');
  const stores = new Set(fobs.map((o) => (o.store || '').trim()).filter(Boolean)).size;
  const ages = tally(resp.map((r) => r.respondent).filter(Boolean)).filter((x) => x.label !== 'その他').slice(0, 3).map((x) => x.label);
  const venues = [...new Set(meets.map((m) => m.venue_type).filter(Boolean))];
  return [
    desk.length && { kind: '机上調査', how: '机上調査', who: '公的な統計・業界の資料・輸入の決まり', done: desk.length, n: `${desk.length}件`, when: span(desk.map(dayOf)), what: '市場の大きさ・流れ・入るための決まり' },
    fobs.length && { kind: '店頭調査', how: '店頭調査', who: `${where}の${stores}店（棚と値札の写真）`, done: fobs.length, n: `${fobs.length}商品`, when: span(fobs.map(dayOf)), what: '棚に並ぶ商品と価格' },
    (resp.length || cons.length) && { kind: 'インタビュー', how: '消費者の試食と聞き取り', who: `${where}の消費者${ages.length ? `（${ages.join('・')}など）` : ''}`, done: resp.length + cons.length, n: `${resp.length}名${cons.length ? `＋聞き取り${cons.length}件` : ''}`, when: span([...resp.map((r) => r.created_at?.slice(0, 10)), ...cons.map(dayOf)]), what: '買いたいか・価格・使う場面・評価' },
    meets.length && { kind: '打ち合わせ', how: '小売店との打ち合わせ', who: `仕入れの担当・店長（${venues.join('・')}）`, done: meets.length, n: `${meets.length}件`, when: span(meets.map(dayOf)), what: '取り扱いたい度合い・条件・次の一歩' },
  ].filter(Boolean);
}
// 相手の属性を、年代・性別の区分で数える（「30代女性・会社員」→「30代女性」）
function tally(list) {
  const m = new Map(); for (const t of list) { const k = (String(t).match(/^(\d0代)?\s*(男性|女性)?/) || [])[0]?.trim() || 'その他'; m.set(k || 'その他', (m.get(k || 'その他') || 0) + 1); }
  return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([label, n]) => ({ label, n }));
}

// ファイル名：〔企業名〕_海外調査報告書_〔国〕_〔yyyymmdd〕.pptx（手順書と同じ）
export function fileNameOf(project, today = new Date().toISOString().slice(0, 10)) {
  const safe = (t) => String(t || '').replace(/[\\/:*?"<>|\s]+/g, '').slice(0, 40);
  return `${safe(project.client_name)}_海外調査報告書_${safe(project.country)}_${today.replace(/-/g, '')}.pptx`;
}
