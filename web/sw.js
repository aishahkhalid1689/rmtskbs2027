/* Rangkaian dahulu supaya kemas kini terus sampai; salinan disimpan untuk offline. */
var CACHE = 'ermt-v4';
var FAIL = [
  './', 'styles.css', 'config.js', 'simpanan.js', 'app.js',
  'vendor/xlsx.full.min.js', 'manifest.webmanifest',
  'ikon/ikon-192.png', 'ikon/ikon-512.png', 'ikon/logo.webp', 'ikon/lencana.png'
];
var HAD_TUNGGU = 4000; // internet lemah di kantin

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FAIL); })
    .then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (semua) {
    return Promise.all(semua.filter(function (n) { return n !== CACHE; })
      .map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  // API (POST ke Google) tidak disentuh
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;

  var rangkaian = fetch(req).then(function (res) {
    if (!res.ok) return res;
    var salinan = res.clone();
    return caches.open(CACHE).then(function (c) { return c.put(req, salinan); })
      .then(function () { return res; });
  });
  var simpanan = function () { return caches.match(req, { ignoreSearch: true }); };

  e.respondWith(new Promise(function (ok, gagal) {
    var masa = setTimeout(function () {
      simpanan().then(function (res) { if (res) ok(res); });
    }, HAD_TUNGGU);
    rangkaian.then(function (res) { clearTimeout(masa); ok(res); }, function (err) {
      clearTimeout(masa);
      simpanan().then(function (res) { if (res) ok(res); else gagal(err); });
    });
  }));
  e.waitUntil(rangkaian.catch(function () {}));
});
