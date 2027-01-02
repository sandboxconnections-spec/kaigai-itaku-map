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
const shot = async (page, name) => { if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, `${name}.png`), fullPage: true }); };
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
  // 左のメニュー：広い画面では固定・狭い画面では上に戻る・どちらでも同じ数の画面が並ぶ
  { const n = () => page.$$eval(".nav .tab", (els) => els.length); const wide = await n(); if (!(await page.evaluate(() => document.body.classList.contains("side") && getComputedStyle(document.querySelector(".nav")).position === "fixed"))) problems.push(`④ ${role}：広い画面で左のメニューにならない`);
    await page.setViewportSize({ width: 390, height: 844 }); await settle(page, 300); if ((await page.evaluate(() => document.body.classList.contains("side"))) || (await n()) !== wide) problems.push(`④ ${role}：狭い画面でメニューが上に戻らない`); if ((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) > 1) problems.push(`④ ${role} › ホーム：スマホの幅で横にはみ出す`);
    await page.setViewportSize({ width: 1366, height: 900 }); await settle(page, 300); }
  if (groups.length < 3) problems.push(`④ ${role}：メニューのまとまりが ${groups.length} 個しか見えない`);
  const seen = new Set();
  for (const g of groups) {
    page.here = `④ ${role} › ${g}`;
    await page.click(`.nav [data-group="${g}"]`);
    await settle(page);
    // 広い画面では全部の画面が左に並ぶので、そのまとまりの下にあるものだけを見る
    const tabs = await page.$$eval(".nav [data-tab]", (els, g) => els.filter((e) => { if (e.offsetParent === null) return false; let p = e; while (p && !p.matches(".gtab")) p = p.previousElementSibling; return !p || p.dataset.group === g; }).map((e) => e.dataset.tab), g);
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
  // スマホの幅で、全部の画面が横にはみ出さない
  await page.setViewportSize({ width: 390, height: 844 });
  for (const t of ["home", ...seen]) { page.here = `④ ${role} › スマホ › ${t}`; await page.evaluate((x) => { const b = document.querySelector(x === "home" ? '.nav [data-group="home"]' : `.nav [data-tab="${x}"]`); b.click(); }, t); await settle(page, 500); const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 1) problems.push(`${page.here}：横にはみ出す ${over}px`); }
  // スマホ（2026-12-31）：メニューは全部が画面の下に見える・表はカードになる・押す所は 40px 以上・文字を打つあいだは下のメニューを隠す
  for (const w of [390, 360]) { await page.setViewportSize({ width: w, height: 844 }); await settle(page, 200);
    for (const t of ["home", ...seen]) { page.here = `④ ${role} › スマホ${w} › ${t}`; await page.evaluate((x) => document.querySelector(x === "home" ? '.nav [data-group="home"]' : `.nav [data-tab="${x}"]`).click(), t); await settle(page, 450); opened++;
      const bad = await page.evaluate(() => { const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== "hidden"; }; const out = [];
        for (const e of document.querySelectorAll(".gtab:not([hidden])")) { const r = e.getBoundingClientRect(); if (r.left < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.top < innerHeight - 90) out.push(`メニュー「${e.innerText.trim()}」が画面の下に無い`); }
        for (const e of document.querySelectorAll(".tscroll")) if (vis(e) && !e.matches(".wkwrap") && !e.querySelector(".tiers") && e.scrollWidth > e.clientWidth + 2) out.push(`表が横にはみ出す ${e.scrollWidth}/${e.clientWidth}「${e.innerText.trim().slice(0, 12)}」`);
        for (const e of document.querySelectorAll("button,select,summary")) if (vis(e) && e.getBoundingClientRect().height < 40) out.push(`低い押す所 ${Math.round(e.getBoundingClientRect().height)}px「${(e.innerText || e.getAttribute("aria-label") || e.className).trim().slice(0, 12)}」`);
        // 箱の中だけが横に動く所を残さない（中村さん 12/31。横に送って比べる表とメニューは除く）。一覧の箱は縦にも動かさない
        for (const e of document.querySelectorAll("main *")) { if (!vis(e) || e.closest(".wkwrap,.pviews") || e.querySelector(":scope > .tiers")) continue; const c = getComputedStyle(e); if (/auto|scroll/.test(c.overflowX) && e.scrollWidth > e.clientWidth + 1) out.push(`箱の中が横に動く ${e.tagName}.${e.className} ${e.scrollWidth}/${e.clientWidth}`); }
        for (const e of document.querySelectorAll(".panel .list")) { if (!vis(e)) continue; if (e.scrollHeight > e.clientHeight + 4) out.push("一覧の箱の中が縦に動く"); const w = e.clientWidth; if ([...e.querySelectorAll("*")].some((x) => vis(x) && x.getBoundingClientRect().right > e.getBoundingClientRect().right + 1)) out.push(`一覧の中身が箱（${w}px）より広い`); const n = [...e.children].filter(vis).length; if (n > 10) out.push(`一覧が ${n}件 一度に出ている`); }
        if (document.documentElement.scrollWidth > innerWidth + 1) out.push("横にはみ出す"); return [...new Set(out)].slice(0, 4); });
      for (const b of bad) problems.push(`${page.here}：${b}`); } }
  await page.evaluate(() => document.querySelector('.nav [data-tab="map"]').click()); await settle(page, 600);
  { const cnt = () => page.$$eval("#list > article", (e) => e.filter((x) => x.getClientRects().length).length); const n0 = await cnt(); await page.locator("#list + .phone-more").click(); await settle(page, 200); const n1 = await cnt(); if (n0 !== 10 || n1 !== 30) problems.push(`④ ${role} › スマホ：「さらに見る」で増えない（${n0} → ${n1}）`); await page.fill("#q", "タイ"); await settle(page, 400); if ((await cnt()) > 10) problems.push(`④ ${role} › スマホ：絞り込んだあと10件に戻らない`); await page.fill("#q", ""); await settle(page, 300); }
  await page.evaluate(() => document.querySelector('.nav [data-tab="projects"]').click()); await settle(page, 600);
  await page.locator('#viewProjects input:visible').first().focus(); if (await page.locator('.gtab[data-group="home"]').isVisible()) problems.push(`④ ${role} › スマホ：文字を打つあいだ、下のメニューが残る`); await page.evaluate(() => document.activeElement.blur());
  await page.setViewportSize({ width: 1366, height: 900 }); await settle(page, 300);
  // ホームを担当で絞る（運営だけ）
  page.here = `④ ${role} › ホームの担当`; await page.click('.nav [data-group="home"]'); await settle(page, 800);
  if (role !== "admin") { if (await page.locator("[data-hrole]").count()) problems.push(`④ ${role}：ホームに担当の切り替えが出ている`); }
  else {
    const cnt = async () => +((await page.locator("#hTodo .hcount").textContent({ timeout: 1000 }).catch(() => "0")) || 0); const allN = await cnt(); const seenN = {};
    for (const [k, want, no] of [["lead", /全体統括が使う画面[\s\S]*メンバー[\s\S]*情報を消す/, /参加企業の概要|書類審査/], ["stu", /学生の管理画面（渡航手続き）[\s\S]*書類審査[\s\S]*大学の仕事[\s\S]*JASSOリスト/, /参加企業の概要|締切が近い自治体案件/], ["co", /参加企業の概要[\s\S]*/, /締切が近い自治体案件|学生の管理画面/], ["ec", /EC担当が使う画面/, /参加企業の概要|締切が近い自治体案件/]]) {
      await page.click(`.hrole [data-hrole="${k}"]`); await settle(page, 200); opened++; const t = await page.innerText("#homeRoot"); seenN[k] = await cnt();
      if (!want.test(t) || no.test(t)) problems.push(`④ ホームの担当「${k}」：出る画面がちがう`); if (seenN[k] >= allN) problems.push(`④ ホームの担当「${k}」：絞られていない（${seenN[k]}／${allN}）`);
      if (/2日以上 報告がない学生/.test(await page.evaluate(() => { document.querySelector('.hrole [data-hrole="all"]').click(); return document.querySelector("#homeRoot").innerText; }))) { await page.click(`.hrole [data-hrole="${k}"]`); if (!/2日以上 報告がない学生/.test(await page.innerText("#homeRoot"))) problems.push(`④ ホームの担当「${k}」：学生の安否が消える`); }
      await page.click(`.hrole [data-hrole="${k}"]`); await shot(page, `home-role-${k}`);
      await page.setViewportSize({ width: 390, height: 844 }); await settle(page, 200); if (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) > 1) problems.push(`④ ホームの担当「${k}」：スマホで横にはみ出す`); await shot(page, `home-role-${k}-sp`); await page.setViewportSize({ width: 1366, height: 900 }); await settle(page, 200);
    }
    await page.click('.hrole [data-hrole="stu"]'); await page.locator('[data-hpre="who"]').click(); await settle(page, 800); if ((await page.getAttribute('#stRoot [data-stview="who"]', "aria-pressed")) !== "true") problems.push("④ ホームの学生担当：「学生と担当企業」が開かない");
    await page.click('.nav [data-group="home"]'); await settle(page, 800); if ((await page.getAttribute('[data-hrole="stu"]', "aria-pressed")) !== "true") problems.push("④ ホーム：選んだ担当を覚えていない");
    await page.click('.hrole [data-hrole="co"]'); await page.locator('[data-hpre="unchecked"]').click(); await settle(page, 800); if (await page.locator("#viewProjects[hidden]").count()) problems.push("④ ホームの企業担当：「調査の記録」が開かない");
    for (const [r, pre, re] of [["co", "lead", /申し込みの質問|見込み/], ["lead", "cost", /原価|受注額/]]) { await page.click('.nav [data-group="home"]'); await settle(page, 600); await page.click(`.hrole [data-hrole="${r}"]`); await page.locator(`[data-hpre="${pre}"]`).click(); await settle(page, 800); if (!re.test(await page.innerText("#viewProjects"))) problems.push(`④ ホームの担当「${r}」：「${pre}」の画面が開かない`); }
    await page.click('.nav [data-group="home"]'); await settle(page, 600); await page.click('.hrole [data-hrole="all"]'); await settle(page, 200);
  }
  // 事業のカードと1社ごとの進み（2026-12-31）
  if (role === "admin") { page.here = "④ admin › ホーム › 事業のカード"; await page.click('.nav [data-group="home"]'); await page.locator("#hProg").waitFor({ timeout: 8000 }).catch(() => problems.push(`${page.here}：1社ごとの進みが出ない`));
    if ((await page.locator(".hbz").count()) !== 5) problems.push(`${page.here}：カードが5枚でない`); if ((await page.locator(".hprog li").count()) !== 3) problems.push(`${page.here}：進みが3社でない`);
    if (/サンプル茶舗/.test(await page.innerText(".hprog"))) problems.push(`${page.here}：見込み客だけの会社が出ている`);
    await page.locator(".hbz", { hasText: "自治体・補助金" }).click(); await settle(page, 400); if (await page.locator("#viewMap[hidden]").count()) problems.push(`${page.here}：自治体の仕事が開かない`); }
  // ホームのカードを押すと、その画面が開く
  page.here = `④ ${role} › ホームのカード`;
  await page.click('.nav [data-group="home"]'); await settle(page, 800);
  const hc = page.locator("#homeRoot .hcard[data-hgo]").first();
  if (await hc.count()) { const to = await hc.getAttribute("data-hgo"); await hc.click(); await settle(page); if (!(await page.locator(`#view${to === "map" ? "Map" : to === "inbox" ? "Inbox" : to[0].toUpperCase() + to.slice(1)}:not([hidden])`).count())) problems.push(`④ ${role}：ホームのカードから ${to} が開かない`); }
  const goTab = async (g, t) => { await page.click(`.nav [data-group="${g}"]`); await settle(page, 300); const b = page.locator(`.nav [data-tab="${t}"]:visible`); if (await b.count()) await b.first().click(); await settle(page); };
  // インテリジェンスの契約（v54）：参加企業は無料・参加企業以外は年30万円。有料だけ締結日が要る
  await goTab("intel", "intel"); page.here = `④ ${role} › インテリジェンスの契約`; await page.click('#inRoot [data-inview="contracts"]'); await settle(page, 300);
  { const T = () => page.innerText("#inRoot"); if (!/参加企業（無料）/.test(await T()) || !/年300,000円/.test(await T())) problems.push(`${page.here}：無料と年額が出ない`); if (/月100,000円|月300,000円/.test(await T())) problems.push(`${page.here}：前の月額が出ている`);
    if (role === "admin") { await page.click('#inRoot [data-inedit=""]'); await settle(page, 200); const d = page.locator("#dInCon"); if (await d.locator("#cCo").isVisible() || (await d.locator("#cYen").inputValue()) !== "0") problems.push(`${page.here}：はじめは参加企業（0円）のはず`);
      await d.locator('input[name="cWho"][value="out"]').check(); if ((await d.locator("#cYen").inputValue()) !== "300000" || await d.locator("#cPjCo").isVisible()) problems.push(`${page.here}：参加企業以外にしても30万円にならない`); if ((await d.locator("#cMenu option").count()) !== 1) problems.push(`${page.here}：停止したメニューが選べる`);
      await d.locator("#cCo").fill("試験の会社（架空）"); await d.locator("#cSt").selectOption("契約中"); await d.locator('button[type="submit"]').click(); await settle(page, 200); if (!/締結した日/.test(await d.locator("#cMsg").innerText())) problems.push(`${page.here}：締結日なしで契約中にできる`); if (process.env.SHOT_DIR) await d.screenshot({ path: join(process.env.SHOT_DIR, "intel-contract.png") });
      await d.locator("#cSt").selectOption("準備中"); await d.locator('button[type="submit"]').click(); await settle(page, 300); if (!/試験の会社（架空）/.test(await T())) problems.push(`${page.here}：参加企業以外の契約が作れない`); }
    if (process.env.SHOT_DIR) await page.locator("#inRoot").screenshot({ path: join(process.env.SHOT_DIR, `intel-contracts-${role}.png`) }); }
  // 概況報告：下書き → 紙の見本 → 残っている所 → 書き残しがあれば「確認済み」にしない → 作り直しは2回押す
  await goTab("intel", "intel"); page.here = `④ ${role} › 概況報告`; await page.click('#inRoot [data-inview="report"]'); await settle(page, 300); await page.selectOption("#inPick", "icD1"); await settle(page, 300);
  if (role !== "admin") { if (await page.locator("[data-indraft]").count()) problems.push(`④ ${role} › 概況報告：下書きのボタンが出ている`); }
  else {
    const chk = () => page.innerText("#inChk"); const paper = () => page.frameLocator("#inPrev").locator("main");
    await page.locator("[data-indraft]").first().click(); await page.waitForSelector("#inChk summary", { timeout: 5000 }); await settle(page, 300);
    if (!/まだ書いていない所 \d+つ/.test(await chk()) || !/長さ：約\dページ（契約は2ページ/.test(await chk())) problems.push(`④ 概況報告：残っている所か長さが出ない「${(await chk()).slice(0, 60)}」`);
    if (!/タイの概況/.test(await paper().innerText()) || !/店頭の価格/.test(await paper().innerText())) problems.push("④ 概況報告：紙の見本に概況か値札が出ない");
    if (!/未確認の記録・値札 \d+件は入れていない/.test(await page.innerText("#inMsg"))) problems.push("④ 概況報告：未確認の件数を知らせない");
    { const has = (await page.inputValue("#inRepBody")).includes("バンコク週報"); if (!has) problems.push("④ 概況報告：確認済みの海外ニュースが下書きに入らない"); await page.click("[data-innews]"); await page.waitForSelector("#dNewsPick"); await settle(page, 200); await shot(page, "news-pick"); await page.locator("[data-npuse]").first().click(); await settle(page, 200); if (!/もう入っている|足した/.test(await page.innerText("#npMsg"))) problems.push("④ 概況報告：ニュースを足せない"); await page.click("[data-npclose]"); await settle(page, 200); }
    await page.click("#inChk summary"); await page.locator("[data-injump]").first().click(); const sel = await page.$eval("#inRepBody", (b) => b.value.slice(b.selectionStart, b.selectionEnd)); if (!/^［書く：.*］$/.test(sel)) problems.push(`④ 概況報告：押しても、書く所が選ばれない「${sel}」`);
    if (process.env.SHOT_DIR) await page.locator(".inrep").screenshot({ path: join(process.env.SHOT_DIR, "intel-report.png") });
    await page.selectOption("#inRepSt", "納品済み"); await page.click("[data-inrepsave]"); await settle(page, 300); if ((await page.inputValue("#inRepSt")) !== "下書き" || !/「下書き」のまま/.test(await page.innerText("#inMsg"))) problems.push("④ 概況報告：書き残しがあるのに納品済みになる");
    await page.fill("#inRepBody", (await page.inputValue("#inRepBody")).replace(/［(書く|選ぶ)：[^］]*］/g, "見本")); await settle(page, 900); if (!/書く所は全部うまった/.test(await chk())) problems.push("④ 概況報告：全部書いても、うまったと出ない");
    await page.selectOption("#inRepSt", "確認済み"); await page.click("[data-inrepsave]"); await settle(page, 300); if ((await page.inputValue("#inRepSt")) !== "確認済み") problems.push("④ 概況報告：書き終えても確認済みにできない");
    await page.locator("[data-indraft]").first().click(); await settle(page, 200); if (/［書く：/.test(await page.inputValue("#inRepBody"))) problems.push("④ 概況報告：1回押しただけで、書いた文が消える");
    const [pop] = await Promise.all([page.waitForEvent("popup"), page.click("[data-inprint]")]); await pop.waitForSelector("main h1"); if (!/概況報告/.test(await pop.innerText("main"))) problems.push("④ 概況報告：印刷の画面が空"); await pop.close();
    await page.setViewportSize({ width: 390, height: 844 }); await settle(page, 500); const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (ov > 1) problems.push(`④ 概況報告 › スマホ：横にはみ出す ${ov}px`);
    if (process.env.SHOT_DIR) await page.locator(".inrep").screenshot({ path: join(process.env.SHOT_DIR, "intel-report-sp.png") }); await page.setViewportSize({ width: 1366, height: 900 }); await settle(page, 200);
  }
  // EC（admin だけ）：3つの表示と、デモの AI（文言の案・出品項目の下書き）を押す
  if (role === "admin") {
    page.here = "④ admin › EC";
    await goTab("ec", "ec");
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
    // EC › 資料から入れる（v52）：見本の資料 → 読み取り → もう入っている欄は印なし → 保存 → 送料の目安・アリババの項目
    { page.here = "④ admin › EC › 資料から入れる"; const ng = (m) => problems.push(`${page.here}：${m}`);
      await page.click('[data-ecv="read"]'); await page.click('[data-er="demo"]'); await page.click('[data-er="read"]'); await settle(page, 1300); opened++;
      if ((await page.locator(".erCard").count()) !== 2) ng("見つかった商品が2つでない");
      const on = (i, k) => page.locator(`.erCard[data-i="${i}"] .erItem[data-key="${k}"] .erOn input`).isChecked();
      if (!(await on(0, "size")) || (await on(1, "size")) || (await on(1, "lead_time")) || (await on(1, "wholesale"))) ng("印の付き方が違う（もう入っている欄・元のことばが無いもの・掛け率には付けない）");
      await page.click('.erCard[data-i="0"] [data-er="save"]'); await settle(page, 2600);
      if (!/12項目を入れた/.test(await page.locator(".erDone").innerText().catch(() => ""))) ng("保存の知らせが違う");
      page.here = "④ admin › EC › 送料の目安"; await page.click('.erDone [data-ecv="ship"]'); await settle(page, 400); opened++;
      if (!/1,220円/.test(await page.locator("#esOut .kpis").innerText())) ng("箸置き1個のタイ行きが 1,220円でない");
      await page.selectOption("#esTo", "TW"); if (!/1,160円/.test(await page.locator("#esOut .kpis").innerText())) ng("台湾行きが 1,160円でない");
      page.here = "④ admin › EC › 記入代行（アリババ）"; await page.click('[data-ecv="fill"]'); await page.click('[data-ecch="alibaba"]'); await settle(page, 300); opened++;
      if ((await page.locator(".ecFill tbody tr").count()) !== 18) ng("アリババの出品項目が18行でない"); if ((await page.inputValue('[data-fv="moq"]')) !== "20個から") ng("最低の注文数が入っていない");
      await page.click('[data-ecch="lazada"]'); await page.click('[data-ecv="items"]'); await page.selectOption("#ecPid", "pe1"); await settle(page, 300); }
    // EC › 在庫（v40）：一覧 → まとめて直す → 入荷・出荷 → 棚卸 → 履歴 → 足す
    { page.here = "④ admin › EC › 在庫"; const ng = (m) => problems.push(`${page.here}：${m}`); const Q = (id) => page.locator(`#esList tr[data-id="${id}"] [data-ef="qty"]`); const msg = () => page.locator("#esMsg").innerText();
      await page.click('[data-ecv="stock"]'); await settle(page, 400); opened++; await shot(page, "ec-stock");
      if ((await page.locator(".esT tbody tr").count()) !== 4) ng("在庫の行が4つ出ない");
      await page.fill("#esQ", "カード 赤"); await settle(page, 150); if ((await page.locator(".esT tbody tr").count()) !== 1) ng("さがしても1つにならない"); await page.fill("#esQ", "");
      await page.selectOption("#esShow", "low"); await settle(page, 150); if ((await page.locator(".esT tbody tr").count()) !== 2) ng("少ない・在庫切れが2つ出ない"); await page.selectOption("#esShow", "");
      await Q("es1").fill("-1"); if (!(await page.locator('[data-es="save"]').isDisabled())) ng("マイナスの数でも保存できる");
      await Q("es1").fill("6"); await Q("es2").fill("0"); await settle(page, 150); await shot(page, "ec-stock-edit"); await page.selectOption("#esWhy", "入荷"); await page.click('[data-es="save"]'); await settle(page, 200); if (!/増えた/.test(await msg())) ng("減った商品があるのに「入荷」で保存できる");
      await page.selectOption("#esWhy", "訂正"); await page.click('[data-es="save"]'); await settle(page, 300); if ((await Q("es1").inputValue()) !== "6" || !/保存した/.test(await msg()) || (await page.locator(".esSave").count())) ng("まとめて保存できない");
      await page.locator('#esList tr[data-id="es4"] [data-ef="alert_on"]').uncheck(); await page.click('[data-es="save"]'); await settle(page, 200);
      await page.locator('#esList tr[data-id="es1"] [data-es="hist"]').click(); await settle(page, 300); if (!/訂正/.test(await page.locator("#shB").innerText())) ng("履歴に訂正が残らない"); if (await page.$eval("#shB .tscroll", (x) => x.scrollWidth > x.clientWidth + 1)) ng("履歴の増減・残りが隠れる"); await shot(page, "ec-stock-hist"); await page.click("#dStock [data-dx]");
      await page.click('[data-essub="flow"]'); opened++; await page.click('[data-esk="販売"]'); await page.fill("#esScan", "2000000000015"); await page.press("#esScan", "Enter"); await page.fill("#esScan", "2000000000015"); await page.press("#esScan", "Enter"); if ((await page.locator("[data-cn]").inputValue()) !== "2") ng("バーコードを2回読んでも2個にならない"); await shot(page, "ec-stock-flow");
      await page.fill("[data-cn]", "7"); await page.click('[data-es="flow"]'); await settle(page, 200); if (!/足りない/.test(await msg())) ng("在庫より多く売れる"); await page.fill("[data-cn]", "2"); await page.click('[data-es="flow"]'); await settle(page, 300); if (!/販売を1種類/.test(await msg())) ng("販売を記録できない");
      await page.fill("#esScan", "999"); await page.press("#esScan", "Enter"); if (!/商品が無い/.test(await msg())) ng("知らないバーコードを知らせない");
      await page.click('[data-essub="count"]'); opened++; await page.locator('[data-nid="es1"] [data-cc]').fill("3"); await page.locator('[data-nid="es4"] [data-cc]').fill("12"); await shot(page, "ec-stock-count"); await page.click('[data-es="count"]'); await settle(page, 300); if (!/2種類の棚卸.*1種類/.test(await msg())) ng("棚卸を確定できない");
      await page.click('[data-essub="list"]'); if ((await Q("es1").inputValue()) !== "3") ng("棚卸の数が一覧に出ない");
      await page.locator('.esMiss [data-es="add"]').first().click(); await settle(page, 200); await page.fill("#sfQ", "8"); await page.click('#esF [type="submit"]'); await settle(page, 300); if ((await page.locator(".esT tbody tr").count()) !== 5 || (await page.locator('.esMiss [data-es="add"]').count()) !== 1) ng("在庫に足せない（資料から入れた箸置きだけが残るはず）");
      const vp = page.viewportSize(); await page.setViewportSize({ width: 390, height: 844 }); for (const v of ["list", "flow", "count"]) { await page.click(`[data-essub="${v}"]`); await settle(page, 200); const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 1) ng(`スマホの幅で横にはみ出す（${v}・${over}px）`); if (await page.$$eval("#ecRoot .esT input, #ecRoot .esT button", (els) => els.some((x) => x.getBoundingClientRect().right > innerWidth))) ng(`スマホで欄が画面の外に出る（${v}）`); if (process.env.SHOT_DIR) await page.locator("#ecRoot").screenshot({ path: join(process.env.SHOT_DIR, `ec-stock-sp-${v}.png`) }); } await page.setViewportSize(vp); await page.click('[data-essub="list"]'); }
    // 長い画面を分けた所：切り替えを全部押し、1つだけ出ることと、打ちかけの文字が残ることを見る
    // 調査の型（v36）：最初の確認 → すすめる型 → 確認事項 → 型の計画 → 保存 → 調査の記録
    page.here = "④ admin › 調査の型";
    await goTab("survey", "projects");
    if ((await page.locator(".mkt3 .mktc").count()) !== 3) problems.push("④ admin › 参加企業：調査の型が3つ出ない");
    if (!/調査の目的が未選択/.test(await page.textContent("#viewProjects"))) problems.push("④ admin › 参加企業：型が未定の企業のお知らせが出ない");
    await page.evaluate(() => { document.querySelector(".mkt3").open = true; }); await shot(page, "types");
    const openEd = async () => { await page.locator('[data-plan="pjs2"]').first().click(); await settle(page, 400); };
    await page.click('.pviews [data-pview="steps"]'); await settle(page, 300); await openEd();
    const gate = (k, v) => page.check(`#pjTypeBox input[name="gt_${k}"][value="${v}"]`);
    await gate("product", "no"); await gate("go", "yes"); await gate("fit", "yes");
    if (!/まだ受けられない/.test(await page.innerText("#pjTypeHint")) || (await page.locator("[data-tyuse]").count())) problems.push("④ 調査の型：商品が未定なのに型をすすめている");
    await gate("product", "yes"); await gate("go", "no"); await gate("rule", "no"); await gate("owner", "yes");
    if (!/合う目的：進出するかを決める/.test(await page.innerText("#pjTypeHint"))) problems.push("④ 調査の型：行くか未定なのに見極め型をすすめない");
    await page.click("[data-tytask]"); await settle(page, 300);
    if (!/確認事項に入っている/.test(await page.innerText("#pjTypeHint"))) problems.push("④ 調査の型：確認事項に入らない");
    await page.click("[data-tyuse]"); await shot(page, "type-editor");
    if ((await page.innerText("#pjStdPlan")) !== "「進出するかを決める」の計画を入れる") problems.push("④ 調査の型：計画のボタンが型の名前にならない");
    await page.click("#pjStdPlan"); await settle(page, 400);
    const nPlan = await page.locator("#pjRPlan tr[data-pi]").count(); if (nPlan !== 6) problems.push(`④ 調査の型：見極め型の計画が ${nPlan} 行（6 のはず）`);
    await page.click("#pjSave"); await settle(page, 500);
    await page.locator('[data-recpid="pjs2"]').first().click(); await settle(page, 500); await openEd();
    if ((await page.inputValue("#pjType")) !== "見極め型" || !(await page.isChecked('#pjTypeBox input[name="gt_go"][value="no"]'))) problems.push("④ 調査の型：保存して開きなおすと消えている");
    await page.locator("#dProject .dhead button").click(); await settle(page, 300); await shot(page, "type-records");
    if (!/「進出するかを決める」で要るもの/.test(await page.innerText(".rmeter")) || (await page.locator(".rmeter > .rmgrid .rmi").count()) !== 7 || (await page.locator(".rmrest .rmi").count()) !== 8) problems.push("④ 調査の型：報告書の項目が、型で要る7つと後回し8つに分かれない");
    await page.click('[data-svnew="pjs2"]'); await settle(page, 300); await page.click("[data-qtpl]"); await settle(page, 300);
    if (!/最近1年で/.test(await page.inputValue("#dSurvey .qJa >> nth=0"))) problems.push("④ 調査の型：聞き取り票のひな形が型のものにならない");
    await page.locator("#dSurvey [data-svclose]").first().click(); await settle(page, 200); opened += 4;
    page.here = "④ admin › 海外まるごと新聞";   // 書く → 確認 → 送る。確認するまでコピーできない・文を直すと下書きに戻る・配信停止は理由なしで戻せない
    { await goTab("intel", "news"); await page.waitForSelector("#nwStep"); await settle(page, 300); opened++; await shot(page, "news-draft");
      if (await page.locator('[data-nw="bcc"], [data-nw="body"], [data-nw="sent"]').count()) problems.push(`${page.here}：確認する前に、送るボタンが出ている`);
      if (!(await page.isDisabled('[data-nw="confirm"]'))) problems.push(`${page.here}：確かめの印がないのに、確認済みにできる`);
      await page.check('[data-nwc="0"]'); await page.check('[data-nwc="1"]'); await page.click('[data-nw="confirm"]'); await settle(page, 300); await shot(page, "news-send");
      if (!(await page.locator('[data-nw="bcc"]').count())) problems.push(`${page.here}：確認済みにしても、宛先をコピーできない`);
      await page.fill('[data-nwk="subject"]', "直した件名"); await settle(page, 500); if (await page.locator('[data-nw="bcc"]').count()) problems.push(`${page.here}：直している途中なのに、送るボタンが残っている`);
      await page.click('[data-nw="save"]'); await settle(page, 300); if (await page.locator('[data-nw="bcc"]').count() || !/下書き/.test(await page.innerText("#nwSel"))) problems.push(`${page.here}：文を直しても、下書きに戻らない`);
      await page.click('[data-nw="view"][data-v="to"]'); await settle(page, 200); opened++; await shot(page, "news-to"); const row = page.locator("[data-nwr]").filter({ hasText: "サンプル酒造" }).locator("[data-nwst]");
      if ((await row.inputValue()) !== "未定") problems.push(`${page.here}：はじめから送ることになっている`); await row.selectOption("配信停止"); await settle(page, 200); await row.selectOption("送る"); await settle(page, 200); if ((await row.inputValue()) !== "配信停止") problems.push(`${page.here}：理由なしで、配信停止から戻せる`);
      // AIで作る：新しい号・自分で選ぶ。できた文は下書きで、確認するまで送るボタンは出ない
      await page.click('[data-nw="view"][data-v="issue"]'); await settle(page, 200); await page.click('.nwnew [data-nw="ai"]'); await page.waitForSelector("#dNewsAi"); await settle(page, 300); opened++; await shot(page, "news-ai"); await page.click('#dNewsAi [name="naWay"][value=""]'); await settle(page, 200);
      if (!(await page.isDisabled('[data-na="go"]'))) problems.push(`${page.here}：AIで作る：選ばなくても押せる`); const on = page.locator("[data-naon]"); if (!(await on.count())) problems.push(`${page.here}：AIで作る：使えるニュースが出ない`); else { await on.first().check(); await settle(page, 200); await page.click('[data-na="go"]'); await settle(page, 1000); }
      if (!/AIが下書きを作った（記事1つ）/.test(await page.innerText("#nwMsg")) || !/下書き/.test(await page.innerText("#nwStep")) && await page.locator('[data-nw="bcc"]').count()) problems.push(`${page.here}：AIで作る：下書きにならない（${await page.innerText("#nwMsg")}）`);
      await page.click('[data-nw="view"][data-v="to"]'); await settle(page, 200);
      // まとめて入れる：合う行だけ登録できる・似ている会社は選ぶまで登録しない・配信停止は「送る」にならない
      await page.click('[data-nw="imp"]'); await page.fill("#miText", "会社名\t担当者\tメール\nサンプル醸造（架空）\t見本 三郎\tsaburo@example.com\nサンプル酒造 本店\t別人\tb@example.com\nサンプル食品株式会社（架空）\t\t"); await settle(page, 400); opened++; await shot(page, "news-import");
      if (!/登録する 1件/.test(await page.innerText("#miOut")) || !/企業を選ぶ 1件/.test(await page.innerText("#miOut"))) problems.push(`${page.here}：まとめて入れる：件数が合わない`);
      await page.selectOption("[data-mipick]", { label: "サンプル酒造（架空）" }); await settle(page, 200); await page.check("#miSend"); await page.click('[data-mi="save"]'); await settle(page, 400);
      if (!/2件のメールを登録した。1社を「送る」/.test(await page.innerText("#nwMsg"))) problems.push(`${page.here}：まとめて入れる：登録の結果がちがう（${await page.innerText("#nwMsg")}）`); if ((await row.inputValue()) !== "配信停止") problems.push(`${page.here}：まとめて入れたら、配信停止が外れた`);
      await page.click('[data-nw="view"][data-v="from"]'); await settle(page, 200); opened++; await goTab("survey", "students"); await settle(page, 600); }
    page.here = "④ admin › 海外ニュース";   // 貼って入れる → 確認 → 概況報告・報告書で使う。確認するまで使えない
    { await goTab("intel", "world"); await page.waitForSelector("#wnText", { state: "attached" }); await settle(page, 200); opened++; await page.click(".wnin summary"); await page.fill("#wnText", "国：タイ\n分野：規制・認証\n日付：2026-12-28\n状態：検討中\n見出し：見本の表示の決まり\n要点：見本の要点。\n影響：見本の影響。\n出典：見本の役所 https://example.com/label\n国：インド\n見出し：日付がない"); await settle(page, 400); await shot(page, "world-in");
      if (!/入れる 1件/.test(await page.innerText("#wnPrev")) || !/直さないと入らない 1件/.test(await page.innerText("#wnPrev"))) problems.push(`${page.here}：貼った文の件数が合わない`);
      await page.click('[data-wn="import"]'); await settle(page, 300); const c = page.locator(".wncard").filter({ hasText: "見本の表示の決まり" }); if (!/未確認/.test(await c.innerText())) problems.push(`${page.here}：入れたニュースが未確認になっていない`);
      await c.locator('[data-wn="ok"]').click(); await settle(page, 200); await page.click('[data-wn="status"][data-v="確認済み"]'); await settle(page, 200); opened++; await shot(page, "world-ok"); if (!(await c.count())) problems.push(`${page.here}：確認済みに入らない`);
      await page.fill("#wnQ", "見本の表示"); await page.press("#wnQ", "Enter"); await settle(page, 200); if (await page.locator(".wncard").count() !== 1) problems.push(`${page.here}：言葉で探せない`);
      await c.locator('[data-wn="edit"]').click(); await page.fill('[data-wnk="effect"]', "直した"); await page.click(".wnform [type=submit]"); await settle(page, 200); if (!/「未確認」に戻った/.test(await page.innerText("#wnMsg"))) problems.push(`${page.here}：文を直しても、未確認に戻らない`);
      await goTab("survey", "students"); await settle(page, 600); }
    page.here = "④ admin › 学生の切り替え";
    await goTab("survey", "students");
    // 自動のお知らせ（v43）：はじめはオフ。2回押すまでオンにならない → 時刻を変える → オフに戻す
    { const c = page.locator("#rmCard"); const say = (t) => problems.push(`④ ${role} › 自動のお知らせ：${t}`); if (!(await c.count())) say("欄が出ない"); else {
      if (!/オフ/.test(await c.locator("h3").innerText()) || !/通知の設定がまだの学生 1人/.test(await c.innerText())) say("はじめの状態が違う");
      await c.locator('[data-rm="on"]').click(); await settle(page, 200); if (!/オフ/.test(await c.locator("h3").innerText()) || !/もう一度押すと、1人/.test(await c.innerText())) say("1回押しただけでオンになる・確かめが出ない");
      if (process.env.SHOT_DIR) await c.screenshot({ path: join(process.env.SHOT_DIR, "remind-ask.png") });
      await c.locator('[data-rm="on"]').click(); await settle(page, 200); if (!/オン/.test(await c.locator("h3").innerText())) say("オンにならない"); await c.locator("#rmHour").selectOption("20"); await settle(page, 200); if ((await c.locator("#rmHour").inputValue()) !== "20" || !/オン/.test(await c.locator("h3").innerText())) say("時刻が変わらない");
      const vp = page.viewportSize(); await page.setViewportSize({ width: 390, height: 844 }); await settle(page, 200); if (process.env.SHOT_DIR) await c.screenshot({ path: join(process.env.SHOT_DIR, "remind-sp.png") }); await page.setViewportSize(vp);
      await c.locator('[data-rm="off"]').click(); await settle(page, 200); if (!/オフ/.test(await c.locator("h3").innerText())) say("オフに戻らない"); } }
    // 1か月の要約（面談の準備）：週の表から開き、学生・期間を替え、貼る文を作る
    { const h = page.here; page.here = "④ admin › 学生 › 1か月の要約"; await settle(page, 300); await page.locator("[data-msid]").first().click(); await page.waitForSelector(".mntiles", { timeout: 5000 });
      const tx = await page.innerText("#stRep"); for (const w of ["報告した日", "報告がない日", "聞くこと", "面談の進め方", "報告の抜き出し"]) if (!tx.includes(w)) problems.push(`${page.here}：「${w}」が出ない`);
      if (process.env.SHOT_DIR) await page.locator("#stRep").screenshot({ path: join(process.env.SHOT_DIR, "month-summary.png") });
      // 面談の記録：前の約束が「聞くこと」に出る → 型を貼る → 書きかけが消えない → 残す → 約束を済みにする
      { const say = (x) => problems.push(`${page.here} › 面談の記録：${x}`); const box = page.locator("#mtBox"); const shotM = async (n) => { if (process.env.SHOT_DIR) await page.locator("#mtBox").screenshot({ path: join(process.env.SHOT_DIR, n + ".png") }); };
        if (!/前の約束/.test(await page.innerText(".mnask"))) say("前の約束が「聞くこと」に出ない"); await shotM("meeting");
        await box.locator('[data-mt="open"]').click(); await settle(page, 150); await box.locator('[data-mta="0"]').fill("書きかけの文"); await box.locator('[data-mt="row"]').click(); await settle(page, 150);
        if ((await box.locator('[data-mta="0"]').inputValue()) !== "書きかけの文" || (await box.locator("[data-mtr]").count()) !== 2) say("約束を足すと、書きかけが消える"); await shotM("meeting-form");
        await box.locator(".mtfm summary").click(); await box.locator("#mtFormText").fill("見本の見出し1：見本の問い\n見本の見出し2"); await box.locator('[data-mt="form"]').click(); await settle(page, 200); if ((await box.locator("[data-mta]").count()) !== 2 || !/見本の見出し1/.test(await page.innerText(".mnflow"))) say("貼った型が欄に出ない");
        await box.locator('[data-mt="save"]').click(); await settle(page, 150); if (!/1つは入れる/.test(await box.locator("#mtMsg").innerText())) say("何も書かずに残せる");
        await box.locator('[data-mta="1"]').fill("店を3つ回った"); await box.locator('[data-mtr="0"] input[type=text]').fill("次は2店を回る"); await page.setViewportSize({ width: 390, height: 844 }); await settle(page, 200); await shotM("meeting-form-sp"); const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (ov > 1) say(`スマホで横にはみ出す ${ov}px`); await page.setViewportSize({ width: 1280, height: 900 });
        await box.locator('[data-mt="save"]').click(); await settle(page, 250); if (await box.locator("#mtForm").count() || !/店を3つ回った/.test(await box.innerText()) || (await box.locator(".mtodo li").count()) !== 2) say("残した面談が出ない");
        await box.locator("[data-mtdone]").first().click(); await settle(page, 250); if ((await box.locator(".mtodo li").count()) !== 1) say("「できた」を押しても約束が残る"); await shotM("meeting-after"); }
      await page.click('[data-mnb="1"]'); await settle(page, 300); if (await page.locator('[data-mnb="-1"]').isDisabled()) problems.push(`${page.here}：前の30日へ移れない`); await page.click('[data-mnb="-1"]'); await settle(page, 200);
      await page.selectOption("#mnSid", "stD2"); await settle(page, 300); if (!/学生B/.test(await page.innerText(".mnhead")) || !/報告がない。何があったか/.test(await page.innerText(".mnask"))) problems.push(`${page.here}：学生Bの、続けて報告がない日が「聞くこと」に出ない`);
      const vp = page.viewportSize(); await page.setViewportSize({ width: 390, height: 844 }); await settle(page, 300); const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 1) problems.push(`${page.here}：スマホで横にはみ出す ${over}px`); if (process.env.SHOT_DIR) await page.locator("#stRep").screenshot({ path: join(process.env.SHOT_DIR, "month-summary-sp.png") }); await page.setViewportSize(vp);
      await page.click('[data-repmode="week"]'); await settle(page, 300); opened += 2; page.here = h; }
    // 毎朝の活動報告：週の表（縦に学生・横に曜日）
    { page.here = "④ admin › 学生 › 週の表"; await settle(page, 300);
      if ((await page.locator(".wktable thead th").count()) !== 8) problems.push(`${page.here}：7日分の列が出ない`); if ((await page.locator(".wktable tbody tr").count()) < 2) problems.push(`${page.here}：学生の行が足りない`);
      await shot(page, "report-week"); await page.click('[data-wk="-7"]'); await settle(page, 300); if (!(await page.locator("[data-wcell]").count())) problems.push(`${page.here}：前の週の報告が出ない`);
      await page.locator("[data-wcell]").first().click(); await settle(page, 200); if (!(await page.locator("#dRep[open] .repfull").count())) problems.push(`${page.here}：マスを押しても全文が開かない`); await shot(page, "report-day");
      await page.click("#dRep [data-rgo]"); await settle(page, 150); await page.click("#dRep [data-rx]"); await page.click('[data-wk="0"]'); await settle(page, 200); if (!(await page.locator('[data-wk="7"][disabled]').count())) problems.push(`${page.here}：今週に戻らない`);
      const vp = page.viewportSize(); await page.setViewportSize({ width: 390, height: 844 }); await settle(page, 300); const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 1) problems.push(`${page.here}：スマホの幅で画面が横にはみ出す ${over}px`); await page.click('[data-repmode="week"]'); await settle(page, 300); const seen = await page.evaluate(() => { const b = document.querySelector(".wkwrap").getBoundingClientRect(), t = document.querySelector(".wktable thead th.now").getBoundingClientRect(); return t.left < b.right && t.right <= b.right + 60; }); if (!seen) problems.push(`${page.here}：スマホで今日の列まで動かない`); await page.locator("#stRep .wknav").scrollIntoViewIfNeeded(); if (process.env.SHOT_DIR) await page.locator("#stRep").screenshot({ path: join(process.env.SHOT_DIR, "report-week-sp.png") }); await page.setViewportSize(vp);
      await page.locator("[data-wsid]").first().click(); await settle(page, 200); if (!(await page.locator("#repSid").count())) problems.push(`${page.here}：「一覧で読む」で一覧に替わらない`); await page.selectOption("#repSid", ""); await settle(page, 200); if (!(await page.evaluate(() => [...document.querySelectorAll("[data-repid]")].some((x) => /あとから届いた（\d+\/\d+ \d+:\d+ 日本時間）/.test(x.innerText))))) problems.push(`${page.here}：電波が無い所で書いた報告に「あとから届いた」が出ない`); if (process.env.SHOT_DIR) await page.locator("[data-repid]", { hasText: "あとから届いた" }).first().screenshot({ path: `${process.env.SHOT_DIR}/late.png` }).catch(() => {}); await page.click('[data-repmode="week"]'); await settle(page, 200); opened += 3; page.here = "④ admin › 学生の切り替え"; }
    // 立替経費（v53）：確かめる → 支払い済み → まとめ
    page.here = "④ admin › 学生 › 立替経費"; await page.click('[data-stview="exp"]'); await settle(page, 400); opened += 3;
    { const st = async () => (await page.locator("#exSec [role=status]").allInnerTexts()).join(""); const sum = async () => page.$$eval(".extot b", (b) => b.map((x) => +x.textContent.replace(/[^0-9]/g, "")));
      if (!/確認待ち（2件）/.test(await page.innerText("#exSec"))) problems.push(`${page.here}：確認待ちが2件出ない`);
      await page.click('[data-exok="SBC"]'); await settle(page, 200); if (!/SBCが持つ/.test(await st())) problems.push(`${page.here}：「SBCが持つ」にならない`);
      await page.click('[data-exact="ask"]'); await page.click("[data-exback] .primary"); if (!(await page.locator("[data-exback]").count())) problems.push(`${page.here}：理由なしで再提出を頼めてしまう`); await page.click('[data-exact="noask"]');
      const pays = await page.locator("[data-expay]").count(); await page.click("[data-expay]"); await settle(page, 100); if ((await page.locator("[data-expay]").count()) !== pays) problems.push(`${page.here}：1回押しただけで支払い済みになる`); await page.click("[data-expay]"); await settle(page, 200); if ((await page.locator("[data-expay]").count()) !== pays - 1) problems.push(`${page.here}：支払い済みにならない`);
      await page.click('[data-extab="sum"]'); await settle(page, 200); const [all, paid, due, wait] = await sum(); if (!all || all !== paid + due + wait) problems.push(`${page.here}：まとめの合計が合わない（${all} と ${paid}＋${due}＋${wait}）`);
      for (const b of ["student", "project", "kind", "month"]) { await page.click(`[data-exby="${b}"]`); const t = await page.$$eval(".exg .t b", (x) => x.reduce((a, y) => a + +y.textContent.replace(/[^0-9]/g, ""), 0)); if (t !== all) problems.push(`${page.here}：「${b}」で分けた合計が合わない`); }
      await page.click("[data-exopen]"); await settle(page, 100); await shot(page, "expense-sum"); const vp = page.viewportSize(); await page.setViewportSize({ width: 390, height: 844 });
      for (const tb of ["check", "sum", "rate"]) { await page.click(`[data-extab="${tb}"]`); await settle(page, 200); const o = await page.evaluate(() => { const r = document.querySelector("#exSec").getBoundingClientRect(); return [document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll("#exSec *")].map((x) => Math.round(x.getBoundingClientRect().right - r.right))].reduce((a, b) => Math.max(a, b), 0); }); if (o > 1) problems.push(`${page.here}：スマホで「${tb}」が ${o}px はみ出す`); await shot(page, `expense-${tb}-sp`); }
      await page.setViewportSize(vp); await settle(page, 200); }
    page.here = "④ admin › 学生の切り替え";
    for (const v of ["who", "learn", "exp", "notice", "day"]) {
      await page.click(`[data-stview="${v}"]`); await settle(page, 300); opened++;
      const on = await page.$$eval("#stRoot [data-stv]", (els) => els.filter((e) => !e.hidden).map((e) => e.dataset.stv));
      if (on.join() !== v) problems.push(`④ admin › 学生：「${v}」を押したのに ${on.join("・")} が出ている`);
      if (v === "who") await page.fill("#stNo", "KAKIKAKE1");
    }
    if ((await page.inputValue("#stNo")) !== "KAKIKAKE1") problems.push("④ admin › 学生：切り替えると、打ちかけの文字が消える");
  } else {
    if (await page.locator('.nav [data-tab="ec"]:visible, .nav [data-group="ec"]:visible').count()) problems.push("④ partner：EC が見えている");
    if (await page.locator('.nav [data-tab="students"]:visible, .nav [data-tab="members"]:visible, .nav [data-tab="inbox"]:visible, .nav [data-tab="news"]:visible, .nav [data-tab="world"]:visible').count()) problems.push("④ partner：学生・メンバー・新着候補が見えている");
    await page.click('.nav [data-group="home"]'); await page.locator("#hProg").waitFor({ timeout: 8000 }).catch(() => problems.push("④ partner：1社ごとの進みが出ない")); if (/EC/.test(await page.innerText(".hbiz"))) problems.push("④ partner：ホームに EC のカードが出ている");
  }
  // 月1回の共有・納品前の確認（v38）
  page.here = `④ ${role} › 月1回の共有`;
  await goTab("survey", "projects"); await settle(page, 600);
  await page.click('.pviews [data-pview="month"]'); await settle(page, 400);
  { const cards = page.locator(".moncard"); const n = await cards.count();
    if (n !== 3) problems.push(`④ ${role} › 月1回の共有：調査中の企業が ${n} 件`);
    if (await page.locator("#pjNudge").isVisible()) problems.push(`④ ${role} › 月1回の共有：会議の画面に「今日の確認」が出ている`);
    if (/万円|学生[AB]/.test(await page.innerText("#pjList"))) problems.push(`④ ${role} › 月1回の共有：金額か学生の名前が出ている`);
    if (process.env.SHOT_DIR) await page.locator("#pjList").screenshot({ path: join(process.env.SHOT_DIR, `month-${role}.png`) });
    const c = page.locator('[data-monpid="pjs2"]');
    await c.locator('[data-mnote="issues"]').fill("棚に置く場所が無い"); await c.locator('[data-ask="title"]').fill("日本食の店でも3店に聞く"); await c.locator("[data-askadd]").click(); await settle(page, 600);
    if (!/日本食の店でも3店に聞く/.test(await c.locator(".moncols").first().innerText())) problems.push(`④ ${role} › 月1回の共有：頼むことが確認事項に出ない`);
    if (await c.locator('[data-mnote="issues"]').inputValue() !== "棚に置く場所が無い") problems.push(`④ ${role} › 月1回の共有：書きかけの課題が消えた`);
    await c.locator('[data-mnote="decided"]').fill("連絡は test@example.com"); await c.locator("h3").click(); await settle(page, 300);
    if (!/保存していない/.test(await c.locator("[data-monmsg]").innerText())) problems.push(`④ ${role} › 月1回の共有：連絡先を入れても止まらない`);
    await c.locator('[data-mnote="decided"]').fill("小さい容量でも聞く"); await c.locator("h3").click(); await settle(page, 300);
    await page.click('[data-mon="-1"]'); await settle(page, 300);
    if (await page.locator('[data-monpid="pjs2"] [data-mnote="issues"]').inputValue() !== "") problems.push(`④ ${role} › 月1回の共有：前の月に今月のメモが出ている`);
    await page.click('[data-mon="1"]'); await settle(page, 300);
    if (await page.locator('[data-monpid="pjs2"] [data-mnote="decided"]').inputValue() !== "小さい容量でも聞く") problems.push(`④ ${role} › 月1回の共有：書いたメモが残っていない`);
    if (!(await page.locator('[data-mon="1"]').isDisabled())) problems.push(`④ ${role} › 月1回の共有：先の月に進める`); }
  opened++;
  page.here = `④ ${role} › 納品前の確認`;
  { await page.click('[data-monpid="pjs1"] [data-dlv]'); await settle(page, 300);
    const d = page.locator("#dDelivery"); const own = await d.locator('[name="dlv"]').count(); const dis = await d.locator("input:disabled").count();
    if (own !== 5 || dis !== 5) problems.push(`④ ${role} › 納品前の確認：自分の欄 ${own}・相手の欄 ${dis}`);
    if (process.env.SHOT_DIR) await d.screenshot({ path: join(process.env.SHOT_DIR, `delivery-${role}.png`) });
    if (role === "partner") for (const x of await d.locator('[name="dlv"]').all()) await x.check(); else await d.locator('[name="dlv"]').first().uncheck();
    await d.locator("[data-dlsave]").click(); await settle(page, 500);
    const msg = await d.locator("#dlvMsg").innerText();
    if (role === "partner" ? !/そろった/.test(msg) : !/まだ：SandBoxConnections・日本エージェンシー/.test(msg)) problems.push(`④ ${role} › 納品前の確認：保存のあとの文が「${msg}」`);
    await d.locator("[data-dlx]").click();
    if (role === "admin") { // そろっていないのに「納品完了」にすると、1回止まる
      await page.click('[data-monpid="pjs1"] [data-open]'); await settle(page, 500); await page.click("#dDetail [data-dedit]"); await settle(page, 500);
      await page.selectOption("#pjStage", "納品完了"); await page.click('#pjSave'); await settle(page, 400);
      if (!/まだそろっていない/.test(await page.innerText("#pjMsg"))) problems.push("④ admin：確認がそろっていないのに、納品完了で止まらない");
      await page.selectOption("#pjStage", "STEP5"); await page.click('#pjSave'); await settle(page, 600);
      if (await page.locator("#dProject[open]").count()) problems.push("④ admin：STEP5 に戻しても保存できない");
    } }
  opened++;
  // 成果（KGI・KPI・v39）：目標を決める → 自動で数える → 見立て → 月1回の共有に1行
  page.here = `④ ${role} › 成果`;
  // 続けて確認する（v40）：1件ずつ全文・課題のおすすめ・差し戻しは理由が要る
  { const h = page.here; page.here = `${h} 次にやること`; await page.click('.pviews [data-pview="steps"]'); await settle(page, 300);
    // 長い企業名・商品名でも、となりの列に重ならない（本番で見つけた・2026-12-28）
    const hit = await page.evaluate(() => { const th = document.querySelector(".colist tr[data-open] th"); const b = th.querySelector(".conm"), m = th.querySelector("small"); const o = [b.textContent, m.textContent]; b.textContent = "とても長い名前の技術協力事業（見本工業 等、要確認）".repeat(2); m.textContent = "2026年度・タイ・".concat("とても長い商品名の説明".repeat(5)); const r = th.getBoundingClientRect().right; const out = [b, m].some((x) => { const g = document.createRange(); g.selectNodeContents(x); return g.getBoundingClientRect().right > r + 1; }); b.textContent = o[0]; m.textContent = o[1]; return out; });
    if (hit) problems.push(`④ ${role} › 参加企業：長い企業名が、となりの列に重なる`);
    const dlg = () => page.evaluate(() => [...document.querySelectorAll("dialog[open]")].map((d) => d.id).join());
    const shut = async () => { await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close())); await settle(page, 150); };
    const more = page.locator(".colist .nxmore"); if (!(await more.count())) problems.push(`④ ${role} › 次にやること：「ほか」が出ない`);
    for (let k = 0; k < await more.count(); k++) { await more.nth(k).locator("summary").click(); if (await dlg()) { problems.push(`④ ${role} › 次にやること：「ほか」を押しただけで画面が開く`); await shut(); } }
    // ボタンの種類ごとに1つずつ押し、違う画面（企業の中身）が重なって開かないか
    const kinds = await page.$$eval(".colist .nx button", (bs) => [...new Set(bs.map((b) => b.textContent))]);
    if (kinds.length < 3) problems.push(`④ ${role} › 次にやること：ボタンの種類が ${kinds.length}（3つ以上のはず）`);
    for (const t of kinds) {
      await page.click('.pviews [data-pview="steps"]'); await settle(page, 200); await page.evaluate(() => document.querySelectorAll(".colist .nxmore").forEach((d) => { d.open = true; }));
      await page.locator(".colist .nx button", { hasText: t }).first().click(); await settle(page, 400);
      const d = await dlg(); const v = await page.getAttribute('#viewProjects [data-pview][aria-pressed="true"]', "data-pview");
      if (/dDetail/.test(d)) problems.push(`④ ${role} › 次にやること「${t}」：企業の中身が開いてしまう`); else if (!d && v === "steps") problems.push(`④ ${role} › 次にやること「${t}」：何も開かない`);
      if (process.env.SHOT_VERBOSE) console.log(role, t, "→", d || v); await shut();
    }
    await page.click('.pviews [data-pview="steps"]'); await settle(page, 200); await page.locator(".colist .conm").first().click(); await settle(page, 300); if (!/dDetail/.test(await dlg())) problems.push(`④ ${role} › 企業名を押しても中身が開かない`); await shut();
    await page.click("#pjMore"); if (!(await page.locator('#pjMoreBox [data-pview="end"]').isVisible())) problems.push(`④ ${role} › 「ほかの表示」が開かない`); await page.click('#pjMoreBox [data-pview="map"]'); await settle(page, 300); if (!(await page.locator("#pjMoreBox").isVisible())) problems.push(`④ ${role} › 中を見ているのに「ほかの表示」が閉じる`);
    page.here = h; }
  // 企業の受け入れシート：足りないものが出る → 埋めて保存 → そろった・型の質問に答えが入る
  { const h = page.here; page.here = `${h} 受け入れシート`; await page.click('.pviews [data-pview="steps"]'); await settle(page, 200);
    const row = page.locator('.colist tr[data-open="pjs2"]'); if (!/担当者・時期を決める/.test(await row.innerText())) problems.push(`④ ${role} › 受け入れシート：次にやることに、足りないものが出ない`);
    await row.locator('[data-intake="pjs2"]').click(); await settle(page, 300); const d = page.locator("#dIntake");
    if (!/「進出するかを決める」から始める/.test(await d.locator("#itkNow").innerText())) problems.push(`④ ${role} › 受け入れシート：時期がまだの売り込みに、すすめが出ない`);
    await d.locator('input[name="owner_state"][value="いる"]').check(); await d.locator("#it_owner_role").fill("営業 090-1234-5678"); await d.locator('input[name="when_state"][value="進出する日"]').check(); await d.locator("#it_when_on").fill("2027-10-01");
    if (process.env.SHOT_DIR) await d.screenshot({ path: join(process.env.SHOT_DIR, `intake-${role}.png`) });
    await d.locator(".btn.primary").click(); await settle(page, 200); if (!/連絡先は書かない/.test(await d.innerText())) problems.push(`④ ${role} › 受け入れシート：電話番号が入ったまま保存できる`);
    await d.locator("#it_owner_role").fill("営業部 課長"); await d.locator(".btn.primary").click(); await settle(page, 400); if (await d.evaluate((x) => x.open)) problems.push(`④ ${role} › 受け入れシート：保存しても閉じない`);
    if (await page.locator('.colist tr[data-open="pjs2"] [data-intake]').count()) problems.push(`④ ${role} › 受け入れシート：そろったのに、まだ次にやることに出る`);
    await page.locator('.colist tr[data-open="pjs2"] .conm').click(); await settle(page, 300); if (!/営業部 課長/.test(await page.innerText("#dDetail .itk"))) problems.push(`④ ${role} › 受け入れシート：企業の中身に出ない`);
    if (process.env.SHOT_DIR) await page.locator("#dDetail .itk").screenshot({ path: join(process.env.SHOT_DIR, `intake-sum-${role}.png`) });
    await page.locator("#dDetail [data-dedit]").click(); await settle(page, 300); if (!(await page.locator('#pjTypeBox input[name="gt_owner"][value="yes"]').isChecked())) problems.push(`④ ${role} › 受け入れシート：型の質問に、分かっている答えが入らない`);
    await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((x) => x.close())); await page.click('.pviews [data-pview="lead"]'); await settle(page, 200); if (!/目的・担当者・時期がそろった/.test(await page.innerText("#pjList"))) problems.push(`④ ${role} › 受け入れシート：見込み客に状況が出ない`);
    const vp = page.viewportSize(); await page.setViewportSize({ width: 390, height: 844 }); await page.locator('[data-intake="pjs4"]').first().click(); await settle(page, 300); const over = await page.evaluate(() => { const x = document.querySelector("#dIntake"); return x.scrollWidth - x.clientWidth; }); if (over > 1) problems.push(`④ ${role} › 受け入れシート › スマホ：横にはみ出す ${over}px`);
    const tall = await page.evaluate(() => [...document.querySelectorAll("#dIntake .itkr label")].filter((x) => x.offsetHeight > 90 || x.querySelector("input").offsetWidth > 26).length); if (tall) problems.push(`④ ${role} › 受け入れシート › スマホ：選択肢が崩れている（${tall}個）`);
    if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, `intake-sp-${role}.png`) });
    await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((x) => x.close())); await page.setViewportSize(vp); await page.click('.pviews [data-pview="steps"]'); await settle(page, 200); opened += 2; page.here = h; }
  { const h = page.here; page.here = `${h} 続けて確認する`; await page.click('.pviews [data-pview="steps"]'); await settle(page, 300); if (!(await page.locator('details.nudge[open]').count())) await page.click('details.nudge > summary'); await page.click('.nudge [data-nd="unchecked"]'); await settle(page, 400);
    if (!(await page.locator("[data-rreview]").count())) problems.push(`${page.here}：ボタンが無い（確認待ちが0件？）`);
    else { await page.click("[data-rreview]"); await settle(page, 300); await shot(page, "review");
      if (!(await page.locator("#rvPlan").count())) problems.push(`${page.here}：課題を選ぶ欄が無い`);
      await page.click("#dReview [data-rvback]"); await page.fill("#rvNote", ""); await page.click('#dReview [data-rvsave="差し戻し"]'); await settle(page, 200);
      if (!/修正が必要な点/.test(await page.innerText("#rvMsg"))) problems.push(`${page.here}：理由なしで差し戻せてしまう`);
      const vp = page.viewportSize(); await page.setViewportSize({ width: 390, height: 844 }); await settle(page, 300); await shot(page, "review-sp");
      const over = await page.evaluate(() => { const d = document.querySelector("#dReview"); return d.scrollWidth - d.clientWidth; }); if (over > 1) problems.push(`${page.here}：スマホの幅で横にはみ出す ${over}px`);
      await page.setViewportSize(vp); await settle(page, 200);
      if (role === "partner") { await page.click('#dReview [data-rvsave="確認済み"]'); await settle(page, 300); await page.click("#dReview [data-rvskip]"); await settle(page, 200); if (!/確認済み 1件.*あとで見る 1件/.test((await page.innerText("#dReview")).replace(/\s+/g, " "))) problems.push(`${page.here}：確認済みにした件数が出ない`); await page.click("#dReview .dfoot [data-rvx]"); await settle(page, 300); if (!/1件/.test(await page.innerText("[data-rreview]"))) problems.push(`${page.here}：確認したのに、残りの件数が減らない`); }
      else {
      await page.click("#dReview [data-rvskip]"); await settle(page, 200); await page.click("#dReview [data-rvx]"); await settle(page, 300); } await page.click('[data-rstf="すべて"]'); await settle(page, 300); }
    page.here = h; opened++; }
  { await page.click('.pviews [data-pview="goal"]'); await settle(page, 400);
    const c1 = page.locator('#pjList [data-goalpid="pjs1"]'); const c2 = page.locator('#pjList [data-goalpid="pjs2"]');
    if (await page.locator("#pjList .gcard").count() !== 3) problems.push(`④ ${role} › 成果：カードが ${await page.locator("#pjList .gcard").count()} 件（3 のはず）`);
    if (!/12人/.test(await c1.innerText()) || !/見立て：/.test(await c1.innerText())) problems.push(`④ ${role} › 成果：人数か見立てが出ない`);
    if (/円/.test(await page.locator("#pjList .ctiles").innerText()) !== (role === "admin")) problems.push(`④ ${role} › 成果：費用の出しかたが違う（社内だけのはず）`);
    if (process.env.SHOT_DIR) { await page.locator("#pjList").screenshot({ path: join(process.env.SHOT_DIR, `goal-${role}.png`) }); }
    await c2.locator("[data-goal]").click(); await settle(page, 300); const g = page.locator("#dGoal");
    await g.locator("[data-gsave]").click(); if (!/決めること/.test(await g.locator("#gMsg").innerText())) problems.push(`④ ${role} › 成果：決めることが空でも保存できる`);
    await g.locator("#gDec").fill("連絡は test@example.com"); await g.locator("[data-gsave]").click(); if (!/メールアドレス/.test(await g.locator("#gMsg").innerText())) problems.push(`④ ${role} › 成果：連絡先を入れても止まらない`);
    await g.locator("#gDec").fill("ベトナムに出るかどうか"); await g.locator("#gKgi").fill("取引先を2社つくる"); await g.locator("#gKt").fill("2"); await g.locator("#gKu").fill("社");
    await g.locator("details.gset").evaluate((e) => { e.open = true; }); for (const [k, v] of [["high", "40"], ["deal", "50"], ["close", "50"]]) await g.locator(`#gR_${k}`).fill(v);
    if (!/打ち合わせ 20件/.test(await g.locator("#gRev").innerText())) problems.push(`④ ${role} › 成果：目標から逆に数えた件数が違う`);
    if (process.env.SHOT_DIR) await g.screenshot({ path: join(process.env.SHOT_DIR, `goal-edit-${role}.png`) });
    await g.locator("[data-guse]").click(); await g.locator("[data-gfadd]").click(); await g.locator('.gfree [data-k="label"]').fill("決まりの上で売れる見込み"); await g.locator('.gfree [data-k="target"]').fill("1"); await g.locator('.gfree [data-k="actual"]').fill("1");
    await g.locator("[data-gsave]").click(); await settle(page, 400); const t2 = await c2.innerText();
    if (!/ベトナムに出るかどうか/.test(t2) || !/目標 20件/.test(t2) || !/決まりの上で売れる見込み/.test(t2)) problems.push(`④ ${role} › 成果：決めた目標がカードに出ない`);
    await c2.locator("[data-goal]").click(); await settle(page, 300); if (await g.locator("#gR_high").inputValue() !== "40" || await g.locator(".gfree").count() !== 1) problems.push(`④ ${role} › 成果：開き直すと入れたものが消えている`); await g.locator("[data-gx]").click();
    await page.click('[data-goalf="納品のあと"]'); await settle(page, 300); if (!/タイの店に3店/.test(await page.innerText("#pjList"))) problems.push(`④ ${role} › 成果：納品のあとの調査が出ない`);
    await page.click('.pviews [data-pview="month"]'); await settle(page, 300); if (!/成果の目標/.test(await page.innerText('[data-monpid="pjs2"]')) || !/見立て/.test(await page.innerText('[data-monpid="pjs2"]'))) problems.push(`④ ${role} › 月1回の共有：成果の目標の1行が出ない`);
    await page.click('[data-monpid="pjs6"] [data-goalgo]'); await settle(page, 300); if (!(await page.locator("#dGoal[open]").count())) problems.push(`④ ${role} › 月1回の共有：目標がまだの企業で、決める画面が開かない`); await g.locator("[data-gx]").click();
    // 記録の一覧：足りないものが出て、差し戻しの理由の下書きに入る
    await page.locator('#pjList [data-goalpid="pjs1"] [data-recpid]').click(); await settle(page, 400);
    if (!(await page.locator(".ql.q-ok").count()) || !(await page.locator(".ql.q-ng, .ql.q-near").count())) problems.push(`④ ${role} › 調査の記録：そのまま使えるかが出ない`);
    const all = await page.locator("table.recs tbody tr").count(); await page.click("[data-rlack]"); await settle(page, 300); const few = await page.locator("table.recs tbody tr").count();
    if (!(few > 0 && few < all) || await page.locator(".ql.q-ok").count()) problems.push(`④ ${role} › 調査の記録：「足りない記録だけ」で絞れない（${all}→${few}）`); await page.click("[data-rlack]"); await settle(page, 300);
    const bad = page.locator("tr", { has: page.locator(".ql.q-ng, .ql.q-near") }).first(); await bad.locator("[data-rst]").selectOption("差し戻し"); await settle(page, 300);
    if (!/次を足してください/.test(await page.inputValue("#rcNote"))) problems.push(`④ ${role} › 調査の記録：差し戻しの理由の下書きが入らない`);
    await page.locator("#dRecord .dhead button").click(); await settle(page, 200);
    // 要確認の印（No.195）：絞り込むと、印の付いた記録と値札だけになる。続けて確認する画面にも出る
    await page.click("[data-ralert]"); await settle(page, 300); const rw = await page.locator("table.recs tbody tr").count(), rq = await page.locator("table.recs tbody tr .qal").count(), ob = await page.locator(".qalist li .qal").allInnerTexts();
    if (!rw || rw !== rq || ob.length !== 2 || !ob.some((x) => /もう1件/.test(x)) || !ob.some((x) => /桁がちがう/.test(x))) problems.push(`④ ${role} › 調査の記録：要確認の印（記録 ${rq}/${rw}・値札 ${ob.join("／")}）`);
    await shot(page, `alerts-${role}`); await page.locator("[data-rreview]").click(); await settle(page, 300); for (let i = 0; i < 9 && !(await page.locator("#dReview .rval").count()) && await page.locator("#dReview [data-rvskip]").count(); i++) { await page.click("#dReview [data-rvskip]"); await settle(page, 150); }
    if (!/通貨がない/.test(await page.locator("#dReview .rval").innerText().catch(() => ""))) problems.push(`④ ${role} › 続けて確認する：要確認の印が出ない`);
    else { await page.click("#dReview [data-rvback]"); if (!/値札の通貨を入れる/.test(await page.inputValue("#rvNote"))) problems.push(`④ ${role} › 続けて確認する：再提出の理由に、印の中身が入らない`); await shot(page, `alerts-review-${role}`); }
    await page.locator("#dReview .dhead [data-rvx]").click(); await settle(page, 200); await page.click("[data-ralert]"); await settle(page, 200);
    // 見込み客の登録（No.69）：はじめは3つの欄だけ。残りは開くと出て、閉じたままでも保存の中身に入る
    if (role === "admin") { await page.evaluate(() => document.querySelector("#pjNew, [data-pnew], #pjAdd")?.click()); await settle(page, 300); const f = page.locator("#pjForm"); if (!(await f.count())) problems.push("④ admin › 見込み客の登録が開かない");
      else { const vis = await f.locator("input:visible, select:visible, textarea:visible").count(); if (vis > 4) problems.push(`④ admin › 見込み客の登録：はじめの欄が ${vis} 個ある`); await shot(page, "lead-new"); await f.locator(".pjmore > summary").click(); await settle(page, 150); if (!(await f.locator("#pjStage:visible").count())) problems.push("④ admin › 見込み客の登録：くわしくを開いても、段階が出ない"); await f.locator(".dhead button").click(); await settle(page, 200); } } }
  opened += 7;
  // 報告書：数字と判定から下書きが入る（admin だけ）。人が書いた文は残る
  page.here = `④ ${role} › 報告書の下書き`;
  { await page.click('.pviews [data-pview="month"]'); await settle(page, 300); await page.click('[data-monpid="pjs1"] [data-open]'); await settle(page, 400); await page.click("#dDetail [data-dreport]"); await settle(page, 600);
    const r = page.locator("#dReportKu"); const n = await r.locator("[data-rkfill]").count(); if (n !== (role === "admin" ? 1 : 0)) problems.push(`④ ${role} › 報告書：下書きのボタンが ${n} 個`);
    if (role === "admin") { await r.locator('[data-pg="P8"] .rkc').fill("人が書いた文"); await r.locator("[data-rkfill]").click(); await settle(page, 400);
      if (!/見立ては/.test(await r.locator('[data-pg="P2"] .rkc').inputValue()) || !/名中/.test(await r.locator('[data-pg="P5"] .rkc').inputValue())) problems.push("④ admin › 報告書：下書きが入らない");
      if (await r.locator('[data-pg="P8"] .rkc').inputValue() !== "人が書いた文") problems.push("④ admin › 報告書：人が書いた文が消えた");
      if (!/まだ保存していない/.test(await r.locator("#rkMsg").innerText())) problems.push("④ admin › 報告書：まだ保存していないと出ない");
      // 最近の動き（v57）：選ぶまで出ない。選ぶと、影響の文を直せる
      if (!/最近の動き（まだ選んでいない）/.test(await r.innerText())) problems.push("④ admin › 報告書：最近の動きが、選ぶ前から入っている"); await r.locator("#rknSel").selectOption({ index: 1 }); await settle(page, 300); if (await r.locator(".rkn").count() !== 1 || !/最近の動き（1件）/.test(await r.innerText())) problems.push("④ admin › 報告書：選んだニュースが入らない"); await r.locator("[data-rkndel]").click(); await settle(page, 200); if (await r.locator(".rkn").count()) problems.push("④ admin › 報告書：ニュースを外せない");
      // 結論の1枚・90日の計画（No.151・156）：理由は入るが、結論は人が選ぶまで空
      if (await r.locator('input[name="rkPick"]:checked').count() || !/名中/.test(await r.locator(".rkdr").first().inputValue())) problems.push("④ admin › 報告書：結論の下書きがおかしい（自動で選んだか、理由が空）");
      { const t1 = await r.locator("h2").innerText(); await r.locator('input[name="rkPick"][value="fix"]').check(); await r.locator("[data-rkstd]").click(); await settle(page, 300); const w = await r.locator(".rkta").evaluateAll((a) => a.filter((x) => x.value).length);
        if (w < 4 || t1 === await r.locator("h2").innerText()) problems.push(`④ admin › 報告書：標準の動きか結論の1枚が入らない（${w}件）`); await r.locator(".rktc").first().fill("1.5"); await r.locator(".rkd").scrollIntoViewIfNeeded(); await shot(page, "report-decide"); await r.locator(".rkst").scrollIntoViewIfNeeded(); await shot(page, "report-plan90"); }
      // 取引先の候補：選ぶ → 理由と順番が残る → 保存して開き直しても残る
      const t0 = await r.locator("h2").innerText(); const names = await r.locator(".rkbs b").allInnerTexts();
      if (!names.length) problems.push("④ admin › 報告書：合いそうな会社が出ない");
      else { await r.locator("[data-rkbadd]").first().click(); await settle(page, 200); await r.locator(".rkb .rkbw").first().fill("試食ができる"); const o2 = r.locator("#rkbSel option").nth(1); names[1] = await o2.innerText(); await r.locator("#rkbSel").selectOption(await o2.getAttribute("value")); await settle(page, 200);
        await r.locator('[data-rkbup="1"]').click(); await settle(page, 200); await r.locator("[data-rksave]").click(); await settle(page, 300);
        await r.locator("[data-rkclose]").click(); await settle(page, 200); await page.click('[data-monpid="pjs1"] [data-open]'); await settle(page, 400); await page.click("#dDetail [data-dreport]"); await settle(page, 600);
        const got = await r.locator(".rkb .rkbn").allInnerTexts(); const why = await r.locator(".rkb .rkbw").nth(1).inputValue();
        if (got.length !== 2 || !got[0].includes(names[1]) || !got[1].includes(names[0]) || why !== "試食ができる") problems.push(`④ admin › 報告書：候補の順番か理由が残らない（${got.join("・")}・${why}）`);
        if (!(await r.locator('input[name="rkPick"][value="fix"]').isChecked()) || await r.locator(".rktc").first().inputValue() !== "1.5") problems.push("④ admin › 報告書：結論か費用が、保存して開き直すと消える");
        if (t0 === await r.locator("h2").innerText()) problems.push("④ admin › 報告書：候補を選んでも枚数が増えない");
        if (await r.locator('[data-pg="P8"] .rkc').inputValue() !== "人が書いた文") problems.push("④ admin › 報告書：候補を選ぶと、書いた文が消える");
        if (process.env.SHOT) { await r.locator(".rkb").first().scrollIntoViewIfNeeded(); await page.screenshot({ path: process.env.SHOT }); } } }
    else if (await r.locator("[data-rkbadd],[data-rkbdel],#rkbSel").count()) problems.push("④ partner › 報告書：候補を選ぶ欄が出ている");
    await r.locator("[data-rkclose]").click(); await settle(page, 200); }
  opened++;
  // 国内自治体案件：4つの切り替え（追加は admin だけ）。カレンダーの月を押すと一覧に移る
  page.here = `④ ${role} › 国内自治体案件の切り替え`;
  await goTab("pub", "map");
  const mviews = await page.$$eval(".pviews [data-mview]", (els) => els.filter((e) => !e.hidden).map((e) => e.dataset.mview));
  if (mviews.join() !== (role === "admin" ? "map,table,cal,sub,rec,add" : "map,table,cal,sub")) problems.push(`④ ${role} › 国内自治体案件：切り替えが ${mviews.join("・")}`);
  for (const v of mviews) { await page.click(`.pviews [data-mview="${v}"]`); await settle(page, 300); opened++; }
  // 公募の1枚・実績の1枚・棚で見つけた輸入者（v59）：運営は決められる。日本エージェンシーには、確かめのメモ・実績・決めるボタンを出さない
  { const v0 = page.viewportSize(); const wide = async (w, bad) => { await page.setViewportSize({ width: w, height: w < 500 ? 844 : 900 }); await settle(page, 200); const o = await page.evaluate(() => { const d = document.querySelector("dialog[open]"); return d ? d.scrollWidth - d.clientWidth : document.documentElement.scrollWidth - innerWidth; }); if (o > 1) bad(`幅${w}pxで横にはみ出す ${o}px`);
      if (w < 500) { const g = await page.evaluate(() => { const d = document.querySelector("dialog[open]"); const c = document.querySelector('.chip[data-mview][aria-pressed="true"]'), r = c?.getBoundingClientRect(); return { d: d ? Math.round(innerWidth - d.getBoundingClientRect().width) : 0, c: !d && r?.width ? Math.max(0, Math.round(r.right - innerWidth), Math.round(-r.left)) : 0 }; }); if (g.d > 1) bad(`スマホで、画面の幅いっぱいに開いていない（右に ${g.d}px のすき間）`); if (g.c > 1) bad(`スマホで、選んでいる切り替えが画面の外に隠れている（${g.c}px）`); } }; const sh = async (sel, n) => { if (process.env.SHOT_DIR) await page.locator(sel).first().screenshot({ path: join(process.env.SHOT_DIR, `${n}.png`) }); };
    await goTab("pub", "map"); await page.click('[data-mview="map"]'); await settle(page, 300);
    if (role === "admin") {
      page.here = `④ ${role} › 公募の1枚`; const bad = (m) => problems.push(`${page.here}：${m}`); const D = page.locator("#dTender"); const say = () => D.locator(".csnote").innerText();
      await page.locator('#list [data-tender="demo-tender"]').first().click(); await D.locator(".tnk").waitFor({ timeout: 8000 }).catch(() => bad("開かない")); const t = await D.innerText();
      for (const w of ["買い手と商談に 40点", "正本1部・副本6部", "別の会社に任せることは認めない", "ベトナムの名簿", "資料1＝募集要項.pdf", "確かめることが"]) if (!t.includes(w)) bad(`「${w}」が出ない`);
      for (const w of [1280, 390]) { await wide(w, bad); await sh("#dTender", `tender-${w}`); } await page.setViewportSize(v0);
      await D.locator('[data-tnc="base:ng"]').click(); await settle(page, 150); if (!/このままでは出せない/.test(await D.innerText())) bad("×を付けても、まとめの言葉が変わらない"); await D.locator('[data-tnc="base:ng"]').click(); await settle(page, 150);
      await D.locator('[data-tnn="reg"]').fill("電話で確認した"); await D.locator('[data-tnn="reg"]').press("Tab"); await D.locator("[data-tncopy]").click(); await settle(page, 150); if (!/案件の欄を直した/.test(await say())) bad("締切を案件に写せない");
      await D.locator("[data-tnprof]").click(); await settle(page, 150); await D.locator("[data-tnadd=regs]").click(); await D.locator('[data-pf="regs:1:area"]').fill("石川県"); await D.locator("[data-tnpsave]").click(); await settle(page, 200); if (!/石川県の名簿に載っている/.test(await D.innerText())) bad("会社の情報を入れても、資格が○にならない");
      if (await D.locator('[data-tnn="reg"]').inputValue() !== "電話で確認した") bad("確かめのメモが消える");
      await D.locator("[data-tnagain]").click(); await settle(page, 100); await D.locator("[data-tnread]").click(); await D.locator("[data-tnsave]").waitFor({ timeout: 8000 }); if (await D.locator("[data-tnc]").count()) bad("残す前に、確かめの欄が出ている"); await D.locator("[data-tnsave]").click(); await settle(page, 200); if (!/として残した/.test(await say())) bad("読み取った1枚を残せない");
      await D.locator("[data-tngo=rec]").first().click(); await settle(page, 900); page.here = `④ ${role} › 実績の1枚`; if (!/提案書に貼る文/.test(await page.innerText("#recRoot"))) bad("公募の1枚から、実績が開かない"); if (!/企業\d+社の海外調査/.test(await page.inputValue("#trText"))) bad("提案書に貼る文が出ない");
      for (const w of [1280, 390]) { await wide(w, bad); await sh("#recRoot", `record-${w}`); } await page.locator("[data-trbulk]").first().click(); await settle(page, 200); await wide(390, bad); await sh("#recRoot", "record-bulk-390"); await page.setViewportSize(v0);
      const li = page.locator(".trb li").first(); await li.locator("[data-trk=deals]").fill("２件"); await li.locator("[data-trk=deals]").press("Tab"); await settle(page, 150); if ((await li.locator("[data-trsay]").innerText()) !== "残した") bad("成約の件数を残せない"); await page.locator("[data-trbulk]").last().click(); await settle(page, 200); if (!/成約\s*2件/.test(await page.innerText(".trt"))) bad("入れた件数が、実績の1枚に入らない");
      await page.click('[data-mview="map"]'); await settle(page, 200); opened += 4;
    } else if (await page.locator("#list [data-tender], #mvRec:not([hidden])").count()) problems.push("④ partner › 自治体の仕事：運営だけのボタンが出ている");
    await goTab("fair", "importers"); page.here = `④ ${role} › 棚で見つけた輸入者`; const bad = (m) => problems.push(`${page.here}：${m}`); const F = page.locator("#iFound"); await F.locator(".ifc").first().waitFor({ timeout: 8000 }).catch(() => bad("出ない")); if (!/確かめる待ち 3/.test(await F.innerText())) bad(`数がちがう：${(await F.innerText()).slice(0, 80)}`); for (const w of [1280, 390]) { await wide(w, bad); await sh("#iFound", `found-${w}`); } await page.setViewportSize(v0);
    if (role === "admin") { await F.locator("[data-ifadd]").first().click(); await settle(page, 300); if (!/名簿に入れた/.test(await F.innerText()) || !/確かめる待ち 2/.test(await F.innerText())) bad("名簿に入れられない"); await page.fill("#iQ", "Mihon"); await settle(page, 600); if (!/棚で確認：3店・4品/.test(await page.locator("#iList article").first().innerText())) bad("名簿のカードに、棚で見た店と品が出ない"); await page.fill("#iQ", ""); await settle(page, 500); }
    else if (await F.locator("[data-ifadd],[data-ifskip],[data-iflink]").count()) bad("決めるボタンが出ている"); opened++; }
  // 海外展示会：申込の時期順（受付の終わった展示会は、次の時期の目安を出す）
  { await goTab("fair", "fairs"); page.here = `④ ${role} › 海外展示会 › 申込の時期順`; const bad = (m) => problems.push(`${page.here}：${m}`); await page.locator("[data-fapply]").waitFor({ timeout: 8000 }); await page.click("[data-fapply]"); await settle(page, 300); const T = await page.innerText("#fList"); if (!/20\d\d年\d+月ごろ/.test(T) || !/次の申込の目安：/.test(T)) bad("申込の時期が出ない"); if (/募集開始：/.test(T)) bad("古い書き方が残っている"); const names = await page.locator("#fList .cdt").allInnerTexts(); if (names.filter((x) => /THAIFEX/.test(x)).length !== 1) bad("同じ展示会が2回出ている"); if (process.env.SHOT_DIR && role === "admin") await page.locator("#fList").screenshot({ path: join(process.env.SHOT_DIR, "fair-apply.png") });
    { const v0 = page.viewportSize(); await page.setViewportSize({ width: 390, height: 844 }); await settle(page, 200); const w = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (w > 1) bad(`スマホで横にはみ出す ${w}px`); if (process.env.SHOT_DIR && role === "admin") await page.locator("#fList").screenshot({ path: join(process.env.SHOT_DIR, "fair-apply-sp.png") }); await page.setViewportSize(v0); } await page.click("[data-fapply]"); await settle(page, 200); if (process.env.SHOT_DIR && role === "admin") await page.locator("#fList").screenshot({ path: join(process.env.SHOT_DIR, "fair-cards.png") }); await goTab("pub", "map"); }
  // 新着候補の仕分け：見る必要のあるものだけを数える・終わったものはまとめて対象外にできて、もとに戻せる（運営だけ）
  if (role === "admin") { await goTab("pub", "inbox"); page.here = `④ ${role} › 新着候補`; const bad = (m) => problems.push(`${page.here}：${m}`); await page.locator("#inbox .cd").first().waitFor({ timeout: 8000 }).catch(() => bad("一覧が出ない")); const T = () => page.innerText("#inbox");
    if (!/見る必要があるのは 6件/.test(await T())) bad(`件数がちがう：${(await T()).slice(0, 60)}`); if ((await page.innerText("#inboxN")) !== "6") bad("赤い数字が合わない"); if (!/見本の輸出商談会/.test(await page.locator("#inbox .cd").first().innerText())) bad("合いそうで締切の近いものが先に出ない"); if (/見本の訪日旅行事業|1次公募/.test(await T())) bad("終わったものが、はじめから開いている");
    const sh = async (n) => { if (process.env.SHOT_DIR) await page.locator("#viewInbox").screenshot({ path: join(process.env.SHOT_DIR, `${n}.png`) }); }; await sh("cand-pc"); await page.click('[data-cdopen="likely"]'); await settle(page, 100); if (!/1次公募/.test(await T())) bad("たぶん終わりの一覧が開かない"); await page.click('[data-cdopen="likely"]');
    { const v0 = page.viewportSize(); await page.setViewportSize({ width: 390, height: 844 }); await settle(page, 200); const w = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (w > 1) bad(`スマホで横にはみ出す ${w}px`); await sh("cand-sp"); await page.setViewportSize(v0); }
    await page.click('[data-cdall="over"]'); await settle(page, 100); if (!/もう一度押すと、4件を対象外にする/.test(await T())) bad("1回目で確かめが出ない"); await page.click('[data-cdall="over"]'); await settle(page, 150); if (!/4件を対象外にした/.test(await T()) || !/対象外（4）/.test(await page.innerText("#inboxFilter"))) bad("まとめて対象外にできない"); await page.click("[data-cdundo]"); await settle(page, 150); if (!/対象外（0）/.test(await page.innerText("#inboxFilter"))) bad("もとに戻せない");
    await page.locator("#inbox .cd", { hasText: "見本の輸出商談会" }).locator("[data-adopt]").click(); await settle(page, 300); if (!(await page.inputValue("#fDl")) || /募集中|旅行業/.test(await page.inputValue("#fTitle"))) bad("採用したとき、締切か名前がきれいに入らない"); }
  // 補助金をさがす（v47）：受付中だけが出る・地域でしぼる・印を付ける・AI で探す（運営だけ）。スマホでも横にはみ出さない
  { page.here = `④ ${role} › 補助金をさがす`; const bad = (m) => problems.push(`${page.here}：${m}`); await page.click("[data-hero]"); await page.locator("#subRoot .sbc").first().waitFor({ timeout: 8000 }).catch(() => bad("一覧が出ない")); const T = () => page.innerText("#subRoot");
    if (await page.locator("#mFil").isVisible()) bad("案件の絞り込みが残っている"); if (/去年の海外販路|店づくり補助金/.test(await T())) bad("終わったもの・対象外が出ている"); if (!/出典：Jグランツ/.test(await T())) bad("出典が出ない"); if (!/候補/.test(await page.locator(".sbc").first().innerText())) bad("候補が先に出ない");
    await page.selectOption("#sbPref", "石川県"); await settle(page, 200); if (/北の食品/.test(await T())) bad("ほかの県の制度が出ている"); if (!/輸出チャレンジ/.test(await T())) bad("その県の制度が出ない");
    const c = page.locator(".sbc", { hasText: "越境ECはじめて" }); await c.locator('[data-sbs="候補"]').click(); await settle(page, 200); await page.click('[data-sbf="view"][data-v="pick"]'); await settle(page, 150); if (!/越境ECはじめて/.test(await T())) bad("候補にしても、候補の一覧に出ない"); await page.click('[data-sbf="view"][data-v="open"]'); await settle(page, 150);
    if (role === "admin") { await page.locator("[data-sbai]").click(); await page.locator(".sbc", { hasText: "AI が見つけた" }).first().waitFor({ timeout: 8000 }).catch(() => bad("AI で探した結果が出ない")); if (!/AI が見つけた/.test(await page.locator(".sbc").first().innerText())) bad("見つけたものが上に出ない"); if (!/元のページで確かめた：制度の名前・上限額・締切/.test(await T())) bad("確かめたことが出ない"); if (!/4件見つけた（いま申し込める 1件・締切を確かめる 1件・来年の目安 1件・古い制度 1件）/.test(await T())) bad("見つけた件数の内わけが出ない"); if (/海外チャレンジ支援事業|海外販路づくり助成/.test(await T())) bad("古い制度・締切の分からないものが「いま申し込める」に出ている");
      { const v0 = page.viewportSize(); const go = async (v) => { await page.click(`[data-sbf="view"][data-v="${v}"]`); await settle(page, 150); }; await go("ask"); if (!/公式のページではないかもしれない/.test(await T())) bad("公式でないページの注意が出ない"); await go("next"); const n = await T(); if (!/次の目安：20\d\d年\d+月ごろに受付/.test(n) || !/前回の受付/.test(n)) bad("来年の目安が出ない"); if (!/いまは「海外展開ささえる事業」に変わっている/.test(n)) bad("古い制度に、新しい名前が出ない"); if (/2,000千円|不明（/.test(n)) bad("千円の書き方か、不明の説明が残っている"); if (process.env.SHOT_DIR) await page.locator("#subRoot").screenshot({ path: join(process.env.SHOT_DIR, "sub-next.png") }); await page.setViewportSize({ width: 390, height: 844 }); await settle(page, 150); const w = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (w > 1) bad(`来年の目安：スマホで横にはみ出す ${w}px`); if (process.env.SHOT_DIR) await page.locator("#subRoot").screenshot({ path: join(process.env.SHOT_DIR, "sub-next-sp.png") }); await page.setViewportSize(v0); await go("open"); } await page.locator(".sbc", { hasText: "小さな会社の海外展示会" }).locator("[data-sbsheet]").click(); await page.locator("#dSub[open] .ss").waitFor({ timeout: 5000 }).catch(() => bad("1枚のまとめが開かない")); if (!/しくみ（上限・補助率）[\s\S]*共同出展[\s\S]*先着順/.test(await page.innerText("#dSub"))) bad("1枚のまとめに、しくみと受付が出ない"); if (process.env.SHOT_DIR) await page.locator("#dSub").screenshot({ path: join(process.env.SHOT_DIR, "sub-sheet.png") }); { const v0 = page.viewportSize(); await page.setViewportSize({ width: 390, height: 844 }); await settle(page, 150); const w = await page.locator("#dSub").evaluate((e) => e.scrollWidth - e.clientWidth); if (w > 1) bad(`1枚のまとめ：スマホで横にはみ出す ${w}px`); if (process.env.SHOT_DIR) await page.locator("#dSub").screenshot({ path: join(process.env.SHOT_DIR, "sub-sheet-sp.png") }); await page.setViewportSize(v0); } await page.locator("[data-ssx]").click(); if (!(await page.locator(".sbc", { hasText: "小さな会社の海外展示会" }).locator("[data-sbopen]").count())) bad("まとめたあとに「1枚で見る」が出ない"); } else if (await page.locator("[data-sbai],[data-sbsync]").count()) bad("運営だけのボタンが出ている");
    if (process.env.SHOT_DIR) await page.locator("#subRoot").screenshot({ path: join(process.env.SHOT_DIR, `sub-${role}.png`) }); const vp = page.viewportSize(); await page.setViewportSize({ width: 390, height: 844 }); await settle(page, 200); const w = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (w > 1) bad(`スマホで横にはみ出す ${w}px`); if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, `sub-sp-${role}.png`) }); if (process.env.SHOT_DIR) { await page.evaluate(() => scrollTo(0, 0)); await settle(page, 150); await page.screenshot({ path: join(process.env.SHOT_DIR, `sub-top-${role}.png`) }); } await page.setViewportSize(vp); await settle(page, 200); }
  // 公募ページが無くなった案件（v37）：開けないリンクの代わりに、探し方を出す。admin は新しい URL に入れ替えられる
  page.here = `④ ${role} › 公募ページが無くなった案件`;
  await page.click('[data-mview="table"]'); await settle(page, 200);
  if (await page.locator("#tbody .gonebox").count() !== 22) problems.push(`④ ${role}：無くなった公募ページの表示が ${await page.locator("#tbody .gonebox").count()} 件`);
  if (await page.locator("#tbody .gonebox a", { hasText: "公募ページ" }).count()) problems.push(`④ ${role}：無くなったページへのリンクが残っている`);
  await page.click('[data-mview="map"]'); await settle(page, 200);
  if (!/無くなったもの 22件/.test(await page.innerText("#selCount"))) problems.push(`④ ${role}：無くなった件数が出ない`);
  if (role === "admin") {
    const art = page.locator("#list article", { has: page.locator(".gonebox") }).first(); const title = await art.locator("h4").innerText();
    await art.locator("details.edit > summary").click(); await art.locator('[data-f="url"]').fill("https://example.jp/new.html"); await art.locator("[data-save]").click(); await settle(page, 500);
    const now = page.locator("#list article", { has: page.locator("h4", { hasText: title }) }).first();
    if (await now.locator(".gonebox").count() || await now.locator('a[href="https://example.jp/new.html"]').count() !== 1) problems.push("④ admin：URL を入れ替えても公募ページのリンクに戻らない");
  } else if (await page.locator('#list [data-f="url"]').count()) problems.push("④ partner：公募ページの URL を直す欄が出ている");
  if (process.env.SHOT_DIR) await page.locator("#list article", { has: page.locator(".gonebox") }).first().screenshot({ path: join(process.env.SHOT_DIR, `gone-${role}.png`) });
  opened++;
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
  for (const [q, kind, seen] of [["サンプル", "参加企業", "#dDetail[open], #dProject[open]"], ["サンプル", "関連企業", "#viewCompanies:not([hidden]) #cList article"], ["ヘルスケア産業国際展開", "自治体の仕事", "#viewMap:not([hidden]) #list article"], ["タイ", "海外展示会", "#viewFairs:not([hidden]) #fList article"], ["タイ", "海外インポーター", "#viewImporters:not([hidden]) #iList article"]]) {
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

// ④ まとめて課題を付ける：見本の記録から課題を外した状態で開く（2社分。文はすべて架空）
for (const role of ["admin", "partner"]) {
  const page = await newPage({ width: 1366, height: 900 }); page.here = `④ ${role} › まとめて課題を付ける`; const bad = (t) => problems.push(`${page.here}：${t}`);
  const d = JSON.parse(readFileSync(join(site, "data", "projects_sample.json"), "utf8"));
  d.records.forEach((r) => { if (r.project_id === "pjs1") r.plan_item_id = null; }); d.records[0].findings += "。" + "見本の長い文。".repeat(30);
  d.plan.push({ ...d.plan[1], id: "rpX1", project_id: "pjs2" }); d.records.push({ ...d.records[0], id: "rrX1", project_id: "pjs2", findings: "本日は発表の資料を作成します", status: "未確認" });
  await page.route("**/data/projects_sample.json", (route) => route.fulfill({ json: d }));
  await page.goto(`${BASE}/index.html?demo=${role}`, { waitUntil: "networkidle" }); await page.locator('#hTodo').first().waitFor({ timeout: 15000 }); await settle(page);
  const nd = page.locator("#homeRoot button", { hasText: "課題が付いていない記録" }).first(); if (!(await nd.count())) bad("ホームに「課題が付いていない記録」が出ない"); else await nd.click(); await settle(page, 600);
  const photos = d.obs.filter((o) => o.project_id === "pjs1" && !o.plan_item_id && o.review_status !== "差し戻し"); const want = d.records.filter((r) => r.project_id === "pjs1" && r.status !== "差し戻し").length + photos.length;   // 値札の写真も並ぶ
  await page.click("[data-rbulk]"); await settle(page, 300); opened++; const D = page.locator("#dBulk"); const save = D.locator("[data-bsave]");
  if ((await D.locator("[data-bco]").count()) !== 2) bad("企業が2つ並ばない"); if (await D.locator("[data-bsel]:checked").count()) bad("開いただけで記録が選ばれている"); if (await save.isEnabled()) bad("選んでいないのに保存できる");
  if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, `bulk-${role}.png`) }); const rows = await D.locator("[data-bsel]").count(); if (rows !== want) bad(`一覧が ${rows} 件（${want} 件のはず）`);
  await D.locator("[data-bg]").first().click(); const picked = await D.locator("[data-bsel]:checked").count(); if (!picked || !(await save.innerText()).startsWith(`${picked}件`)) bad("まとまりごとに選べない");
  await D.locator("[data-bto]").click(); if (!/課題を選ぶ/.test(await D.locator("#bkMsg").innerText())) bad("課題を選ばずに「この課題にする」が効く");
  await D.locator("#bkTo").selectOption("rpS4"); await D.locator("[data-bto]").click(); await save.click(); await settle(page, 300);
  if (!new RegExp(`${picked}件に課題を付けた`).test(await D.locator("#bkMsg").innerText()) || (await D.locator("[data-bsel]").count()) !== rows - picked) bad("保存しても一覧から消えない");
  const saved = await page.evaluate(() => { for (const k of Object.keys(localStorage)) { try { const v = JSON.parse(localStorage.getItem(k)); if (v?.records) return v.records; } catch { /* ほかの値 */ } } return []; });
  const tagged = saved.filter((r) => r.plan_item_id === "rpS4"); if (tagged.length !== picked) bad(`付いた記録が ${tagged.length} 件（${picked} のはず）`); if (tagged.some((r) => r.status !== d.records.find((x) => x.id === r.id).status)) bad("確認の状況まで変わる");
  await D.locator("[data-bundo]").click(); await settle(page, 300); if ((await D.locator("[data-bsel]").count()) !== rows) bad("元に戻せない"); if ((await D.locator("[data-bpick]").first().inputValue()) === "rpS4") bad("元に戻しても、まちがえた課題が残る");
  // 値札の写真：おすすめは店頭調査の課題。付けると写真の表に入り、計画の実績に数える。元に戻せる
  { const st = () => page.evaluate(() => { for (const k of Object.keys(localStorage)) { try { const v = JSON.parse(localStorage.getItem(k)); if (v?.obs) return v; } catch { /* ほかの値 */ } } return { obs: [] }; });
    const li = D.locator("li[data-brow^='photo:']"); if ((await li.count()) !== photos.length || !/値札の写真/.test(await li.first().innerText())) bad("値札の写真が並ばない"); if ((await li.first().locator("[data-bpick]").inputValue()) !== "rpS3") bad("値札の写真のおすすめが、店頭調査の課題でない");
    const before = Number(/（(\d+)\/5）/.exec(await D.locator('#bkTo option[value="rpS3"]').innerText())?.[1]); for (let i = 0; i < photos.length; i++) await li.nth(i).locator("[data-bsel]").check(); if (process.env.SHOT_DIR) { await li.first().scrollIntoViewIfNeeded(); await page.screenshot({ path: join(process.env.SHOT_DIR, `bulk-photo-${role}.png`) }); }
    await save.click(); await settle(page, 300); const v = await st(); if (v.obs.filter((o) => o.plan_item_id === "rpS3").length !== photos.length) bad("写真に課題が付かない"); if (v.obs.some((o) => o.review_status !== d.obs.find((x) => x.id === o.id).review_status)) bad("写真の確認の状況まで変わる");
    if (Number(/（(\d+)\/5）/.exec(await D.locator('#bkTo option[value="rpS3"]').innerText())?.[1]) !== before + photos.length) bad("写真が、計画の実績に数えられない");
    await D.locator("[data-bundo]").click(); await settle(page, 300); if ((await st()).obs.some((o) => o.plan_item_id === "rpS3") || (await D.locator("[data-bsel]").count()) !== rows) bad("写真の課題を元に戻せない"); }
  const vp = page.viewportSize(); await page.setViewportSize({ width: 390, height: 844 }); await settle(page, 200); await D.locator("[data-bsel]").first().check(); if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, `bulk-sp-${role}.png`) });
  const over = await D.evaluate((e) => e.scrollWidth - e.clientWidth); if (over > 1) bad(`スマホの幅で横に ${over}px はみ出す`); await page.setViewportSize(vp);
  await D.locator("[data-bco]").nth(1).click(); await settle(page, 200); if (await D.locator("[data-bsel]:checked").count()) bad("企業を替えても、前の選択が残る"); if (!/活動報告の文に見える/.test(await D.innerText())) bad("活動報告に見える記録の知らせが出ない");
  await D.locator("[data-bpick]").first().selectOption("rpX1"); await save.click(); await settle(page, 300); if (!/すべて課題が付いた/.test(await D.innerText())) bad("終わった企業で、次が案内されない"); if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, `bulk-done-${role}.png`) });
  await D.locator(".dfoot [data-bx]").click(); await settle(page, 300); if (await page.locator("#dBulk[open]").count()) bad("閉じられない"); await page.context().close();
}

// ④ 重なっている課題をまとめる（v41）：見本の計画に、似た課題を足した状態で開く（文はすべて架空）
for (const role of ["admin", "partner"]) {
  const page = await newPage({ width: 1366, height: 900 }); page.here = `④ ${role} › 重なっている課題`; const bad = (t) => problems.push(`${page.here}：${t}`);
  const d = JSON.parse(readFileSync(join(site, "data", "projects_sample.json"), "utf8"));
  const base = { project_id: "pjs1", step: 1, sort: 50 };
  d.plan.push({ ...base, id: "rpD1", kind: "インタビュー", target: "消費者", topic: "使う場面と、払ってよい価格を聞く（似た課題）", goal: 5 }, { ...base, id: "rpD2", kind: "店頭調査", target: "小売店・バイヤー", topic: "同じ分野の商品の、売場と価格を記録する（似た課題）", goal: 3 });
  const mine = d.records.filter((r) => r.plan_item_id === "rpS2").slice(0, 2).map((r) => r.id); d.records.forEach((r) => { if (mine.includes(r.id)) r.plan_item_id = "rpD1"; });
  await page.route("**/data/projects_sample.json", (route) => route.fulfill({ json: d }));
  await page.goto(`${BASE}/index.html?demo=${role}`, { waitUntil: "networkidle" }); await page.locator("#hTodo").first().waitFor({ timeout: 15000 }); await settle(page);
  await page.click('.nav [data-tab="projects"]'); await settle(page, 500); await page.click('.pviews [data-pview="rec"]'); await settle(page, 300);
  await page.locator('[data-recpid="pjs1"]').first().click(); await settle(page, 400); opened++;
  const open = page.locator("#viewProjects [data-dup]");
  if (role === "partner") { if (await open.count()) bad("運営でない人に、まとめるボタンが出る"); await page.context().close(); continue; }
  const data = () => page.evaluate(() => { for (const k of Object.keys(localStorage)) { try { const v = JSON.parse(localStorage.getItem(k)); if (v?.plan) return v; } catch { /* ほかの値 */ } } return null; });
  await open.click(); await settle(page, 300); opened++; const D = page.locator("#dMerge");
  if ((await D.locator("[data-mg]").count()) !== 2) bad(`まとまりが ${await D.locator("[data-mg]").count()} 組（2 のはず）`);
  if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, "merge-admin.png") });
  const g = D.locator("[data-mg]", { hasText: "インタビュー" }).first(); const keep = await g.locator("input[type=radio]:checked").getAttribute("value"); if (keep !== "rpS2") bad("記録の多いほうが、残すほうに選ばれていない");
  if (!/記録 2件/.test(await g.locator("[data-msum]").innerText())) bad("移る記録の数が出ない");
  await g.locator("[data-mdrop]:not(:disabled)").uncheck(); if (await g.locator("[data-mgo]").isEnabled()) bad("まとめる課題を選ばずに押せる"); await g.locator("[data-mdrop]:not(:disabled)").check();
  await g.locator('input[type=radio][value="rpD1"]').check(); if ((await g.locator("[data-mgoal]").inputValue()) !== "5" || (await g.locator('[data-mdrop][value="rpD1"]').isEnabled())) bad("残す課題を替えても、目標や印が合わない");
  await g.locator('input[type=radio][value="rpS2"]').check(); await g.locator('[data-mdrop][value="rpD1"]').check(); await g.locator("[data-mgoal]").fill(""); await g.locator("[data-mgo]").click(); if (!/0〜999/.test(await g.locator("[data-msum]").innerText())) bad("目標が空でも進む");
  await g.locator("[data-mgoal]").fill("12"); await g.locator("[data-mgo]").click(); await settle(page, 300);
  { const v = await data(); if (!v || v.plan.some((x) => x.id === "rpD1") || v.plan.find((x) => x.id === "rpS2").goal !== 12 || v.records.filter((r) => mine.includes(r.id) && r.plan_item_id === "rpS2").length !== 2) bad("まとめても、課題・目標・記録がそろわない"); }
  if ((await D.locator("[data-mg]").count()) !== 1) bad("まとめた組が残る"); await D.locator(".mgpast summary").click(); if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, "merge-after-admin.png") });
  await D.locator("[data-mundo]").click(); await settle(page, 300);
  { const v = await data(); if (!v.plan.some((x) => x.id === "rpD1") || v.plan.find((x) => x.id === "rpS2").goal !== 10 || v.records.filter((r) => mine.includes(r.id) && r.plan_item_id === "rpD1").length !== 2) bad("元に戻せない"); }
  await page.setViewportSize({ width: 390, height: 844 }); await settle(page, 200); const over = await D.evaluate((e) => e.scrollWidth - e.clientWidth); if (over > 1) bad(`スマホの幅で横に ${over}px はみ出す`); if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, "merge-sp-admin.png") });
  await page.setViewportSize({ width: 1366, height: 900 }); await D.locator("[data-mx]").first().click(); await settle(page, 300);
  // 計画の編集：記録のある課題は1回押しただけでは消えない。似た課題は「標準の計画を入れる」で増えない
  await page.locator('#viewProjects [data-plan="pjs1"]').first().click(); await settle(page, 500); opened++; const E = page.locator("#dProject"); if (!(await E.locator("[data-dup]").count())) bad("計画の編集に、重なりの知らせが出ない");
  await E.locator('[data-pidel="rpD1"]').click(); await settle(page, 200); if (!/記録が2件/.test(await E.locator("#pjMsg").innerText()) || !(await data()).plan.some((x) => x.id === "rpD1")) bad("記録のある課題が、1回押しただけで消える");
  await E.locator("#pjStdPlan").click(); await settle(page, 500); if (!/似た課題がもうある/.test(await E.locator("#pjMsg").innerText())) bad("似た課題がもうあるのに、標準の計画が重なって入る");
  await page.context().close();
}

// ④ 計画から学生に課題を出す：今ある行を使う（計画の行が増えない）・もう出した学生には印を付けない・済みにできる（文はすべて架空）
for (const role of ["admin", "partner"]) {
  const page = await newPage({ width: 1366, height: 900 }); page.here = `④ ${role} › 学生に課題を出す`; const bad = (t) => problems.push(`${page.here}：${t}`);
  const d = JSON.parse(readFileSync(join(site, "data", "projects_sample.json"), "utf8"));
  d.projects.find((x) => x.id === "pjs2").stage = "STEP3"; d.plan.push({ ...d.plan.find((x) => x.id === "rpS3"), id: "rpF1", project_id: "pjs2" });   // 現地の調査が0件の企業
  await page.route("**/data/projects_sample.json", (route) => route.fulfill({ json: d }));
  await page.goto(`${BASE}/index.html?demo=${role}`, { waitUntil: "networkidle" }); await page.locator("#hTodo").first().waitFor({ timeout: 15000 }); await settle(page);
  await page.locator("#homeRoot button", { hasText: "現地の調査がまだ0件" }).first().click(); await settle(page, 700); opened++;
  if (role === "partner") { if (await page.locator("[data-ptask]").count()) bad("運営でない人に、学生に出すボタンが出る"); await page.context().close(); continue; }
  if (!/まだ0件/.test(await page.locator(".planbox .dupnote").first().innerText())) bad("現地の調査が0件の企業に、案内が出ない");
  await page.locator('[data-ptask="rpF1"]').click(); await settle(page, 300); if (!/担当学生がいない/.test(await page.innerText("#dAssign")) || (await page.locator("#asGo").isEnabled())) bad("担当学生がいないのに出せる"); await page.locator("#dAssign [data-asclose]").first().click(); await settle(page, 200);
  await page.click('.pviews [data-pview="goal"]'); await settle(page, 300); await page.locator('#pjList [data-goalpid="pjs1"] [data-recpid]').first().click(); await settle(page, 400);
  const data = () => page.evaluate(() => { for (const k of Object.keys(localStorage)) { try { const v = JSON.parse(localStorage.getItem(k)); if (v?.plan) return v; } catch { /* ほかの値 */ } } return { plan: [], assigns: [] }; });
  const nPlan = d.plan.length; const D = page.locator("#dAssign"); await page.locator('[data-ptask="rpS3"]').click(); await settle(page, 300); opened++;
  if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, "assign-plan.png") });
  const note = D.locator("#asNote"); if (!/^今回は、1人あたり1件です。.*値札/.test(await note.inputValue())) bad(`下書きが違う：${await note.inputValue()}`);   // 残り2件を2人で
  await D.locator("#asN").fill("4"); if (!/1人あたり4件/.test(await note.inputValue())) bad("件数を変えても、下書きが変わらない");
  await note.fill("自分で直した文"); await D.locator("#asN").fill("1"); if ((await note.inputValue()) !== "自分で直した文") bad("人が直した文を、書き換えてしまう");
  await D.locator("#asGo").click(); await settle(page, 200); if (!/帰国の日より後/.test(await D.locator("#asMsg").innerText())) bad("期限が帰国より後でも、知らせない");
  await D.locator("#asGo").click(); await settle(page, 400); if (!/2人に課題を出した/.test(await D.locator("#asMsg").innerText())) bad("課題を出せない");
  { const v = await data(); if (v.plan.length !== nPlan) bad("計画の行が増える"); if (v.assigns.filter((a) => a.plan_item_id === "rpS3").length !== 2) bad("今ある計画の行に付かない"); }
  await D.locator("[data-asclose]").first().click(); await settle(page, 300); if ((await page.locator(".planbox .aslist li").count()) !== 2) bad("計画に、出した課題が並ばない"); if (process.env.SHOT_DIR) await page.locator(".planbox").screenshot({ path: join(process.env.SHOT_DIR, "assign-planbox.png") });
  await page.locator('[data-ptask="rpS3"]').click(); await settle(page, 300); if (await D.locator('input[name="asStu"]:checked').count()) bad("もう出した学生に、はじめから印が付く"); await D.locator("[data-asclose]").first().click(); await settle(page, 200);
  await page.locator(".planbox [data-asok]").first().click(); await settle(page, 300); if (!/済み/.test(await page.locator(".planbox .aslist li").first().innerText()) || (await page.locator(".planbox [data-asok]").count()) !== 1) bad("課題を済みにできない");
  // 報告書の項目から出すときも、似た課題があればその行を使う
  { const b = page.locator(".rmeter [data-rtask]"); let used = false; for (let i = 0; i < await b.count(); i++) { if (!(await b.nth(i).isVisible())) continue; await b.nth(i).click(); await settle(page, 200); const t = await D.locator(".note").first().innerText(); await D.locator("[data-asclose]").first().click(); await settle(page, 200); if (/調査計画の「/.test(t)) { used = true; break; } } if (!used) bad("報告書の項目から出すとき、今ある課題を使わない"); }
  await page.setViewportSize({ width: 390, height: 844 }); await settle(page, 200); await page.locator('[data-ptask="rpS4"]').click(); await settle(page, 300); const over = await D.evaluate((e) => e.scrollWidth - e.clientWidth); if (over > 1) bad(`スマホの幅で横に ${over}px はみ出す`); if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, "assign-sp.png") });
  await page.context().close();
}

// ④ 企業概要の1枚・企業との打ち合わせ・名刺（v45）：ホームのカードから開き、作る・直す・残す・消すまで（文はすべて架空）
for (const role of ["admin", "partner"]) {
  const page = await newPage({ width: 1280, height: 900 }); page.here = `④ ${role} › 企業概要と打ち合わせ`; const bad = (t) => problems.push(`${page.here}：${t}`); const inn = role === "admin";
  const cut = async (q, name) => { if (process.env.SHOT_DIR) await page.locator(q).screenshot({ path: join(process.env.SHOT_DIR, `${name}-${role}.png`) }); };
  await page.goto(`${BASE}/index.html?demo=${role}`, { waitUntil: "networkidle" }); await page.locator("#hTodo").first().waitFor({ timeout: 15000 }); await settle(page);
  if ((await page.locator(".hco").count()) !== 2) bad("ホームに、進行中の2社のカードが出ない"); if (!/打ち合わせの約束が、期限を過ぎている/.test(await page.innerText("#homeRoot"))) bad("期限切れの約束が「今日やること」に出ない"); await cut(".hcos", "home-co");
  await page.locator(".hco", { hasText: "サンプル食品" }).locator("[data-hco]").click(); await page.waitForSelector("#dDetail[open] .cs"); await settle(page, 400); opened++; const D = page.locator("#dDetail"), T = (q) => D.locator(q).innerText();
  for (const w of ["事業：調味料の製造・販売", "強み：", "調査：", "次の一手：期限を過ぎた約束を片づける"]) if (!(await T(".cs")).includes(w)) bad(`1枚に「${w}」が出ない`); await cut("#csBox .cs", "sheet");
  if ((await D.locator("#ncHost, [data-cs=edit], [data-cs=ok]").count()) !== (inn ? 3 : 0)) bad(inn ? "名刺・概要を直すボタンが出ない" : "日本エージェンシーに、名刺か、概要を直すボタンが出ている");
  // 日程：枠を変える → 1つの月だけ変える → 報告会の日
  await D.locator('[data-mk="wd"]').selectOption("3"); await D.locator('[data-cm="slot"]').click(); await settle(page, 200); if (/（金）/.test(await D.locator(".cmmon").innerText()) || !/（水）/.test(await D.locator(".cmmon").innerText())) bad("曜日を変えても、日付が並び直さない");
  await D.locator("[data-cmed]").nth(1).click(); await settle(page, 100); const mv = D.locator("#cmMv"); const ym = (await mv.inputValue()).slice(0, 7); await mv.fill(`${ym}-28`); await D.locator("[data-cmmv]").click(); await settle(page, 200); if (!/28（.）\s*変更した/.test(await D.locator(".cmmon").innerText())) bad("1つの月だけ日を変えられない");
  await D.locator("#cmFin").fill("2020-01-01"); await D.locator('[data-cm="final"]').click(); await settle(page, 150); if (!/今日より後/.test(await T("#cmHost .cmmsg"))) bad("過ぎた日を報告会の日にできる"); const fin = `${new Date().getFullYear() + 1}-02-19`; await D.locator("#cmFin").fill(fin); await D.locator('[data-cm="final"]').click(); await settle(page, 200); if (await D.locator(".cmfin.warn").count() || /日が未定/.test(await T(".cs"))) bad("報告会の日を決めても、未定のまま"); await cut("#cmHost", "meets");
  // 議題と決まったこと：書きかけは閉じても残る → 残す → 次に引き継がれる
  await D.locator('[data-cm="run"]').click(); const R = page.locator("#dRun"); await settle(page, 200); opened++; if (!/サンプルを20個/.test(await R.locator("[data-crag]").first().inputValue())) bad("前の約束が議題に出ない"); await R.locator('[data-cr="save"]').click(); await settle(page, 100); if (!/1つは入れる/.test(await R.locator(".cmmsg").innerText())) bad("決まったことが無くても残せる");
  await R.locator('[data-crd="0"] input[type=text]').fill("見本の価格表を送る"); await page.keyboard.press("Escape"); await settle(page, 150); await D.locator('[data-cm="run"]').click(); await settle(page, 200); if ((await R.locator('[data-crd="0"] input[type=text]').inputValue()) !== "見本の価格表を送る") bad("閉じると、書きかけが消える"); await R.locator("[data-cron]").last().uncheck(); await cut("#dRun", "meet-run");
  await R.locator('[data-cr="save"]').click(); await settle(page, 300); if (await R.isVisible()) bad(`打ち合わせを残せない：${await R.locator(".cmmsg").innerText()}`); if (!/見本の価格表を送る/.test(await D.locator("#cmHost .cmtodo").first().innerText())) bad("決まったことが、済んでいない約束に出ない");
  const n0 = await D.locator("[data-cmdone]").count(); await D.locator("[data-cmdone]").first().click(); await settle(page, 200); if ((await D.locator("[data-cmdone]").count()) !== n0 - 1) bad("「済みにする」を押しても残る");
  if (inn) {
    // 店頭価格からの逆算（No.153）
    { await D.locator("#pbBox summary").click(); for (const [k, v] of Object.entries({ shelf: 214, rate: 5, vat: 7, retail: 40, importer: 25, duty: 12.5, freight: 100 })) await D.locator(`[data-pb="${k}"]`).fill(String(v)); if (!/300円/.test(await D.locator("#pbOut").innerText())) bad("店頭価格からの逆算が 300円にならない"); }
    // 概要：ホームページから下書き → 直して保存 → 確かめた。連絡先は止める
    await D.locator('[data-cs="edit"]').click(); await settle(page, 100); await D.locator('[data-cs="ai"]').click(); await D.locator(".csnote").waitFor({ timeout: 15000 }); if (!/まだ保存していない/.test(await T(".csnote"))) bad("ホームページからの下書きが入らない"); { const was = await D.locator('[data-pf="business"]').inputValue(); if (/デモの下書き/.test(was)) bad("AI の下書きが、書いてある欄を変えてしまう"); const al = D.locator(".csalt li", { hasText: "事業" }); if (!(await al.count())) bad("AI のちがう案が出ない"); else { await cut("#csForm", "sheet-alt"); await al.locator("button").click(); await settle(page, 150); if (!/デモの下書き/.test(await D.locator('[data-pf="business"]').inputValue())) bad("AI の案を選んでも入らない"); await D.locator('[data-pf="business"]').fill(was); } } await D.locator('[data-pf="lead"]').fill("電話 076-123-4567"); await D.locator('[data-cs="save"]').click(); await settle(page, 150); if (!/電話番号/.test(await T("#csForm .cmmsg"))) bad("概要に電話番号が入る");
    await cut("#csForm", "sheet-form"); await D.locator('[data-pf="lead"]').fill("主力はたれ12種"); await D.locator('[data-cs="save"]').click(); await settle(page, 250); if (!/12/.test(await T(".csk em >> nth=0")) || !/下書き/.test(await T(".cst"))) bad("直した概要が出ない"); await D.locator('[data-cs="ok"]').click(); await settle(page, 200); if (!/確認済み/.test(await T(".cst"))) bad("確かめても、下書きのまま");
    // 名刺：写真から読み取る → 残す → 主な窓口は1人 → 2回押して消す
    await D.locator('[data-nc="add"]').click(); await D.locator("#ncFile").setInputFiles(join(site, "img", "logo.png")); await D.locator("#ncFile:enabled").waitFor(); await D.locator('#ncForm .cmmsg[role=alert]:not([hidden])').waitFor({ timeout: 15000 }); if ((await D.locator('[data-ncf="contact_name"]').inputValue()) !== "見本 次郎") bad("名刺の読み取りが欄に入らない"); await D.locator('[data-ncf="email"]').fill("x"); await D.locator('[data-nc="save"]').click(); await settle(page, 150); if (!/メールの形/.test(await T("#ncForm .cmmsg"))) bad("おかしなメールで残せる");
    await D.locator('[data-ncf="email"]').fill("jiro@example.invalid"); await D.locator('[data-ncf="is_main"]').check(); await cut("#ncForm", "card-form"); await D.locator('[data-nc="save"]').click(); await settle(page, 200); if ((await D.locator(".ncl li").count()) !== 2 || (await D.locator(".ncl .tag.nx").count()) !== 1) bad("名刺が2枚にならない・主な窓口が1人にならない"); await D.locator('[data-nc="del"]').first().click(); await settle(page, 100); if ((await D.locator(".ncl li").count()) !== 2) bad("1回押しただけで名刺が消える"); await D.locator('[data-nc="del"]').first().click(); await settle(page, 200); if ((await D.locator(".ncl li").count()) !== 1) bad("名刺を消せない");
    // 紙：A3 横の1枚に収まる
    await page.context().addInitScript(() => { window.print = () => { window.printed = true; }; });   // 印刷の窓は出さず、PDF にして数える
    for (const long of [0, 1]) { if (long) { await D.locator('[data-cs="edit"]').click(); await D.locator('[data-pf="rows"]').fill(Array.from({ length: 6 }, (_, i) => `項目${i}：${"見本の長い内容です。".repeat(15)}`).join("\n")); await D.locator('[data-pf="points"]').fill(Array.from({ length: 4 }, () => "見本の長い特徴".repeat(10)).join("\n")); await D.locator('[data-cs="save"]').click(); await settle(page, 250); }
    const [w] = await Promise.all([page.context().waitForEvent("page"), D.locator('[data-cs="print"]').click()]); await w.waitForFunction(() => window.printed, null, { timeout: 5000 }); const pdf = await w.pdf({ preferCSSPageSize: true, printBackground: true }); const nP = (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length; if (nP !== 1) bad(`A3の印刷が${nP}ページになる${long ? "（内容が多いとき）" : ""}`); if (process.env.SHOT_DIR) writeFileSync(join(process.env.SHOT_DIR, `sheet-a3${long ? "-long" : ""}.pdf`), pdf); await w.close(); }
  }
  await page.setViewportSize({ width: 390, height: 844 }); await settle(page, 300); for (const [q, nm] of [["#dDetail", "企業の画面"], ["html", "ページ"]]) { const o = await page.evaluate((x) => { const e = document.querySelector(x); return e.scrollWidth - e.clientWidth; }, q); if (o > 1) bad(`${nm}：スマホで横にはみ出す ${o}px`); }
  // iPhone の癖をまねる：日付・時刻の欄が、もとから広い（2027-01-01 に企業の画面が横にずれた原因。Chrome では起きない）
  { const r = await page.evaluate(() => { const st = document.createElement("style"); st.textContent = "input[type=date],input[type=time],input[type=month]{min-width:170px}"; document.head.prepend(st); const e = document.querySelector("#dDetail"); e.scrollLeft = 0; const x = { o: e.scrollWidth - e.clientWidth, n: e.querySelectorAll("input[type=time],input[type=date]").length, ox: getComputedStyle(e).overflowX }; st.remove(); return x; });
    if (!r.n) bad("企業の画面：日付・時刻の欄が無い（試験にならない）"); if (r.o > 1 || r.ox !== "hidden") bad(`企業の画面：iPhone で横にずれる（${r.o}px・${r.ox}）`); }
  await D.locator('[data-cm="run"]').click(); await settle(page, 200); const o2 = await page.evaluate(() => { const e = document.querySelector("#dRun"); return e.scrollWidth - e.clientWidth; }); if (o2 > 1) bad(`打ち合わせ：スマホで横にはみ出す ${o2}px`); await page.context().close();
}

// ④ 見込み客（契約の前）でも、企業の画面が開き、企業概要と名刺が使える。毎月の打ち合わせは出ない。編集へは1回で行ける
for (const role of ["admin", "partner"]) {
  const page = await newPage({ width: 1280, height: 900 }); page.here = `④ ${role} › 見込み客の画面`; const bad = (t) => problems.push(`${page.here}：${t}`); const inn = role === "admin"; const D = page.locator("#dDetail");
  await page.goto(`${BASE}/index.html?demo=${role}#projects`, { waitUntil: "networkidle" }); await page.locator('.pviews [data-pview="lead"]').waitFor({ timeout: 15000 }); await page.click('.pviews [data-pview="lead"]'); await settle(page, 300);
  await page.locator('[data-open="pjs4"] h4').click(); if (!(await page.waitForSelector("#dDetail[open] .cs", { timeout: 5000 }).then(() => true, () => false))) { bad("企業の画面でなく、編集の画面が開く"); await page.context().close(); continue; } await settle(page, 300); opened++;
  const c = await D.locator(".cs").innerText(); if (!/商談：個別相談/.test(c) || !/次にやること/.test(c) || /最終報告会|調査：/.test(c)) bad("1枚の下半分が、商談の状況になっていない"); if (await D.locator("#cmHost").count()) bad("契約の前なのに、毎月の打ち合わせが出る"); if ((await D.locator('[data-cs="edit"], [data-nc="add"]').count()) !== (inn ? 2 : 0)) bad(inn ? "概要を作る・名刺を足すボタンが出ない" : "日本エージェンシーに、概要を作るボタンか名刺が出ている");
  if (inn) { await D.locator('[data-cs="edit"]').click(); await D.locator("#csUrl").fill("https://example.com/"); await D.locator('[data-cs="ai"]').click(); await D.locator(".csnote").waitFor({ timeout: 15000 }); await D.locator('[data-cs="save"]').click(); await settle(page, 250); if (!/下書き/.test(await D.locator(".cst").innerText())) bad("見込み客の概要を保存できない"); }
  // 合う展示会：商品（米菓）と国（タイ）から選ばれ、送る文をコピーできる
  await D.locator(".fmls li").first().waitFor({ timeout: 8000 }).catch(() => bad("合う展示会が出ない")); if (!/THAIFEX/.test(await D.locator(".fmls li").first().innerText())) bad("いちばん先に、考えている国の食品の展示会が出ない"); if (process.env.SHOT_DIR) await D.locator("#fmHost").screenshot({ path: join(process.env.SHOT_DIR, `fairs-${role}.png`) });
  // 使えそうな補助金：石川県と保存した運営の画面にだけ、石川県の制度が出る。ほかの県・国内の店づくりは出ない
  { const S = D.locator("#sbHost"); await S.locator("li").first().waitFor({ timeout: 8000 }).catch(() => bad("使えそうな補助金が出ない")); const x = await S.innerText(); if (/北の食品|店づくり/.test(x) || /石川県の制度/.test(x) !== inn || !/対象になるかは、公募ページで確かめる/.test(x)) bad("使えそうな補助金の中身がちがう"); // 人数の条件に合わないもの（見本は60名・20名以下が条件）は並べず、「外したもの」に理由を出す
    if (inn) { if (/小さな会社/.test((await S.locator("li:visible").allInnerTexts()).join())) bad("人数の合わない補助金が並んでいる"); await S.locator("details summary").click(); await settle(page, 150); if (!/20名以下が条件。この企業は60名/.test(await S.locator("details").innerText())) bad("外した補助金の理由が出ない"); }
    else if (/小さな会社/.test(x) && !/従業員の人数（20名以下が条件）/.test(x)) bad("人数の分からない企業に、人数の条件が出ない"); if (process.env.SHOT_DIR) await S.screenshot({ path: join(process.env.SHOT_DIR, `subs-${role}.png`) }); }
  // 出展までの逆算の予定（v50）：目標を選ぶと3つの期限が出る。完了にする・回を変える・紙・やめる
  if (!/目標の展示会を決めると/.test(await D.locator("#rdHost").innerText())) bad("目標が無いときの案内が出ない"); await D.locator('[data-rd="set"]').first().click(); await D.locator(".rds li").first().waitFor({ timeout: 5000 }).catch(() => bad("目標にしても予定が出ない"));
  { const R = D.locator("#rdHost"); if ((await R.locator(".rds li").count()) !== 3 || !/THAIFEX/.test(await R.innerText()) || !/どの回に出るか/.test(await R.innerText())) bad("出展までの予定の中身がちがう"); if (!/目標にしている/.test(await D.locator("#fmHost").innerText())) bad("目標の印が出ない"); await R.locator('[data-rd="done"]').first().click(); await settle(page, 250); if (!/済み/.test(await R.locator(".rds li").first().innerText())) bad("済みにできない"); if (process.env.SHOT_DIR) await R.screenshot({ path: join(process.env.SHOT_DIR, `road-${role}.png`) });
    await R.locator('.rds input[type="date"]').nth(1).fill("2027-01-02"); await R.locator('.rds input[type="date"]').nth(1).dispatchEvent("change"); await settle(page, 250); if (!/期限を直した/.test(await D.locator("#rdMsg").innerText())) bad("期限を直せない"); await R.locator('[data-rd="round"][aria-pressed="false"]').first().click(); await settle(page, 250); if (!/計算し直した/.test(await D.locator("#rdMsg").innerText())) bad("回を変えられない");
    await page.evaluate(() => { window.__o = window.open; window.open = (...a) => { const w = window.__o(...a); w.print = () => { w.printed = true; }; return w; }; }); const [w] = await Promise.all([page.context().waitForEvent("page"), R.locator('[data-rd="print"]').click()]); await w.waitForFunction(() => window.printed, null, { timeout: 5000 }); const pdf = await w.pdf({ preferCSSPageSize: true, printBackground: true }); const nP = (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length; if (nP !== 1) bad(`予定の紙が${nP}ページになる`); if (process.env.SHOT_DIR) writeFileSync(join(process.env.SHOT_DIR, "road.pdf"), pdf); await w.close();
    if (!/の申込（\d{4}年\d+月）に合わせてある/.test(await D.locator('#sbHost').innerText())) bad('補助金の時期が、目標の展示会に合っていない');
    await page.setViewportSize({ width: 390, height: 844 }); await settle(page, 200); const o = await D.evaluate((e) => e.scrollWidth - e.clientWidth); if (o > 1) bad(`予定：スマホで横にはみ出す ${o}px`); if (process.env.SHOT_DIR) await D.locator('#sbHost').screenshot({ path: join(process.env.SHOT_DIR, `subs-sp-${role}.png`) }); if (process.env.SHOT_DIR) await R.screenshot({ path: join(process.env.SHOT_DIR, `road-sp-${role}.png`) }); await page.setViewportSize({ width: 1280, height: 900 }); await settle(page, 200);
    await R.locator('[data-rd="stop"]').click(); await R.locator('[data-rd="stop"]').click(); await settle(page, 250); if (!/目標の展示会を決めると/.test(await R.innerText())) bad("目標をやめられない"); }
  if (process.env.SHOT_DIR) await D.screenshot({ path: join(process.env.SHOT_DIR, `lead-${role}.png`) });
  await page.setViewportSize({ width: 390, height: 844 }); await settle(page, 250); const o = await D.evaluate((e) => e.scrollWidth - e.clientWidth); if (o > 1) bad(`スマホで横にはみ出す ${o}px`); if (process.env.SHOT_DIR) await D.screenshot({ path: join(process.env.SHOT_DIR, `lead-sp-${role}.png`) });
  await D.locator("[data-intake]").click(); await settle(page, 200); { const I = page.locator("#dIntake"); await I.locator('input[name="exp"][value="はじめて"]').check(); await I.locator('input[name="years"][value="3年"]').check(); await I.locator('input[name="fair_wish"][value="出たい"]').check(); if (!/目標の展示会を決める/.test(await I.locator("#itkNow").innerText())) bad("出たい企業に、2年目からのすすめが出ない"); await I.locator('[name="road_fair"]').selectOption("2年目"); if (/目標の展示会を決める/.test(await I.locator("#itkNow").innerText())) bad("2年目を選んだのに、すすめが残る"); const w = await I.evaluate((e) => e.scrollWidth - e.clientWidth); if (w > 1) bad(`受け入れシート：スマホで横にはみ出す ${w}px`); if (process.env.SHOT_DIR) await I.locator(".itks", { hasText: "計画と経験" }).screenshot({ path: join(process.env.SHOT_DIR, `intake-plan-${role}.png`) }); await I.locator(".btn.primary").click(); await settle(page, 300); }
  await page.locator('[data-open="pjs4"] h4').click(); await settle(page, 400); if (!/3年の計画｜経験：はじめて/.test(await D.locator(".itk").innerText())) bad("計画と経験が、企業の画面に出ない"); await D.locator(".dnav [data-dedit]").click(); await settle(page, 300); if (!(await page.locator("#dProject[open] #pjForm").count())) bad("「商談を編集する」で編集の画面が開かない"); 
  // 「全部見る」で、補助金をさがす画面が開き、地域が企業の県になる
  { await page.setViewportSize({ width: 1280, height: 900 }); await page.reload({ waitUntil: "networkidle" }); await page.click('.pviews [data-pview="lead"]'); await settle(page, 300); await page.locator('[data-open="pjs4"] h4').click(); }
  await page.setViewportSize({ width: 1280, height: 900 }); await D.locator("[data-suball]").waitFor({ timeout: 8000 }); await D.locator("[data-suball]").click(); if (!(await page.locator("#subRoot .sbc").first().waitFor({ timeout: 8000 }).then(() => true, () => false)) || !(await page.locator("#sbPref").inputValue())) bad("「全部見る」で、補助金の画面がその県で開かない");
  await page.context().close();
}

// 幅が狭いとき（1100px）の崩れ：確認事項の「期限切れ」が折れない・月1回の共有の入力欄がつぶれない・展示会の印がはみ出さない（2026-12-30）
{
  const page = await newPage({ width: 1100, height: 900 }); page.here = "④ partner › 1100px"; const bad = (t) => problems.push(`${page.here}：${t}`);
  await page.goto(`${BASE}/index.html?demo=partner#projects`, { waitUntil: "networkidle" }); await page.locator('.pviews [data-pview="tasks"]').waitFor({ timeout: 15000 }); await page.click('.pviews [data-pview="tasks"]'); await settle(page, 300);
  const h = await page.evaluate(() => { const b = [...document.querySelectorAll(".ptasks td b")].find((x) => /期限切れ/.test(x.innerText)); return b ? b.getClientRects().length : 0; }); if (h !== 1) bad(`「期限切れ」が${h}行に折れる`);
  await page.click('.pviews [data-pview="month"]'); await settle(page, 300); const w = await page.evaluate(() => Math.min(...[...document.querySelectorAll(".monask input,.monask select")].map((x) => x.getBoundingClientRect().width))); if (w < 120) bad(`月1回の共有の入力欄がつぶれる（${Math.round(w)}px）`);
  await page.evaluate(() => { location.hash = "#fairs"; }); await page.locator(".fair .tag").first().waitFor({ timeout: 15000 }); await settle(page, 300); const o = await page.evaluate(() => [...document.querySelectorAll(".fair")].filter((f) => f.offsetParent && [...f.querySelectorAll(".tag")].some((t) => t.getBoundingClientRect().right > f.getBoundingClientRect().right + 1)).length); if (o) bad(`展示会の印が${o}件はみ出す`);
  opened++; await page.context().close();
}

// ③-0 社内ツールを使った端末：パスワードの欄は、番号を入れてから出す（ブラウザが社内ツールのメールを入れないように・受付表 No.67）
{
  const page = await newPage({ width: 390, height: 844 });
  page.here = "③-0 社内ツールを使った端末のログイン";
  await page.goto(`${BASE}/student/index.html?demo`, { waitUntil: "networkidle" });
  if (!(await page.locator("#lPw").count())) problems.push("③-0：学生の端末で、パスワードの欄がはじめから出ていない");
  await page.evaluate(() => localStorage.setItem("itaku:staff", "1"));
  await page.reload({ waitUntil: "networkidle" });
  await settle(page, 600);
  if (await page.locator("#lPw").count()) problems.push("③-0：番号を入れる前に、パスワードの欄が出ている");
  await page.fill("#lNo", "a@example.invalid");
  if (await page.locator("#lPw").count()) problems.push("③-0：メールアドレスで、パスワードの欄が出た");
  await page.fill("#lNo", "");
  await page.type("#lNo", "2400001");
  if ((await page.inputValue("#lNo")) !== "2400001" || !(await page.locator("#lPw").isVisible())) problems.push("③-0：番号を入れても、パスワードの欄が出ない");
  await page.fill("#lPw", "demo-only-pass");
  await page.press("#lPw", "Enter");
  await settle(page, 1200);
  if (!(await page.locator("#p1, #tabbar").count())) problems.push("③-0：ログインできない");
  await page.close();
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
  // 自動のお知らせ（v43）を押すと #report で開く：ほかのタブを見ていても、本日の活動報告が画面の上に来る
  { page.here = "③ お知らせから開く"; await page.click('#tabbar [data-tab="learn"]'); await settle(page, 200); await page.evaluate(() => { location.hash = "#report"; }); await settle(page, 400);
    const y = await page.evaluate(() => document.querySelector("#repCard")?.getBoundingClientRect().top ?? null); if (y === null || y < -5 || y > 500) problems.push(`③ お知らせから開く：本日の活動報告が画面の上に来ない（${y}）`);
    if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, "student-report.png") }); opened++; }
  // いちばんせまい幅（360px）で、文字「標準」「とても大きい」のどちらでも、横にはみ出さない
  { const vp = page.viewportSize(); await page.setViewportSize({ width: 360, height: 800 });
    for (const size of ["", "xl"]) { await page.evaluate((f) => { document.documentElement.dataset.fontsize = f; }, size);
      for (const t of [...tabs, "acct"]) { page.here = `③ 幅360・文字${size || "標準"} ${t}`; await page.click(t === "acct" ? "#acct" : `#tabbar [data-tab="${t}"]`); await settle(page, 300); opened++;
        const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 1) problems.push(`③：幅360・文字「${size || "標準"}」の「${t}」が横に ${over}px はみ出す`); } }
    await page.evaluate(() => { delete document.documentElement.dataset.fontsize; }); await page.setViewportSize(vp); }
  page.here = "③ 課題の聞き方・まとめ方";
  { let ok = false; for (const t of await page.$$eval("#tabbar [data-tab]", (els) => els.map((e) => e.dataset.tab))) { await page.click(`#tabbar [data-tab="${t}"]`); await settle(page, 400); if (await page.locator("#taskCard .howto").count()) { ok = /輸入できるか/.test(await page.innerText("#taskCard")); await shot(page, "student-task"); break; } }
    if (!(await page.locator("#taskCard .purpose").count())) problems.push("③：課題に「この調査で決めること」が出ない"); if (!ok) problems.push("③：いま取り組む課題に、型の「聞くこと・見ること」が出ない"); opened++; }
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
  // 順番を待たずに、どの課題の記録かを選べる（v40）
  page.here = "③ この先の課題から記録する";
  for (const t of ["tasks", "task", "plan"]) if (await page.locator(`#tabbar [data-tab="${t}"]`).count()) { await page.click(`#tabbar [data-tab="${t}"]`); await settle(page, 300); if (await page.locator("[data-recgo]").count()) break; }
  if (!(await page.locator("[data-recgo]").count())) problems.push("③：この先の課題に「この課題で記録する」が無い");
  else {
    await page.evaluate(() => document.querySelectorAll("#taskCard details").forEach((d) => { d.open = true; })); const key = await page.getAttribute("[data-recgo]", "data-recgo");
    await page.click("[data-recgo]"); await settle(page, 400);
    if ((await page.inputValue("#rTask")) !== key) problems.push("③：選んだ課題が、記録の画面に入らない");
    await page.selectOption("#rTask", "rpD4"); await settle(page, 300); if (!(await page.locator("#mVen").count())) problems.push("③：打ち合わせの課題を選んでも、打ち合わせの欄が出ない"); if (!/事務局につなぐ/.test(await page.locator(".recguide").textContent())) problems.push("③：小売店との打ち合わせに、約束しない注意が出ない"); await page.selectOption("#rTask", "rpD3"); await settle(page, 200); if (/事務局につなぐ/.test(await page.locator(".recguide").textContent())) problems.push("③：消費者への聞き取りにも、約束しない注意が出ている");
    await page.selectOption("#rTask", "none:pjD1"); await settle(page, 300); await page.fill("#rText", "今日は打ち合わせを行いました。"); await settle(page, 200);
    if (!/活動報告の内容かもしれません/.test(await page.innerText("#rQual"))) problems.push("③：活動報告に見える文で知らせが出ない"); await shot(page, "student-rectask");
    await page.fill("#rText", ""); await page.selectOption("#rTask", "rpD1"); await settle(page, 900);
  }
  opened++;
  page.here = "③ ホームの「すぐ記録する」";
  await page.click('#tabbar [data-tab="home"]'); await settle(page, 500);
  // 今週の目安（v40）：ホームに出て、「記録する」でその課題が選ばれた記録の画面が開く
  if (!/あと\s*\d+\s*(件|人)/.test(await page.innerText(".card.week"))) problems.push("③：ホームに今週の目安が出ない"); await shot(page, "student-home");
  { const k = await page.getAttribute(".card.week [data-recgo]", "data-recgo"); await page.click(".card.week [data-recgo]"); await settle(page, 400); if ((await page.inputValue("#rTask")) !== k) problems.push("③：今週の目安の「記録する」で、課題が選ばれない"); await page.click('#tabbar [data-tab="home"]'); await settle(page, 400); }
  await page.click('[data-quick="memo"]'); await settle(page, 500);
  if (!(await page.locator("#rText").count())) problems.push("③：ホームの「メモ」から記録の画面が開かない");
  page.here = "③ 記録の下書き";
  await page.fill("#rText", "見本：スーパーで日本のみそは3種類だけでした。");
  await page.waitForTimeout(1200);
  await login();
  if (!(await page.locator("#draftNote .draftnote").count())) problems.push("③：開き直したとき、ホームに下書きの知らせが出ない");
  await page.click('#tabbar [data-tab="record"]'); await settle(page, 800);
  if ((await page.inputValue("#rText")) !== "見本：スーパーで日本のみそは3種類だけでした。") problems.push("③：開き直したとき、記録の下書きが戻らない");
  // 足りないものがあれば1回だけ止まり、もう一度押すと送れる（v39）
  await shot(page, "student-quality");
  if (!/足すと、そのまま使えます/.test(await page.innerText("#rQual"))) problems.push("③：足りないものが出ない");
  await page.click('[data-rc="save"]'); await settle(page, 600);
  if (!/まだ入っていないもの/.test(await page.innerText("#recCard")) || !(await page.locator("#rText").count())) problems.push("③：足りないものがあるのに、1回目で止まらない");
  await page.click('[data-rc="save"]'); await settle(page, 1500);
  await login();
  if (await page.locator("#draftNote .draftnote").count()) problems.push("③：送ったあとも下書きの知らせが残る");
  opened++;
  // 読み取った値段の確認と、聞いた人の年代・性別（受付表 No.194・193）
  page.here = "③ 写真の値段の確認";
  await page.click('#tabbar [data-tab="record"]'); await settle(page, 500); if (await page.locator('[data-geo="no"]').count()) { await page.click('[data-geo="no"]'); await settle(page, 200); }
  await page.selectOption("#rTask", "rpD2"); await settle(page, 200); await page.setInputFiles("#rPhoto", [{ name: "t.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64") }]); await settle(page, 300);
  await page.fill("#rStore", "見本の店"); await page.click('[data-rc="save"]'); await settle(page, 1200);
  if (!(await page.locator(".rbcheck").count())) problems.push("③：写真を送る前に、読み取った値段の確認が出ない");
  else {
    for (const w of [390, 320]) { await page.setViewportSize({ width: w, height: 800 }); await settle(page, 200); const o = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) problems.push(`③ 値段の確認：${w}px で横に ${o}px はみ出す`); } await page.setViewportSize({ width: 390, height: 844 });
    await page.fill('.rbcheck [data-k="price"]', "9999999"); await settle(page, 150); if (!/桁が違う/.test(await page.innerText(".rbal"))) problems.push("③：桁がおかしい値段に注意が出ない"); await shot(page, "student-price-check");
    await page.fill('.rbcheck [data-k="price"]', "189"); await page.click('[data-rb="ok"]'); await settle(page, 1200); if (await page.locator("#recBoxCard").count()) problems.push("③：確認した写真が送られない");
  }
  await page.selectOption("#rTask", "rpD3"); await settle(page, 200); if (!(await page.locator("#rAge").count())) problems.push("③：消費者の聞き取りで、年代の欄が出ない");
  opened++;
  // 立替の記録（v53・受付表 No.231）：撮るだけで送れる。読めなかったときだけ金額を入れる
  page.here = "③ 立替の記録";
  await page.click('#tabbar [data-tab="home"]'); await settle(page, 400);
  if (!/再提出の立替が1件/.test(await page.innerText("#main"))) problems.push("③：再提出の立替が、ホームに出ない");
  await page.click(".expgo"); await settle(page, 400); await shot(page, "student-expense");
  const png = { name: "r.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64") };
  await page.setInputFiles("#exPhoto", [png, png]); await settle(page, 2200); await shot(page, "student-expense-sent");
  if ((await page.locator(".exnew .exrow").count()) !== 2 || (await page.locator(".exnew .exam").count()) !== 1) problems.push("③：レシート2枚が届かない、または金額の欄が1つでない");
  await page.fill(".exam input", "abc"); await page.click(".exam button"); if (!(await page.locator(".exam").count())) problems.push("③：金額でない文字が送れてしまう");
  await page.fill(".exam input", "４０"); await page.click(".exam button"); await settle(page, 300); if (await page.locator(".exam").count()) problems.push("③：金額を入れても、入力待ちのまま");
  await page.click('[data-ex="none"]'); await settle(page, 200); await page.click("#exForm .primary"); await settle(page, 200); if (!/まだ入っていません/.test(await page.innerText("#exForm"))) problems.push("③：空のまま送れてしまう"); await shot(page, "student-expense-form");
  await page.fill("#exWhy", "券売機"); await page.fill("#exAm", "30"); await page.fill("#exWh", "電車"); await page.click("#exForm .primary"); await settle(page, 300); if (await page.locator("#exForm").count()) problems.push("③：レシートなしの立替が送れない");
  for (const w of [390, 320]) { await page.setViewportSize({ width: w, height: 800 }); await settle(page, 200); const o = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) problems.push(`③ 立替：${w}px で横に ${o}px はみ出す`); } await page.setViewportSize({ width: 390, height: 844 });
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
