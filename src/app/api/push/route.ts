import { z } from "zod";
import { readJson, route } from "@/server/http";
import { countPushSubscriptions, deletePushSubscription, savePushSubscription } from "@/server/services/push";

const subscriptionSchema = z.object({
  endpoint: z.url().max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

/** Chave pública VAPID (null se o push não estiver configurado neste ambiente) e quantos aparelhos estão inscritos. */
export const GET = route(async ({ user }) => ({
  publicKey: process.env.VAPID_PUBLIC_KEY || null,
  devices: await countPushSubscriptions(user.id),
}));

export const POST = route(async ({ req, user }) => {
  const sub = await readJson(req, subscriptionSchema);
  await savePushSubscription(user.id, sub, req.headers.get("user-agent")?.slice(0, 300) ?? null);
  return undefined;
});

export const DELETE = route(async ({ req, user }) => {
  const { endpoint } = await readJson(req, z.object({ endpoint: z.string().max(1000) }));
  await deletePushSubscription(user.id, endpoint);
  return undefined;
});
