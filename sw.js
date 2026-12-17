// 同網域檔案：先連網、離線改用快取。照片與字型：先用快取。地圖圖磚不快取。
const SHELL = "swiss14-shell-v3", MEDIA = "swiss14-media-v1", MAX_MEDIA = 160;
const FILES = ["./", "css/style.css?v=3", "js/photos.js?v=3", "js/data.js?v=3", "js/en.js?v=3", "js/app.js?v=3", "manifest.webmanifest", "assets/icon.svg"];
const MEDIA_HOSTS = ["thumb.wikimedia.org", "upload.wikimedia.org", "fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", (e) => e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("swiss14-") && k !== SHELL && k !== MEDIA).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener("fetch", (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== "GET") return;
  if (url.origin === location.origin) {
    e.respondWith(fetch(request).then((r) => {
      if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(SHELL).then((c) => c.put(request, copy))); }
      return r;
    }).catch(async () => (await caches.match(request)) || (request.mode === "navigate" ? caches.match("./") : Response.error())));
  } else if (MEDIA_HOSTS.includes(url.hostname)) {
    e.respondWith(caches.open(MEDIA).then(async (c) => {
      const hit = await c.match(request);
      if (hit) return hit;
      const r = await fetch(request);
      if (r.ok || r.type === "opaque") e.waitUntil(c.put(request, r.clone()).then(() => c.keys()).then((ks) => ks.length > MAX_MEDIA && c.delete(ks[0])));
      return r;
    }));
  }
});
