// EC の文言の案（mode "ec_copy"）と出品項目の記入代行（mode "ec_fill"）の試験。Anthropic とデータベースは偽物（本物の鍵は使わない）
import { handle, EC_FILL_KEYS, EC_SOURCES } from "../functions/ocr-extract/handler.ts";
const env = { get: (k: string) => ({ SUPABASE_URL: "https://main.example", SUPABASE_ANON_KEY: "anon", ANTHROPIC_API_KEY: "test" } as Record<string, string>)[k] || undefined };
let internal = true, reply: unknown = {};
const calls: any[] = [];
const fake = (async (url: string, init?: RequestInit) => {
  const u = String(url);
  if (u.includes("/rpc/can_use_ocr")) return new Response("true");
  if (u.includes("/rpc/is_member")) return new Response("true");
  if (u.includes("/rpc/is_internal")) return new Response(JSON.stringify(internal));
  if (u.includes("anthropic")) {
    calls.push(JSON.parse(String(init!.body)));
    return new Response(JSON.stringify({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(reply) }], usage: { input_tokens: 10, output_tokens: 10 } }));
  }
  return new Response("nf", { status: 404 });
}) as typeof fetch;
const req = (body: unknown) => new Request("http://x/", { method: "POST", headers: { Authorization: "Bearer user-jwt", "Content-Type": "application/json" }, body: JSON.stringify(body) });
const run = async (n: string, body: unknown) => { const r = await handle(req(body), env, fake); const j = await r.json(); console.log(n, "→", r.status, j.error ?? ""); return j; };
const facts = {
  name_ja: "能登ヒバのまな板", name_en: "Noto Hiba Cutting Board", maker: "田谷漆器店", region: "石川県輪島市", materials: "能登ヒバ", price_yen: 13800, stock: 3,
  lines: { who: { en: "Made by a small workshop in Wajima.", ja: "輪島の小さな工房" }, where: { ja: "石川県輪島市" }, how: { ja: "一枚板から削り出す" }, price: { ja: "" }, pick: { ja: "毎日使えるから" } },
  secret: "この項目は AI に渡らない", email_in_maker: "",
};

// 1) 文言の案
reply = { options: [
  { title: "Noto Hiba Cutting Board", body: "Carved from one board of Noto hiba\nby a small workshop in Wajima. Ask us at shop@example.com or 076-123-4567." },
  { title: "", body: "Naturally antibacterial hiba for everyday cooking." },
  { title: "Gift", body: "A gift from Noto." }, { title: "4つ目", body: "多すぎる案" }] };
let j = await run("1 文言の案（商品ページ・Lazada・英語）", { mode: "ec_copy", use: "商品ページ", channel: "lazada", lang: "en", tone: "soft", facts });
console.log("  案の数:", j.options.length, "／改行が残る:", j.options[0].body.includes("\n"), "／連絡先が消えた:", !/example\.com|076-123/.test(j.options[0].body));
console.log("  効き目の言葉に注意:", JSON.stringify(j.options[1].warn), "／モデル:", j.model);
const sent = JSON.parse(calls[0].messages[0].content[0].text);
console.log("  AI に渡した項目:", Object.keys(sent).join(","), "／決まった項目だけ（secret なし）:", !("secret" in sent));
console.log("  json_schema で頼んだ:", calls[0].output_config?.format?.type === "json_schema", "／売り場を伝えた:", calls[0].system.includes("lazada"));
await run("2 SNS に売り場を付けても無視", { mode: "ec_copy", use: "SNS", channel: "lazada", facts });
console.log("  SNS の頼みに売り場が入らない:", !calls[1].system.includes("marketplace is"));
await run("3 用途が違う → 400", { mode: "ec_copy", use: "チラシ", facts });
await run("4 5行が空 → 400", { mode: "ec_copy", use: "SNS", facts: { name_ja: "x", lines: {} } });
await run("5 facts なし → 400", { mode: "ec_copy", use: "SNS" });
await run("6 facts が長すぎる → 413", { mode: "ec_copy", use: "SNS", facts: { ...facts, pad: "x".repeat(9000) } });
reply = { options: [] };
await run("7 案が空 → 502", { mode: "ec_copy", use: "展示会", facts });

// 2) 出品項目の記入代行
reply = { fields: [
  { key: "title", value: "Noto Hiba Cutting Board", source: "商品名", state: "AI" },
  { key: "weight", value: "", source: "", state: "AI" },
  { key: "hs_code", value: "4419.90", source: "AI が選んだ", state: "AI" },
  { key: "care", value: "Antibacterial wood. Hand wash.", source: "AI が選んだ", state: "AI" },
  { key: "description", value: "Contact shop@example.com", source: "5行", state: "AI" },
  { key: "ship_days", value: "3-5 business days", source: "AI が選んだ", state: "推測" },
  { key: "origin", value: "Japan", source: "JSON の lines.where より", state: "AI" },
  { key: "unknown_key", value: "x", source: "", state: "AI" }] };
j = await run("8 記入代行（Lazada）", { mode: "ec_fill", channel: "lazada", facts });
const by = Object.fromEntries(j.fields.map((f: any) => [f.key, f]));
console.log("  項目の数:", j.fields.length, "（決まった", EC_FILL_KEYS.length, "）／並び:", j.fields.map((f: any) => f.key).join(","));
console.log("  空の値は空欄:", by.weight.state, JSON.stringify(by.weight.value), by.weight.source, "／返ってこない項目も空欄:", by.size.state);
console.log("  HS コードは推測まで:", by.hs_code.state, "／効き目の言葉は推測に:", by.care.state, "／連絡先が消えた:", JSON.stringify(by.description.value));
console.log("  発送までの日数は AI が入れても空欄:", by.ship_days.state === "空欄" && by.ship_days.value === "" && by.ship_days.source === "人が決めて入れる");
console.log("  出どころは決まった言葉だけ:", j.fields.every((f: any) => f.source === "人が決めて入れる" || EC_SOURCES.includes(f.source)), "／開発の言葉は言い換える:", by.origin.source);
console.log("  AI にも決まった言葉から選ばせる:", calls.at(-1).output_config.format.schema.properties.fields.items.properties.source.enum.length === EC_SOURCES.length);
await run("9 売り場が違う → 400", { mode: "ec_fill", channel: "amazon", facts });

// 3) 運営だけ
internal = false;
await run("10 運営でない人（文言）→ 403", { mode: "ec_copy", use: "SNS", facts });
await run("11 運営でない人（記入代行）→ 403", { mode: "ec_fill", channel: "shopee", facts });
console.log("  運営でない人の分は AI を呼んでいない:", calls.length === 4);
