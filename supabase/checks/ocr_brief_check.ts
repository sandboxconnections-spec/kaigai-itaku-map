// 概況ブリーフ（mode "brief"）の試験。Anthropic とデータベースは偽物（本物の鍵は使わない）
import { handle, assembleBrief, BRIEF_MAX_SEARCHES, DEFAULT_MODEL } from "../functions/ocr-extract/handler.ts";
let limit = "", modelEnv = "";
const env = { get: (k: string) => ({ SUPABASE_URL: "https://main.example", SUPABASE_ANON_KEY: "anon", ANTHROPIC_API_KEY: "test", BRIEF_MONTHLY_LIMIT: limit, ANTHROPIC_MODEL: modelEnv } as Record<string, string>)[k] || undefined };
let staff = true, used = 3, noTable = false, mode: "ok" | "nocite" | "searcherr" | "slow" | "cut" | "cutempty" = "ok";
const calls: any[] = []; let saved: any = null; const ovq: string[] = [];
let overviews: any[] = [];
const OV = [{ id: "moA", fiscal_year: 2024, level: "企業別の市場動向", country: "タイ", industry: "食品・飲料", market: "日本食市場の成長", body: "バンコクの日本食レストランは増えている。見本商事の担当 a@b.co", field_notes: "スーパーの棚では緑茶飲料が多い" }];
const cite = (url: string, title: string, cited_text: string) => ({ type: "web_search_result_location", url, title, cited_text, encrypted_index: "x" });
const fake = (async (url: string, init?: RequestInit) => {
  const u = String(url);
  if (u.includes("/rpc/can_use_ocr")) return new Response("true");
  if (u.includes("/rpc/is_member")) return new Response(JSON.stringify(staff));
  if (u.includes("/rpc/research_briefs_this_month")) return noTable ? new Response("{}", { status: 404 }) : new Response(JSON.stringify(staff ? used : null));
  if (u.includes("/rest/v1/market_overviews")) { ovq.push(decodeURIComponent(u)); return new Response(JSON.stringify(overviews)); }
  if (u.endsWith("/rest/v1/research_briefs")) { saved = JSON.parse(String(init!.body)); return new Response(JSON.stringify([{ id: "rbTEST", status: "未確認", ...saved }]), { status: 201 }); }
  if (u.includes("anthropic")) {
    const body = JSON.parse(String(init!.body)); calls.push(body);
    // まとめだけを頼まれた回（検索なし）
    if (body.tool_choice?.type === "none") return new Response(JSON.stringify({ stop_reason: "end_turn", content: [
      { type: "text", text: "## 要点（3行）\n- " }, { type: "text", text: "まとめだけの回で書き直した要点", citations: [cite("https://www.jetro.go.jp/x", "JETRO 見本", "書き直し…")] },
      { type: "text", text: "\n## まだ確かめること\n- 現地で価格を確かめる" }], usage: { input_tokens: 5000, output_tokens: 1200 } }));
    if (mode === "cutempty" && calls.length >= 2) return new Response(JSON.stringify({ stop_reason: "max_tokens", content: [
      { type: "text", text: "次にタイの統計を調べます。" },
      { type: "server_tool_use", id: "s9", name: "web_search", input: { query: "Thailand tea import statistics" } },
      { type: "web_search_tool_result", tool_use_id: "s9", content: [] },
      { type: "text", text: "さらに調べます。" },
      { type: "server_tool_use", id: "s10", name: "web_search", input: { query: "途中で切れた検索" } }], usage: { input_tokens: 90000, output_tokens: 6000, server_tool_use: { web_search_requests: 2 } } }));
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
calls.length = 0; mode = "cut"; const jc = await run("14 文の長さの上限で切れた → まとめだけをもう1回", ok);
{ const fin = calls[calls.length - 1];
  console.log("  呼んだ回数:", calls.length, "／最後の回は検索なし:", fin.tool_choice?.type === "none", "／上限:", calls[0].max_tokens, "→", fin.max_tokens);
  console.log("  最後の頼み:", fin.messages[fin.messages.length - 1].role, fin.messages[fin.messages.length - 1].content.slice(0, 20) + "…", "／途中で切れた印:", jc.body?.truncated);
  console.log("  まとめ:", JSON.stringify(jc.body?.blocks.map((b: any) => b.text + (b.cites.length ? `[${b.cites}]` : "")).join(""))); }
calls.length = 0; mode = "cutempty"; const je = await run("14b 検索のあいだの文で上限を使い切り、まとめが無い（12/7 の1回目）", ok);
{ const fin = calls[calls.length - 1]; const prior = fin.messages[fin.messages.length - 2].content;
  console.log("  呼んだ回数:", calls.length, "／返した中身の最後:", prior[prior.length - 1].type, "（結果の無い検索の頼みを外した）／保存:", je.id ?? "なし");
  console.log("  まとめ:", JSON.stringify(je.body?.blocks.map((b: any) => b.text).join("")), "／検索語:", JSON.stringify(je.queries), "／トークン:", je.input_tokens, je.output_tokens); }
mode = "ok";
calls.length = 0; modelEnv = "claude-haiku-4-5"; await run("15 Secrets でモデルを戻す", ok); console.log("  使ったモデル:", calls[0]?.model);
calls.length = 0; modelEnv = "gpt-4; drop"; await run("16 形のちがうモデル名は使わない", ok); console.log("  使ったモデル:", calls[0]?.model); modelEnv = "";
console.log("13 出典の番号は出てきた順・同じURLは同じ番号:", JSON.stringify(assembleBrief([{ type: "text", text: "a", citations: [{ url: "https://b" }, { url: "https://a" }] }, { type: "text", text: "b", citations: [{ url: "https://a" }] }]).blocks));

// 時間切れ（120秒の予算を短くして試す）
const mod = await import("../functions/ocr-extract/handler.ts");
calls.length = 0; mode = "slow";
const t0 = Date.now();
const r = await mod.callAnthropic("test", "{}", fake, 2, 10, { timeoutMs: 300, label: "AIへの問い合わせ" }).then(() => "返った（問題）", (e: Error & { status?: number }) => `${e.status} ${e.message}`);
console.log("17 時間切れ →", r, `（${Date.now() - t0}ms で止まった）`);

// 社内の過去の調査（業界の概況）を先に使う
calls.length = 0; mode = "ok"; overviews = OV; ovq.length = 0;
const fakeDocCite = fake;
const jd = await (async () => {
  const realLen = calls.length;
  const r = await handle(req(ok), env, (async (url: string, init?: RequestInit) => {
    const res = await fakeDocCite(url, init);
    if (String(url).includes("anthropic") && calls.length === realLen + 2) {   // 2回目（まとめ）に社内文書からの引用を足す
      const j = await res.json();
      j.content.push({ type: "text", text: "\n- 日本食レストランは増えている（2024年度の社内調査）", citations: [{ type: "char_location", document_index: 0, document_title: "社内の過去の調査：タイ・日本食市場の成長（2024年度）", cited_text: "バンコクの日本食レストランは増えている。担当 a@b.co", start_char_index: 0, end_char_index: 20 }] });
      return new Response(JSON.stringify(j));
    }
    return res;
  }) as typeof fetch);
  return await r.json();
})();
console.log("18 社内の概況を探した:", ovq[0]?.replace(/^.*market_overviews\?/, ""));
const sent = calls[0].messages[0].content;
console.log("   AIに渡した文書:", Array.isArray(sent) ? sent.filter((c: any) => c.type === "document").map((d: any) => d.title + "／引用可:" + d.citations.enabled).join(" ／ ") : "（なし）");
console.log("   文書に企業名を入れていない（題）:", Array.isArray(sent) && !sent.some((c: any) => c.type === "document" && /見本商事/.test(c.title)));
const internalSrc = jd.body.sources.find((x: any) => x.internal);
console.log("   出典に社内の調査:", JSON.stringify(internalSrc), "／使った概況:", JSON.stringify(jd.body.internal_used));
calls.length = 0; ovq.length = 0; await run("19 社内の概況を使わない（チェックを外した）", { ...ok, use_internal: false }); console.log("   探した回数:", ovq.length, "／文書:", Array.isArray(calls[0].messages[0].content) ? "あり（問題）" : "なし");
overviews = []; calls.length = 0; await run("20 当てはまる概況が無い → Webだけ", ok); console.log("   文書:", Array.isArray(calls[0].messages[0].content) ? "あり（問題）" : "なし");

// 2026-12-08 花田さんの試行から：出典のURLの gsessionid などを外す・同じページは同じ番号
{
  const { cleanUrl } = await import("../functions/ocr-extract/handler.ts");
  console.log("21 gsessionid を外す:", cleanUrl("https://apps.fas.usda.gov/newgainapi/api/Report/DownloadReportByFileName?fileName=Thailand&gsessionid=AbC123"));
  console.log("21b utm と jsessionid を外す・ほかの値は残す:", cleanUrl("https://example.go.th/a;jsessionid=XYZ?id=5&utm_source=x#:~:text=abc"));
  console.log("21c http(s) 以外は捨てる:", JSON.stringify(cleanUrl("javascript:alert(1)")));
  const a = assembleBrief([{ type: "text", text: "## 市場\n- 家電", citations: [{ url: "https://usda.example/r?fileName=T&gsessionid=1" }] }, { type: "text", text: "は伸びた", citations: [{ url: "https://usda.example/r?fileName=T&gsessionid=2" }] }]);
  console.log("21d セッションだけ違う同じページは同じ番号:", JSON.stringify(a.sources.map((s) => [s.n, s.url])), JSON.stringify(a.blocks.map((b) => b.cites)));
}
