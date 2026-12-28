// 活動報告の自動リマインド：毎時、web-push の関数に「いま知らせる学生に送って」と頼むだけ（だれに送るかはデータベースの report_remind_take が決める）
// 社内ツールでオンにするまでは、相手が0人になる。学生の名前や番号はここには出てこない（このログは公開されるので、人数だけを出す）
import { need } from './lib.mjs';

need('SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY');
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const res = await fetch(`${process.env.SUPABASE_URL.replace(/\/$/, '')}/functions/v1/web-push`, {
  method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ remind: true }), signal: AbortSignal.timeout(60_000),
});
const j = await res.json().catch(() => ({}));
if (!res.ok) { console.error(`送れなかった（${res.status}）：${String(j.error || '').slice(0, 200)}`); process.exit(1); }
console.log(`知らせた学生 ${j.sent}人／対象 ${j.students}人・端末 ${j.devices}台・無くなった端末 ${j.gone}台・送れなかった ${j.failed}台`);
if (j.students && !j.sent) process.exit(1);   // 相手がいるのに1人にも届かないときは、失敗として気づけるようにする
