import { format, subMinutes } from "date-fns";
import type { TaskAlertDTO, TaskDTO } from "@/lib/types";
import { parseISODate } from "./dates";

/** Horário-base para alertas relativos quando a tarefa tem data mas não horário. */
export const DEFAULT_DUE_TIME = "09:00";

/** Momento do alerta no fuso do aparelho, ou null se for relativo e a tarefa não tiver prazo. */
export function alertMoment(task: Pick<TaskDTO, "dueDate" | "dueTime">, alert: TaskAlertDTO): Date | null {
  if (alert.offsetMinutes != null) {
    if (!task.dueDate) return null;
    const [h, m] = (task.dueTime ?? DEFAULT_DUE_TIME).split(":").map(Number);
    const due = parseISODate(task.dueDate);
    due.setHours(h, m, 0, 0);
    return subMinutes(due, alert.offsetMinutes);
  }
  if (!alert.date || !alert.time) return null;
  const [h, m] = alert.time.split(":").map(Number);
  const at = parseISODate(alert.date);
  at.setHours(h, m, 0, 0);
  return at;
}

/** Chave da notificação: igual à usada pela Neon Function, para o app e o push não mostrarem duas. */
export function alertKey(alert: TaskAlertDTO, at: Date) {
  return `alert:${alert.id}:${format(at, "yyyy-MM-dd'T'HH:mm")}`;
}

/** "1 dia antes", "2 h antes", "30 min antes". */
export function offsetLabel(minutes: number) {
  if (minutes % 1440 === 0) return `${minutes / 1440} ${minutes === 1440 ? "dia" : "dias"} antes`;
  if (minutes % 60 === 0) return `${minutes / 60} h antes`;
  return `${minutes} min antes`;
}

export const ALERT_PRESETS = [15, 60, 180, 1440, 2880, 10080];
