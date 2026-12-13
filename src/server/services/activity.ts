import "server-only";
import { and, desc, eq, lt } from "drizzle-orm";
import { db, type Tx } from "@/db";
import { activityLog } from "@/db/schema";
import type { ActivityDTO } from "@/lib/types";

type Entry = Pick<typeof activityLog.$inferInsert, "taskId" | "taskTitle" | "action" | "meta">;

export async function logActivity(tx: Tx | typeof db, userId: string, entry: Entry) {
  await tx.insert(activityLog).values({ userId, ...entry });
}

export async function listActivity(userId: string, limit = 50, before?: string): Promise<ActivityDTO[]> {
  const where = before
    ? and(eq(activityLog.userId, userId), lt(activityLog.createdAt, new Date(before)))
    : eq(activityLog.userId, userId);
  const rows = await db.select().from(activityLog).where(where).orderBy(desc(activityLog.createdAt)).limit(limit);
  return rows.map((r) => ({
    id: r.id,
    taskId: r.taskId,
    taskTitle: r.taskTitle,
    action: r.action,
    meta: r.meta ?? null,
    createdAt: r.createdAt.toISOString(),
  }));
}
