import type { RecurrenceRule } from "@/db/schema";
import { addDaysISO, addMonthsISO, parseISODate, weekdayOf } from "./dates";

/**
 * Computes the next due date for a recurring task, strictly after `from`.
 * Returns null when the series has ended (`until`).
 */
export function nextOccurrence(from: string, rule: RecurrenceRule): string | null {
  const interval = Math.max(1, rule.interval || 1);
  const unit = rule.freq === "custom" ? rule.unit ?? "day" : rule.freq === "daily" ? "day" : rule.freq === "weekly" ? "week" : "month";

  let next: string;
  if (unit === "day") {
    next = addDaysISO(from, interval);
  } else if (unit === "month") {
    next = addMonthsISO(from, interval);
  } else {
    const weekdays = [...new Set(rule.weekdays ?? [])].sort((a, b) => a - b);
    if (weekdays.length === 0) {
      next = addDaysISO(from, 7 * interval);
    } else {
      // Next selected weekday in the current week, else first selected weekday `interval` weeks later.
      const current = weekdayOf(from);
      const later = weekdays.find((w) => w > current);
      if (later !== undefined) {
        next = addDaysISO(from, later - current);
      } else {
        const startOfWeek = addDaysISO(from, -current);
        next = addDaysISO(startOfWeek, 7 * interval + weekdays[0]);
      }
    }
  }

  if (rule.until && parseISODate(next) > parseISODate(rule.until)) return null;
  return next;
}

const WEEKDAY_SHORT = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export function describeRecurrence(rule: RecurrenceRule | null | undefined): string | null {
  if (!rule) return null;
  const n = rule.interval || 1;
  const days = rule.weekdays?.length ? ` (${[...rule.weekdays].sort().map((d) => WEEKDAY_SHORT[d]).join(", ")})` : "";
  switch (rule.freq) {
    case "daily":
      return n === 1 ? "Todos os dias" : `A cada ${n} dias`;
    case "weekly":
      return (n === 1 ? "Toda semana" : `A cada ${n} semanas`) + days;
    case "monthly":
      return n === 1 ? "Todo mês" : `A cada ${n} meses`;
    case "custom": {
      const unit = rule.unit ?? "day";
      const label = unit === "day" ? (n === 1 ? "dia" : "dias") : unit === "week" ? (n === 1 ? "semana" : "semanas") : n === 1 ? "mês" : "meses";
      return `A cada ${n} ${label}${unit === "week" ? days : ""}`;
    }
  }
}
