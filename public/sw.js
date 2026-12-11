// Goriant service worker: Web Push only (no caching, no offline). Registered by GoriantCloud.enablePush().
// Payload from the API (server/src/push.js): { title, body, url (site path), tag? }.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Goriant', {
      body: data.body || '',
      icon: '/favicon.png',
      badge: '/favicon.png',
      tag: data.tag,
      renotify: !!data.tag,
      data: { url: data.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  // Only pages of this site: a path from the payload, resolved against our own origin.
  let url;
  try {
    url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin);
  } catch (e) {
    url = new URL('/', self.location.origin);
  }
  if (url.origin !== self.location.origin) url = new URL('/', self.location.origin);
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url === url.href && 'focus' in c) return c.focus();
      }
      return self.clients.openWindow(url.href);
    }),
  );
});
