// 聞き取りの前に、相手へ伝えて了解をもらう画面（受付表 No.62・No.173）
// 学生が言葉を選ぶ → 相手に見せる → 相手が3つから選ぶ → スマホを返してもらう
import { SAY, SAY_LANGS, sayOf } from '../consent.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const pointsHtml = (s) => `<dl class="cs-pts">${s.points.map(([h, t]) => `<div><dt>${esc(h)}</dt><dd>${esc(t)}</dd></div>`).join('')}</dl>`;

// wantRec：録音ボタンから開いたとき。done({ agreed, rec, self }) を1回だけ呼ぶ（self＝相手がいない自分のメモ）。閉じただけなら呼ばない
export function openConsent({ lang = 'en', wantRec = false, done }) {
  let d = document.querySelector('#csAsk');
  if (!d) { d = document.createElement('dialog'); d.id = 'csAsk'; d.className = 'svtake'; document.body.appendChild(d); }
  d.setAttribute('aria-label', '相手への説明と了解');
  const st = { lang: SAY[lang] ? lang : 'en', phase: 'set', ans: null, ja: false };
  const paint = () => {
    const s = sayOf(st.lang);
    if (st.phase === 'set') {
      d.innerHTML = `<div class="svt-in cs-set"><h2>話を聞く前に、相手に説明します</h2>
        <p class="note">目的・使い道・保管の期間を、相手の言葉で見せて、了解をもらいます。子どもには聞かないでください。</p>
        <label class="f" for="csLang">相手の言葉</label><select id="csLang">${Object.entries(SAY_LANGS).map(([k, v]) => `<option value="${k}"${k === st.lang ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>
        <button type="button" class="btn primary wide" data-cs="show">相手に見せる</button>
        <button type="button" class="btn wide" data-cs="talk">口で伝える（電話・オンラインなど）</button>
        ${wantRec ? '<button type="button" class="link" data-cs="self">相手はいない（自分のメモを録音する）</button>' : ''}
        <button type="button" class="link" data-cs="close">閉じる</button></div>`;
    } else if (st.phase === 'talk') {
      const j = SAY.ja;
      d.innerHTML = `<div class="svt-in cs-set"><h2>この5つを口で伝えます</h2>${st.lang === 'ja' ? '' : `<p class="note">上が${esc(SAY_LANGS[st.lang])}、下が日本語です。</p>`}
        <dl class="cs-pts small">${s.points.map(([h, t], i) => `<div><dt lang="${esc(st.lang)}">${esc(h)}</dt><dd lang="${esc(st.lang)}">${esc(t)}</dd>${st.lang === 'ja' ? '' : `<dd class="note">${esc(j.points[i][1])}</dd>`}</div>`).join('')}</dl>
        <span class="f">相手の答え</span>
        <button type="button" class="btn primary wide" data-csans="yes">協力する・録音もよい</button>
        <button type="button" class="btn wide" data-csans="norec">協力する・録音はしない</button>
        <button type="button" class="btn wide" data-csans="no">協力しない</button>
        <button type="button" class="link" data-cs="back">戻る</button></div>`;
    } else if (st.phase === 'ask') {
      d.innerHTML = `<div class="svt-in cs-ask" lang="${esc(st.lang)}"><h2 class="cs-t">${esc(s.title)}</h2><p class="cs-h">${esc(s.hello)}</p>${pointsHtml(s)}
        <div class="svt-opts"><button type="button" class="svt-opt cs-yes" data-csans="yes">${esc(s.yes)}</button><button type="button" class="svt-opt" data-csans="norec">${esc(s.norec)}</button><button type="button" class="svt-opt" data-csans="no">${esc(s.no)}</button></div>
        <button type="button" class="link svt-quit" data-cs="back" lang="ja">戻る（学生）</button></div>`;
    } else {
      const ok = st.ans !== 'no';
      d.innerHTML = `<div class="svt-in cs-ask"><p class="svt-q" lang="${esc(st.lang)}">${esc(ok ? s.thanks : s.bye)}</p>
        <div class="cs-back"><b>学生の画面</b><p>${st.ans === 'yes' ? '相手は「協力する・録音もよい」と答えました。' : st.ans === 'norec' ? '相手は「協力する・録音はしない」と答えました。メモで残してください。' : '相手は「協力しない」と答えました。お礼を言って終わりにします。何も保存しません。'}</p>
        <button type="button" class="btn primary wide" data-cs="fin">${st.ans === 'yes' && wantRec ? '録音を始める' : ok ? '記録を続ける' : '終わる'}</button></div></div>`;
    }
    d.scrollTop = 0;
  };
  const fin = (r) => { d.close(); done(r); };
  paint(); if (!d.open) d.showModal();
  d.oncancel = (e) => { if (st.phase === 'ask' || st.phase === 'back') e.preventDefault(); };   // 相手が戻るボタンで閉じないように
  d.onchange = (e) => { if (e.target.id === 'csLang') st.lang = e.target.value; };
  d.onclick = (e) => {
    const a = e.target.closest('[data-csans]');
    if (a) { st.ans = a.dataset.csans; st.phase = 'back'; paint(); return; }
    const k = e.target.closest('[data-cs]')?.dataset.cs; if (!k) return;
    if (k === 'close') { d.close(); return; }
    if (k === 'self') { fin({ agreed: false, rec: false, self: true }); return; }
    if (k === 'fin') { fin({ agreed: st.ans !== 'no', rec: st.ans === 'yes', self: false }); return; }
    st.phase = { show: 'ask', talk: 'talk', back: 'set' }[k]; paint();
  };
}
