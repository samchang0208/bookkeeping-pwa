"use strict";
/* 離線快取：相對路徑，GitHub Pages 子路徑也能用。改版時 bump CACHE 名稱。 */
var CACHE = "bookkeeping-pwa-v55";
var ASSETS = [
  ".",
  "index.html",
  "styles.css",
  "app.js",
  "manifest.webmanifest",
  "icons/icon.svg",
  "icons/image.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) { return cache.addAll(ASSETS); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  if (event.request.method !== "GET") return;
  /* 跨來源請求（如股價 API）直接走網路，不進快取。 */
  if (new URL(event.request.url).origin !== self.location.origin) return;
  /* Network-first：有網路時永遠拿最新版（避免舊 index.html / 舊 icon 被快取擋住），
     離線時才用快取，記帳功能照常可用。 */
  event.respondWith(
    fetch(event.request, { cache: "no-cache" }).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (cache) { cache.put(event.request, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(event.request, { ignoreSearch: true });
    })
  );
});
