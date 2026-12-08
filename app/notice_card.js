// 企業からのお知らせ（v26）のカード：学生アプリの表示と、社内ツールの見本で同じものを使う
// 企業の案内なので必ず「PR」を出す（参加企業／協賛企業も添える）。運営（自社）のお知らせは広告ではないので「運営」とだけ出す（v29）
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const md = (iso) => { if (!iso) return ''; const [, m, d] = String(iso).slice(0, 10).split('-').map(Number); return `${m}/${d}`; };
export const KIND_ICON = { '採用・インターン': '💼', 'イベント・説明会': '📅', '企業・商品の紹介': '🏢' };
export function noticeCard(n, { preview = false } = {}) {
  const op = n.payer === '運営'; const who = n.payer === '年間契約' ? '協賛企業' : '参加企業';
  const link = n.url && /^https:\/\//.test(n.url) ? `<a class="nt-link" href="${esc(n.url)}" target="_blank" rel="noopener noreferrer" data-ntclick="${esc(n.id || '')}"${preview ? ' tabindex="-1"' : ''}>${esc(n.link_label || 'くわしく見る')} ↗</a>` : '';
  return `<article class="nt-card${op ? ' nt-op' : ''}" aria-label="${esc(n.company)}からのお知らせ${op ? '（運営）' : '（PR）'}"><p class="nt-top">${op ? '<span class="nt-pr">運営</span>' : `<span class="nt-pr">PR</span><span class="nt-who">${who}</span>`}<span class="nt-kind">${KIND_ICON[n.kind] || ''} ${esc(n.kind)}</span></p>
    <p class="nt-co">${esc(n.company)}</p><h3 class="nt-t">${esc(n.title)}</h3>${n.body ? `<p class="nt-b">${esc(n.body).replace(/\n/g, '<br>')}</p>` : ''}
    <p class="nt-foot">${link}${n.ends_on ? `<span class="nt-end">${md(n.ends_on)}まで</span>` : ''}</p></article>`;
}
export const NOTICE_CSS = `.nt-card{border:2px solid #1F2433;border-radius:14px;padding:10px 12px;background:#fff;display:flex;flex-direction:column;gap:4px;min-width:250px}
.nt-top{display:flex;gap:6px;align-items:center;margin:0;font-size:12px}.nt-pr{background:#1F2433;color:#fff;font-weight:800;border-radius:4px;padding:0 6px}
.nt-who{border:1px solid #1F2433;border-radius:4px;padding:0 6px}.nt-kind{color:#4B5563}.nt-co{margin:2px 0 0;font-size:13px;color:#4B5563;font-weight:700}
.nt-t{margin:0;font-size:16px;line-height:1.4}.nt-b{margin:0;font-size:14px;line-height:1.6}.nt-foot{display:flex;justify-content:space-between;align-items:center;margin:4px 0 0;gap:8px}
.nt-op{border-color:#2F6FED}.nt-op .nt-pr{background:#2F6FED}
.nt-link{font-weight:800;color:#2F6FED}.nt-end{font-size:12px;color:#6B7280}`;
