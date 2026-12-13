"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";

type PushState =
  | { status: "loading" }
  | { status: "unsupported" } // navegador sem Web Push
  | { status: "needs-install" } // iPhone/iPad: só funciona aberto pelo atalho da tela inicial
  | { status: "unconfigured" } // servidor sem chaves VAPID
  | { status: "denied" }
  | { status: "off" }
  | { status: "on" };

function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}
function base64UrlToUint8Array(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration() {
  const existing = await navigator.serviceWorker.getRegistration();
  return existing ?? navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
}

async function detectPushState(): Promise<PushState> {
  if (isIOS() && !isStandalone()) return { status: "needs-install" };
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || typeof Notification === "undefined") return { status: "unsupported" };
  const { publicKey } = await api.get<{ publicKey: string | null }>("/api/push");
  if (!publicKey) return { status: "unconfigured" };
  if (Notification.permission === "denied") return { status: "denied" };
  const sub = await (await registration()).pushManager.getSubscription();
  return { status: sub ? "on" : "off" };
}

/** Estado e ações das notificações push deste aparelho. */
export function usePush() {
  const [state, setState] = useState<PushState>({ status: "loading" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    detectPushState()
      .catch((): PushState => ({ status: "unsupported" }))
      .then((next) => !cancelled && setState(next));
    return () => {
      cancelled = true;
    };
  }, []);

  /** Precisa ser chamado a partir de um toque/clique (exigência do iOS para pedir permissão). */
  const enable = useCallback(async () => {
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState({ status: permission === "denied" ? "denied" : "off" });
        return;
      }
      const { publicKey } = await api.get<{ publicKey: string | null }>("/api/push");
      if (!publicKey) return setState({ status: "unconfigured" });
      const reg = await registration();
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToUint8Array(publicKey) }));
      await api.post("/api/push", sub.toJSON());
      setState({ status: "on" });
      toast.success("Notificações ativadas neste aparelho");
    } catch {
      toast.error("Não foi possível ativar as notificações neste aparelho.");
    } finally {
      setBusy(false);
    }
  }, []);

  const disable = useCallback(async () => {
    setBusy(true);
    try {
      const sub = await (await registration()).pushManager.getSubscription();
      if (sub) {
        await api.del("/api/push", { endpoint: sub.endpoint });
        await sub.unsubscribe();
      }
      setState({ status: "off" });
      toast.success("Notificações desativadas neste aparelho");
    } catch {
      toast.error("Não foi possível desativar as notificações.");
    } finally {
      setBusy(false);
    }
  }, []);

  return { state, busy, enable, disable };
}

export const PUSH_HINT: Record<PushState["status"], string> = {
  loading: "Verificando…",
  unsupported: "Este navegador não suporta notificações push.",
  "needs-install": "No iPhone, abra o Rumo pelo atalho da Tela de Início para ativar as notificações.",
  unconfigured: "As notificações push ainda não foram configuradas no servidor.",
  denied: "As notificações estão bloqueadas. Libere nos ajustes do aparelho para o Rumo.",
  off: "Receba os lembretes mesmo com o app fechado.",
  on: "Você recebe os lembretes mesmo com o app fechado.",
};
