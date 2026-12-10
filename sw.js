// 就醫一路通 Service Worker — 加速開啟速度（目標 < 2 秒）並保持每 6 小時資料自動更新
const CACHE_NAME = 'silver-medical-v36';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll([
        './',
        './index.html',
        './css/styles.css?v=36',
        './js/app.js?v=36',
        './js/taiwan-map.js?v=36',
        './js/triage-engine.js?v=36'
      ]).catch(() => {})
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

async function networkFirstWithTimeout(request, timeoutMs = 1200) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(request, { signal: controller.signal });
    clearTimeout(timer);
    if (res && res.ok) {
      cache.put(request, res.clone());
    }
    return res;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    return fetch(request);
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  const fetchPromise = fetch(request)
    .then((res) => {
      if (res && res.ok) cache.put(request, res.clone());
      return res;
    })
    .catch(() => cached);
  return cached || fetchPromise;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // HTML 文件：1.2 秒內優先取最新，逾時即刻回傳快取（永遠不卡白屏）
  if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html')) {
    event.respondWith(networkFirstWithTimeout(req, 1200));
    return;
  }

  // 帶版本號的 CSS / JS 與靜態地圖圖資：快取優先＋背景更新
  // hospitals.json 與 scrape-log.json：快取秒開＋背景同步最新每 6 小時更新
  event.respondWith(staleWhileRevalidate(req));
});
