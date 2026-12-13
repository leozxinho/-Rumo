/**
 * Date helpers. Due dates are plain calendar dates ("yyyy-MM-dd") with an
 * optional wall-clock time ("HH:mm"); they are interpreted in the user's timezone.
 */

export function pad(n: number) {
  return String(n).padStart(2, "0");
}

/** yyyy-MM-dd of a Date in the local (browser) timezone. */
export function toISODate(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** yyyy-MM-dd for "now" in an IANA timezone (server side). */
export function todayInTimezone(tz: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return parts; // en-CA formats as yyyy-MM-dd
}

/** Parses yyyy-MM-dd as a local Date at midnight. */
export function parseISODate(s: string) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDaysISO(s: string, days: number) {
  const d = parseISODate(s);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** Adds months clamping to the last day of the target month (Jan 31 + 1m = Feb 28/29). */
export function addMonthsISO(s: string, months: number, anchorDay?: number) {
  const d = parseISODate(s);
  const day = anchorDay ?? d.getDate();
  const target = new Date(d.getFullYear(), d.getMonth() + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, lastDay));
  return toISODate(target);
}

export function weekdayOf(s: string) {
  return parseISODate(s).getDay();
}

/** Due moment as a local Date; tasks without time are due at the end of the day. */
export function dueMoment(dueDate: string, dueTime: string | null | undefined) {
  const d = parseISODate(dueDate);
  if (dueTime) {
    const [h, m] = dueTime.split(":").map(Number);
    d.setHours(h, m, 0, 0);
  } else {
    d.setHours(23, 59, 59, 999);
  }
  return d;
}

export function normalizeTime(t: string | null | undefined) {
  return t ? t.slice(0, 5) : null;
}
