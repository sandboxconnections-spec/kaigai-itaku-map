// 活動報告の自動のお知らせ（v43）：運営の画面に出すまとめと、通知が届かない学生に送る文
// だれに送るかの決まりは DB（report_remind_base）だけに書く。ここでは、その結果を並べるだけ
import { esc } from './worldmap.js';

export const HOURS = Array.from({ length: 13 }, (_, i) => i + 8);
/** v：report_remind_view の結果。ready：通知を受け取れる学生 { id: 台数 } */
export function remindGroups(v, ready = {}) {
  const rows = (v?.rows || []).filter((r) => r.state !== 'home'); const pick = (f) => rows.filter(f);
  return {
    reach: pick((r) => ready[r.student_id] && r.state !== 'never' && r.state !== 'stopped'),   // オンにすると届く学生
    noset: pick((r) => !ready[r.student_id]),                                                  // 通知の設定がまだ
    stopped: pick((r) => r.state === 'stopped'), never: pick((r) => r.state === 'never'),
    told: pick((r) => r.sent_at),                                                              // きょう知らせた
    total: rows.length,
  };
}
// 通知の設定がまだの学生に、LINE などで送る文（送るのは人。名前は入れない）
export const setupText = (url) => ['おつかれさまです。活動報告の「お知らせ」がスマホに届くように、設定をお願いします（2分ほどです）。', '', `1. スマホで調査アプリを開く：${url}`, '2. ホームの「はじめの設定」の案内のとおりに、ホーム画面に追加する', '3. ホーム画面のアイコンから開き直して、「通知を許可する」を押す', '', '本日の活動報告がまだの方は、あわせてお願いします。お休みの日は「本日は休み」を押すだけで大丈夫です。'].join('\n');

export function remindHtml(v, ready, name, ask) {
  if (!v) return ''; const g = remindGroups(v, ready); const tags = (a) => a.map((r) => `<span class="tag">${esc(name(r.student_id))}</span>`).join(' ');
  const fold = (t, a, note) => (a.length ? `<details class="rmd"><summary>${t}<b>${a.length}人</b></summary><p class="note">${note}</p><p>${tags(a)}</p></details>` : '');
  const go = ask ? `もう一度押すと、${g.reach.length}人のスマホに届くようになる` : 'オンにする';
  return `<section class="rmc" id="rmCard" aria-label="報告がまだの学生への自動のお知らせ">
    <h3>報告がまだの学生への自動のお知らせ <span class="tag ${v.enabled ? 'ok' : ''}">${v.enabled ? 'オン' : 'オフ'}</span></h3>
    <p>学生の現地の <select id="rmHour" aria-label="お知らせの時刻">${HOURS.map((h) => `<option value="${h}"${h === v.hour ? ' selected' : ''}>${h}時</option>`).join('')}</select> に、その日の報告がまだの学生のスマホへ、1日1回だけ知らせる。</p>
    <div class="row">${v.enabled ? '<button type="button" class="btn sm" data-rm="off">オフにする</button>' : `<button type="button" class="btn sm primary" data-rm="on">${go}</button>`}${ask ? '<button type="button" class="btn sm ghost" data-rm="cancel">やめる</button>' : ''}</div>
    <p class="rmn">お知らせが届く学生 <b>${g.reach.length}人</b>／${g.total}人${g.told.length ? `　きょう知らせた <b>${g.told.length}人</b>` : ''}${v.sent14 ? `　この14日：知らせた ${v.sent14}回のうち、その日に報告 <b>${v.back14}回</b>` : ''}</p>
    ${g.noset.length ? `<div class="rmw"><p><b>通知の設定がまだの学生 ${g.noset.length}人</b>には、お知らせが届かない。LINE などで、設定のお願いを送る。</p><p>${tags(g.noset)}</p><button type="button" class="btn sm" data-rm="copy">送る文をコピー</button></div>` : ''}
    ${fold('7日以上 報告がない学生', g.stopped, '自動では知らせない。人から連絡して、安否を確かめる。帰国した学生は「学生と担当」に帰国日を入れる。')}
    ${fold('一度も報告していない学生', g.never, '渡航前のことが多いので、自動では知らせない。1回目の報告をすると、次の日から対象になる。')}
    <p class="warnline" id="rmMsg" role="alert" hidden></p></section>`;
}
