// 海外まるごと新聞の下書き（mode "paper"）の試験。Anthropic とデータベースは偽物（本物の鍵は使わない）
import { handle } from "../functions/ocr-extract/handler.ts";
import { checkPaper, normalizePaper, PAPER_SYSTEM, paperAsk, type News } from "../functions/ocr-extract/paper.ts";
const env = { get: (k: string) => ({ SUPABASE_URL: "https://main.example", SUPABASE_ANON_KEY: "anon", ANTHROPIC_API_KEY: "test" } as Record<string, string>)[k] || undefined };
const N = (id: string, o: Partial<News> = {}): News => ({ id, country: "ベトナム", topic: "税・関税", stage: "決まったこと", happened_on: "2026-12-25", title: "付加価値税が8％から10％に戻りました", body: "国の減税が2026年12月31日で終わり、1月1日から10％です。", effect: "店頭の値段が上がることがあります。", source_name: "見本の新聞", source_url: "https://example.com/1", ...o });
const rows = [N("a"), N("b", { country: "タイ", stage: "検討中", title: "表示の決まりを見直す案", body: "健康をうたう食品の表示を見直す案が出ました。", effect: "" })];
const A = { subject: "ベトナムの税が10％に。値段は変わりますか？", intro: "税が変わりました。お手元の値段に関わります。", lead: "1月に見直したいのは、ベトナムで売る会社です。", items: [{ no: 1, mail_title: "税が10％に戻りました", mail_text: "1月1日から10％です。売上は30％下がります。", title: "商品にかかる税が、10％に戻りました", text: "国の減税が終わりました。\n\n1月1日から10％です。全国で5万店が対象です。", check: "現地の販売店に、値段を変えるかを聞く。" }, { no: 2, mail_title: "表示が変わります", mail_text: "健康をうたう食品の表示が変わります。", title: "食品の表示が変わります", text: "表示を直す案が出ました。", check: "今のラベルを見直す。" }, { no: 1, mail_title: "重なり" }, { no: 9, mail_title: "無い番号" }], steps: ["1. 値段を調べる。", "500円の見本を送る。", "聞く。"] };
let role = true, reply: unknown = A, db: News[] = rows, stop = "end_turn"; const calls: any[] = [], urls: string[] = [];
const fake = (async (url: string, init?: RequestInit) => {
  const u = String(url); urls.push(u); if (u.includes("/rpc/can_use_ocr")) return new Response("true"); if (u.includes("/rpc/is_internal")) return new Response(JSON.stringify(role));
  if (u.includes("/news_items")) return new Response(JSON.stringify(db)); if (u.includes("anthropic")) { calls.push(JSON.parse(String(init!.body))); return new Response(JSON.stringify({ stop_reason: stop, content: [{ type: "text", text: JSON.stringify(reply) }] })); }
  return new Response("nf", { status: 404 });
}) as typeof fetch;
const run = async (body: unknown, auth = "Bearer user-jwt") => { const r = await handle(new Request("http://x/", { method: "POST", headers: { Authorization: auth, "Content-Type": "application/json" }, body: JSON.stringify(body) }), env, fake); return { s: r.status, j: await r.json() }; };
let ng = 0; const ck = (n: string, ok: boolean, got: unknown = "") => { if (!ok) ng++; console.log(ok ? "OK" : "NG", n, ok ? "" : JSON.stringify(got)); }; const clean = (s: string) => s.replace(/\S+@\S+/g, "").trim();
const o = normalizePaper(A, rows, { count: 3, auto: true }, clean);
ck("材料に無い数字の文だけを落とし、残りは使う", o.items[0].mail_text === "1月1日から10％です。" && o.items[0].text === "国の減税が終わりました。\n\n1月1日から10％です。", o.items[0]);
ck("落とした数を返す", o.dropped === 3, o.dropped);
ck("検討中のものは、決まったことのように書かせない", o.items[1].title === "（検討中）食品の表示が変わります" && o.items[1].text === "表示を直す案が出ました。", o.items[1]);
ck("同じ材料の2つめ・無い番号は入れない", o.items.length === 2);
ck("国・出典・日付は、データベースのもの", o.items[0].country === "ベトナム" && o.items[0].sources === "見本の新聞（2026年12月25日） https://example.com/1", o.items[0].sources);
ck("次にすること：番号を外し、材料に無い金額の文を落とす", o.steps === "値段を調べる。\n聞く。", o.steps);
ck("文が全部落ちたら、確認済みのニュースの文を使う", normalizePaper({ items: [{ no: 1, mail_text: "999円です。", title: "999円" }] }, rows, { count: 3, auto: true }, clean).items[0].mail_text === rows[0].body);
ck("おまかせは選んだ数まで・自分で選んだときは全部", normalizePaper(A, rows, { count: 1, auto: true }, clean).items.length === 1 && normalizePaper({ items: [A.items[0]] }, rows, { count: 1, auto: false }, clean).skipped === 1);
ck("頼み方：おまかせと自分で選ぶで変わる。影響は見立てとして渡す", /3つ選んで|2つ選んで/.test(paperAsk(rows, 3, true, "2027-03")) && /すべて記事に/.test(paperAsk(rows, 3, false, "")) && /2027年3月号/.test(paperAsk(rows, 3, true, "2027-03")) && /見立て/.test(paperAsk(rows, 3, true, "")));
ck("送る内容を確かめる：数は1〜4・番号の形・20件まで", checkPaper({ count: 9 }).count === 4 && checkPaper({ count: "x" }).count === 3 && checkPaper({ ids: ["a)&x=1", "ok"] }).ids.join() === "ok" && checkPaper({ ids: Array.from({ length: 50 }, (_, i) => `n${i}`) }).ids.length === 20);
const r = await run({ mode: "paper", issue: "2027-03", ids: ["a", "b"], count: 3 });
ck("運営のログインで作れる", r.s === 200 && r.j.items.length === 2 && !!r.j.model, r);
ck("データベースには、確認済みだけを頼む", urls.some((u) => u.includes("/news_items") && u.includes(`status=eq.${encodeURIComponent("確認済み")}`) && u.includes("id=in.(a,b)")));
ck("AI に渡すのはニュースだけ（出典のリンクも渡さない）・指示に従わない決まり", !JSON.stringify(calls[0].messages).includes("example.com") && /従わない/.test(PAPER_SYSTEM) && calls[0].system === PAPER_SYSTEM);
const c0 = calls.length; role = false; ck("運営でない人は 403", (await run({ mode: "paper", ids: ["a"] })).s === 403); role = true; ck("ログインなしは 401", (await run({ mode: "paper", ids: ["a"] }, "Bearer anon")).s === 401);
ck("選んでいないと 400", (await run({ mode: "paper", ids: [] })).s === 400); db = []; ck("確認済みが無いと 400", (await run({ mode: "paper", ids: ["a"] })).s === 400); db = rows; ck("断ったときは AI を呼ばない", calls.length === c0, calls.length);
stop = "max_tokens"; ck("途中で切れたら、使わずに知らせる", (await run({ mode: "paper", ids: ["a"] })).s === 422); stop = "end_turn"; reply = { items: [] }; ck("記事が0なら、下書きを返さない", (await run({ mode: "paper", ids: ["a"] })).s === 502);
console.log(ng ? `NG ${ng}` : "すべてOK"); if (ng) (globalThis as any).process?.exit?.(1);
