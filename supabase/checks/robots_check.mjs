// 自動の見張りが、相手のサイトの「自動で読まないで」（robots.txt）を守るか：node supabase/checks/robots_check.mjs
// にせの返事で確かめる（本物のサイトは開かない）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BOT, UA, gate, robotsAllow } from '../../scripts/robots.mjs';
let n = 0; const t = async (name, f) => { await f(); n += 1; console.log('OK', name); };

await t('決まりの読み方：長く当てはまるものが勝つ・* と $・自分あてを先に使う', () => {
  assert.ok(robotsAllow('User-agent: *\nDisallow: /a\nAllow: /a/b', '/a/b/c'));
  assert.ok(!robotsAllow('User-agent: *\nDisallow: /*.php$', '/x/y.php')); assert.ok(robotsAllow('User-agent: *\nDisallow: /*.php$', '/x/y.php5'));
  assert.ok(robotsAllow('User-agent: *\nDisallow:', '/')); assert.ok(robotsAllow('User-agent: Googlebot\nDisallow: /', '/'));
  assert.ok(!robotsAllow(`User-agent: *\nAllow: /\nUser-agent: ${BOT}\nDisallow: /`, '/')); assert.ok(!robotsAllow('User-agent: a\nUser-agent: *\nDisallow: /q?x=1', '/q?x=1'));
  assert.ok(robotsAllow('<html>見つかりません</html>', '/')); assert.match(UA, new RegExp(BOT), '名乗る名前と、決まりを探す名前が同じ');
});
const fake = (map) => { const seen = []; const f = async (u, o) => { seen.push([String(u), o?.headers?.['User-Agent']]); const r = map[String(u)]; if (r instanceof Error) throw r; return r ? new Response(r[1], { status: r[0] }) : new Response('', { status: 404 }); }; return { f, seen }; };
await t('サイトごとに1回だけ robots.txt を読み、断られた所は開かない', async () => {
  const { f, seen } = fake({ 'https://a.example.jp/robots.txt': [200, 'User-agent: *\nDisallow: /secret/'] }); const ok = gate(f);
  assert.equal(await ok('https://a.example.jp/kobo.html'), true); assert.equal(await ok('https://a.example.jp/secret/x.html'), false); assert.equal(await ok('https://a.example.jp/kobo.html?x=1'), true);
  assert.equal(seen.length, 1); assert.equal(seen[0][1], UA);
});
await t('robots.txt が無ければ（404）読んでよい', async () => { assert.equal(await gate(fake({}).f)('https://b.example.jp/x'), true); });
await t('確かめられないとき（混雑・つながらない）は、その日は読まない', async () => {
  for (const r of [[503, ''], [429, ''], new Error('timeout')]) assert.equal(await gate(fake({ 'https://c.example.jp/robots.txt': r }).f)('https://c.example.jp/x'), false);
});
await t('入ることを断っているサイト（401・403）も、読まない', async () => { for (const s of [401, 403]) assert.equal(await gate(fake({ 'https://d.example.jp/robots.txt': [s, ''] }).f)('https://d.example.jp/x'), false); });
await t('https でない・おかしい URL は読まない', async () => { const ok = gate(fake({}).f); for (const u of ['', 'ftp://a.example.jp/x', 'javascript:alert(1)']) assert.equal(await ok(u), false, u); });
await t('公開のページを読む自動の処理は、3つとも門を通る', () => {
  for (const s of ['crawl', 'check_links', 'fair_status']) { const src = readFileSync(new URL(`../../scripts/${s}.mjs`, import.meta.url), 'utf8'); assert.match(src, /from '\.\/robots\.mjs'/, s); assert.match(src, /gate\(\)/, s); assert.ok(!/const UA =/.test(src), `${s}：名乗る名前は1か所だけ`); }
});
console.log(`${n}本すべて通った`);
