import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { categories, notificationReads, userSettings } from "@/db/schema";
import type { SettingsDTO } from "@/lib/types";
import { isValidTimezone, type settingsUpdateSchema } from "@/lib/validation";
import type { z } from "zod";
import { DEFAULT_CATEGORIES } from "./catalog";
import { and, gt, inArray } from "drizzle-orm";

const toDTO = (s: typeof userSettings.$inferSelect): SettingsDTO => ({
  displayName: s.displayName,
  theme: s.theme,
  timezone: s.timezone,
  weekStartsOn: s.weekStartsOn,
  remindersEnabled: s.remindersEnabled,
  reminderLeadMinutes: s.reminderLeadMinutes,
});

/**
 * Returns the user's settings, creating them (and the starter categories)
 * on first access. `browserTz` seeds the timezone for new users.
 */
export async function getOrCreateSettings(userId: string, browserTz?: string | null) {
  const [existing] = await db.select().from(userSettings).where(eq(userSettings.userId, userId));
  if (existing) return toDTO(existing);

  return db.transaction(async (tx) => {
    const tz = browserTz && isValidTimezone(browserTz) ? browserTz : "America/Sao_Paulo";
    const [created] = await tx.insert(userSettings).values({ userId, timezone: tz }).onConflictDoNothing().returning();
    if (!created) {
      // Created concurrently by another request.
      const [row] = await tx.select().from(userSettings).where(eq(userSettings.userId, userId));
      return toDTO(row);
    }
    await tx
      .insert(categories)
      .values(DEFAULT_CATEGORIES.map((c, i) => ({ userId, ...c, position: (i + 1) * 1024 })))
      .onConflictDoNothing();
    return toDTO(created);
  });
}

export async function updateSettings(userId: string, input: z.infer<typeof settingsUpdateSchema>) {
  await getOrCreateSettings(userId);
  const [row] = await db.update(userSettings).set(input).where(eq(userSettings.userId, userId)).returning();
  return toDTO(row);
}

/* ---------- Notification read state ---------- */

export async function listNotificationReads(userId: string) {
  // Keys embed the due date, so 60 days of history is plenty.
  const since = new Date(Date.now() - 60 * 24 * 3600 * 1000);
  const rows = await db
    .select({ key: notificationReads.key })
    .from(notificationReads)
    .where(and(eq(notificationReads.userId, userId), gt(notificationReads.readAt, since)));
  return rows.map((r) => r.key);
}

export async function markNotificationsRead(userId: string, keys: string[]) {
  const unique = [...new Set(keys)];
  await db
    .insert(notificationReads)
    .values(unique.map((key) => ({ userId, key })))
    .onConflictDoNothing();
  return listNotificationReads(userId);
}

export async function clearNotificationReads(userId: string, keys: string[]) {
  await db.delete(notificationReads).where(and(eq(notificationReads.userId, userId), inArray(notificationReads.key, keys)));
}
