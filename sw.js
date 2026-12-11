/* ============================================================================
 * Clash Royal API v3 — Service Worker for GitHub Pages PWA (sw.js)
 * ============================================================================ */

const CACHE_NAME = "clash-royal-api-v3";
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./config.js",
  "./utils.js",
  "./canvas.js",
  "./app.js",
  "./manifest.json"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const reqUrl = new URL(req.url);

  // طلبات البيانات الحية من Worker API: الشبكة أولاً
  if (reqUrl.pathname.startsWith("/api/")) {
    event.respondWith(
      fetch(req).catch(
        () =>
          new Response(JSON.stringify({ ok: false, error: "أنت غير متصل بالإنترنت حالياً" }), {
            headers: { "Content-Type": "application/json; charset=utf-8" },
          })
      )
    );
    return;
  }

  // صور البطاقات واللوكو: الكاش أولاً ثم الشبكة
  if (
    reqUrl.pathname === "/img" ||
    reqUrl.hostname === "api-assets.clashroyale.com" ||
    reqUrl.hostname === "i.supaimg.com"
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // ملفات الموقع: الشبكة أولاً لضمان وصول التحديثات فوراً مع الرجوع للكاش عند انقطاع الاتصال
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && reqUrl.origin === self.location.origin) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match("./index.html")))
  );
});
