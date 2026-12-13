"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import type {
  ActivityDTO,
  CategoryDTO,
  MeDTO,
  ProjectDTO,
  SettingsDTO,
  StatsDTO,
  SubtaskDTO,
  TagDTO,
  TaskDTO,
} from "@/lib/types";
import type { AlertCreateInput, TaskCreateInput, TaskUpdateInput } from "@/lib/validation";

export const keys = {
  me: ["me"] as const,
  tasks: ["tasks"] as const,
  categories: ["categories"] as const,
  projects: ["projects"] as const,
  tags: ["tags"] as const,
  stats: ["stats"] as const,
  activity: ["activity"] as const,
  notificationReads: ["notification-reads"] as const,
};

/* ---------- Queries ---------- */

export const useMe = () => useQuery({ queryKey: keys.me, queryFn: () => api.get<MeDTO>("/api/me") });
export const useTasks = () => useQuery({ queryKey: keys.tasks, queryFn: () => api.get<TaskDTO[]>("/api/tasks") });
export const useCategories = () =>
  useQuery({ queryKey: keys.categories, queryFn: () => api.get<CategoryDTO[]>("/api/categories") });
export const useProjects = () => useQuery({ queryKey: keys.projects, queryFn: () => api.get<ProjectDTO[]>("/api/projects") });
export const useTags = () => useQuery({ queryKey: keys.tags, queryFn: () => api.get<TagDTO[]>("/api/tags") });
export const useStats = () => useQuery({ queryKey: keys.stats, queryFn: () => api.get<StatsDTO>("/api/stats") });
export const useActivity = (limit = 50) =>
  useQuery({ queryKey: [...keys.activity, limit], queryFn: () => api.get<ActivityDTO[]>(`/api/activity?limit=${limit}`) });
export const useNotificationReads = () =>
  useQuery({ queryKey: keys.notificationReads, queryFn: () => api.get<string[]>("/api/notifications") });

/* ---------- Helpers ---------- */

function errorToast(err: unknown) {
  toast.error(err instanceof ApiError ? err.message : "Algo deu errado. Tente novamente.");
}

function setTask(qc: QueryClient, task: TaskDTO) {
  qc.setQueryData<TaskDTO[]>(keys.tasks, (old) => {
    if (!old) return [task];
    const idx = old.findIndex((t) => t.id === task.id);
    if (idx === -1) return [...old, task];
    const next = [...old];
    next[idx] = task;
    return next;
  });
}

/** Stats and history depend on tasks: refresh them after any task change. */
function invalidateDerived(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: keys.stats });
  qc.invalidateQueries({ queryKey: keys.activity });
}

/* ---------- Task mutations ---------- */

export function useCreateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: TaskCreateInput) => api.post<TaskDTO>("/api/tasks", input),
    onSuccess: (task) => {
      setTask(qc, task);
      invalidateDerived(qc);
    },
  });
}

/**
 * Optimistic update: the UI changes immediately, then reconciles with the
 * server response (or rolls back with an error toast).
 */
export function useUpdateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: TaskUpdateInput; silent?: boolean }) =>
      api.patch<{ task: TaskDTO; spawned: TaskDTO | null }>(`/api/tasks/${id}`, patch),
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: keys.tasks });
      const previous = qc.getQueryData<TaskDTO[]>(keys.tasks);
      qc.setQueryData<TaskDTO[]>(keys.tasks, (old) =>
        old?.map((t) => {
          if (t.id !== id) return t;
          const { tagIds, ...rest } = patch;
          const next: TaskDTO = { ...t, ...(rest as Partial<TaskDTO>), ...(tagIds ? { tagIds } : {}) };
          if (patch.status === "completed" && t.status !== "completed") next.completedAt = new Date().toISOString();
          if (patch.status && patch.status !== "completed") next.completedAt = null;
          if (patch.dueDate === null) next.dueTime = null;
          return next;
        }),
      );
      return { previous };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.previous) qc.setQueryData(keys.tasks, ctx.previous);
      errorToast(err);
    },
    onSuccess: ({ task, spawned }, vars) => {
      setTask(qc, task);
      if (spawned) {
        setTask(qc, spawned);
        if (!vars.silent) toast.success("Próxima ocorrência criada", { description: spawned.title });
      }
      invalidateDerived(qc);
    },
  });
}

export function useDeleteTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del(`/api/tasks/${id}`),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: keys.tasks });
      const previous = qc.getQueryData<TaskDTO[]>(keys.tasks);
      qc.setQueryData<TaskDTO[]>(keys.tasks, (old) => old?.filter((t) => t.id !== id));
      return { previous };
    },
    onError: (err, _id, ctx) => {
      if (ctx?.previous) qc.setQueryData(keys.tasks, ctx.previous);
      errorToast(err);
    },
    onSuccess: () => {
      toast.success("Tarefa excluída");
      invalidateDerived(qc);
    },
  });
}

export function useDuplicateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<TaskDTO>(`/api/tasks/${id}/duplicate`),
    onSuccess: (task) => {
      setTask(qc, task);
      invalidateDerived(qc);
      toast.success("Tarefa duplicada");
    },
    onError: errorToast,
  });
}

/* ---------- Subtasks ---------- */

export function useSubtaskMutations(taskId: string) {
  const qc = useQueryClient();

  const patchLocal = (fn: (subs: SubtaskDTO[]) => SubtaskDTO[]) => {
    const previous = qc.getQueryData<TaskDTO[]>(keys.tasks);
    qc.setQueryData<TaskDTO[]>(keys.tasks, (old) => old?.map((t) => (t.id === taskId ? { ...t, subtasks: fn(t.subtasks) } : t)));
    return { previous };
  };
  const rollback = (err: unknown, _v: unknown, ctx?: { previous?: TaskDTO[] }) => {
    if (ctx?.previous) qc.setQueryData(keys.tasks, ctx.previous);
    errorToast(err);
  };

  const add = useMutation({
    mutationFn: (title: string) => api.post<TaskDTO>(`/api/tasks/${taskId}/subtasks`, { title }),
    onSuccess: (task) => setTask(qc, task),
    onError: errorToast,
  });
  const update = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<Pick<SubtaskDTO, "title" | "done" | "position">> }) =>
      api.patch<TaskDTO>(`/api/subtasks/${id}`, patch),
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: keys.tasks });
      return patchLocal((subs) => subs.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    },
    onSuccess: (task) => setTask(qc, task),
    onError: rollback,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.del<TaskDTO>(`/api/subtasks/${id}`),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: keys.tasks });
      return patchLocal((subs) => subs.filter((s) => s.id !== id));
    },
    onSuccess: (task) => setTask(qc, task),
    onError: rollback,
  });
  return { add, update, remove };
}

/* ---------- Alertas ---------- */

export function useAlertMutations(taskId: string) {
  const qc = useQueryClient();
  const add = useMutation({
    mutationFn: (input: AlertCreateInput) => api.post<TaskDTO>(`/api/tasks/${taskId}/alerts`, input),
    onSuccess: (task) => {
      setTask(qc, task);
      toast.success("Alerta criado");
    },
    onError: errorToast,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.del<TaskDTO>(`/api/alerts/${id}`),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: keys.tasks });
      const previous = qc.getQueryData<TaskDTO[]>(keys.tasks);
      qc.setQueryData<TaskDTO[]>(keys.tasks, (old) => old?.map((t) => (t.id === taskId ? { ...t, alerts: t.alerts.filter((a) => a.id !== id) } : t)));
      return { previous };
    },
    onSuccess: (task) => setTask(qc, task),
    onError: (err, _id, ctx) => {
      if (ctx?.previous) qc.setQueryData(keys.tasks, ctx.previous);
      errorToast(err);
    },
  });
  return { add, remove };
}

/* ---------- Catalog (categories, tags, projects) ---------- */

function useCatalogMutations<T extends { id: string }, C, U>(key: readonly string[], base: string, label: string) {
  const qc = useQueryClient();
  const create = useMutation({
    mutationFn: (input: C) => api.post<T>(base, input),
    onSuccess: (item) => qc.setQueryData<T[]>(key, (old) => [...(old ?? []), item]),
  });
  const update = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: U }) => api.patch<T>(`${base}/${id}`, patch),
    onSuccess: (item) => {
      qc.setQueryData<T[]>(key, (old) => old?.map((x) => (x.id === item.id ? item : x)));
      qc.invalidateQueries({ queryKey: keys.stats });
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.del(`${base}/${id}`),
    onSuccess: (_r, id) => {
      qc.setQueryData<T[]>(key, (old) => old?.filter((x) => x.id !== id));
      // References on tasks are cleared by the database (ON DELETE SET NULL / CASCADE).
      qc.invalidateQueries({ queryKey: keys.tasks });
      qc.invalidateQueries({ queryKey: keys.stats });
      toast.success(`${label} excluído(a)`);
    },
    onError: errorToast,
  });
  return { create, update, remove };
}

export const useCategoryMutations = () =>
  useCatalogMutations<CategoryDTO, { name: string; color: string }, Partial<{ name: string; color: string }>>(
    keys.categories,
    "/api/categories",
    "Categoria",
  );
export const useTagMutations = () =>
  useCatalogMutations<TagDTO, { name: string; color: string }, Partial<{ name: string; color: string }>>(keys.tags, "/api/tags", "Tag");
export const useProjectMutations = () =>
  useCatalogMutations<ProjectDTO, Omit<ProjectDTO, "id" | "createdAt" | "status"> & { status?: ProjectDTO["status"] }, Partial<Omit<ProjectDTO, "id" | "createdAt">>>(
    keys.projects,
    "/api/projects",
    "Projeto",
  );

/* ---------- Settings & notifications ---------- */

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<SettingsDTO>) => api.patch<SettingsDTO>("/api/settings", patch),
    onMutate: async (patch) => {
      const previous = qc.getQueryData<MeDTO>(keys.me);
      if (previous) qc.setQueryData<MeDTO>(keys.me, { ...previous, settings: { ...previous.settings, ...patch } });
      return { previous };
    },
    onError: (err, _p, ctx) => {
      if (ctx?.previous) qc.setQueryData(keys.me, ctx.previous);
      errorToast(err);
    },
    onSuccess: (settings) => {
      qc.setQueryData<MeDTO>(keys.me, (old) => (old ? { ...old, settings } : old));
      qc.invalidateQueries({ queryKey: keys.stats });
    },
  });
}

export function useMarkNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (keysToMark: string[]) => api.post<string[]>("/api/notifications", { keys: keysToMark }),
    onMutate: (keysToMark) => {
      qc.setQueryData<string[]>(keys.notificationReads, (old) => [...new Set([...(old ?? []), ...keysToMark])]);
    },
    onSuccess: (all) => qc.setQueryData(keys.notificationReads, all),
    onError: errorToast,
  });
}
