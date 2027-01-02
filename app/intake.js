// 企業の受け入れシート（v42・2026-12-27 の打ち合わせから）。目的・担当者・時期・国・商品・進め方がそろっているかを見る
// 決まり：目的・担当者・時期の3つがそろうまで、調査を始めない（2025年度は、担当者と時期が決まらないまま始めた調査が止まりやすかった）
// 止めるのではなく、足りないものを知らせる。始めるかどうかは人が決める。担当の人の氏名・連絡先は持たない（部署・役職だけ）
import { esc } from './worldmap.js';
import { hasContact } from './contacts.js';
import { typeName } from './mkt_types.js';

export const AIMS = [['売り込み型', '売り先と売り方を知りたい'], ['現地化型', '形・価格の直し方を知りたい'], ['見極め型', '行くかどうかを判断したい'], ['学生との交流', '学生・大学とつながりたい'], ['新規事業づくり', 'これから何をするかを考えたい']];
export const OTHER = ['学生との交流', '新規事業づくり'];   // 通常の海外調査とは別のメニューで受けるもの
export const WHEN = ['進出する日', '判断する日', 'まだ'], WHAT = ['今のまま売る', '直して売る', 'サービス・技術', 'これからつくる'], HOW = ['自社で売る', '輸入業者に任せる', 'まだ'], BUDGET = ['ある', 'これから', 'ない'];
// v46：申し込みのときに聞くこと（2026-12-28 日本エージェンシーとの打ち合わせから）。何年で進めるか・これまでの経験・展示会への関心と、各段階の目安
export const YEARS = ['1年', '2年', '3年', '4年より長い', 'まだ'], EXP = ['はじめて', '調べたことがある', '展示会に出た', '輸出している'], FAIR = ['出たい', '見に行きたい', '考えていない'];
export const ROAD = [['fair', '展示会に出る'], ['deal', '最初の取引'], ['grow', '続けて売る']], ROAD_WHEN = ['1年目', '2年目', '3年目', '4年目より後', 'まだ'];
const cleanRoad = (r) => Object.fromEntries(ROAD.map(([k]) => [k, r?.[k]]).filter(([, v]) => ROAD_WHEN.includes(v)));
const ymd = (d) => (d ? `${+d.slice(0, 4)}/${+d.slice(5, 7)}/${+d.slice(8, 10)}` : '');

/** x：シートの行（無ければ null）。p：調査。返すのは6つの項目と、始める前に足りないもの */
export function intakeState(x, p = {}) {
  const v = x || {}; const j = (...a) => a.filter(Boolean).join('・');
  const items = [
    { key: 'aim', name: '目的', q: 'なぜ', must: true, ok: !!v.aim && !!(v.why || '').trim(), text: j(typeName(v.aim), v.why) },
    { key: 'owner', name: '担当者', q: 'だれが', must: true, ok: v.owner_state === 'いる', text: v.owner_state === 'いる' ? j('いる', v.owner_role) : v.owner_state },
    { key: 'when', name: '時期', q: 'いつ', must: true, ok: ['進出する日', '判断する日'].includes(v.when_state) && !!v.when_on, text: v.when_on && v.when_state !== 'まだ' ? `${v.when_state} ${ymd(v.when_on)}` : v.when_state },
    { key: 'where', name: '国', q: 'どこで', must: false, ok: !!p.country, text: j(p.country, v.where_note) },
    { key: 'what', name: '商品', q: '何を', must: false, ok: !!v.what_state && v.what_state !== 'これからつくる', text: j(p.product_name, v.what_state) },
    { key: 'how', name: '進め方', q: 'どうやって', must: false, ok: ['自社で売る', '輸入業者に任せる'].includes(v.how_state), text: j(v.how_state, v.budget && `予算 ${v.budget}`) },
  ];
  const lack = items.filter((i) => i.must && !i.ok).map((i) => i.name); const advice = [];
  if (v.aim === '新規事業づくり') advice.push('新規事業の相談は、海外調査では受けない。売る商品が決まってから受ける'); else if (OTHER.includes(v.aim)) advice.push(`「${v.aim}」は、通常の海外調査とは別のメニューで受ける`);
  if (v.aim === '売り込み型' && v.when_state === 'まだ') advice.push('進出の時期がまだなら、目的は「進出するかを決める」から始める');
  if (v.aim === '売り込み型' && v.what_state === '直して売る') advice.push('商品を直すところからなら、目的は「現地に合う形を探す」にする');
  if (v.owner_state === 'まだ') advice.push('日本側で、毎月の打ち合わせに出て決められる人を1人決めてもらう');
  if (v.when_state === 'まだ' && v.aim !== '売り込み型') advice.push('「進めるかを判断する日」だけでも決めてもらう');
  if (v.what_state === 'これからつくる' && !OTHER.includes(v.aim)) advice.push('商品が決まっていない企業の調査は受けない。売る商品が決まってから受ける');
  if (v.road?.fair === '1年目' || (v.fair_wish === '出たい' && !v.road?.fair)) advice.push('出展は2年目から。1年目は調査と営業資料づくりをして、契約のときに目標の展示会を決める');
  if (v.years === '1年' && ['1年目', undefined].includes(v.road?.deal) && v.exp === 'はじめて') advice.push('1年で取引まで進むのは難しい。1年目に何ができていればよいかを決める');
  if (v.what_state === 'サービス・技術') advice.push('機械や技術など、専門の知識が要るものは、受けられるかを運営で先に確かめる');
  const plan = [v.years && (v.years === 'まだ' ? '何年で進めるかはまだ' : `${v.years}の計画`), v.exp && `経験：${v.exp}`, v.fair_wish && `展示会：${v.fair_wish}`, ...ROAD.filter(([k]) => v.road?.[k]).map(([k, n]) => `${n}：${v.road[k]}`)].filter(Boolean);
  return { plan, items, lack, ready: !lack.length, done: items.filter((i) => i.ok).length, advice, empty: !x };
}
// 「調査の目的」の5つの質問の、分かっている答え（同じことを2回聞かない）。編集の画面で入れた答えがあれば、そちらが先
export function gateFrom(x) {
  if (!x) return {}; const g = {};
  if (x.owner_state) g.owner = x.owner_state === 'いる' ? 'yes' : 'no';
  if (['売り込み型', '現地化型'].includes(x.aim)) g.go = 'yes'; else if (x.aim === '見極め型') g.go = 'no';
  if (x.what_state) { g.product = x.what_state === 'これからつくる' ? 'no' : 'yes'; if (x.what_state === '今のまま売る') g.fit = 'yes'; if (x.what_state === '直して売る') g.fit = 'no'; }
  return g;
}
// 企業に送る質問の文（送るのは人。氏名・連絡先はこのツールに入れない）
export function askText(x, p = {}) {
  const st = Object.fromEntries(intakeState(x, p).items.map((i) => [i.key, i.ok])); const Q = [
    ['aim', '海外で実現したいこと（売り先を探したい／現地に合う形を知りたい／行くかどうかを決めたい など）'],
    ['owner', '日本側のご担当の方（毎月の打ち合わせにご出席いただき、社内で決めていただける方）'],
    ['when', 'いつまでに進出したいか。未定の場合は、進めるかどうかを判断される時期'],
    ['where', '対象の国（決まっていれば都市も）'],
    ['what', '対象の商品・サービス（1つ）。今のまま売りたいか、現地に合わせて直してもよいか'],
    ['how', '調査のあとの進め方（自社で販売／輸入業者に任せる）と、そのためのご予算の有無'],
    ['exp', '海外でのこれまでのご経験（はじめて／調べたことがある／展示会に出た／輸出している）'],
    ['years', '何年の計画でお考えか。展示会への出展・最初のお取引・継続した販売を、それぞれ何年目にめざすか'],
    ['fair_wish', '海外の展示会へのご関心（出展したい／視察したい／今は考えていない）']];
  Object.assign(st, { exp: !!x?.exp, years: !!x?.years && x.years !== 'まだ', fair_wish: !!x?.fair_wish }); const need = Q.filter(([k]) => !st[k]); const list = need.length ? need : Q;
  return [`${p.client_name ? `${p.client_name} 御中` : ''}`, '', '海外調査を始めるにあたり、下の点をお聞かせください。', '最初の1か月で内容を決め、現地の調査に入ります。まだ決まっていない項目は「未定」とお書きください。', '', ...list.map(([, t], i) => `${i + 1}. ${t}`), '', '商品やサービスの資料がございましたら、あわせてお送りください。'].join('\n').trim();
}
export function cleanIntake(f) {
  const t = (v, n) => String(v || '').trim().slice(0, n); const one = (v, a) => (a.includes(v) ? v : '');
  const w = one(f.when_state, WHEN);
  return { aim: one(f.aim, AIMS.map((a) => a[0])), why: t(f.why, 300), owner_state: one(f.owner_state, ['いる', 'まだ']), owner_role: f.owner_state === 'いる' ? t(f.owner_role, 40) : '', when_state: w, when_on: w && w !== 'まだ' && /^\d{4}-\d{2}-\d{2}$/.test(f.when_on || '') ? f.when_on : null,
    where_note: t(f.where_note, 200), what_state: one(f.what_state, WHAT), how_state: one(f.how_state, HOW), budget: one(f.budget, BUDGET), meet_slot: t(f.meet_slot, 60),
    years: one(f.years, YEARS), exp: one(f.exp, EXP), fair_wish: one(f.fair_wish, FAIR), road: cleanRoad(f.road || Object.fromEntries(ROAD.map(([k]) => [k, f[`road_${k}`]]))) };
}

/* ---------- 画面 ---------- */
export function intakeSummary(x, p, canEdit = true) {
  const s = intakeState(x, p); const id = esc(p.id);
  return `<div class="itk"><ul>${s.items.map((i) => `<li class="${i.ok ? 'ok' : i.must ? 'ng' : 'na'}"><b>${i.ok ? '✓' : '—'} ${i.name}</b><span>${esc(i.text || 'まだ')}</span></li>`).join('')}</ul>
    ${s.plan.length ? `<p class="note">${esc(s.plan.join('｜'))}</p>` : ''}${s.ready ? '' : `<p class="itkl">始める前に決めること：${s.lack.join('・')}</p>`}${s.advice.length ? `<ul class="itka">${s.advice.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}
    <div class="row">${canEdit ? `<button type="button" class="btn${s.ready ? '' : ' primary'}" data-intake="${id}">${s.empty ? '受け入れシートを書く' : '受け入れシートを直す'}</button>` : ''}<button type="button" class="btn ghost" data-intakeask="${id}">企業に送る質問をコピー</button></div></div>`;
}
export function openIntake({ p, name, row, save, more = true }) {
  let d = document.getElementById('dIntake'); if (!d) { d = document.createElement('dialog'); d.id = 'dIntake'; d.className = 'wide'; d.setAttribute('aria-label', '企業の受け入れシート'); document.body.appendChild(d); }
  const v = row || {}; const radio = (n, a, cur) => `<div class="itkr">${a.map((o) => { const [val, sub] = Array.isArray(o) ? o : [o]; return `<label><input type="radio" name="${n}" value="${esc(val)}"${cur === val ? ' checked' : ''}><span>${esc(typeName(val))}${sub ? `<small>${esc(sub)}</small>` : ''}</span></label>`; }).join('')}</div>`;
  const inp = (n, l, max, ph) => `<label class="f" for="it_${n}">${l}</label><input id="it_${n}" name="${n}" maxlength="${max}" value="${esc(v[n] || '')}" placeholder="${esc(ph)}">`;
  const sec = (q, t, must, body) => `<fieldset class="itks"><legend>${q}<b>${t}</b>${must ? '<em>始める前に必ず</em>' : ''}</legend>${body}</fieldset>`;
  d.innerHTML = `<form method="dialog" id="itkForm"><div class="dhead"><h2>企業の受け入れシート</h2><button type="button" class="btn" data-ix aria-label="閉じる">×</button></div>
    <p><b>${esc(name)}</b></p><p class="note">最初の打ち合わせで聞きながら埋める。担当の方の氏名・電話・メールは書かない（部署と役職だけ）。学生には見えない。</p>
    ${sec('なぜ', '目的', 1, `${radio('aim', AIMS, v.aim)}${inp('why', '海外で実現したいこと', 300, '例：タイで、新しい取引先を2社つくる')}`)}
    ${sec('だれが', '日本側の担当者', 1, `${radio('owner_state', ['いる', 'まだ'], v.owner_state)}${inp('owner_role', '部署・役職', 40, '例：営業部 課長')}`)}
    ${sec('いつ', '時期', 1, `${radio('when_state', WHEN, v.when_state)}<label class="f" for="it_when_on">その日（だいたいでよい）</label><input id="it_when_on" name="when_on" type="date" value="${esc(v.when_on || '')}">`)}
    ${sec('どこで', p.country ? `国：${esc(p.country)}` : '国（「編集する」で入れる）', 0, inp('where_note', 'その国での取引・展示会の経験', 200, '例：展示会に1回出た。取引はまだない'))}
    ${sec('何を', p.product_name ? `商品：${esc(p.product_name)}` : '商品（「編集する」で入れる）', 0, radio('what_state', WHAT, v.what_state))}
    ${sec('どうやって', '調査のあとの進め方', 0, `${radio('how_state', HOW, v.how_state)}<p class="f">進めるための予算</p>${radio('budget', BUDGET, v.budget)}`)}
    ${more ? sec('何年で', '計画と経験', 0, `<p class="f">海外の経験</p>${radio('exp', EXP, v.exp)}<p class="f">何年で進めるか</p>${radio('years', YEARS, v.years)}<p class="f">展示会への関心</p>${radio('fair_wish', FAIR, v.fair_wish)}<div class="itkroad">${ROAD.map(([k, n]) => `<label class="f">${n}<select name="road_${k}"><option value="">（未記入）</option>${ROAD_WHEN.map((w) => `<option${v.road?.[k] === w ? ' selected' : ''}>${w}</option>`).join('')}</select></label>`).join('')}</div>`) : ''}
    ${sec('毎月の', '打ち合わせの枠', 0, inp('meet_slot', '決まった日時', 60, '例：第3金曜 9時'))}
    <div id="itkNow" role="status"></div><p class="warnline" id="itkMsg" role="alert" hidden></p>
    <div class="row dfoot"><button class="btn primary">保存する</button><button type="button" class="btn ghost" data-ix>やめる</button></div></form>`;
  const form = d.querySelector('#itkForm'); const read = () => cleanIntake(Object.fromEntries(new FormData(form)));
  const now = () => { const s = intakeState(read(), p); d.querySelector('#itkNow').innerHTML = `<p class="itkl${s.ready ? ' ok' : ''}">${s.ready ? '目的・担当者・時期がそろっている。調査を始められる' : `始める前に決めること：${s.lack.join('・')}`}</p>${s.advice.length ? `<ul class="itka">${s.advice.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}`; };
  const err = (t) => { const m = d.querySelector('#itkMsg'); m.hidden = !t; m.textContent = t; };
  form.oninput = now; d.querySelectorAll('[data-ix]').forEach((b) => { b.onclick = () => d.close(); });
  form.onsubmit = async (e) => { e.preventDefault(); const doc = read(); err('');
    if ([doc.why, doc.owner_role, doc.where_note, doc.meet_slot].some(hasContact)) { err('電話番号かメールアドレスらしい文字がある。連絡先は書かない'); return; }
    const b = form.querySelector('.btn.primary'); b.disabled = true; try { await save(doc); d.close(); } catch (x) { err('保存できなかった：' + x.message); } finally { b.disabled = false; } };
  now(); d.showModal(); d.scrollTop = 0;
}
