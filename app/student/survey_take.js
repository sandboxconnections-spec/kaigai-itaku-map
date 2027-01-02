// 聞き取り票（v22・学生アプリ）：相手にスマホを渡し、現地の言葉で1問ずつ答えてもらう → 返してもらって、学生が相手の属性を入れて送る
// 相手の氏名・連絡先は聞かない。答えは数字だけ（1〜5・はい=1／いいえ=2・選択肢の番号）
import { LANGS, UI, optCount } from '../survey_core.js';
import { sayOf } from '../consent.js';
import { pointsHtml } from './consent_ask.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (s, r = document) => r.querySelector(s);

// 始める前に伝えること（受付表 No.173）。聞き取り票は録音しないので、録音の文は出さない
const surveyPoints = (lang) => { const s = sayOf(lang); return `${pointsHtml({ points: s.points.map(([h, t], i) => [h, i === 2 || i === 3 ? s.survey[i - 2] : t]) })}<p class="cs-start">${esc(s.start)}</p>`; };

export function surveyListHtml(surveys) {
  if (!surveys.length) return '';
  return `<section class="card svcard" aria-label="聞き取り票"><h2>聞き取り票（相手にスマホを渡す）</h2>
    <p class="note">相手の言葉で、数字で答えてもらう質問票です。名前や連絡先は聞きません。答え終わったらスマホを返してもらい、相手の属性を入力して送ります。</p>
    ${surveys.map((s) => `<div class="svrow"><div><b>${esc(s.title)}</b><span class="note">${esc(s.client_name || '')}・${esc(LANGS[s.lang] || s.lang)}・${(s.questions || []).length}問・自分が集めた回答 <b>${s.my_count || 0}</b>人</span></div>
      <button type="button" class="btn primary sm" data-svtake="${esc(s.id)}">相手に渡す</button></div>`).join('')}</section>`;
}

// 相手に見せる画面 → 学生の画面。submit(answers, respondent, place) が成功したら閉じる
export function openSurveyTake(survey, { submit, demo = false }) {
  const ui = UI[survey.lang] || UI.en; const qs = survey.questions || [];
  const st = { i: -1, ans: {}, phase: 'resp' };   // i = -1 はあいさつ。phase: resp（相手）→ back（学生）
  let d = $('#svTake');
  if (!d) { d = document.createElement('dialog'); d.id = 'svTake'; d.className = 'svtake'; document.body.appendChild(d); }
  d.setAttribute('aria-label', '聞き取り票');
  const opts = (q) => q.type === 'scale5' ? ui.scale.map((t, k) => ({ v: k + 1, t: `${k + 1}　${t}` }))
    : q.type === 'yesno' ? [{ v: 1, t: ui.yes }, { v: 2, t: ui.no }] : (q.options || []).map((o, k) => ({ v: k + 1, t: o.local || o.ja }));
  const paint = (msg = '') => {
    if (st.phase === 'back') {
      const n = Object.keys(st.ans).length;
      d.innerHTML = `<div class="svt-in student"><h2>ありがとうございました（学生の画面）</h2>
        <p class="note">${n}問に答えてもらいました。相手の属性と場所を入力して送ってください（<b>氏名・電話番号・メールは書かない</b>）。</p>
        <label class="f" for="svResp">相手の属性（任意）</label><input id="svResp" maxlength="80" placeholder="例：30代女性・会社員">
        <label class="f" for="svPlace">場所（任意）</label><input id="svPlace" maxlength="80" placeholder="例：Tops セントラルワールド店の前">
        <div class="row"><button type="button" class="btn primary wide" data-svsend>送る</button></div>
        <button type="button" class="link" data-svdrop>この回答を捨てる</button>
        <p class="msg err" role="status">${esc(msg)}</p></div>`;
      return;
    }
    if (st.i < 0) {
      d.innerHTML = `<div class="svt-in" lang="${esc(survey.lang)}"><p class="svt-lang">${esc(LANGS[survey.lang] || '')}</p>
        <p class="svt-intro">${esc(survey.intro_local || '')}</p>
        ${surveyPoints(survey.lang)}
        <button type="button" class="svt-big" data-svgo>${esc(ui.start)}</button>
        <button type="button" class="link svt-quit" data-svquit>やめる（学生）</button></div>`;
      return;
    }
    if (st.i >= qs.length) {
      d.innerHTML = `<div class="svt-in" lang="${esc(survey.lang)}"><p class="svt-q">${esc(survey.thanks_local || '🙏')}</p>
        <p class="svt-ret">${esc(ui.ret)}</p><button type="button" class="svt-big" data-svback>${esc(ui.send)}</button>
        <button type="button" class="link" data-svprev>${esc(ui.back)}</button></div>`;
      return;
    }
    const q = qs[st.i]; const cur = st.ans[q.id];
    d.innerHTML = `<div class="svt-in" lang="${esc(survey.lang)}"><p class="svt-n">${st.i + 1} / ${qs.length}</p><p class="svt-q">${esc(q.local || q.ja)}</p>
      <div class="svt-opts ${q.type}">${opts(q).map((o) => `<button type="button" class="svt-opt${cur === o.v ? ' on' : ''}" data-svans="${o.v}" aria-pressed="${cur === o.v}">${esc(o.t)}</button>`).join('')}</div>
      <div class="svt-nav"><button type="button" class="link" data-svprev>${esc(ui.back)}</button><button type="button" class="link" data-svskip>${esc(ui.skip)}</button></div></div>`;
  };
  paint();
  if (!d.open) d.showModal();
  d.oncancel = (e) => { if (st.phase === 'resp' && st.i >= 0) e.preventDefault(); };   // 相手が戻るボタンで閉じないように
  d.onclick = async (e) => {
    const t = e.target;
    if (t.closest('[data-svquit]') || t.closest('[data-svdrop]')) { d.close(); return; }
    if (t.closest('[data-svgo]')) { st.i = 0; paint(); return; }
    const a = t.closest('[data-svans]');
    if (a) { st.ans[qs[st.i].id] = +a.dataset.svans; paint(); setTimeout(() => { st.i++; paint(); }, demo ? 0 : 220); return; }
    if (t.closest('[data-svskip]')) { delete st.ans[qs[st.i].id]; st.i++; paint(); return; }
    if (t.closest('[data-svprev]')) { st.i = Math.max(-1, st.i - 1); paint(); return; }
    if (t.closest('[data-svback]')) { if (!Object.keys(st.ans).length) { st.i = 0; paint(); return; } st.phase = 'back'; paint(); return; }
    const send = t.closest('[data-svsend]');
    if (send) {
      send.disabled = true;
      try { await submit(st.ans, $('#svResp').value.trim(), $('#svPlace').value.trim()); d.close(); }
      catch (err) { const r = $('#svResp').value, p = $('#svPlace').value; paint('送れませんでした：' + err.message); $('#svResp').value = r; $('#svPlace').value = p; }
    }
  };
  return { answered: () => ({ ...st.ans }), count: optCount };
}
