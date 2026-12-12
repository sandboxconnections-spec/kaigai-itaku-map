// 企業を1社1つで選ぶ部品（v32）
//   projects の1行は「ある企業の、ある年度・ある国の調査」。選ぶ欄には企業を1つだけ出し、そのあと年度と国を選ぶ
//   企業とのつながり（projects.company_id）がまだ無い行は、企業名をそろえて同じ企業とみなす（本番のまとめが終わる前でも動く）
import { esc } from './worldmap.js';
import { norm } from './passage_map.mjs';

// 今の年度（日本時間・4月はじまり）。データベースの current_fy() と同じ
export function curFY() { const t = new Date(Date.now() + 9 * 3600e3).toISOString(); const y = +t.slice(0, 4); return +t.slice(5, 7) >= 4 ? y : y - 1; }
export { norm };

// 企業ごとにまとめる → [{ key, id（companies.id・まだ無ければ ''）, name, surveys（新しい年度が先） }]（企業名の順）
export function groupByCompany(projects, companies = []) {
  const byId = new Map(companies.map((c) => [c.id, c]));
  const byNorm = new Map(companies.filter((c) => c.name).map((c) => [c.name_norm || norm(c.name), c]));
  const m = new Map();
  for (const p of projects) {
    const n = norm(p.client_name); const c = byId.get(p.company_id) || (p.company_id ? null : byNorm.get(n)) || null;
    const id = p.company_id || ''; const key = c ? c.id : id || `n:${n || p.id}`;
    if (!m.has(key)) m.set(key, { key, id: '', name: c?.name || '', surveys: [] });
    const g = m.get(key); g.id = g.id || id; g.surveys.push(p);
  }
  for (const g of m.values()) { g.surveys.sort((a, b) => (b.fiscal_year || 0) - (a.fiscal_year || 0) || String(a.country || '').localeCompare(String(b.country || ''), 'ja')); g.name = g.name || g.surveys[0].client_name; }
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'ja'));
}
// 調査の名前：「2026年度 タイ」。同じ年度・同じ国の調査が2つあるときだけ、商品名を足す
export function surveyLabel(p, g) {
  const twin = g && g.surveys.some((x) => x.id !== p.id && x.fiscal_year === p.fiscal_year && (x.country || '') === (p.country || ''));
  return `${p.fiscal_year ? `${p.fiscal_year}年度` : '年度なし'} ${p.country || '国未定'}${twin ? `・${p.product_name || '商品未記入'}` : ''}`;
}
// 企業を選んだとき、最初に出す調査：今年度 → いちばん新しい年度
export function firstSurvey(g) { const fy = curFY(); return g.surveys.find((p) => p.fiscal_year === fy) || g.surveys.find((p) => (p.fiscal_year || 0) < fy) || g.surveys[0]; }

// 選ぶ欄2つ（企業／年度と国）。id は「年度と国」の欄に付く＝その値が projects.id。企業の欄の id は `${id}Co`
const REG = new Map();
const surveyOpts = (g, value) => (g ? g.surveys.map((p) => `<option value="${esc(p.id)}"${p.id === value ? ' selected' : ''}>${esc(surveyLabel(p, g))}</option>`).join('') : '<option value=""></option>');
export function pickerHtml({ id, projects, companies = [], value = '', required = false, empty = '選ぶ' }) {
  const gs = groupByCompany(projects, companies); REG.set(id, gs);
  const cur = value ? gs.find((g) => g.surveys.some((p) => p.id === value)) : null;
  return `<span class="copick"><select id="${id}Co" data-cosel="${id}"${required ? ' required' : ''}><option value="">${esc(empty)}</option>${gs.map((g) => `<option value="${esc(g.key)}"${g === cur ? ' selected' : ''}>${esc(g.name)}</option>`).join('')}</select><select id="${id}" aria-label="年度と国"${cur ? '' : ' hidden'}>${surveyOpts(cur, value)}</select></span>`;
}
// 企業を変えたら「年度と国」を入れ替え、その欄が変わったことにする（今までの画面の処理がそのまま動く）
if (typeof document !== 'undefined') document.addEventListener('change', (e) => {
  const co = e.target.closest?.('[data-cosel]'); if (!co) return;
  e.stopPropagation();
  const sv = co.parentElement.querySelector(`#${co.dataset.cosel}`); const g = (REG.get(co.dataset.cosel) || []).find((x) => x.key === co.value);
  sv.innerHTML = surveyOpts(g, g ? firstSurvey(g).id : ''); sv.hidden = !g;
  sv.dispatchEvent(new Event('change', { bubbles: true }));
}, true);
