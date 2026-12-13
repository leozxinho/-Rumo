/* Service worker do Rumo: abre sem internet e mostra os últimos dados salvos. */
const VERSION = "v1";
const PAGES = `rumo-pages-${VERSION}`;
const STATIC = `rumo-static-${VERSION}`;
const API = `rumo-api-${VERSION}`;
const KEEP = [PAGES, STATIC, API];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC)
      .then((c) => c.addAll(["/logo.svg", "/icons/icon-192.png"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith("rumo-") && !KEEP.includes(n)).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

// Ao sair da conta, a página pede para apagar tudo o que foi guardado.
self.addEventListener("message", (event) => {
  if (event.data?.type === "clear-cache") {
    event.waitUntil(caches.keys().then((names) => Promise.all(names.filter((n) => n.startsWith("rumo-")).map((n) => caches.delete(n)))));
  }
});

/** Tenta a rede; se falhar, usa a cópia guardada. Só guarda respostas 200 que não sejam redirecionamentos. */
async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok && !response.redirected && response.type === "basic") cache.put(request, response.clone());
    return response;
  } catch (err) {
    const cached = await cache.match(request, { ignoreVary: true });
    if (cached) return cached;
    throw err;
  }
}

/** Arquivos com hash no nome nunca mudam: usa a cópia guardada se existir. */
async function cacheFirst(request) {
  const cache = await caches.open(STATIC);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Autenticação e reporte de erros sempre direto pela rede.
  if (url.pathname.startsWith("/api/auth") || url.pathname.startsWith("/api/client-errors")) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname === "/logo.svg") {
    event.respondWith(cacheFirst(request));
    return;
  }
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(networkFirst(request, API));
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith(
      networkFirst(request, PAGES).catch(async () => {
        // Página nunca visitada offline: cai na página inicial guardada, que o app roteia no cliente.
        const home = await caches.match("/", { cacheName: PAGES, ignoreVary: true });
        return home ?? new Response("Sem conexão.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      }),
    );
  }
});
