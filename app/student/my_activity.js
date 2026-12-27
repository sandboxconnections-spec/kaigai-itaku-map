// わたしの活動（v24・学生アプリ）：表と図で活動をまとめ、活動の中身を言葉の箇条書きで並べる → 自分の AI に渡して ES に使えるようにする
//   図：日ごとの活動（積み上げ棒）・活動の内訳（横棒）／表：週ごとのまとめ・運営からの課題・身についたこと（根拠つき）
//   箇条書き：日ごとに「どこで・誰に・何を・何件」したか（調べたテーマは報告書の項目の名前。企業名・商品名は「担当企業」「担当商品」）
//   書き出し：AI に渡す文（Markdown・お願いの文つき・コピー／.md）／A4（図・表・箇条書き・振り返り）／ES に貼る文
//   載せないもの：企業名・商品名・調査の中身（分かったこと・価格）・店名・位置・録音・写真そのもの。振り返りは本人だけが読み書きできる
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n0 = (v) => Number(v || 0);
const jd = (iso) => { if (!iso) return ''; const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return `${y}年${m}月${d}日`; };
const md = (iso) => { if (!iso) return ''; const [, m, d] = String(iso).slice(0, 10).split('-').map(Number); return `${m}/${d}`; };
const wd = (iso) => '日月火水木金土'[new Date(String(iso).slice(0, 10) + 'T00:00:00Z').getUTCDay()];
const addD = (iso, n) => new Date(Date.parse(String(iso).slice(0, 10) + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const LANG = { th: 'タイ語', vi: 'ベトナム語', hi: 'ヒンディー語', en: '英語' };

export const KINDS = ['インタビュー', '店頭調査', '机上調査'];
// 図の色と名前（記録の3種類＋値札の写真＋質問票の回答）
export const SERIES = [['インタビュー', '#2F6B7E'], ['店頭調査', '#7FA25C'], ['机上調査', '#8E78AE'], ['値札の写真', '#CF9B45'], ['質問票の回答', '#B4545C']];
export const REFL = [
  ['situation', '状況', 400, 'どこで・何のために・どんな立場で活動したか', '例：タイ・バンコクで、日本の食品メーカーの海外進出に向けた市場調査を3週間行った'],
  ['task', '課題', 400, '何が難しかったか・何を目指したか', '例：現地の消費者の本音を、タイ語が話せない中で集める必要があった'],
  ['action', '行動', 600, '自分で考えて工夫したこと（いちばん大事）', '例：タイ語の質問票を作り、スーパーの前で1日20人に声をかけた。断られた理由を毎晩見直して聞き方を変えた'],
  ['result', '結果', 400, '数字と、学んだこと', '例：3週間で聞き取り60人・値札40枚を集め、報告書の「消費者の評価」を埋めた。相手に合わせて伝え方を変える大切さを学んだ'],
];

const sumKinds = (a) => KINDS.reduce((t, k) => t + n0(a.records?.[k]?.all), 0);
const okKinds = (a) => KINDS.reduce((t, k) => t + n0(a.records?.[k]?.ok), 0);
const blankDay = (d) => ({ d, インタビュー: 0, 店頭調査: 0, 机上調査: 0, 値札の写真: 0, 質問票の回答: 0, report: false, items: [] });

// ---- 日ごと・週ごとにまとめる ----
export function byDay(log) {
  const m = new Map(); const get = (d) => { if (!m.has(d)) m.set(d, blankDay(d)); return m.get(d); };
  for (const r of log?.records || []) { const x = get(r.d); if (r.kind in x) x[r.kind]++; x.items.push({ t: 'rec', ...r }); }
  for (const p of log?.photos || []) { const x = get(p.d); x.値札の写真 += n0(p.n); x.items.push({ t: 'photo', ...p }); }
  for (const s of log?.surveys || []) { const x = get(s.d); x.質問票の回答 += n0(s.n); x.items.push({ t: 'survey', ...s }); }
  for (const d of log?.report_days || []) get(d).report = true;
  const days = [...m.values()].sort((a, b) => a.d.localeCompare(b.d));
  if (!days.length) return [];
  const out = []; for (let d = days[0].d; d <= days[days.length - 1].d; d = addD(d, 1)) out.push(m.get(d) || blankDay(d));   // 間の日も0で埋める
  return out;
}
export function byWeek(days) {
  const w = [];
  days.forEach((x, i) => {
    const k = Math.floor(i / 7); w[k] ??= { from: x.d, to: x.d, rec: 0, photo: 0, ans: 0, rep: 0, act: 0 }; const o = w[k];
    o.to = x.d; o.rec += x.インタビュー + x.店頭調査 + x.机上調査; o.photo += x.値札の写真; o.ans += x.質問票の回答; o.rep += x.report ? 1 : 0; o.act += (x.items.length || x.report) ? 1 : 0;
  });
  return w;
}

// ---- 図（SVG）----
const legend = (dot) => `<p class="legend">${SERIES.map(([k, c]) => `<span><i style="background:${c}"></i>${k}</span>`).join('')}${dot ? '<span><i class="dot"></i>毎日の報告</span>' : ''}</p>`;
export function dailyChart(days, { width = 340, height = 170 } = {}) {
  if (!days.length) return '<p class="note">まだ活動の記録がありません。</p>';
  const pad = { l: 26, r: 6, t: 8, b: 30 }; const W = width - pad.l - pad.r, H = height - pad.t - pad.b;
  const tot = (x) => SERIES.reduce((t, [k]) => t + x[k], 0); const max = Math.max(1, ...days.map(tot)); const nice = max <= 4 ? 4 : Math.ceil(max / 4 / (max > 40 ? 5 : 1)) * 4 * (max > 40 ? 5 : 1);   // 目盛りが整数になるように
  const bw = W / days.length; const step = days.length > 16 ? Math.ceil(days.length / 8) : days.length > 9 ? 2 : 1;
  let g = '';
  for (let k = 0; k <= 4; k++) { const v = nice * k / 4; const y = pad.t + H - H * v / nice; g += `<line x1="${pad.l}" x2="${width - pad.r}" y1="${y}" y2="${y}" stroke="#E3E7EF"/><text x="${pad.l - 4}" y="${y + 3}" font-size="11" text-anchor="end" fill="#55616B">${v}</text>`; }
  days.forEach((x, i) => {
    let y = pad.t + H; const X = pad.l + i * bw + bw * 0.15, w = Math.max(2, bw * 0.7);
    for (const [k, c] of SERIES) { if (!x[k]) continue; const h = H * x[k] / nice; y -= h; g += `<rect x="${X.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${c}"><title>${md(x.d)} ${k} ${x[k]}</title></rect>`; }
    if (x.report) g += `<circle cx="${(X + w / 2).toFixed(1)}" cy="${pad.t + H + 6}" r="2.2" fill="#27313A"><title>${md(x.d)} 毎日の報告</title></circle>`;
    if (i % step === 0) g += `<text x="${(X + w / 2).toFixed(1)}" y="${height - 6}" font-size="11" text-anchor="middle" fill="#55616B">${md(x.d)}</text>`;
  });
  return `<svg viewBox="0 0 ${width} ${height}" class="chart" role="img" aria-label="日ごとの活動の件数">${g}</svg>${legend(true)}`;
}
export function mixChart(a, { width = 340 } = {}) {
  const vals = [n0(a.records?.インタビュー?.all), n0(a.records?.店頭調査?.all), n0(a.records?.机上調査?.all), n0(a.photos?.all), n0(a.survey_answers)];
  const max = Math.max(1, ...vals); const rowH = 22; const lw = 86;
  return `<svg viewBox="0 0 ${width} ${SERIES.length * rowH + 4}" class="chart" role="img" aria-label="活動の内訳">${SERIES.map(([k, c], i) => {
    const w = (width - lw - 40) * vals[i] / max; const y = i * rowH + 4;
    return `<text x="${lw - 6}" y="${y + 13}" font-size="11" text-anchor="end" fill="#27313A">${k}</text><rect x="${lw}" y="${y + 3}" width="${Math.max(vals[i] ? 3 : 0, w).toFixed(1)}" height="14" rx="3" fill="${c}"/><text x="${(lw + w + 5).toFixed(1)}" y="${y + 14}" font-size="11" font-weight="700" fill="#27313A">${vals[i]}</text>`;
  }).join('')}</svg>`;
}

// ---- 言葉 ----
const who = (r) => r.target || (r.kind === 'インタビュー' ? '現地の人' : '');
export function sentence(it) {
  const city = it.city ? `${it.city}で` : '';
  if (it.t === 'photo') return `${it.city ? `${it.city}の` : ''}${n0(it.stores) ? `${it.stores}店で` : '店頭で'}、値札の写真を${it.n}枚撮り、商品と価格を記録した`;
  if (it.t === 'survey') return `${city}${LANG[it.lang] || '現地の言葉'}の質問票を使い、${it.n}人に答えてもらった`;
  const th = it.theme ? `「${it.theme}」` : '';
  if (it.kind === 'インタビュー') return `${city}${who(it)}${it.respondent ? `（${it.respondent}）` : ''}に、${th || '商品'}について聞き取りをした`;
  if (it.kind === '店頭調査') return `${it.city ? `${it.city}の` : ''}店頭で、${th || '売り場の様子'}を調べた`;
  if (it.kind === '机上調査') return `${th || '市場のこと'}について、資料やWebで調べてまとめた`;
  return `${city}${th}について${it.kind}をした`;
}
export function numbersLine(a) {
  const p = [];
  for (const k of KINDS) if (n0(a.records?.[k]?.all)) p.push(`${k}${a.records[k].all}件`);
  if (n0(a.photos?.all)) p.push(`値札の写真${a.photos.all}枚（${n0(a.stores)}店）`);
  if (n0(a.survey_answers)) p.push(`質問票の回答${a.survey_answers}人`);
  if (n0(a.assignments?.all)) p.push(`運営からの課題${a.assignments.all}件のうち期限内に${n0(a.assignments.on_time)}件`);
  return p.join('・');
}
export function summaryText(a) {
  const where = `${(a.countries || []).join('・')}${(a.cities || []).length ? `（${a.cities.join('・')}）` : ''}`;
  const span = a.first_day ? `${jd(a.first_day)}から${jd(a.last_day)}までの${n0(a.active_days)}日間` : '';
  const ind = (a.industries || []).filter((x) => x !== '業種の記載なし');
  const parts = [`${where || '海外'}で、${span ? span + '、' : ''}${ind.length ? `${ind.join('・')}の` : ''}日本企業${n0(a.companies)}社の海外進出に向けた市場調査に取り組んだ。`];
  const nums = numbersLine(a); if (nums) parts.push(`集めた材料は、${nums}。`);
  if (n0(a.reports)) parts.push(`活動の内容は毎日運営に報告し（${a.reports}日）、記録${sumKinds(a)}件のうち${okKinds(a)}件が運営の確認を受けた。`);
  return parts.join('');
}
// 身についたこと（根拠の数字つき）
export function skills(a, log) {
  const r = (k) => n0(a.records?.[k]?.all); const out = [];
  const targets = (k) => [...new Set((log?.records || []).filter((x) => x.kind === k && x.target).map((x) => x.target))];
  if ((a.countries || []).length) out.push([`${a.countries.join('・')}での実地調査`, `${n0(a.active_days)}日間・${(a.cities || []).join('・') || '現地'}で活動`]);
  if (r('インタビュー')) out.push(['現地での聞き取り（インタビュー）', `${r('インタビュー')}件${targets('インタビュー').length ? `（相手：${targets('インタビュー').join('・')}）` : ''}`]);
  if (n0(a.survey_answers)) out.push(['現地の言葉の質問票での調査', `${a.survey_answers}人の回答（${[...new Set((log?.surveys || []).map((s) => LANG[s.lang]).filter(Boolean))].join('・') || '現地の言葉'}）`]);
  if (r('店頭調査') || n0(a.photos?.all)) out.push(['店頭・価格の調査', `店頭調査${r('店頭調査')}件・値札${n0(a.photos?.all)}枚・${n0(a.stores)}店`]);
  if (r('机上調査')) out.push(['情報の収集と整理（机上調査）', `${r('机上調査')}件`]);
  if (n0(a.assignments?.on_time)) out.push(['期限を守った課題の遂行', `運営からの課題${n0(a.assignments.all)}件のうち期限内に${a.assignments.on_time}件`]);
  if (n0(a.reports) >= 5) out.push(['毎日の報告の継続', `${a.reports}日`]);
  return out;
}

// ---- 画面 ----
function logHtml(days) {
  return days.filter((d) => d.items.length).map((d) => `<div class="mlog"><p class="mlog-d">${md(d.d)}（${wd(d.d)}）</p><ul>${d.items.map((it) => `<li>${esc(sentence(it))}</li>`).join('')}</ul></div>`).join('');
}
export function activityHtml(a, log, refl) {
  if (!a) return '<section class="card"><h2>わたしの活動</h2><p class="note">読み込んでいます。</p></section>';
  const days = byDay(log); const weeks = byWeek(days); const sk = skills(a, log); const asg = log?.assignments || [];
  const tile = (num, label, sub = '') => `<div class="mt"><b>${esc(num)}</b><span>${esc(label)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
  return `<section class="card myact" aria-label="わたしの活動"><h2>わたしの活動</h2>
    <p class="msum">${esc(summaryText(a))}</p>
    <div class="mtiles">${tile(`${n0(a.active_days)}日`, '活動した日')}${tile(`${sumKinds(a)}件`, '調査の記録', `運営が確認 ${okKinds(a)}件`)}${tile(`${n0(a.photos?.all)}枚`, '値札の写真', `${n0(a.stores)}店`)}${tile(`${n0(a.survey_answers)}人`, '質問票の回答')}${tile(`${n0(a.reports)}日`, '毎日の報告')}${tile(`${n0(a.assignments?.on_time)}/${n0(a.assignments?.all)}`, '課題を期限内に')}</div>
    <h3 class="mh">図1　日ごとの活動</h3>${dailyChart(days)}
    <h3 class="mh">図2　活動の内訳</h3>${mixChart(a)}
    ${weeks.length ? `<h3 class="mh">表1　週ごとのまとめ</h3><table class="mtable"><thead><tr><th>週</th><th>活動日</th><th>記録</th><th>値札</th><th>回答</th><th>報告</th></tr></thead><tbody>${weeks.map((w, i) => `<tr><td>${i + 1}週目<br><small>${md(w.from)}〜${md(w.to)}</small></td><td class="num">${w.act}</td><td class="num">${w.rec}</td><td class="num">${w.photo}</td><td class="num">${w.ans}</td><td class="num">${w.rep}</td></tr>`).join('')}</tbody></table>` : ''}
    ${asg.length ? `<h3 class="mh">表2　運営からの課題</h3><table class="mtable"><thead><tr><th>課題</th><th>期限</th><th>記録した日</th><th>結果</th></tr></thead><tbody>${asg.map((t) => `<tr><td>${esc(t.title)}</td><td>${md(t.due)}</td><td>${t.done ? md(t.done) : '—'}</td><td>${t.on_time ? '<span class="tag ok">期限内</span>' : t.done ? '期限後' : 'まだ'}</td></tr>`).join('')}</tbody></table>` : ''}
    <h3 class="mh">表3　身についたこと</h3><table class="mtable"><tbody>${sk.map(([s, why]) => `<tr><th>${esc(s)}</th><td>${esc(why)}</td></tr>`).join('') || '<tr><td>活動すると、ここに増えていきます</td></tr>'}</tbody></table>
    <p class="mlabel">担当した企業の業種（${n0(a.companies)}社・企業名は載せません）</p><p>${(a.industries || []).map((x) => `<span class="chip2">${esc(x)}</span>`).join(' ') || '—'}</p></section>
  <section class="card" aria-label="活動の記録"><h2>活動の記録（箇条書き・${days.filter((d) => d.items.length).length}日分）</h2>
    <p class="note">日ごとに、何をしたかを言葉にしました。調べたテーマは報告書の項目の名前で、企業名・商品名・調べた結果は入れていません。</p>
    ${logHtml(days) || '<p class="note">まだ記録がありません。</p>'}</section>
  <section class="card" aria-label="自分の振り返り"><h2>自分の振り返り（就活のガクチカの形）</h2>
    <p class="note">状況 → 課題 → 行動 → 結果 の順に、自分の言葉で書きます。<b>企業名や調査の中身（分かったこと・価格）は書かない</b>でください（企業から預かった情報のため）。ここに書いた文は、運営にも見えません。</p>
    ${REFL.map(([k, label, max, hint, ex]) => `<label class="f" for="rf_${k}">${label}<small>　${esc(hint)}</small></label>
      <textarea id="rf_${k}" data-rf="${k}" rows="${k === 'action' ? 5 : 3}" maxlength="${max}" placeholder="${esc(ex)}">${esc(refl?.[k] || '')}</textarea><p class="cnt" data-cnt="${k}">${(refl?.[k] || '').length}/${max}</p>`).join('')}
    <div class="row"><button type="button" class="btn primary" data-rfsave>保存する</button><span class="msg" id="rfMsg" role="status"></span></div></section>
  <section class="card" aria-label="書き出す"><h2>書き出す</h2>
    <p class="note">図・表・箇条書き・振り返りを、そのまま使える形で書き出します。誰に見せるか、どの AI に渡すかは自分で決めてください。</p>
    <div class="mexp"><button type="button" class="btn primary" data-myai>AIに渡す文をコピー</button><button type="button" class="btn" data-mymd>AIに渡す文をファイルで保存（.md）</button>
      <button type="button" class="btn" data-myprint>A4で開く（印刷・PDF）</button><button type="button" class="btn" data-mycopy>ESに貼る文をコピー</button></div>
    <p class="note">「AIに渡す文」は、活動のまとめ・表・箇条書き・振り返りに、ES を書いてもらうためのお願いの文を付けたものです。AI が書いた文は、必ず自分の言葉に直してから使ってください。</p></section>`;
}

// ---- 書き出し ----
export function esText(a, refl) {
  const lines = REFL.map(([k, label]) => (refl?.[k] ? `【${label}】${refl[k]}` : '')).filter(Boolean);
  const num = numbersLine(a);
  return [...lines, num ? `（活動の記録：${num}）` : ''].filter(Boolean).join('\n');
}
export function aiMarkdown(a, log, refl, name) {
  const days = byDay(log); const weeks = byWeek(days); const sk = skills(a, log); const asg = log?.assignments || [];
  const L = [];
  L.push('以下は、私が大学のプログラムで取り組んだ海外市場調査の活動記録です。この記録だけをもとに、就職活動のエントリーシートの「学生時代に力を入れたこと」を400字で書いてください。',
    '- 書いていない出来事や数字を足さないでください', '- 状況→課題→行動→結果の順で、行動（自分の工夫）をいちばん詳しく', '- 企業名・商品名・調査の結果は書かないでください（守秘のため記録にも入れていません）', '');
  L.push(`# ${name ? name + 'の' : ''}海外市場調査の活動記録`, '', '## まとめ', summaryText(a), '');
  L.push('## 活動の数字', '| 項目 | 数 |', '|:--|--:|', `| 活動した日 | ${n0(a.active_days)}日 |`,
    ...KINDS.map((k) => `| ${k}の記録 | ${n0(a.records?.[k]?.all)}件（運営が確認 ${n0(a.records?.[k]?.ok)}件） |`),
    `| 値札の写真 | ${n0(a.photos?.all)}枚（${n0(a.stores)}店） |`, `| 質問票の回答 | ${n0(a.survey_answers)}人 |`, `| 毎日の報告 | ${n0(a.reports)}日 |`,
    `| 運営からの課題 | ${n0(a.assignments?.all)}件（期限内 ${n0(a.assignments?.on_time)}件） |`, '');
  if (weeks.length) L.push('## 週ごとのまとめ', '| 週 | 期間 | 活動日 | 記録 | 値札 | 回答 | 報告 |', '|:--|:--|--:|--:|--:|--:|--:|', ...weeks.map((w, i) => `| ${i + 1}週目 | ${md(w.from)}〜${md(w.to)} | ${w.act} | ${w.rec} | ${w.photo} | ${w.ans} | ${w.rep} |`), '');
  if (sk.length) L.push('## 身についたこと（根拠）', ...sk.map(([s, why]) => `- ${s}：${why}`), '');
  if (asg.length) L.push('## 運営からの課題', ...asg.map((t) => `- ${t.title}（期限 ${md(t.due)}・${t.on_time ? '期限内に記録' : t.done ? `${md(t.done)}に記録` : 'まだ'}）`), '');
  L.push(`## 担当した企業の業種（${n0(a.companies)}社）`, ...(a.industries || []).map((x) => `- ${x}`), '');
  L.push('## 活動の記録（日ごと）', ...days.filter((d) => d.items.length).flatMap((d) => [`### ${md(d.d)}（${wd(d.d)}）`, ...d.items.map((it) => `- ${sentence(it)}`)]), '');
  const rf = REFL.filter(([k]) => refl?.[k]);
  if (rf.length) L.push('## 自分の振り返り', ...rf.flatMap(([k, label]) => [`### ${label}`, refl[k]]), '');
  return L.join('\n');
}

const A4CSS = `@page{size:A4;margin:14mm}body{margin:0;font:10.5pt/1.6 "Hiragino Sans","Yu Gothic","Noto Sans JP",sans-serif;color:#27313A}
  .bar{padding:8px 16px;border-bottom:1px solid #ddd}.bar button{font:inherit;font-weight:700;padding:6px 14px;border:2px solid #27313A;border-radius:999px;background:#fff}
  @media print{.bar{display:none}.wrap{padding:0}}.wrap{max-width:182mm;margin:0 auto;padding:10mm 0}
  h1{font-size:17pt;margin:0}.sub{color:#555;margin:1mm 0 3mm}h2{font-size:12pt;border-left:5px solid #2F6B7E;padding-left:3mm;margin:5mm 0 2mm;break-after:avoid}
  .tiles{display:grid;grid-template-columns:repeat(6,1fr);gap:2mm}.tiles div{border:1.5px solid #27313A;border-radius:2mm;padding:1.5mm 2mm}.tiles b{font-size:13pt;display:block}.tiles span{font-size:8.5pt}
  .two{display:grid;grid-template-columns:1.25fr 1fr;gap:5mm;align-items:start}.chart{width:100%;height:auto}
  .legend{font-size:8pt;display:flex;flex-wrap:wrap;gap:2mm 4mm;margin:1mm 0}.legend i{display:inline-block;width:3mm;height:3mm;border-radius:.6mm;margin-right:1mm;vertical-align:-.3mm}.legend i.dot{border-radius:50%;background:#27313A;width:2mm;height:2mm}
  table{width:100%;border-collapse:collapse;font-size:9.5pt;margin:1mm 0}th,td{border:1px solid #bbb;padding:1.2mm 2mm;text-align:left;vertical-align:top}thead th{background:#EEF4FB;text-align:center}td.num{text-align:right}tbody th{background:#F6F8FB;width:34%}
  .log{columns:2;column-gap:6mm;font-size:9.5pt}.log div{break-inside:avoid;margin-bottom:1.5mm}.log p{margin:0;font-weight:700}.log ul{margin:0;padding-left:4.5mm}
  .foot{font-size:8.5pt;color:#555;margin-top:4mm}.muted{color:#888}`;
export function openPortfolio(a, log, refl, name) {
  const w = window.open('', '_blank'); if (!w) return false;
  const days = byDay(log); const weeks = byWeek(days); const sk = skills(a, log); const asg = log?.assignments || [];
  const rows = REFL.map(([k, label]) => `<tr><th>${label}</th><td>${refl?.[k] ? esc(refl[k]).replace(/\n/g, '<br>') : '<span class="muted">（未記入）</span>'}</td></tr>`).join('');
  w.document.write(`<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>活動のまとめ｜${esc(name)}</title><style>${A4CSS}</style></head><body><div class="bar"><button onclick="print()">印刷・PDFで保存</button></div><div class="wrap">
    <h1>海外市場調査の活動のまとめ</h1><p class="sub">${esc(name)}　｜　${esc((a.countries || []).join('・'))}${(a.cities || []).length ? `（${esc(a.cities.join('・'))}）` : ''}${a.first_day ? `　${esc(jd(a.first_day))}〜${esc(jd(a.last_day))}` : ''}</p>
    <p>${esc(summaryText(a))}</p>
    <div class="tiles"><div><b>${n0(a.active_days)}日</b><span>活動した日</span></div><div><b>${sumKinds(a)}件</b><span>調査の記録（確認${okKinds(a)}）</span></div><div><b>${n0(a.photos?.all)}枚</b><span>値札（${n0(a.stores)}店）</span></div><div><b>${n0(a.survey_answers)}人</b><span>質問票の回答</span></div><div><b>${n0(a.reports)}日</b><span>毎日の報告</span></div><div><b>${n0(a.assignments?.on_time)}/${n0(a.assignments?.all)}</b><span>課題を期限内に</span></div></div>
    <div class="two"><div><h2>図1　日ごとの活動</h2>${dailyChart(days, { width: 400, height: 175 })}</div><div><h2>図2　活動の内訳</h2>${mixChart(a, { width: 300 })}</div></div>
    <div class="two"><div>${weeks.length ? `<h2>表1　週ごとのまとめ</h2><table><thead><tr><th>週</th><th>期間</th><th>活動日</th><th>記録</th><th>値札</th><th>回答</th><th>報告</th></tr></thead><tbody>${weeks.map((x, i) => `<tr><td>${i + 1}週目</td><td>${md(x.from)}〜${md(x.to)}</td><td class="num">${x.act}</td><td class="num">${x.rec}</td><td class="num">${x.photo}</td><td class="num">${x.ans}</td><td class="num">${x.rep}</td></tr>`).join('')}</tbody></table>` : ''}
      ${asg.length ? `<h2>表2　運営からの課題</h2><table><thead><tr><th>課題</th><th>期限</th><th>結果</th></tr></thead><tbody>${asg.map((t) => `<tr><td>${esc(t.title)}</td><td>${md(t.due)}</td><td>${t.on_time ? '期限内' : t.done ? '期限後' : 'まだ'}</td></tr>`).join('')}</tbody></table>` : ''}</div>
      <div><h2>表3　身についたこと</h2><table><tbody>${sk.map(([s, why]) => `<tr><th>${esc(s)}</th><td>${esc(why)}</td></tr>`).join('') || '<tr><td>—</td></tr>'}</tbody></table>
      <p><b>担当した企業の業種（${n0(a.companies)}社）</b>　${(a.industries || []).map(esc).join('・') || '—'}</p></div></div>
    <h2>活動の記録（日ごと）</h2><div class="log">${days.filter((d) => d.items.length).map((d) => `<div><p>${md(d.d)}（${wd(d.d)}）</p><ul>${d.items.map((it) => `<li>${esc(sentence(it))}</li>`).join('')}</ul></div>`).join('') || '<p class="muted">—</p>'}</div>
    <h2>自分の振り返り</h2><table>${rows}</table>
    <p class="foot">数字と活動の記録は、調査アプリ「CrossBorder for Student」の記録から自動で集めたものです（「確認」は運営が内容を確かめた件数）。企業名・商品名・調査の結果は、企業から預かった情報のため載せていません。作成日 ${esc(jd(new Date().toISOString()))}</p>
  </div></body></html>`);
  w.document.close(); return true;
}

// デモの活動記録（架空）
export function demoLog(today) {
  const d = (n) => addD(today, n); const L = { records: [], photos: [], surveys: [], assignments: [], report_days: [] };
  const R = (n, kind, target, theme, respondent = '') => L.records.push({ d: d(n), kind, target, city: kind === '机上調査' ? '' : 'バンコク', respondent, theme, industry: '食品（調味料）', ok: true });
  R(-12, '机上調査', '', '国の概況'); R(-12, '机上調査', '', '市場の大きさと伸び'); R(-11, '机上調査', '', '規制・制度');
  R(-10, '店頭調査', '小売店・バイヤー', '売り場の様子'); R(-10, 'インタビュー', '消費者', '使う場面', '30代女性・会社員');
  R(-9, 'インタビュー', '消費者', '使う場面', '20代女性・学生'); R(-8, '店頭調査', '小売店・バイヤー', '競合商品と価格'); R(-8, 'インタビュー', '小売店・バイヤー', '流通と販路', '日系スーパーの売り場担当');
  R(-7, 'インタビュー', '消費者', '買う人の像（ペルソナ）', '40代女性・主婦'); R(-6, '店頭調査', '小売店・バイヤー', '売り場の様子'); R(-5, 'インタビュー', '輸入業者・卸', '輸入業者・バイヤーの条件', '食品の輸入業者');
  R(-5, '机上調査', '', '展示会・商談の機会'); R(-4, 'インタビュー', '消費者', '消費者の評価', '30代男性・会社員'); R(-3, '店頭調査', '小売店・バイヤー', '競合商品と価格');
  R(-3, 'インタビュー', '消費者', '消費者の評価', '20代女性・会社員'); R(-2, 'インタビュー', '消費者', '使う場面', '50代女性'); R(-1, 'インタビュー', '小売店・バイヤー', '流通と販路', '市場の店主'); R(-1, '店頭調査', '小売店・バイヤー', '競合商品と価格');
  [[-10, 6, 2], [-8, 5, 2], [-6, 4, 1], [-3, 5, 2], [-1, 3, 1]].forEach(([n, k, s]) => L.photos.push({ d: d(n), city: 'バンコク', n: k, stores: s, ok: k }));
  [[-4, 12], [-3, 14], [-2, 8]].forEach(([n, k]) => L.surveys.push({ d: d(n), lang: 'th', city: 'バンコク', n: k }));
  L.assignments = [{ title: '競合商品と価格：同じ分野の商品・ブランド・価格帯', given: d(-9), due: d(-6), done: d(-8), on_time: true },
    { title: '消費者の評価：味・価格・見た目の受け止め', given: d(-6), due: d(-3), done: d(-4), on_time: true },
    { title: '売り場の様子：棚の位置・量・見せ方', given: d(-2), due: d(1), done: null, on_time: false }];
  for (let n = -12; n <= 0; n++) if (![-11, -8].includes(n)) L.report_days.push(d(n));   // 2日は休み
  return L;
}
