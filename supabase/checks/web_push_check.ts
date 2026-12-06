// web-push の試験。データベースと通知サービスは偽物（本物の鍵は使わない。鍵はこの試験の中で作って捨てる）
import { handle, vapidJwt, vapidKey } from "../functions/web-push/handler.ts";
const b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b instanceof Uint8Array ? b : new Uint8Array(b)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const PUB = b64u(await crypto.subtle.exportKey("raw", kp.publicKey));
const PRIV = (await crypto.subtle.exportKey("jwk", kp.privateKey)).d!;
let vars: Record<string, string> = { SUPABASE_URL: "https://main.example", SUPABASE_ANON_KEY: "anon", VAPID_PUBLIC_KEY: PUB, VAPID_PRIVATE_KEY: PRIV, VAPID_SUBJECT: "mailto:ops@example.invalid" };
const env = { get: (k: string) => vars[k] };
let staff = true; let targets: any[] = []; let report: any = null; const pushes: { url: string; auth: string; ttl: string; len: string; body: unknown }[] = [];
const status: Record<string, number> = {};
const fake = (async (url: string, init?: RequestInit) => {
  const u = String(url);
  if (u.endsWith("/rpc/push_targets")) return staff ? new Response(JSON.stringify(targets)) : new Response(JSON.stringify({ message: "通知は運営だけが送れます" }), { status: 400 });
  if (u.endsWith("/rpc/push_report")) { report = JSON.parse(String(init!.body)); return new Response("true"); }
  const h = new Headers(init!.headers);
  pushes.push({ url: u, auth: h.get("Authorization") || "", ttl: h.get("TTL") || "", len: h.get("Content-Length") || "", body: init!.body });
  if (status[u] === -1) throw new Error("network");
  return new Response("", { status: status[u] ?? 201 });
}) as typeof fetch;
const call = async (body: unknown, token = "user-jwt") => { const r = await handle(new Request("https://fn/web-push", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body) }), env, fake); return { s: r.status, j: await r.json() }; };
const log = (n: number, t: string, v: unknown) => console.log(`${n} ${t}:`, typeof v === "string" ? v : JSON.stringify(v));

// 1 署名が公開鍵で確かめられる・送り先のサーバーごとの aud
const jwt = await vapidJwt(await vapidKey(PUB, PRIV), "https://fcm.googleapis.com/fcm/send/abc", "mailto:ops@example.invalid");
const [h, p, s] = jwt.split(".");
const dec = (x: string) => Uint8Array.from(atob(x.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((x.length + 3) % 4)), (c) => c.charCodeAt(0));
const okSig = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, kp.publicKey, dec(s), new TextEncoder().encode(`${h}.${p}`));
const claims = JSON.parse(new TextDecoder().decode(dec(p)));
log(1, "署名を公開鍵で確かめる", `${okSig}・aud=${claims.aud}・有効${Math.round((claims.exp - Date.now() / 1000) / 3600)}時間・sub=${claims.sub}`);

// 2 ふつうに送る：2人（Aは2台・Bは0台）＋同じ端末に課題2つ → 1回だけ送る
targets = [
  { assignment_id: "ta1", student_id: "stA", endpoint: "https://fcm.googleapis.com/fcm/send/A1" },
  { assignment_id: "ta1", student_id: "stA", endpoint: "https://web.push.apple.com/A2" },
  { assignment_id: "ta2", student_id: "stA", endpoint: "https://fcm.googleapis.com/fcm/send/A1" },
  { assignment_id: "ta2", student_id: "stA", endpoint: "https://web.push.apple.com/A2" },
  { assignment_id: "ta3", student_id: "stB", endpoint: null },
];
let r = await call({ assignment_ids: ["ta1", "ta2", "ta3"] });
log(2, "送った結果", r.j);
log(2, "通知サービスへ送った回数（同じ端末は1回）", pushes.length);
log(2, "中身は空・保存は3日・鍵", `本文=${pushes[0].body ?? "なし"}・Content-Length=${pushes[0].len}・TTL=${pushes[0].ttl}・${/^vapid t=[^,]+, k=/.test(pushes[0].auth) ? "vapid t=…, k=公開鍵" : pushes[0].auth}`);
log(2, "データベースへの報告", { ok: report.p_ok.length, gone: report.p_gone.length, results: report.p_results });

// 3 端末がもう無い（410）・通知サービスが落ちている（500）・つながらない
pushes.length = 0; status["https://web.push.apple.com/A2"] = 410; status["https://fcm.googleapis.com/fcm/send/A1"] = 500;
targets = targets.slice(0, 2); targets.push({ assignment_id: "ta1", student_id: "stA", endpoint: "https://fcm.googleapis.com/fcm/send/A3" }); status["https://fcm.googleapis.com/fcm/send/A3"] = -1;
r = await call({ assignment_ids: ["ta1"] });
log(3, "410・500・つながらない", { 結果: r.j, 消す宛先: report.p_gone });

// 4 よそのサーバーの宛先は送らない
pushes.length = 0; targets = [{ assignment_id: "ta9", student_id: "stA", endpoint: "https://evil.example.com/x" }];
r = await call({ assignment_ids: ["ta9"] });
log(4, "よそのサーバー", `送った回数 ${pushes.length}・${JSON.stringify(r.j.results)}`);

// 5 運営でない・ログインなし・公開キーだけ
staff = false; r = await call({ assignment_ids: ["ta1"] }); log(5, "運営でない", `${r.s} ${r.j.error}`); staff = true;
r = await call({ assignment_ids: ["ta1"] }, ""); log(5, "ログインなし", `${r.s} ${r.j.error}`);
r = await call({ assignment_ids: ["ta1"] }, "anon"); log(5, "公開キーだけ", `${r.s} ${r.j.error}`);

// 6 入力のまちがい
r = await call({ assignment_ids: [] }); log(6, "課題なし", `${r.s} ${r.j.error}`);
r = await call({ assignment_ids: Array.from({ length: 51 }, (_, i) => "ta" + i) }); log(6, "51件", `${r.s} ${r.j.error}`);
r = await call({ assignment_ids: ["ta1'; drop table x;--"] }); log(6, "おかしな形の id", `${r.s} ${r.j.error}`);

// 7 鍵の設定のまちがい
vars = { ...vars, VAPID_PRIVATE_KEY: "" }; r = await call({ assignment_ids: ["ta1"] }); log(7, "秘密鍵なし", `${r.s} ${r.j.error}`);
vars = { ...vars, VAPID_PRIVATE_KEY: PRIV, VAPID_PUBLIC_KEY: "abc" }; r = await call({ assignment_ids: ["ta1"] }); log(7, "公開鍵の形がちがう", `${r.s} ${r.j.error}`);
const other = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
vars = { ...vars, VAPID_PUBLIC_KEY: b64u(await crypto.subtle.exportKey("raw", other.publicKey)) }; r = await call({ assignment_ids: ["ta1"] }); log(7, "組になっていない鍵", `${r.s} ${r.j.error}`);
vars = { ...vars, VAPID_PUBLIC_KEY: PUB, VAPID_SUBJECT: "" }; r = await call({ assignment_ids: ["ta1"] }); log(7, "連絡先なし", `${r.s} ${r.j.error}`);
