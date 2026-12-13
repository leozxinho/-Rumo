import type { RecurrenceRule } from "@/db/schema";

/** Wire types returned by the API (dates serialized as strings). */

export type Priority = "low" | "medium" | "high" | "urgent";
export type Status = "pending" | "in_progress" | "completed";
export type ProjectStatus = "active" | "paused" | "completed" | "archived";

export type SubtaskDTO = {
  id: string;
  taskId: string;
  title: string;
  done: boolean;
  position: number;
};

/** Alerta de uma tarefa: relativo ao prazo (offsetMinutes) ou em data/hora fixas (date + time). */
export type TaskAlertDTO = {
  id: string;
  offsetMinutes: number | null;
  date: string | null;
  time: string | null;
  message: string | null;
};

export type TaskDTO = {
  id: string;
  title: string;
  description: string | null;
  notes: string | null;
  dueDate: string | null;
  dueTime: string | null;
  priority: Priority;
  status: Status;
  categoryId: string | null;
  projectId: string | null;
  isFocus: boolean;
  position: number;
  recurrence: RecurrenceRule | null;
  seriesId: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  subtasks: SubtaskDTO[];
  tagIds: string[];
  alerts: TaskAlertDTO[];
};

export type CategoryDTO = { id: string; name: string; color: string; position: number };
export type TagDTO = { id: string; name: string; color: string };
export type ProjectDTO = {
  id: string;
  name: string;
  description: string | null;
  color: string;
  startDate: string | null;
  dueDate: string | null;
  status: ProjectStatus;
  createdAt: string;
};

export type SettingsDTO = {
  displayName: string | null;
  theme: "dark" | "light" | "system";
  timezone: string;
  weekStartsOn: number;
  remindersEnabled: boolean;
  reminderLeadMinutes: number;
};

export type MeDTO = {
  user: { id: string; name: string | null; email: string };
  settings: SettingsDTO;
};

export type ActivityDTO = {
  id: string;
  taskId: string | null;
  taskTitle: string;
  action: "created" | "updated" | "completed" | "reopened" | "status_changed" | "deleted" | "duplicated";
  meta: Record<string, unknown> | null;
  createdAt: string;
};

export type StatsDTO = {
  timezone: string;
  today: string;
  completedToday: number;
  completedWeek: number;
  completedMonth: number;
  createdLast30: number;
  completedOfCreatedLast30: number;
  totalTasks: number;
  totalCompleted: number;
  onTimeRate: number | null;
  currentStreak: number;
  bestStreak: number;
  daily: { date: string; completed: number; created: number }[];
  weekly: { weekStart: string; completed: number }[];
  byPriority: { priority: Priority; pending: number; completed: number }[];
  byCategory: { categoryId: string | null; name: string; color: string; pending: number; completed: number }[];
  byWeekday: { weekday: number; completed: number }[];
};
