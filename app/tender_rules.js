// 公募の1枚（v59）：公募要領から読み取った条件・配点・提出物・日程を、「出すか・見送るか」を決める順に並べる
// 決まり：ツールは出す・見送るを決めない。分からないことは「確かめる」のまま残す。数字には、資料の何ページかを付ける
// ここは決まりと画面の組み立てだけ。読み書きは tender.js。読み取りは Edge Function（tender.ts）。試験：supabase/checks/tender_check.mjs
import { esc } from './worldmap.js';
import { calUrl } from './cal_link.js';
import { maskContacts } from './contacts.js';

const DAY = 86400e3, no = (d) => Date.parse(`${d}T00:00:00Z`) / DAY;
const md = (d) => `${+d.slice(5, 7)}月${+d.slice(8)}日（${'日月火水木金土'[new Date(`${d}T00:00:00Z`).getUTCDay()]}）`;
const rowsOf = (v) => (Array.isArray(v) ? v : []);

/* ---------- 配点 ---------- */
const GROUP = [['after', /前後|事前|事後|フォロー|アフター|伴走|助言/], ['buyer', /バイヤー|買い?手|招へい|招聘|輸入(業|者|会社)|商談先|取引先/], ['cost', /費用|価格|見積|経費|金額|コスト/], ['recruit', /募集|参加(企業|事業者)|周知/], ['deal', /商談|マッチング|引き合い/],
  ['local', /地元|県内|市内|本店|社会|ワーク|障が?い|障害|SDGs|次世代|女性|若者|パートナーシップ|事業継続|環境|脱炭素/i], ['team', /体制|実績|人員|経験|能力|専門|ノウハウ/]];
export const GNAME = { buyer: '買い手の選び方', deal: '商談のやり方', after: '商談の前後の支援', recruit: '参加企業の募集', team: '体制と実績', cost: '費用', local: '地元・社会への取組み', plan: '方針・日程・運営' };
export const groupOf = (name) => GROUP.find(([, re]) => re.test(name))?.[0] || 'plan';
const SELL = ['buyer', 'deal', 'after'];
/** 配点を多い順に。sell＝買い手と商談（選び方・やり方・前後の支援）に付く点 */
export function shares(sheet) {
  const rows = rowsOf(sheet.points).map((p) => ({ ...p, g: groupOf(p.name) })).sort((a, b) => b.pt - a.pt); const total = rows.reduce((a, x) => a + x.pt, 0); const sell = rows.filter((x) => SELL.includes(x.g)).reduce((a, x) => a + x.pt, 0);
  return { rows, total, sell, pct: total ? Math.round(sell / total * 100) : 0, odd: total && total % 50 ? `合計が${total}点。読み落としがあるかもしれないので、元の表で確かめる。` : '' };
}

/* ---------- 日程 ---------- */
const ENTRY = /参加(表明|申し?込|意思|申請|資格)/;
const last = (l) => [...l].sort((a, b) => (a.on || '').localeCompare(b.on || '')).pop() || null;
/** 提案書の締切（いちばん大事な日） */
export function dueOf(sheet) { const l = rowsOf(sheet.days).filter((d) => /締切|締め切り|期限|提出/.test(d.what) && !/質問|辞退/.test(d.what) && !ENTRY.test(d.what)); const main = l.filter((d) => /提案|企画|応募|見積/.test(d.what)); return last((main.length ? main : l).filter((d) => d.on)) || main[0] || l[0] || null; }
/** 参加の申し込み（提案書より前に要ることがある） */
export const entryOf = (sheet) => last(rowsOf(sheet.days).filter((d) => ENTRY.test(d.what) && d.on));

/* ---------- 出せるか ---------- */
const COUNTRY = [['タイ', /タイ(?!ミ|プ|ト|ヤ|ル|ム|ペ)|バンコク/], ['ベトナム', /ベトナム|ホーチミン|ハノイ/], ['インド', /インド(?!ネシア)/], ['台湾', /台湾|台北/], ['シンガポール', /シンガポール/], ['マレーシア', /マレーシア/], ['香港', /香港/]];
/** 名簿や拠点を調べる国。案件の「対象国」を先に見る。決まっていなければ空 */
export function countryOf(c) { for (const s of [c.mkt, c.title]) { const t = String(s || ''); const hit = COUNTRY.map(([n, re]) => [n, t.search(re)]).filter(([, i]) => i >= 0).sort((a, b) => a[1] - b[1])[0]; if (hit) return hit[0]; } return ''; }
export const CHECKS = [['reg', '入札参加の資格', ['名簿']], ['base', '現地の拠点', ['拠点']], ['exp', '受託の実績', ['実績']], ['co', '会社の条件', ['会社の条件', 'その他']], ['time', '日数', []], ['cap', '人手とお金', []], ['odds', '勝ち目', []]];
/** s：ok＝満たす・ng＝満たさない・ask＝確かめる・none＝この公募には書いていない。人が付けた印（go.checks）を、自動の見立てより優先する */
export function checksOf(sheet, { area = '', country = '', today, profile = {}, go = {} }) {
  const q = rowsOf(sheet.quals), p = profile || {}, sh = shares(sheet), due = dueOf(sheet), entry = entryOf(sheet); const none = !rowsOf(p.regs).length && !rowsOf(p.bases).length && !rowsOf(p.wins).length && !p.name;
  const blank = '応募する会社の情報がまだ入っていない';
  const auto = {
    reg: () => { const r = rowsOf(p.regs).find((x) => x.area && x.area === area); return r && !(r.until && r.until < today) ? ['ok', `${r.area}の名簿に載っている${r.until ? `（${r.until}まで）` : ''}`] : ['ask', none ? blank : r ? `${r.area}の名簿は ${r.until} で切れている` : `${area || 'この自治体'}の名簿に載っている記録が無い。申請中でもよいかを見る`]; },
    base: () => { const b = rowsOf(p.bases).find((x) => x.country && (x.country === country || (!country && q.some((y) => y.text.includes(x.country))))); return b ? ['ok', `${b.country}：${b.what || '拠点あり'}`] : ['ask', none ? blank : `${country || '対象の国'}の拠点の記録が無い`]; },
    exp: () => (rowsOf(p.wins).length ? ['ask', `受託の記録が${p.wins.length}件ある。条件に合うものを選ぶ`] : ['ask', none ? blank : '受託の記録がまだ無い']),
    co: () => ['ask', '当てはまるかを読んで確かめる'],
    time: () => { if (entry && entry.on < today) return ['ng', `参加の申し込みが ${md(entry.on)} に終わっている`]; if (!due?.on) return ['ask', '提案書の締切の日が読めていない']; const d = no(due.on) - no(today); return d < 0 ? ['ng', `提案書の締切（${md(due.on)}）を過ぎている`] : d < 15 ? ['ask', `あと${d}日。書く人と時間があるかを確かめる`] : ['ok', `あと${d}日`]; },
    cap: () => ['ask', 'だれが書き、だれが動くか。委託料が後払いなら、立て替えられるか'],
    odds: () => ['ask', sh.total ? `買い手と商談に${sh.pct}%の点が付く。下の「書く材料」で足りるか` : '配点が読めていない。何を見て選ぶのかを確かめる'],
  };
  return CHECKS.map(([key, name, kinds]) => {
    const need = q.filter((x) => kinds.includes(x.kind)); const mine = go.checks?.[key]; const has = !kinds.length || need.length; const [s, note] = has ? auto[key]() : ['none', '条件は書いていない'];
    return { key, name, need, s: mine?.s || s, auto: note, note: mine?.note || '', by: mine?.s ? 'human' : 'tool' };
  });
}
export function verdict(list) {
  const ng = list.filter((x) => x.s === 'ng'), ask = list.filter((x) => x.s === 'ask');
  if (ng.length) return { s: 'ng', text: 'このままでは出せない', why: `満たさない：${ng.map((x) => x.name).join('・')}` };
  if (ask.length) return { s: 'ask', text: `確かめることが${ask.length}つ残っている`, why: ask.map((x) => x.name).join('・') };
  return { s: 'ok', text: '条件はそろっている', why: '出すかどうかは、人が決める' };
}

/* ---------- 応募する会社の情報 ---------- */
const isDay = (d) => /^20\d\d-\d\d-\d\d$/.test(d || '');
export function cleanProfile(p = {}) {
  const s = (v, n) => maskContacts(String(v ?? ''), { mail: '', phone: '' }).replace(/\s*(TEL|電話|FAX)[:：]?\s*$/i, '').trim().slice(0, n); const l = (v, max, f) => rowsOf(v).map(f).filter(Boolean).slice(0, max); const d = (v) => (isDay(v) ? v : '');
  return { name: s(p.name, 60), regs: l(p.regs, 30, (x) => { const area = s(x.area, 30); return area && { area, kind: s(x.kind, 40), until: d(x.until) }; }), bases: l(p.bases, 10, (x) => { const country = s(x.country, 20); return country && { country, what: s(x.what, 80) }; }), wins: l(p.wins, 30, (x) => { const org = s(x.org, 60); return org && { year: s(x.year, 10), org, what: s(x.what, 120) }; }), docs: l(p.docs, 20, (x) => { const name = s(x.name, 40); return name && { name, got: d(x.got), months: Math.max(0, Math.min(60, parseInt(x.months, 10) || 0)) }; }) };
}
/** その日に使えなくなっている書類（取ってから決まった月数を過ぎるもの） */
export function staleDocs(p, on) { return rowsOf(p?.docs).filter((d) => { if (!d.got || !d.months) return false; const t = new Date(`${d.got}T00:00:00Z`); t.setUTCMonth(t.getUTCMonth() + d.months); return t.toISOString().slice(0, 10) < on; }); }

/* ---------- 画面 ---------- */
export const sourceOf = (x) => (x?.file ? `資料${x.file}${x.page ? `・${x.page}ページ` : ''}` : '');
const src = (x) => { const t = sourceOf(x); return `${t ? ` <small class="tns">${t}</small>` : ''}${x?.warn ? '<small class="tnw">元の文に同じ数字が無い。確かめる</small>' : ''}`; };
const MARK = { ok: ['○', '満たす'], ng: ['×', '満たさない'], ask: ['？', '確かめる'] };
function checkRow(x, can) {
  const st = x.s === 'none' ? ['—', '書いていない'] : MARK[x.s];
  return `<li class="tnc ${x.s}"><div class="tnch"><i aria-hidden="true">${st[0]}</i><b>${esc(x.name)}</b><span>${st[1]}</span></div>
    ${x.need.map((q) => `<p>${esc(q.text)}${src(q)}</p>`).join('')}<p class="note">${esc(x.auto)}</p>
    ${can && x.s !== 'none' ? `<div class="row">${Object.entries(MARK).map(([k, [m, t]]) => `<button type="button" class="btn sm" data-tnc="${x.key}:${k}" aria-pressed="${x.by === 'human' && x.s === k}">${m} ${t}</button>`).join('')}</div><input type="text" data-tnn="${x.key}" maxlength="200" value="${esc(x.note)}" placeholder="確かめたこと（例：電話で確認・1/20）" aria-label="${esc(x.name)}のメモ">` : ''}</li>`;
}
const sec = (h, body, sub = '') => (body ? `<section class="tnsec"><h3>${h}${sub ? `<small>${sub}</small>` : ''}</h3>${body}</section>` : '');
export function sheetView({ c, sheet, files = '', profile = {}, go = {}, today, area = '', facts = {}, can = false }) {
  const due = dueOf(sheet), sh = shares(sheet), country = countryOf({ mkt: c.mkt, title: `${sheet.title} ${c.title}` }); const list = checksOf(sheet, { area, country, today, profile: can ? profile : {}, go: can ? go : {} }), v = verdict(list);
  const left = due?.on ? no(due.on) - no(today) : null; const max = Math.max(1, ...sh.rows.map((x) => x.pt)); const stale = can && due?.on ? staleDocs(profile, due.on) : [];
  const key = (t, b, x) => `<div><dt>${t}</dt><dd>${b}${src(x)}</dd></div>`;
  const cal = due?.on && left >= 0 ? calUrl({ title: `【締切】${c.title}`, day: due.on, lines: [c.org, c.url, '時刻と提出のしかたは、公募要領で確かめる'] }) : '';
  const one = new Set(sh.rows.map(sourceOf)).size === 1;   // 配点の出どころが同じページなら、見出しの横に1回だけ出す
  const mat = { buyer: facts.importers != null && country ? `<button type="button" class="linkbtn" data-tngo="importers">${esc(country)}の名簿 ${facts.importers}社</button>（関心の中身まで分かる ${facts.detail ?? 0}社・棚で確認 ${facts.seen ?? 0}社）` : '', team: can ? '<button type="button" class="linkbtn" data-tngo="rec">実績の1枚</button>の数字を書く' : '' }; const told = new Set();
  return `<header class="tnh"><p>${esc(sheet.org || c.org)}</p><h2>${esc(sheet.title || c.title)}</h2>${sheet.purpose ? `<p class="tnp">${esc(sheet.purpose)}</p>` : ''}</header>
    <dl class="tnk">${key('提案書の締切', due ? `<b>${due.on ? md(due.on) : esc(due.note || '要確認')}${due.tm ? ` ${esc(due.tm)}` : ''}</b>${left == null ? '' : `<em class="${left < 15 ? 'al' : ''}">${left < 0 ? '終わった' : left ? `あと${left}日` : '今日まで'}</em>`}` : '<b>要確認</b>', due)}${key('委託料の上限', `<b>${sheet.budget ? esc(sheet.budget.text) : '書いていない'}</b>`, sheet.budget)}${key('契約の期間', `<b>${sheet.term ? esc(sheet.term.text) : '書いていない'}</b>`, sheet.term)}</dl>
    ${can ? sec('出せるか', `<p class="tnv ${v.s}"><b>${v.text}</b>${esc(v.why)}</p><ul class="tncs">${list.map((x) => checkRow(x, can)).join('')}</ul><p class="note">「○」が付いても、出すかどうかは人が決める。決めたら、案件の「社内の状況」を「応募予定」か「見送り」にする。</p><button type="button" class="btn" data-tnprof>応募する会社の情報を入れる</button>`) : sec('応募の条件', rowsOf(sheet.quals).length ? `<ul>${sheet.quals.map((q) => `<li>${esc(q.text)}${src(q)}</li>`).join('')}</ul>` : '')}
    ${sec('点の付き方', sh.total ? `<p class="tnsell">買い手と商談に <b>${sh.sell}点</b>（${sh.pct}%）</p>${sh.odd ? `<p class="tnodd">${sh.odd}</p>` : ''}<ul class="tnps">${sh.rows.map((x) => { const m = mat[x.g] && !told.has(x.g) ? mat[x.g] : ''; told.add(x.g); return `<li class="${SELL.includes(x.g) ? 'sell' : ''}"><div><b>${esc(x.name)}</b><span>${x.pt}点</span></div><i style="width:${Math.round(x.pt / max * 100)}%"></i>${x.note ? `<p>${esc(x.note)}</p>` : ''}${m ? `<p class="tnm">書く材料：${m}</p>` : ''}${one && !x.warn ? '' : src(x)}</li>`; }).join('')}</ul>` : '<p class="note">配点は書いていない（入札など、価格で決まる公募かもしれない）。</p>', sh.total ? `合計 ${sh.total}点${one ? `　${sourceOf(sh.rows[0])}` : ''}` : '')}
    ${sheet.pass ? `<p>合格の線：${esc(sheet.pass.text)}${src(sheet.pass)}</p>` : ''}
    ${sec('出すもの', rowsOf(sheet.docs).length ? `<ul class="tnd">${sheet.docs.map((d, i) => `<li>${can ? `<label><input type="checkbox" data-tnd="${i}"${go.docs?.[i] ? ' checked' : ''}><span><b>${esc(d.name)}</b>${esc([d.copies, d.limit].filter(Boolean).join('・'))}</span></label>` : `<span><b>${esc(d.name)}</b>${esc([d.copies, d.limit].filter(Boolean).join('・'))}</span>`}${src(d)}</li>`).join('')}</ul>${stale.length ? `<p class="tnodd">締切の日には古くなる書類：${stale.map((d) => esc(d.name)).join('・')}。取りなおす。</p>` : ''}` : '')}
    ${sheet.submit ? `<p>出し方：${esc(sheet.submit.text)}${src(sheet.submit)}</p>` : ''}
    ${sec('日程', rowsOf(sheet.days).length ? `<ul class="tnds">${sheet.days.map((d) => `<li class="${d === due ? 'main' : ''}${d.on && d.on < today ? ' past' : ''}"><b>${d.on ? md(d.on) : esc(d.note || '未定')}${d.tm ? ` ${esc(d.tm)}` : ''}</b><span>${esc(d.what)}${d.on && d.note ? `（${esc(d.note)}）` : ''}</span>${src(d)}</li>`).join('')}</ul>${cal ? `<a class="btn ghost" href="${esc(cal)}" target="_blank" rel="noopener">締切をカレンダーに入れる</a>` : ''}` : '')}
    ${sec('仕事の中身（数で決まっていること）', rowsOf(sheet.work).length ? `<ul>${sheet.work.map((w) => `<li>${esc(w.text)}${src(w)}</li>`).join('')}</ul>` : '')}
    ${sec('契約と応募で気をつけること', `<ul><li><b>共同での応募：${esc(sheet.join?.state || '書いていない')}</b>${sheet.join?.text ? `　${esc(sheet.join.text)}` : ''}${src(sheet.join)}</li><li><b>再委託：</b>${sheet.resub ? esc(sheet.resub.text) : '書いていない。契約書の案で確かめる'}${src(sheet.resub)}</li>${sheet.talk ? `<li><b>発表：</b>${esc(sheet.talk.text)}${src(sheet.talk)}</li>` : ''}${rowsOf(sheet.cautions).map((w) => `<li>${esc(w.text)}${src(w)}</li>`).join('')}</ul>`)}
    <footer class="tnf">AI が読み取った。金額・締切・配点は、元のページで確かめてから使う。${files ? `<br>${esc(String(files).split('、').map((f, i) => `資料${i + 1}＝${f}`).join('／'))}` : ''}</footer>`;
}
