"use client";

import { AlarmClock, Bell, BellRing, CalendarClock, CheckCheck, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useMarkNotificationsRead, useMe, useNotificationReads, useTasks } from "@/hooks/queries";
import { alertKey, alertMoment } from "@/lib/domain/alerts";
import { dueMoment, toISODate } from "@/lib/domain/dates";
import { isDone, isOverdue } from "@/lib/domain/tasks";
import { dueLabel } from "@/lib/format";
import type { TaskDTO } from "@/lib/types";
import { Dialog } from "@/components/ui/overlay";
import { Button, cn, EmptyState } from "@/components/ui/primitives";
import { PUSH_HINT, usePush } from "./push";
import { useUI } from "./ui-state";

function isStale(at: Date) {
  return Date.now() - at.getTime() > 15 * 60_000;
}

/** Por quanto tempo um alerta que já disparou continua na central de notificações. */
const ALERT_VISIBLE_MS = 24 * 60 * 60 * 1000;

export type AppNotification = {
  key: string;
  kind: "alert" | "reminder" | "today" | "overdue";
  task: TaskDTO;
  title: string;
  at: Date;
};

/** Minute ticker so reminders appear on time without reloading. */
function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/**
 * Notifications are derived from real task data:
 * - reminder: a timed task is due within the user's lead time
 * - today: tasks due today (one digest item per task)
 * - overdue: deadline passed and the task is still open
 * Keys include the due date/time, so rescheduling produces a fresh notification.
 */
export function useNotifications() {
  const { data: tasks } = useTasks();
  const { data: me } = useMe();
  const { data: reads } = useNotificationReads();
  const now = useNow();
  const lead = me?.settings.reminderLeadMinutes ?? 30;
  const enabled = me?.settings.remindersEnabled ?? true;

  const items = useMemo<AppNotification[]>(() => {
    if (!tasks) return [];
    const today = toISODate(now);
    const out: AppNotification[] = [];
    // Alertas configurados na tarefa valem mesmo com os lembretes automáticos desligados.
    for (const t of tasks) {
      if (isDone(t)) continue;
      for (const a of t.alerts) {
        const at = alertMoment(t, a);
        if (!at || at > now || now.getTime() - at.getTime() > ALERT_VISIBLE_MS) continue;
        const due = t.dueDate ? `Vence ${dueLabel(t.dueDate).toLowerCase()}${t.dueTime ? ` às ${t.dueTime}` : ""}` : "Alerta da tarefa";
        out.push({ key: alertKey(a, at), kind: "alert", task: t, title: a.message ? `${a.message} · ${due}` : due, at });
      }
    }
    if (!enabled) return out;
    for (const t of tasks) {
      if (isDone(t) || !t.dueDate) continue;
      const stamp = `${t.dueDate}${t.dueTime ? `T${t.dueTime}` : ""}`;
      if (isOverdue(t, now)) {
        out.push({ key: `overdue:${t.id}:${stamp}`, kind: "overdue", task: t, title: `Atrasada desde ${dueLabel(t.dueDate).toLowerCase()}${t.dueTime ? ` às ${t.dueTime}` : ""}`, at: dueMoment(t.dueDate, t.dueTime) });
        continue;
      }
      if (t.dueTime) {
        const due = dueMoment(t.dueDate, t.dueTime);
        const diffMin = (due.getTime() - now.getTime()) / 60000;
        if (diffMin >= 0 && diffMin <= lead) {
          out.push({ key: `reminder:${t.id}:${stamp}`, kind: "reminder", task: t, title: diffMin < 1 ? "Vence agora" : `Vence em ${Math.round(diffMin)} min (${t.dueTime})`, at: new Date(due.getTime() - lead * 60000) });
          continue;
        }
      }
      if (t.dueDate === today) {
        out.push({ key: `today:${t.id}:${stamp}`, kind: "today", task: t, title: t.dueTime ? `Vence hoje às ${t.dueTime}` : "Vence hoje", at: new Date(`${today}T00:00:00`) });
      }
    }
    const rank = { alert: 0, reminder: 0, overdue: 1, today: 2 };
    return out.sort((a, b) => rank[a.kind] - rank[b.kind] || a.at.getTime() - b.at.getTime());
  }, [tasks, enabled, lead, now]);

  const readSet = useMemo(() => new Set(reads ?? []), [reads]);
  const unread = items.filter((n) => !readSet.has(n.key));
  return { items, unread, readSet, ready: !!tasks && !!reads };
}

/** Pops a toast (and an OS notification, if allowed) when a reminder becomes due. */
export function ReminderWatcher() {
  const { unread, ready } = useNotifications();
  const { openTask } = useUI();
  const shown = useRef(new Set<string>());

  useEffect(() => {
    if (!ready) return;
    for (const n of unread) {
      if ((n.kind !== "reminder" && n.kind !== "alert") || shown.current.has(n.key)) continue;
      // Alerta antigo (app fechado na hora): fica só na central, sem aviso flutuante.
      if (n.kind === "alert" && isStale(n.at)) continue;
      shown.current.add(n.key);
      toast(n.task.title, {
        description: n.title,
        icon: <AlarmClock className="size-4 text-primary" />,
        action: { label: "Abrir", onClick: () => openTask(n.task.id) },
        duration: 10_000,
      });
      if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.visibilityState !== "visible") {
        // Via service worker (único jeito no celular). Mesma tag do push: o aparelho mostra uma só.
        const show = async () => {
          const reg = await navigator.serviceWorker?.getRegistration();
          if (reg) await reg.showNotification(n.task.title, { body: n.title, tag: n.key, icon: "/icons/icon-192.png", data: { url: `/?task=${n.task.id}` } });
          else new Notification(n.task.title, { body: n.title, tag: n.key });
        };
        show().catch(() => {});
      }
    }
  }, [unread, ready, openTask]);

  return null;
}

export function NotificationBell({ className }: { className?: string }) {
  const { unread } = useNotifications();
  const { setNotificationsOpen } = useUI();
  return (
    <Button variant="ghost" size="icon" onClick={() => setNotificationsOpen(true)} aria-label={`Notificações${unread.length ? ` (${unread.length} não lidas)` : ""}`} className={cn("relative", className)}>
      {unread.length ? <BellRing className="size-[18px]" /> : <Bell className="size-[18px]" />}
      {unread.length ? (
        <span className="absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white">{unread.length > 9 ? "9+" : unread.length}</span>
      ) : null}
    </Button>
  );
}

const KIND_META = {
  alert: { icon: BellRing, cls: "text-warning bg-warning/15", label: "Alerta" },
  reminder: { icon: AlarmClock, cls: "text-primary bg-primary-soft", label: "Lembrete" },
  overdue: { icon: TriangleAlert, cls: "text-danger bg-danger-soft", label: "Atrasada" },
  today: { icon: CalendarClock, cls: "text-accent bg-accent-soft", label: "Hoje" },
};

export function NotificationsPanel() {
  const { notificationsOpen, setNotificationsOpen, openTask } = useUI();
  const { items, unread, readSet } = useNotifications();
  const mark = useMarkNotificationsRead();

  return (
    <Dialog open={notificationsOpen} onClose={() => setNotificationsOpen(false)} title="Notificações">
      <div className="flex items-center justify-between px-5 pb-2">
        <p className="text-[12px] text-fg-3">{unread.length ? `${unread.length} não lida(s)` : "Tudo em dia"}</p>
        {unread.length ? (
          <Button variant="ghost" size="sm" onClick={() => mark.mutate(unread.map((n) => n.key))}>
            <CheckCheck className="size-3.5" /> Marcar todas como lidas
          </Button>
        ) : null}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {items.length === 0 ? (
          <EmptyState icon={<Bell className="size-5" />} title="Nenhuma notificação" description="Avisos de tarefas que vencem hoje, lembretes e atrasos aparecem aqui." />
        ) : (
          items.map((n) => {
            const meta = KIND_META[n.kind];
            const Icon = meta.icon;
            const read = readSet.has(n.key);
            return (
              <button
                key={n.key}
                type="button"
                onClick={() => {
                  if (!read) mark.mutate([n.key]);
                  setNotificationsOpen(false);
                  openTask(n.task.id);
                }}
                className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-surface-2"
              >
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", meta.cls)}>
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate text-sm", read ? "text-fg-2" : "font-medium")}>{n.task.title}</span>
                  <span className="block text-[12px] text-fg-3">{n.title}</span>
                </span>
                {!read ? <span className="mt-2 size-2 shrink-0 rounded-full bg-primary" aria-label="Não lida" /> : null}
              </button>
            );
          })
        )}
      </div>
      <PushFooter />
    </Dialog>
  );
}

/** Rodapé do painel: convida a ativar o push neste aparelho (ou explica por que não dá). */
function PushFooter() {
  const { state, busy, enable } = usePush();
  if (state.status !== "off" && state.status !== "needs-install") return null;
  return (
    <div className="border-t border-border px-5 py-3 pb-safe">
      {state.status === "off" ? (
        <Button size="sm" variant="outline" className="w-full" onClick={enable} disabled={busy}>
          <BellRing className="size-3.5" /> Receber lembretes mesmo com o app fechado
        </Button>
      ) : (
        <p className="text-center text-[12px] text-fg-3">{PUSH_HINT[state.status]}</p>
      )}
    </div>
  );
}
