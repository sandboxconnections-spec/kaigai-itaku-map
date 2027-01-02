// 企業に合う海外展示会（2026-12-28 日本エージェンシーとの打ち合わせから）。企業概要の商品・調査の商品・業界と、考えている国から選ぶ
// 決まり（12/30 中村さん・岡本さん）：目標の展示会は1年目の契約のときに決め、出展は2年目から（2027-01-01 社長決定）。選ぶのは人。会期と出展の条件は主催者のページで確かめる
import { esc } from './worldmap.js';
import { applyText, series } from './fair_apply.js';
import { expand } from './fairs.js';

const FOOD = new Set(['調味料', '菓子', '麺類', '酒類', '梅酒', '茶', 'コメ', '牛肉', '水産物', '海苔', '海藻', '果物', '冷凍食品', '缶詰', '寿司', 'ビーガン', 'オーガニック', '有機JAS', 'グルテンフリー', 'ハラール', '加工食品', 'インスタント食品', '食品全般', 'ゆず', 'わさび', 'サプリメント']);
const HOME = new Set(['工芸', '食器', '雑貨・インテリア', 'ギフト', '日用品', '文具', '玩具']);
const BY_INDUSTRY = { '食品・飲料': ['食品全般'], '伝統工芸・アート・雑貨': ['工芸', '雑貨・インテリア'], '化粧品・美容': ['化粧品・美容'], '介護・医療・福祉': ['介護・高齢者', '医療機器'], '機械・設備・IT': ['工作機械', '産業機械'], 'アパレル': ['繊維'] };
const WIDE = ['テック', 'コンテンツ', '越境EC', 'インバウンド'];   // どの会社にも当たりやすい言葉。これだけでは選ばない
const REGION = { タイ: 'ASEAN', ベトナム: 'ASEAN', シンガポール: 'ASEAN', マレーシア: 'ASEAN', インドネシア: 'ASEAN', フィリピン: 'ASEAN', カンボジア: 'ASEAN', ラオス: 'ASEAN', ミャンマー: 'ASEAN', インド: '南アジア' };
const last = (f) => f.end || f.start || '';
// 「米国」の米、「機器」の器のように、商品でない字に当たるのを防ぐ
const clean = (s) => String(s || '').replace(/米国|全米|機器|器具|エンジン|サービス/g, ' ').replace(/[（）()「」｜|]/g, ' ');

/** 商品の言葉 → 展示会の品目。商品で分からなければ事業の文、それも無ければ業界から */
export function fairTags({ goods = [], text = '', industry = '' }) {
  let tags = expand(clean(goods.join('、'))).tags; let from = '商品'; if (!tags.size) { tags = expand(clean(text)).tags; from = '事業'; } if (!tags.size) { tags = new Set(BY_INDUSTRY[industry] || []); from = '業界'; }
  WIDE.forEach((t) => tags.delete(t)); const out = new Set(tags); if ([...tags].some((t) => FOOD.has(t))) out.add('食品全般'); if ([...tags].some((t) => HOME.has(t))) out.add('雑貨・インテリア');
  return { tags: out, from: out.size ? from : '' };
}
/** 合う順に最大 max 件。考えている国 → 同じ地域の順。国が未定のときだけ、ほかの地域も出す。終わった回は、次の回が一覧に無いときだけ出す（ジェトロの1回かぎりの催しは出さない） */
export function matchFairs(fairs, q, today, max = 4) {
  const { tags } = fairTags(q); if (!tags.size) return []; const reg = REGION[q.country] || '';
  const list = fairs.filter((f) => f.kind === '展示会' && f.country !== '日本'); const next = new Set(list.filter((f) => last(f) >= today).map((f) => series(f.name)));
  return list.map((f) => { const why = (f.tags || []).filter((t) => tags.has(t)); const past = last(f) < today; const place = q.country && f.country === q.country ? 2 : reg && f.region === reg ? 1 : 0;
    return { f, why, past, place, s: place * 10 + Math.min(why.length, 4) * 2 - (past ? 3 : 0) }; })
    .filter((x) => x.why.length && !(x.past && next.has(series(x.f.name))) && !(x.past && (!x.place || /^j_/.test(x.f.id))) && (x.place || !reg && !q.country)).sort((a, b) => b.s - a.s || last(a.f).localeCompare(last(b.f))).slice(0, max);
}
const day = (s) => { const [y, m, d] = String(s).split('-'); return `${y}年${+m}月${d ? `${+d}日` : ''}`; };
export const fairDay = (f) => (!f.start ? '会期は主催者のページで確かめる' : !f.end || f.end === f.start ? day(f.start) : f.start.slice(0, 7) === f.end.slice(0, 7) ? `${day(f.start)}〜${+f.end.slice(8)}日` : `${day(f.start)}〜${+f.end.slice(5, 7)}月${+f.end.slice(8)}日`);
const web = (f) => [f.url, f.jetro].find((u) => /^https?:\/\//.test(u || '')) || '';
const jst = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const STEP = '目標の展示会は、1年目の契約のときに決める。調査と並行して準備し、出展は2年目から。';

/** goal：null＝目標のボタンを出さない・文字＝いまの目標（同じ展示会には「目標にしている」と出す） */
export function fairsHtml(rows, q, canCopy = true, goal = null) {
  if (!rows.length) return `<p class="note">${fairTags(q).tags.size ? '合う展示会が一覧に見つからない。' : '商品がまだ分からないので、選べない。企業概要か「対象の商品」を入れると出る。'}<button type="button" class="chip" data-fmall>海外展示会の一覧で探す</button></p>`;
  return `<p class="note">${STEP}${q.country ? '' : '国が未定なので、国をしぼらずに出している。'}</p><ul class="fmls">${rows.map(({ f, why, past, place }) => `<li><b>${esc(f.name)}</b><span class="tag${place === 2 ? ' ok' : ''}">${esc(f.country)}${f.city && f.city !== f.country ? `・${esc(f.city)}` : ''}</span>
    <p>${past ? `前回：${esc(fairDay(f))}。次の会期は主催者のページで確かめる` : esc(fairDay(f))}</p><p class="fmw">合う理由：${esc(why.slice(0, 4).join('・'))}${place === 2 ? '・考えている国' : place === 1 ? '・同じ地域' : ''}</p>${f.note ? `<p class="fmw">${esc(f.note)}</p>` : ''}${!past && f.status === '受付終了' ? '<p class="fmw">ジェトロの出展支援は、今回の募集が終わっている</p>' : ''}${applyText(f, jst()).text ? `<p class="fmw"><b>${esc(applyText(f, jst()).text)}</b></p>` : ''}
    ${web(f) ? `<a href="${esc(web(f))}" target="_blank" rel="noopener">公式の案内を見る</a>` : ''}${goal === null ? '' : goal && series(goal) === series(f.name) ? '<p><span class="tag ok">目標にしている</span></p>' : `<p><button type="button" class="btn" data-rd="set" data-n="${esc(f.name)}">この展示会を目標にする</button></p>`}</li>`).join('')}</ul>
    <div class="row">${canCopy ? '<button type="button" class="btn" data-fmcopy>企業に送る提案の文をコピー</button>' : ''}<button type="button" class="btn ghost" data-fmall>海外展示会の一覧で探す</button></div>`;
}
/** 企業に送る文（送るのは人） */
export const fairsText = (name, rows) => [`${name} 御中`, '', '御社の商品に合いそうな海外の展示会をご案内します。', '1年目は海外調査と営業資料づくりを行いながら展示会を視察し、2年目にご出展をめざす進め方です。', '', ...rows.flatMap(({ f, past }, i) => [`${i + 1}. ${f.name}（${f.country}${f.city && f.city !== f.country ? `・${f.city}` : ''}）`, `   会期：${past ? `前回は${fairDay(f)}（次回は主催者のページでご確認ください）` : `${fairDay(f)}${/会期は/.test(f.note || '') ? '（変わる可能性あり・要確認）' : ''}`}`, ...(/視察向き/.test(f.note || '') ? ['   ご視察向け（日本の企業が出展できるかは、主催者への確認が必要です）'] : []), ...(web(f) ? [`   ${web(f)}`] : [])]), '', '会期と出展の条件は変わることがあります。お決めになる前に、主催者のページでご確認ください。'].join('\n');
