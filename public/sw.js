const CACHE_NAME = "sahabat-bunda-v16.0.0";
const STATIC_ASSETS = [
  "/",
  "/index.html",
  "/manifest.json",
  "/css/app.css",
  "/icons/logo.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
  "/js/api.js",
  "/js/pwa.js",
  "/js/utils.js",
  "/js/qr.js",
  "/js/kms.js",
  "/js/excel.js",
  "/js/app.js",
  "/js/views/login.js",
  "/js/views/warga.js",
  "/js/views/posyandu.js",
  "/js/views/rekap_posyandu.js",
  "/js/views/master_imunisasi.js",
  "/js/views/bidan.js",
  "/js/views/balita.js",
  "/js/views/laporan.js",
  "/js/views/admin.js",
  "/js/views/profil_akun.js",
  "/js/views/export_spm.js",
  "/js/views/siklus_hidup.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.pathname.startsWith("/api/")) return;

  if (url.origin === self.location.origin && req.method === "GET") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, clone));
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match("/index.html")))
    );
  }
});
