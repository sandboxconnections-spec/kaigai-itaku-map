// 企業向けの進捗ページ（v23）：運営が送ったリンク（# のあとが鍵）で、ログインなしで見る
// データベースの project_progress(鍵) が、見せてよいものだけを返す（学生・場所・相手・未確認の材料・費用は返さない）
const CFG = window.APP_CONFIG || {};
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const jdate = (iso) => { if (!iso) return ''; const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return `${y}年${m}月${d}日`; };
// 公開キー：古い形式（eyJ…）は Authorization にも付ける。新しい形式（sb_publishable_…）は apikey だけ（Authorization に入れると断られる）
const keyHeaders = (k) => (k.startsWith('eyJ') ? { apikey: k, Authorization: `Bearer ${k}` } : { apikey: k });
const main = document.getElementById('main');

const DEMO = {
  client_name: 'サンプル食品株式会社（架空）', product_name: 'ゆず塩こうじだれ', country: 'タイ', city: 'バンコク', expires_at: new Date(Date.now() + 60 * 864e5).toISOString(), updated_at: new Date().toISOString(),
  steps: [{ step: 1, status: '確定', start_date: '2026-09-01' }, { step: 2, status: '報告済み', start_date: '2026-09-10', report_date: '2026-09-20' }, { step: 3, status: '進行中', start_date: '2026-09-21' }, { step: 4, status: '未着手' }, { step: 5, status: '未着手' }],
  items: [['調査の目的と仮説', 1, 1], ['国の概況', 2, 1], ['市場の大きさと伸び', 2, 1], ['規制・制度', 2, 0], ['競合商品と価格', 5, 6], ['使う場面', 3, 2], ['消費者の評価', 5, 12], ['輸入業者・バイヤーの条件', 2, 1]].map(([name, goal, count]) => ({ name, goal, count, hint: '' })),
  findings: null,
};

function render(d) {
  const st = (s) => (s.status === '確定' || s.status === '報告済み' ? 'done' : s.status === '進行中' ? 'go' : '');
  const full = d.items.filter((i) => i.goal <= 0 || i.count >= i.goal).length;
  main.innerHTML = `<header class="top"><p class="k">海外市場調査の進み具合</p><h1>${esc(d.client_name)} 様</h1>
      <p>${esc(d.product_name)}${d.country ? `｜${esc(d.country)}${d.city ? `・${esc(d.city)}` : ''}` : ''}</p>
      <p class="note">${esc(jdate(d.updated_at))} 時点</p></header>
    <section class="card"><h2>調査の段階</h2><ol class="steps">${d.steps.map((s) => `<li class="${st(s)}"><b>STEP${s.step}</b>${esc(s.status)}${s.report_date ? `<br>報告 ${esc(String(s.report_date).slice(5).replace('-', '/'))}` : ''}</li>`).join('')}</ol></section>
    <section class="card"><h2>報告書の材料（${full}／${d.items.length}項目がそろっています）</h2>
      <p class="note">現地で集め、運営が確かめた材料の数です（確認待ちは数えていません）。</p>
      <ul class="items">${d.items.map((i) => { const f = i.goal <= 0 || i.count >= i.goal; const pct = i.goal ? Math.min(100, Math.round(i.count / i.goal * 100)) : 100;
        return `<li class="${f ? 'full' : i.count ? 'part' : ''}"><span class="nm">${esc(i.name)}${i.hint ? `<small>${esc(i.hint)}</small>` : ''}</span><span class="bar" aria-label="${i.count}／${i.goal}"><i style="width:${pct}%"></i></span><span class="st">${f ? 'そろった' : i.count ? '集めている' : 'これから'}</span></li>`; }).join('')}</ul></section>
    ${Array.isArray(d.findings) && d.findings.length ? `<section class="card"><h2>分かったこと（運営が確かめたもの・新しい順）</h2><ul class="find">${d.findings.map((f) => `<li><span class="m">${esc([jdate(f.date), f.kind].filter(Boolean).join('・'))}</span><br>${esc(f.text)}</li>`).join('')}</ul></section>` : ''}
    <p class="note">このページは、まるごと海外事業部（合同会社SandBoxConnections）がお送りしたリンクです。リンクを知っている方は見られますので、社外への転送はお控えください。${d.expires_at ? `見られる期限：${esc(jdate(d.expires_at))}` : ''}</p>`;
}
const fail = (t) => { main.innerHTML = `<div class="err"><p><b>${esc(t)}</b></p><p class="note">お手数ですが、担当者に新しいリンクをお問い合わせください。</p></div>`; };

(async () => {
  if (new URLSearchParams(location.search).has('demo')) { render(DEMO); return; }
  const token = decodeURIComponent(location.hash.replace(/^#/, '')).trim();
  if (!/^[A-Za-z0-9_-]{30,64}$/.test(token)) { fail('リンクが正しくありません。'); return; }
  if (!CFG.supabaseUrl || !CFG.supabaseAnonKey) { fail('ページの準備ができていません。'); return; }
  try {
    const r = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/project_progress`, { method: 'POST', headers: { ...keyHeaders(CFG.supabaseAnonKey), 'Content-Type': 'application/json' }, body: JSON.stringify({ p_token: token }) });
    if (!r.ok) throw new Error(String(r.status));
    const d = await r.json();
    if (!d) { fail('このリンクは期限が切れたか、使えなくなっています。'); return; }
    render(d);
  } catch { fail('読み込めませんでした。時間をおいて開き直してください。'); }
})();
