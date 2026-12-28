// 参加企業の担当者の名刺（v45・運営だけ）。表は v10 の company_contacts（partner・学生・ログインなしには DB が出さない）
// 写真は読み取りにだけ使い、どこにも残さない。海外のバイヤー・取材先の名刺は入れない
import { esc } from './worldmap.js';
import { readCard } from './ocr.js';

export const FIELDS = [['contact_name', '氏名', 'text'], ['dept', '部署', 'text'], ['title', '役職', 'text'], ['tel', '電話', 'tel'], ['mobile', '携帯', 'tel'], ['email', 'メール', 'email'], ['fax', 'FAX', 'tel']];
export function cleanCard(f = {}) {
  const o = {}; for (const [k] of FIELDS) o[k] = String(f[k] ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim().slice(0, 120);
  o.met_on = /^\d{4}-\d{2}-\d{2}$/.test(f.met_on || '') ? f.met_on : null; o.is_main = !!f.is_main; return o;
}
export function checkCard(c, today) { if (!c.contact_name) return '氏名を入れる'; if (c.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) return 'メールの形が正しくない'; if (c.met_on && c.met_on > today) return '交換した日が先の日になっている'; return ''; }
// 会社名のちがい：（株）・株式会社・空白を外して、どちらかがもう一方を含めば同じとみなす
const plain = (t) => String(t || '').normalize('NFKC').replace(/株式会社|有限会社|合同会社|\((?:株|有|同)\)|（架空）|\(架空\)|[\s・.,]/g, '').toLowerCase();
export const sameCompany = (a, b) => { const x = plain(a), y = plain(b); return !x || !y || x.includes(y) || y.includes(x); };
export const sortCards = (l) => [...l].sort((a, b) => (b.is_main ? 1 : 0) - (a.is_main ? 1 : 0) || String(b.met_on || '').localeCompare(String(a.met_on || '')) || String(a.created_at || '').localeCompare(String(b.created_at || '')));

export function cardsHtml({ list, form, msg = '', busy = false, sure = '', today }) {
  const link = (k, v) => (!v ? '' : k === 'email' ? `<a href="mailto:${esc(v)}">${esc(v)}</a>` : k === 'fax' ? `FAX ${esc(v)}` : `<a href="tel:${esc(v.replace(/[^\d+]/g, ''))}">${esc(v)}</a>`);
  return `<section class="ncs" id="ncBox"><p class="note">見えるのは運営（SandBoxConnections）だけ。日本エージェンシーと学生には出ない。参加企業の担当の方だけを入れる。</p>${msg && !form ? `<p class="cmmsg" role="status">${esc(msg)}</p>` : ''}
   ${list.length ? `<ul class="ncl">${sortCards(list).map((c) => `<li><b>${esc(c.contact_name || '（氏名なし）')}</b>${c.is_main ? '<span class="tag nx">主な窓口</span>' : ''}<span>${esc([c.dept, c.title].filter(Boolean).join('　'))}</span>${['tel', 'mobile', 'email', 'fax'].map((k) => (c[k] ? `<span class="m">${link(k, c[k])}</span>` : '')).join('')}${c.met_on ? `<span class="m">${esc(c.met_on.replaceAll('-', '/'))} に交換</span>` : ''}<div class="row"><button type="button" class="btn sm" data-nc="edit" data-id="${esc(c.id)}">直す</button><button type="button" class="btn sm ghost" data-nc="del" data-id="${esc(c.id)}">${sure === c.id ? 'もう一度押すと消える（元に戻せない）' : '消す'}</button></div></li>`).join('')}</ul>` : '<p class="note">名刺はまだない。</p>'}
   ${form ? `<div class="ncf" id="ncForm"><label class="f w">名刺の写真から読み取る<input type="file" id="ncFile" accept="image/*"${busy ? ' disabled' : ''}></label><p class="note w">写真は、文字を読み取るために AI のサービス（Anthropic）へ送る。読み取ったあと、写真は残さない。手で入れてもよい。</p>${busy ? '<p class="w cmmsg" role="status">読み取っている…</p>' : ''}
     ${FIELDS.map(([k, l, ty]) => `<label class="f">${l}<input type="${ty}" data-ncf="${k}" maxlength="120" autocomplete="off" value="${esc(form[k] || '')}"${busy ? ' disabled' : ''}></label>`).join('')}<label class="f">交換した日<input type="date" data-ncf="met_on" max="${esc(today)}" value="${esc(form.met_on || '')}"></label><label class="chk w"><input type="checkbox" data-ncf="is_main"${form.is_main ? ' checked' : ''}> 主な窓口</label>
     <p class="w cmmsg" role="alert"${msg ? '' : ' hidden'}>${esc(msg)}</p><div class="row w"><button type="button" class="btn primary" data-nc="save"${busy ? ' disabled' : ''}>この名刺を残す</button><button type="button" class="btn ghost" data-nc="close">やめる</button></div></div>` : '<div class="row"><button type="button" class="btn" data-nc="add">名刺を足す</button></div>'}</section>`;
}
export const readCardForm = (box) => Object.fromEntries([...box.querySelectorAll('[data-ncf]')].map((x) => [x.dataset.ncf, x.type === 'checkbox' ? x.checked : x.value]));

/** 名刺の画面を el に出す。company：{ id, name } */
export async function mountCards(ctx, el, company, today, demo) {
  const S = { list: [], form: null, msg: '', busy: false, sure: '' }; const sb = ctx.sb;
  const paint = () => { if (el.isConnected) el.innerHTML = cardsHtml({ ...S, today }); }; const keep = () => { const f = el.querySelector('#ncForm'); if (f && S.form) S.form = { ...S.form, ...readCardForm(f) }; };
  const load = async () => { if (ctx.demo) { S.list = demo.filter((x) => x.company_id === company.id); return; } const r = await sb.from('company_contacts').select('id,contact_name,dept,title,tel,mobile,email,fax,met_on,is_main,created_at').eq('company_id', company.id).order('created_at'); if (r.error) throw r.error; S.list = r.data; };
  el.onclick = async (e) => {
    const b = e.target.closest('[data-nc]'); if (!b) return; keep(); const k = b.dataset.nc, id = b.dataset.id; S.msg = ''; if (k !== 'del') S.sure = '';
    try {
      if (k === 'add') S.form = { met_on: today, is_main: !S.list.length }; if (k === 'close') S.form = null; if (k === 'edit') S.form = { ...S.list.find((x) => x.id === id) };
      if (k === 'del') { if (S.sure !== id) { S.sure = id; paint(); return; } S.sure = ''; if (ctx.demo) demo.splice(demo.findIndex((x) => x.id === id), 1); else { const r = await sb.from('company_contacts').delete().eq('id', id); if (r.error) throw r.error; } await load(); S.msg = '名刺を消した。'; }
      if (k === 'save') {
        const c = cleanCard(S.form); const ng = checkCard(c, today); if (ng) { S.msg = `${ng}。`; paint(); return; } b.disabled = true;
        if (ctx.demo) { const i = demo.findIndex((x) => x.id === S.form.id); if (i >= 0) demo[i] = { ...demo[i], ...c }; else demo.push({ ...c, id: 'ccD' + Date.now(), company_id: company.id, created_at: new Date().toISOString() }); if (c.is_main) demo.forEach((x) => { if (x.company_id === company.id && x !== demo[i >= 0 ? i : demo.length - 1]) x.is_main = false; }); }
        else { const q = S.form.id ? sb.from('company_contacts').update({ ...c, updated_at: new Date().toISOString() }).eq('id', S.form.id) : sb.from('company_contacts').insert({ ...c, company_id: company.id }); const r = await q.select('id').single(); if (r.error) throw r.error;
          if (c.is_main) { const o = await sb.from('company_contacts').update({ is_main: false }).eq('company_id', company.id).neq('id', r.data.id).eq('is_main', true); if (o.error) throw o.error; } }
        S.form = null; await load(); S.msg = '名刺を残した。';
      }
    } catch (x) { S.msg = 'できなかった：' + (x.message || x); }
    paint();
  };
  el.onchange = async (e) => {
    if (e.target.id !== 'ncFile' || !e.target.files[0]) return; const file = e.target.files[0]; keep(); S.busy = true; S.msg = ''; paint();
    try { const r = await readCard(ctx, file); const got = cleanCard(r); for (const [k] of FIELDS) if (got[k]) S.form[k] = got[k]; S.msg = !FIELDS.some(([k]) => got[k]) ? '読み取れなかった。手で入れてください。' : sameCompany(r.company_name, company.name) ? '読み取った。まちがいがないか、名刺と見くらべてから残す。' : `名刺の会社名は「${String(r.company_name).slice(0, 60)}」。この企業の方か確かめてから残す。`; }
    catch (x) { S.msg = '読み取れなかった：' + (x.message || x); }
    S.busy = false; paint();
  };
  try { await load(); } catch (x) { S.msg = '名刺を読み込めなかった：' + (x.message || x); } paint();
}
