import type { Pool } from "pg";
import * as webpush from "web-push";

/**
 * Encontra lembretes que entraram na janela (vencimento - antecedência do usuário), no fuso de cada usuário,
 * registra cada um em push_deliveries (um envio só por lembrete) e envia para todos os aparelhos do usuário.
 * A chave segue o formato do app ("reminder:<id>:<data>T<HH:MM>"), então a notificação do app aberto e a do
 * push usam a mesma "tag" e o aparelho mostra só uma.
 */
const DUE_SQL = `
WITH due AS (
  SELECT
    t.id, t.user_id, t.title, t.due_time,
    'reminder:' || t.id || ':' || to_char(t.due_date, 'YYYY-MM-DD') || 'T' || to_char(t.due_time, 'HH24:MI') AS key,
    (t.due_date + t.due_time) AT TIME ZONE coalesce(s.timezone, 'America/Sao_Paulo') AS due_at,
    coalesce(s.reminder_lead_minutes, 30) AS lead
  FROM tasks t
  LEFT JOIN user_settings s ON s.user_id = t.user_id
  WHERE t.status <> 'completed'
    AND t.due_date IS NOT NULL AND t.due_time IS NOT NULL
    AND t.due_date BETWEEN current_date - 1 AND current_date + 2
    AND coalesce(s.reminders_enabled, true)
    AND EXISTS (SELECT 1 FROM push_subscriptions p WHERE p.user_id = t.user_id)
),
window_due AS (
  SELECT * FROM due
  WHERE due_at - make_interval(mins => lead) <= now()
    AND due_at > now() - interval '10 minutes'
),
fresh AS (
  INSERT INTO push_deliveries (user_id, key)
  SELECT user_id, key FROM window_due
  ON CONFLICT DO NOTHING
  RETURNING user_id, key
)
SELECT w.id, w.user_id, w.title, to_char(w.due_time, 'HH24:MI') AS due_time, w.key,
       round(extract(epoch FROM w.due_at - now()) / 60)::int AS minutes_left
FROM window_due w JOIN fresh f ON f.user_id = w.user_id AND f.key = w.key`;

type DueRow = { id: string; user_id: string; title: string; due_time: string; key: string; minutes_left: number };
type SubRow = { endpoint: string; p256dh: string; auth: string };

export type SendResult = { reminders: number; sent: number; failed: number; removedDevices: number };

export function configureWebPush(env: { VAPID_PUBLIC_KEY?: string; VAPID_PRIVATE_KEY?: string; VAPID_SUBJECT?: string }) {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT) throw new Error("VAPID_* não configuradas");
  webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
}

export async function sendDueReminders(pool: Pool): Promise<SendResult> {
  const result: SendResult = { reminders: 0, sent: 0, failed: 0, removedDevices: 0 };
  const { rows: due } = await pool.query<DueRow>(DUE_SQL);
  result.reminders = due.length;

  for (const r of due) {
    const { rows: subs } = await pool.query<SubRow>("SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = $1", [r.user_id]);
    const body = r.minutes_left <= 0 ? `Vence agora (${r.due_time})` : `Vence em ${r.minutes_left} min (${r.due_time})`;
    const payload = JSON.stringify({ title: r.title, body, tag: r.key, url: `/?task=${r.id}` });

    let delivered = 0;
    await Promise.all(
      subs.map(async (s) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 30 * 60, urgency: "high" });
          delivered++;
          result.sent++;
        } catch (err) {
          const status = (err as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) {
            // Aparelho desinstalou o app ou revogou a permissão.
            await pool.query("DELETE FROM push_subscriptions WHERE endpoint = $1", [s.endpoint]);
            result.removedDevices++;
          } else {
            result.failed++;
            console.error(JSON.stringify({ level: "error", scope: "push", status, message: (err as Error).message }));
          }
        }
      }),
    );
    // Nenhum aparelho recebeu: libera para tentar de novo na próxima execução.
    if (delivered === 0) await pool.query("DELETE FROM push_deliveries WHERE user_id = $1 AND key = $2", [r.user_id, r.key]);
  }
  return result;
}
