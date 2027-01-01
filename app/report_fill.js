// 報告書の文の下書き：数えた数字と、成果の判定（goal.js）から、空いている所だけを埋める
// 決まりで作るだけで AI は使わない。人が読んで直してから保存する（入れただけでは保存しない・確認済みにもならない）
import { SMALL_N } from './report_ku.js';
import { kpiOf } from './goal.js';
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const per = (v) => `${Math.round(v * 100)}%`;
// 判定 → ◯△×。人数が少なくて言い切れないものは、線に届いていても △
export const markOf = (k) => ({ ok: '◯', near: '△', short: '△', ng: '×' }[k.state] || '');
export const basisOf = (k) => `${k.value}${k.unit || ''}（目標 ${k.target}${k.unit || ''}${k.n && kpiOf(k.id)?.rate ? `・${k.n}名` : ''}）${['near', 'short'].includes(k.state) ? '人数が少なく参考' : ''}`;
/** model = buildReport の結果、e = evaluate の結果（目標が無ければ null）、content = 今の下書き。空の所だけ入れた新しい content と、入れた数を返す */
export function fillReport({ model, e = null, content }) {
  const c = structuredClone(content); c.pages = c.pages || {}; let n = 0; const P = (id) => model.pages.find((p) => p.id === id) || {};
  const say = (id, text, points = []) => { const p = (c.pages[id] = { conclusion: '', points: [], ...(c.pages[id] || {}) });
    if (text && !p.conclusion?.trim()) { p.conclusion = cut(text, 60); n++; } if (points.filter(Boolean).length && !(p.points || []).filter((x) => x.trim()).length) { p.points = points.filter(Boolean).slice(0, 2).map((x) => cut(x, 140)); n++; } };
  const p5 = P('P5'), p6 = P('P6'), p8 = P('P8'), p9 = P('P9'), p10 = P('P10');
  if (p5.buy) say('P5', `${p5.buy.n}名中${p5.buy.yes}名（${per(p5.buy.rate)}）が「買いたい」と答えた`, [p5.buy.n < SMALL_N ? `答えた人が${SMALL_N}名より少ないので、割合は参考として読む` : '']);
  if (p6.scales?.length) { const low = p6.scales.reduce((a, x) => (x.mean < a.mean ? x : a)); say('P6', `評価がいちばん低いのは「${low.label}」（5点中${low.mean.toFixed(1)}点）`); }
  if (p8.median != null) say('P8', `競合の価格の真ん中は${p8.median}${p8.currency}（${p8.prices.length}商品）`);
  if (p9.shops?.length) say('P9', `打ち合わせ${p9.shops.length}件のうち、前向きな相手は${p9.shops.filter((x) => x.interest === '高').length}件`, [p9.conds?.length ? `出た条件：${p9.conds.map((x) => x.label).join('、')}` : '']);
  const s1 = p10.plan?.rows?.find((r) => !r.late) || p10.plan?.rows?.[0]; // 期限を過ぎたものより、これからのものを先に
  if (s1) say('P10', `次は${s1.who ? `${s1.who}が` : ''}「${s1.what}」`);
  const ans = e ? e.list.filter((k) => k.layer === 'answer' && k.value != null) : [];
  if (ans.length) {
    if (!(c.checks || []).some((x) => (x.item || '').trim())) { c.checks = ans.slice(0, 4).map((k) => ({ item: cut(k.label, 40), mark: markOf(k), basis: cut(basisOf(k), 120) })); n++; }
    const miss = ans.filter((k) => !['ok', 'near'].includes(k.state)), hit = ans.filter((k) => ['ok', 'near'].includes(k.state));
    say('P7', `決めておいた線に届いたのは、${ans.length}つのうち${hit.length}つ`);
    if (e.verdict.id !== 'wait' && e.verdict.id !== 'unset') say('P2', `見立ては「${e.verdict.text}」`, [e.verdict.why, miss[0]?.todo ? `${miss[0].label}：${miss[0].todo}` : '']);
  }
  // 結論の1枚：理由・条件・次の一手の案だけを入れる。進める／条件つき／見送るは、人が選ぶ
  const dc = (c.decide = { pick: '', reasons: [], cond: '', next: '', ...(c.decide || {}) }); const few = (k) => (k && k < SMALL_N ? '（回答が少なく、傾向として読む）' : '');
  if (!(dc.reasons || []).some((x) => (x || '').trim())) {
    const conds = (p9.conds || []).slice(0, 3).map((x) => x.label).join('・');
    const rs = [p5.buy && `${p5.buy.n}名中${p5.buy.yes}名（${per(p5.buy.rate)}）が「買いたい」と答えた${few(p5.buy.n)}`, p9.shops?.length && `小売店${p9.shops.length}件のうち${p9.shops.filter((x) => x.interest === '高').length}件が、取り扱いに前向きだった`, p8.median != null && `店頭の競合${p8.prices.length}商品の価格の真ん中は${p8.median}${p8.currency}`, conds && `小売店から、${conds}の条件が出た`].filter(Boolean).slice(0, 3);
    if (rs.length) { dc.reasons = rs; n++; }
  }
  const c1 = (p9.conds || [])[0]; if (!dc.cond?.trim() && c1) { dc.cond = cut((p9.conds || []).slice(0, 2).map((x) => `${x.label}：${x.items[0]}`).join('／'), 120); n++; }
  if (!dc.next?.trim() && s1) { dc.next = cut(`${s1.what}${s1.who ? `（${s1.who}）` : ''}`, 120); n++; }
  return { content: c, n };
}
