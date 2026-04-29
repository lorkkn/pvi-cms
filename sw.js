const CACHE_NAME = "students-cms-cache-v4";

const urlsToCache = [
  "./",
  "./index.html",
  "./styles.css",
  "./index.js",
  "./pfp.png",
  "./not.png",
  "./pencil.png",
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log("Кеш відкрито, файли завантажуються");
      return cache.addAll(urlsToCache);
    }),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(clients.claim());
});

self.addEventListener("fetch", (event) => {
  if (event.request.url.includes("api.php")) {
    return;
  }

  event.respondWith(
    fetch(event.request).catch(() => {
      return caches.match(event.request);
    }),
  );
});
