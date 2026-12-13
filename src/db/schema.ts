import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Domain schema for Rumo.
 *
 * Users live in the managed `neon_auth.user` table (Neon Auth / Better Auth).
 * Every domain row carries `user_id` (uuid) and every query is scoped by it.
 * The FK to neon_auth.user is added in the migration SQL, so drizzle-kit
 * never tries to manage the auth schema.
 */

export const priorityEnum = pgEnum("task_priority", ["low", "medium", "high", "urgent"]);
export const statusEnum = pgEnum("task_status", ["pending", "in_progress", "completed"]);
export const projectStatusEnum = pgEnum("project_status", ["active", "paused", "completed", "archived"]);
export const themeEnum = pgEnum("theme_preference", ["dark", "light", "system"]);

export type RecurrenceRule = {
  freq: "daily" | "weekly" | "monthly" | "custom";
  /** Every N units (custom uses `unit`). */
  interval: number;
  /** Only for custom. */
  unit?: "day" | "week" | "month";
  /** 0 (Sunday) … 6 (Saturday). Used by weekly / custom-week. */
  weekdays?: number[];
  /** Optional ISO date (yyyy-MM-dd) after which no new occurrence is created. */
  until?: string | null;
};

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const userSettings = pgTable("user_settings", {
  userId: uuid("user_id").primaryKey(),
  displayName: text("display_name"),
  theme: themeEnum("theme").notNull().default("dark"),
  timezone: text("timezone").notNull().default("America/Sao_Paulo"),
  weekStartsOn: integer("week_starts_on").notNull().default(1),
  remindersEnabled: boolean("reminders_enabled").notNull().default(true),
  reminderLeadMinutes: integer("reminder_lead_minutes").notNull().default(30),
  ...timestamps,
});

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    name: text("name").notNull(),
    color: text("color").notNull(),
    position: doublePrecision("position").notNull().default(0),
    ...timestamps,
  },
  (t) => [uniqueIndex("categories_user_name_uq").on(t.userId, sql`lower(${t.name})`)],
);

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    color: text("color").notNull(),
    startDate: date("start_date"),
    dueDate: date("due_date"),
    status: projectStatusEnum("status").notNull().default("active"),
    ...timestamps,
  },
  (t) => [index("projects_user_idx").on(t.userId)],
);

export const tags = pgTable(
  "tags",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    name: text("name").notNull(),
    color: text("color").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("tags_user_name_uq").on(t.userId, sql`lower(${t.name})`)],
);

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    notes: text("notes"),
    dueDate: date("due_date"),
    dueTime: time("due_time"),
    priority: priorityEnum("priority").notNull().default("medium"),
    status: statusEnum("status").notNull().default("pending"),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    /** Pinned to "Foco de hoje". */
    isFocus: boolean("is_focus").notNull().default(false),
    /** Ordering inside a Kanban column / list. */
    position: doublePrecision("position").notNull().default(0),
    recurrence: jsonb("recurrence").$type<RecurrenceRule | null>(),
    /** Shared by every occurrence of a recurring series. */
    seriesId: uuid("series_id"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("tasks_user_status_idx").on(t.userId, t.status),
    index("tasks_user_due_idx").on(t.userId, t.dueDate),
    index("tasks_user_completed_idx").on(t.userId, t.completedAt),
    index("tasks_project_idx").on(t.projectId),
  ],
);

export const subtasks = pgTable(
  "subtasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    done: boolean("done").notNull().default(false),
    position: doublePrecision("position").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("subtasks_task_idx").on(t.taskId)],
);

export const taskTags = pgTable(
  "task_tags",
  {
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    tagId: uuid("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.taskId, t.tagId] }), index("task_tags_tag_idx").on(t.tagId)],
);

export const activityActionEnum = pgEnum("activity_action", [
  "created",
  "updated",
  "completed",
  "reopened",
  "status_changed",
  "deleted",
  "duplicated",
]);

/** Append-only history. task_id is not an FK so history survives deletion. */
export const activityLog = pgTable(
  "activity_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    taskId: uuid("task_id"),
    taskTitle: text("task_title").notNull(),
    action: activityActionEnum("action").notNull(),
    meta: jsonb("meta").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("activity_user_created_idx").on(t.userId, t.createdAt)],
);

/** Notifications the user has already read/dismissed (notifications themselves are derived from tasks). */
export const notificationReads = pgTable(
  "notification_reads",
  {
    userId: uuid("user_id").notNull(),
    key: text("key").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);

/**
 * Alertas configurados pelo usuário numa tarefa. Dois tipos:
 * - relativo ao prazo: offset_minutes antes do vencimento (acompanha o prazo se ele mudar);
 * - data e hora fixas: remind_date + remind_time, no fuso do usuário.
 * message é o "sobre o quê" do aviso (opcional).
 */
export const taskAlerts = pgTable(
  "task_alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    offsetMinutes: integer("offset_minutes"),
    remindDate: date("remind_date"),
    remindTime: time("remind_time"),
    message: text("message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("task_alerts_task_idx").on(t.taskId),
    check("task_alerts_kind_ck", sql`(${t.offsetMinutes} IS NOT NULL) <> (${t.remindDate} IS NOT NULL AND ${t.remindTime} IS NOT NULL)`),
  ],
);

/** Aparelhos que aceitaram notificações push (Web Push). Um usuário pode ter vários. */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("push_subscriptions_endpoint_uq").on(t.endpoint), index("push_subscriptions_user_idx").on(t.userId)],
);

/** Lembretes já enviados por push: garante um envio só por lembrete, mesmo com várias execuções do agendador. */
export const pushDeliveries = pgTable(
  "push_deliveries",
  {
    userId: uuid("user_id").notNull(),
    key: text("key").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);

export type Task = typeof tasks.$inferSelect;
export type Subtask = typeof subtasks.$inferSelect;
export type TaskAlert = typeof taskAlerts.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type Tag = typeof tags.$inferSelect;
export type UserSettings = typeof userSettings.$inferSelect;
export type Activity = typeof activityLog.$inferSelect;
