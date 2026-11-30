// 締切通知：毎朝、「検討中」「応募予定」で締切が 7・3・1日前と当日の案件をメールで知らせる。
// 送り先は案件の担当者（メンバー登録のメール）と NOTIFY_TO（カンマ区切り）。
// RESEND_API_KEY がなければ送らずに内容だけ表示する（試運転用）。
import { need, rest, todayJst, daysBetween, esc } from './lib.mjs';

need('SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY');
const DAYS = (process.env.NOTIFY_DAYS || '7,3,1,0').split(',').map(Number);
const ALWAYS = (process.env.NOTIFY_TO || '').split(',').map((s) => s.trim()).filter(Boolean);
const APP_URL = process.env.APP_URL || '';
const DRY = !process.env.RESEND_API_KEY || process.argv.includes('--dry-run');
const today = todayJst();

const rows = await rest('case_tracking?select=case_id,status,owner_name,owner_email,cases(id,title,org,pref,deadline,url)&status=in.(検討中,応募予定)');
const sent = await rest(`notify_log?select=case_id,days_before&sent_on=eq.${today}`);
const done = new Set(sent.map((r) => `${r.case_id}:${r.days_before}`));

const due = [];
for (const r of rows) {
  const c = r.cases; if (!c?.deadline) continue;
  const d = daysBetween(today, c.deadline);
  if (DAYS.includes(d) && !done.has(`${c.id}:${d}`)) due.push({ ...r, c, d });
}
console.log(`${today}：対象 ${due.length}件`);
if (!due.length) process.exit(0);

// 宛先ごとにまとめて1通にする
const byTo = new Map();
for (const x of due) {
  for (const to of new Set([x.owner_email, ...ALWAYS].filter(Boolean))) {
    if (!byTo.has(to)) byTo.set(to, []);
    byTo.get(to).push(x);
  }
}
const label = (d) => (d === 0 ? '今日が締切' : `締切まであと${d}日`);

for (const [to, items] of byTo) {
  items.sort((a, b) => a.d - b.d);
  const subject = `【まるごと海外事業部社内ツール】締切が近い案件 ${items.length}件（最短：${label(items[0].d)}）`;
  const html = `<p>担当・状況が「検討中」「応募予定」の案件で、締切が近いものです。</p><ul>${items.map((x) =>
    `<li><b>${esc(label(x.d))}</b>（${esc(x.c.deadline)}）｜${esc(x.status)}｜担当：${esc(x.owner_name || '未定')}<br>${esc(x.c.title)}（${esc(x.c.org)}）${/^https:\/\//.test(x.c.url || '') ? `<br><a href="${esc(x.c.url)}">公募ページ</a>` : ''}</li>`).join('')}</ul>${APP_URL ? `<p><a href="${esc(APP_URL)}">社内ツールを開く</a></p>` : ''}`;
  if (DRY) { console.log(`--- 試運転：${to}\n${subject}\n${items.map((x) => `  ${label(x.d)} ${x.c.title}`).join('\n')}`); continue; }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.MAIL_FROM || 'onboarding@resend.dev', to: [to], subject, html }),
  });
  if (!res.ok) { console.error(`送信失敗 ${to}: ${res.status} ${await res.text()}`); process.exitCode = 1; continue; }
  console.log(`送信 ${to}：${items.length}件`);
}

if (!DRY) {
  await rest('notify_log', { method: 'POST', prefer: 'resolution=ignore-duplicates', body: due.map((x) => ({ case_id: x.c.id, days_before: x.d, sent_on: today })) });
}
