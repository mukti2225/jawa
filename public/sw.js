// JARVIS App-Shell & Web Push Service Worker
// Privacy-first: never caches /api/*, /auth/*, or private HTML responses.
const STATIC_CACHE = "jarvis-static-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(["/icons/icon.svg"]))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== STATIC_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/auth/") ||
    (!url.pathname.startsWith("/_next/static/") &&
      !url.pathname.startsWith("/icons/"))
  ) {
    return;
  }

  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
    )
  );
});

function sanitizeRelativePath(rawUrl) {
  if (typeof rawUrl !== "string") return "/";
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return "/";
  return trimmed;
}

self.addEventListener("push", (event) => {
  let payload = {
    title: "JARVIS",
    body: "You have a new notification in your inbox.",
    url: "/notifications",
    tag: "jarvis-general",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        title:
          typeof parsed.title === "string" && parsed.title.trim()
            ? parsed.title.slice(0, 100)
            : payload.title,
        body:
          typeof parsed.body === "string" && parsed.body.trim()
            ? parsed.body.slice(0, 180)
            : payload.body,
        url: sanitizeRelativePath(parsed.url),
        tag:
          typeof parsed.tag === "string" && parsed.tag.trim()
            ? parsed.tag.slice(0, 64)
            : payload.tag,
      };
    } catch {
      const text = event.data.text();
      if (text) {
        payload.body = text.slice(0, 180);
      }
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/icons/icon.svg",
      badge: "/icons/icon.svg",
      tag: payload.tag,
      data: { url: payload.url },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetPath = sanitizeRelativePath(event.notification?.data?.url);
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        for (const client of clients) {
          if (
            client.url.startsWith(self.location.origin) &&
            "focus" in client
          ) {
            if ("navigate" in client) {
              return client.navigate(targetUrl).then(() => client.focus());
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
