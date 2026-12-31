// 社内ツールを速く開くための「先に読むファイル」の一覧（app/index.html）を、いまの import から作る
//   node scripts/preload.mjs         … 一覧がずれていないか確かめる（CI）
//   node scripts/preload.mjs --write … 書き直す
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
const APP = join(new URL("..", import.meta.url).pathname, "app");
const deps = (f) => [...readFileSync(f, "utf8").matchAll(/^\s*(?:import|export)\s[^;]*?from\s*'(\.[^']+)'/gm)].map((m) => join(dirname(f), m[1])).filter(existsSync);
const walk = (roots) => { const seen = new Set(), go = (f) => { if (seen.has(f)) return; seen.add(f); deps(f).forEach(go); }; roots.forEach((r) => go(join(APP, r))); return [...seen].map((f) => relative(APP, f)); };
const first = walk(["app.js"]), home = walk(["home.js", "projects.js", "ec.js"]).filter((f) => !first.includes(f));
// ログインの部品（Supabase）も、app.js を読み終わるのを待たずに取りに行く
const cdn = readFileSync(join(APP, "app.js"), "utf8").match(/import\('(https:\/\/cdn\.jsdelivr\.net\/[^']+)'\)/)?.[1];
const block = `<!-- preload:start（scripts/preload.mjs --write で作る。手で直さない） -->
${first.map((f) => `<link rel="modulepreload" href="${f}">`).join("\n")}
<link rel="preload" as="fetch" href="data/japan.json" crossorigin="anonymous">
<script>
// ログインの部品と、（ログインが残っているときだけ）ホームで使うファイルも先に読む。順番待ちを無くす。デモ版では読まない
try { var pre = function (f) { var l = document.createElement('link'); l.rel = 'modulepreload'; l.crossOrigin = 'anonymous'; l.href = f; document.head.appendChild(l); }, cfg = window.APP_CONFIG || {};
if (cfg.supabaseUrl && !new URLSearchParams(location.search).has('demo')) { pre(${JSON.stringify(cdn)}); if (/^#?(home|projects)?$/.test(location.hash) && Object.keys(localStorage).some(function (k) { return /^sb-.*-auth-token/.test(k); })) ${JSON.stringify(home)}.forEach(pre); } } catch (e) { /* 使えない端末では、ふつうに読む */ }
</script>
<!-- preload:end -->`;
const P = join(APP, "index.html"), html = readFileSync(P, "utf8"), re = /<!-- preload:start[\s\S]*?<!-- preload:end -->/;
if (process.argv.includes("--write")) { writeFileSync(P, re.test(html) ? html.replace(re, () => block) : html.replace('<script src="config.js"></script>\n', (m) => m + block + "\n")); console.log(`書いた：最初 ${first.length}本・ホーム ${home.length}本`); }
else if (html.match(re)?.[0] !== block) { console.error("先に読むファイルの一覧が、いまの import とずれている。node scripts/preload.mjs --write で直す"); process.exit(1); } else console.log(`一覧はそろっている：最初 ${first.length}本・ホーム ${home.length}本`);
