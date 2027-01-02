// 古い形式・新しい形式の鍵のどちらでも、関数3つと企業向けページが正しく動くかの確かめ。データベースは偽物・鍵も偽物（本物は使わない）
// 使い方：node --experimental-transform-types supabase/checks/api_keys_check.ts
import fs from "node:fs";
import { handle as ocr } from "../functions/ocr-extract/handler.ts";
import { handle as students } from "../functions/student-accounts/handler.ts";
import { handle as push } from "../functions/web-push/handler.ts";

let ng = 0; const ok = (c: boolean, name: string) => { console.log((c ? "OK " : "NG ") + name); if (!c) ng++; };
const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
const b64u = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const base = { SUPABASE_URL: "https://main.example", ANTHROPIC_API_KEY: "test", VAPID_PUBLIC_KEY: b64u(await crypto.subtle.exportKey("raw", kp.publicKey)), VAPID_PRIVATE_KEY: (await crypto.subtle.exportKey("jwk", kp.privateKey)).d!, VAPID_SUBJECT: "mailto:ops@example.invalid" };
const OLD = { SUPABASE_ANON_KEY: "eyJ-old-public", SUPABASE_SERVICE_ROLE_KEY: "eyJ-old-strong" };
const NEW = { SUPABASE_PUBLISHABLE_KEYS: '{"default":"sb_publishable_dummy"}', SUPABASE_SECRET_KEYS: '{"other":"sb_secret_other","default":"sb_secret_dummy"}' };

type Seen = { url: string; apikey: string | null; auth: string | null };
let seen: Seen[] = [];
const fake = (async (url: string, init?: RequestInit) => {
  const h = new Headers(init?.headers), u = String(url); seen.push({ url: u, apikey: h.get("apikey"), auth: h.get("Authorization") });
  if (/can_use_ocr|is_member|is_internal/.test(u)) return new Response("true");
  if (u.includes("push_targets")) return new Response("[]");
  if (u.includes("push_report")) return new Response("true");
  if (u.includes("/auth/v1/admin/users")) return new Response('{"id":"u1"}');
  if (u.includes("students?select=id&login_no")) return new Response("[]");
  if (u.includes("students?select=id,login_no")) return new Response('[{"id":"s1","login_no":"2400001","auth_user_id":"u1"}]');
  if (u.includes("/rest/v1/students")) return new Response('[{"id":"s1"}]');
  if (u.includes("/rest/v1/members")) return new Response("[]");
  if (u.includes("research_briefs_this_month")) return new Response("999");   // 上限に当てて、AIは呼ばずに止める
  return new Response("{}", { status: 404 });
}) as typeof fetch;
const call = async (fn: typeof ocr, vars: Record<string, string>, body: unknown, token = "user-jwt") => {
  seen = []; const r = await fn(new Request("https://fn/x", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body) }), { get: (k: string) => ({ ...base, ...vars } as Record<string, string>)[k] }, fake);
  return { s: r.status, j: await r.json(), seen };
};

for (const [name, vars, pub, strong, strongAuth] of [
  ["古い形式だけ", OLD, "eyJ-old-public", "eyJ-old-strong", "Bearer eyJ-old-strong"],
  ["新しい形式だけ", NEW, "sb_publishable_dummy", "sb_secret_dummy", null],
  ["両方ある（新しい方を使う）", { ...OLD, ...NEW }, "sb_publishable_dummy", "sb_secret_dummy", null],
  ["新しい方が空・壊れている（古い方に戻る）", { ...OLD, SUPABASE_PUBLISHABLE_KEYS: "{}", SUPABASE_SECRET_KEYS: "こわれた" }, "eyJ-old-public", "eyJ-old-strong", "Bearer eyJ-old-strong"],
] as [string, Record<string, string>, string, string, string | null][]) {
  const asUser = (x: Seen) => x.apikey === pub && x.auth === "Bearer user-jwt";
  const o = await call(ocr, vars, { mode: "brief", project_id: "pjD1", topic_kind: "業界・商品", country: "タイ", subject: "日本茶" });
  ok(o.s === 429 && o.seen.length === 3 && o.seen.every(asUser), `${name}：概況ブリーフ＝公開キーと利用者の印で呼ぶ（${o.seen.length}回・上限で止まる ${o.s}）`);
  const g = await call(ocr, vars, { storage_path: "a/b.jpg" });
  ok(g.seen.some((x) => x.url.includes("/storage/v1/")) && g.seen.every(asUser), `${name}：写真の読み取り＝置き場の写真も同じ呼び方（${g.s}）`);
  const e = await call(ocr, vars, { mode: "ec_copy", use: "SNS", facts: { name_ja: "見本", lines: { who: { ja: "見本の工房" } } } });
  const eDb = e.seen.filter((x) => x.url.startsWith("https://main.example"));
  ok(eDb.some((x) => x.url.includes("is_internal")) && eDb.every(asUser), `${name}：EC の文言の案＝運営かの確かめも同じ呼び方（${e.s}）`);
  const p = await call(push, vars, { assignment_ids: ["ta1"] });
  ok(p.s === 200 && p.seen.length === 2 && p.seen.every(asUser), `${name}：お知らせ＝同じ`);
  const c = await call(students, vars, { action: "create", login_no: "2400001", display_name: "見本" });
  ok(c.s === 200 && asUser(c.seen[0]) && c.seen.length === 5 && c.seen.slice(1).every((x) => x.apikey === strong && x.auth === strongAuth), `${name}：学生の発行＝運営かの確かめは公開キー、書くのは強い鍵（${c.s}）`);
  const r = await call(students, vars, { action: "reset", student_id: "s1" });
  ok(r.s === 200 && r.seen.slice(1).every((x) => x.apikey === strong && x.auth === strongAuth), `${name}：パスワードの初期化＝同じ`);
  for (const [fn, n] of [[ocr, "写真"], [push, "お知らせ"], [students, "学生"]] as [typeof ocr, string][]) {
    for (const t of [pub, "eyJ-old-public", "sb_secret_dummy"].filter((t) => t.startsWith("sb_") || vars === OLD || "SUPABASE_ANON_KEY" in vars)) { const x = await call(fn, vars, { action: "create" }, t);
      // お知らせだけは、毎時の自動の実行（リマインド・v43）が秘密キーで呼ぶ。その形でない中身は 400 で止まり、データベースには行かない
      const want = fn === push && t.startsWith("sb_secret_") ? 400 : 401;
      if (x.s !== want || x.seen.length) ok(false, `${name}：${n}＝鍵だけで呼べてしまう（${x.s}・${x.seen.length}回）`); }
  }
  ok(!/sb_(publishable|secret)_|eyJ-old/.test(JSON.stringify([o.j, g.j, p.j, c.j, r.j])), `${name}：鍵だけでは呼べない・返事に鍵が出ない`);
}
for (const [fn, n] of [[ocr, "写真"], [push, "お知らせ"], [students, "学生"]] as [typeof ocr, string][]) { const x = await call(fn, {}, {}); ok(x.s === 500 && x.seen.length === 0, `鍵が1つも無い：${n}＝わけを返して止まる`); }

// 企業向けの進み具合のページ（app/share.js）
for (const [key, auth] of [["eyJ-old-public", "Bearer eyJ-old-public"], ["sb_publishable_dummy", undefined]] as [string, string | undefined][]) {
  let h: Record<string, string> = {}; const main = { innerHTML: "" };
  const run = new Function("window", "document", "location", "fetch", "URLSearchParams", fs.readFileSync(new URL("../../app/share.js", import.meta.url), "utf8"));
  run({ APP_CONFIG: { supabaseUrl: "https://main.example", supabaseAnonKey: key } }, { getElementById: () => main }, { search: "", hash: "#" + "a".repeat(40) }, async (_u: string, i: { headers: Record<string, string> }) => { h = i.headers; return { ok: true, json: async () => null }; }, URLSearchParams);
  await new Promise((r) => setTimeout(r, 20));
  ok(h.apikey === key && h.Authorization === auth && /期限が切れた/.test(main.innerHTML), `企業向けページ：${auth ? "古い形式は両方に付ける" : "新しい形式は apikey だけ"}`);
}
process.exit(ng ? 1 : 0);
