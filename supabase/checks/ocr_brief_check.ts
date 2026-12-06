// 概況ブリーフ（mode "brief"）の試験。Anthropic とデータベースは偽物（本物の鍵は使わない）
import { handle, assembleBrief, BRIEF_MAX_SEARCHES, DEFAULT_MODEL } from "../functions/ocr-extract/handler.ts";
let limit = "", modelEnv = "";
const env = { get: (k: string) => ({ SUPABASE_URL: "https://main.example", SUPABASE_ANON_KEY: "anon", ANTHROPIC_API_KEY: "test", BRIEF_MONTHLY_LIMIT: limit, ANTHROPIC_MODEL: modelEnv } as Record<string, string>)[k] || undefined };
let staff = true, used = 3, noTable = false, mode: "ok" | "nocite" | "searcherr" | "slow" | "cut" = "ok";
const calls: any[] = []; let saved: any = null;
const cite = (url: string, title: string, cited_text: string) => ({ type: "web_search_result_location", url, title, cited_text, encrypted_index: "x" });
const fake = (async (url: string, init?: RequestInit) => {
  const u = String(url);
  if (u.includes("/rpc/can_use_ocr")) return new Response("true");
  if (u.includes("/rpc/is_member")) return new Response(JSON.stringify(staff));
  if (u.includes("/rpc/research_briefs_this_month")) return noTable ? new Response("{}", { status: 404 }) : new Response(JSON.stringify(staff ? used : null));
  if (u.endsWith("/rest/v1/research_briefs")) { saved = JSON.parse(String(init!.body)); return new Response(JSON.stringify([{ id: "rbTEST", status: "未確認", ...saved }]), { status: 201 }); }
  if (u.includes("anthropic")) {
    const body = JSON.parse(String(init!.body)); calls.push(body);
    if (mode === "slow") return await new Promise<Response>((_, rej) => init!.signal!.addEventListener("abort", () => rej(init!.signal!.reason)));
    if (mode === "searcherr") return new Response(JSON.stringify({ stop_reason: "end_turn", content: [
      { type: "server_tool_use", id: "s1", name: "web_search", input: { query: "q" } },
      { type: "web_search_tool_result", tool_use_id: "s1", content: { type: "web_search_tool_result_error", error_code: "too_many_requests" } }], usage: { input_tokens: 10, output_tokens: 5 } }));
    if (calls.length === 1) return new Response(JSON.stringify({ stop_reason: "pause_turn", content: [
      { type: "text", text: "調べます。" },
      { type: "server_tool_use", id: "s1", name: "web_search", input: { query: "タイ 日本茶 輸入 規制" } },
      { type: "web_search_tool_result", tool_use_id: "s1", content: [{ type: "web_search_result", url: "https://www.jetro.go.jp/x", title: "JETRO", encrypted_content: "e" }] }],
      usage: { input_tokens: 1000, output_tokens: 50, server_tool_use: { web_search_requests: 1 } } }));
    return new Response(JSON.stringify({ stop_reason: "end_turn", content: [
      { type: "server_tool_use", id: "s2", name: "web_search", input: { query: "Thailand green tea market 2026" } },
      { type: "web_search_tool_result", tool_use_id: "s2", content: [] },
      { type: "web_search_tool_result", tool_use_id: "s3", content: { type: "web_search_tool_result_error", error_code: "max_uses_exceeded" } },
      { type: "text", text: "調べた結果をまとめます。\n\n## 要点（3行）\n- " },
      { type: "text", text: "緑茶飲料の市場は伸びている", citations: mode === "nocite" ? [] : [cite("https://www.jetro.go.jp/x", "JETRO 見本", "市場は伸びて…"), cite("https://example.org/news", "見本ニュース", "TEL: 02-123-4567 担当 a@b.co")] },
      { type: "text", text: "\n- 輸入には食品の登録が要る", citations: mode === "nocite" ? [] : [cite("https://www.jetro.go.jp/x", "JETRO 見本", "登録が…")] },
      { type: "text", text: "\n- 問い合わせは TEL：+66 2 123 4567 か info@example.co.th（消える）。人口は約6,600万人（2024年）" }],
      usage: { input_tokens: 3000, output_tokens: 800, server_tool_use: { web_search_requests: 2 } }, ...(mode === "cut" ? { stop_reason: "max_tokens" } : {}) }));
  }
  return new Response("nf", { status: 404 });
}) as typeof fetch;
const req = (body: unknown, tok = "user-jwt") => new Request("http://x/", { method: "POST", headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
const ok = { mode: "brief", project_id: "pjD1", topic_kind: "業界・商品", country: "タイ", subject: "日本茶（緑茶）", focus: "輸入の手続き" };
const run = async (n: string, body: unknown, tok?: string) => { const r = await handle(req(body, tok), env, fake); const j = await r.json(); console.log(n, "→", r.status, j.error ?? ""); return j; };

const j = await run("1 ふつうに作る（途中で pause_turn → 続き）", { ...ok, max_searches: 50 });
console.log("  Anthropic を呼んだ回数:", calls.length, "／2回目に前の中身を返した:", calls[1]?.messages?.length === 2 && calls[1].messages[1].role === "assistant");
console.log("  道具:", JSON.stringify(calls[0].tools), "（上限", BRIEF_MAX_SEARCHES, "）／モデル:", calls[0].model, "（既定", DEFAULT_MODEL, "）");
console.log("  前置きを捨てた:", j.body.blocks[0].text.startsWith("## 要点"), "／上限まで検索したのはエラーにしない:", JSON.stringify(j.body.search_errors), "／途中で切れた:", j.body.truncated);
console.log("  まとめ:", JSON.stringify(j.body.blocks.map((b: any) => b.text + (b.cites.length ? `[${b.cites}]` : "")).join("")));
console.log("  出典:", j.body.sources.map((s: any) => `${s.n}:${s.url}（${s.cited_text}）`).join(" ／ "));
console.log("  検索語:", JSON.stringify(j.queries), "／検索回数:", j.searches, "／トークン:", j.input_tokens, j.output_tokens, "／状態:", j.status);
console.log("  保存した行に学生の情報の欄が無い:", !Object.keys(saved).some((k) => /student|name|email|phone/i.test(k)), Object.keys(saved).join(","));
calls.length = 0; mode = "nocite"; await run("2 出典の無いまとめは保存しない", ok); mode = "searcherr"; calls.length = 0;
await run("3 検索がすべて失敗", ok); mode = "ok"; calls.length = 0;
staff = false; await run("4 学生（メンバーでない）", ok); staff = true;
await run("5 公開キーだけ", ok, "anon");
used = 60; await run("6 今月の上限（既定60件）", ok); limit = "100"; await run("7 上限を100件に変えた", ok); used = 3; limit = ""; calls.length = 0;
noTable = true; await run("8 v18 を流していない", ok); noTable = false;
await run("9 種類がちがう", { ...ok, topic_kind: "なんでも" });
await run("10 企業なのに対象が空", { ...ok, topic_kind: "企業", subject: "" });
await run("11 国の概況（対象なしで可）", { ...ok, topic_kind: "国の概況", subject: "", focus: "" }); calls.length = 0;
await run("12 参加企業が無い", { ...ok, project_id: "" });
calls.length = 0; mode = "cut"; const jc = await run("14 文の長さの上限で切れた", ok); console.log("  途中で切れた印:", jc.body?.truncated); mode = "ok";
calls.length = 0; modelEnv = "claude-haiku-4-5"; await run("15 Secrets でモデルを戻す", ok); console.log("  使ったモデル:", calls[0]?.model);
calls.length = 0; modelEnv = "gpt-4; drop"; await run("16 形のちがうモデル名は使わない", ok); console.log("  使ったモデル:", calls[0]?.model); modelEnv = "";
console.log("13 出典の番号は出てきた順・同じURLは同じ番号:", JSON.stringify(assembleBrief([{ type: "text", text: "a", citations: [{ url: "https://b" }, { url: "https://a" }] }, { type: "text", text: "b", citations: [{ url: "https://a" }] }]).blocks));

// 時間切れ（120秒の予算を短くして試す）
const mod = await import("../functions/ocr-extract/handler.ts");
calls.length = 0; mode = "slow";
const t0 = Date.now();
const r = await mod.callAnthropic("test", "{}", fake, 2, 10, { timeoutMs: 300, label: "AIへの問い合わせ" }).then(() => "返った（問題）", (e: Error & { status?: number }) => `${e.status} ${e.message}`);
console.log("17 時間切れ →", r, `（${Date.now() - t0}ms で止まった）`);
