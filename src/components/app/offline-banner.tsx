"use client";

import { WifiOff } from "lucide-react";
import { useSyncExternalStore } from "react";

function subscribe(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

/** Aviso fixo quando o aparelho está sem internet. */
export function OfflineBanner() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  if (online) return null;
  return (
    <div role="status" className="flex items-center justify-center gap-2 bg-warning px-4 py-1.5 pt-[max(0.375rem,env(safe-area-inset-top))] text-[12px] font-medium text-black">
      <WifiOff className="size-3.5" />
      Sem internet: mostrando os últimos dados salvos. Alterações não serão salvas.
    </div>
  );
}
