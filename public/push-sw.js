/* Stakd Web Push Service Worker Listener (imported by Workbox SW via vite.config.ts) */
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Quick check-in',
    body: 'Anything to log today? Takes 5 seconds.',
    url: '/?quick-log=1',
    tag: 'stakd-daily-reminder',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = {
          title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title : payload.title,
          body: typeof parsed.body === 'string' && parsed.body.trim() ? parsed.body : payload.body,
          url: typeof parsed.url === 'string' && parsed.url.trim() ? parsed.url : payload.url,
          tag: typeof parsed.tag === 'string' && parsed.tag.trim() ? parsed.tag : payload.tag,
        };
      }
    } catch {
      const text = event.data.text();
      if (text && text.trim()) payload.body = text.trim();
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: payload.tag,
      data: {url: payload.url},
      renotify: true,
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl =
    (event.notification.data && typeof event.notification.data.url === 'string'
      ? event.notification.data.url
      : '/?quick-log=1') || '/?quick-log=1';
  let targetUrl = `${self.location.origin}/?quick-log=1`;
  try {
    const parsed = new URL(rawUrl, self.location.origin);
    if (parsed.origin === self.location.origin) {
      targetUrl = parsed.href;
    }
  } catch {
    targetUrl = `${self.location.origin}/`;
  }
  const wantsQuickLog = targetUrl.includes('quick-log=1');

  event.waitUntil(
    self.clients.matchAll({type: 'window', includeUncontrolled: true}).then((clients) => {
      for (const client of clients) {
        if ('focus' in client && client.url.startsWith(self.location.origin)) {
          return client.focus().then((focused) => {
            const target = focused || client;
            if (wantsQuickLog && typeof target.postMessage === 'function') {
              target.postMessage({type: 'STAKD_OPEN_QUICK_LOG', url: targetUrl});
              return target;
            }
            if ('navigate' in target && target.url !== targetUrl) {
              return target.navigate(targetUrl).catch(() => target);
            }
            return target;
          });
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
