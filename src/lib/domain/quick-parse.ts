import type { Priority } from "@/lib/types";
import { pad, toISODate } from "./dates";

export type QuickParse = {
  title: string;
  dueDate?: string;
  dueTime?: string;
  priority?: Priority;
  tagNames: string[];
  categoryName?: string;
  /** Matched fragments, to show as chips in the UI. */
  tokens: { kind: "date" | "time" | "priority" | "tag" | "category"; text: string }[];
};

const WEEKDAYS: Record<string, number> = {
  domingo: 0, dom: 0,
  segunda: 1, seg: 1, "segunda-feira": 1,
  terça: 2, terca: 2, ter: 2, "terça-feira": 2, "terca-feira": 2,
  quarta: 3, qua: 3, "quarta-feira": 3,
  quinta: 4, qui: 4, "quinta-feira": 4,
  sexta: 5, sex: 5, "sexta-feira": 5,
  sábado: 6, sabado: 6, sab: 6, sáb: 6,
};

const PRIORITIES: Record<string, Priority> = {
  urgente: "urgent", u: "urgent", "1": "urgent",
  alta: "high", a: "high", "2": "high",
  média: "medium", media: "medium", m: "medium", "3": "medium",
  baixa: "low", b: "low", "4": "low",
};

/**
 * Parses natural-language hints in Portuguese from a quick-add line:
 *   "Pagar boleto amanhã 10h !alta #contas @financeiro"
 */
export function quickParse(input: string, now = new Date()): QuickParse {
  let text = ` ${input} `;
  const out: QuickParse = { title: "", tagNames: [], tokens: [] };
  const take = (re: RegExp, fn: (m: RegExpMatchArray) => boolean) => {
    const m = text.match(re);
    if (m && fn(m)) text = text.replace(m[0], " ");
  };

  // Priority: !alta, !urgente, !1
  take(/\s!(\p{L}+|\d)(?=\s)/iu, (m) => {
    const p = PRIORITIES[m[1].toLowerCase()];
    if (!p) return false;
    out.priority = p;
    out.tokens.push({ kind: "priority", text: m[0].trim() });
    return true;
  });

  // Tags: #tag (multiple)
  for (;;) {
    const m = text.match(/\s#([\p{L}\p{N}_-]{1,30})(?=\s)/u);
    if (!m) break;
    out.tagNames.push(m[1]);
    out.tokens.push({ kind: "tag", text: m[0].trim() });
    text = text.replace(m[0], " ");
  }

  // Category: @nome
  take(/\s@([\p{L}\p{N}_-]{1,40})(?=\s)/u, (m) => {
    out.categoryName = m[1];
    out.tokens.push({ kind: "category", text: m[0].trim() });
    return true;
  });

  // Time: 14h, 14h30, 14:30, às 9h
  take(/\s(?:às\s|as\s)?([01]?\d|2[0-3])(?:h([0-5]\d)?|:([0-5]\d))(?=\s)/i, (m) => {
    const h = Number(m[1]);
    const min = Number(m[2] ?? m[3] ?? 0);
    out.dueTime = `${pad(h)}:${pad(min)}`;
    out.tokens.push({ kind: "time", text: m[0].trim() });
    return true;
  });

  // Dates
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const setDate = (d: Date, raw: string) => {
    out.dueDate = toISODate(d);
    out.tokens.push({ kind: "date", text: raw.trim() });
  };
  take(/\sdepois de amanh[ãa](?=\s)/i, (m) => {
    setDate(new Date(base.getFullYear(), base.getMonth(), base.getDate() + 2), m[0]);
    return true;
  });
  if (!out.dueDate)
    take(/\samanh[ãa](?=\s)/i, (m) => {
      setDate(new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1), m[0]);
      return true;
    });
  if (!out.dueDate)
    take(/\shoje(?=\s)/i, (m) => {
      setDate(base, m[0]);
      return true;
    });
  if (!out.dueDate)
    take(/\s(?:dia\s)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=\s)/, (m) => {
      const day = Number(m[1]);
      const month = Number(m[2]) - 1;
      let year = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : base.getFullYear();
      let d = new Date(year, month, day);
      if (d.getMonth() !== month || d.getDate() !== day) return false;
      if (!m[3] && d < base) {
        year += 1;
        d = new Date(year, month, day);
      }
      setDate(d, m[0]);
      return true;
    });
  if (!out.dueDate)
    take(/\s(?:(?:na|no|próxima|proxima|próximo|proximo)\s)?(domingo|segunda(?:-feira)?|ter[çc]a(?:-feira)?|quarta(?:-feira)?|quinta(?:-feira)?|sexta(?:-feira)?|s[áa]bado)(?=\s)/i, (m) => {
      const target = WEEKDAYS[m[1].toLowerCase()];
      if (target === undefined) return false;
      let diff = (target - base.getDay() + 7) % 7;
      if (diff === 0) diff = 7;
      setDate(new Date(base.getFullYear(), base.getMonth(), base.getDate() + diff), m[0]);
      return true;
    });

  if (out.dueTime && !out.dueDate) out.dueDate = toISODate(base);
  out.title = text.replace(/\s+/g, " ").trim();
  return out;
}
