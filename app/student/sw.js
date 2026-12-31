// 学生アプリの通知（Web プッシュ）と、電波が無いときに画面を開くための控えを受け持つ
// 控えるのは画面のファイルだけ（学生の情報・Supabase との通信には触らない）。ふだんは必ずネットの新しい版を使い、つながらないときだけ控えを使う
// ロック画面に企業名や課題が出ないよう、決まった文だけを出す
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// 届くのは種類だけ（中身なし＝課題）。report：きょうの報告がまだ／gap：2日以上続けて報告がない
const KINDS = {
  task: { body: '運営から新しい課題が届きました。アプリを開いて確認してください。', tag: 'crossborder-assignment', url: './#tasks' },
  report: { body: '本日の活動報告がまだです。1分ほどで終わります。お休みの日は「本日は休み」を押すだけです。', tag: 'crossborder-report', url: './#report' },
  gap: { body: '活動報告がしばらく届いていません。お変わりないでしょうか。お休みの日も「本日は休み」を送ってください。', tag: 'crossborder-report', url: './#report' },
};
const kindOf = (data) => { try { return KINDS[data.json().k] || KINDS.task; } catch { return KINDS.task; } };

self.addEventListener('push', (e) => {
  const k = e.data ? kindOf(e.data) : KINDS.task;
  e.waitUntil(self.registration.showNotification('CrossBorder for Student', {
    body: k.body,
    icon: '../img/student-192.png',
    badge: '../img/student-192.png',
    tag: k.tag,   // 続けて届いても1つにまとめる
    renotify: true,
    data: { url: k.url },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './#tasks', self.registration.scope).href;
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) {
      if (c.url.startsWith(self.registration.scope) && 'focus' in c) { await c.focus(); if ('navigate' in c) await c.navigate(url).catch(() => {}); return; }
    }
    await self.clients.openWindow(url);
  })());
});

/* ---------- 電波が無いときの控え ---------- */
const SHELL = 'cb-shell-', EVERY = 12 * 3600e3, WAIT = 6000;
const CDN = 'cdn.jsdelivr.net';
const fromShell = new Set();   // 控えで開いた画面。残りのファイルも控えから出す（新しい版と混ぜない）
const DONE = self.registration.scope + '__kept';   // 全部そろった印。途中で切れた控えは使わない
const latest = async () => { for (const k of (await caches.keys()).filter((x) => x.startsWith(SHELL)).sort((a, b) => Number(b.slice(SHELL.length)) - Number(a.slice(SHELL.length)))) if (await (await caches.open(k)).match(DONE)) return k; return ''; };
// 開けた画面のファイルを、ひとまとまりで控える。1つでも取れなければ、前の控えを残す
async function keep(page, urls) {
  const old = await latest(); if (old && Date.now() - Number(old.slice(SHELL.length)) < EVERY) return;
  const name = SHELL + Date.now(); const c = await caches.open(name);
  try {
    await Promise.all(urls.map(async (u) => { const r = await fetch(u, { cache: 'no-cache', mode: new URL(u).origin === self.location.origin ? 'same-origin' : 'cors', credentials: 'omit' }); if (!r.ok) throw new Error(u); await c.put(u === page ? self.registration.scope : u, r); })); await c.put(DONE, new Response('1'));
  } catch { await caches.delete(name); return; }
  for (const k of await caches.keys()) if (k.startsWith(SHELL) && k !== name) await caches.delete(k);
}
self.addEventListener('message', (e) => { if (e.data?.t === 'keep' && Array.isArray(e.data.urls)) e.waitUntil(keep(e.data.page, e.data.urls)); });

const hit = async (key) => { const k = await latest(); return k ? (await caches.open(k)).match(key) : undefined; };
async function openPage(e) {
  const t = new AbortController(); const timer = setTimeout(() => t.abort(), WAIT);
  try { return await fetch(e.request, { signal: t.signal }); }
  catch (err) { const r = await hit(self.registration.scope); if (!r) { if (t.signal.aborted) return fetch(e.request); throw err; } if (e.resultingClientId) fromShell.add(e.resultingClientId); return r; }
  finally { clearTimeout(timer); }
}
async function openFile(e) {
  if (fromShell.has(e.clientId)) { const r = await hit(e.request.url); if (r) return r; }
  try { return await fetch(e.request); } catch (err) { const r = await hit(e.request.url); if (r) return r; throw err; }
}
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return; const u = new URL(e.request.url);
  if (e.request.mode === 'navigate') { if (e.request.url.startsWith(self.registration.scope)) e.respondWith(openPage(e)); return; }
  if (u.origin === self.location.origin || u.host === CDN) { e.respondWith(openFile(e)); return; }
  if (fromShell.has(e.clientId) && u.host === 'fonts.googleapis.com') e.respondWith(new Response('', { headers: { 'content-type': 'text/css' } }));   // 文字の飾りを待って、画面が白いままにならないように
});
