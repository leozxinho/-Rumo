"use client";

import { useEffect } from "react";
import { toast } from "sonner";

const CURRENT = process.env.NEXT_PUBLIC_BUILD_ID;
const CHECK_EVERY_MS = 15 * 60_000;

async function latestBuildId(): Promise<string | null> {
  try {
    const res = await fetch("/api/version", { cache: "no-store" });
    if (!res.ok) return null;
    return ((await res.json()) as { buildId?: string }).buildId ?? null;
  } catch {
    return null; // offline: fica na versão atual
  }
}

/**
 * Mantém o app instalado (atalho na tela inicial) sempre na versão mais nova, sem recriar o atalho:
 * - ao voltar para o app, se saiu versão nova, recarrega na hora (o usuário acabou de abrir);
 * - com o app em uso, mostra um aviso com "Atualizar", para não perder uma edição em andamento.
 */
export function UpdateWatcher() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    let notified = false;
    let hiddenAt = 0;

    const check = async (reason: "resume" | "interval") => {
      const latest = await latestBuildId();
      if (!latest || latest === CURRENT) return;
      // Garante que o service worker novo também seja baixado.
      void navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {});
      if (reason === "resume") {
        window.location.reload();
        return;
      }
      if (notified) return;
      notified = true;
      toast("Nova versão do Rumo disponível", {
        description: "Atualize para receber as melhorias.",
        duration: Infinity,
        action: { label: "Atualizar", onClick: () => window.location.reload() },
      });
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      // Só considera "reabrir" se o app ficou em segundo plano por um tempo (evita recarregar ao trocar de aba rapidinho).
      else if (hiddenAt && Date.now() - hiddenAt > 60_000) void check("resume");
    };
    document.addEventListener("visibilitychange", onVisibility);
    const timer = setInterval(() => document.visibilityState === "visible" && void check("interval"), CHECK_EVERY_MS);
    void check("interval");
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      clearInterval(timer);
    };
  }, []);
  return null;
}
