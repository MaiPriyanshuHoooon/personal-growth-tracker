const API_READ_PATTERN = /^\/api\/(today|tasks|plan|revision\/due|tracks|insights\/summary)$/;
const API_CACHE = "pgt-api";
const SHELL_CACHE = "pgt-shell-v1";
const SHELL_URL = "/index.html";

const strategyFor = (url, method) => {
  if (method !== "GET" || url.origin !== self.location.origin) return "network-only";
  const path = url.pathname;
  if (path.startsWith("/assets/")) return "cache-first";
  if (path === "/api" || path.startsWith("/api/")) return API_READ_PATTERN.test(path) ? "network-first" : "network-only";
  if (path === "/sw.js" || /\.[^/]+$/.test(path)) return "network-only";
  return "navigation";
};

const store = async (cacheName, key, response) => {
  if (!response.ok) return;
  const cache = await caches.open(cacheName);
  await cache.put(key, response.clone());
};

const networkFirst = async (request) => {
  try {
    const response = await fetch(request);
    await store(API_CACHE, request, response);
    return response;
  } catch (error) {
    const cached = await caches.match(request);
    if (cached) return cached;
    throw error;
  }
};

const cacheFirst = async (request) => {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  await store(SHELL_CACHE, request, response);
  return response;
};

const navigation = async (request) => {
  try {
    const response = await fetch(request);
    await store(SHELL_CACHE, SHELL_URL, response);
    return response;
  } catch (error) {
    const cached = await caches.match(SHELL_URL);
    if (cached) return cached;
    throw error;
  }
};

const handlers = { "network-first": networkFirst, "cache-first": cacheFirst, navigation };

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.add(SHELL_URL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== API_CACHE && name !== SHELL_CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const handle = handlers[strategyFor(new URL(event.request.url), event.request.method)];
  if (handle) event.respondWith(handle(event.request));
});
