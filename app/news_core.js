// 海外まるごと新聞（v56）：号の決まり・足りないものの確かめ・宛先の一覧・メールの文・ページの中身。計算と文字だけの部品（試験：supabase/checks/news_check.mjs）
// 2か月に1回（奇数月）、参加企業と過去の参加企業に、運営が BCC で送る。このツールからは送らない
// 企業ごとの調査結果は、ほかの企業に見せない。本文に参加企業の名前が入っていたら、確認済みにできない
import { groupByCompany } from './company_pick.js';
import { hasContact } from './contacts.js';

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const NAME = '海外まるごと新聞', GAP = 2, BCC_MAX = 400, RAN = ['契約', 'STEP1', 'STEP2', 'STEP3', 'STEP4', 'STEP5', '納品完了'];
const t = (v) => String(v ?? '').trim();
export const monthOf = (id) => `${+String(id).slice(5, 7)}月`, labelOf = (id) => `${String(id).slice(0, 4)}年${monthOf(id)}号`;
export const nextId = (id, n = GAP) => { const k = +id.slice(0, 4) * 12 + +id.slice(5, 7) - 1 + n; return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}`; };
/** いま準備する号：その月が奇数月ならその月、偶数月なら次の月 */
export const dueId = (today) => { const id = today.slice(0, 7); return +id.slice(5) % 2 ? id : nextId(id, 1); };
const ITEM = ['country', 'mail_title', 'mail_text', 'title', 'text', 'table', 'check', 'sources'];
/** 保存する形にそろえる（知らない欄は落とす） */
export function clean(c = {}) {
  const o = { intro: t(c.intro), lead: t(c.lead), steps: t(c.steps), fairs: t(c.fairs) };
  o.items = (Array.isArray(c.items) ? c.items : []).slice(0, 6).map((x) => Object.fromEntries(ITEM.map((k) => [k, t(x?.[k])]))).filter((x) => ITEM.some((k) => k !== 'country' && x[k])); return o;
}
/** 出典・展示会の1行「名前 https://…」→ { label, url } */
export const linkLine = (s) => { const m = t(s).match(/^(.*?)\s*(https:\/\/\S+)$/); return m ? { label: m[1].replace(/[：:]$/, '') || m[2], url: m[2] } : { label: t(s), url: '' }; };
const lines = (s) => t(s).split(/\n+/).map(t).filter(Boolean);
const plain = (s) => t(s).normalize('NFKC').replace(/株式会社|有限会社|合同会社|\([^)]*\)|[\s・.,]/g, '').toLowerCase();
/** 確認済みにする前に足りないもの・入ってはいけないもの。names は参加企業の名前 */
export function lackOf({ subject = '', content = {} }, sender = {}, names = []) {
  const c = clean(content), out = []; if (!t(subject)) out.push('件名'); if (!c.intro) out.push('メールの書き出し'); if (!c.items.length) out.push('記事（1つ以上）');
  c.items.forEach((x, i) => { const n = `記事${i + 1}`; const no = [['country', '国'], ['mail_title', 'メールの見出し'], ['mail_text', 'メールの文'], ['title', 'ページの見出し'], ['text', 'ページの文']].filter(([k]) => !x[k]).map(([, l]) => l); if (no.length) out.push(`${n}：${no.join('・')}`); if (!lines(x.sources).some((s) => linkLine(s).url)) out.push(`${n}：出典のリンク（https）`); });
  const all = [subject, c.intro, c.lead, c.steps, c.fairs, ...c.items.flatMap((x) => ITEM.map((k) => x[k]))].join('\n');
  if (hasContact(all.replace(/https:\/\/\S+/g, ''))) out.push('本文に、メールアドレスか電話番号のようなものが入っている');
  const flat = plain(all); const hit = [...new Set(names.filter((n) => plain(n).length >= 3 && flat.includes(plain(n))))]; if (hit.length) out.push(`本文に、参加企業の名前が入っている（${hit.slice(0, 3).join('・')}）`);
  const s = [['sender_org', '送り主の名前'], ['address', '住所'], ['email', 'メール']].filter(([k]) => !t(sender?.[k])).map(([, l]) => l); if (s.length) out.push(`送り主：${s.join('・')}`); return out;
}
const MAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
/** 宛先の一覧。1社1行。state が無い企業は「未定」＝送らない（だれに送るかは、人が決める） */
export function recipients({ projects, companies = [], contacts = [], rows = [], fy }) {
  return groupByCompany(projects.filter((p) => RAN.includes(p.stage)), companies).map((g) => {
    const id = g.id || (companies.some((c) => c.id === g.key) ? g.key : ''); const r = rows.find((x) => x.company_id === id) || null; const cs = contacts.filter((c) => c.company_id === id && MAIL.test(t(c.email)));
    const c = cs.find((x) => x.id === r?.contact_id) || cs.find((x) => x.is_main) || cs[0] || null; const years = [...new Set(g.surveys.map((p) => p.fiscal_year).filter(Boolean))].sort((a, b) => b - a);
    const state = r?.state || '未定'; return { id, name: g.name, years, now: years.includes(fy), contact: c, options: cs, state, note: r?.note || '', stopped_on: r?.stopped_on || null, go: state === '送る' && !!c };
  }).sort((a, b) => b.now - a.now || (b.years[0] || 0) - (a.years[0] || 0) || a.name.localeCompare(b.name, 'ja'));
}
export const counts = (l) => ({ all: l.length, go: l.filter((x) => x.go).length, yet: l.filter((x) => x.state === '未定').length, stop: l.filter((x) => x.state === '配信停止').length, nomail: l.filter((x) => !x.contact && !['配信停止', '送らない'].includes(x.state)).length });
/** BCC に貼る文字。同じメールは1つにし、多いときは分ける */
export function bcc(l) { const a = [...new Map(l.filter((x) => x.go).map((x) => [t(x.contact.email).toLowerCase(), t(x.contact.email)])).values()]; const out = []; for (let i = 0; i < a.length; i += BCC_MAX) out.push(a.slice(i, i + BCC_MAX).join(', ')); return out; }

// ---- メールの文 ----
const br = (s) => esc(s).replace(/\n/g, '<br>'); const mailto = (to, sub) => `mailto:${encodeURIComponent(to).replace(/%40/g, '@')}?subject=${encodeURIComponent(sub)}`;
const CONSULT = '自社の商品について相談', STOP = '配信停止の希望';
const FOOT = `このメールは、海外調査にご参加いただいた企業の方、名刺を交換させていただいた方にお送りしています。\n配信停止をご希望の場合は、下のリンクからメールをお送りください。次の号からお送りしません。`;
const hello = (s) => `お世話になっております。\n${s.sender_org}${s.sender_name ? `の${s.sender_name}` : ''}です。`;
export function mailHtml(i, s, url) {
  const c = clean(i.content), m = monthOf(i.id); const btn = (href, label) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:14px 0 20px;width:100%;max-width:440px"><tr><td style="border:2px solid #1F4E8C;border-radius:4px"><a href="${esc(href)}" style="display:block;padding:13px 16px;color:#1F4E8C;text-decoration:none;font-weight:bold">${esc(label)}　→</a></td></tr></table>`;
  return `<div style="max-width:600px;font-family:-apple-system,'Hiragino Sans','Noto Sans JP',Meiryo,sans-serif;font-size:16px;line-height:1.75;color:#111111">${br(hello(s))}<br><br>${br(c.intro)}<br><br>${c.items.map((x) => `<b>${esc(x.country)}：${esc(x.mail_title)}</b><br>${br(x.mail_text)}<br><br>`).join('')}詳しい内容と出典を、短いページにまとめました。<br>${btn(url, `${m}号を読む`)}「自社の商品だと、どうなるのか」を知りたい方は、商品名と国だけお知らせください。<br>${btn(mailto(s.email, CONSULT), '自社の商品について相談する')}<span style="font-size:14px;color:#333333">※ 次号は${monthOf(nextId(i.id))}にお送りします（2か月に1回）。</span><br><br>今後の計画づくりに、お役立ていただけましたら幸いです。<br><br>
<div style="border-top:1px dashed #555555;margin:6px 0 14px"></div>${esc(s.sender_org)}${s.sender_name ? `<br>${esc(s.sender_name)}` : ''}<br>住所：${esc(s.address)}${s.tel ? `<br>連絡先：${esc(s.tel)}` : ''}<br>E-mail：${esc(s.email)}<div style="border-top:1px dashed #555555;margin:14px 0 12px"></div>
<span style="font-size:14px;line-height:1.7;color:#333333">※ ${br(FOOT)}<br>配信停止は<a href="${esc(mailto(s.email, STOP))}" style="color:#1F6FD0">こちら</a>（${esc(s.email)}）</span></div>`;
}
export function mailText(i, s, url) {
  const c = clean(i.content), line = '-'.repeat(40);
  return [hello(s), '', c.intro, '', ...c.items.flatMap((x) => [`■ ${x.country}：${x.mail_title}`, x.mail_text, '']), `▼ ${monthOf(i.id)}号を読む`, url, '', `▼ 自社の商品について相談する（商品名と国だけお知らせください）`, s.email, '', `※ 次号は${monthOf(nextId(i.id))}にお送りします（2か月に1回）。`, '', line, s.sender_org, ...(s.sender_name ? [s.sender_name] : []), `住所：${s.address}`, ...(s.tel ? [`連絡先：${s.tel}`] : []), `E-mail：${s.email}`, line, `※ ${FOOT.replace('下のリンクからメールを', '次のメールに、件名「配信停止の希望」で')}`, s.email].join('\n');
}

// ---- 新聞のページ（ログインなしで読む・社内ツールの見本も同じ）----
export const PAGE_CSS = `.np{max-width:720px;margin:0 auto;padding:0 20px 40px;color:#17212B;font-size:17px;line-height:1.75}.np *{box-sizing:border-box}.nph{background:#0F3A66;color:#fff}.nph>div{max-width:720px;margin:0 auto;padding:22px 20px}.nph p{margin:0;font-size:15px;color:#D5E2F0}.nph h1{margin:2px 0 4px;font-size:30px;line-height:1.3;color:#fff}.np h2{font-size:22px;line-height:1.45;margin:0 0 10px}.np section{padding:26px 0;border-bottom:1px solid #D9E0E7}.np section:last-of-type{border:0}.np p{margin:0 0 12px}.np .c{display:inline-block;background:#0F3A66;color:#fff;font-size:15px;font-weight:700;border-radius:4px;padding:2px 10px;margin-bottom:8px}.np .do{background:#EEF4FB;border-radius:8px;padding:14px 16px;margin:14px 0 10px}.np .do b{display:block;margin-bottom:4px}.np .src,.np .fin{font-size:15px;color:#55616B}.np a{color:#1F4E8C}.np table{border-collapse:collapse;width:100%;margin:6px 0 12px;font-variant-numeric:tabular-nums}.np th,.np td{border-bottom:1px solid #D9E0E7;padding:9px 6px;text-align:right}.np th:first-child,.np td:first-child{text-align:left}.np th{font-size:15px;color:#55616B;font-weight:700}.np ol,.np ul{margin:0;padding-left:1.3em}.np li{margin-bottom:8px}.np .lead{font-size:18px;padding-top:20px;margin:0}`;
const para = (s) => t(s).split(/\n{2,}/).map((p) => `<p>${br(p)}</p>`).join('');
const link = (s) => { const x = linkLine(s); return x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.label)}</a>` : esc(x.label); };
const table = (s) => { const r = lines(s).map((l) => l.split(/[|｜]/).map(t)); return r.length > 1 ? `<div style="overflow-x:auto"><table><thead><tr>${r[0].map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${r.slice(1).map((l) => `<tr>${l.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''; };
const jd = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return `${y}年${m}月${d}日`; };
export function pageHtml({ id, content, org = '', on = '', corrected = '' }) {
  const c = clean(content);
  return `<div class="nph"><div><p>${esc(labelOf(id))}（2か月に1回）</p><h1>${NAME}</h1><p>${esc([...new Set(c.items.map((x) => x.country))].join('・'))}の動き</p></div></div><div class="np">${c.lead ? `<p class="lead">${br(c.lead)}</p>` : ''}
  ${c.items.map((x) => `<section><span class="c">${esc(x.country)}</span><h2>${esc(x.title)}</h2>${para(x.text)}${table(x.table)}${x.check ? `<div class="do"><b>確認すること</b>${br(x.check)}</div>` : ''}${x.sources ? `<p class="src">出典：${lines(x.sources).map(link).join('・')}</p>` : ''}</section>`).join('')}
  ${c.steps ? `<section><h2>次にすること</h2><ol>${lines(c.steps).map((l) => `<li>${esc(l)}</li>`).join('')}</ol></section>` : ''}${c.fairs ? `<section><h2>これからの展示会</h2><ul>${lines(c.fairs).map((l) => `<li>${link(l)}</li>`).join('')}</ul></section>` : ''}
  <p class="fin">${on ? `${esc(jd(on))}時点の内容です。` : ''}${corrected ? `（${esc(jd(corrected))}に訂正しました）` : ''}税率や日程は変わることがあります。取引の前に、現地の会社や専門家にご確認ください。${org ? `<br>発行：${esc(org)}` : ''}</p></div>`;
}
