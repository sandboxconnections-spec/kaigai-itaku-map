// 企業に使えそうな補助金（2026-12-30）。登録済みの補助金から、目的・地域・人数・時期で選ぶ。AI は使わない。企業の画面の「使えそうな補助金」
// 決まり：対象になるとは言い切らない（選ぶのは人・公募ページで確かめる）。別の制度に変わったもの・1年以上前に終わったものは出さない
// 時期：目標の展示会（road.js）があれば、出展の申込より前に受付がある回を目安にする。補助金は、決まる前に払った費用が対象にならないことが多いため
// 試験：node supabase/checks/subsidy_match_check.mjs
import { esc } from './worldmap.js';
import { prefOf } from './passage_map.mjs';
import { PREFS, inArea, isLocal, lastTerm, man, manyTimes, nextTime, phase, topics, yen } from './subsidies.js';

const CITY = { 石川県: '金沢,七尾,小松,輪島,珠洲,加賀,羽咋,かほく,白山,能美,野々市', 富山県: '富山,高岡,魚津,氷見,滑川,黒部,砺波,小矢部,南砺,射水', 福井県: '福井,敦賀,小浜,大野,勝山,鯖江,あわら,越前,坂井' };
const PREF_RE = new RegExp(PREFS.join('|'), 'g');
const nf = (s) => String(s ?? '').normalize('NFKC');
/** 所在地と従業員から、選ぶのに使うことだけを取り出す。県名が無くても、北陸の市の名前なら分かる */
export function companyFacts({ place = '', pref = '', staff = '' }) {
  const p = nf(place); const m = nf(staff).replace(/,/g, '').match(/(\d+)\s*(?:名|人)/);
  return { place: p, pref: prefOf(p) || pref || Object.keys(CITY).find((k) => CITY[k].split(',').some((c) => p.includes(`${c}市`))) || '', staff: m && !/グループ|連結/.test(staff) ? +m[1] : null };
}
const ym = (s) => s.slice(0, 7); const add12 = (s, n = 1) => `${+s.slice(0, 4) + n}${s.slice(4)}`; const ymJa = (s) => `${s.slice(0, 4)}年${+s.slice(5, 7)}月`; const md = (s) => `${ymJa(s)}${+s.slice(8)}日`;
/** 市や町だけの制度なら、その名前（題か、出している所の名前から） */
export function cityOf(x) { const t = nf(`${x.title} ${x.org}`).replace(PREF_RE, ' ').replace(/都市|市場|市町村|市内|市民/g, ' '); const m = t.match(/(?:^|[\s県府都道（(「])([一-龠ぁ-んァ-ヶー]{1,6}?[市町村])(?=[\s役の商産中小海販輸展補助支）)」]|$)/); return m ? m[1] : ''; }
/** 人数の条件に合うか。''＝分からないか合う・文字＝合わないかもしれない理由 */
export function staffGap(x, n) {
  if (n == null) return ''; const t = nf(`${x.employees}`); const up = t.match(/(\d+)\s*(?:名|人)以下/), lo = t.match(/(\d+)\s*(?:名|人)以上/);
  if (up && n > +up[1]) return `従業員${up[1]}名以下が条件。この企業は${n}名`; if (lo && n < +lo[1]) return `従業員${lo[1]}名以上が条件。この企業は${n}名`;
  return /小規模事業者/.test(`${x.employees}${x.title}`) && n > 20 ? `小規模事業者（製造業は20人以下、商業・サービス業は5人以下）が条件。この企業は${n}名` : '';
}
const SMALL = '常時使用する従業員が、製造業などは20人以下、商業・サービス業は5人以下'; const isSmall = (x) => /小規模事業者/.test(`${x.employees}${x.title}`);
/** 人数の条件を、人が確かめること。''＝条件が無いか、もう合っていると分かる */
export function staffAsk(x, n) {
  if (isSmall(x)) return n == null ? `従業員の人数（${SMALL}が条件）` : n > 5 && n <= 20 ? `業種（商業・サービス業なら従業員5人以下が条件。この企業は${n}名）` : '';
  const m = nf(`${x.employees}`).match(/(\d+)\s*(?:名|人)以[上下]/); return n == null && m ? `従業員の人数（${m[0]}が条件）` : '';
}
/** 企業に送る文に書く、人数の条件 */
export const staffTerm = (x) => { if (isSmall(x)) return `小規模事業者（${SMALL}）`; const m = nf(`${x.employees}`).match(/(\d+)\s*(?:名|人)以[上下]/); return m ? `従業員${m[0]}` : ''; };
/** 何社かで共同・団体向けの制度か（1社では使えないかもしれない） */
export const needsGroup = (x) => /共同|団体|組合|コンソーシアム|協議会を|何社か|複数の(?:企業|事業者)/.test(nf(`${x.title} ${x.purpose} ${x.employees}`));
/** いつ申し込めるか。goal（出展の申込の日）があれば、それより前でいちばん近い回を出す。order：小さいほど先に出す */
export function timing(x, today, goal = null) {
  const p = phase(x, today); if (p === 'old') return null; const apply = goal?.apply || '';
  if (p === 'closed') {
    if (manyTimes(x)) return { state: 'next', order: 2, text: `年に何回かある制度。${apply ? `出展の申込（${ymJa(apply)}）より前の回を選ぶ` : '次の回を公募ページで確かめる'}` };
    const n = nextTime(x, today); if (!n) return { state: 'ask', order: 3, text: '受付は終わった。次の時期は公募ページで確かめる' };
    let at = n.ym; while (apply && add12(at) < ym(apply)) at = add12(at); const say = `${ymJa(at)}ごろ${n.kind === '締切' ? 'までに締切' : 'に受付'}（前回からの目安）`;
    return apply && at >= ym(apply) ? { state: 'late', order: 5, text: `次は${say}。出展の申込（${ymJa(apply)}）に間に合わないかもしれない` } : { state: 'next', order: 2, text: `次は${say}` };
  }
  if (p === 'unknown') return { state: 'ask', order: 3, text: '受付中かどうかを、公募ページで確かめる' };
  const base = p === 'yet' ? `受付はこれから：${md(x.start_on)}から${x.end_on ? `${md(x.end_on)}まで` : ''}` : `いま申し込める：${md(x.end_on)}まで`;
  const from = x.end_on || x.start_on; if (!apply || add12(ym(from)) >= ym(apply)) return apply && p === 'yet' && ym(x.start_on) >= ym(apply) ? { state: 'late', order: 5, text: `${base}。出展の申込（${ymJa(apply)}）に間に合わないかもしれない` } : { state: p === 'yet' ? 'yet' : 'open', order: p === 'yet' ? 1 : 0, text: base };
  if (manyTimes(x)) return { state: 'next', order: 2, text: `${base}。出展はまだ先なので、申込（${ymJa(apply)}）の前の回を選ぶ` };
  let at = ym(from); while (add12(at) < ym(apply)) at = add12(at); return { state: 'next', order: 2, text: `${base}。出展はまだ先なので、次の年の回（${ymJa(at)}ごろ・目安）のほうが合うかもしれない` };
}
// 目的が海外・展示会・越境EC のどれでもないものと、地域がちがうものは出さない。c＝companyFacts・goal＝{ apply }
function ranked(rows, c, today, goal) {
  return (rows || []).map((x) => {
    if (x.state === '対象外' || !inArea(x, c.pref) || (!c.pref && (x.areas || []).length && !x.areas.includes('全国'))) return null;
    const tp = topics(x).filter((t) => t !== '商品・ブランドづくり'); if (!tp.length) return null; const when = timing(x, today, goal); if (!when) return null;
    const city = cityOf(x); if (city && c.place && /[市町村]/.test(c.place) && !c.place.includes(city)) return null;
    const gap = staffGap(x, c.staff), group = needsGroup(x); const check = [staffAsk(x, c.staff), group ? '1社だけで申し込めるか（何社かで共同・団体向けの制度）' : '', city && !c.place.includes(city) ? `${city}の企業だけが対象かもしれない` : '', !(x.areas || []).length ? '対象の地域' : '', !tp.includes('海外・輸出') && !tp.includes('越境EC') ? '海外の展示会にも使えるか' : '', x.source === 'AI検索' && !x.proof?.official ? '公式のページかどうか' : ''].filter(Boolean);
    return { x, when, tp, gap, group, check, local: isLocal(x, c.pref), s: when.order * 10 - (group ? -30 : 0) - (x.state === '候補' ? 6 : 0) - (isLocal(x, c.pref) ? 4 : 0) - (tp.includes('展示会') ? 2 : 0) - (tp.includes('海外・輸出') ? 1 : 0) };
  }).filter(Boolean).sort((a, b) => a.s - b.s || String(lastTerm(a.x).to || '9').localeCompare(String(lastTerm(b.x).to || '9')) || a.x.title.localeCompare(b.x.title, 'ja'));
}
/** 合う順に最大 max 件。人数の条件に合わないと分かるものは出さない（2026-12-31。小規模事業者の制度が、291名の企業にも出ていた） */
export const matchSubsidies = (rows, c, today, goal = null, max = 3) => ranked(rows, c, today, goal).filter((r) => !r.gap).slice(0, max);
/** 人数の条件に合わないので外したもの。だまって消さず、理由といっしょに見せる（企業概要の人数が古いこともあるため） */
export const leftOut = (rows, c, today, goal = null) => ranked(rows, c, today, goal).filter((r) => r.gap);
const outHtml = (out) => (out.length ? `<details class="nxmore"><summary>人数の条件に合わないので外したもの ${out.length}件</summary><ul>${out.map((r) => `<li>${esc(r.x.title)}：${esc(r.gap)}</li>`).join('')}</ul><p class="note">人数がちがうときは、企業概要の従業員を直す。</p></details>` : '');
const known = (v) => (/^(不明|要確認|記載なし|未記載)/.test(String(v || '').trim()) ? '' : String(v || ''));
export const money = (x) => [x.max_yen ? `最大${yen(x.max_yen)}` : '上限は公募ページで確かめる', known(x.rate) || known(x.sheet?.tiers?.[0]?.rate) ? `補助率 ${man(known(x.rate) || known(x.sheet.tiers[0].rate))}` : ''].filter(Boolean).join('・');
const web = (x) => (/^https?:\/\//.test(x.url || '') ? x.url : ''); const TAG = { open: ['受付中', ' ok'], yet: ['これから', ''], next: ['次の回', ''], ask: ['要確認', ''], late: ['間に合わないかも', ' money'] };
export const PAID = '補助金が決まる前に払った費用は、対象にならないことが多い。出展の申込や支払いの前に、補助金の申込を考える。';
export function subsHtml(list, c, { total = 0, goal = null, canCopy = true, out = [] } = {}) {
  const all = '<button type="button" class="btn ghost" data-suball>「補助金をさがす」で全部見る</button>'; const no = c.pref ? '' : '<p class="note">所在地がまだ分からないので、全国の制度だけを見ている。企業概要に所在地を入れると、県や市の制度も出る。</p>';
  if (!list.length) return `${no}<p class="note">${total ? `登録している補助金 ${total}件の中に、この企業に合うものはまだ無い。` : '補助金がまだ登録されていない。'}国のデータを読むと増える。</p>${outHtml(out)}<div class="row">${all}</div>`;
  return `<p class="note">${PAID}${goal ? `時期は「${esc(goal.name)}」の申込（${ymJa(goal.apply)}）に合わせてある。` : '目標の展示会を決めると、時期もそれに合わせる。'}</p>${no}<ul class="fmls">${list.map(({ x, when, tp, check, local }) => `<li><b>${esc(x.title)}</b><span class="tag${TAG[when.state][1]}">${TAG[when.state][0]}</span>
    <p><b>${esc(money(x))}</b></p><p>${esc(when.text)}</p><p class="fmw">選んだ理由：${esc([...tp, local ? `${c.pref}の制度` : (x.areas || []).includes('全国') ? '全国' : c.pref && (x.areas || []).length ? `${c.pref}をふくむ` : ''].filter(Boolean).join('・'))}</p>
    ${check.length ? `<p class="fmw">確かめること：${esc(check.join('・'))}</p>` : ''}<p class="fmw">${esc(x.org)}</p>${web(x) ? `<a href="${esc(web(x))}" target="_blank" rel="noopener">公募ページを見る</a>` : ''}</li>`).join('')}</ul>${outHtml(out)}
    <p class="note">対象になるかは、公募ページで確かめる。</p><div class="row">${canCopy ? '<button type="button" class="btn" data-subcopy>企業に送る文をコピー</button>' : ''}${all}</div>`;
}
/** 企業に送る文（送るのは人）。人数の条件があるものは条件も書く。共同でないと使えないもの・間に合わないものは入れない */
export function subsText(name, list, goal = null) {
  const ok = list.filter((r) => !r.group && r.when.state !== 'late'); if (!ok.length) return '';
  return [`${name} 御中`, '', `${goal ? `「${goal.name}」へのご出展` : '海外の展示会へのご出展や販路づくり'}に使える可能性がある補助金をご案内します。`, '', ...ok.flatMap(({ x, when }, i) => [`${i + 1}. ${x.title}（${x.org || '実施機関は公募ページでご確認ください'}）`, `   金額：${money(x).replace('確かめる', 'ご確認ください')}`, `   時期：${when.text.replace(/を確かめる|で確かめる/g, (m) => (m[0] === 'を' ? 'をご確認ください' : 'でご確認ください')).replace('を選ぶ', 'が候補です').replace(/。出展はまだ先なので、/, '。ご出展はまだ先のため、')}`, ...(staffTerm(x) ? [`   対象：${staffTerm(x)}`] : []), ...(web(x) ? [`   ${web(x)}`] : [])]), '', '補助金が決まる前にお支払いになった費用は、対象にならないことが多くあります。出展のお申込みやお支払いの前にご相談ください。', '対象になるかどうかと最新の条件は、公募ページでご確認ください。'].join('\n');
}
