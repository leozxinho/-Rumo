import { defineConfig } from "@neon/config/v1";

// Seeded by `neon config init --from-branch` from production.
// The AI Gateway is not readable from a branch (always available, credential-gated), so add
// `aiGateway: true` if the policy should declare it.
export default defineConfig({
  preview: {
    realtime: true,
  },
  auth: true,
  buckets: {
    uploads: { access: "private" },
  },
  functions: {
    // Envia os lembretes de tarefas por notificação push (Web Push).
    reminders: {
      name: "Lembretes por push",
      source: "functions/reminders/index.ts",
      env: {
        VAPID_PUBLIC_KEY: { value: process.env.VAPID_PUBLIC_KEY, required: true },
        VAPID_PRIVATE_KEY: { value: process.env.VAPID_PRIVATE_KEY, required: true },
        VAPID_SUBJECT: { value: process.env.VAPID_SUBJECT, required: true },
      },
    },
  },
  triggers: {
    // A cada 10 min (UTC). Intervalos menores deixam o banco sempre ligado e consomem mais horas de compute.
    lembretes: { type: "schedule", function: "reminders", cron: "*/10 * * * *" },
  },
});
