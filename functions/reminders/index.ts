import { attachDatabasePool } from "@neon/functions";
import { parseTriggerDelivery } from "@neon/functions/triggers";
import { Pool } from "pg";
import { configureWebPush, sendDueReminders } from "./send";

// Neon Function "reminders": chamada pelo agendador (trigger "lembretes") para enviar lembretes por push.
// verify-full mantém a verificação TLS atual e evita o aviso do pg sobre sslmode=require.
const pool = new Pool({ connectionString: process.env.DATABASE_URL?.replace("sslmode=require", "sslmode=verify-full"), max: 3 });
attachDatabasePool(pool);
configureWebPush({
  VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY,
  VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY,
  VAPID_SUBJECT: process.env.VAPID_SUBJECT,
});

export default async function handler(request: Request): Promise<Response> {
  // Só aceita chamadas do agendador do Neon (o proxy remove cabeçalhos x-neon-* enviados por terceiros).
  const parsed = await parseTriggerDelivery(request);
  if (!parsed.ok) return new Response(parsed.error, { status: parsed.error === "invalid_body" ? 400 : 401 });

  const started = Date.now();
  const result = await sendDueReminders(pool);
  console.log(JSON.stringify({ level: "info", scope: "reminders", ms: Date.now() - started, ...result }));
  return Response.json(result);
}
