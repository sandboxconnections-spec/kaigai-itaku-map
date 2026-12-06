// 聞き取り票の下訳（mode "survey_translate"）の試験。Anthropic とデータベースは偽物
import { handle } from "../functions/ocr-extract/handler.ts";
const env = { get: (k: string) => ({ SUPABASE_URL: "https://main.example", SUPABASE_ANON_KEY: "anon", ANTHROPIC_API_KEY: "test" } as Record<string, string>)[k] };
let staff = true; let last: any = null;
const fake = (async (url: string, init?: RequestInit) => {
  const u = String(url);
  if (u.includes("/rpc/can_use_ocr")) return new Response("true");
  if (u.includes("/rpc/is_member")) return new Response(JSON.stringify(staff));
  if (u.includes("anthropic")) {
    last = JSON.parse(String(init!.body));
    const inp = JSON.parse(last.messages[0].content[0].text) as { key: string; ja: string }[];
    const items = [...inp.map(({ key, ja }) => ({ key, text: `［${ja}］(th)` })), { key: "x.extra", text: "余分" }, { key: inp[0].key + "z", text: "" }];
    return new Response(JSON.stringify({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ items }) }] }));
  }
  return new Response("nf", { status: 404 });
}) as typeof fetch;
const req = (body: unknown, tok = "user-jwt") => new Request("http://x/", { method: "POST", headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
const show = async (n: string, r: Response) => console.log(n, r.status, JSON.stringify(await r.json()));
const texts = { "q1": "味はどうですか", "q3.o1": "100バーツ未満", "intro": "日本の調味料についての短い質問です（1分）" };
await show("1 タイ語に下訳（送った欄だけ返す）", await handle(req({ mode: "survey_translate", lang: "th", texts }), env, fake));
console.log("  指示に言語名:", /Thai/.test(last.system), "／個人のことを聞かない:", /names, phone numbers/.test(last.system), "／形を決めた出力:", last.output_config.format.type);
await handle(req({ mode: "survey_translate", lang: "vi", texts }), env, fake); console.log("2 ベトナム語の指示:", /Vietnamese/.test(last.system));
await show("3 対応していない言葉", await handle(req({ mode: "survey_translate", lang: "zh", texts }), env, fake));
staff = false; await show("4 学生（メンバーでない）", await handle(req({ mode: "survey_translate", lang: "th", texts }), env, fake)); staff = true;
await show("5 空", await handle(req({ mode: "survey_translate", lang: "th", texts: {} }), env, fake));
