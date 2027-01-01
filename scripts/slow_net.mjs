// 遅い回線・電波が弱いときの確かめ：cd scripts && node slow_net.mjs
// 本物の Supabase にはつながない。通信1回に DELAY ミリ秒かかる、にせの返事をする部品（下の STUB）に差し替えて開く。
//   ④ 社内ツール：ホームが出るまでの時間。通信を順番に待つ作りに戻ると、上限を超えて失敗する
//   ③ 学生アプリ：電波が無いときに開いても、ログアウトしない。電波が戻ったら、そのまま開ける
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";

const DELAY = 200, FILE = 150, LIMIT = 2600;   // 通信1回 200ms（海外の携帯の回線くらい）・ホームが出るまでの上限
const ROOT = new URL("..", import.meta.url).pathname;
const site = mkdtempSync(join(tmpdir(), "kim-slow-"));
cpSync(join(ROOT, "app"), site, { recursive: true });
writeFileSync(join(site, "config.js"), 'window.APP_CONFIG = { supabaseUrl: "https://stub.invalid", supabaseAnonKey: "stub" };\n');
const STUB = `
const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const L = (window.__net = { n: 0, log: [], out: 0, offline: new URLSearchParams(location.search).has('off') });
const ONE = { students: { id: 'st1', login_no: '2400001', display_name: '学生A（架空）', nickname: '', return_date: null, timezone: 'Asia/Bangkok' } };
const ROWS = { members: [{ email: 'a@example.invalid', name: '見本', role: 'admin', active: true }], projects: [{ id: 'p1', client_name: 'サンプル食品（架空）', stage: '調査中', country: 'タイ', fiscal_year: 2026, survey_type: null, updated_at: '2026-12-01' }], project_steps: [], project_tasks: [] };
const q = (name) => { let one = false; const run = async () => { L.n++; const t0 = performance.now(); await wait(${DELAY}); L.log.push([name, Math.round(t0), Math.round(performance.now())]); if (L.offline) return { data: null, error: { message: 'TypeError: Failed to fetch' }, count: null }; return { data: one ? ONE[name] || null : ROWS[name] || [], error: null, count: 0 }; };
  const p = new Proxy({}, { get: (_t, k) => (k === 'then' ? (a, b) => run().then(a, b) : (...x) => { if (k === 'single' || k === 'maybeSingle') one = true; return p; }) }); return p; };
export const createClient = () => ({ from: q, rpc: (n) => q('rpc/' + n), functions: { invoke: () => q('fn') }, storage: { from: () => ({ createSignedUrls: async () => ({ data: [] }) }) },
  auth: { getSession: async () => (L.offline && new URLSearchParams(location.search).get('off') === '2' ? { data: { session: null }, error: { name: 'AuthRetryableFetchError', message: 'Failed to fetch' } } : { data: { session: { user: { id: 'u1', email: 'a@example.invalid', user_metadata: {} } } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signOut: async () => { L.out++; return { error: null }; } } });`;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const server = createServer((req, res) => {
  let file = join(site, normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, ""));
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!file.startsWith(site) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
  setTimeout(() => { res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }); res.end(readFileSync(file)); }, FILE);   // ファイルを読むのにも少しかかる
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const BASE = `http://127.0.0.1:${server.address().port}`;
const exe = [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium"].find((p) => p && existsSync(p));
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const bad = []; const open = async (path, w = 1280, keep = {}) => {
  const page = await (await browser.newContext({ viewport: { width: w, height: 844 }, locale: "ja-JP", serviceWorkers: "block" })).newPage(); await page.addInitScript((k) => { for (const [a, b] of Object.entries(k)) if (!localStorage.getItem(a)) localStorage.setItem(a, b); }, keep);
  await page.route((u) => !u.href.startsWith(BASE), (r) => (/supabase-js/.test(r.request().url()) ? r.fulfill({ status: 200, contentType: "text/javascript", headers: { "access-control-allow-origin": "*" }, body: STUB }) : r.fulfill({ status: 200, body: "" })));
  page.on("pageerror", (e) => bad.push(`${path}：画面の中の例外：${e.message}`)); await page.goto(BASE + path, { waitUntil: "commit" }); return page;
};

// ④ 社内ツールのホーム
{
  const page = await open("/index.html", 1280, { "sb-stub-auth-token": "{}", "itaku:role": '"admin"' });
  const at = (f, a) => page.waitForFunction(f, a, { timeout: 30000 }).then(() => page.evaluate(() => Math.round(performance.now())));
  const first = await at(() => /締切が近い自治体案件/.test(document.querySelector("#homeRoot")?.innerText || "")); const done = await at(() => /今日の確認はありません|今日対応する|優先して確認する/.test(document.querySelector("#homeRoot")?.innerText || "") && !/読み込み中/.test(document.querySelector("#homeRoot").innerText));
  const net = await page.evaluate(() => window.__net); const steps = []; for (const [, s, e] of [...net.log].sort((a, b) => a[1] - b[1])) if (!steps.length || s >= steps.at(-1) - 5) steps.push(e);
  console.log(`社内ツールのホーム：最初に見える ${first}ms・今日やることがそろう ${done}ms・通信 ${net.n}回（順番待ち ${steps.length}段）`);
  // ログインした端末には印が付き、その端末の調査アプリは、番号を入れるまでパスワードの欄を出さない（受付表 No.67）
  if ((await page.evaluate(() => localStorage.getItem("itaku:staff"))) !== "1") bad.push("社内ツールにログインしても、調査アプリのための印（itaku:staff）が付かない");
  if (done > LIMIT) bad.push(`ホームがそろうまで ${done}ms（上限 ${LIMIT}ms）`);
}
// ③ 学生アプリ：電波が無いとき（1＝ログインの期限の中・2＝期限が切れていて、更新もできない）
for (const k of [1, 2]) {
  const page = await open(`/student/index.html?off=${k}`, 390); await page.waitForFunction(() => window.__net && !/読み込/.test(document.querySelector("#main")?.innerText || "読み込"), null, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(900);
  const t = await page.evaluate(() => document.querySelector("#main").innerText.replace(/\s+/g, " ").slice(0, 200)); const out = await page.evaluate(() => window.__net.out); console.log(`学生アプリ（電波なし${k}）：ログアウト ${out}回｜${t}`);
  if (out) bad.push("電波が無いだけで、ログアウトさせている"); if (/学生用ではない/.test(t)) bad.push("電波が無いのに「学生用ではない」と出している"); if (!/もう一度読み込む/.test(t)) bad.push("「もう一度読み込む」が無い");
  if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, `weak-${k}.png`) });
  if (!bad.length) { await page.evaluate(() => { window.__net.offline = false; window.dispatchEvent(new Event("online")); }); await page.waitForFunction(() => /活動報告/.test(document.querySelector("#main").innerText), null, { timeout: 8000 }).catch(() => bad.push("電波が戻っても、ホームが開かない")); }
}
await browser.close(); server.close(); rmSync(site, { recursive: true, force: true });
console.log(bad.length ? "問題：\n- " + bad.join("\n- ") : "問題なし"); process.exit(bad.length ? 1 : 0);
