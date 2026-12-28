// 学生アプリの通知（Web プッシュ）だけを受け持つ。ページの保存（オフライン）はしない
// ロック画面に企業名や課題が出ないよう、決まった文だけを出す
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// 届くのは種類だけ（中身なし＝課題）。report：きょうの報告がまだ／gap：2日以上続けて報告がない
const KINDS = {
  task: { body: '運営から新しい課題が届きました。アプリを開いて確かめてください。', tag: 'crossborder-assignment', url: './#tasks' },
  report: { body: '本日の活動報告がまだです。1分ほどで終わります。お休みの日は「本日は休み」を押すだけです。', tag: 'crossborder-report', url: './#report' },
  gap: { body: '活動報告がしばらく届いていません。お変わりないでしょうか。お休みの日も「本日は休み」を送ってください。', tag: 'crossborder-report', url: './#report' },
};
const kindOf = (data) => { try { return KINDS[data.json().k] || KINDS.task; } catch { return KINDS.task; } };

self.addEventListener('push', (e) => {
  const k = e.data ? kindOf(e.data) : KINDS.task;
  e.waitUntil(self.registration.showNotification('CrossBorder for Student', {
    body: k.body,
    icon: '../img/icon-192.png',
    badge: '../img/icon-192.png',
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
