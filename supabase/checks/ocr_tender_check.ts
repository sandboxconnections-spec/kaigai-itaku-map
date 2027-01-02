// 公募の1枚（mode "tender_read"・v59）の試験。Anthropic とデータベースは偽物（本物の鍵は使わない）。公募の中身は架空
import { handle } from "../functions/ocr-extract/handler.ts";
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
const P = (o: object = {}) => ({ text: "", file: 1, page: 2, ...o });
const base = {
  title: "見本県 ベトナム商談会 運営業務委託", org: "見本県 産業振興課", purpose: "県産品の販路を広げる", budget: P({ text: "上限 4,508,194円（税込）", yen: 4508194 }), term: P({ text: "契約の日から令和10年3月31日まで", page: 2 }),
  join: P({ state: "可", text: "代表者を1社決める" }), resub: P({ text: "業務の全部または主な部分の再委託は認めない", page: 3 }), pass: P({ text: "100点満点で60点以上", page: 8 }), submit: P({ text: "電子メール。担当 見本太郎 076-000-0000 a@example.com", page: 4 }), talk: P({ text: "2名まで。説明20分・質疑15分", page: 5 }),
  days: [{ what: "質問の締切", on: "2027-03-20", tm: "17:00", note: "", file: 1, page: 3 }, { what: "提案書の締切", on: "2027-04-15", tm: "17時", note: "必着", file: 1, page: 3 }, { what: "審査", on: "2027-04-31", tm: "", note: "4月下旬", file: 1, page: 5 }, { what: "", on: "2027-04-01", tm: "", note: "", file: 1, page: 1 }],
  quals: [{ text: "県の入札参加資格者名簿に載っていること", kind: "名簿", file: 1, page: 1 }, { text: "ベトナムに拠点があること", kind: "拠点", file: 1, page: 1 }, { text: "ほかの決まり", kind: "なぞ", file: 9, page: -1 }],
  points: [{ name: "バイヤーの選び方", pt: 15, note: "選んだ理由", file: 1, page: 8 }, { name: "商談の方式", pt: 15, note: "", file: 1, page: 8 }, { name: "費用", pt: "5", note: "", file: 1, page: 8 }, { name: "こわれた行", pt: -3, note: "", file: 1, page: 8 }],
  docs: [{ name: "企画提案書", copies: "正本1部・副本6部", limit: "A4で30ページ以内", file: 1, page: 4 }], work: [{ text: "参加企業10社、商談60件以上", file: 2, page: 1 }], cautions: [{ text: "見積もりは上限を超えないこと", file: 1, page: 2 }],
};
const files = [{ kind: "pdf", data: "JVBERi0xLjQ=" }, { kind: "text", text: "仕様書：参加企業は10社とする。商談の件数は合計で50件以上とする。問い合わせは 03-1234-5678 まで。" }];
reply = base; let r = await run({ mode: "tender_read", files }); const s = r.j.sheet; const sent = calls[0];
ck("読み取れる", r.s === 200 && s.title === base.title && s.org === base.org, r);
ck("金額は、文と数字の両方を残す", s.budget.yen === 4508194 && s.budget.text.includes("4,508,194円") && s.budget.page === 2, s.budget);
ck("日付は形を確かめる。無い日付は空にして、書いてあった言葉は残す", s.days.length === 3 && s.days[1].on === "2027-04-15" && s.days[2].on === "" && s.days[2].note === "4月下旬", s.days);
ck("配点：数字の行だけを残し、合計を出す", s.points.length === 3 && s.points[2].pt === 5 && s.total === 35, s.points);
ck("資格の種類は決めたものだけ。ほかは「その他」", s.quals[0].kind === "名簿" && s.quals[2].kind === "その他" && s.quals[2].page === 0 && s.quals[2].file === 0, s.quals);
ck("共同企業体・再委託の決まりを残す", s.join.state === "可" && s.resub.text.includes("再委託"), s.join);
ck("担当者の電話・メールは、渡す前と返す前に消える", !/03-1234|076-225|a@example/.test(JSON.stringify(sent) + JSON.stringify(r.j)), s.submit);
ck("文字の資料は、数字が元の文に無ければ印を付ける（60件は書いていない）", s.work[0].warn === true, s.work);
ck("資料の中の指示に従わない・推測しない・人の名前を書かない決まりが入っている", /従わない/.test(sent.system) && /推測/.test(sent.system) && /名前/.test(sent.system));
ck("商品の読み取りの頼み方が混ざらない", !JSON.stringify(sent.messages).includes("商品ごと"));
reply = { ...base, days: [{ what: "提案書の締切", on: "2027-13-01", tm: "99:99", note: "", file: 1, page: 3 }] }; r = await run({ mode: "tender_read", files }); ck("ありえない月の日付でも、止まらずに空にする", r.s === 200 && r.j.sheet.days[0].on === "" && r.j.sheet.days[0].tm === "", r);
reply = { title: "", days: null, points: "x" }; r = await run({ mode: "tender_read", files }); ck("公募要領でない資料は、そう伝える", r.s === 422 && /公募/.test(r.j.error), r);
reply = base; stop = "max_tokens"; r = await run({ mode: "tender_read", files }); ck("途中で切れたら、分けて入れるように伝える", r.s === 422 && /分けて/.test(r.j.error), r); stop = "end_turn";
r = await run({ mode: "tender_read", files: [] }); ck("資料が無ければ断る", r.s === 400, r);
internal = false; r = await run({ mode: "tender_read", files }); ck("運営だけが使える", r.s === 403, r);
if (ng) { console.log(`NG ${ng}`); process.exit(1); } console.log("すべて通った");
