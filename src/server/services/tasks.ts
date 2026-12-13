import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db, type Tx } from "@/db";
import { categories, projects, subtasks, tags, tasks, taskTags, type Subtask, type Task } from "@/db/schema";
import { normalizeTime } from "@/lib/domain/dates";
import { nextOccurrence } from "@/lib/domain/recurrence";
import type { TaskDTO } from "@/lib/types";
import type { TaskCreateInput, TaskUpdateInput } from "@/lib/validation";
import { HttpError, notFound } from "../http";
import { logActivity } from "./activity";

function toDTO(t: Task, subs: Subtask[], tagIds: string[]): TaskDTO {
  return {
    id: t.id,
    title: t.title,
    description: t.description,
    notes: t.notes,
    dueDate: t.dueDate,
    dueTime: normalizeTime(t.dueTime),
    priority: t.priority,
    status: t.status,
    categoryId: t.categoryId,
    projectId: t.projectId,
    isFocus: t.isFocus,
    position: t.position,
    recurrence: t.recurrence ?? null,
    seriesId: t.seriesId,
    completedAt: t.completedAt?.toISOString() ?? null,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
    subtasks: subs
      .sort((a, b) => a.position - b.position)
      .map((s) => ({ id: s.id, taskId: s.taskId, title: s.title, done: s.done, position: s.position })),
    tagIds,
  };
}

async function hydrate(rows: Task[], tx: Tx | typeof db = db): Promise<TaskDTO[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [subs, links] = await Promise.all([
    tx.select().from(subtasks).where(inArray(subtasks.taskId, ids)),
    tx.select().from(taskTags).where(inArray(taskTags.taskId, ids)),
  ]);
  const subsBy = new Map<string, Subtask[]>();
  for (const s of subs) subsBy.set(s.taskId, [...(subsBy.get(s.taskId) ?? []), s]);
  const tagsBy = new Map<string, string[]>();
  for (const l of links) tagsBy.set(l.taskId, [...(tagsBy.get(l.taskId) ?? []), l.tagId]);
  return rows.map((r) => toDTO(r, subsBy.get(r.id) ?? [], tagsBy.get(r.id) ?? []));
}

export async function listTasks(userId: string) {
  const rows = await db.select().from(tasks).where(eq(tasks.userId, userId)).orderBy(asc(tasks.position));
  return hydrate(rows);
}

export async function getTask(userId: string, id: string, tx: Tx | typeof db = db) {
  const [row] = await tx.select().from(tasks).where(and(eq(tasks.id, id), eq(tasks.userId, userId)));
  if (!row) throw notFound("Tarefa");
  const [dto] = await hydrate([row], tx);
  return dto;
}

/** Ensures referenced category / project / tags belong to the user. */
async function assertOwnership(
  tx: Tx,
  userId: string,
  refs: { categoryId?: string | null; projectId?: string | null; tagIds?: string[] },
) {
  if (refs.categoryId) {
    const [c] = await tx.select({ id: categories.id }).from(categories).where(and(eq(categories.id, refs.categoryId), eq(categories.userId, userId)));
    if (!c) throw new HttpError(422, "Categoria inválida", { categoryId: "Categoria não encontrada" });
  }
  if (refs.projectId) {
    const [p] = await tx.select({ id: projects.id }).from(projects).where(and(eq(projects.id, refs.projectId), eq(projects.userId, userId)));
    if (!p) throw new HttpError(422, "Projeto inválido", { projectId: "Projeto não encontrado" });
  }
  if (refs.tagIds && refs.tagIds.length > 0) {
    const unique = [...new Set(refs.tagIds)];
    const owned = await tx.select({ id: tags.id }).from(tags).where(and(inArray(tags.id, unique), eq(tags.userId, userId)));
    if (owned.length !== unique.length) throw new HttpError(422, "Tag inválida", { tagIds: "Tag não encontrada" });
  }
}

async function nextPosition(tx: Tx, userId: string) {
  const [{ max }] = await tx
    .select({ max: sql<number | null>`max(${tasks.position})` })
    .from(tasks)
    .where(eq(tasks.userId, userId));
  return (max ?? 0) + 1024;
}

async function setTags(tx: Tx, taskId: string, tagIds: string[]) {
  await tx.delete(taskTags).where(eq(taskTags.taskId, taskId));
  const unique = [...new Set(tagIds)];
  if (unique.length) await tx.insert(taskTags).values(unique.map((tagId) => ({ taskId, tagId })));
}

export async function createTask(userId: string, input: TaskCreateInput) {
  return db.transaction(async (tx) => {
    await assertOwnership(tx, userId, input);
    const status = input.status ?? "pending";
    const [row] = await tx
      .insert(tasks)
      .values({
        userId,
        title: input.title,
        description: input.description ?? null,
        notes: input.notes ?? null,
        dueDate: input.dueDate ?? null,
        dueTime: input.dueDate ? input.dueTime ?? null : null,
        priority: input.priority ?? "medium",
        status,
        categoryId: input.categoryId ?? null,
        projectId: input.projectId ?? null,
        isFocus: input.isFocus ?? false,
        position: input.position ?? (await nextPosition(tx, userId)),
        recurrence: input.recurrence ?? null,
        completedAt: status === "completed" ? new Date() : null,
      })
      .returning();
    if (row.recurrence) {
      await tx.update(tasks).set({ seriesId: row.id }).where(eq(tasks.id, row.id));
      row.seriesId = row.id;
    }
    if (input.subtasks?.length) {
      await tx.insert(subtasks).values(input.subtasks.map((title, i) => ({ taskId: row.id, title, position: (i + 1) * 1024 })));
    }
    if (input.tagIds?.length) await setTags(tx, row.id, input.tagIds);
    await logActivity(tx, userId, { taskId: row.id, taskTitle: row.title, action: "created" });
    return getTask(userId, row.id, tx);
  });
}

/**
 * Updates a task. Status transitions keep `completed_at` consistent and,
 * for recurring tasks, completing one occurrence creates the next one.
 */
export async function updateTask(userId: string, id: string, input: TaskUpdateInput) {
  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(tasks).where(and(eq(tasks.id, id), eq(tasks.userId, userId))).for("update");
    if (!current) throw notFound("Tarefa");
    await assertOwnership(tx, userId, input);

    const { tagIds, ...fields } = input;
    const patch: Partial<typeof tasks.$inferInsert> = { ...fields };

    const nextDueDate = fields.dueDate !== undefined ? fields.dueDate : current.dueDate;
    if (!nextDueDate) patch.dueTime = null;
    const nextRecurrence = fields.recurrence !== undefined ? fields.recurrence : current.recurrence;
    if (nextRecurrence && !nextDueDate) {
      throw new HttpError(422, "Dados inválidos", { recurrence: "Tarefas recorrentes precisam de uma data de vencimento" });
    }
    if (fields.recurrence && !current.seriesId) patch.seriesId = current.id;

    const wasDone = current.status === "completed";
    const willBeDone = fields.status ? fields.status === "completed" : wasDone;
    if (!wasDone && willBeDone) patch.completedAt = new Date();
    if (wasDone && !willBeDone) patch.completedAt = null;

    const [row] = await tx.update(tasks).set(patch).where(eq(tasks.id, id)).returning();
    if (tagIds) await setTags(tx, id, tagIds);

    let spawned: TaskDTO | null = null;
    if (!wasDone && willBeDone) {
      await logActivity(tx, userId, { taskId: id, taskTitle: row.title, action: "completed" });
      spawned = await spawnNextOccurrence(tx, userId, row);
    } else if (wasDone && !willBeDone) {
      await logActivity(tx, userId, { taskId: id, taskTitle: row.title, action: "reopened" });
    } else if (fields.status && fields.status !== current.status) {
      await logActivity(tx, userId, {
        taskId: id,
        taskTitle: row.title,
        action: "status_changed",
        meta: { from: current.status, to: fields.status },
      });
    } else if (Object.keys(fields).some((k) => k !== "position" && k !== "isFocus") || tagIds) {
      await logActivity(tx, userId, { taskId: id, taskTitle: row.title, action: "updated" });
    }

    return { task: await getTask(userId, id, tx), spawned };
  });
}

/** Creates the next occurrence of a recurring task (idempotent per series + date). */
async function spawnNextOccurrence(tx: Tx, userId: string, done: Task): Promise<TaskDTO | null> {
  if (!done.recurrence || !done.dueDate) return null;
  const due = nextOccurrence(done.dueDate, done.recurrence);
  if (!due) return null;
  const seriesId = done.seriesId ?? done.id;
  const [exists] = await tx
    .select({ id: tasks.id })
    .from(tasks)
    .where(and(eq(tasks.userId, userId), eq(tasks.seriesId, seriesId), eq(tasks.dueDate, due)));
  if (exists) return null;

  const [row] = await tx
    .insert(tasks)
    .values({
      userId,
      title: done.title,
      description: done.description,
      notes: done.notes,
      dueDate: due,
      dueTime: done.dueTime,
      priority: done.priority,
      status: "pending",
      categoryId: done.categoryId,
      projectId: done.projectId,
      isFocus: false,
      position: await nextPosition(tx, userId),
      recurrence: done.recurrence,
      seriesId,
    })
    .returning();
  const subs = await tx.select().from(subtasks).where(eq(subtasks.taskId, done.id));
  if (subs.length) {
    await tx.insert(subtasks).values(subs.map((s) => ({ taskId: row.id, title: s.title, position: s.position, done: false })));
  }
  const links = await tx.select().from(taskTags).where(eq(taskTags.taskId, done.id));
  if (links.length) await tx.insert(taskTags).values(links.map((l) => ({ taskId: row.id, tagId: l.tagId })));
  await logActivity(tx, userId, { taskId: row.id, taskTitle: row.title, action: "created", meta: { recurring: true } });
  return getTask(userId, row.id, tx);
}

export async function deleteTask(userId: string, id: string) {
  await db.transaction(async (tx) => {
    const [row] = await tx.delete(tasks).where(and(eq(tasks.id, id), eq(tasks.userId, userId))).returning();
    if (!row) throw notFound("Tarefa");
    await logActivity(tx, userId, { taskId: id, taskTitle: row.title, action: "deleted" });
  });
}

export async function duplicateTask(userId: string, id: string) {
  return db.transaction(async (tx) => {
    const original = await getTask(userId, id, tx);
    const [row] = await tx
      .insert(tasks)
      .values({
        userId,
        title: `${original.title} (cópia)`.slice(0, 200),
        description: original.description,
        notes: original.notes,
        dueDate: original.dueDate,
        dueTime: original.dueTime,
        priority: original.priority,
        status: "pending",
        categoryId: original.categoryId,
        projectId: original.projectId,
        isFocus: false,
        position: original.position + 1,
        recurrence: original.recurrence,
      })
      .returning();
    if (row.recurrence) await tx.update(tasks).set({ seriesId: row.id }).where(eq(tasks.id, row.id));
    if (original.subtasks.length) {
      await tx.insert(subtasks).values(original.subtasks.map((s) => ({ taskId: row.id, title: s.title, position: s.position, done: false })));
    }
    if (original.tagIds.length) await setTags(tx, row.id, original.tagIds);
    await logActivity(tx, userId, { taskId: row.id, taskTitle: row.title, action: "duplicated", meta: { from: id } });
    return getTask(userId, row.id, tx);
  });
}

/* ---------- Subtasks ---------- */

async function ownedTask(tx: Tx | typeof db, userId: string, taskId: string) {
  const [t] = await tx.select({ id: tasks.id }).from(tasks).where(and(eq(tasks.id, taskId), eq(tasks.userId, userId)));
  if (!t) throw notFound("Tarefa");
}

async function ownedSubtask(tx: Tx | typeof db, userId: string, subtaskId: string) {
  const [row] = await tx
    .select({ id: subtasks.id, taskId: subtasks.taskId })
    .from(subtasks)
    .innerJoin(tasks, eq(tasks.id, subtasks.taskId))
    .where(and(eq(subtasks.id, subtaskId), eq(tasks.userId, userId)));
  if (!row) throw notFound("Subtarefa");
  return row;
}

export async function addSubtask(userId: string, taskId: string, title: string) {
  return db.transaction(async (tx) => {
    await ownedTask(tx, userId, taskId);
    const [{ max }] = await tx
      .select({ max: sql<number | null>`max(${subtasks.position})` })
      .from(subtasks)
      .where(eq(subtasks.taskId, taskId));
    await tx.insert(subtasks).values({ taskId, title, position: (max ?? 0) + 1024 });
    await tx.update(tasks).set({ updatedAt: new Date() }).where(eq(tasks.id, taskId));
    return getTask(userId, taskId, tx);
  });
}

export async function updateSubtask(userId: string, subtaskId: string, patch: { title?: string; done?: boolean; position?: number }) {
  return db.transaction(async (tx) => {
    const sub = await ownedSubtask(tx, userId, subtaskId);
    await tx.update(subtasks).set(patch).where(eq(subtasks.id, subtaskId));
    await tx.update(tasks).set({ updatedAt: new Date() }).where(eq(tasks.id, sub.taskId));
    return getTask(userId, sub.taskId, tx);
  });
}

export async function deleteSubtask(userId: string, subtaskId: string) {
  return db.transaction(async (tx) => {
    const sub = await ownedSubtask(tx, userId, subtaskId);
    await tx.delete(subtasks).where(eq(subtasks.id, subtaskId));
    await tx.update(tasks).set({ updatedAt: new Date() }).where(eq(tasks.id, sub.taskId));
    return getTask(userId, sub.taskId, tx);
  });
}
