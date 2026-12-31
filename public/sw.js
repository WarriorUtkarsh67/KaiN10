// Minimal Service Worker for reliable Kai Chat notifications on Android, iOS PWAs, and desktop.
// Intentionally does NOT intercept or cache network requests so app data and verification files stay fresh.

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const payload = event.notification.data || null;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if (payload && 'postMessage' in client) {
            client.postMessage({ type: 'KAI_NOTIF_CLICK', payload });
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('/');
      }
    })
  );
});

self.addEventListener('push', (event) => {
  let data = { title: 'Kai Chat', body: 'You have a new notification', tag: 'kai-chat-push' };
  try {
    if (event.data) {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        data = {
          title: parsed.title || 'Kai Chat',
          body: parsed.body || 'You have a new notification',
          tag: parsed.tag || 'kai-chat-push',
          data: parsed.data || parsed,
        };
      }
    }
  } catch {
    if (event.data) {
      data.body = event.data.text() || data.body;
    }
  }

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      tag: data.tag,
      icon: '/icon-192.png',
      badge: '/favicon-32x32.png',
      data: data.data || null,
    })
  );
});
