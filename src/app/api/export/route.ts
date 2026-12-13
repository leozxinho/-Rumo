import { route } from "@/server/http";
import { listCategories, listProjects, listTags } from "@/server/services/catalog";
import { listTasks } from "@/server/services/tasks";
import { getOrCreateSettings } from "@/server/services/settings";
import { PRIORITY_META, STATUS_META } from "@/lib/domain/tasks";
import { describeRecurrence } from "@/lib/domain/recurrence";

/** Exports all of the user's data as JSON (complete) or CSV (one row per task). */
export const GET = route(async ({ req, user }) => {
  const format = new URL(req.url).searchParams.get("format") === "csv" ? "csv" : "json";
  const [tasks, categories, projects, tags, settings] = await Promise.all([
    listTasks(user.id),
    listCategories(user.id),
    listProjects(user.id),
    listTags(user.id),
    getOrCreateSettings(user.id),
  ]);
  const stamp = new Date().toISOString().slice(0, 10);

  if (format === "json") {
    const body = JSON.stringify(
      { exportedAt: new Date().toISOString(), version: 1, settings, categories, projects, tags, tasks },
      null,
      2,
    );
    return new Response(body, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="rumo-${stamp}.json"`,
      },
    });
  }

  const cat = new Map(categories.map((c) => [c.id, c.name]));
  const proj = new Map(projects.map((p) => [p.id, p.name]));
  const tag = new Map(tags.map((t) => [t.id, t.name]));
  const header = [
    "id", "titulo", "descricao", "observacoes", "status", "prioridade", "vencimento", "horario",
    "categoria", "projeto", "tags", "subtarefas", "subtarefas_concluidas", "recorrencia",
    "foco", "criada_em", "concluida_em",
  ];
  const lines = tasks.map((t) =>
    [
      t.id,
      t.title,
      t.description ?? "",
      t.notes ?? "",
      STATUS_META[t.status].label,
      PRIORITY_META[t.priority].label,
      t.dueDate ?? "",
      t.dueTime ?? "",
      t.categoryId ? cat.get(t.categoryId) ?? "" : "",
      t.projectId ? proj.get(t.projectId) ?? "" : "",
      t.tagIds.map((id) => tag.get(id)).filter(Boolean).join("; "),
      t.subtasks.map((s) => s.title).join("; "),
      String(t.subtasks.filter((s) => s.done).length),
      describeRecurrence(t.recurrence) ?? "",
      t.isFocus ? "sim" : "não",
      t.createdAt,
      t.completedAt ?? "",
    ]
      .map(csvCell)
      .join(","),
  );
  // BOM so spreadsheet apps detect UTF-8 (accents).
  const csv = "﻿" + [header.join(","), ...lines].join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rumo-${stamp}.csv"`,
    },
  });
});

function csvCell(value: string) {
  // Neutralize spreadsheet formula injection, then quote.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}
