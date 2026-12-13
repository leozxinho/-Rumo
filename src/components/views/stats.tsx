"use client";

import { BarChart3, CheckCircle2, Clock, Flame, History, Percent, Table2, Trophy } from "lucide-react";
import { useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useActivity, useStats } from "@/hooks/queries";
import { parseISODate } from "@/lib/domain/dates";
import { PRIORITY_META } from "@/lib/domain/tasks";
import { dateTime, plural, relative } from "@/lib/format";
import type { ActivityDTO, StatsDTO } from "@/lib/types";
import { PageHeader } from "@/components/app/shell";
import { useUI } from "@/components/app/ui-state";
import { Button, Card, cn, EmptyState, ErrorState, Skeleton } from "@/components/ui/primitives";

const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);

export function StatsView() {
  const q = useStats();
  const s = q.data;

  return (
    <div className="animate-fade-in">
      <PageHeader title="Estatísticas" subtitle="Calculadas a partir das suas tarefas reais" />
      {q.isPending ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : q.isError ? (
        <ErrorState message={q.error.message} onRetry={() => q.refetch()} />
      ) : s && s.totalTasks === 0 ? (
        <EmptyState icon={<BarChart3 className="size-5" />} title="Ainda não há dados" description="Crie e conclua tarefas para acompanhar sua produtividade aqui." />
      ) : s ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi icon={<CheckCircle2 />} label="Concluídas hoje" value={s.completedToday} />
            <Kpi icon={<CheckCircle2 />} label="Nesta semana" value={s.completedWeek} />
            <Kpi icon={<CheckCircle2 />} label="Neste mês" value={s.completedMonth} />
            <Kpi
              icon={<Percent />}
              label="Taxa de conclusão (30 dias)"
              value={s.createdLast30 ? pct(s.completedOfCreatedLast30 / s.createdLast30) : "—"}
              hint={s.createdLast30 ? `${s.completedOfCreatedLast30} de ${plural(s.createdLast30, "criada", "criadas")}` : "Nenhuma tarefa criada no período"}
            />
            <Kpi icon={<Clock />} label="Concluídas no prazo" value={pct(s.onTimeRate)} hint="Entre as concluídas com data de vencimento" />
            <Kpi icon={<Flame />} label="Sequência atual" value={plural(s.currentStreak, "dia", "dias")} hint="Dias seguidos com ao menos 1 conclusão" />
            <Kpi icon={<Trophy />} label="Melhor sequência" value={plural(s.bestStreak, "dia", "dias")} />
            <Kpi icon={<BarChart3 />} label="Concluídas no total" value={s.totalCompleted} hint={`de ${plural(s.totalTasks, "tarefa", "tarefas")}`} />
          </div>

          <div className="mt-6 grid gap-6">
            <ChartCard
              title="Evolução — últimos 30 dias"
              subtitle="Tarefas concluídas por dia"
              table={{
                head: ["Dia", "Concluídas", "Criadas"],
                rows: s.daily.map((d) => [format(parseISODate(d.date), "dd/MM (EEE)", { locale: ptBR }), d.completed, d.created]),
              }}
            >
              <BarChart
                data={s.daily.map((d) => ({
                  key: d.date,
                  value: d.completed,
                  label: format(parseISODate(d.date), "d", { locale: ptBR }),
                  tooltip: `${format(parseISODate(d.date), "EEE, d 'de' MMM", { locale: ptBR })}\n${plural(d.completed, "concluída", "concluídas")} · ${plural(d.created, "criada", "criadas")}`,
                  highlight: d.date === s.today,
                }))}
                labelEvery={5}
              />
            </ChartCard>

            <div className="grid gap-6 lg:grid-cols-2">
              <ChartCard
                title="Por semana"
                subtitle="Concluídas nas últimas 12 semanas"
                table={{ head: ["Semana de", "Concluídas"], rows: s.weekly.map((w) => [format(parseISODate(w.weekStart), "dd/MM/yyyy"), w.completed]) }}
              >
                <BarChart
                  data={s.weekly.map((w, i) => ({
                    key: w.weekStart,
                    value: w.completed,
                    label: format(parseISODate(w.weekStart), "dd/MM"),
                    tooltip: `Semana de ${format(parseISODate(w.weekStart), "d 'de' MMM", { locale: ptBR })}\n${plural(w.completed, "concluída", "concluídas")}`,
                    highlight: i === s.weekly.length - 1,
                  }))}
                  labelEvery={3}
                />
              </ChartCard>
              <ChartCard
                title="Dia da semana"
                subtitle="Conclusões nos últimos 90 dias"
                table={{ head: ["Dia", "Concluídas"], rows: s.byWeekday.map((w) => [WEEKDAYS[w.weekday], w.completed]) }}
              >
                <BarChart
                  data={s.byWeekday.map((w) => ({ key: String(w.weekday), value: w.completed, label: WEEKDAYS[w.weekday].slice(0, 3), tooltip: `${WEEKDAYS[w.weekday]}\n${plural(w.completed, "concluída", "concluídas")}` }))}
                  labelEvery={1}
                />
              </ChartCard>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <h3 className="text-[15px] font-semibold">Tarefas abertas por prioridade</h3>
                <p className="mb-4 text-[12px] text-fg-3">Onde está sua carga atual</p>
                <HBars items={s.byPriority.map((p) => ({ key: p.priority, label: PRIORITY_META[p.priority].label, color: PRIORITY_META[p.priority].color, value: p.pending, note: `${p.completed} concluídas` }))} />
              </Card>
              <Card>
                <h3 className="text-[15px] font-semibold">Por categoria</h3>
                <p className="mb-4 text-[12px] text-fg-3">Abertas e taxa de conclusão</p>
                <HBars
                  items={s.byCategory.map((c) => ({
                    key: c.categoryId ?? "none",
                    label: c.name,
                    color: c.color,
                    value: c.pending,
                    note: `${pct(c.completed / Math.max(1, c.completed + c.pending))} concluídas`,
                  }))}
                />
              </Card>
            </div>

            <ActivityHistory />
          </div>
        </>
      ) : null}
    </div>
  );
}

const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

function Kpi({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-center gap-2 text-fg-3 [&>svg]:size-4">
        {icon}
        <span className="text-[12px] text-fg-2">{label}</span>
      </div>
      <p className="mt-2 text-[24px] leading-none font-semibold tabular-nums">{value}</p>
      {hint ? <p className="mt-1.5 text-[11.5px] text-fg-3">{hint}</p> : null}
    </div>
  );
}

function ChartCard({ title, subtitle, children, table }: { title: string; subtitle: string; children: React.ReactNode; table: { head: string[]; rows: (string | number)[][] } }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Card>
      <div className="mb-4 flex items-start gap-2">
        <div className="flex-1">
          <h3 className="text-[15px] font-semibold">{title}</h3>
          <p className="text-[12px] text-fg-3">{subtitle}</p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => setAsTable((v) => !v)} aria-pressed={asTable}>
          {asTable ? <BarChart3 className="size-3.5" /> : <Table2 className="size-3.5" />}
          {asTable ? "Gráfico" : "Tabela"}
        </Button>
      </div>
      {asTable ? (
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface text-left text-[12px] text-fg-3">
              <tr>
                {table.head.map((h) => (
                  <th key={h} className="py-1.5 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((r, i) => (
                <tr key={i} className="border-t border-border/60">
                  {r.map((c, j) => (
                    <td key={j} className={cn("py-1.5", j > 0 && "tabular-nums")}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </Card>
  );
}

type Bar = { key: string; value: number; label: string; tooltip: string; highlight?: boolean };

/** Single-series column chart: thin bars, rounded tops on the baseline, recessive grid, hover tooltip. */
function BarChart({ data, labelEvery }: { data: Bar[]; labelEvery: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const step = max <= 4 ? 1 : Math.ceil(max / 4);
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);

  return (
    <div className="relative">
      <div className="flex h-44 gap-2">
        <div className="relative w-6 shrink-0 text-right text-[10.5px] text-fg-3 tabular-nums">
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ bottom: `calc(${(t / top) * 100}% - 6px)` }}>
              {t}
            </span>
          ))}
        </div>
        <div className="relative flex-1" onMouseLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <div key={t} className="absolute inset-x-0 border-t border-border/50" style={{ bottom: `${(t / top) * 100}%` }} />
          ))}
          <div className="absolute inset-0 flex items-end gap-[2px]">
            {data.map((d, i) => (
              <button
                key={d.key}
                type="button"
                className="group relative flex h-full flex-1 items-end justify-center focus-visible:shadow-none"
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                onClick={() => setHover(i)}
                aria-label={d.tooltip.replace("\n", ": ")}
              >
                <span
                  className={cn("w-full max-w-7 rounded-t-[4px] transition-opacity", hover !== null && hover !== i && "opacity-50")}
                  style={{
                    height: d.value ? `${Math.max(2, (d.value / top) * 100)}%` : 2,
                    background: d.value ? (d.highlight ? "var(--accent)" : "color-mix(in srgb, var(--accent) 70%, var(--surface))") : "var(--surface-3)",
                  }}
                />
              </button>
            ))}
          </div>
          {hover !== null ? (
            <div
              className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-[12px] whitespace-pre shadow-pop"
              style={{ left: `${((hover + 0.5) / data.length) * 100}%`, bottom: `calc(${(data[hover].value / top) * 100}% + 8px)` }}
              role="tooltip"
            >
              {data[hover].tooltip}
            </div>
          ) : null}
        </div>
      </div>
      <div className="mt-1.5 ml-8 flex gap-[2px] text-[10.5px] text-fg-3">
        {data.map((d, i) => (
          <span key={d.key} className="flex-1 text-center">
            {i % labelEvery === 0 || i === data.length - 1 ? d.label : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

function HBars({ items }: { items: { key: string; label: string; color: string; value: number; note?: string }[] }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (items.length === 0) return <p className="text-sm text-fg-3">Sem dados.</p>;
  return (
    <div className="flex flex-col gap-3">
      {items.map((i) => (
        <div key={i.key}>
          <div className="mb-1 flex items-center gap-2 text-[13px]">
            <span className="size-2 rounded-full" style={{ background: i.color }} />
            <span className="flex-1 truncate">{i.label}</span>
            <span className="font-medium tabular-nums">{i.value}</span>
            {i.note ? <span className="w-28 text-right text-[11.5px] text-fg-3">{i.note}</span> : null}
          </div>
          <div className="h-2 rounded-full bg-surface-2">
            <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${(i.value / max) * 100}%`, background: i.color }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------- Activity history ---------- */

const ACTION_LABEL: Record<ActivityDTO["action"], string> = {
  created: "criou",
  updated: "editou",
  completed: "concluiu",
  reopened: "reabriu",
  status_changed: "mudou o status de",
  deleted: "excluiu",
  duplicated: "duplicou",
};
const ACTION_COLOR: Partial<Record<ActivityDTO["action"], string>> = { completed: "var(--accent)", deleted: "var(--danger)", created: "var(--primary)" };

function ActivityHistory() {
  const [limit, setLimit] = useState(30);
  const q = useActivity(limit);
  const { openTask } = useUI();
  return (
    <Card>
      <div className="mb-3 flex items-center gap-2">
        <History className="size-4 text-fg-2" />
        <h3 className="text-[15px] font-semibold">Histórico de atividades</h3>
      </div>
      {q.isPending ? (
        <Skeleton className="h-40" />
      ) : q.isError ? (
        <ErrorState message={q.error.message} onRetry={() => q.refetch()} />
      ) : q.data.length === 0 ? (
        <p className="text-sm text-fg-3">Nenhuma atividade registrada.</p>
      ) : (
        <>
          <ol className="relative ml-1.5 border-l border-border">
            {q.data.map((a) => (
              <li key={a.id} className="relative py-2 pl-4">
                <span className="absolute top-3.5 -left-[4.5px] size-2 rounded-full" style={{ background: ACTION_COLOR[a.action] ?? "var(--border-strong)" }} />
                <p className="text-[13px] text-fg-2">
                  Você {ACTION_LABEL[a.action]}{" "}
                  {a.taskId && a.action !== "deleted" ? (
                    <button type="button" onClick={() => openTask(a.taskId!)} className="font-medium text-fg hover:text-primary">
                      {a.taskTitle}
                    </button>
                  ) : (
                    <span className="font-medium text-fg">{a.taskTitle}</span>
                  )}
                  {a.action === "status_changed" && a.meta?.to ? <span> para {a.meta.to === "in_progress" ? "em andamento" : a.meta.to === "pending" ? "pendente" : "concluída"}</span> : null}
                  {a.meta?.recurring ? <span className="text-fg-3"> (recorrência)</span> : null}
                </p>
                <p className="text-[11.5px] text-fg-3" title={dateTime(a.createdAt)}>
                  {relative(a.createdAt)}
                </p>
              </li>
            ))}
          </ol>
          {q.data.length >= limit ? (
            <Button variant="ghost" size="sm" className="mt-2" onClick={() => setLimit((l) => l + 50)} loading={q.isFetching}>
              Carregar mais
            </Button>
          ) : null}
        </>
      )}
    </Card>
  );
}

export type { StatsDTO };
