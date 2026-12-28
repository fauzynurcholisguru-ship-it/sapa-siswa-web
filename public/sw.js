// ============================================================================
// SAPA SISWA v3.0 — SERVICE WORKER (PWA + OFFLINE CBT + PROGRESS REPORTER)
// ============================================================================
const CACHE_NAME = 'sapa-siswa-pwa-v3.11.2';
const CORE_ASSETS = [
  './',
  './index.html',
  './cbt.html',
  './ortu.html',
  './guru.html',
  './admin.html',
  './kepsek.html',
  './superadmin.html',
  './supervisi.html',
  './terms.html',
  './privacy.html',
  './berita.html',
  './perpustakaan.html',
  './humas.html',
  './pengawas.html',
  './assets/logo-sapa-siswa.png',
  './config.js',
  './manifest.json',
  './assets/style.css?v=3.11.2',
  './assets/cf-client.js?v=3.11.2',
  './assets/app-core.js?v=3.11.2',
  './assets/icon-192.png',
  './assets/icon-512.png'
];

async function broadcastProgress(pct, label) {
  const clients = await self.clients.matchAll({ includeUncontrolled: true });
  clients.forEach(c => c.postMessage({ type: 'PWA_CACHE_PROGRESS', pct, label }));
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    let done = 0;
    for (const asset of CORE_ASSETS) {
      try { await cache.add(asset); } catch {}
      done++;
      const pct = Math.round((done / CORE_ASSETS.length) * 100);
      await broadcastProgress(pct, `Menyimpan aset offline (${done}/${CORE_ASSETS.length})...`);
    }
  })());
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'PRECACHE_ALL') {
    event.waitUntil((async () => {
      const cache = await caches.open(CACHE_NAME);
      let done = 0;
      for (const asset of CORE_ASSETS) {
        try { await cache.add(asset); } catch {}
        done++;
        const pct = Math.round((done / CORE_ASSETS.length) * 100);
        await broadcastProgress(pct, `Menyiapkan aset offline (${done}/${CORE_ASSETS.length})...`);
      }
      await broadcastProgress(100, 'Semua aset offline siap!');
    })());
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Jangan cache API backend Cloudflare Workers atau Google Apps Script
  if (url.pathname.startsWith('/api/') || url.hostname.includes('script.google.com') || url.hostname.includes('generativelanguage.googleapis.com')) {
    return;
  }

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && url.origin === self.location.origin) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, clone));
        }
        return res;
      })
      .catch(() => caches.match(req).then(cached => cached || caches.match(url.pathname) || (req.mode === 'navigate' ? caches.match('./index.html') : undefined) || caches.match('./cbt.html')))
  );
});
