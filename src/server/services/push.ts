import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { pushSubscriptions } from "@/db/schema";

export type PushSubscriptionInput = { endpoint: string; keys: { p256dh: string; auth: string } };

/** Cadastra (ou reatribui ao usuário atual) a assinatura push deste aparelho. */
export async function savePushSubscription(userId: string, sub: PushSubscriptionInput, userAgent: string | null) {
  await db
    .insert(pushSubscriptions)
    .values({ userId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, userAgent })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: { userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth, userAgent },
    });
}

export async function deletePushSubscription(userId: string, endpoint: string) {
  await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, endpoint)));
}

export async function countPushSubscriptions(userId: string) {
  return db.$count(pushSubscriptions, eq(pushSubscriptions.userId, userId));
}
