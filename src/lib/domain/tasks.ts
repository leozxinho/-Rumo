import type { Priority, Status, TaskDTO } from "@/lib/types";
import { dueMoment, toISODate } from "./dates";

export const PRIORITY_ORDER: Record<Priority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

export const PRIORITY_META: Record<Priority, { label: string; color: string }> = {
  urgent: { label: "Urgente", color: "var(--prio-urgent)" },
  high: { label: "Alta", color: "var(--prio-high)" },
  medium: { label: "Média", color: "var(--prio-medium)" },
  low: { label: "Baixa", color: "var(--prio-low)" },
};

export const STATUS_META: Record<Status, { label: string }> = {
  pending: { label: "Pendente" },
  in_progress: { label: "Em andamento" },
  completed: { label: "Concluída" },
};

export const isDone = (t: TaskDTO) => t.status === "completed";

export function isOverdue(t: TaskDTO, now = new Date()) {
  if (isDone(t) || !t.dueDate) return false;
  if (t.dueTime) return dueMoment(t.dueDate, t.dueTime) < now;
  return t.dueDate < toISODate(now);
}

export function isDueToday(t: TaskDTO, today = toISODate(new Date())) {
  return t.dueDate === today;
}

export type SortKey = "due" | "priority" | "created" | "manual";

export function compareTasks(sort: SortKey): (a: TaskDTO, b: TaskDTO) => number {
  return (a: TaskDTO, b: TaskDTO) => {
    switch (sort) {
      case "due": {
        if (a.dueDate !== b.dueDate) {
          if (!a.dueDate) return 1;
          if (!b.dueDate) return -1;
          return a.dueDate < b.dueDate ? -1 : 1;
        }
        const at = a.dueTime ?? "99:99";
        const bt = b.dueTime ?? "99:99";
        if (at !== bt) return at < bt ? -1 : 1;
        return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
      }
      case "priority": {
        const p = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
        if (p !== 0) return p;
        return compareTasks("due")(a, b);
      }
      case "created":
        return b.createdAt.localeCompare(a.createdAt);
      case "manual":
        return a.position - b.position;
    }
  };
}

export type TaskFilters = {
  q?: string;
  status?: Status | "open" | "all";
  priority?: Priority | "all";
  categoryId?: string | "all" | "none";
  projectId?: string | "all" | "none";
  tagId?: string | "all";
  date?: "all" | "today" | "week" | "overdue" | "nodate" | "upcoming";
};

export function matchesQuery(t: TaskDTO, q: string) {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return (
    t.title.toLowerCase().includes(needle) ||
    (t.description ?? "").toLowerCase().includes(needle) ||
    (t.notes ?? "").toLowerCase().includes(needle) ||
    t.subtasks.some((s) => s.title.toLowerCase().includes(needle))
  );
}

export function applyFilters(tasks: TaskDTO[], f: TaskFilters, now = new Date()) {
  const today = toISODate(now);
  const weekEnd = toISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7));
  return tasks.filter((t) => {
    if (f.q && !matchesQuery(t, f.q)) return false;
    if (f.status && f.status !== "all") {
      if (f.status === "open" ? isDone(t) : t.status !== f.status) return false;
    }
    if (f.priority && f.priority !== "all" && t.priority !== f.priority) return false;
    if (f.categoryId && f.categoryId !== "all") {
      if (f.categoryId === "none" ? t.categoryId !== null : t.categoryId !== f.categoryId) return false;
    }
    if (f.projectId && f.projectId !== "all") {
      if (f.projectId === "none" ? t.projectId !== null : t.projectId !== f.projectId) return false;
    }
    if (f.tagId && f.tagId !== "all" && !t.tagIds.includes(f.tagId)) return false;
    switch (f.date) {
      case "today":
        return t.dueDate === today;
      case "week":
        return !!t.dueDate && t.dueDate >= today && t.dueDate <= weekEnd;
      case "upcoming":
        return !!t.dueDate && t.dueDate > today;
      case "overdue":
        return isOverdue(t, now);
      case "nodate":
        return !t.dueDate;
      default:
        return true;
    }
  });
}

/** Score used to pick "Foco de hoje" automatically when nothing is pinned. */
export function focusScore(t: TaskDTO, now = new Date()) {
  const today = toISODate(now);
  let score = (3 - PRIORITY_ORDER[t.priority]) * 10;
  if (isOverdue(t, now)) score += 25;
  else if (t.dueDate === today) score += 20;
  if (t.status === "in_progress") score += 8;
  return score;
}

/** Pinned focus tasks first, then the most relevant open tasks for today. */
export function pickFocus(tasks: TaskDTO[], limit = 5, now = new Date()) {
  const today = toISODate(now);
  const open = tasks.filter((t) => !isDone(t));
  const pinned = open.filter((t) => t.isFocus);
  const auto = open
    .filter((t) => !t.isFocus && (isOverdue(t, now) || t.dueDate === today || t.priority === "urgent"))
    .sort((a, b) => focusScore(b, now) - focusScore(a, now));
  return { pinned, suggested: auto.slice(0, Math.max(0, limit - pinned.length)) };
}

export function subtaskProgress(t: TaskDTO) {
  const total = t.subtasks.length;
  const done = t.subtasks.filter((s) => s.done).length;
  return { total, done };
}

/** Group by due date (yyyy-MM-dd) preserving chronological order. */
export function groupByDate(tasks: TaskDTO[]) {
  const map = new Map<string, TaskDTO[]>();
  for (const t of [...tasks].sort(compareTasks("due"))) {
    const key = t.dueDate ?? "nodate";
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(t);
  }
  return [...map.entries()];
}

/**
 * Estilo de "card colorido" pela prioridade: fundo tingido e borda na cor da prioridade.
 * Opaco (mistura com --surface), então funciona por cima de qualquer fundo. Concluídas ficam mais apagadas.
 */
export function priorityCardStyle(priority: Priority, done = false): { background: string; borderColor: string } {
  const c = PRIORITY_META[priority].color;
  return {
    background: `color-mix(in srgb, ${c} ${done ? 6 : 16}%, var(--surface))`,
    borderColor: `color-mix(in srgb, ${c} ${done ? 20 : 55}%, transparent)`,
  };
}
