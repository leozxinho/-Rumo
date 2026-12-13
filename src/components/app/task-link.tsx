"use client";

import { useEffect } from "react";
import { useUI } from "./ui-state";

/** Abre a tarefa vinda de uma notificação: pela URL (?task=<id>) ou por mensagem do service worker. */
export function TaskLinkHandler() {
  const { openTask } = useUI();

  useEffect(() => {
    const url = new URL(window.location.href);
    const taskId = url.searchParams.get("task");
    if (taskId) {
      openTask(taskId);
      url.searchParams.delete("task");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    }
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "open-task" && typeof event.data.taskId === "string") openTask(event.data.taskId);
    };
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => navigator.serviceWorker?.removeEventListener("message", onMessage);
  }, [openTask]);

  return null;
}
