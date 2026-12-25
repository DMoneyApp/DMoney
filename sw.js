// DMoney service worker — caches the app shell so it works 100% offline after first load.
const CACHE_NAME = 'dmoney-cache-v6';
const APP_SHELL = [
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(APP_SHELL);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME; }).map(function (k) { return caches.delete(k); })
      );
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  // Only DMoney's own files are cached. Google Drive and exchange-rate replies must always be live
  // and must never be stored on disk.
  var url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;

  // Always check the network first for page navigations so production UI updates
  // (including new backup controls) are not hidden behind an older cached index.
  if (event.request.mode === 'navigate') {
    // Privacy/Terms/About must not replace the offline copy of the app itself.
    var isAppPage = /\/(index\.html)?$/.test(url.pathname);
    event.respondWith(
      fetch(event.request).then(function (response) {
        if (response && response.status === 200 && isAppPage) {
          var copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put('./index.html', copy);
          });
        }
        return response;
      }).catch(function () {
        return caches.match('./index.html');
      })
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then(function (cached) {
      return cached || fetch(event.request).then(function (response) {
        if (event.request.method === 'GET' && response.status === 200) {
          return caches.open(CACHE_NAME).then(function (cache) {
            cache.put(event.request, response.clone());
            return response;
          });
        }
        return response;
      }).catch(function () {
        return cached;
      });
    })
  );
});
