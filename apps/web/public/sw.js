const CACHE_NAME = "linguamanager-pwa-v1";
const OFFLINE_URL = "/offline";
const APP_SHELL = ["/", "/dashboard", OFFLINE_URL, "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (key !== CACHE_NAME) {
              return caches.delete(key);
            }
            return Promise.resolve();
          }),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          return cached || caches.match(OFFLINE_URL);
        }),
    );
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) {
          return cached;
        }

        return fetch(request).then((response) => {
          if (
            response.ok &&
            (url.pathname.startsWith("/_next/static/") ||
              ["style", "script", "image", "font"].includes(request.destination))
          ) {
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
          }
          return response;
        });
      }),
    );
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || "/dashboard";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});

self.addEventListener("push", (event) => {
  const fallbackPayload = {
    title: "LinguaManager",
    body: "Nouvelle notification disponible.",
    url: "/dashboard/notifications",
  };

  let payload = fallbackPayload;

  if (event.data) {
    try {
      payload = { ...fallbackPayload, ...(event.data.json() || {}) };
    } catch {
      payload = { ...fallbackPayload, body: event.data.text() || fallbackPayload.body };
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      data: { url: payload.url },
      icon: "/icon-192.svg",
      badge: "/icon-192.svg",
    }),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type !== "LINGUA_SHOW_NOTIFICATION") {
    return;
  }

  const payload = event.data.payload || {};
  self.registration.showNotification(payload.title || "LinguaManager", {
    body: payload.body || "Nouvelle notification disponible.",
    data: { url: payload.url || "/dashboard/notifications" },
    icon: "/icon-192.svg",
    badge: "/icon-192.svg",
  });
});
