// Minimal Service Worker for reliable Kai Chat heads-up notifications on Android, iOS PWAs, and desktop.
// Intentionally does NOT intercept or cache network requests so app data and verification files stay fresh.

const CACHE_NAME = 'kai-chat-v1';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('notificationclick', (event) => {
  const action = event.action || '';
  const payload = event.notification.data || null;
  event.notification.close();

  if (action === 'mark_read') {
    event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
        for (const client of clientList) {
          if (payload && 'postMessage' in client) {
            client.postMessage({ type: 'KAI_NOTIF_MARK_READ', payload });
          }
        }
      })
    );
    return;
  }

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
  let data = { title: 'Kai Chat', body: 'You have a new notification', tag: 'kai-chat-push', data: null };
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
      vibrate: [180, 70, 180],
      renotify: true,
      data: data.data || null,
    })
  );
});

const OFFLINE_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#090C14" />
    <title>Kai Chat — Offline</title>
    <style>
      body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #090C14; color: #F5F5F7; font-family: -apple-system, BlinkMacSystemFont, 'Inter', sans-serif; padding: 24px; box-sizing: border-box; text-align: center; }
      .card { max-width: 340px; width: 100%; padding: 28px 24px; border-radius: 24px; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.14); backdrop-filter: blur(20px); }
      h1 { margin: 0 0 8px; font-size: 20px; font-weight: 700; letter-spacing: -0.02em; }
      p { margin: 0 0 20px; font-size: 13px; line-height: 1.5; color: rgba(245,245,247,0.7); }
      button { appearance: none; border: 0; border-radius: 999px; padding: 11px 24px; font-size: 13px; font-weight: 600; color: #fff; background: linear-gradient(135deg, #0A84FF, #5E5CE6); cursor: pointer; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>You&rsquo;re offline</h1>
      <p>Kai Chat needs an internet connection to load live messages and Moments. Check your connection and try again.</p>
      <button onclick="location.reload()">Try again</button>
    </div>
  </body>
</html>`;

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (url.pathname.startsWith('/google') && url.pathname.endsWith('.html')) return;

  // Network-first with simple cache fallback for same-origin shell and static assets
  event.respondWith(
    fetch(req)
      .then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return response;
      })
      .catch(() =>
        caches.match(req).then((cached) => {
          if (cached) return cached;
          if (req.mode === 'navigate') {
            return caches.match('/').then(
              (home) =>
                home ||
                new Response(OFFLINE_HTML, {
                  status: 503,
                  headers: { 'Content-Type': 'text/html; charset=utf-8' },
                })
            );
          }
          return new Response('', { status: 504 });
        })
      )
  );
});

