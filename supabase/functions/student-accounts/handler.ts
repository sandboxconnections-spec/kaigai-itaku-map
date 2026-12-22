// ============================================================================
//  Edge Function: student-accounts（学生のログイン番号の発行・パスワードの初期化）
//  指示書 v1.1 付録A S-2。呼べるのは社内ツールの admin だけ（本体の is_internal() で確かめる）
//
//  学生はメールのリンクを使わない。ログイン番号（学籍番号を元にする）を、実在しないアドレス
//  「番号@<STUDENT_EMAIL_DOMAIN>」に置き換え、Supabase のメール＋パスワードの仕組みで入る。メールは一通も送らない。
//
//  呼び方
//    { action: "create", login_no, display_name }  → { student_id, login_no, temp_password }
//    { action: "reset",  student_id }               → { login_no, temp_password }
//  初回用のパスワードは、この返事で1回だけ見せる（保存しない）。学生は最初に自分のパスワードを決める
//  （user_metadata.must_change_password = true の間は、CrossBorder for Student が先へ進ませない）。
//
//  自動で入るもの：SUPABASE_URL・SUPABASE_PUBLISHABLE_KEYS・SUPABASE_SECRET_KEYS（古い形式の SUPABASE_ANON_KEY・SUPABASE_SERVICE_ROLE_KEY でも動く。強い鍵はこの関数の中だけで使う）
//  任意：STUDENT_EMAIL_DOMAIN（既定 students.crossborder.invalid）
// ============================================================================

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
type Env = { get(k: string): string | undefined };
type Fetch = typeof fetch;

export const LOGIN_RE = /^[A-Za-z0-9-]{3,20}$/;
const PW_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"; // 0・O・1・l・I は使わない（読み違えを防ぐ）

export function tempPassword(n = 10): string {
  const b = crypto.getRandomValues(new Uint8Array(n));
  return [...b].map((x) => PW_CHARS[x % PW_CHARS.length]).join("");
}
export const emailOf = (loginNo: string, domain: string) => `${loginNo.toLowerCase()}@${domain}`;

function keyHeaders(key: string): Record<string, string> {
  // 古い service_role（eyJ…）は Authorization にも付ける。新しい secret キー（sb_secret_…）は apikey だけ
  return key.startsWith("eyJ") ? { apikey: key, Authorization: `Bearer ${key}` } : { apikey: key };
}

// 鍵の読み方：新しい形式（Supabase が自動で入れる、名前つきの JSON）があれば先に使い、無ければ古い形式を使う。どちらの形式でも動く
const namedKey = (env: Env, name: string): string | undefined => {
  try { const o = JSON.parse(env.get(name) || "{}") ?? {}; return [o.default, ...Object.values(o)].find((v) => typeof v === "string" && v !== "") as string | undefined; } catch { return undefined; }
};
const publicKey = (env: Env) => namedKey(env, "SUPABASE_PUBLISHABLE_KEYS") || env.get("SUPABASE_ANON_KEY");
// 利用者のログインの印ではなく、公開キーそのものが送られてきたか（新しい形式の鍵は sb_ で始まる）
const isPublicKey = (env: Env, token: string) => token.startsWith("sb_") || token === env.get("SUPABASE_ANON_KEY");

async function requireAdmin(req: Request, env: Env, f: Fetch) {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const url = env.get("SUPABASE_URL"), anon = publicKey(env);
  if (!url || !anon) throw new HttpError(500, "SUPABASE_URL か、公開キー（SUPABASE_PUBLISHABLE_KEYS / SUPABASE_ANON_KEY）がありません。");
  if (!token || isPublicKey(env, token)) throw new HttpError(401, "ログインが必要です。");
  const r = await f(`${url}/rest/v1/rpc/is_internal`, { method: "POST", headers: { apikey: anon, Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: "{}" });
  if (r.status === 401 || r.status === 403) throw new HttpError(401, "ログインが切れています。もう一度ログインしてください。");
  if (!r.ok) throw new HttpError(502, `権限の確認に失敗しました（${r.status}）。`);
  if ((await r.json()) !== true) throw new HttpError(403, "SandBoxConnections の admin だけが使えます。");
}

export async function handle(req: Request, env: Env = Deno.env, f: Fetch = fetch): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
  try {
    if (req.method !== "POST") throw new HttpError(405, "POST で呼んでください。");
    await requireAdmin(req, env, f);
    const url = env.get("SUPABASE_URL")!, key = namedKey(env, "SUPABASE_SECRET_KEYS") || env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!key) throw new HttpError(500, "強い鍵（SUPABASE_SECRET_KEYS / SUPABASE_SERVICE_ROLE_KEY）がありません。");
    const domain = env.get("STUDENT_EMAIL_DOMAIN") || "students.crossborder.invalid";
    const H = { ...keyHeaders(key), "Content-Type": "application/json" };
    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { throw new HttpError(400, "送られた内容が JSON ではありません。"); }
    const rest = async (path: string, init: RequestInit = {}) => {
      const r = await f(`${url}/rest/v1/${path}`, { ...init, headers: { ...H, Prefer: "return=representation", ...(init.headers ?? {}) } });
      const t = await r.text();
      if (!r.ok) throw new HttpError(r.status === 409 ? 409 : 502, `保存に失敗しました（${r.status}）：${t.slice(0, 200)}`);
      return t ? JSON.parse(t) : null;
    };

    if (body.action === "create") {
      const loginNo = String(body.login_no ?? "").normalize("NFKC").trim();
      const display = String(body.display_name ?? "").trim().slice(0, 40);
      if (!LOGIN_RE.test(loginNo)) throw new HttpError(400, "ログイン番号は、英数字とハイフンで3〜20文字にしてください。");
      const email = emailOf(loginNo, domain);
      const dup = await rest(`students?select=id&login_no=eq.${encodeURIComponent(loginNo)}`);
      if (dup.length) throw new HttpError(409, `ログイン番号 ${loginNo} はもう発行しています。忘れた場合は「パスワードを初期化」を使ってください。`);
      const pw = tempPassword();
      const u = await f(`${url}/auth/v1/admin/users`, { method: "POST", headers: H, body: JSON.stringify({ email, password: pw, email_confirm: true, user_metadata: { must_change_password: true, login_no: loginNo, kind: "student" } }) });
      const ut = await u.json().catch(() => ({}));
      if (!u.ok) throw new HttpError(u.status === 422 ? 409 : 502, `アカウントを作れませんでした（${u.status}）：${(ut as { msg?: string; message?: string }).msg ?? (ut as { message?: string }).message ?? ""}`);
      const uid = (ut as { id?: string }).id;
      try {
        await rest("members?on_conflict=email", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify({ email, name: display || loginNo, org: "学生", role: "student" }) });
        const [st] = await rest("students", { method: "POST", body: JSON.stringify({ login_no: loginNo, display_name: display, auth_email: email, auth_user_id: uid }) });
        return json({ student_id: st.id, login_no: loginNo, temp_password: pw });
      } catch (e) {
        // 途中で失敗したら、作ったアカウントを消して元に戻す
        await f(`${url}/auth/v1/admin/users/${uid}`, { method: "DELETE", headers: H }).catch(() => {});
        throw e;
      }
    }

    if (body.action === "reset") {
      const id = String(body.student_id ?? "");
      const [st] = await rest(`students?select=id,login_no,auth_user_id&id=eq.${encodeURIComponent(id)}`);
      if (!st?.auth_user_id) throw new HttpError(404, "その学生が見つかりません。");
      const pw = tempPassword();
      const u = await f(`${url}/auth/v1/admin/users/${st.auth_user_id}`, { method: "PUT", headers: H, body: JSON.stringify({ password: pw, user_metadata: { must_change_password: true, login_no: st.login_no, kind: "student" } }) });
      if (!u.ok) throw new HttpError(502, `パスワードを初期化できませんでした（${u.status}）。`);
      return json({ login_no: st.login_no, temp_password: pw });
    }

    throw new HttpError(400, "action は create か reset です。");
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : String(err) }, err instanceof HttpError ? err.status : 500);
  }
}


