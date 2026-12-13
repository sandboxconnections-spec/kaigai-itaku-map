// 自動処理（GitHub Actions）から Supabase を読み書きする小さな道具
// サービスキーは RLS を通り越すので、GitHub の Secrets にだけ置く。

const URL_ = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

// 古い service_role（eyJ…）は Authorization にも付ける。新しい secret キー（sb_secret_…）は apikey だけで送る（Authorization に入れると断られる）
export const keyHeaders = (key) => (key.startsWith('eyJ') ? { apikey: key, Authorization: `Bearer ${key}` } : { apikey: key });

export function need(...names) {
  const miss = names.filter((n) => !process.env[n]);
  if (miss.length) { console.error(`環境変数が足りない: ${miss.join(', ')}`); process.exit(1); }
}

export async function rest(path, { method = 'GET', body, prefer } = {}) {
  const res = await fetch(`${URL_}/rest/v1/${path}`, {
    method,
    headers: {
      ...keyHeaders(KEY), 'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

// 日本時間の今日（YYYY-MM-DD）
export function todayJst() {
  return new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
}

export function daysBetween(fromIso, toIso) {
  return Math.round((Date.parse(toIso + 'T00:00:00Z') - Date.parse(fromIso + 'T00:00:00Z')) / 86400e3);
}

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
