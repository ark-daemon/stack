/* Stakd Web Push Service Worker Listener (imported by Workbox SW) */
self.addEventListener('push', (event) => {
  let payload = {
    title: 'stakd',
    body: 'You have an upcoming financial reminder.',
    url: '/',
    tag: 'stakd-reminder',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {...payload, ...parsed};
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: payload.tag || 'stakd-reminder',
      data: {url: payload.url || '/'},
      renotify: true,
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({type: 'window', includeUncontrolled: true}).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client && targetUrl !== '/') {
            client.navigate(targetUrl).catch(() => {});
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
