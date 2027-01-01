// 成果（KGI・KPI）の画面：一覧のカード・目標を決める画面。数え方と判定は goal.js だけに書く
import { typeName } from './mkt_types.js';
import { esc } from './worldmap.js';
import { LAYERS, KPIS, kpiOf, defaultsOf, KGI_HINT, DECIDE_HINT, reverse, cleanGoal, reached, goalLine } from './goal.js';
import { hasContact } from './contacts.js';

const ST = { ok: '届いた', near: '届いている（参考）', short: 'まだ言い切れない', ng: '届いていない', none: '数字がまだ' };
const num = (v, dec = 0) => (v == null ? '—' : Number(v).toLocaleString('ja-JP', { maximumFractionDigits: dec }));
const md = (iso) => (iso ? `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}` : '');
const ymd = (iso) => (iso ? `${+iso.slice(0, 4)}/${+iso.slice(5, 7)}/${+iso.slice(8, 10)}` : '');

export function kpiRow(k) {
  const pct = k.value == null || !k.target ? 0 : Math.min(100, Math.round(k.value / k.target * 100));
  const sub = [k.range && k.state !== 'ok' ? `${k.n}人・幅 ${k.range[0]}〜${k.range[1]}%` : k.n && kpiOf(k.id)?.rate ? `${k.n}人` : '', k.todo,
    k.pace?.over ? '現地調査の期間が終わっている' : k.pace?.late ? `今のペースだと、終わりで${num(k.pace.end)}${k.unit}（残り${k.pace.left}日）` : ''].filter(Boolean);
  return `<li class="gk g-${k.state}"><div><b>${esc(k.label)}</b><span class="gst">${ST[k.state]}</span></div>
    <p class="gv"><b>${num(k.value, 1)}</b>${k.value == null ? '' : esc(k.unit || '')}<small>／目標 ${num(k.target, 1)}${esc(k.unit || '')}</small></p>
    <span class="gbar" aria-hidden="true"><i style="width:${pct}%"></i></span>${sub.map((s) => `<small class="gt${/ペース|終わっている/.test(s) ? ' over' : ''}">${esc(s)}</small>`).join('')}</li>`;
}
// 1つの調査のカード。e = evaluate() の結果
export function goalCard({ p, name, goal, e, tag = '', canEdit = true, open = true }) {
  const id = esc(p.id); const k = e.kgi; const kp = k && k.actual != null ? Math.min(100, Math.round(k.actual / (k.target || 1) * 100)) : 0;
  return `<article class="gcard" data-goalpid="${id}"><header><h3>${esc(name)}</h3>${tag}<span class="gvd v-${e.verdict.id}">見立て：${esc(e.verdict.text)}</span></header>
    ${goal ? `<dl class="gtop"><div><dt>企業の目標（KGI）</dt><dd>${goal.kgi ? esc(goal.kgi) : '<span class="na">まだ</span>'}${k ? `<span class="gkg"><b>${num(k.actual, 1)}</b>／${num(k.target, 1)}${esc(k.unit)}${goal.kgi_due ? `・${ymd(goal.kgi_due)}まで` : ''}<span class="gbar" aria-hidden="true"><i style="width:${kp}%"></i></span></span>` : ''}</dd></div>
      <div><dt>この調査で決めること</dt><dd>${goal.decide ? esc(goal.decide) : '<span class="na">まだ</span>'}</dd></div></dl>
    <p class="gwhy">${esc(e.verdict.why)}${e.moved ? `<br><b>判定の線は、調査が始まったあと（${ymd(e.moved)}）に決めたか変えている。</b>` : ''}</p>
    ${e.moves.length ? `<div class="gmv"><b>次にやること</b><ol>${e.moves.slice(0, 3).map((m) => `<li>${esc(m.label)}：${esc(m.todo)}</li>`).join('')}</ol></div>` : ''}
    ${open ? `<details class="gdet"${globalThis.innerWidth > 640 ? ' open' : ''}><summary>くわしい数字<span>${e.layers.filter((l) => l.kpis.length).map((l) => `${l.name} ${l.hit}/${l.kpis.length}`).join('・')}</span></summary><div class="glad">${e.layers.filter((l) => l.kpis.length).map((l) => `<section class="gl-${l.id}"><h4>${l.name}<span>${l.hit}/${l.kpis.length}</span></h4><p class="note">${esc(l.who)}</p><ul>${l.kpis.map(kpiRow).join('')}</ul></section>`).join('')}</div></details>` : ''}` : '<p>成果の目標がまだ。調査の前に「何を決めるか」と「いくつなら進むか」を決めておく。</p>'}
    <div class="row">${canEdit ? `<button type="button" class="btn${goal ? '' : ' primary'}" data-goal="${id}">${goal ? '目標と線を直す' : '目標を決める'}</button>` : ''}<button type="button" class="btn ghost" data-recpid="${id}">調査の記録を見る</button>${goal ? `<button type="button" class="btn ghost" data-goalcopy="${id}">判定の表をコピー</button>` : ''}</div></article>`;
}
// 報告書や会議の文に貼る表（タブ区切り）
export function goalTable(goal, e) {
  const rows = [['段', '見るもの', '目標', '今', '判定']];
  for (const l of e.layers) for (const k of l.kpis) rows.push([l.name, k.label, `${k.target}${k.unit || ''}`, k.value == null ? '—' : `${k.value}${k.unit || ''}${k.n && kpiOf(k.id)?.rate ? `（${k.n}人）` : ''}`, ST[k.state]]);
  return [`企業の目標：${goal?.kgi || '—'}`, `この調査で決めること：${goal?.decide || '—'}`, `見立て：${e.verdict.text}（${e.verdict.why}）`, '', ...rows.map((r) => r.join('\t'))].join('\n');
}
// 一覧の上の数字
export function goalTiles(rows, extra = []) {
  const set = rows.filter((r) => r.goal); const layer = (id) => set.map((r) => r.e.layers.find((l) => l.id === id)).filter((l) => l.kpis.length);
  const full = (id) => { const a = layer(id); return `${a.filter((l) => l.hit === l.kpis.length).length}/${a.length}`; };
  const kg = set.filter((r) => r.e.kgi); const hit = kg.filter((r) => r.e.kgi.actual != null && r.e.kgi.actual >= r.e.kgi.target);
  return [['目標を決めた調査', `${set.length}/${rows.length}`, '調査の前に決めておく'], ['企業の目標に届いた', kg.length ? `${hit.length}/${kg.length}` : '—', 'KGI の数字を決めた調査のうち'],
    ['情報がそろった', set.length ? full('info') : '—', '人数・計画・そのまま使える形'], ['答えが線に届いた', set.length ? full('answer') : '—', '決めておいた判定の線'], ...extra]
    .map(([a, b, c]) => `<div class="kpi"><span>${a}</span><b>${b}</b><span>${c}</span></div>`).join('');
}

// 目標を決める画面。save(doc) が保存する。m = measure() の結果（価格の選択肢に使う）
export function openGoal({ p, name, type, goal, m, own, save }) {
  let d = document.getElementById('dGoal'); if (!d) { d = document.createElement('dialog'); d.id = 'dGoal'; d.className = 'wide'; d.setAttribute('aria-label', '成果の目標'); document.body.appendChild(d); }
  const q = (s) => d.querySelector(s); const init = !goal; const f = goal ? structuredClone(goal) : { kpis: defaultsOf(type), rates: {} };
  const free = () => f.kpis.filter((k) => !k.id); const cur = (id) => f.kpis.find((k) => k.id === id);
  const paint = () => {
    const opts = m.price_fit?.labels || [];
    d.innerHTML = `<div class="dhead"><h2>成果の目標</h2><button type="button" class="btn" data-gx aria-label="閉じる">×</button></div><p><b>${esc(name)}</b>${type ? `　<span class="tag mkt">${esc(typeName(type))}</span>` : ''}</p>
    <p class="note">目的と線を決めるのは SandBoxConnections と日本エージェンシー。学生は情報を集める。学生の画面に出るのは「この調査で決めること」の1文だけ。</p>
    <h3 class="dsec">1. 企業の目標（KGI）</h3>
    <div class="form"><div class="wide"><label class="f" for="gKgi">この調査のあと、企業がどうなっていたいか</label><input id="gKgi" maxlength="300" value="${esc(f.kgi || '')}" placeholder="${esc(KGI_HINT[type] || KGI_HINT[''])}"></div>
      <div><label class="f" for="gKt">目標の数字</label><input id="gKt" type="number" min="0" step="any" value="${esc(f.kgi_target ?? '')}"></div><div><label class="f" for="gKu">単位</label><input id="gKu" maxlength="10" value="${esc(f.kgi_unit || '')}" placeholder="社・店・万円"></div>
      <div><label class="f" for="gKd">いつまでに</label><input id="gKd" type="date" value="${esc(f.kgi_due || '')}"></div><div><label class="f" for="gKa">今の数字（納品のあとに入れる）</label><input id="gKa" type="number" min="0" step="any" value="${esc(f.kgi_actual ?? '')}"></div></div>
    <h3 class="dsec">2. この調査で決めること</h3>
    <label class="f" for="gDec">調査が終わったら、企業が何を決められるか（学生の画面にも出る）</label><input id="gDec" maxlength="300" value="${esc(f.decide || '')}" placeholder="${esc(DECIDE_HINT[type] || DECIDE_HINT[''])}">
    <h3 class="dsec">3. 見る数字（KPI）と線</h3>
    <p class="note">${init ? `初めの数字は${type ? `「${esc(typeName(type))}」の` : ''}目安。業界の決まった数字ではないので、企業と相談して直す。` : ''}今の数字は、調査の記録・聞き取り票・値札の写真から自動で数える。「答え」の線は、調査の前に決める。</p>
    ${LAYERS.map((l) => `<fieldset class="gset"><legend>${l.name}<small>${esc(l.q)}</small></legend>${KPIS.filter((k) => k.layer === l.id).map((k) => { const c = cur(k.id);
      return `<div class="gpick" data-gid="${k.id}"><label><input type="checkbox"${c ? ' checked' : ''}> ${esc(k.label)}</label><span><input type="number" min="0"${k.max ? ` max="${k.max}"` : ''} step="any" value="${esc(c?.target ?? '')}" aria-label="${esc(k.label)}の目標"> ${esc(k.unit)}以上</span>
        ${k.opt ? `<label class="gopt">出したい価格に当たる選択肢<select><option value="">${opts.length ? '選ぶ' : '聞き取り票に価格の質問がまだない'}</option>${opts.map((o, i) => `<option value="${i + 1}"${+c?.opt === i + 1 ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select><small>選んだ所から下の選択肢を選んだ人を数える（安い順に並べておく）</small></label>` : ''}</div>`; }).join('')}
      ${l.id === 'answer' ? `${free().map((k, i) => `<div class="gfree" data-gf="${i}"><input maxlength="60" data-k="label" value="${esc(k.label)}" placeholder="例：決まりの上で売れる見込み" aria-label="見るもの"><input type="number" min="0" step="any" data-k="target" value="${esc(k.target ?? '')}" placeholder="目標" aria-label="目標"><input maxlength="10" data-k="unit" value="${esc(k.unit || '')}" placeholder="単位" aria-label="単位"><input type="number" min="0" step="any" data-k="actual" value="${esc(k.actual ?? '')}" placeholder="今の数字" aria-label="今の数字"><button type="button" class="btn sm" data-gfdel="${i}">外す</button></div>`).join('')}<button type="button" class="btn sm" data-gfadd>＋ ほかの数字を足す（今の数字は人が入れる）</button>` : ''}</fieldset>`).join('')}
    <details class="gset"${f.rates?.high ? ' open' : ''}><summary>目標から逆に数える（打ち合わせが何件いるか）</summary>
      <p class="note">割合は、企業や過去の経験から入れる。${own.n ? `これまでの打ち合わせ ${own.n}件のうち、取り扱いに前向き（高）だったのは ${own.h}件（${Math.round(own.rate)}%）。` : '自分たちの実績は、まだ数えられるだけの記録がない。'}</p>
      <div class="form">${[['high', '打ち合わせのうち、前向き（高）になる割合'], ['deal', '前向きな相手のうち、商談に進む割合'], ['close', '商談のうち、取引になる割合']].map(([k, lb]) => `<div><label class="f" for="gR_${k}">${lb}（%）</label><input id="gR_${k}" type="number" min="1" max="100" value="${esc(f.rates?.[k] ?? '')}"></div>`).join('')}</div>
      <p id="gRev" role="status"></p></details>
    <div class="row dfoot"><span class="note" id="gMsg" role="status"></span><button type="button" class="btn primary" data-gsave>保存する</button></div>`;
    rev();
  };
  const read = () => {
    Object.assign(f, { kgi: q('#gKgi').value, kgi_target: q('#gKt').value, kgi_unit: q('#gKu').value, kgi_due: q('#gKd').value, kgi_actual: q('#gKa').value, decide: q('#gDec').value });
    f.rates = Object.fromEntries(['high', 'deal', 'close'].map((k) => [k, q(`#gR_${k}`).value]));
    const a = [...d.querySelectorAll('.gpick')].filter((x) => x.querySelector('[type=checkbox]').checked).map((x) => ({ id: x.dataset.gid, target: x.querySelector('[type=number]').value, opt: x.querySelector('select')?.value }));
    f.kpis = [...a, ...[...d.querySelectorAll('.gfree')].map((x) => ({ layer: 'answer', ...Object.fromEntries([...x.querySelectorAll('[data-k]')].map((i) => [i.dataset.k, i.value])) }))];
  };
  const rev = () => { const r = reverse(+q('#gKt').value, Object.fromEntries(['high', 'deal', 'close'].map((k) => [k, q(`#gR_${k}`).value])));
    q('#gRev').innerHTML = r ? `目標 ${num(+q('#gKt').value)}${esc(q('#gKu').value)} ← 商談 ${r.deals}件 ← 前向きな相手 ${r.high}件 ← <b>打ち合わせ ${r.meets}件</b>　<button type="button" class="btn sm" data-guse="${r.meets}">打ち合わせの目標にする</button>` : '<span class="note">「目標の数字」（取引先の数）と、3つの割合を入れると出る。</span>'; };
  paint();
  d.oninput = (e) => { if (e.target.matches('#gKt,#gKu,[id^="gR_"]')) rev(); const g = e.target.closest('.gpick'); if (g && e.target.type === 'number' && e.target.value !== '') g.querySelector('[type=checkbox]').checked = true; };
  d.onclick = async (e) => {
    if (e.target.closest('[data-gx]')) { d.close(); return; }
    if (e.target.closest('[data-gfadd]')) { read(); f.kpis.push({ label: '', target: '', layer: 'answer' }); paint(); d.querySelector('.gfree:last-of-type input')?.focus(); return; }
    const fd = e.target.closest('[data-gfdel]'); if (fd) { read(); f.kpis = f.kpis.filter((k) => k !== free()[+fd.dataset.gfdel]); paint(); return; }
    const us = e.target.closest('[data-guse]'); if (us) { const x = q('[data-gid="meet_n"]'); x.querySelector('[type=number]').value = us.dataset.guse; x.querySelector('[type=checkbox]').checked = true; q('#gMsg').textContent = '「小売店・バイヤーとの打ち合わせ」の目標に入れた。'; return; }
    const sv = e.target.closest('[data-gsave]'); if (!sv) return;
    read(); const msg = q('#gMsg');
    if ([f.kgi, f.decide, ...f.kpis.map((k) => k.label || '')].some(hasContact)) { msg.textContent = 'メールアドレスか電話番号が入っている。消してから保存する。'; return; }
    const lost = f.kpis.filter((k) => k.target === '' || k.target == null || (!k.id && !k.label.trim())); if (lost.length) { msg.textContent = `目標の数字か名前が空：${lost.map((k) => kpiOf(k.id)?.label || k.label || 'ほかの数字').join('・')}`; return; }
    if (!f.decide.trim()) { msg.textContent = '「この調査で決めること」を入れてほしい。'; q('#gDec').focus(); return; }
    sv.disabled = true; msg.textContent = '保存中…';
    try { await save(cleanGoal(f)); d.close(); } catch (err) { sv.disabled = false; msg.textContent = '保存できなかった：' + (err.message || ''); }
  };
  if (!d.open) d.showModal(); d.scrollTop = 0;
}
export { goalLine, reached };
