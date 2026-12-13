import type { Pool } from "pg";
import * as webpush from "web-push";

/**
 * Encontra o que precisa ser avisado agora, no fuso de cada usuário:
 * - lembretes automáticos: vencimento - antecedência das configurações (se os lembretes estiverem ligados);
 * - alertas da tarefa (task_alerts): X minutos antes do prazo ou data/hora fixas (sempre).
 * Cada aviso é registrado em push_deliveries (um envio só) e enviado para todos os aparelhos do usuário.
 * As chaves seguem o formato do app ("reminder:..." / "alert:..."), então a notificação do app aberto e a
 * do push usam a mesma "tag" e o aparelho mostra só uma.
 */
const DUE_SQL = `
WITH reminders AS (
  SELECT
    t.id, t.user_id, t.title,
    'reminder:' || t.id || ':' || to_char(t.due_date, 'YYYY-MM-DD') || 'T' || to_char(t.due_time, 'HH24:MI') AS key,
    (t.due_date + t.due_time) AT TIME ZONE coalesce(s.timezone, 'America/Sao_Paulo') AS at_utc,
    coalesce(s.reminder_lead_minutes, 30) AS lead,
    t.due_time
  FROM tasks t
  LEFT JOIN user_settings s ON s.user_id = t.user_id
  WHERE t.status <> 'completed'
    AND t.due_date IS NOT NULL AND t.due_time IS NOT NULL
    AND t.due_date BETWEEN current_date - 1 AND current_date + 2
    AND coalesce(s.reminders_enabled, true)
    AND EXISTS (SELECT 1 FROM push_subscriptions p WHERE p.user_id = t.user_id)
),
alerts AS (
  SELECT
    t.id, t.user_id, t.title, a.message, t.due_date, t.due_time,
    'alert:' || a.id || ':' || to_char(x.local_at, 'YYYY-MM-DD"T"HH24:MI') AS key,
    x.local_at AT TIME ZONE coalesce(s.timezone, 'America/Sao_Paulo') AS at_utc
  FROM task_alerts a
  JOIN tasks t ON t.id = a.task_id
  LEFT JOIN user_settings s ON s.user_id = t.user_id
  CROSS JOIN LATERAL (
    SELECT CASE
      WHEN a.offset_minutes IS NOT NULL THEN (t.due_date + coalesce(t.due_time, time '09:00')) - make_interval(mins => a.offset_minutes)
      ELSE a.remind_date + a.remind_time
    END AS local_at
  ) x
  WHERE t.status <> 'completed'
    AND x.local_at IS NOT NULL
    AND EXISTS (SELECT 1 FROM push_subscriptions p WHERE p.user_id = t.user_id)
),
due AS (
  SELECT id, user_id, title, key,
    CASE WHEN at_utc <= now() THEN 'Vence agora (' || to_char(due_time, 'HH24:MI') || ')'
         ELSE 'Vence em ' || round(extract(epoch FROM at_utc - now()) / 60)::int || ' min (' || to_char(due_time, 'HH24:MI') || ')' END AS body
  FROM reminders
  WHERE at_utc - make_interval(mins => lead) <= now() AND at_utc > now() - interval '10 minutes'
  UNION ALL
  SELECT id, user_id, title, key,
    coalesce(message || ' · ', '') ||
      CASE WHEN due_date IS NULL THEN 'Alerta da tarefa'
           ELSE 'Vence ' || to_char(due_date, 'DD/MM') || coalesce(' às ' || to_char(due_time, 'HH24:MI'), '') END AS body
  FROM alerts
  WHERE at_utc <= now() AND at_utc > now() - interval '30 minutes'
),
fresh AS (
  INSERT INTO push_deliveries (user_id, key)
  SELECT user_id, key FROM due
  ON CONFLICT DO NOTHING
  RETURNING user_id, key
)
SELECT d.id, d.user_id, d.title, d.key, d.body
FROM due d JOIN fresh f ON f.user_id = d.user_id AND f.key = d.key`;

type DueRow = { id: string; user_id: string; title: string; key: string; body: string };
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
    const payload = JSON.stringify({ title: r.title, body: r.body, tag: r.key, url: `/?task=${r.id}` });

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
