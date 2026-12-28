// 活動報告のリマインド（web-push の { remind: true }）の試験：node --experimental-transform-types supabase/checks/remind_push_check.ts
// データベースと通知サービスは偽物。鍵はこの試験の中で作って捨てる
import assert from "node:assert/strict";
import { encryptPush, handle } from "../functions/web-push/handler.ts";
const b64u = (b: ArrayBuffer | Uint8Array) => Buffer.from(b as Uint8Array).toString("base64url"); const dec = (s: string) => new Uint8Array(Buffer.from(s, "base64url"));
let n = 0; const t = async (name: string, f: () => Promise<void>) => { await f(); n++; console.log("○", name); };

await t("暗号が、規格（RFC 8291 の付録）の見本と1バイトも違わない", async () => {
  const as = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8", d = "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"; const p = dec(as);
  const jwk = { kty: "EC", crv: "P-256", x: b64u(p.slice(1, 33)), y: b64u(p.slice(33)), d };
  const pair = { privateKey: await crypto.subtle.importKey("jwk", jwk, { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]), publicKey: await crypto.subtle.importKey("raw", p, { name: "ECDH", namedCurve: "P-256" }, true, []) } as CryptoKeyPair;
  const got = await encryptPush("When I grow up, I want to be a watermelon", { p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg" }, pair, dec("DGv6ra1nlYgDCS1FRnbzlw"));
  assert.equal(b64u(got), "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
});

// 端末の側：届いたものを自分の鍵で開く
const dev = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]); const secret = crypto.getRandomValues(new Uint8Array(16));
const sub = { p256dh: b64u(await crypto.subtle.exportKey("raw", dev.publicKey)), auth: b64u(secret) };
async function open(b: Uint8Array) {
  const te = new TextEncoder(); const cat = (...a: Uint8Array[]) => new Uint8Array(Buffer.concat(a)); const salt = b.slice(0, 16), as = b.slice(21, 21 + b[20]), c = b.slice(21 + b[20]);
  const h = async (s: Uint8Array, i: Uint8Array, info: Uint8Array, l: number) => new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: s, info }, await crypto.subtle.importKey("raw", i, "HKDF", false, ["deriveBits"]), l * 8));
  const sh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", as, { name: "ECDH", namedCurve: "P-256" }, false, []) }, dev.privateKey, 256));
  const ikm = await h(secret, sh, cat(te.encode("WebPush: info\0"), dec(sub.p256dh), as), 32);
  const k = await crypto.subtle.importKey("raw", await h(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["decrypt"]);
  const o = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: await h(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12) }, k, c)); return new TextDecoder().decode(o.slice(0, o.lastIndexOf(2)));
}

const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
let vars: Record<string, string> = { SUPABASE_URL: "https://main.example", SUPABASE_ANON_KEY: "anon", VAPID_PUBLIC_KEY: b64u(await crypto.subtle.exportKey("raw", kp.publicKey)), VAPID_PRIVATE_KEY: (await crypto.subtle.exportKey("jwk", kp.privateKey)).d!, VAPID_SUBJECT: "mailto:ops@example.invalid" };
let rows: any[] = [], done: any = null, takes = 0; const pushes: { u: string; h: Headers; b: Uint8Array }[] = []; const st: Record<string, number> = {}; let heads: Headers | null = null;
const fake = (async (url: string, i?: RequestInit) => { const u = String(url), h = new Headers(i!.headers);
  if (u.endsWith("/rpc/report_remind_take")) { takes++; heads = h; const key = h.get("Authorization") || h.get("apikey"); return key === "Bearer service" || key === "sb_secret_x" ? new Response(JSON.stringify(rows)) : new Response(JSON.stringify({ message: "permission denied" }), { status: 403 }); }
  if (u.endsWith("/rpc/report_remind_done")) { done = JSON.parse(String(i!.body)); return new Response("true"); }
  pushes.push({ u, h, b: i!.body as Uint8Array }); if (st[u] === -1) throw new Error("network"); return new Response("", { status: st[u] ?? 201 }); }) as typeof fetch;
const call = async (token: string, body: unknown = { remind: true }) => { pushes.length = 0; done = null; const r = await handle(new Request("https://fn/web-push", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body) }), { get: (k) => vars[k] }, fake); return { s: r.status, j: await r.json() }; };
const row = (s: string, e: string, kind = "report") => ({ student_id: s, report_date: "2027-01-20", kind, endpoint: e, ...sub });

await t("種類だけが届く。名前・企業名・日付は送らない。4時間で消える", async () => {
  rows = [row("stA", "https://fcm.googleapis.com/fcm/send/A1"), row("stA", "https://web.push.apple.com/A2"), row("stB", "https://fcm.googleapis.com/fcm/send/B1", "gap")];
  const r = await call("service"); assert.deepEqual(r, { s: 200, j: { students: 2, sent: 2, devices: 3, gone: 0, failed: 0 } });
  assert.deepEqual(await Promise.all(pushes.map((p) => open(p.b))), ['{"k":"report"}', '{"k":"report"}', '{"k":"gap"}']); assert.equal(pushes[0].h.get("TTL"), "14400"); assert.equal(pushes[0].h.get("Content-Encoding"), "aes128gcm");
  assert.deepEqual(done.p_results, [{ student_id: "stA", report_date: "2027-01-20", result: "2台に送った" }, { student_id: "stB", report_date: "2027-01-20", result: "1台に送った" }]);
});
await t("もう無い端末（410）は消す・落ちている（500）・つながらない・よその宛先・こわれた鍵でも、ほかの人には届く", async () => {
  st["https://fcm.googleapis.com/fcm/send/g"] = 410; st["https://fcm.googleapis.com/fcm/send/f"] = 500; st["https://fcm.googleapis.com/fcm/send/n"] = -1;
  rows = [row("s1", "https://fcm.googleapis.com/fcm/send/g"), row("s2", "https://fcm.googleapis.com/fcm/send/f"), row("s3", "https://fcm.googleapis.com/fcm/send/n"), row("s4", "https://evil.example.com/x"), { ...row("s5", "https://fcm.googleapis.com/fcm/send/bad"), p256dh: "AAAA" }, row("s6", "https://fcm.googleapis.com/fcm/send/ok")];
  const r = await call("service"); assert.deepEqual(r.j, { students: 6, sent: 1, devices: 1, gone: 1, failed: 4 }); assert.deepEqual(done.p_gone, ["https://fcm.googleapis.com/fcm/send/g"]); assert.ok(!pushes.some((p) => p.u.includes("evil")));
  assert.equal(done.p_results.filter((x: any) => x.result === "送れなかった").length, 5);
});
await t("相手がいなければ、何も送らず・何も書かない", async () => { rows = []; const r = await call("service"); assert.deepEqual(r.j, { students: 0, sent: 0, devices: 0, gone: 0, failed: 0 }); assert.equal(done, null); });
await t("運営・学生のログイン、公開キー、鍵なしでは動かない", async () => { rows = [row("stA", "https://fcm.googleapis.com/fcm/send/A1")]; assert.equal((await call("user-jwt")).s, 403); assert.equal((await call("anon")).s, 401); assert.equal((await call("sb_publishable_x")).s, 401); assert.equal((await call("")).s, 401); assert.equal(pushes.length, 0); });
await t("新しい形式の秘密キーは apikey だけで送る", async () => { assert.equal((await call("sb_secret_x")).s, 200); assert.equal(heads!.get("Authorization"), null); });
await t("通知の鍵がまちがっているときは、宛先を取る前に止まる（送っていないのに「送った」にしない）", async () => { const keep = vars; vars = { ...vars, VAPID_PUBLIC_KEY: "abc" }; takes = 0; assert.equal((await call("service")).s, 500); assert.equal(takes, 0); vars = keep; });
await t("remind が true でなければ、今までどおり課題の通知として扱う", async () => { assert.equal((await call("service", { remind: "yes" })).s, 400); });
console.log(`${n}本すべて通った`);
