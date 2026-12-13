// Envia erros do navegador para /api/client-errors, que os registra no log do servidor.
// Limita a quantidade por carregamento de página e ignora repetições.

const MAX_REPORTS = 5;
const seen = new Set<string>();

export function reportClientError(err: unknown, source: string) {
  try {
    if (typeof window === "undefined" || seen.size >= MAX_REPORTS) return;
    const e = err as { message?: string; stack?: string; digest?: string } | undefined;
    const message = String(e?.message ?? err ?? "erro desconhecido").slice(0, 500);
    if (seen.has(message)) return;
    seen.add(message);
    const body = JSON.stringify({
      source,
      message,
      stack: e?.stack?.slice(0, 4000),
      digest: e?.digest,
      url: window.location.pathname,
    });
    const blob = new Blob([body], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/client-errors", blob)) {
      void fetch("/api/client-errors", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
    }
  } catch {
    /* o reporte nunca pode quebrar a página */
  }
}
