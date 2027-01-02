// 海外まるごと新聞のページ（v56）：メールの「◯月号を読む」から、ログインなしで開く。news.html?i=2027-01
// データベースの public_news(号) が、確認済み・送った号だけを返す。だれが開いたかは数えない
import { esc, NAME, PAGE_CSS, labelOf, pageHtml } from './news_core.js';
const CFG = window.APP_CONFIG || {}, main = document.getElementById('main'), q = new URLSearchParams(location.search), id = q.get('i') || '';
const keyHeaders = (k) => (k.startsWith('eyJ') ? { apikey: k, Authorization: `Bearer ${k}` } : { apikey: k });
const say = (s) => { main.innerHTML = `<p class="st">${esc(s)}</p>`; };
const draw = (d) => { document.title = `${NAME} ${labelOf(d.id)}`; main.innerHTML = `<style>${PAGE_CSS}</style>${pageHtml(d)}`; };
(async () => {
  if (q.has('demo')) { const { SAMPLE } = await import('./news_sample.js'); draw({ ...SAMPLE, org: '合同会社SandBoxConnections まるごと海外事業部', on: '2027-01-03' }); return; }
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(id)) { say('リンクが正しくありません。メールのボタンから、もう一度開いてください。'); return; }
  if (!CFG.supabaseUrl || !CFG.supabaseAnonKey) { say('ページの準備ができていません。'); return; }
  try {
    const r = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/public_news`, { method: 'POST', headers: { ...keyHeaders(CFG.supabaseAnonKey), 'Content-Type': 'application/json' }, body: JSON.stringify({ p_id: id }) });
    if (!r.ok) throw new Error(String(r.status)); const d = await r.json(); if (!d) { say('この号は、まだ公開していないか、見つかりません。'); return; } draw(d);
  } catch { say('読み込めませんでした。時間をおいて、もう一度開いてください。'); }
})();
