// web-push：運営が学生に課題を出したとき、学生の端末に「運営から新しい課題が届きました」を知らせる（Web プッシュ）
//   呼ぶ人：社内ツールの運営（ログイン中の本人の鍵で呼ぶ）。運営かどうかはデータベースの push_targets() が確かめる
//   送るもの：中身のない通知（本文は端末の service worker が決まった文を出す）。企業名や課題の中身は送らない
//   必要な Secrets：VAPID_PUBLIC_KEY・VAPID_PRIVATE_KEY（npx web-push generate-vapid-keys で作る）・VAPID_SUBJECT（mailto:運営の連絡先）
//   送り先は決まった通知サービスだけ（データベースでも確かめている）
//
//   POST { assignment_ids: ["ta…", …] }  → { sent, devices, no_device, gone, failed }
//
//   活動報告のリマインド（v43）：POST { remind: true }  → { students, sent, devices, gone, failed }
//   呼ぶ人：毎時の自動の実行（scripts/remind.mjs）だけ。service_role の鍵でないと、データベースの report_remind_take() が断る
//   送るもの：種類（report・gap）だけを暗号にして送る。名前・企業名・報告の中身は送らない。文は端末の service worker が決まったものを出す

type Env = { get(k: string): string | undefined };
type Fetch = typeof fetch;

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }

export const PUSH_HOSTS = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)\//;
export const MAX_IDS = 50;

const b64u = {
  enc(buf: ArrayBuffer | Uint8Array) {
    const s = String.fromCharCode(...new Uint8Array(buf instanceof Uint8Array ? buf : new Uint8Array(buf)));
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  },
  dec(s: string) {
    const t = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
    return Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
  },
};

// VAPID の鍵（公開鍵は 65 バイトの非圧縮点、秘密鍵は 32 バイト）→ 署名用の鍵
export async function vapidKey(pub: string, priv: string): Promise<CryptoKey> {
  let p: Uint8Array, d: Uint8Array;
  try { p = b64u.dec(pub.trim()); d = b64u.dec(priv.trim()); } catch { throw new HttpError(500, "通知の鍵（VAPID）の形がちがいます。"); }
  if (p.length !== 65 || p[0] !== 4 || d.length !== 32) throw new HttpError(500, "通知の鍵（VAPID）の形がちがいます（公開鍵65バイト・秘密鍵32バイト）。");
  const jwk = { kty: "EC", crv: "P-256", x: b64u.enc(p.slice(1, 33)), y: b64u.enc(p.slice(33, 65)), d: b64u.enc(d), ext: false };
  const bad = () => new HttpError(500, "通知の鍵（VAPID）を読み込めません。公開鍵と秘密鍵が組になっているか確かめてください。");
  let key: CryptoKey, pk: CryptoKey;
  try {
    key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    pk = await crypto.subtle.importKey("raw", p as Uint8Array<ArrayBuffer>, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  } catch { throw bad(); }
  // 組になっているか：試しに署名して公開鍵で確かめる（組でないと、通知サービスにすべて断られる）
  const msg = new TextEncoder().encode("vapid-pair-check");
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, msg);
  if (!(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pk, sig, msg))) throw bad();
  return key;
}

// 送り先のサーバーごとの署名（ES256・12時間有効）
export async function vapidJwt(key: CryptoKey, endpoint: string, subject: string, now = Math.floor(Date.now() / 1000)) {
  const enc = (o: unknown) => b64u.enc(new TextEncoder().encode(JSON.stringify(o)));
  const unsigned = `${enc({ typ: "JWT", alg: "ES256" })}.${enc({ aud: new URL(endpoint).origin, exp: now + 12 * 3600, sub: subject })}`;
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(unsigned));
  return `${unsigned}.${b64u.enc(sig)}`;
}

// 中身のある通知の暗号（RFC 8291・aes128gcm）。端末ごとの鍵（p256dh・auth）で包むので、途中の通知サービスには読めない
const cat = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, len: number) {
  const k = await crypto.subtle.importKey("raw", ikm as Uint8Array<ArrayBuffer>, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: salt as Uint8Array<ArrayBuffer>, info: info as Uint8Array<ArrayBuffer> }, k, len * 8));
}
// 3つ目より後ろは試験用（決まった鍵と塩で、規格の見本と同じ結果になるかを見る）
export async function encryptPush(text: string, sub: { p256dh: string; auth: string }, pair?: CryptoKeyPair, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const te = new TextEncoder(); const ua = b64u.dec(sub.p256dh), secret = b64u.dec(sub.auth);
  const kp = pair ?? await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const as = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", ua as Uint8Array<ArrayBuffer>, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, kp.privateKey, 256));
  const ikm = await hkdf(secret, shared, cat(te.encode("WebPush: info\0"), ua, as), 32);
  const cek = await hkdf(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek as Uint8Array<ArrayBuffer>, "AES-GCM", false, ["encrypt"]);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce as Uint8Array<ArrayBuffer> }, key, cat(te.encode(text), new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0, as.length]), as, body);
}

// 鍵の読み方：新しい形式（Supabase が自動で入れる、名前つきの JSON）があれば先に使い、無ければ古い形式を使う。どちらの形式でも動く
const namedKey = (env: Env, name: string): string | undefined => {
  try { const o = JSON.parse(env.get(name) || "{}") ?? {}; return [o.default, ...Object.values(o)].find((v) => typeof v === "string" && v !== "") as string | undefined; } catch { return undefined; }
};
const publicKey = (env: Env) => namedKey(env, "SUPABASE_PUBLISHABLE_KEYS") || env.get("SUPABASE_ANON_KEY");
// 利用者のログインの印ではなく、公開キーそのものが送られてきたか（新しい形式の鍵は sb_ で始まる）
const isPublicKey = (env: Env, token: string) => token.startsWith("sb_") || token === env.get("SUPABASE_ANON_KEY");

async function rpc(env: Env, f: Fetch, token: string, name: string, body: unknown) {
  const r = await f(`${env.get("SUPABASE_URL")}/rest/v1/rpc/${name}`, {
    method: "POST",
    // 新しい形式の秘密キー（sb_secret_…）は apikey だけで送る（Authorization に入れると断られる）
    headers: { ...(token.startsWith("sb_secret_") ? { apikey: token } : { apikey: publicKey(env)!, Authorization: `Bearer ${token}` }), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  if (r.status === 401) throw new HttpError(401, "ログインが切れています。もう一度ログインしてください。");
  if (r.status === 403) throw new HttpError(403, "この操作をする権限がありません。");
  if (!r.ok) {
    let msg = ""; try { msg = JSON.parse(text).message || ""; } catch { /* そのまま */ }
    if (/運営だけ/.test(msg)) throw new HttpError(403, "通知は運営だけが送れます。");
    if (/50件/.test(msg)) throw new HttpError(400, `一度に送れるのは${MAX_IDS}件までです。`);
    throw new HttpError(502, `データベースの呼び出しに失敗しました（${name}・${r.status}）。`);
  }
  return text ? JSON.parse(text) : null;
}

// 活動報告のリマインド。鍵の確かめ（vapidKey）のあとに宛先を取る（取ると「送った」の行ができるため、先に取らない）
async function remind(env: Env, f: Fetch, token: string, key: CryptoKey, pub: string, subject: string) {
  const rows = (await rpc(env, f, token, "report_remind_take", {})) as { student_id: string; report_date: string; kind: string; endpoint: string; p256dh: string; auth: string }[];
  const ok: string[] = [], gone: string[] = []; let failed = 0;
  const by = new Map<string, { student_id: string; report_date: string; n: number }>();
  const one = async (r: typeof rows[number]) => {
    const id = `${r.student_id}|${r.report_date}`; if (!by.has(id)) by.set(id, { student_id: r.student_id, report_date: r.report_date, n: 0 });
    let st = 0;
    if (PUSH_HOSTS.test(r.endpoint)) try {
      const body = await encryptPush(JSON.stringify({ k: r.kind }), r);
      const res = await f(r.endpoint, { method: "POST", body, headers: { TTL: String(4 * 3600), Urgency: "high", Topic: "daily-report", "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", Authorization: `vapid t=${await vapidJwt(key, r.endpoint, subject)}, k=${pub}` }, signal: AbortSignal.timeout(10_000) });
      st = res.status; await res.body?.cancel();
    } catch { st = 0; }
    if (st >= 200 && st < 300) { ok.push(r.endpoint); by.get(id)!.n++; } else if (st === 404 || st === 410) gone.push(r.endpoint); else failed++;
  };
  for (let i = 0; i < rows.length; i += 10) await Promise.all(rows.slice(i, i + 10).map(one));
  const results = [...by.values()].map(({ student_id, report_date, n }) => ({ student_id, report_date, result: n ? `${n}台に送った` : "送れなかった" }));
  if (rows.length) await rpc(env, f, token, "report_remind_done", { p_ok: ok, p_gone: gone, p_results: results });
  return { students: by.size, sent: [...by.values()].filter((x) => x.n).length, devices: ok.length, gone: gone.length, failed };
}

export async function handle(req: Request, env: Env = Deno.env, f: Fetch = fetch): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  try {
    if (req.method !== "POST") throw new HttpError(405, "POST で呼んでください。");
    const anon = publicKey(env), url = env.get("SUPABASE_URL");
    if (!url || !anon) throw new HttpError(500, "SUPABASE_URL か、公開キー（SUPABASE_PUBLISHABLE_KEYS / SUPABASE_ANON_KEY）がありません。");
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s*/i, "").trim();
    if (!token || (isPublicKey(env, token) && !token.startsWith("sb_secret_"))) throw new HttpError(401, "ログインが必要です（公開キー単体では実行できません）。");
    const pub = env.get("VAPID_PUBLIC_KEY"), priv = env.get("VAPID_PRIVATE_KEY"), subject = (env.get("VAPID_SUBJECT") || "").trim();
    if (!pub || !priv) throw new HttpError(500, "通知の鍵（VAPID_PUBLIC_KEY・VAPID_PRIVATE_KEY）が未設定です。Edge Functions の Secrets に入れてください。");
    if (!/^(mailto:|https:\/\/)/.test(subject)) throw new HttpError(500, "VAPID_SUBJECT（mailto:運営の連絡先）が未設定です。");

    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { throw new HttpError(400, "送られた内容が JSON ではありません。"); }
    if (body.remind === true) return json(await remind(env, f, token, await vapidKey(pub, priv), pub.trim(), subject));
    const ids = Array.isArray(body.assignment_ids) ? [...new Set(body.assignment_ids.filter((x) => typeof x === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(x)))] as string[] : [];
    if (!ids.length) throw new HttpError(400, "assignment_ids（出した課題）を送ってください。");
    if (ids.length > MAX_IDS) throw new HttpError(400, `一度に送れるのは${MAX_IDS}件までです。`);

    const key = await vapidKey(pub, priv);
    // 宛先（運営でなければここで断られる）
    const rows = (await rpc(env, f, token, "push_targets", { p_assignment_ids: ids })) as { assignment_id: string; student_id: string; endpoint: string | null }[];
    const ok: string[] = [], gone: string[] = [], failed: string[] = [];
    const byA: Record<string, { sent: number; devices: number }> = {};
    const tried = new Map<string, number>();   // 同じ端末に1回だけ送る（1人に課題を2つ出しても通知は1回）
    for (const r of rows) {
      byA[r.assignment_id] ??= { sent: 0, devices: 0 };
      if (!r.endpoint) continue;
      byA[r.assignment_id].devices++;
      if (!PUSH_HOSTS.test(r.endpoint)) { failed.push(r.endpoint); continue; }
      let st = tried.get(r.endpoint);
      if (st === undefined) {
        try {
          const jwt = await vapidJwt(key, r.endpoint, subject);
          const res = await f(r.endpoint, { method: "POST", headers: { TTL: String(3 * 24 * 3600), Urgency: "high", Authorization: `vapid t=${jwt}, k=${pub.trim()}`, "Content-Length": "0" }, signal: AbortSignal.timeout(10_000) });
          st = res.status; await res.body?.cancel();
        } catch { st = 0; }
        tried.set(r.endpoint, st);
        if (st >= 200 && st < 300) ok.push(r.endpoint); else if (st === 404 || st === 410) gone.push(r.endpoint); else failed.push(r.endpoint);
      }
      if (st >= 200 && st < 300) byA[r.assignment_id].sent++;
    }
    const results: Record<string, string> = {};
    for (const [id, v] of Object.entries(byA)) results[id] = !v.devices ? "通知の設定なし" : v.sent ? `${v.sent}台に送った` : "送れなかった";
    await rpc(env, f, token, "push_report", { p_ok: ok, p_gone: gone, p_results: results });
    const students = (pred: (v: { sent: number; devices: number }) => boolean) => new Set(rows.filter((r) => pred(byA[r.assignment_id])).map((r) => r.student_id)).size;
    return json({ sent: students((v) => v.sent > 0), devices: ok.length, no_device: students((v) => !v.devices), gone: gone.length, failed: failed.length, results });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return json({ error: e instanceof Error ? e.message : "うまくいきませんでした。" }, status);
  }
}
