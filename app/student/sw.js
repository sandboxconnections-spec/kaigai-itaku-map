// 学生アプリの通知（Web プッシュ）だけを受け持つ。ページの保存（オフライン）はしない
// 通知は中身なしで届く。ロック画面に企業名や課題が出ないよう、決まった文だけを出す
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  e.waitUntil(self.registration.showNotification('CrossBorder for Student', {
    body: '運営から新しい課題が届きました。アプリを開いて確かめてください。',
    icon: '../img/icon-192.png',
    badge: '../img/icon-192.png',
    tag: 'crossborder-assignment',   // 続けて届いても1つにまとめる
    renotify: true,
    data: { url: './#tasks' },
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
