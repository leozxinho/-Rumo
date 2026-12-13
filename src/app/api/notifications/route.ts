import { readJson, route } from "@/server/http";
import { listNotificationReads, markNotificationsRead } from "@/server/services/settings";
import { notificationReadSchema } from "@/lib/validation";

/** Read-state of derived notifications (overdue / due today / reminders). */
export const GET = route(async ({ user }) => listNotificationReads(user.id));

export const POST = route(async ({ req, user }) => {
  const { keys } = await readJson(req, notificationReadSchema);
  return markNotificationsRead(user.id, keys);
});
