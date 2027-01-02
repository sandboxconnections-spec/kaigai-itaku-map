// 海外まるごと新聞の宛先：担当者とメールを、Excel の表からまとめて入れる画面（運営だけ）。登録する前に、1行ずつ結果を見せる
import { esc } from './news_core.js';
import { cardOf, go, plan, template, toSend } from './mail_import.js';
const $ = (s, r = document) => r.querySelector(s);
const order = (r) => (r.email && r.company && !r.exact ? 0 : r.do === 'skip' ? 2 : 1);   // 人が選ぶ行は、選んだあとも上に残す（行が動くと見失うため）
/** ctx・list（宛先の一覧）・contacts（今ある名刺。デモではここに足す）・rows（宛先の記録）・done(文)：登録したあと */
export function openImport({ ctx, list, contacts, rows: recs, done }) {
  const own = list.filter((x) => x.id), S = { text: '', picks: {}, p: { rows: [], error: '' }, send: false, busy: false }; let d = $('#dNwImp'), t = 0;
  if (d) d.remove(); d = document.createElement('dialog'); d.id = 'dNwImp'; d.className = 'wide'; d.setAttribute('aria-label', 'メールをまとめて入れる'); document.body.append(d);
  d.innerHTML = `<div class="dhead"><h2>メールをまとめて入れる</h2><button type="button" class="btn" data-mi="close" aria-label="閉じる">×</button></div>
    <ol class="mihow"><li>Excel かスプレッドシートに、<b>会社名・担当者・メール</b>の表を用意する（部署・役職の列もあれば読む）。<button type="button" class="btn sm" data-mi="tpl">まだメールのない企業の名前をコピー</button></li><li>表を選んでコピーし、下に貼る。</li><li>結果を見て、登録する。</li></ol>
    <label class="nwf">表を貼るところ<textarea id="miText" rows="6" spellcheck="false" placeholder="会社名　担当者　メール"></textarea></label><p class="note" id="miMsg" role="status"></p><div id="miOut"></div>`;
  const say = (s, err = false) => { $('#miMsg', d).textContent = s; $('#miMsg', d).classList.toggle('err', err); };
  const pickHtml = (r) => `<select data-mipick="${r.n}" aria-label="${esc(r.company)}はどの企業か"><option value="?"${S.picks[r.n] == null ? ' selected' : ''} disabled>企業を選ぶ</option><option value=""${S.picks[r.n] === '' ? ' selected' : ''}>入れない</option>${r.near.length ? `<optgroup label="似ている企業">${r.near.map(opt(r)).join('')}</optgroup>` : ''}<optgroup label="ほかの企業">${own.filter((x) => !r.near.includes(x)).map(opt(r)).join('')}</optgroup></select>`;
  const opt = (r) => (x) => `<option value="${esc(x.id)}"${S.picks[r.n] === x.id ? ' selected' : ''}>${esc(x.name)}</option>`;
  const paint = () => {
    S.p = plan(S.text, { list: own, contacts, picks: S.picks }); const { rows, error, over } = S.p; if (!S.text.trim()) { $('#miOut', d).innerHTML = ''; return; } if (error || !rows.length) { $('#miOut', d).innerHTML = `<p class="note err">${esc(error || '会社の行が見つからない。見出しの下の行も一緒に貼る')}</p>`; return; }
    const ok = go(rows), pick = rows.filter((r) => r.do === 'pick').length, skip = rows.filter((r) => r.do === 'skip'), blank = skip.filter((r) => r.why === 'メールが空').length, send = toSend(rows, own).length;
    const show = rows.filter((r) => r.why !== 'メールが空').sort((a, b) => order(a) - order(b) || a.n - b.n);
    $('#miOut', d).innerHTML = `<p class="nwsum"><b>登録する ${ok.length}件</b>　企業を選ぶ ${pick}件　入れない ${skip.length}件${blank ? `（うちメールが空 ${blank}件）` : ''}</p>${over ? `<p class="note err">500行までを読んだ。残りの${over}行は、分けて貼る。</p>` : ''}
      ${show.length ? `<div class="tscroll"><table class="sttable nwto mit"><thead><tr><th>貼った会社名</th><th>登録する企業</th><th>担当者・メール</th><th>結果</th></tr></thead><tbody>${show.map((r) => `<tr class="mi-${r.do}"><td><b>${esc(r.company || '（空）')}</b></td><td>${r.company && !r.exact && (r.email || r.do === 'pick') ? pickHtml(r) : esc(own.find((x) => x.id === r.id)?.name || '')}</td><td>${esc([r.dept, r.title, r.contact_name].filter(Boolean).join(' ') || '（名前なし。「ご担当者」で登録する）')}<small>${esc(r.email || r.raw)}</small></td><td>${r.do === 'pick' ? '<b class="nwno">企業を選ぶ</b>' : r.do === 'skip' ? '入れない' : `<b>${r.do === 'fill' ? 'メールを足す' : '登録する'}</b>`}${r.do === 'skip' || r.do === 'pick' ? `<small>${esc(r.why)}</small>` : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <div class="nwbox mido"><label class="nwck"><input type="checkbox" id="miSend"${S.send ? ' checked' : ''}> 登録する企業のうち、まだ決めていない${send}社を「送る」にする</label><p class="note">「送らない」「配信停止」の企業は変わらない。ここで登録しても、企業にメールは送られない。${pick ? `企業を選んでいない${pick}件は登録されない。` : ''}</p><button type="button" class="btn primary" data-mi="save"${ok.length && !S.busy ? '' : ' disabled'}>${ok.length}件を登録する</button></div>`;
  };
  async function save() {
    const rows = S.p.rows, add = rows.filter((r) => r.do === 'add').map(cardOf), fill = rows.filter((r) => r.do === 'fill'), send = S.send ? toSend(rows, own) : [], now = new Date().toISOString();
    if (ctx.demo) { add.forEach((c, i) => contacts.push({ ...c, id: `ccI${Date.now()}${i}`, created_at: now })); fill.forEach((r) => { contacts.find((c) => c.id === r.card).email = r.email; }); send.forEach((id) => recs.push({ company_id: id, state: '送る', note: '' })); }
    else {
      const ok = ({ error }) => { if (error) throw new Error(error.message); };
      if (add.length) ok(await ctx.sb.from('company_contacts').insert(add));
      for (const r of fill) ok(await ctx.sb.from('company_contacts').update({ email: r.email, updated_at: now }).eq('id', r.card).eq('email', ''));
      if (send.length) ok(await ctx.sb.from('news_recipients').upsert(send.map((id) => ({ company_id: id, state: '送る' })), { onConflict: 'company_id', ignoreDuplicates: true }));
    }
    return `${add.length + fill.length}件のメールを登録した。${send.length ? `${send.length}社を「送る」にした。` : ''}`;
  }
  d.addEventListener('input', (e) => { if (e.target.id !== 'miText') return; S.text = e.target.value; S.picks = {}; say(''); clearTimeout(t); t = setTimeout(paint, 200); });
  d.addEventListener('change', (e) => { const x = e.target; if (x.id === 'miSend') S.send = x.checked; else if (x.dataset.mipick) { S.picks[+x.dataset.mipick] = x.value; paint(); } });
  d.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-mi]'); if (!b || S.busy) return; const k = b.dataset.mi; if (k === 'close') { d.close(); return; }
    if (k === 'tpl') { try { await navigator.clipboard.writeText(template(own)); say(`${template(own).split('\n').length - 1}社の名前をコピーした。Excel に貼って、担当者とメールを埋める。`); } catch { say('コピーできなかった。', true); } return; }
    clearTimeout(t); paint(); S.busy = true; $('[data-mi="save"]', d).disabled = true; say('登録している…');
    try { const m = await save(); S.text = ''; d.close(); await done(m); } catch (err) { S.busy = false; say(`最後まで登録できなかった：${err.message || ''}。閉じて開き直し、同じ表を貼ると、残りだけを登録できる`, true); }
  });
  d.addEventListener('close', () => d.remove()); d.showModal();
}
