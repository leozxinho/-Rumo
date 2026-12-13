/* Service worker do Rumo: abre sem internet e mostra os últimos dados salvos. */
const VERSION = "v2";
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

/* ---------- Notificações push (lembretes) ---------- */
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Rumo", body: event.data?.text() };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Rumo", {
      body: data.body || "",
      // Mesma tag do lembrete mostrado pelo app aberto: o aparelho exibe só uma notificação.
      tag: data.tag,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (open) {
        await open.focus();
        const taskId = url.searchParams.get("task");
        if (taskId) open.postMessage({ type: "open-task", taskId });
        return;
      }
      await self.clients.openWindow(url.href);
    })(),
  );
});
