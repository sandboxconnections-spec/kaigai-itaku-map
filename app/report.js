// 調査報告書の下書き（提案5）：報告書の項目の順に、確認済みの材料だけを並べる
//   材料：調査の記録（確認済み）・店頭の値札（確認済み）・聞き取り票の集計・概況ブリーフ（確認済み）
//   空の項目は赤で「材料がまだない」と出す（そのまま企業に出さない。運営が読み、文を整えてから出す）
//   出力：画面で開いて印刷（PDF）・文をコピー（Word・Google ドキュメントに貼る）
//   載せないもの：学生の表示名、位置、録音、写真のリンク、相手の氏名や連絡先（そもそも持たない）
import { esc } from './worldmap.js';
import { renderBody } from './brief.js';
import { summarize, optLabelJa, LANGS } from './survey_core.js';

const KIND_ORDER = { 机上調査: 1, 店頭調査: 2, インタビュー: 3, やり取り: 4, 打ち合わせ: 5 };
const md = (iso) => (iso ? `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}` : '');
const num = (v) => (v == null ? '—' : Number(v).toLocaleString('ja-JP', { maximumFractionDigits: 2 }));
const median = (a) => { const v = [...a].sort((x, y) => x - y); const m = v.length >> 1; return v.length ? (v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2) : null; };
// 概況ブリーフの種類 → 報告書の営業資料の行き先
const BRIEF_DECK = { 国の概況: '国の概況', '業界・商品': 'ターゲット市場', 企業: '競合・価格' };

// 材料を項目ごとに集める（関数は社内ツールの数え方と同じものを受け取る）
export function assemble({ project, items, records, obs, surveys, sresp, briefs, itemOf, obsItemOf }) {
  const recs = records.filter((r) => r.project_id === project.id && r.status === '確認済み');
  const ob = obs.filter((o) => o.project_id === project.id && o.review_status === '確認済み');
  const sv = surveys.filter((s) => s.project_id === project.id && s.report_item_id);
  const bf = briefs.filter((b) => b.project_id === project.id && b.status === '確認済み');
  const used = new Set();
  const sections = items.map((it) => {
    const r = recs.filter((x) => itemOf(x) === it.id).sort((a, b) => (KIND_ORDER[a.kind] || 9) - (KIND_ORDER[b.kind] || 9) || (a.recorded_on || '').localeCompare(b.recorded_on || ''));
    const o = ob.filter((x) => obsItemOf(x) === it.id);
    const s = sv.filter((x) => x.report_item_id === it.id);
    const b = it.deck_section ? bf.filter((x) => BRIEF_DECK[x.topic_kind] === it.deck_section && !used.has(x.id)) : [];
    b.forEach((x) => used.add(x.id));
    const hyp = /仮説/.test(it.name) && project.hypothesis ? project.hypothesis : '';   // 「調査の目的と仮説」は参加企業に書いた仮説を使う
    const n = r.length + o.length + s.reduce((a, x) => a + sresp.filter((y) => y.survey_id === x.id).length, 0) + b.length + (hyp ? 1 : 0);
    return { it, recs: r, obs: o, surveys: s, briefs: b, hyp, n };
  });
  return { project, sections, sresp, filled: sections.filter((x) => x.n > 0).length, total: sections.length };
}

function priceTableHtml(o) {
  if (!o.length) return '';
  const cur = [...new Set(o.filter((x) => x.price != null).map((x) => x.currency || '（通貨なし）'))];
  const stats = cur.map((c) => { const v = o.filter((x) => x.price != null && (x.currency || '（通貨なし）') === c).map((x) => +x.price); return `${c}：${v.length}件・最安 ${num(Math.min(...v))}・中央 ${num(median(v))}・最高 ${num(Math.max(...v))}`; });
  return `<p class="rp-k">店頭の価格（${o.length}件・${new Set(o.map((x) => x.store).filter(Boolean)).size}店）</p><p>${stats.map(esc).join('<br>')}</p>
    <table><thead><tr><th>商品</th><th>ブランド</th><th>お店</th><th>価格</th><th>通貨</th></tr></thead><tbody>${o.slice().sort((a, b) => (a.currency || '').localeCompare(b.currency || '') || (a.price ?? 1e15) - (b.price ?? 1e15))
      .map((x) => `<tr><td>${esc(x.product_name || '（読めず）')}</td><td>${esc(x.brand || '—')}</td><td>${esc(x.store || '—')}</td><td class="num">${num(x.price)}</td><td>${esc(x.currency || '—')}</td></tr>`).join('')}</tbody></table>`;
}
function surveyHtml(s, sresp) {
  const sum = summarize(s, sresp); if (!sum.n) return '';
  return `<p class="rp-k">聞き取り票「${esc(s.title)}」（${esc(LANGS[s.lang] || '')}・回答 ${sum.n}人）</p><table><thead><tr><th>質問</th><th>人数</th><th>結果</th></tr></thead><tbody>${sum.qs.map(({ q, n, dist, mean, yes }) => `<tr><td>${esc(q.ja)}</td><td class="num">${n}</td><td>${mean != null ? `平均 ${mean.toFixed(1)}／5　` : ''}${yes != null ? `はい ${Math.round(yes * 100)}%　` : ''}${dist.map((c, k) => `${esc(optLabelJa(q, k + 1))} ${c}`).join('・')}</td></tr>`).join('')}</tbody></table>`;
}
const recLine = (r, n) => `<li><span class="rp-tag">${esc(r.kind)}${r.target ? `・${esc(r.target)}` : ''}</span>${esc(r.findings || '').replace(/\n/g, '<br>')}${r.quotes ? `<br><q>${esc(r.quotes)}</q>` : ''}
  <sup class="rp-ref">[${n}]</sup></li>`;

export function reportHtml(A, { briefIdPrefix = 'rpb' } = {}) {
  const p = A.project; const refs = []; const ref = (r) => { refs.push(r); return refs.length; };
  const body = A.sections.map(({ it, recs, obs, surveys, briefs, hyp, n }, i) => `<section class="rp-sec${n ? '' : ' rp-empty'}"><h2>${i + 1}. ${esc(it.name)}</h2>
    ${n ? '' : `<p class="rp-miss">材料がまだない（${esc(it.hint || '')}）。報告書の埋まり具合から学生に課題を出す。</p>`}
    ${hyp ? `<p class="rp-hyp"><b>確かめたい仮説</b>　${esc(hyp)}</p>` : ''}
    ${briefs.map((b) => `<div class="rp-brief"><p class="rp-k">概況ブリーフ（AIの下書き・運営が確認済み）：${esc(b.subject || b.country || '')}</p>${renderBody(b.body, { idPrefix: `${briefIdPrefix}${b.id}` })}</div>`).join('')}
    ${recs.length ? `<ul class="rp-recs">${recs.map((r) => recLine(r, ref(r))).join('')}</ul>` : ''}
    ${priceTableHtml(obs)}${surveys.map((s) => surveyHtml(s, A.sresp || [])).join('')}</section>`).join('');
  const src = refs.length ? `<section class="rp-sec rp-src"><h2>出典（調査の記録）</h2><table><thead><tr><th>No.</th><th>日付</th><th>種類</th><th>場所</th><th>相手の属性</th></tr></thead><tbody>${refs.map((r, k) => `<tr><td>${k + 1}</td><td>${esc(r.recorded_on || '')}</td><td>${esc(r.kind)}</td><td>${esc([r.country, r.city, r.place].filter(Boolean).join('・'))}</td><td>${esc(r.respondent || '—')}</td></tr>`).join('')}</tbody></table></section>` : '';
  return `<header class="rp-cover"><p class="rp-draft">下書き（運営が読み、文を整えてから企業に出す）</p><h1>${esc(p.client_name)} 様　海外市場調査 報告書</h1>
    <p>${esc(p.product_name || '')}${p.country ? `｜${esc(p.country)}${p.city ? `・${esc(p.city)}` : ''}` : ''}</p>
    <p class="rp-meta">材料のある項目 ${A.filled}／${A.total}　作成 ${new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10)}　まるごと海外事業部（合同会社SandBoxConnections）</p>
</header>${body}${src}`;
}

// 貼り付け用の文（見出しと箇条書き）
export function reportText(A) {
  const out = [`${A.project.client_name} 様　海外市場調査 報告書（下書き）`, ''];
  A.sections.forEach(({ it, recs, obs, surveys, briefs, hyp, n }, i) => {
    out.push(`${i + 1}. ${it.name}`);
    if (!n) out.push('  （材料がまだない）');
    if (hyp) out.push(`  ・確かめたい仮説：${hyp}`);
    for (const b of briefs) out.push(`  ・概況ブリーフ：${(b.body?.blocks || []).map((x) => x.text || '').join('').replace(/\n+/g, ' ').trim().slice(0, 400)}`);
    for (const r of recs) out.push(`  ・［${r.kind}］${String(r.findings || '').replace(/\n+/g, ' ')}${r.quotes ? `「${r.quotes}」` : ''}`);
    if (obs.length) out.push(`  ・店頭の価格 ${obs.length}件：` + obs.map((x) => `${x.product_name || '（読めず）'} ${num(x.price)}${x.currency || ''}（${x.store || 'お店不明'}）`).join('／'));
    for (const s of surveys) { const sum = summarize(s, A.sresp || []); if (sum.n) out.push(`  ・聞き取り票「${s.title}」${sum.n}人：` + sum.qs.map(({ q, mean, yes, dist }) => `${q.ja} ${mean != null ? `平均${mean.toFixed(1)}` : yes != null ? `はい${Math.round(yes * 100)}%` : dist.map((c, k) => `${optLabelJa(q, k + 1)}${c}`).join('・')}`).join('／')); }
    out.push('');
  });
  return out.join('\n');
}

const CSS = `@page{size:A4;margin:16mm 15mm}body{font:11pt/1.65 "Zen Kaku Gothic New","Hiragino Sans","Yu Gothic",sans-serif;color:#1F2433;margin:0}
.rp-bar{position:sticky;top:0;background:#fff;border-bottom:1px solid #ddd;padding:8px 16px;display:flex;gap:8px;align-items:center;z-index:2}
.rp-bar button{font:inherit;font-weight:700;padding:6px 14px;border:2px solid #1F2433;border-radius:999px;background:#fff;cursor:pointer}
.rp-wrap{max-width:180mm;margin:0 auto;padding:12mm 0}
@media print{.rp-bar{display:none}.rp-wrap{padding:0}.rp-sec{break-inside:auto}h2{break-after:avoid}}
.rp-cover{border-bottom:3px solid #1F2433;padding-bottom:6mm;margin-bottom:6mm}.rp-cover h1{font-size:20pt;margin:2mm 0}
.rp-draft{display:inline-block;background:#B3261E;color:#fff;font-weight:700;padding:1mm 3mm;border-radius:1mm;font-size:9.5pt;margin:0}
.rp-meta{color:#555;font-size:9.5pt}.rp-hyp{background:#F3F5F9;padding:3mm;border-radius:2mm}
h2{font-size:14pt;border-left:5px solid #73D1F5;padding-left:3mm;margin:7mm 0 2mm}
.rp-empty h2{border-left-color:#B3261E}.rp-miss{color:#B3261E;font-weight:700}
.rp-k{font-weight:700;margin:3mm 0 1mm}.rp-recs{padding-left:5mm}.rp-recs li{margin:1.5mm 0}
.rp-tag{display:inline-block;font-size:8.5pt;background:#E8F0FE;color:#1F4FB8;border-radius:1mm;padding:0 1.5mm;margin-right:2mm}
.rp-ref{color:#2F6FED;font-size:8pt}q{color:#444}
table{width:100%;border-collapse:collapse;font-size:9.5pt;margin:2mm 0}th,td{border:1px solid #bbb;padding:1.2mm 2mm;text-align:left;vertical-align:top}th{background:#EEF4FB;text-align:center}td.num{text-align:right}
.rp-brief{border:1px dashed #999;border-radius:2mm;padding:2mm 3mm;margin:2mm 0;font-size:10pt}.rp-brief h3{font-size:11pt}`;

// 新しいタブで開く（印刷 → PDF）
export function openReport(A) {
  const w = window.open('', '_blank');
  if (!w) return false;
  const text = reportText(A);
  w.document.write(`<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>報告書の下書き｜${esc(A.project.client_name)}</title><style>${CSS}</style></head><body>
    <div class="rp-bar"><button onclick="print()">印刷・PDFで保存</button><button id="rpCopy">文をコピー（Word・ドキュメントに貼る）</button><span id="rpMsg"></span></div>
    <div class="rp-wrap">${reportHtml(A)}</div>
    <script>document.getElementById('rpCopy').onclick=async()=>{try{await navigator.clipboard.writeText(${JSON.stringify(text).replace(/</g, '\\u003c')});document.getElementById('rpMsg').textContent='コピーした'}catch(e){document.getElementById('rpMsg').textContent='コピーできなかった'}};<\/script></body></html>`);
  w.document.close();
  return true;
}
