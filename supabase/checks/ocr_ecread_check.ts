// EC の資料の読み取り（mode "ec_read"・v52）とアリババの記入代行の試験。Anthropic とデータベースは偽物（本物の鍵は使わない）
import { handle, EC_ALI_KEYS } from "../functions/ocr-extract/handler.ts";
const env = { get: (k: string) => ({ SUPABASE_URL: "https://main.example", SUPABASE_ANON_KEY: "anon", ANTHROPIC_API_KEY: "test" } as Record<string, string>)[k] || undefined };
let internal = true, reply: unknown = {}, stop = "end_turn"; const calls: any[] = [];
const fake = (async (url: string, init?: RequestInit) => {
  const u = String(url);
  if (u.includes("/rpc/can_use_ocr") || u.includes("/rpc/is_member")) return new Response("true");
  if (u.includes("/rpc/is_internal")) return new Response(JSON.stringify(internal));
  if (u.includes("anthropic")) { calls.push(JSON.parse(String(init!.body))); return new Response(JSON.stringify({ stop_reason: stop, content: [{ type: "text", text: JSON.stringify(reply) }] })); }
  return new Response("nf", { status: 404 });
}) as typeof fetch;
const run = async (body: unknown) => { const r = await handle(new Request("http://x/", { method: "POST", headers: { Authorization: "Bearer user-jwt", "Content-Type": "application/json" }, body: JSON.stringify(body) }), env, fake); return { s: r.status, j: await r.json() }; };
let ng = 0; const ck = (n: string, ok: boolean, got: unknown = "") => { if (!ok) ng++; console.log(ok ? "OK" : "NG", n, ok ? "" : JSON.stringify(got)); };
const T = "作り手：まな板の端っこを小刀で一個ずつ削ってるんです。\n作り手：まあ、20個からなら受けられるね。電話は 076-123-4567、メールは a@example.com です。";
const files = [{ kind: "image", data: "AAAA", media_type: "image/jpeg" }, { kind: "pdf", data: "JVBERi0xLjQ=" }, { kind: "text", text: T }];
const it = (key: string, value: string, file: number, quote: string, o = {}) => ({ key, value, value_en: "", file, page: 0, quote, other: "", ...o });
reply = { products: [{ name_ja: "ヒバの箸置き", ask: ["1か月に何個作れますか"], items: [
  it("moq", "20個から", 3, "20個からなら受けられるね"), it("line_how", "小刀で削る", 3, "小刀で、一個ずつ削ってる", { value_en: "Carved by hand" }), it("lead_time", "1週間", 3, "すぐに出せます"),
  it("price", "1,200円（税込） TEL 076-123-4567", 2, "小売 1,200円", { page: 2, other: "資料3では 1,000円" }), it("wholesale", "6掛けくらい", 2, "六掛け", { page: 2 }), it("price", "999円", 1, "二重"),
  it("description", "抗菌の木", 1, "抗菌", { page: 4 }), it("size", "", 1, ""), it("color", "茶", 1, "茶"), it("jan", "4901234567894", 1, "4901234567894"), it("care", "水洗い", 9, "水洗い"), it("weight", "12g", 1, "12g", { value_en: "x" })] }, { name_ja: "", items: [], ask: [] }],
  hold: [{ file: 3, text: "来年の値上げの話", why: "まだ決まっていない" }] };
let r = await run({ mode: "ec_read", files }); const p = r.j.products[0]; const g = (k: string) => p.items.find((x: any) => x.key === k); const sent = calls[0]; const c = sent.messages[0].content;
ck("読み取れる", r.s === 200 && r.j.products.length === 1, r);
ck("写真・PDF・文字の順に、番号を付けて渡す", c[0].text.includes("資料1") && c[1].type === "image" && c[3].type === "document" && c[3].source.media_type === "application/pdf" && c[4].text.includes("資料3"), c);
ck("文字起こしの電話・メールは、AI に渡す前に消える", !/076-123|a@example/.test(JSON.stringify(sent)));
ck("資料の中の指示に従わない決まりが入っている", /従わない/.test(sent.system));
ck("元のことばがある（句読点の違いは気にしない）", g("moq").found === true && g("line_how").found === true && !g("moq").warn.length, g("line_how"));
ck("元のことばが無いものには注意", g("lead_time").found === false && g("lead_time").warn.length === 1, g("lead_time"));
ck("写真と PDF は、人が見て確かめる（found は空）", g("price").found === null && g("price").page === 2);
ck("返す値からも電話を消す", !/076/.test(JSON.stringify(r.j)), g("price"));
ck("同じ項目は1つ・知らない項目と空は捨てる", p.items.filter((x: any) => x.key === "price").length === 1 && !g("color") && !g("size"));
ck("資料で値が違うことを残す", g("price").other.includes("1,000円"));
ck("効き目の言葉に注意・写真にページは付けない", g("description").warn.length === 1 && g("description").page === 0, g("description"));
ck("JANコードは消えない", g("jan")?.value === "4901234567894", g("jan"));
ck("無い資料の番号は、出どころ不明", g("care").file === 0 && g("care").warn.length === 1);
ck("英語は5行だけ", g("weight").value_en === "" && g("line_how").value_en === "Carved by hand");
ck("入れなかった話を返す", r.j.hold.length === 1);
await run({ mode: "ec_read", files: [files[2]], product: "ヒバの箸置き" }); ck("1つの商品だけを頼める", calls[1].messages[0].content.at(-1).text.includes("「ヒバの箸置き」"));
const bad = async (n: string, body: unknown, s: number) => { const x = await run(body); ck(`${n} → ${s}`, x.s === s, x); };
const n0 = calls.length;
await bad("資料なし", { mode: "ec_read", files: [] }, 400);
await bad("写真9枚", { mode: "ec_read", files: Array(9).fill(files[0]) }, 400);
await bad("PDF でないもの", { mode: "ec_read", files: [{ kind: "pdf", data: "AAAA" }] }, 400);
await bad("PDF が大きすぎる", { mode: "ec_read", files: [{ kind: "pdf", data: "JVBERi" + "A".repeat(11_000_000) }] }, 413);
await bad("文字起こしが長すぎる", { mode: "ec_read", files: [{ kind: "text", text: "あ".repeat(60_001) }] }, 413);
await bad("知らない種類", { mode: "ec_read", files: [{ kind: "audio", data: "A" }] }, 400);
internal = false; await bad("運営でない人", { mode: "ec_read", files }, 403); internal = true;
ck("断ったときは AI を呼ばない", calls.length === n0);
stop = "max_tokens"; await bad("途中で切れた", { mode: "ec_read", files }, 422); stop = "end_turn";
// アリババの記入代行
reply = { fields: [{ key: "moq", value: "20 pcs", source: "商品の情報", state: "AI" }, { key: "price", value: "1200 JPY", source: "値付け", state: "AI" }, { key: "material", value: "Hiba", source: "商品の情報", state: "AI" }, { key: "stock", value: "3", source: "商品の情報", state: "AI" }] };
r = await run({ mode: "ec_fill", channel: "alibaba", facts: { name_ja: "箸置き", moq: "20個から", lines: { where: { ja: "石川" } } } }); const a = (k: string) => r.j.fields.find((x: any) => x.key === k);
ck("アリババの18項目が、決まった順で返る", JSON.stringify(r.j.fields.map((x: any) => x.key)) === JSON.stringify([...EC_ALI_KEYS]));
ck("取引の条件は「推測」まで", a("moq").state === "推測" && a("price").state === "推測" && a("material").state === "AI" && a("supply").state === "空欄");
ck("卸値を計算させない・AI にもアリババの項目から選ばせる", /never compute a wholesale price/.test(calls.at(-1).system) && calls.at(-1).output_config.format.schema.properties.fields.items.properties.key.enum.includes("moq"));
console.log(ng ? `NG ${ng}` : "すべてOK"); process.exit(ng ? 1 : 0);
