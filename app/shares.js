// 企業向けの進捗ページのリンク（v23・運営だけ）：作る・コピー・取り消し
// 見せる範囲は、SandBoxConnections と日本エージェンシーの合意で決める。合意までは「分かったことの文も見せる」をオフのまま使う
import { esc } from './worldmap.js';

const $ = (s, r = document) => r.querySelector(s);
const jd = (iso) => (iso ? String(iso).slice(0, 10) : '');
export const shareUrl = (token) => new URL('share.html', location.href.split('#')[0].split('?')[0].replace(/[^/]*$/, '')).href + '#' + token;

export async function openShares(ctx, project) {
  let d = $('#dShares');
  if (!d) { d = document.createElement('dialog'); d.id = 'dShares'; d.setAttribute('aria-label', '企業向けの進捗ページ'); document.body.appendChild(d); }
  const S = { list: [], msg: '' };
  const load = async () => {
    if (ctx.demo) { S.list = S.list.length ? S.list : []; return; }
    const r = await ctx.sb.from('project_shares').select('*').eq('project_id', project.id).order('created_at', { ascending: false });
    if (r.error) throw new Error(r.error.message.includes('does not exist') ? 'データベースの更新（v23）がまだ流れていない。' : r.error.message);
    S.list = r.data;
  };
  const live = (s) => !s.revoked && new Date(s.expires_at) > new Date();
  const paint = () => {
    d.innerHTML = `<div class="dhead"><h2>企業向けの進捗ページ（${esc(project.client_name)}）</h2><button class="btn" data-shclose aria-label="閉じる">×</button></div>
      <p class="note">ログインなしで見られるリンク。見せるのは <b>STEP の状態</b>と<b>報告書の項目ごとの確認済みの材料の数</b>だけ（学生・場所・相手・未確認の材料・費用は出さない）。<a href="share.html?demo" target="_blank" rel="noopener">見え方の見本</a></p>
      <div class="shnew"><label>宛先のメモ（社内用）<input id="shLabel" maxlength="60" placeholder="例：先方のご担当者向け"></label>
        <label>見られる期間<select id="shDays"><option value="30">30日</option><option value="60" selected>60日</option><option value="90">90日</option><option value="180">180日</option></select></label>
        <label class="chk"><input type="checkbox" id="shFind"> 確認済みの「分かったこと」の文も見せる（<b>SandBoxConnections と日本エージェンシーの合意のあと</b>にオン）</label>
        <button type="button" class="btn primary" data-shmake>リンクを作る</button></div>
      <p class="note" id="shMsg" role="status">${esc(S.msg)}</p>
      ${S.list.length ? `<table class="sttable"><thead><tr><th>宛先</th><th>期限</th><th>見せる範囲</th><th>見た回数</th><th></th></tr></thead><tbody>${S.list.map((s) => `<tr class="${live(s) ? '' : 'off'}"><td>${esc(s.label || '—')}</td><td>${esc(jd(s.expires_at))}${s.revoked ? '<br><span class="tag ng">取り消し済み</span>' : new Date(s.expires_at) <= new Date() ? '<br><span class="tag">期限切れ</span>' : ''}</td>
        <td>${s.show_findings ? '進み具合＋分かったこと' : '進み具合だけ'}</td><td class="num">${s.views || 0}${s.last_viewed_at ? `<br><small>${esc(jd(s.last_viewed_at))}</small>` : ''}</td>
        <td>${live(s) ? `<button class="chip" data-shcopy="${esc(s.token)}">リンクをコピー</button> <button class="link" data-shoff="${esc(s.token)}">取り消す</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="note">まだリンクはない。</p>'}`;
  };
  try { await load(); } catch (err) { S.msg = err.message; }
  paint();
  if (!d.open) d.showModal();
  d.onclick = async (e) => {
    const t = e.target;
    if (t.closest('[data-shclose]')) { d.close(); return; }
    if (t.closest('[data-shmake]')) {
      const days = +$('#shDays').value; const doc = { project_id: project.id, label: $('#shLabel').value.trim(), show_findings: $('#shFind').checked, expires_at: new Date(Date.now() + days * 864e5).toISOString(), created_by: ctx.email() || '' };
      try {
        let row;
        if (ctx.demo) row = { ...doc, token: 'DEMO' + Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32), revoked: false, views: 0, created_at: new Date().toISOString() };
        else { const r = await ctx.sb.from('project_shares').insert(doc).select().single(); if (r.error) throw new Error(r.error.message); row = r.data; }
        S.list.unshift(row);
        try { await navigator.clipboard.writeText(shareUrl(row.token)); S.msg = `リンクを作ってコピーした（${days}日）。メールなどで先方に送る。${ctx.demo ? 'デモなので、このリンクは開けない。' : ''}`; }
        catch { S.msg = `リンクを作った：${shareUrl(row.token)}`; }
      } catch (err) { S.msg = '作れなかった：' + err.message; }
      paint(); return;
    }
    const c = t.closest('[data-shcopy]');
    if (c) { try { await navigator.clipboard.writeText(shareUrl(c.dataset.shcopy)); S.msg = 'リンクをコピーした。'; } catch { S.msg = shareUrl(c.dataset.shcopy); } paint(); return; }
    const off = t.closest('[data-shoff]');
    if (off) {
      const s = S.list.find((x) => x.token === off.dataset.shoff); if (!s) return;
      try { if (!ctx.demo) { const r = await ctx.sb.from('project_shares').update({ revoked: true }).eq('token', s.token); if (r.error) throw new Error(r.error.message); } s.revoked = true; S.msg = '取り消した。このリンクはもう開けない。'; }
      catch (err) { S.msg = '取り消せなかった：' + err.message; }
      paint();
    }
  };
}
