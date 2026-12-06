// わたしの活動（v24・学生アプリ）：活動の数字・身についたこと・自分の振り返り（状況→課題→行動→結果）・A4で書き出す
// 載せないもの：企業名（業種だけ）、調査の中身、位置、録音、写真そのもの。振り返りは本人だけが読み書きできる
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const jd = (iso) => { if (!iso) return ''; const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return `${y}年${m}月${d}日`; };
const n0 = (v) => Number(v || 0);

export const KINDS = ['インタビュー', '店頭調査', '机上調査'];
export const REFL = [
  ['situation', '状況', 400, 'どこで・何のために・どんな立場で活動したか', '例：タイ・バンコクで、日本の食品メーカーの海外進出に向けた市場調査を3週間行った'],
  ['task', '課題', 400, '何が難しかったか・何を目指したか', '例：現地の消費者の本音を、タイ語が話せない中で集める必要があった'],
  ['action', '行動', 600, '自分で考えて工夫したこと（いちばん大事）', '例：タイ語の質問票を作り、スーパーの前で1日20人に声をかけた。断られた理由を毎晩見直して聞き方を変えた'],
  ['result', '結果', 400, '数字と、学んだこと', '例：3週間で聞き取り60人・値札40枚を集め、報告書の「消費者の評価」を埋めた。相手に合わせて伝え方を変える大切さを学んだ'],
];

const sumKinds = (a) => KINDS.reduce((t, k) => t + n0(a.records?.[k]?.all), 0);
const okKinds = (a) => KINDS.reduce((t, k) => t + n0(a.records?.[k]?.ok), 0);

// 活動から「身についたこと」の札を作る
export function skills(a) {
  const r = (k) => n0(a.records?.[k]?.all); const out = [];
  if ((a.countries || []).length) out.push(`${a.countries.join('・')}での実地調査`);
  if (r('インタビュー')) out.push('現地での聞き取り（インタビュー）');
  if (n0(a.survey_answers)) out.push('現地の言葉の質問票での調査');
  if (r('店頭調査') || n0(a.photos?.all)) out.push('店頭・価格の調査');
  if (r('机上調査')) out.push('情報の収集と整理（机上調査）');
  if (n0(a.assignments?.on_time)) out.push('期限を守った課題の遂行');
  if (n0(a.reports) >= 10) out.push('毎日の報告の継続');
  return out;
}

// 数字の一行（ES・A4 に使う）
export function numbersLine(a) {
  const parts = [];
  if (n0(a.active_days)) parts.push(`活動${a.active_days}日`);
  for (const k of KINDS) if (n0(a.records?.[k]?.all)) parts.push(`${k}${a.records[k].all}件`);
  if (n0(a.photos?.all)) parts.push(`値札の写真${a.photos.all}枚（${a.stores || 0}店）`);
  if (n0(a.survey_answers)) parts.push(`質問票の回答${a.survey_answers}人`);
  if (n0(a.assignments?.all)) parts.push(`運営からの課題${a.assignments.all}件のうち期限内に${a.assignments.on_time}件`);
  return parts.join('・');
}

export function activityHtml(a, refl) {
  if (!a) return '<section class="card"><h2>わたしの活動</h2><p class="note">読み込んでいます。</p></section>';
  const tile = (num, label, sub = '') => `<div class="mt"><b>${esc(num)}</b><span>${esc(label)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
  const sk = skills(a);
  return `<section class="card myact" aria-label="わたしの活動"><h2>わたしの活動</h2>
    <p class="note">${esc((a.countries || []).join('・') || '国はまだありません')}${(a.cities || []).length ? `（${esc(a.cities.join('・'))}）` : ''}${a.first_day ? `　${esc(jd(a.first_day))}〜${esc(jd(a.last_day))}` : ''}</p>
    <div class="mtiles">${tile(`${n0(a.active_days)}日`, '活動した日')}${tile(`${sumKinds(a)}件`, '調査の記録', `運営が確認 ${okKinds(a)}件`)}${tile(`${n0(a.photos?.all)}枚`, '値札の写真', `${n0(a.stores)}店`)}${tile(`${n0(a.survey_answers)}人`, '質問票の回答')}${tile(`${n0(a.reports)}日`, '毎日の報告')}${tile(`${n0(a.assignments?.on_time)}/${n0(a.assignments?.all)}`, '課題を期限内に')}</div>
    <table class="mkinds"><thead><tr><th>種類</th><th>記録</th><th>運営が確認</th></tr></thead><tbody>${KINDS.map((k) => `<tr><td>${k}</td><td class="num">${n0(a.records?.[k]?.all)}</td><td class="num">${n0(a.records?.[k]?.ok)}</td></tr>`).join('')}</tbody></table>
    <p class="mlabel">担当した企業の業種（${n0(a.companies)}社・企業名は載せません）</p><p>${(a.industries || []).map((x) => `<span class="chip2">${esc(x)}</span>`).join(' ') || '—'}</p>
    <p class="mlabel">身についたこと</p><p>${sk.map((x) => `<span class="chip2 sk">${esc(x)}</span>`).join(' ') || '<span class="note">活動すると、ここに増えていきます</span>'}</p></section>
  <section class="card" aria-label="自分の振り返り"><h2>自分の振り返り（就活のガクチカの形）</h2>
    <p class="note">状況 → 課題 → 行動 → 結果 の順に、自分の言葉で書きます。<b>企業名や調査の中身（分かったこと・価格）は書かない</b>でください（企業から預かった情報のため）。ここに書いた文は、運営にも見えません。</p>
    ${REFL.map(([k, label, max, hint, ex]) => `<label class="f" for="rf_${k}">${label}<small>　${esc(hint)}</small></label>
      <textarea id="rf_${k}" data-rf="${k}" rows="${k === 'action' ? 5 : 3}" maxlength="${max}" placeholder="${esc(ex)}">${esc(refl?.[k] || '')}</textarea><p class="cnt" data-cnt="${k}">${(refl?.[k] || '').length}/${max}</p>`).join('')}
    <p class="note">数字を使うと伝わります：${esc(numbersLine(a) || 'まだ記録がありません')}</p>
    <div class="row"><button type="button" class="btn primary" data-rfsave>保存する</button><span class="msg" id="rfMsg" role="status"></span></div></section>
  <section class="card" aria-label="書き出す"><h2>書き出す</h2>
    <p class="note">就活のときに、A4 1枚の「活動のまとめ」として印刷・PDFにできます。エントリーシートに貼る文もコピーできます。誰に見せるかは自分で決めてください。</p>
    <div class="row"><button type="button" class="btn" data-myprint>A4で開く（印刷・PDF）</button><button type="button" class="btn" data-mycopy>ESに貼る文をコピー</button></div></section>`;
}

export function esText(a, refl) {
  const lines = REFL.map(([k, label]) => (refl?.[k] ? `【${label}】${refl[k]}` : '')).filter(Boolean);
  const num = numbersLine(a);
  return [...lines, num ? `（活動の記録：${num}）` : ''].filter(Boolean).join('\n');
}

export function openPortfolio(a, refl, name) {
  const w = window.open('', '_blank'); if (!w) return false;
  const sk = skills(a);
  const rows = REFL.map(([k, label]) => `<tr><th>${label}</th><td>${refl?.[k] ? esc(refl[k]).replace(/\n/g, '<br>') : '<span class="muted">（未記入）</span>'}</td></tr>`).join('');
  w.document.write(`<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>活動のまとめ｜${esc(name)}</title><style>
    @page{size:A4;margin:15mm}body{margin:0;font:11pt/1.65 "Hiragino Sans","Yu Gothic","Noto Sans JP",sans-serif;color:#1F2433}
    .bar{padding:8px 16px;border-bottom:1px solid #ddd}.bar button{font:inherit;font-weight:700;padding:6px 14px;border:2px solid #1F2433;border-radius:999px;background:#fff}
    @media print{.bar{display:none}.wrap{padding:0}}.wrap{max-width:180mm;margin:0 auto;padding:10mm 0}
    h1{font-size:18pt;margin:0}.sub{color:#555;margin:1mm 0 5mm}h2{font-size:12.5pt;border-left:5px solid #73D1F5;padding-left:3mm;margin:6mm 0 2mm}
    .tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:3mm}.tiles div{border:1.5px solid #1F2433;border-radius:2mm;padding:2mm 3mm}.tiles b{font-size:16pt;display:block}.tiles span{font-size:9.5pt}
    table{width:100%;border-collapse:collapse;font-size:10.5pt}th,td{border:1px solid #bbb;padding:2mm 3mm;text-align:left;vertical-align:top}th{background:#EEF4FB;width:18%;white-space:nowrap}
    .chip{display:inline-block;border:1px solid #2F6FED;color:#1F4FB8;border-radius:999px;padding:0 3mm;margin:0 1mm 1mm 0;font-size:9.5pt}.muted{color:#888}.foot{font-size:9pt;color:#555;margin-top:5mm}
  </style></head><body><div class="bar"><button onclick="print()">印刷・PDFで保存</button></div><div class="wrap">
    <h1>海外市場調査の活動のまとめ</h1><p class="sub">${esc(name)}　｜　${esc((a.countries || []).join('・'))}${(a.cities || []).length ? `（${esc(a.cities.join('・'))}）` : ''}${a.first_day ? `　${esc(jd(a.first_day))}〜${esc(jd(a.last_day))}` : ''}</p>
    <h2>活動の数字</h2><div class="tiles">
      <div><b>${n0(a.active_days)}日</b><span>活動した日</span></div><div><b>${sumKinds(a)}件</b><span>調査の記録（運営が確認 ${okKinds(a)}件）</span></div><div><b>${n0(a.survey_answers)}人</b><span>現地の質問票の回答</span></div>
      <div><b>${n0(a.photos?.all)}枚</b><span>店頭の値札の写真（${n0(a.stores)}店）</span></div><div><b>${n0(a.reports)}日</b><span>毎日の活動報告</span></div><div><b>${n0(a.assignments?.on_time)}/${n0(a.assignments?.all)}</b><span>運営からの課題を期限内に</span></div></div>
    <p>${KINDS.map((k) => `${k} ${n0(a.records?.[k]?.all)}件`).join('　')}</p>
    <h2>担当した企業の業種（${n0(a.companies)}社）</h2><p>${(a.industries || []).map(esc).join('・') || '—'}</p>
    <h2>身についたこと</h2><p>${sk.map((x) => `<span class="chip">${esc(x)}</span>`).join('') || '—'}</p>
    <h2>自分の振り返り</h2><table>${rows}</table>
    <p class="foot">数字は、調査アプリ「CrossBorder for Student」の記録から自動で集めたものです（「運営が確認」は、運営が内容を確かめた件数）。企業名と調査の中身は、企業から預かった情報のため載せていません。作成日 ${esc(jd(new Date().toISOString()))}</p>
  </div></body></html>`);
  w.document.close(); return true;
}
