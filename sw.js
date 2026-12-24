// v3.7 Service Worker：二次開啟秒開、單機版可離線玩
// 策略：頁面 network-first（永遠拿新版，離線退回快取）；靜態資產 cache-first + 背景更新
const CACHE = "aetheria-__CACHE_VERSION__";
const CORE = ["./", "index.html", "online.html", "single.html",
  "src/bundle.js", "src/game.js", "src/style.min.css",
  "src/weather.js", "src/art.js", "src/audio.js", "src/immersive.js",
  "src/ui.js", "src/style.css", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.allSettled(CORE.map(u => c.add(u))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.includes("/api/") || url.pathname.endsWith("/health") ||
      url.pathname.endsWith("/ws")) return; // 遊戲 API 永遠走網路
  if (e.request.mode === "navigate"){
    e.respondWith(fetch(e.request)
      .then(r => { const copy = r.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true })
        .then(r => r || caches.match("online.html"))));
    return;
  }
  const isAsset = /\.(webp|png|jpg)$/.test(url.pathname); // v8.18 圖片快取優先不回源，省流量加速
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => {
    if (hit && isAsset) return hit;
    const update = fetch(e.request).then(r => {
      if (r.ok){ const copy = r.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return r;
    }).catch(() => hit);
    return hit || update;
  }));
});
