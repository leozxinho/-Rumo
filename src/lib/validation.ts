import { z } from "zod";

/**
 * Validation schemas shared by the browser (forms) and the server (route handlers).
 * The server always re-validates: never trust the client.
 */

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida")
  .refine((v) => !Number.isNaN(new Date(`${v}T00:00:00Z`).getTime()), "Data inválida");
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Horário inválido (HH:MM)");
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida");
/** `max` omitido = sem limite de tamanho. */
const optionalText = (max?: number) =>
  (max ? z.string().trim().max(max, `Máximo de ${max} caracteres`) : z.string().trim())
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

export const PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export const STATUSES = ["pending", "in_progress", "completed"] as const;
export const PROJECT_STATUSES = ["active", "paused", "completed", "archived"] as const;

export const recurrenceSchema = z
  .object({
    freq: z.enum(["daily", "weekly", "monthly", "custom"]),
    interval: z.number().int().min(1, "Mínimo 1").max(365, "Máximo 365"),
    unit: z.enum(["day", "week", "month"]).optional(),
    weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
    until: isoDate.nullable().optional(),
  })
  .refine((r) => r.freq !== "custom" || !!r.unit, { message: "Escolha a unidade", path: ["unit"] });

export type RecurrenceInput = z.infer<typeof recurrenceSchema>;

const taskFields = {
  title: z.string().trim().min(1, "Informe um título").max(200, "Máximo de 200 caracteres"),
  description: optionalText(), // Markdown, sem limite
  notes: optionalText(5000),
  dueDate: isoDate.nullable().optional(),
  dueTime: hhmm.nullable().optional(),
  priority: z.enum(PRIORITIES).optional(),
  status: z.enum(STATUSES).optional(),
  categoryId: z.uuid().nullable().optional(),
  projectId: z.uuid().nullable().optional(),
  isFocus: z.boolean().optional(),
  position: z.number().finite().optional(),
  recurrence: recurrenceSchema.nullable().optional(),
  tagIds: z.array(z.uuid()).max(30).optional(),
};

export const taskCreateSchema = z
  .object({
    ...taskFields,
    subtasks: z.array(z.string().trim().min(1).max(200)).max(100).optional(),
  })
  .refine((t) => !t.dueTime || !!t.dueDate, { message: "Defina a data antes do horário", path: ["dueTime"] })
  .refine((t) => !t.recurrence || !!t.dueDate, {
    message: "Tarefas recorrentes precisam de uma data de vencimento",
    path: ["recurrence"],
  });

export const taskUpdateSchema = z.object(taskFields).partial();

export type TaskCreateInput = z.infer<typeof taskCreateSchema>;
export type TaskUpdateInput = z.infer<typeof taskUpdateSchema>;

/** Alerta: "X minutos antes do prazo" ou data e hora fixas, com mensagem opcional. */
export const alertCreateSchema = z.union([
  z.object({
    offsetMinutes: z.number().int().min(1, "Antecedência inválida").max(60 * 24 * 60, "Máximo de 60 dias"),
    message: z.string().trim().max(200).nullable().optional(),
  }),
  z.object({
    date: isoDate,
    time: hhmm,
    message: z.string().trim().max(200).nullable().optional(),
  }),
]);
export type AlertCreateInput = z.infer<typeof alertCreateSchema>;

export const subtaskCreateSchema = z.object({
  title: z.string().trim().min(1, "Informe a subtarefa").max(200),
});
export const subtaskUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    done: z.boolean(),
    position: z.number().finite(),
  })
  .partial();

export const categorySchema = z.object({
  name: z.string().trim().min(1, "Informe um nome").max(40, "Máximo de 40 caracteres"),
  color: hexColor,
});
export const categoryUpdateSchema = categorySchema.partial().extend({ position: z.number().finite().optional() });

export const tagSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Informe um nome")
    .max(30, "Máximo de 30 caracteres")
    .transform((v) => v.replace(/^#/, "")),
  color: hexColor,
});
export const tagUpdateSchema = tagSchema.partial();

export const projectSchema = z
  .object({
    name: z.string().trim().min(1, "Informe um nome").max(80, "Máximo de 80 caracteres"),
    description: optionalText(2000),
    color: hexColor,
    startDate: isoDate.nullable().optional(),
    dueDate: isoDate.nullable().optional(),
    status: z.enum(PROJECT_STATUSES).optional(),
  })
  .refine((p) => !p.startDate || !p.dueDate || p.startDate <= p.dueDate, {
    message: "O prazo deve ser depois do início",
    path: ["dueDate"],
  });
export const projectUpdateSchema = z
  .object({
    name: z.string().trim().min(1, "Informe um nome").max(80),
    description: optionalText(2000),
    color: hexColor,
    startDate: isoDate.nullable(),
    dueDate: isoDate.nullable(),
    status: z.enum(PROJECT_STATUSES),
  })
  .partial();

export const settingsUpdateSchema = z
  .object({
    displayName: optionalText(60),
    theme: z.enum(["dark", "light", "system"]),
    timezone: z.string().min(1).max(64).refine(isValidTimezone, "Fuso horário inválido"),
    weekStartsOn: z.union([z.literal(0), z.literal(1)]),
    remindersEnabled: z.boolean(),
    reminderLeadMinutes: z.number().int().min(0).max(24 * 60),
  })
  .partial();

export const notificationReadSchema = z.object({
  keys: z.array(z.string().min(1).max(200)).min(1).max(500),
});

export function isValidTimezone(tz: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Flattens zod issues into { field: message } for forms. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
