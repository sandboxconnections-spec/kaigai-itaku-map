// 確認済みの海外ニュースから選ぶ小さな画面（概況報告・海外まるごと新聞で使う）。選ぶと use(ニュース) を呼ぶ。use が文を返したら、それを出す
import { esc } from './news_core.js';
import { loadNews } from './news_store.js';
import { pick } from './news_stock.js';
export async function openNewsPick(ctx, { title, label = 'これを入れる', countries = null, about = '', from = '', to = '9999', use }) {
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), all = await loadNews(ctx); if (!all) throw new Error('データベースの更新（v57）がまだ流れていない'); const cs = countries || [...new Set(all.map((x) => x.country))], l = pick(all, { countries: cs, from, to, today, about });
  document.querySelector('#dNewsPick')?.remove(); const d = document.createElement('dialog'); d.id = 'dNewsPick'; d.className = 'wide'; d.setAttribute('aria-label', title); document.body.append(d);
  d.innerHTML = `<div class="dhead"><h2>${esc(title)}</h2><button type="button" class="btn" data-npclose aria-label="閉じる">×</button></div><p class="note">確認済みのニュースだけが出る（${esc(cs.join('・') || '国がまだ')}）。足りないときは「インテリジェンス › 海外ニュース」で入れて、確認する。</p><p class="note" id="npMsg" role="status"></p>${l.length ? l.slice(0, 60).map((x) => `<article class="wncard"><p class="wntag"><b>${esc(x.country)}</b><span>${esc(x.topic)}</span><span class="${x.stage === '決まったこと' ? '' : 'y'}">${esc(x.stage)}</span><span>${esc(x.happened_on)}</span>${x.old ? '<span class="y">今の状況を確かめる</span>' : ''}</p><h3>${esc(x.title)}</h3><p>${esc(x.body)}</p><p class="note">出典：<a href="${esc(x.source_url)}" target="_blank" rel="noopener noreferrer">${esc(x.source_name)}</a></p><button type="button" class="btn sm primary" data-npuse="${esc(x.id)}">${esc(label)}</button></article>`).join('') : '<p class="empty">使えるニュースがまだない。</p>'}`;
  d.addEventListener('click', async (e) => { if (e.target.closest('[data-npclose]')) { d.close(); return; } const b = e.target.closest('[data-npuse]'); if (!b) return; const m = await use(l.find((x) => x.id === b.dataset.npuse)); d.querySelector('#npMsg').textContent = m.text; if (m.ok) { b.disabled = true; b.textContent = '入れた'; } });
  d.addEventListener('close', () => d.remove()); d.showModal();
}
