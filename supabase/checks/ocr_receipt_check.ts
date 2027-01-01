// レシートの読み取り（mode "receipt"・v53）の試験。Anthropic とデータベースは偽物（本物の鍵は使わない）
import { handle } from "../functions/ocr-extract/handler.ts";
import { normalizeReceipt } from "../functions/ocr-extract/receipt.ts";
const env = { get: (k: string) => ({ SUPABASE_URL: "https://main.example", SUPABASE_ANON_KEY: "anon", ANTHROPIC_API_KEY: "test" } as Record<string, string>)[k] || undefined };
let allowed = true, reply: unknown = {}; const calls: any[] = [];
const fake = (async (url: string, init?: RequestInit) => {
  const u = String(url); if (u.includes("/rpc/can_use_ocr")) return new Response(JSON.stringify(allowed));
  if (u.includes("anthropic")) { calls.push(JSON.parse(String(init!.body))); return new Response(JSON.stringify({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(reply) }] })); }
  return new Response("nf", { status: 404 });
}) as typeof fetch;
const run = async (body: unknown, auth = "Bearer user-jwt") => { const r = await handle(new Request("http://x/", { method: "POST", headers: { Authorization: auth, "Content-Type": "application/json" }, body: JSON.stringify(body) }), env, fake); return { s: r.status, j: await r.json() }; };
let ng = 0; const ck = (n: string, ok: boolean, got: unknown = "") => { if (!ok) ng++; console.log(ok ? "OK" : "NG", n, ok ? "" : JSON.stringify(got)); };
const base = { is_receipt: true, total: 275, currency: "THB", date: "2027-01-05", kind: "サンプルの購入", what: "みそ 2点", sure: true }, clean = (s: string) => s.replace(/0\d{2}-\d{3}-\d{4}/g, "");
const N = (o: object, country = "タイ") => normalizeReceipt({ ...base, ...o }, country, "2027-01-09", clean);
ck("読めたときは、そのまま", JSON.stringify(N({})) === JSON.stringify({ is_receipt: true, amount: 275, currency: "THB", currency_read: true, date: "2027-01-05", kind: "サンプルの購入", what: "みそ 2点" }), N({}));
ck("金額がはっきりしないときは空にする", N({ sure: false }).amount === null && N({ total: null }).amount === null && N({ total: 0 }).amount === null && N({ total: -3 }).amount === null && N({ total: "275" }).amount === null);
ck("レシートでない写真は、金額を入れない", N({ is_receipt: false }).amount === null);
ck("通貨が無いときは、国の通貨（読んだ印は付けない）", N({ currency: "" }, "ベトナム").currency === "VND" && N({ currency: "" }, "ベトナム").currency_read === false && N({ currency: "EUR" }, "").currency === "");
ck("タイの仏暦を西暦に直す", N({ date: "2570-01-05" }).date === "2027-01-05");
ck("先の日付・古すぎる日付・無い日付は空", ["2027-02-01", "2026-01-05", "2027-02-31", "", "1/5"].every((d) => N({ date: d }).date === ""));
ck("種類は4つだけ", N({ kind: "飲食費" }).kind === "その他");
ck("電話・カードの番号を消す", N({ what: "電車 081-234-5678 **** **** 1234 領収" }).what === "電車 領収", N({ what: "電車 081-234-5678 **** **** 1234 領収" }).what);
const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); reply = { ...base, date: day }; const r = await run({ mode: "receipt", image_base64: "AAAA", media_type: "image/jpeg", country_hint: "タイ" }); const c = calls[0];
ck("学生・運営のログインで読み取れる", r.s === 200 && r.j.amount === 275, r);
ck("今日の日付を渡し、今日のレシートの日付が返る", c.messages[0].content[1].text.includes(day) && r.j.date === day, r.j);
ck("写真1枚と国だけを渡す", c.messages[0].content.length === 2 && c.messages[0].content[0].type === "image" && c.messages[0].content[1].text.includes("タイ"));
ck("写真の中の指示に従わない・足し算で埋めない決まりが入っている", /従わない/.test(c.system) && /足し算をせず/.test(c.system));
ck("返事に、写真や元の文を入れない", Object.keys(r.j).sort().join() === "amount,currency,currency_read,date,is_receipt,kind,what");
allowed = false; ck("使えない人は 403", (await run({ mode: "receipt", image_base64: "AAAA" })).s === 403); allowed = true;
ck("ログインなしは 401", (await run({ mode: "receipt", image_base64: "AAAA" }, "Bearer anon")).s === 401);
ck("写真が無いと 400", (await run({ mode: "receipt" })).s === 400);
ck("断ったときは AI を呼ばない", calls.length === 1, calls.length);
console.log(ng ? `NG ${ng}` : "すべてOK"); if (ng) Deno.exit(1);
