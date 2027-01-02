// 実績の1枚（v59）：自治体の公募に書く「過去の参加企業の数・商談の件数」を、社内の記録から数える
// 決まり：空欄を0件と数えない・確認済みの記録だけを数える・「出さない」会社は外に書く数から外す・社名は「社名も」の会社だけ
// 計算と画面の組み立て、読み込み（show）。試験：supabase/checks/track_record_check.mjs
import { esc } from './worldmap.js';

const RAN = ['STEP1', 'STEP2', 'STEP3', 'STEP4', 'STEP5', '納品完了'];   // 契約だけ・相談だけのものは、実績に入れない
export const RESULTS = [['meetings', '商談', '件', 'outcome_meetings'], ['samples', '見本の送付', '件', 'outcome_samples'], ['quotes', '見積もりの依頼', '件', 'outcome_quotes'], ['deals', '成約', '件', 'outcome_deals'], ['trade', '取引額', '万円', 'outcome_trade_man']];
const empty = (v) => v == null || v === ''; const rowsOf = (v) => (Array.isArray(v) ? v : []);
const countBy = (l) => { const m = new Map(); for (const x of l) if (x) m.set(x, (m.get(x) || 0) + 1); return [...m].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'ja')); };
const firmKey = (p) => p.company_id || p.client_name;
/** 数える。out＝外に書く数（「出さない」会社を外す） */
export function tally(d, { year = '', country = '', out = false } = {}) {
  const ran = rowsOf(d.projects).filter((p) => RAN.includes(p.stage) && (!year || +p.fiscal_year === +year) && (!country || p.country === country)); const ps = out ? ran.filter((p) => p.cite !== '出さない') : ran; const ids = new Set(ps.map((p) => p.id));
  const firms = [...new Map(ps.map((p) => [firmKey(p), p])).values()]; const pref = new Map(rowsOf(d.companies).map((c) => [c.id, c.prefecture])); const own = (l) => rowsOf(l).filter((x) => ids.has(x.project_id)); const rec = own(d.records).filter((r) => r.status === '確認済み');
  const result = Object.fromEntries(RESULTS.map(([k, , , col]) => { const l = ps.filter((p) => !empty(p[col])); return [k, { n: l.reduce((a, p) => a + Number(p[col]), 0), of: l.length }]; })); const done = ps.filter((p) => p.stage === '納品完了');
  return { firms: firms.length, projects: ps.length, done: done.length, hidden: new Set(ran.filter((p) => p.cite === '出さない').map(firmKey)).size, years: [...new Set(ps.map((p) => +p.fiscal_year).filter(Boolean))].sort(), countries: countBy(ps.map((p) => p.country)), prefs: countBy(firms.map((p) => pref.get(p.company_id))),
    field: { interviews: rec.filter((r) => r.kind === 'インタビュー').length, shelves: own(d.obs).filter((o) => o.review_status === '確認済み').length, talks: rec.filter((r) => r.kind === '打ち合わせ').length, answers: own(d.answers).length }, result,
    missing: done.filter((p) => RESULTS.every(([, , , col]) => empty(p[col])) && empty(p.outcome_next)).map((p) => ({ id: p.id, name: p.client_name, fy: p.fiscal_year, country: p.country })), ask: done.filter((p) => !p.cite).length, names: [...new Set(ps.filter((p) => p.cite === '社名も').map((p) => p.client_name))] };
}
const span = (y) => (!y.length ? '' : y.length === 1 || y[0] === y[y.length - 1] ? `${y[0]}年度` : `${y[0]}〜${y[y.length - 1]}年度`);
const ja = (d) => { const [y, m, x] = d.split('-').map(Number); return `${y}年${m}月${x}日`; };
const num = (n) => Number(n).toLocaleString('ja-JP');
/** 提案書に貼る文。0件と、まだ数えていないものは書かない */
export function sentence(a, today) {
  if (!a.firms) return ''; const pf = a.prefs.slice(0, 3).map((x) => x.name).join('・');
  const f = [[a.field.interviews, '聞き取り', '件'], [a.field.answers, '聞き取り票の回答', '人分'], [a.field.shelves, '店頭の商品の記録', '点'], [a.field.talks, '小売店や輸入会社との打ち合わせ', '件']].filter(([n]) => n > 0).map(([n, t, u]) => `${t}${num(n)}${u}`);
  const r = RESULTS.filter(([k]) => a.result[k].n > 0).map(([k, t, u]) => `${t}は${num(a.result[k].n)}${u}`);
  return [`SandBoxConnections は、${span(a.years) ? `${span(a.years)}に、` : ''}${pf ? `${pf}${a.prefs.length > 3 ? 'など' : ''}の` : ''}企業${num(a.firms)}社の海外調査を行いました${a.countries.length ? `（対象の国：${a.countries.slice(0, 5).map((x) => x.name).join('・')}）` : ''}。`,
    f.length ? `現地で集めた記録は、${f.join('、')}です。` : '', r.length ? `調査のあとの${r.join('、')}です。` : '', a.names.length ? `参加企業の例：${a.names.slice(0, 5).join('、')}。` : '', `（${ja(today)}時点、自社の記録による）`].filter(Boolean).join('');
}

/* ---------- 画面 ---------- */
export function recordHtml(d, { year = '', country = '', today, msg = '' } = {}) {
  const all = tally(d); if (!all.projects) return '<h2>実績の1枚</h2><p class="note">まだ数えるものがない。参加企業の調査が始まると、ここに数が並ぶ。</p>';
  const a = tally(d, { year, country }), o = tally(d, { year, country, out: true }); const chip = (k, v, t, cur) => `<button type="button" class="chip" data-tr${k}="${esc(v)}" aria-pressed="${String(cur) === String(v)}">${esc(t)}</button>`;
  const box = (n, u, t) => `<div><dt>${t}</dt><dd><b>${num(n)}</b>${u}</dd></div>`; const text = sentence(o, today);
  return `<h2>実績の1枚</h2><p class="note">自治体の公募に書く、過去の参加企業の数と商談の件数。社内の記録から数える。手で足し直さない。</p>
    <div class="chips">${chip('y', '', 'すべての年度', year)}${all.years.map((y) => chip('y', y, `${y}年度`, year)).join('')}</div><div class="chips">${chip('c', '', 'すべての国', country)}${all.countries.slice(0, 8).map((c) => chip('c', c.name, c.name, country)).join('')}</div>
    <dl class="trk">${box(a.firms, '社', '参加企業')}${box(a.projects, '件', '調査')}${box(a.field.interviews + a.field.answers, '件', '聞き取り')}${box(a.field.shelves, '点', '店頭の商品')}${box(a.field.talks, '件', '小売店などとの打ち合わせ')}</dl>
    <h3>調査のあとの成果</h3><table class="trt"><thead><tr><th>成果</th><th>合計</th><th>数字が入っている調査</th></tr></thead><tbody>${RESULTS.map(([k, t, u]) => `<tr><th>${t}</th><td class="num">${a.result[k].of ? `<b>${num(a.result[k].n)}</b>${u}` : 'まだ'}</td><td class="num">${a.result[k].of}／${a.projects}件</td></tr>`).join('')}</tbody></table>
    ${a.missing.length ? `<div class="trw"><p><b>成果がまだ入っていない調査が${a.missing.length}件ある。</b>納品は終わっている。企業に聞いて、商談・見本・見積もり・成約の件数を入れる。</p><ul>${a.missing.slice(0, 8).map((m) => `<li><button type="button" class="linkbtn" data-trp="${esc(m.id)}">${esc(m.name)}</button><small>${esc([m.fy ? `${m.fy}年度` : '', m.country].filter(Boolean).join('・'))}</small></li>`).join('')}</ul>${a.missing.length > 8 ? `<p class="note">ほか${a.missing.length - 8}件</p>` : ''}</div>` : ''}
    <h3>提案書に貼る文</h3>${o.hidden ? `<p class="note">「出さない」の会社${o.hidden}社は、この文の数から外してある。</p>` : ''}${o.ask ? `<p class="trw">実績として書いてよいかの了解が、まだの調査が${o.ask}件ある。使う前に確かめ、参加企業の「編集する」で記録する。</p>` : ''}
    <textarea id="trText" rows="6" readonly>${esc(text)}</textarea><div class="row"><button type="button" class="btn primary" data-trcopy>文をコピー</button><span class="note" role="status">${esc(msg)}</span></div>
    <p class="note">応募する会社と、調査をした会社が違うときは、だれの実績かを書き分ける。</p>`;
}

const R = { ctx: null, d: null, year: '', country: '', msg: '' }; const $ = (s) => document.querySelector(s); const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
async function all(sb, table, cols, tune = (q) => q) { const out = []; for (let i = 0; i < 20; i++) { const { data, error } = await tune(sb.from(table).select(cols)).order('id').range(i * 1000, i * 1000 + 999); if (error) throw error; out.push(...data); if (data.length < 1000) break; } return out; }
async function load() {
  const { ctx } = R; if (ctx.demo) { const [p, c] = await Promise.all(['projects_sample', 'companies_sample'].map((f) => fetch(`data/${f}.json`).then((r) => r.json()))); R.d = { projects: p.projects, records: p.records, obs: p.obs, answers: p.sresp, companies: c.companies }; return; }
  const sb = ctx.sb; const [projects, records, obs, answers, companies] = await Promise.all([all(sb, 'projects', `id,client_name,country,fiscal_year,stage,company_id,outcome_next,cite,${RESULTS.map((r) => r[3]).join(',')}`), all(sb, 'research_records', 'id,project_id,kind,status', (q) => q.eq('status', '確認済み')), all(sb, 'field_observations', 'id,project_id,review_status', (q) => q.eq('review_status', '確認済み').not('project_id', 'is', null)), all(sb, 'survey_responses', 'id,project_id'), all(sb, 'companies', 'id,prefecture')]);
  R.d = { projects, records, obs, answers, companies };
}
const paint = () => { $('#recRoot').innerHTML = recordHtml(R.d, { ...R, today: today() }); };
export async function show(ctx) {
  const first = !R.ctx; R.ctx = ctx; if (!R.d) $('#recRoot').innerHTML = '<p class="note">数えている…</p>'; await load(); R.msg = ''; paint(); if (!first) return;
  $('#recRoot').addEventListener('click', async (e) => {
    const t = e.target.closest('[data-try],[data-trc],[data-trp],[data-trcopy]'); if (!t) return; const d = t.dataset;
    if ('try' in d) R.year = d.try; else if ('trc' in d) R.country = d.trc; else if ('trp' in d) { (await import('./projects.js')).pick(d.trp); R.ctx.go('projects'); return; }
    else { try { await navigator.clipboard.writeText($('#trText').value); R.msg = 'コピーした。'; } catch { $('#trText').select(); R.msg = '選んだので、コピーする。'; } }
    paint();
  });
}
