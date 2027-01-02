// 概況報告（インテリジェンスの納品物）の下書き・確かめ・紙の見た目。計算と文字だけの部品（試験：supabase/checks/overview_report_check.mjs）
// 型の決まり：見出しは「題：結論」／要約は 結論→理由→もっとも（リスク）／前提と前回との差／リスクには見ておく兆し／打ち手は守りと攻め・だれが・いつまでに／数字に出所・時点・件数
// 使ってよい材料：確認済みの記録と値札だけ。業界の概況は、この企業の調査か「国の産業概況」だけ（ほかの参加企業の調査は、企業に渡す紙に入れない）
import { hasContact } from './contacts.js';
import { citeOf, lineOf, pick } from './news_stock.js';

// 人が書く所の印。これが残っているあいだは「確認済み」「納品済み」にできない
export const todo = (t) => `［書く：${t}］`;
const TODO = /［(?:書く|選ぶ)：[^］]*］/g;
const LV = '［選ぶ：大・中・小］', PR = '［選ぶ：高・中・低］';
const cell = (t) => String(t ?? '').replace(/\|/g, '／').replace(/\s*\n\s*/g, ' ').trim();
const row = (...c) => `| ${c.map(cell).join(' | ')} |`;
const table = (head, rows) => [row(...head), `|${head.map(() => ':--').join('|')}|`, ...rows.map((r) => row(...r))];
const day = (x) => String(x || '').slice(0, 10);
const firstLine = (s) => String(s || '').split(/\n|。/).map((x) => x.trim()).filter(Boolean)[0]?.slice(0, 160) || '';
const ymd = (s) => { const [y, m, d] = day(s).split('-').map(Number); return y ? `${y}年${m}月${d}日` : ''; };
const span = (ds) => { const a = ds.map(day).filter(Boolean).sort(); return a.length ? (a[0] === a[a.length - 1] ? ymd(a[0]) : `${ymd(a[0])}〜${ymd(a[a.length - 1])}`) : ''; };
export const pagesOf = (label) => Number((String(label || '').match(/(\d+)\s*ページ/) || [])[1] || 0);

// 「ゆず果汁（国内・県外）・ガラス瓶（中国）」→ 2つ。かっこの中の「・」では切らない
export function splitItems(t) {
  const out = []; let cur = '', dep = 0;
  for (const ch of String(t || '')) { if ('（(「'.includes(ch)) dep++; if ('）)」'.includes(ch)) dep = Math.max(0, dep - 1); if (!dep && '・、,\n'.includes(ch)) { out.push(cur); cur = ''; } else cur += ch; }
  return [...out, cur].map((x) => x.trim()).filter(Boolean);
}
const med = (a) => { const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const CUR = { THB: 'バーツ', VND: 'ドン', INR: 'ルピー', JPY: '円', USD: 'ドル', SGD: 'シンガポールドル' };
// 値札を通貨ごとにまとめる：幅・まん中・何商品・何店・いつ
export function priceLines(obs) {
  const by = new Map(); for (const o of obs) { const k = o.currency || '通貨なし'; if (!by.has(k)) by.set(k, []); by.get(k).push(o); }
  return [...by].map(([code, a]) => { const cur = CUR[code] || code; const p = a.map((o) => Number(o.price)); const st = new Set(a.map((o) => (o.store || '').trim()).filter(Boolean)).size;
    const lo = Math.min(...p), hi = Math.max(...p); return `店頭の価格：${lo === hi ? lo : `${lo}〜${hi}`}${cur}${a.length > 1 ? `（まん中の値 ${med(p)}${cur}）` : ''}。${a.length}商品${st ? `・${st}店` : ''}・${span(a.map((o) => o.captured_at || o.created_at))}`; });
}
// 確認済みのAIの下調べ：要点の行と、行に付いた出典の番号・題
function briefOf(b) {
  const [main, src = ''] = String(b.text || '').split(/\n出典\n/); const m = new Map();
  for (const l of src.split('\n')) { const x = l.match(/^\[(\d+)\]\s*(.+)$/); if (x) m.set(x[1], x[2].trim()); }
  return { lines: main.split('\n').map((x) => x.trim()).filter((x) => /^[-・]/.test(x)).map((x) => x.replace(/^[-・]\s*/, '')).slice(0, 4), src: m };
}
// 前の報告から、結論とリスクを取り出す（次の報告で「合っていたか」を書くため）
export function lookBack(body) {
  const t = String(body || ''); const clean = (x) => { const y = String(x || '').trim(); return /［(?:書く|選ぶ)：/.test(y) ? '' : y; };
  const conc = clean((t.match(/^-\s*結論：(.+)$/m) || [])[1]);
  const sec = (t.split(/^## /m).find((s) => /^\d*\.?\s*リスク/.test(s)) || '').split('\n').filter((l) => /^\|/.test(l)).slice(2);
  return { conclusion: conc, risks: sec.map((l) => clean(l.split('|')[1])).filter(Boolean).slice(0, 2) };
}

/** 下書き（Markdown）。prev：前の報告の本文（無ければ空） */
export function overviewDraft({ contract, project, menu, period, del = null, dels = [], records = [], overviews = [], briefs = [], obs = [], logs = [], news = [], prev = '', today = '' }) {
  const [from, to] = period; const inP = (d) => day(d) >= from && day(d) <= to;
  const cs = contract.countries?.length ? contract.countries : [project?.country].filter(Boolean);
  const long = (pagesOf(del?.label) || 2) >= 4; const items = splitItems(contract.watch_items);
  const L = [], src = []; const cite = (t) => { let i = src.indexOf(t); if (i < 0) i = src.push(t) - 1; return `［${i + 1}］`; };
  let no = 0; const h = (t, ask) => L.push('', `## ${++no}. ${t}：${todo(ask)}`);
  L.push(`# ${project?.client_name || '（企業名）'} 様　概況報告`, `- 期間：${ymd(from)}〜${ymd(to)}`, `- 見ている国：${cs.join('・') || todo('国')}`, `- 品目・仕入先：${contract.watch_items || todo('品目と仕入先')}`, `- 作成：まるごと海外事業部（SandBoxConnections × 日本エージェンシー）${today ? `・${ymd(today)} 時点` : ''}`, '');
  L.push(`> ${todo('この報告でいちばん伝えたいことを1文で。例の形「◯◯が続く間は、△△を先に進める」')}`, '');
  L.push(`## ${++no}. 要約`, `- 結論：${todo('どうなると見るか')}`, `- 理由：${todo('それを支える事実を1つか2つ')}`, `- もっとも：${todo('結論がくずれるとしたら何か')}`);

  const lb = lookBack(prev);
  if (lb.conclusion || lb.risks.length) {
    h('前回からの変化', '見立ては合っていたか');
    L.push(...table(['前回の見立て', '今回', '変わった理由'], [...(lb.conclusion ? [lb.conclusion] : []), ...lb.risks].map((x) => [x, todo('合っていた／変わった'), todo('理由')])));
  } else L.push('', `## ${++no}. 前回からの変化：今回が1回目のため、次の報告から比べる`, '- 次の報告で、今回の結論とリスクの見立てが合っていたかを書く。');

  const logRows = [];
  for (const c of cs) {
    h(`${c}の概況`, `${c}で起きていることを1文で`);
    const own = overviews.filter((o) => o.country === c && (o.project_id === contract.project_id || o.level === '国の産業概況'));
    const bf = briefs.filter((b) => b.country === c); const rs = records.filter((r) => r.country === c && r.status === '確認済み' && inP(r.recorded_on || r.created_at));
    const ob = obs.filter((o) => o.country === c && o.price != null && o.price !== '' && o.review_status === '確認済み' && inP(o.captured_at || o.created_at));
    const now = [];
    for (const o of own.slice(0, long ? 4 : 2)) { const t = firstLine(o.body); if (t) now.push(`${t}${o.source ? cite(o.source) : ` ${todo('出所')}`}`); }
    for (const b of bf.slice(0, 2)) { const x = briefOf(b); for (const l of x.lines.slice(0, long ? 4 : 2)) now.push(l.replace(/\[(\d+)\]/g, (_, n) => (x.src.get(n) ? cite(x.src.get(n)) : ''))); }
    // 確認済みの海外ニュース（v57）：この期間・この国のもの。古くなった「検討中」は入れない
    for (const x of pick(news, { countries: [c], from, to, today: today || to, about: `${contract.watch_items || ''}・${project?.product_name || ''}` }).filter((x) => !x.old).slice(0, long ? 4 : 2)) now.push(`${lineOf(x)}${cite(citeOf(x))}`);
    L.push('### 現状', ...(now.length ? now.map((x) => `- ${x}`) : [`- ${todo(`公的な統計やニュースから、${c}の今を2つ。出所と時点を付ける`)}`]));
    if (rs.length || ob.length) {
      L.push('### 現地で確かめたこと');
      for (const p of priceLines(ob)) L.push(`- ${p}`);
      if (rs.length) L.push(...table(['いつ', 'どこで', '分かったこと'], rs.slice(0, long ? 6 : 3).map((r) => [day(r.recorded_on || r.created_at), r.place || r.city || '—', r.findings])));
      L.push(`（出所）まるごと海外事業部の現地調査（${[span([...rs.map((r) => r.recorded_on || r.created_at), ...ob.map((o) => o.captured_at || o.created_at)]), rs.length ? `記録${rs.length}件` : '', ob.length ? `値札${ob.length}件` : ''].filter(Boolean).join('・')}）`);
    }
    L.push('### 先行き（当社の見立て）', `- 3か月：${todo('見込み／可能性がある／おそれが残る、のどれかで終える')}`, `- 1年：${todo('見込み／可能性がある／おそれが残る、のどれかで終える')}`);
  }

  h('御社への影響', 'いちばん影響が大きいのはどれか');
  L.push(...table(['品目・仕入先', '起こりうること', '影響の大きさ', '確からしさ'], (items.length ? items : ['']).slice(0, long ? 6 : 3).map((x) => [x || todo('品目'), todo('何が起きるか'), LV, PR])));
  const hs = dels.filter((d) => ['ヒアリング', 'アドバイス', '講演会', '視察ミッション'].includes(d.kind) && d.done_on && (d.note || '').trim() && inP(d.done_on));
  if (hs.length) L.push('### この期間に伺ったこと・お伝えしたこと', ...hs.slice(-(long ? 5 : 2)).map((d) => `- ${d.done_on} ${d.kind}：${d.note}`));

  h('リスクと見ておく兆し', '何を見ていれば早く気づけるか');
  L.push(...table(['きっかけ', '広がり方', '御社への影響', '見ておく兆し'], Array.from({ length: long ? 3 : 2 }, () => [todo('何が起きると'), todo('どう広がるか'), todo('御社では'), todo('どの数字・ニュース')])));
  if (long) {
    h('場合分け', 'どの場合でも先にやっておくこと');
    L.push(...table(['', '基本', '悪くなる場合', '良くなる場合'], ['前提', '起きること', '御社が変えること'].map((k) => [k, todo('基本'), todo('悪い'), todo('良い')])));
  }
  h('打ち手', '最初の1つは何か');
  L.push(...table(['', '何をするか', 'だれが', 'いつまでに'], (long ? ['守り', '守り', '攻め', '攻め'] : ['守り', '攻め']).map((k) => [k, todo('動ける形で'), todo('御社／当社'), todo('月日')])));

  const lg = logs.filter((l) => l.contract_id === contract.id && inP(l.worked_on)).sort((a, b) => a.worked_on.localeCompare(b.worked_on));
  if (lg.length) {
    const sum = Math.round(lg.reduce((t, l) => t + Number(l.hours), 0) * 10) / 10;
    L.push('', `## ${++no}. 有事対応の記録：この期間は${lg.length}件・${sum}時間`, ...table(['日', '時間', '中身'], lg.map((l) => [l.worked_on, l.hours, l.what])), `（注）上限は${contract.crisis_cap_mode === '年間' ? `年${contract.crisis_cap_hours * 12}` : `月${contract.crisis_cap_hours}`}時間`);
  }
  const nx = dels.filter((d) => d.due_on > to && !d.done_on && d.kind !== 'その他').sort((a, b) => a.due_on.localeCompare(b.due_on)).slice(0, long ? 4 : 2);
  h('これからの予定', '次に大事な日はいつか');
  L.push(...table(['時期', '予定', '御社に関わること'], [[todo('年月'), todo('選挙・制度の変更・祝日・展示会など'), todo('関わること')], ...nx.map((d) => [`${ymd(d.due_on)}まで`, `当社：${d.kind === '報告' ? '次の概況報告' : d.kind}`, ''])]));
  L.push('', `## ${++no}. 前提と出所`, `- 前提：${todo('為替・関税・時期など、この報告が置いた前提')}`, `- 見直すきっかけ：${todo('前提がどう変わったら見直すか')}`, ...src.map((s, i) => `- ［${i + 1}］${s}`),
    '- 「当社の見立て」と書いた所は当社の考えで、それ以外は出所のある事実。この報告は情報をお届けするもので、内容は作成した時点のもの。');
  return L.join('\n');
}

/** 出す前の確かめ。{ todo:[{text,at}]（残っていると確認済みにできない）, warn:[文] } */
export function overviewCheck(body, { status = {}, unchecked = 0 } = {}) {
  const t = String(body || ''); const left = [...t.matchAll(TODO)].map((m) => ({ text: m[0].slice(1, -1), at: m.index, len: m[0].length }));
  const warn = []; const secs = t.split(/^## /m).slice(1); const sec = (re) => secs.find((s) => re.test(s.split('\n')[0]));
  const rowsOf = (s) => (s || '').split('\n').filter((l) => /^\|/.test(l)).slice(2).map((l) => l.replace(/^\||\|$/g, '').split('|').map((x) => x.trim()));
  if (!/^>\s*\S/m.test(t)) warn.push('いちばん伝えたいことの1文（> で始まる行）がない');
  for (const s of secs) { const hd = s.split('\n')[0].trim(); if (!/要約|前提と出所/.test(hd) && !/：\s*\S/.test(hd)) warn.push(`見出し「${hd.replace(/^\d+\.\s*/, '')}」に結論がない（「題：結論」にする）`); }
  if (!/^-\s*もっとも：\s*\S/m.test(sec(/要約/) || '')) warn.push('要約に「もっとも：」（リスク）がない');
  if (!sec(/リスク/)) warn.push('リスクと見ておく兆しがない'); else if (rowsOf(sec(/リスク/)).some((r) => !r[3])) warn.push('兆しが空のリスクがある');
  const act = rowsOf(sec(/打ち手/)); if (!act.length) warn.push('打ち手がない'); else { if (act.some((r) => !r[2] || !r[3])) warn.push('打ち手に「だれが」「いつまでに」が空の行がある'); if (act.some((r) => /注視(する|していく)?。?$/.test(r[1] || ''))) warn.push('打ち手が「注視する」で終わっている（何をするかまで書く）'); }
  if (!/前提：\s*\S/.test(sec(/前提/) || '')) warn.push('前提が書いていない');
  // 割合の行に、出所・件数のどちらも無い
  for (const l of t.split('\n')) if (/^-\s/.test(l) && /\d\s*[%％]/.test(l) && !/［\d+］|\[\d+\]|出所|n\s*=|\d+\s*(名|人|件|社|店)|見立て|3か月：|1年：|結論：|理由：|もっとも：|前提：|きっかけ：/.test(l)) warn.push(`割合に出所か件数がない：${l.slice(2, 32)}…`);
  if (hasContact(t)) warn.push('電話番号かメールアドレスらしい文字がある（連絡先は書かない）');
  if (unchecked) warn.push(`未確認の記録・値札が ${unchecked}件ある（この報告には入れていない）`);
  return { todo: left, warn };
}

/* ---------- 紙の見た目（画面の見本と印刷で同じものを使う） ---------- */
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const inl = (s) => esc(s).replace(/［(?:書く|選ぶ)：[^］]*］/g, (m) => `<mark>${m}</mark>`).replace(/［(\d+)］|\[(\d+)\]/g, (_, a, b) => `<sup>${a || b}</sup>`);
const lev = (x) => (/^(大|高)$/.test(x) ? ' class="lv hi"' : /^(中|小|低)$/.test(x) ? ' class="lv"' : '');
export function toHtml(md) {
  const out = []; let ul = false, tb = null; const lines = String(md || '').split('\n').map((x) => x.replace(/\s+$/, ''));
  const close = () => { if (ul) { out.push('</ul>'); ul = false; } if (tb) { out.push(`<table>${tb.join('')}</tbody></table>`); tb = null; } };
  let meta = false;
  for (const l of lines) {
    if (/^\|/.test(l)) {
      if (ul) { out.push('</ul>'); ul = false; } if (/^\|\s*:?-/.test(l)) continue; const c = l.replace(/^\||\|$/g, '').split('|').map((x) => x.trim());
      if (!tb) tb = [`<thead><tr>${c.map((x) => `<th>${inl(x)}</th>`).join('')}</tr></thead><tbody>`]; else tb.push(`<tr>${c.map((x) => `<td${lev(x)}>${lev(x) ? `<b>${esc(x)}</b>` : inl(x)}</td>`).join('')}</tr>`); continue;
    }
    const li = l.match(/^\s*[-・]\s+(.*)$/);
    if (li) { if (tb) close(); if (!ul) { out.push(`<ul${meta ? ' class="meta"' : ''}>`); ul = true; } const k = li[1].match(/^([^：［]{1,12})：(.*)$/) || li[1].match(/^［(\d+)］(.*)$/); out.push(`<li>${k ? `<b>${esc(k[1])}</b>${inl(k[2])}` : inl(li[1])}</li>`); continue; }
    close(); if (!l.trim()) continue;
    const hd = l.match(/^(#{1,3})\s+(.*)$/);
    if (hd) { meta = hd[1].length === 1; const x = hd[2]; if (hd[1].length === 2) { const m = x.match(/^(?:(\d+)\.\s*)?([^：]+)(?:：(.*))?$/) || [0, '', x]; out.push(`<h2><span>${m[1] ? `${m[1]}　` : ''}${esc(m[2])}</span>${m[3] ? inl(m[3]) : ''}</h2>`); } else out.push(`<h${hd[1].length}>${inl(x)}</h${hd[1].length}>`); }
    else if (/^>\s*/.test(l)) out.push(`<p class="msg">${inl(l.replace(/^>\s*/, ''))}</p>`);
    else if (/^[（(](出所|注)/.test(l)) out.push(`<p class="src">${inl(l)}</p>`);
    else if (!/^---+$/.test(l)) out.push(`<p>${inl(l)}</p>`);
  }
  close(); return out.join('\n');
}
// A4・縦。余白 14mm。色は社内ツールの落ち着いた青緑1色と、影響が大きい所の赤だけ
export const CSS = `@page{size:A4;margin:13mm 14mm 14mm;@bottom-right{content:counter(page) " / " counter(pages);font-size:9pt;color:#5a6a72}@bottom-left{content:"まるごと海外事業部";font-size:9pt;color:#5a6a72}}
*{box-sizing:border-box}body{margin:0;background:#fff;color:#1f2b31;font:10.5pt/1.6 "Hiragino Sans","Yu Gothic","Noto Sans CJK JP","Noto Sans JP",sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
main{max-width:182mm;margin:0 auto}h1{font-size:17pt;line-height:1.35;margin:0 0 4pt}
ul{margin:2pt 0 5pt;padding-left:1.2em}li{margin:1pt 0}li>b{margin-right:.7em}ul.meta{list-style:none;padding:0;color:#4b5b63;font-size:9.5pt;line-height:1.5;margin-bottom:6pt}
.msg{font-size:13pt;font-weight:700;line-height:1.5;margin:6pt 0 8pt;padding:8pt 12pt;background:#e6eff1;border-radius:4pt}
h2{break-inside:avoid;font-size:12pt;line-height:1.45;margin:11pt 0 4pt;padding-bottom:3pt;border-bottom:1pt solid #2f6b7e;break-after:avoid}h2 span{display:block;font-size:9.5pt;color:#2f6b7e}
h3{font-size:10.5pt;margin:6pt 0 1pt;color:#2f6b7e;break-after:avoid}p{margin:3pt 0}.src{font-size:8.5pt;color:#5a6a72;margin:2pt 0 4pt}sup{font-size:7.5pt;color:#2f6b7e;margin-left:1pt}
table{width:100%;border-collapse:collapse;break-inside:avoid;margin:3pt 0 5pt;font-size:9.5pt;line-height:1.5}th,td{border-bottom:.6pt solid #c6d0d4;padding:3pt 6pt;text-align:left;vertical-align:top}thead th{background:#eef2f4;font-weight:700;white-space:nowrap}tr{break-inside:avoid}td:first-child{font-weight:600}
.lv{white-space:nowrap}.lv b{display:inline-block;min-width:2.2em;text-align:center;border-radius:3pt;background:#e3e9ec;padding:0 4pt}.lv.hi b{background:#a8323e;color:#fff}mark{background:#fbeeb4;color:#5a4300;padding:0 2pt;border-radius:2pt}`;
export const toDoc = (md, title = '概況報告', extra = '') => `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${CSS}@media screen{main{padding:16px}table{overflow-wrap:anywhere}}${extra}</style></head><body><main>${toHtml(md)}</main></body></html>`;
// まだ書いていない所を、見出しごとにまとめる（[{name, n, at, len}]。押すと最初の1つへ）
export function todoBySection(body) {
  const t = String(body || ''); const out = new Map();
  for (const m of t.matchAll(TODO)) { const hd = [...t.slice(0, m.index + 1).matchAll(/^## (?:\d+\.\s*)?([^：\n]+)/gm)].pop(); const name = hd ? hd[1].trim() : 'いちばん伝えたいこと'; if (!out.has(name)) out.set(name, { name, n: 0, at: m.index, len: m[0].length }); out.get(name).n++; }
  return [...out.values()];
}
// 紙に組んだときのページ数（目安）。見出しは次のかたまりと離さず、表は途中で切らない（CSS の決まりと同じ）
//   blocks：[{top, bottom, tag}]（px）
export function countPages(blocks, H) {
  if (!blocks.length) return 1; const gs = []; let cur = null;
  for (const b of blocks) { if (!cur) cur = { top: b.top, bottom: b.bottom, keep: true }; else cur.bottom = b.bottom; if (/^H[23]$/.test(b.tag)) continue; cur.keep = b.tag !== 'UL'; gs.push(cur); cur = null; }
  if (cur) gs.push(cur);
  let pages = 1, start = gs[0].top; for (const g of gs) { while (g.bottom - start > H) { if (g.top <= start) { if (!g.keep || g.bottom - g.top > H) { start += H; pages++; } else break; } else if (g.keep || g.top - start > H - 60) { start = g.top; pages++; } else { start += H; pages++; } } }
  return pages;
}
// 紙1枚に入る高さ（A4 297mm − 上13mm − 下14mm・96dpi）と、測るときの幅（210mm − 28mm）
export const PAGE_H = 270 / 25.4 * 96, PAGE_W = Math.round(182 / 25.4 * 96);
