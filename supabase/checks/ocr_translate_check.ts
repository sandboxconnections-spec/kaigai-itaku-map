import { handle, MAX_TR_ITEMS } from "../functions/ocr-extract/handler.ts";
const env = { get: (k: string) => ({ SUPABASE_URL: "https://main.example", SUPABASE_ANON_KEY: "anon", ANTHROPIC_API_KEY: "test" } as Record<string, string>)[k] };
let staff = true; let lastBody: any = null; let dropRef = false;
const fake = (async (url: string, init?: RequestInit) => {
  const u = String(url);
  if (u.includes("/rpc/can_use_ocr")) return new Response("true");
  if (u.includes("/rpc/is_member")) return new Response(JSON.stringify(staff));
  if (u.includes("anthropic")) {
    lastBody = JSON.parse(String(init!.body));
    const inp = JSON.parse(lastBody.messages[0].content[0].text) as { key: string; ja: string }[];
    const items = inp.map(({ key, ja }) => ({ key, en: (dropRef ? ja.replace(/\[#[^\]]+\]/g, "") : ja).replace("確認中", "To be confirmed").replace("消費者", "consumers") + " (EN)" }));
    items.push({ key: "extra.key", en: "should be dropped" });
    return new Response(JSON.stringify({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ items }) }] }));
  }
  return new Response("nf", { status: 404 });
}) as typeof fetch;
const req = (body: unknown, tok = "user-jwt") => new Request("http://x/", { method: "POST", headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
const show = async (n: string, r: Response) => console.log(n, r.status, JSON.stringify(await r.json()));
const texts = { "consumers.quotes.0": "「毎週買いたい」（30代・女性） [#rr1a2b3c]", "product.spec.2.1": "確認中" };
await show("1 下訳（出典の印は残る・余分な欄は捨てる）", await handle(req({ mode: "translate", texts }), env, fake));
console.log("  モデル:", lastBody.model, "／max_tokens:", lastBody.max_tokens);
dropRef = true; await show("2 出典の印を消した訳は使わない", await handle(req({ mode: "translate", texts }), env, fake)); dropRef = false;
staff = false; await show("3 学生（メンバーでない）", await handle(req({ mode: "translate", texts }), env, fake)); staff = true;
await show("4 公開キーだけ", await handle(req({ mode: "translate", texts }, "anon"), env, fake));
await show("5 空", await handle(req({ mode: "translate", texts: {} }), env, fake));
await show("6 多すぎる", await handle(req({ mode: "translate", texts: Object.fromEntries(Array.from({ length: MAX_TR_ITEMS + 1 }, (_, i) => [`k${i}`, "あ"])) }), env, fake));
await show("7 長すぎる", await handle(req({ mode: "translate", texts: { a: "あ".repeat(30001) } }), env, fake));
