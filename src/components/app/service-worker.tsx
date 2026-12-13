"use client";

import { useEffect } from "react";

/** Registra o service worker (só em produção, para não guardar arquivos do modo de desenvolvimento). */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }, []);
  return null;
}

/** Apaga dados guardados para uso offline (ao sair da conta). */
export async function clearOfflineCache() {
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: "clear-cache" });
    if ("caches" in window) {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.startsWith("rumo-")).map((n) => caches.delete(n)));
    }
  } catch {
    /* sem cache para apagar */
  }
}
