// 自動の見張り（GitHub Actions）が公開のページを読むときの門：相手のサイトの「自動で読まないで」（robots.txt）を守る
// 社内ツールの「企業のホームページを読む」（ocr-extract の robotsAllow）と同じ読み方。試験：supabase/checks/robots_check.mjs
export const BOT = 'itaku-map-checker';
export const UA = `Mozilla/5.0 (compatible; ${BOT}/1.0; +https://github.com/)`;

/** 自分あての決まりがあればそれを、無ければ * の決まりを使う。いちばん長く当てはまるものが勝つ */
export function robotsAllow(txt, path, me = BOT) {
  const groups = []; let open = false;
  for (const line of String(txt || '').split(/\r?\n/)) {
    const m = line.replace(/#.*/, '').match(/^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*$/i); if (!m) continue; const k = m[1].toLowerCase();
    if (k === 'user-agent') { if (!open) groups.push({ ua: [], rules: [] }); groups[groups.length - 1].ua.push(m[2].toLowerCase()); open = true; } else { open = false; if (groups.length && m[2]) groups[groups.length - 1].rules.push([k === 'allow', m[2]]); }
  }
  const mine = groups.filter((g) => g.ua.some((x) => x && x !== '*' && me.toLowerCase().includes(x))); const use = (mine.length ? mine : groups.filter((g) => g.ua.includes('*'))).flatMap((g) => g.rules);
  let best = -1, ok = true;
  for (const [allow, rule] of use) { const re = new RegExp('^' + rule.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$(?!$)/g, '\\$')); if (re.test(path) && (rule.length > best || (rule.length === best && allow))) { best = rule.length; ok = allow; } }
  return ok;
}

/** 開いてよいかを答える関数を作る。サイトごとに1回だけ robots.txt を読む。無ければ（404）よい。断られた・確かめられないときは、その日は開かない */
export function gate(f = fetch) {
  const by = new Map();
  const read = async (origin) => {
    try { const r = await f(`${origin}/robots.txt`, { headers: { 'User-Agent': UA, Accept: 'text/plain' }, redirect: 'follow', signal: AbortSignal.timeout(20000) }); if (r.ok) return await r.text(); await r.body?.cancel(); return [404, 410].includes(r.status) ? '' : null; } catch { return null; }
  };
  return async (url) => {
    let u; try { u = new URL(url); } catch { return false; } if (!/^https?:$/.test(u.protocol)) return false;
    if (!by.has(u.origin)) by.set(u.origin, read(u.origin)); const txt = await by.get(u.origin);
    return txt !== null && robotsAllow(txt, u.pathname + u.search);
  };
}
