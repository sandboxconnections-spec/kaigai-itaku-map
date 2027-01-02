// 海外まるごと新聞：AI で下書きを作る画面（運営だけ）。使うのは確認済みの海外ニュースだけ。できた文は下書きで、人が直し、運営が確認するまで送れない
import { esc, labelOf } from './news_core.js';
import { loadNews } from './news_store.js';
import { pick, toArticle } from './news_stock.js';
const DAYS = 100, MAX = 20;
/** 使えるニュース：確認済みで100日以内。前の号で使ったもの・古い「検討中」は外す。多くても20件 */
export function candidates(all, usedUrls, today) { const from = new Date(Date.parse(today) - DAYS * 864e5).toISOString().slice(0, 10), used = new Set(usedUrls); return pick(all, { countries: [...new Set(all.map((x) => x.country))], from, today }).filter((x) => !x.old && !used.has(x.source_url)).slice(0, MAX); }
/** これまでの号で使った出典のリンク */
export const usedIn = (issues, exceptId) => issues.filter((x) => x.id !== exceptId).flatMap((x) => (x.content?.items || []).flatMap((a) => String(a.sources || '').match(/https:\/\/\S+/g) || []));
const demo = (list, n) => ({ subject: `${list[0].country}の動き：お手元の値段に関わりますか？（デモの文）`, intro: 'これはデモの文です。本番では、選んだニュースから AI が書きます。', lead: 'デモの文です。', steps: '現地の販売店に、値段を変えるかを聞く。', items: list.slice(0, n).map(toArticle), dropped: 0, skipped: 0 });
async function ask(ctx, body, list) {
  if (ctx.demo) { await new Promise((r) => setTimeout(r, 500)); return demo(list.filter((x) => body.ids.includes(x.id)), body.auto ? body.count : 6); }
  const { data, error } = await ctx.sb.functions.invoke('ocr-extract', { body }); if (error) { let m = error.message || ''; try { const j = await error.context?.json?.(); if (j?.error) m = j.error; } catch { /* 上の文のまま */ } throw new Error(/image|画像/.test(m) ? 'AI の機能の更新がまだ。管理者に知らせる' : m); } if (data?.error) throw new Error(data.error); return data;
}
/** id：号／issues：今ある号／has：もう文が入っているか／done(下書き, 文)：できたあと */
export async function openAi(ctx, { id, issues, has, done }) {
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), all = await loadNews(ctx); if (!all) throw new Error('データベースの更新（v57）がまだ流れていない'); const list = candidates(all, usedIn(issues, id), today), S = { auto: true, n: Math.min(3, list.length) || 1, on: new Set(), busy: false };
  document.querySelector('#dNewsAi')?.remove(); const d = document.createElement('dialog'); d.id = 'dNewsAi'; d.className = 'wide'; d.setAttribute('aria-label', 'AIで作る'); document.body.append(d);
  const paint = (msg = '', err = false) => { const ok = list.length && (S.auto || S.on.size) && !S.busy;
    d.innerHTML = `<div class="dhead"><h2>${esc(labelOf(id))}を、AIで作る</h2><button type="button" class="btn" data-na="close" aria-label="閉じる">×</button></div>
    <p class="note">「海外ニュース」で確認済みにしたものから、件名・メール・ページの文をまとめて作る。できるのは下書き。読んで直し、運営が確認するまで送れない。</p>
    ${list.length ? `<div class="naway" role="radiogroup" aria-label="記事の選び方"><label class="nwck"><input type="radio" name="naWay" value="1"${S.auto ? ' checked' : ''}> <span><b>おまかせで選ぶ</b><small>使えるニュース${list.length}件から、AIが企業に関わりの深いものを選ぶ</small></span></label>${S.auto ? `<label class="nan">記事の数 <select id="naN">${[2, 3, 4].filter((x) => x <= Math.max(2, list.length)).map((x) => `<option${x === S.n ? ' selected' : ''}>${x}</option>`).join('')}</select></label>` : ''}<label class="nwck"><input type="radio" name="naWay" value=""${S.auto ? '' : ' checked'}> <span><b>自分で選ぶ</b><small>選んだものを、すべて記事にする（6件まで）</small></span></label></div>
    ${S.auto ? '' : `<div class="nalist">${list.map((x) => `<label class="nwck"><input type="checkbox" data-naon="${esc(x.id)}"${S.on.has(x.id) ? ' checked' : ''}${!S.on.has(x.id) && S.on.size >= 6 ? ' disabled' : ''}> <span><b>${esc(x.title)}</b><small>${esc([x.country, x.topic, x.stage, x.happened_on].join('・'))}</small></span></label>`).join('')}</div>`}
    ${has ? '<p class="note err">今の文は、AIの文に置きかわる。保存するまでは、画面を開き直すと元に戻る。</p>' : ''}<p class="note${err ? ' err' : ''}" id="naMsg" role="status">${esc(msg)}</p><div class="nwsave"><button type="button" class="btn primary" data-na="go"${ok ? '' : ' disabled'}>${S.busy ? 'AIが作っている…（30秒ほど）' : 'AIで下書きを作る'}</button></div>` : `<p class="empty">使えるニュースがまだない。「インテリジェンス › 海外ニュース」で確認済みにすると、ここで使える（${DAYS}日以内のもの。前の号で使ったものは出ない）。</p>`}`; };
  d.addEventListener('change', (e) => { const x = e.target; if (x.name === 'naWay') { S.auto = !!x.value; paint(); d.querySelector('[name="naWay"]:checked').focus(); } else if (x.id === 'naN') S.n = +x.value; else if (x.dataset.naon) { const k = x.dataset.naon; if (x.checked) S.on.add(k); else S.on.delete(k); paint(); d.querySelector(`[data-naon="${CSS.escape(k)}"]`)?.focus(); } });
  d.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-na]'); if (!b || b.disabled) return; if (b.dataset.na === 'close') { d.close(); return; } if (S.busy) return; S.busy = true; paint();
    try { const r = await ask(ctx, { mode: 'paper', issue: id, ids: S.auto ? list.map((x) => x.id) : [...S.on], count: S.n, auto: S.auto }, list); if (!d.isConnected) return; S.busy = false;
      await done({ subject: r.subject, content: { intro: r.intro, lead: r.lead, steps: r.steps, items: r.items } }, `AIが下書きを作った（記事${r.items.length}つ）。${r.dropped ? `元のニュースにない数字が入った文を${r.dropped}か所外した。` : ''}${r.skipped ? `${r.skipped}件は記事にならなかった。` : ''}読んで、直す。`); d.close();
    } catch (err) { S.busy = false; if (d.isConnected) paint(`作れなかった：${err.message || ''}`, true); }
  });
  d.addEventListener('close', () => d.remove()); paint(); d.showModal();
}
