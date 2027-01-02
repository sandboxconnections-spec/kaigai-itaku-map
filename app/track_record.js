// 実績の1枚（v59）：自治体の公募に書く「過去の参加企業の数・商談の件数」を、社内の記録から数える
// 決まり：空欄を0件と数えない・確認済みの記録だけを数える・「出さない」会社は外に書く数から外す・社名は「社名も」の会社だけ
// 計算と画面の組み立て、読み込み（show）。試験：supabase/checks/track_record_check.mjs
import { esc } from './worldmap.js';
import { resultAsk } from './after.js';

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
    missing: done.filter(isLeft).map((p) => ({ id: p.id, name: p.client_name, fy: p.fiscal_year, country: p.country })), ask: done.filter((p) => !p.cite).length, names: [...new Set(ps.filter((p) => p.cite === '社名も').map((p) => p.client_name))] };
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

/* ---------- まとめて入れる ---------- */
const CITE = [['', 'まだ聞いていない'], ['社名も', '社名も書いてよい'], ['数字だけ', '数字だけならよい'], ['出さない', '出さない']];
const isLeft = (p) => RESULTS.every(([, , , col]) => empty(p[col])) && empty(p.outcome_next);
/** 納品が終わった調査。まだのものを先に、新しい年度から */
export const bulkRows = (d, { year = '' } = {}) => rowsOf(d.projects).filter((p) => p.stage === '納品完了' && (!year || +p.fiscal_year === +year)).map((p) => ({ ...p, left: isLeft(p) })).sort((a, b) => b.left - a.left || (b.fiscal_year || 0) - (a.fiscal_year || 0) || String(a.client_name).localeCompare(String(b.client_name), 'ja'));
/** 欄の文字 → 保存する値。空は「まだ」（null）。決めた欄のほかは直さない */
export function cleanCell(k, raw) {
  if (k === 'cite') return CITE.some(([v]) => v === raw) ? { v: raw } : { err: '決めた言葉から選ぶ' }; if (!RESULTS.some(([x]) => x === k)) return { err: 'この欄は直せない' };
  const t = String(raw ?? '').normalize('NFKC').replace(/[,\s]/g, '').replace(/(件|万円)$/, ''); if (!t) return { v: null }; const n = Number(t); if (!Number.isFinite(n) || n < 0 || n > 1e7) return { err: '0以上の数字で入れる' }; return k !== 'trade' && !Number.isInteger(n) ? { err: '件数は整数で入れる' } : { v: n };
}
const colOf = (k) => (k === 'cite' ? 'cite' : RESULTS.find(([x]) => x === k)[3]);
export function bulkHtml(d, { year = '', msg = '', max = 20 } = {}) {
  const l = bulkRows(d, { year }), left = l.filter((x) => x.left).length; const ys = [...new Set(bulkRows(d).map((p) => +p.fiscal_year).filter(Boolean))].sort();
  return `<h2>成果をまとめて入れる<small>まだ ${left}件／納品 ${l.length}件</small></h2><p class="note">納品が終わった調査の、その後。企業に聞いて、分かったものから入れる。入れた所から自動で残る。</p>
    <div class="chips">${[['', 'すべての年度'], ...ys.map((y) => [y, `${y}年度`])].map(([v, t]) => `<button type="button" class="chip" data-try="${v}" aria-pressed="${String(year) === String(v)}">${t}</button>`).join('')}</div>${msg ? `<p class="csnote" role="status">${esc(msg)}</p>` : ''}
    <ul class="trb">${l.slice(0, max).map((p) => `<li data-trr="${esc(p.id)}" class="${p.left ? 'left' : ''}"><div class="trh"><button type="button" class="linkbtn" data-trp="${esc(p.id)}">${esc(p.client_name)}</button><span class="tag money trl">まだ</span><small>${esc([p.fiscal_year ? `${p.fiscal_year}年度` : '', p.country, p.product_name].filter(Boolean).join('・'))}</small></div>
      <div class="trf">${RESULTS.map(([k, t, u, col]) => `<label class="f">${t.replace(/の(送付|依頼)$/, '')}（${u}）<input type="text" inputmode="decimal" data-trk="${k}" value="${esc(p[col] ?? '')}"></label>`).join('')}<label class="f">実績に書いてよいか<select data-trk="cite">${CITE.map(([v, t]) => `<option value="${v}"${v === (p.cite || '') ? ' selected' : ''}>${t}</option>`).join('')}</select></label></div>
      <div class="row">${p.left ? '<button type="button" class="btn sm" data-trzero>商談は無かった</button>' : ''}<button type="button" class="btn sm ghost" data-trask>聞く文をコピー</button><span class="note" data-trsay role="status"></span></div></li>`).join('')}</ul>
    ${l.length > max ? `<button type="button" class="btn" data-trmore>つづきを見る（あと${l.length - max}件）</button>` : ''}<div class="row"><button type="button" class="btn" data-trbulk>実績の1枚に戻る</button></div>`;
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
    ${a.missing.length ? `<div class="trw"><p><b>成果がまだ入っていない調査が${a.missing.length}件ある。</b>納品は終わっている。企業に聞いて、商談・見本・見積もり・成約の件数を入れる。</p><ul>${a.missing.slice(0, 8).map((m) => `<li><button type="button" class="linkbtn" data-trp="${esc(m.id)}">${esc(m.name)}</button><small>${esc([m.fy ? `${m.fy}年度` : '', m.country].filter(Boolean).join('・'))}</small></li>`).join('')}</ul>${a.missing.length > 8 ? `<p>ほか${a.missing.length - 8}件</p>` : ''}<button type="button" class="btn" data-trbulk>表でまとめて入れる</button></div>` : a.done ? '<button type="button" class="btn" data-trbulk>成果を表で直す</button>' : ''}
    <h3>提案書に貼る文</h3>${o.hidden ? `<p class="note">「出さない」の会社${o.hidden}社は、この文の数から外してある。</p>` : ''}${o.ask ? `<p class="trw">実績として書いてよいかの了解が、まだの調査が${o.ask}件ある。使う前に確かめ、参加企業の「編集する」で記録する。</p>` : ''}
    <textarea id="trText" rows="6" readonly>${esc(text)}</textarea><div class="row"><button type="button" class="btn primary" data-trcopy>文をコピー</button><span class="note" role="status">${esc(msg)}</span></div>
    <p class="note">応募する会社と、調査をした会社が違うときは、だれの実績かを書き分ける。</p>`;
}

const R = { ctx: null, d: null, year: '', country: '', msg: '', bulk: false, max: 20 }; const $ = (s) => document.querySelector(s); const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
async function all(sb, table, cols, tune = (q) => q) { const out = []; for (let i = 0; i < 20; i++) { const { data, error } = await tune(sb.from(table).select(cols)).order('id').range(i * 1000, i * 1000 + 999); if (error) throw error; out.push(...data); if (data.length < 1000) break; } return out; }
const lsGet = () => { try { return JSON.parse(localStorage.getItem('track:edits')) || {}; } catch { return {}; } };
/** 1つの欄を残す。だめなら、元の値のまま理由を出す */
async function saveCell(li, k, raw) {
  const p = R.d.projects.find((x) => x.id === li.dataset.trr), say = li.querySelector('[data-trsay]'); const c = cleanCell(k, raw); if (c.err) { say.textContent = c.err; return false; } const col = colOf(k); if ((p[col] ?? '') === (c.v ?? '')) return true; say.textContent = '保存中…';
  try { if (R.ctx.demo) { const o = lsGet(); o[p.id] = { ...(o[p.id] || {}), [col]: c.v }; localStorage.setItem('track:edits', JSON.stringify(o)); } else { const { data, error } = await R.ctx.sb.from('projects').update({ [col]: c.v }).eq('id', p.id).select('id'); if (error) throw error; if (!data.length) throw new Error('直せる権限がない'); } p[col] = c.v; say.textContent = '残した'; li.classList.toggle('left', isLeft(p)); return true; }
  catch (e) { say.textContent = `残せなかった：${e.message}`; return false; }
}
async function load() {
  const { ctx } = R; if (ctx.demo) { const [p, c] = await Promise.all(['projects_sample', 'companies_sample'].map((f) => fetch(`data/${f}.json`).then((r) => r.json()))); const own = lsGet(); R.d = { projects: p.projects.map((x) => ({ ...x, ...(own[x.id] || {}) })), records: p.records, obs: p.obs, answers: p.sresp, companies: c.companies }; return; }
  const sb = ctx.sb; const [projects, records, obs, answers, companies] = await Promise.all([all(sb, 'projects', `id,client_name,product_name,country,fiscal_year,stage,company_id,outcome_next,cite,${RESULTS.map((r) => r[3]).join(',')}`), all(sb, 'research_records', 'id,project_id,kind,status', (q) => q.eq('status', '確認済み')), all(sb, 'field_observations', 'id,project_id,review_status', (q) => q.eq('review_status', '確認済み').not('project_id', 'is', null)), all(sb, 'survey_responses', 'id,project_id'), all(sb, 'companies', 'id,prefecture')]);
  R.d = { projects, records, obs, answers, companies };
}
const paint = () => { $('#recRoot').innerHTML = R.bulk ? bulkHtml(R.d, R) : recordHtml(R.d, { ...R, today: today() }); };
export async function show(ctx) {
  const first = !R.ctx; R.ctx = ctx; if (!R.d) $('#recRoot').innerHTML = '<p class="note">数えている…</p>'; await load(); R.msg = ''; paint(); if (!first) return;
  $('#recRoot').addEventListener('click', async (e) => {
    const t = e.target.closest('[data-try],[data-trc],[data-trp],[data-trcopy],[data-trbulk],[data-trmore],[data-trzero],[data-trask]'); if (!t) return; const d = t.dataset, li = t.closest('[data-trr]');
    if ('trzero' in d) { if (await saveCell(li, 'meetings', '0')) { li.querySelector('[data-trk="meetings"]').value = '0'; t.remove(); } return; }
    if ('trask' in d) { const text = resultAsk(R.d.projects.find((x) => x.id === li.dataset.trr)); try { await navigator.clipboard.writeText(text); li.querySelector('[data-trsay]').textContent = 'コピーした。宛名を足して、人が送る'; } catch { li.querySelector('[data-trsay]').textContent = 'コピーできなかった'; } return; }
    if ('trbulk' in d) { R.bulk = !R.bulk; R.max = 20; R.msg = ''; paint(); $('#recRoot').scrollIntoView({ block: 'start' }); return; } if ('trmore' in d) { R.max += 40; paint(); return; }
    if ('try' in d) R.year = d.try; else if ('trc' in d) R.country = d.trc; else if ('trp' in d) { (await import('./projects.js')).pick(d.trp); R.ctx.go('projects'); return; }
    else { try { await navigator.clipboard.writeText($('#trText').value); R.msg = 'コピーした。'; } catch { $('#trText').select(); R.msg = '選んだので、コピーする。'; } }
    paint();
  });
  $('#recRoot').addEventListener('change', (e) => { const k = e.target.dataset.trk; if (k) saveCell(e.target.closest('[data-trr]'), k, e.target.value); });
}
