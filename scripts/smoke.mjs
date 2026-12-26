// 画面を開く確かめ（デモ版）：cd scripts && npm ci && node smoke.mjs
// app/ を一時フォルダに写し、config.js を空にして（＝デモモード。本番の Supabase には一切つながない）、
// dev-data の見本を data/ に置き、手元のサーバーで開く。
//   ④ 社内ツール（admin と partner の見え方）：上のタブをすべて押す
//   ③ 学生アプリ：見本の学生でログインし、下のタブとアカウントの画面をすべて開く
// 次のどれかが出たら失敗にする：画面の中の例外・コンソールのエラー・手元のファイルの 400 以上
// 外のサイト（フォント・地図の部品など）には出ない。空の返事で代える。
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";

const ROOT = new URL("..", import.meta.url).pathname;
const site = mkdtempSync(join(tmpdir(), "kim-smoke-"));
cpSync(join(ROOT, "app"), site, { recursive: true });
writeFileSync(join(site, "config.js"), "// 確かめ用：空＝デモモード\nwindow.APP_CONFIG = {};\n");
for (const f of readdirSync(join(ROOT, "dev-data"))) cpSync(join(ROOT, "dev-data", f), join(site, "data", f));

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webmanifest": "application/manifest+json", ".ico": "image/x-icon" };
const server = createServer((req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  let file = join(site, p);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!file.startsWith(site) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" });
  res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const BASE = `http://127.0.0.1:${server.address().port}`;

function findChrome() {
  const list = [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
  const hit = list.find((p) => p && existsSync(p));
  if (!hit) throw new Error("Chrome が見つかりません。CHROME_PATH に場所を入れてください");
  return hit;
}

const problems = [];
let opened = 0;
const browser = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"], env: { ...process.env, LANG: "C.UTF-8", LC_ALL: "C.UTF-8" } });

async function newPage(viewport) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  page.here = "";
  await page.route((url) => !url.href.startsWith(BASE), (route) => route.fulfill({ status: 200, body: "" }));
  page.on("pageerror", (e) => problems.push(`${page.here}：画面の中の例外：${e.message}`));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const at = m.location().url || "";
    problems.push(`${page.here}：コンソールのエラー：${m.text()}${at ? `（${at.replace(BASE, "")}）` : ""}`);
  });
  page.on("response", (r) => { if (r.url().startsWith(BASE) && r.status() >= 400) problems.push(`${page.here}：${r.status()} ${r.url().replace(BASE, "")}`); });
  return page;
}
const settle = (page, ms = 700) => page.waitForTimeout(ms);

// 公開のデモ（ログイン不要）：架空の見本だけを置く決まりと、日本エージェンシーの見え方で中身が出るか
{
  const yml = readFileSync(join(ROOT, ".github/workflows/pages.yml"), "utf8");
  const line = yml.match(/run: cp (.+) app\/data\//)?.[1] || "";
  if (line !== "demo-data/*.json dev-data/projects_sample.json dev-data/companies_sample.json dev-data/ec_sample.json") problems.push(`公開のデモ：写すファイルが決まりとちがう（${line}）`);
  const pub = join(site, "pub"); cpSync(join(ROOT, "app"), pub, { recursive: true }); cpSync(join(site, "config.js"), join(pub, "config.js"));
  for (const f of readdirSync(join(ROOT, "demo-data"))) cpSync(join(ROOT, "demo-data", f), join(pub, "data", f));
  for (const f of ["projects_sample.json", "companies_sample.json", "ec_sample.json"]) cpSync(join(ROOT, "dev-data", f), join(pub, "data", f));
  const read = (f) => JSON.parse(readFileSync(join(pub, "data", f), "utf8"));
  const names = [...read("seed.json").cases.map((c) => c.org), ...read("fairs.json").fairs.map((f) => f.name), ...read("importers.json").importers.map((i) => i.name), ...read("projects_sample.json").projects.map((p) => p.client_name), ...read("companies_sample.json").companies.map((c) => c.name)];
  for (const n of names) if (!n.includes("（架空）")) problems.push(`公開のデモ：「（架空）」と書いていない名前がある：${n}`);
  const page = await newPage({ width: 390, height: 844 });
  await page.goto(`${BASE}/pub/index.html?demo=partner`, { waitUntil: "networkidle" });
  for (const [g, t, text] of [["cases", "projects", "サンプル食品株式会社"], ["cases", "map", "サンプル県"], ["cases", "fairs", "バンコク食品見本市"], ["cases", "importers", "Sample Siam Foods"], ["goods", "companies", "米麹みそ"], ["goods", "intel", "メニュー"]]) {
    page.here = `公開のデモ › ${t}`; opened++;
    await page.evaluate((x) => { location.hash = x; }, t); await settle(page, 900);
    const view = page.locator(`#view${t[0].toUpperCase()}${t.slice(1)}`);
    if (!(await view.innerText()).includes(text)) problems.push(`公開のデモ › ${t}：「${text}」が出ない`);
    if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, `demo-${t}.png`), fullPage: true });
  }
  await page.context().close();
}

// ④ 社内ツール：admin と partner の見え方で、見えているタブを全部押す
for (const role of ["admin", "partner"]) {
  const page = await newPage({ width: 1366, height: 900 });
  page.here = `④ ${role}`;
  await page.goto(`${BASE}/index.html?demo=${role}`, { waitUntil: "networkidle" });
  // 最初はホーム。「今日やること」が出る（遅い機械もあるので、秒数を決めずに出るまで待つ。15秒で出なければ失敗）
  page.here = `④ ${role} › ホーム`;
  if (!(await page.locator("#viewHome:not([hidden]) #hTodo").waitFor({ timeout: 15000 }).then(() => true, () => false))) problems.push(`④ ${role}：はじめにホームが開かない`);
  await settle(page);
  opened++;
  // 上のまとまりを順に押し、下に出る画面を全部開く
  const groups = await page.$$eval(".nav [data-group]", (els) => els.filter((e) => !e.hidden).map((e) => e.dataset.group));
  if (groups.length < 3) problems.push(`④ ${role}：メニューのまとまりが ${groups.length} 個しか見えない`);
  const seen = new Set();
  for (const g of groups) {
    page.here = `④ ${role} › ${g}`;
    await page.click(`.nav [data-group="${g}"]`);
    await settle(page);
    const tabs = await page.$$eval(".nav [data-tab]", (els) => els.filter((e) => e.offsetParent !== null).map((e) => e.dataset.tab));
    for (const t of tabs.length ? tabs : []) {
      if (seen.has(t)) continue; seen.add(t);
      page.here = `④ ${role} › ${g} › ${t}`;
      const same = (await page.getAttribute(`.nav [data-tab="${t}"]`, "aria-current")) === "page";
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.click(`.nav [data-tab="${t}"]`);
      await settle(page);
      opened++;
      // 画面を替えたら上から開く（受付表 No.30）・出典と0件の県の注記は国内自治体案件だけ（No.31）
      if (!same && (await page.evaluate(() => window.scrollY)) > 0) problems.push(`④ ${role} › ${t}：上から開かない`);
      const memo = await page.locator(".mapOnly:visible").count();
      if (memo !== (t === "map" ? 2 : 0)) problems.push(`④ ${role} › ${t}：自治体案件の注記が ${memo} 個出ている`);
      // 報告していない学生が0人なら赤い枠にしない（No.32）
      if (t === "students" && (await page.$$eval(".rt.ng", (els) => els.map((e) => e.innerText))).some((x) => /報告していない\s*0人/.test(x))) problems.push("④ 学生：報告していない学生が0人なのに赤い枠");
    }
    if (!tabs.length) opened++;
  }
  // ホームのカードを押すと、その画面が開く
  page.here = `④ ${role} › ホームのカード`;
  await page.click('.nav [data-group="home"]'); await settle(page, 800);
  const hc = page.locator("#homeRoot [data-hgo]").first();
  if (await hc.count()) { const to = await hc.getAttribute("data-hgo"); await hc.click(); await settle(page); if (!(await page.locator(`#view${to === "map" ? "Map" : to === "inbox" ? "Inbox" : to[0].toUpperCase() + to.slice(1)}:not([hidden])`).count())) problems.push(`④ ${role}：ホームのカードから ${to} が開かない`); }
  const goTab = async (g, t) => { await page.click(`.nav [data-group="${g}"]`); await settle(page, 300); const b = page.locator(`.nav [data-tab="${t}"]:visible`); if (await b.count()) await b.first().click(); await settle(page); };
  // EC（admin だけ）：3つの表示と、デモの AI（文言の案・出品項目の下書き）を押す
  if (role === "admin") {
    page.here = "④ admin › EC";
    await goTab("goods", "ec");
    for (const v of ["items", "copy", "fill"]) { page.here = `④ admin › EC › ${v}`; await page.click(`[data-ecv="${v}"]`); await settle(page, 400); opened++; }
    page.here = "④ admin › EC › 5行を保存";
    await page.click('[data-ecv="items"]'); await page.click('#ecItem button[type="submit"]'); await settle(page, 400);
    page.here = "④ admin › EC › 文言の案";
    await page.click('[data-ecv="copy"]'); await page.click('#ecCopyF button[type="submit"]'); await settle(page, 1200);
    await page.click('[data-ec="use"][data-i="0"]'); await settle(page, 400);
    page.here = "④ admin › EC › 記入代行";
    await page.click('[data-ecv="fill"]'); await page.click('[data-ec="draft"]'); await settle(page, 1200);
    const n = await page.locator(".ecFill tbody tr").count();
    if (n !== 13) problems.push(`④ admin › EC：出品項目が ${n} 行（13 のはず）`);
    const ship = await page.locator(".ecFill tbody tr", { has: page.locator('[data-fv="ship_days"]') }).innerText();
    if ((await page.inputValue('[data-fv="ship_days"]')) !== "" || !/空欄/.test(ship)) problems.push("④ admin › EC：発送までの日数を AI が入れている");
    if ((await page.$$eval("#ecPid option", (els) => els.map((e) => e.textContent))).some((t) => t.includes("（）"))) problems.push("④ admin › EC：会社名の無い商品に「（）」が出る");
    await page.click('[data-ecv="items"]');
    await page.uncheck("#ecCM"); await page.click('#ecItem button[type="submit"]'); await settle(page, 400);
    if (!(await page.locator("#ecLeak").count())) problems.push("④ admin › EC：了解が無いのに、ほかの行に書かない注意が出ない");
    await page.check("#ecCM"); await page.click('#ecItem button[type="submit"]'); await settle(page, 400);
    if (await page.locator("#ecLeak").count()) problems.push("④ admin › EC：了解があるのに注意が残る");
    await page.click('[data-ecv="fill"]');
    if (!(await page.locator('[data-ec="csv"]').isDisabled())) problems.push("④ admin › EC：確かめる前なのに書き出せる");
    // 長い画面を分けた所：切り替えを全部押し、1つだけ出ることと、打ちかけの文字が残ることを見る
    page.here = "④ admin › 学生の切り替え";
    await goTab("stu", "students");
    for (const v of ["who", "learn", "notice", "day"]) {
      await page.click(`[data-stview="${v}"]`); await settle(page, 300); opened++;
      const on = await page.$$eval("#stRoot [data-stv]", (els) => els.filter((e) => !e.hidden).map((e) => e.dataset.stv));
      if (on.join() !== v) problems.push(`④ admin › 学生：「${v}」を押したのに ${on.join("・")} が出ている`);
      if (v === "who") await page.fill("#stNo", "KAKIKAKE1");
    }
    if ((await page.inputValue("#stNo")) !== "KAKIKAKE1") problems.push("④ admin › 学生：切り替えると、打ちかけの文字が消える");
  } else {
    await page.click('.nav [data-group="goods"]'); await settle(page, 300);
    if (await page.locator('.nav [data-tab="ec"]:visible').count()) problems.push("④ partner：EC のタブが見えている");
    if (await page.locator('.nav [data-group="admin"]:visible, .nav [data-group="stu"]:visible').count()) problems.push("④ partner：学生・設定のまとまりが見えている");
  }
  // 国内自治体案件：4つの切り替え（追加は admin だけ）。カレンダーの月を押すと一覧に移る
  page.here = `④ ${role} › 国内自治体案件の切り替え`;
  await goTab("cases", "map");
  const mviews = await page.$$eval("[data-mview]", (els) => els.filter((e) => !e.hidden).map((e) => e.dataset.mview));
  if (mviews.join() !== (role === "admin" ? "map,table,cal,add" : "map,table,cal")) problems.push(`④ ${role} › 国内自治体案件：切り替えが ${mviews.join("・")}`);
  for (const v of mviews) { await page.click(`[data-mview="${v}"]`); await settle(page, 300); opened++; }
  await page.click('[data-mview="cal"]'); await page.click('#cal [data-m="1"]'); await settle(page, 300);
  if (!(await page.locator('[data-mv="table"]:not([hidden]) #tbody tr').count())) problems.push(`④ ${role} › 公募カレンダー：月を押しても一覧に出ない`);
  await page.click("#monClear"); await page.click('[data-mview="map"]'); await settle(page, 400);
  if (!(await page.locator("#bubs .bub").count())) problems.push(`④ ${role} › 国内自治体案件：地図に戻すと件数の丸が出ない`);
  // さがす：「/」で開く・種類ごとに出る・押すとその1件が開く
  page.here = `④ ${role} › さがす`;
  const find = async (q) => { if (!(await page.locator("#dFind[open]").count())) { await page.keyboard.press("Escape"); await page.click("#bFind"); } await page.waitForFunction(() => !/読み込み中/.test(document.querySelector("#fdOut").textContent)); await page.fill("#fdQ", q); await settle(page, 500); return page.$$eval("#fdOut section h3", (els) => els.map((e) => e.firstChild.textContent)); };
  await page.locator("body").press("/"); await settle(page, 300);
  if (!(await page.locator("#dFind[open]").count())) problems.push(`④ ${role} › さがす：「/」で開かない`);
  await find("サンプル");
  if (/読み込めなかった/.test(await page.innerText("#fdOut"))) problems.push(`④ ${role} › さがす：読み込めない種類がある`);
  if (!(await find("さんぷる")).includes("参加企業")) problems.push(`④ ${role} › さがす：ひらがなで参加企業が見つからない`);
  if ((await find("学生")).includes("学生") !== (role === "admin")) problems.push(`④ ${role} › さがす：学生の出しかたが違う`);
  if ((await find("ぜったいにないことば")).length) problems.push(`④ ${role} › さがす：無いはずの言葉で何か出る`);
  for (const [q, kind, seen] of [["サンプル", "参加企業", "#dDetail[open], #dProject[open]"], ["サンプル", "関連企業", "#viewCompanies:not([hidden]) #cList article"], ["ヘルスケア産業国際展開", "国内自治体案件", "#viewMap:not([hidden]) #list article"], ["タイ", "海外展示会", "#viewFairs:not([hidden]) #fList article"], ["タイ", "海外インポーター", "#viewImporters:not([hidden]) #iList article"]]) {
    page.here = `④ ${role} › さがす › ${kind}`;
    await find(q);
    const sec = page.locator("#fdOut section", { has: page.locator("h3", { hasText: kind }) }).first();
    if (!(await sec.count())) { problems.push(`${page.here}：「${q}」で見つからない`); continue; }
    await sec.locator("[data-fd]").first().click(); await settle(page, 1200); opened++;
    const n = await page.locator(seen).count();
    if (!n || (kind !== "関連企業" && n !== 1)) problems.push(`${page.here}：押したあと ${n} 件（1件のはず）`);
    await page.keyboard.press("Escape"); await settle(page, 200);
  }
  await page.context().close();
}

// ③ 学生アプリ：見本の学生（ログイン番号 2400001）で入り、タブを全部開く
{
  const page = await newPage({ width: 390, height: 844 });
  page.here = "③ ログイン";
  await page.goto(`${BASE}/student/index.html?demo`, { waitUntil: "networkidle" });
  await settle(page, 1000);
  await page.fill("#lNo", "2400001");
  await page.fill("#lPw", "demo-only-pass");
  await page.press("#lPw", "Enter");
  await settle(page, 1200);
  if (await page.locator("#p1").count()) {
    page.here = "③ はじめのパスワード";
    await page.fill("#p1", "demo-only-pass-2");
    await page.fill("#p2", "demo-only-pass-2");
    await page.press("#p2", "Enter");
    await settle(page, 1200);
  }
  const tabs = await page.$$eval("#tabbar [data-tab]", (els) => els.map((e) => e.dataset.tab));
  if (tabs.length < 5) problems.push(`③：下のタブが ${tabs.length} 個しか見えない（ログインできていない？）`);
  for (const t of tabs) {
    page.here = `③ ${t}`;
    await page.click(`#tabbar [data-tab="${t}"]`);
    await settle(page);
    opened++;
  }
  page.here = "③ アカウント";
  await page.click("#acct");
  await settle(page);
  opened++;
  // 記録の下書き：メモを入れて開き直しても消えない。送ると消える
  const login = async () => {
    await page.goto(`${BASE}/student/index.html?demo`, { waitUntil: "networkidle" }); await settle(page, 800);
    if (await page.locator("#lNo").count()) { await page.fill("#lNo", "2400001"); await page.fill("#lPw", "demo-only-pass"); await page.press("#lPw", "Enter"); await settle(page, 1200); }
    if (await page.locator("#p1").count()) { await page.fill("#p1", "demo-only-pass-2"); await page.fill("#p2", "demo-only-pass-2"); await page.press("#p2", "Enter"); await settle(page, 1200); }
  };
  page.here = "③ ホームの「すぐ記録する」";
  await page.click('#tabbar [data-tab="home"]'); await settle(page, 500);
  await page.click('[data-quick="memo"]'); await settle(page, 500);
  if (!(await page.locator("#rText").count())) problems.push("③：ホームの「メモ」から記録の画面が開かない");
  page.here = "③ 記録の下書き";
  await page.fill("#rText", "見本：スーパーで日本のみそは3種類だけでした。");
  await page.waitForTimeout(1200);
  await login();
  if (!(await page.locator("#draftNote .draftnote").count())) problems.push("③：開き直したとき、ホームに下書きの知らせが出ない");
  await page.click('#tabbar [data-tab="record"]'); await settle(page, 800);
  if ((await page.inputValue("#rText")) !== "見本：スーパーで日本のみそは3種類だけでした。") problems.push("③：開き直したとき、記録の下書きが戻らない");
  await page.click('[data-rc="save"]'); await settle(page, 1500);
  await login();
  if (await page.locator("#draftNote .draftnote").count()) problems.push("③：送ったあとも下書きの知らせが残る");
  opened++;
  await page.context().close();
}

await browser.close();
server.close();
rmSync(site, { recursive: true, force: true });

const unique = [...new Set(problems)];
console.log(`開いた画面：${opened}`);
if (unique.length) {
  console.log(`問題：${unique.length} 件`);
  for (const p of unique) console.log("  - " + p);
  process.exit(1);
}
console.log("問題なし");
