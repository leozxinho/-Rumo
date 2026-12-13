import { format, formatDistanceToNowStrict } from "date-fns";
import { ptBR } from "date-fns/locale";
import { addDaysISO, parseISODate, toISODate } from "./domain/dates";

export function dueLabel(dueDate: string, now = new Date()) {
  const today = toISODate(now);
  if (dueDate === today) return "Hoje";
  if (dueDate === addDaysISO(today, 1)) return "Amanhã";
  if (dueDate === addDaysISO(today, -1)) return "Ontem";
  const d = parseISODate(dueDate);
  const diff = Math.round((d.getTime() - parseISODate(today).getTime()) / 86400000);
  if (diff > 1 && diff < 7) return capitalize(format(d, "EEEE", { locale: ptBR }));
  return format(d, d.getFullYear() === now.getFullYear() ? "d 'de' MMM" : "d MMM yyyy", { locale: ptBR });
}

export function dayHeading(dueDate: string, now = new Date()) {
  const label = dueLabel(dueDate, now);
  const d = parseISODate(dueDate);
  const full = format(d, "EEEE, d 'de' MMMM", { locale: ptBR });
  return ["Hoje", "Amanhã", "Ontem"].includes(label) ? `${label} · ${full}` : capitalize(full);
}

export function longDate(d = new Date()) {
  return capitalize(format(d, "EEEE, d 'de' MMMM", { locale: ptBR }));
}

export function relative(iso: string) {
  return formatDistanceToNowStrict(new Date(iso), { locale: ptBR, addSuffix: true });
}

export function dateTime(iso: string) {
  return format(new Date(iso), "d MMM, HH:mm", { locale: ptBR });
}

export function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function greeting(now = new Date()) {
  const h = now.getHours();
  if (h < 5) return "Boa noite";
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

export function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}
