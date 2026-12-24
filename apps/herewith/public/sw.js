// Notification delivery only. Do not cache signed-in screens or intercept DFE requests.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('push', event => {
  let data;
  try { data = event.data?.json(); } catch {}
  // Always show a visible notification, even when a sender omits the payload.
  const body = typeof data?.body === 'string' && data.body.length <= 160
    ? data.body : 'Open Herewith to review your updates.';
  event.waitUntil(self.registration.showNotification('Herewith', {
    body, icon: '/herewith-192.png'
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const app = windows.find(client => {
      const url = new URL(client.url);
      return url.origin === self.location.origin && url.pathname === '/' && client.frameType !== 'nested';
    });
    if (app) {
      try {
        await app.focus();
        app.postMessage({ type: 'herewith-open' });
        return;
      } catch {}
    }
    // Fixed destination, independent of the sender. No personal information in URLs.
    await self.clients.openWindow('/#alerts');
  })());
});
