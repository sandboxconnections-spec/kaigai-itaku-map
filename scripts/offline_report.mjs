// 電波が無くても、朝の活動報告を書いて送れるかの確かめ：cd scripts && node offline_report.mjs
// 本物の Supabase にはつながない（にせの返事をする部品に差し替える）。電波の「あり・なし」は、置き場ごと切って作る
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";

const ROOT = new URL("..", import.meta.url).pathname, site = mkdtempSync(join(tmpdir(), "kim-off-"));
cpSync(join(ROOT, "app"), site, { recursive: true });
writeFileSync(join(site, "config.js"), 'window.APP_CONFIG = { supabaseUrl: "https://stub.invalid", supabaseAnonKey: "stub" };\n');
// にせの Supabase：報告は localStorage（stub_rows）に入る。stub_net＝off：つながらない・lost：届いたのに返事だけ返らない
writeFileSync(join(site, "student/_stub.js"), `
const G = (k, d) => JSON.parse(localStorage.getItem(k) || d), rows = () => G('stub_rows', '[]'), net = () => localStorage.getItem('stub_net') || 'on';
const day = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date()), NG = { data: null, error: { message: 'TypeError: Failed to fetch' } };
const ME = { id: 'st1', login_no: '2400001', display_name: '学生A（架空）', nickname: '', return_date: null, timezone: 'Asia/Bangkok' };
const q = (name) => { const c = { eq: {}, ins: null, upd: null, one: false };
  const run = async () => { await new Promise((r) => setTimeout(r, 30)); if (net() === 'off') return NG; if (name === 'students') return { data: c.one ? ME : [ME], error: null }; if (name === 'student_expenses') { const e = G('stub_exp', '[]');
      if (c.ins) { if (e.some((r) => r.id === c.ins.id)) return net() === 'lost' ? NG : { data: null, error: { code: '23505', message: 'duplicate key value' } }; e.unshift({ review_note: '', yen: null, paid_on: null, no_receipt_reason: '', ...c.ins, status: c.ins.amount == null ? '未入力' : '確認待ち' }); localStorage.setItem('stub_exp', JSON.stringify(e)); return net() === 'lost' ? NG : { data: null, error: null }; }
      return net() === 'lost' ? NG : { data: e, error: null }; }
    if (name === 'rpc/student_projects') return { data: [{ project_id: 'pj1', client_name: 'サンプル醸造（架空）', product_name: 'みそ', country: 'タイ', city: 'バンコク' }], error: null };
    if (name === 'rpc/student_tasks') return { data: [{ seq: 1, task_key: 'rp1', project_id: 'pj1', client_name: 'サンプル醸造（架空）', kind: '店頭調査', target: '小売店', topic: '価格を見る', goal: 5, record_count: 0, status: '取り組み中', review_note: '', is_current: true }, { seq: 2, task_key: 'rp2', project_id: 'pj1', client_name: 'サンプル醸造（架空）', kind: 'インタビュー', target: '消費者', topic: '理由を聞く', goal: 5, record_count: 0, status: '未開放', review_note: '', is_current: false }], error: null };
    if (['field_observations', 'research_records', 'student_record_private'].includes(name)) { const e = G('stub_' + name, '[]'), id = (r) => r.record_id || r.id; if (c.ins) { if (e.some((r) => id(r) === id(c.ins))) return net() === 'lost' ? NG : { data: null, error: { code: '23505', message: 'duplicate key value' } }; e.unshift({ status: '未確認', review_note: '', ...c.ins, created_at: new Date().toISOString() }); localStorage.setItem('stub_' + name, JSON.stringify(e)); return net() === 'lost' ? NG : { data: null, error: null }; } return net() === 'lost' ? NG : { data: e, error: null }; }
    if (name !== 'daily_reports') return { data: c.one ? null : [], error: null };
    const l = rows();
    if (c.ins) { const d = c.ins.report_date || day(); if (l.some((r) => r.report_date === d)) return net() === 'lost' ? NG : { data: null, error: { message: 'duplicate key value violates unique constraint' } };
      const r = { id: 'r' + Math.random(), audio_path: '', ...c.ins, report_date: d, created_at: new Date().toISOString() }; l.unshift(r); localStorage.setItem('stub_rows', JSON.stringify(l)); return net() === 'lost' ? NG : { data: r, error: null }; }
    if (net() === 'lost') return NG;
    if (c.upd) { for (const r of l) if (r.id === c.eq.id) Object.assign(r, c.upd); localStorage.setItem('stub_rows', JSON.stringify(l)); return { data: null, error: null }; }
    const f = l.filter((r) => Object.entries(c.eq).every(([k, v]) => r[k] === v)); return { data: c.one ? f[0] || null : f, error: null }; };
  const p = new Proxy({}, { get: (_t, k) => (k === 'then' ? (a, b) => run().then(a, b) : (...x) => { if (k === 'single' || k === 'maybeSingle') c.one = true; if (k === 'eq') c.eq[x[0]] = x[1]; if (k === 'insert') c.ins = x[0]; if (k === 'update') c.upd = x[0]; return p; }) }); return p; };
export const createClient = () => ({ from: q, rpc: (n) => q('rpc/' + n), functions: { invoke: async (fn, o) => { if (net() === 'off') return { data: null, error: { name: 'FunctionsFetchError', message: 'Failed to send a request to the Edge Function' } }; localStorage.setItem('stub_ai', String(+(localStorage.getItem('stub_ai') || 0) + 1)); return localStorage.getItem('stub_read') === 'ng' ? { data: null, error: { name: 'FunctionsHttpError', message: 'Edge Function returned a non-2xx status code' } } : o.body.mode === 'field_survey' ? { data: { product_name: '減塩みそ', brand: '', price: 189, currency: 'THB' }, error: null } : { data: { is_receipt: true, amount: 120, currency: 'THB', date: '', kind: '交通費', what: '電車 081-234-5678' }, error: null }; } }, storage: { from: () => ({ upload: async (path) => { if (net() === 'off') return NG; const u = G('stub_up', '[]'); if (u.includes(path)) return { error: { message: 'The resource already exists' } }; localStorage.setItem('stub_up', JSON.stringify([...u, path])); return { error: null }; }, createSignedUrls: async () => ({ data: [] }) }) },
  auth: { getSession: async () => ({ data: { session: { user: { id: G('crossborder-student-auth', '{}').user?.id || 'u1', email: 'a@example.invalid', user_metadata: {} } } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signOut: async () => ({ error: null }) } });`);
const SJ = join(site, "student/student.js"); writeFileSync(SJ, readFileSync(SJ, "utf8").replace(/import\('https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^']+'\)/, "import('./_stub.js')"));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
let down = false, slow = false;
const server = createServer((req, res) => {
  if (down) { req.socket.destroy(); return; } if (slow) return;   // slow：つながるのに、返事が来ない
  let file = join(site, normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "")); if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!file.startsWith(site) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "cache-control": "no-store" }); res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok)); const BASE = `http://127.0.0.1:${server.address().port}`, URL_S = BASE + "/student/index.html";
const exe = [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium"].find((p) => p && existsSync(p));
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const bad = []; let n = 0; const ok = (name, v, more = "") => { n += 1; console.log(`${v ? "OK" : "NG"} ${name}${v ? "" : "：" + more}`); if (!v) bad.push(name); };
const start = async (token = true) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "ja-JP" }); await ctx.route((u) => !u.href.startsWith(BASE), (r) => r.fulfill({ status: 200, body: "" }));
  if (token) await ctx.addInitScript(() => localStorage.setItem("crossborder-student-auth", JSON.stringify({ user: { id: "u1" } })));
  const p = await ctx.newPage(); p.on("pageerror", (e) => bad.push("画面の中の例外：" + e.message)); return p;
};
const net = async (p, k) => { down = k === "off"; await p.evaluate((v) => localStorage.setItem("stub_net", v), k); };
const back = async (p) => { await net(p, "on"); await p.evaluate(() => window.dispatchEvent(new Event("online"))); };
const rows = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("stub_rows") || "[]"));
const txt = (p, s = "#main") => p.evaluate((q) => (document.querySelector(q)?.innerText || "").replace(/\s+/g, " "), s);
const see = (p, re, s = "#main") => p.waitForFunction(([r, q]) => new RegExp(r).test((document.querySelector(q)?.innerText || "").replace(/\s+/g, " ")), [re.source, s], { timeout: 9000 }).then(() => true).catch(() => false);
const home = async (p) => { await p.goto(URL_S, { waitUntil: "commit" }); return see(p, /本日の活動報告/); };
const write = async (p, t) => { await p.click('#repCard [data-rep="text"]'); await p.fill("#repText", t); };
const shot = (p, name) => (process.env.SHOT_DIR ? p.screenshot({ path: join(process.env.SHOT_DIR, name + ".png"), fullPage: true }) : null);
const kept = async (p) => { for (let i = 0; i < 60; i++) { if (await p.evaluate(async () => !!(await caches.match(new URL("__kept", location.href).href)))) return true; await p.waitForTimeout(150); } return false; };
const day = (d = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date(Date.now() + d * 864e5));

{ // 1. 書いている途中で電波が切れる → 送る → 閉じて開く → 戻る
  const p = await start(); ok("ホームが開く", await home(p), await txt(p)); ok("画面のファイルを控えた", await kept(p)); await p.click("#repCard .offhelp summary"); ok("「電波が無いときは？」に、このスマホの準備が出る", await see(p, /✓ このスマホは、電波が無くてもアプリを開けます/, "#repCard"), await txt(p, "#repCard")); await shot(p, "off-0-help");
  await write(p, "昨日はスーパー2店の店頭調査をしました。"); await net(p, "off"); await p.click('#repCard [data-rep="send"]');
  ok("電波が無いとき：このスマホに残したと出る", await see(p, /まだ届いていません.*このスマホに残しました.*スーパー2店/, "#repCard"), await txt(p, "#repCard")); ok("まだ届いていない", (await rows(p)).length === 0); await shot(p, "off-1-home");
  await p.goto(URL_S, { waitUntil: "commit" }).catch(() => {}); ok("電波が無いまま開き直しても、アプリが開いて報告が残っている", await see(p, /電波が弱いみたいです.*まだ届いていません.*スーパー2店/), await txt(p)); await shot(p, "off-2-reopen");
  await back(p); ok("戻ったら自動で送り、ホームに「送信済み」", await see(p, /本日の活動報告 送信済み/), await txt(p)); const r = await rows(p);
  ok("1件だけ・その日の分なので日付は付けない", r.length === 1 && r[0].body.includes("スーパー2店") && !r[0].written_at, JSON.stringify(r)); await shot(p, "off-3-sent");
  await p.reload(); await see(p, /送信済み/); ok("残りは消えている", !/まだ届いていません/.test(await txt(p)) && (await rows(p)).length === 1); await p.context().close();
}
{ // 2. 電波が無いときに開いて、そこで書く → 次の日に電波が戻る
  const p = await start(); await home(p); await kept(p); await net(p, "off"); await p.goto(URL_S, { waitUntil: "commit" }).catch(() => {});
  ok("電波が無くても、報告の欄が出る", await see(p, /電波が弱いみたいです.*文字で入力する/), await txt(p)); await write(p, "本日は輸入業者への聞き取りです。"); await shot(p, "off-4-write"); await p.click('#repCard [data-rep="send"]');
  ok("残したと出る", await see(p, /このスマホに残しました/, "#repCard"), await txt(p)); const d0 = day();
  await p.clock.setFixedTime(new Date(Date.now() + 864e5)); await p.goto(URL_S, { waitUntil: "commit" }).catch(() => {}); ok("次の日：きのうの報告として残り、本日の欄は空いている", await see(p, /昨日）の報告 まだ届いていません.*本日の活動報告.*文字で入力する/), await txt(p)); await shot(p, "off-5-nextday");
  await back(p); await p.waitForFunction(() => JSON.parse(localStorage.getItem("stub_rows") || "[]").length > 0, null, { timeout: 9000 }).catch(() => {}); const r = await rows(p); ok("書いた日の報告として届く（書いた時刻つき）", r.length === 1 && r[0].report_date === d0 && r[0].written_at?.slice(0, 4) === d0.slice(0, 4), JSON.stringify(r)); await p.context().close();
}
{ // 3. 届いたのに、返事だけが返らなかった
  const p = await start(); await home(p); await write(p, "棚の写真を3枚とりました。"); await net(p, "lost"); await p.click('#repCard [data-rep="send"]'); ok("返事が無いときは、残す", await see(p, /まだ届いていません/, "#repCard"), await txt(p)); ok("（にせのサーバーには届いている）", (await rows(p)).length === 1);
  await back(p); ok("送り直しても2つにならず、送信済みになる", (await see(p, /本日の活動報告 送信済み/)) && (await rows(p)).length === 1, await txt(p)); await p.context().close();
}
{ // 4. 別のスマホで先に送っていた → 足す
  const p = await start(); await home(p); await write(p, "午後は市場に行きます。"); await net(p, "off"); await p.click('#repCard [data-rep="send"]'); await see(p, /このスマホに残しました/, "#repCard");
  await p.evaluate((d) => localStorage.setItem("stub_rows", JSON.stringify([{ id: "x1", report_date: d, body: "午前は店頭調査でした。", audio_path: "", created_at: new Date().toISOString() }])), day()); await back(p);
  ok("もう届いているときは、勝手に上書きしない", await see(p, /もう届いています.*午後は市場/), await txt(p)); await shot(p, "off-6-dup"); await p.click('[data-rep="qadd"]'); await p.waitForTimeout(500);
  const r = await rows(p); ok("「足す」で1つになる", r.length === 1 && /午前は店頭調査でした。\n午後は市場/.test(r[0].body) && !/もう届いています。下の/.test(await txt(p)), JSON.stringify(r)); await p.context().close();
}
{ // 5. 「送信」を押していない書きかけ
  const p = await start(); await home(p); await write(p, "書きかけの文です。"); await p.waitForTimeout(800); await home(p); ok("閉じても、書きかけが戻る", (await p.waitForSelector("#repText", { timeout: 5000 }).then((e) => e.inputValue()).catch(() => "")) === "書きかけの文です。");
  await p.clock.setFixedTime(new Date(Date.now() + 864e5)); await home(p); ok("次の日：勝手に送らず、聞く", await see(p, /まだ「送信」を押していない報告/), await txt(p)); await p.waitForTimeout(600); ok("自動では送っていない", (await rows(p)).length === 0);
  await p.click('[data-rep="qdel"]'); ok("消す前に、もう一度聞く", await see(p, /もう一度押すと削除されます/)); await p.click('[data-rep="qsend"]'); await p.waitForTimeout(700); const r = await rows(p); ok("押したら、書いた日の報告として届く", r.length === 1 && r[0].report_date === day() && !!r[0].written_at, JSON.stringify(r)); await p.context().close();
}
{ // 6. 8日前の分は送らない・録音は送り直しても1つ
  const p = await start(); await home(p); await p.evaluate(async (d) => { const m = await import("./outbox.js"); await m.saveBox("2400001", [{ ...m.makeItem({ day: d, body: "古い報告" }, "st1") }]); }, day(-8)); await home(p);
  ok("7日より前は送れないと出て、コピーできる", (await see(p, /7日より前の報告は送れません.*文をコピー/)) && (await rows(p)).length === 0, await txt(p));
  await p.evaluate(async (d) => { const m = await import("./outbox.js"); const x = m.makeItem({ day: d, body: "録音つき", result: { blob: new Blob(["abc"], { type: "audio/webm" }), mime: "audio/webm", ext: "webm", seconds: 12, textOk: true } }, "st1"); localStorage.setItem("stub_up", JSON.stringify([x.path])); await m.saveBox("2400001", [x]); }, day()); await home(p);
  ok("録音だけ先に届いていても、同じ録音で送れる", await see(p, /本日の活動報告 送信済み/), await txt(p)); const r = await rows(p), u = await p.evaluate(() => JSON.parse(localStorage.getItem("stub_up"))); ok("録音は1つ・報告とつながっている", u.length === 1 && r[0]?.audio_path === u[0] && r[0].audio_seconds === 12, JSON.stringify([u, r])); await p.context().close();
}
{ // 立替のレシート（v53）：電波が無くても撮れる・二重に届かない・読めなくても届く
  const png = { name: "r.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64") };
  const exps = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("stub_exp") || "[]")), open = async (p) => { await p.click('#tabbar [data-tab="home"]').catch(() => {}); await p.click(".expgo"); await p.waitForTimeout(200); }, until = (p, n) => p.waitForFunction((m) => JSON.parse(localStorage.getItem("stub_exp") || "[]").length >= m, n, { timeout: 9000 }).then(() => true).catch(() => false);
  const p = await start(); await home(p); await open(p); await net(p, "off"); await p.setInputFiles("#exPhoto", [png, png]); ok("電波が無いときに撮ったレシートは、スマホに残す", await see(p, /まだ送れていないレシートが2件/), await txt(p)); ok("まだ届いていない", (await exps(p)).length === 0);
  await back(p); await home(p); ok("開き直して電波が戻ると、自動で2件とも届く", (await until(p, 2)) && (await exps(p)).length === 2, JSON.stringify(await exps(p))); const e = await exps(p); ok("金額・種類・写真の場所が入り、電話番号は伏せる", e.every((x) => x.amount === 120 && x.kind === "交通費" && /^st1\/receipts\//.test(x.photo_path) && !/081-234/.test(x.note)), JSON.stringify(e[0])); ok("写真の場所は別々", new Set(e.map((x) => x.photo_path)).size === 2);
  await p.waitForTimeout(500); await open(p); await net(p, "lost"); await p.setInputFiles("#exPhoto", png); ok("届いたのに返事が無いときは、残す", await see(p, /まだ送れていないレシートが1件/), await txt(p)); const ai = await p.evaluate(() => localStorage.getItem("stub_ai"));
  await back(p); await p.waitForTimeout(1200); ok("送り直しても2つにならない・AI をもう一度呼ばない", (await exps(p)).length === 3 && (await p.evaluate(() => localStorage.getItem("stub_ai"))) === ai && !/まだ送れていない/.test(await txt(p)), JSON.stringify([(await exps(p)).length, ai, await txt(p)]));
  await p.evaluate(() => localStorage.setItem("stub_read", "ng")); await p.setInputFiles("#exPhoto", png); ok("読み取りに失敗しても届き、金額だけ聞く", (await see(p, /金額だけ、入力してください/)) && (await exps(p))[0].amount === null, await txt(p)); await shot(p, "off-9-receipt"); await p.context().close();
}
{ // 7. 別の人のログインでは出さない・つながるのに返事が来ない
  const p = await start(false); await p.addInitScript(() => localStorage.setItem("crossborder-student-auth", JSON.stringify({ user: { id: localStorage.getItem("who") || "u1" } }))); await home(p); await kept(p);
  slow = true; await p.evaluate(() => localStorage.setItem("stub_net", "off")); await p.goto(URL_S, { waitUntil: "commit" }).catch(() => {}); ok("返事が来ない電波でも、10秒以内に報告の欄が出る", await see(p, /電波が弱いみたいです.*文字で入力する/), await txt(p)); slow = false;
  await p.evaluate(() => localStorage.setItem("who", "u2")); down = true; await p.goto(URL_S, { waitUntil: "commit" }).catch(() => {}); await see(p, /電波が弱いみたいです/); await p.waitForTimeout(900); ok("別の人のログインには、前の人の報告の欄を出さない", !(await p.$("#repCard")), await txt(p)); down = false; await p.context().close();
}
{ // 調査の記録（受付表 No.61・194）：電波が無くても写真とメモを記録でき、戻ったら自動で1件ずつ届く
  const p = await start(); await home(p); await kept(p); const tab = async (k) => { await p.click(`#tabbar [data-tab="${k}"]`); await p.waitForTimeout(200); }; const got = (t) => p.evaluate((k) => JSON.parse(localStorage.getItem("stub_" + k) || "[]"), t);
  const png = { name: "a.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64") };
  const snap = async (store) => { await p.selectOption("#rTask", "rp1"); await p.setInputFiles("#rPhoto", [png]); await p.fill("#rStore", store); await p.click('[data-rc="save"]'); };
  await tab("record"); if (await p.$('[data-geo="no"]')) await p.click('[data-geo="no"]');
  await snap("Tops 1号店"); ok("写真：読み取った値段を、送る前に見せる", await see(p, /合っていますか/, "#recBox") && (await p.inputValue('#recBox [data-k="price"]')) === "189", await txt(p, "#recBox")); ok("確認するまでは届いていない", !(await got("field_observations")).length);
  await p.fill('#recBox [data-k="price"]', "1890000"); ok("桁がおかしいと注意が出る", await see(p, /桁が違うかもしれません/, "#recBox"), await txt(p, "#recBox")); await p.fill('#recBox [data-k="price"]', "199"); await p.waitForTimeout(150); ok("直すと注意が消える", !/桁が違う/.test(await txt(p, "#recBox")));
  await p.click('[data-rb="ok"]'); ok("送ったと出る", await see(p, /記録しました/, "#toast")); { const r = await got("field_observations"); ok("学生が修正した値段で1件届く。写真の置き場も付く", r.length === 1 && r[0].price === 199 && r[0].plan_item_id === "rp1" && (await got("student_record_private"))[0]?.photo_paths.length === 1, JSON.stringify(r)); }
  await net(p, "off"); await snap("Tops 2号店"); ok("電波が無いとき：このスマホに残したと出る", await see(p, /まだ届いていません.*このスマホに残しました/, "#recBox"), await txt(p, "#recBox")); ok("入力欄は空に戻り、次を記録できる", !(await p.$("#rStore")));
  await p.click("#recBox .rbpre summary"); await p.fill('#recBox [data-k="price"]', "245"); await p.waitForTimeout(700); await p.evaluate(() => document.activeElement.blur());
  await p.goto(URL_S, { waitUntil: "commit" }).catch(() => {}); ok("電波が無いまま開き直しても、記録の欄と、残した写真が出る", await see(p, /電波が弱いみたいです.*現地の写真 まだ届いていません.*どの課題の記録ですか/), await txt(p)); ok("先に入れた値段が残っている", (await p.evaluate(() => document.querySelector('#recBox [data-k="price"]')?.value)) === "245"); await shot(p, "off-rec-1");
  await p.selectOption("#rTask", "rp2"); await p.selectOption("#rAge", "40代"); await p.selectOption("#rSex", "男性"); await p.fill("#rResp", "会社員"); await p.fill("#rText", "「安ければ買う」と話していた。値段が高いから買わない。"); await p.click('[data-rc="save"]'); ok("電波が無いときに開いた画面からも、記録できる", await see(p, /まだ届いていない記録 2件/, "#recBox"), await txt(p, "#recBox"));
  await p.evaluate(() => document.activeElement.blur()); await net(p, "lost"); await p.evaluate(() => window.dispatchEvent(new Event("online"))); await p.waitForTimeout(1200); await back(p); await p.waitForFunction(() => !document.querySelector("#recBoxCard") && document.querySelector("#tabbar"), null, { timeout: 15000 }).catch(() => {});
  { const o = await got("field_observations"), r = await got("research_records"); ok("戻ったら自動で届く。写真2件・聞き取り1件で、二重にならない", o.length === 2 && r.length === 1 && !(await p.$("#recBoxCard")), JSON.stringify([o.length, r.length]) + (await txt(p))); ok("電波が無いあいだに入れた値段・書いた時刻・商品名（あとから読み取り）", o[0].price === 245 && o[0].product_name === "減塩みそ" && !!o[0].captured_at, JSON.stringify(o[0])); ok("年代・性別・仕事が、今までと同じ形で届く", r[0].respondent === "40代男性・会社員", r[0].respondent); }
  // 返事だけが届かない
  await tab("record"); await net(p, "lost"); await p.selectOption("#rTask", "rp2"); await p.fill("#rText", "「毎日使う」と話していた。体に良いから。2人目。"); await p.click('[data-rc="save"]'); await p.waitForTimeout(300); if (!(await p.$("#recBoxCard")) && (await p.inputValue("#rText"))) await p.click('[data-rc="save"]'); await see(p, /まだ届いていません/, "#recBox"); await p.evaluate(() => document.activeElement.blur()); await back(p); await p.waitForFunction(() => !document.querySelector("#recBoxCard"), null, { timeout: 9000 }).catch(() => {});
  ok("届いたのに返事が切れても、1件だけ", (await got("research_records")).length === 2 && !(await p.$("#recBoxCard")), JSON.stringify((await got("research_records")).length)); await p.context().close();
}
await browser.close(); server.closeAllConnections?.(); server.close(); rmSync(site, { recursive: true, force: true });
console.log(bad.length ? "問題：\n- " + bad.join("\n- ") : `${n}項目、問題なし`); process.exit(bad.length ? 1 : 0);
