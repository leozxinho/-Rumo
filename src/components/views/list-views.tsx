"use client";

import { CalendarCheck2, CalendarRange, CheckCircle2, ListTodo, PartyPopper, SearchX, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { addDaysISO, toISODate } from "@/lib/domain/dates";
import { compareTasks, isDone, isOverdue, type SortKey, type TaskFilters } from "@/lib/domain/tasks";
import { dateTime, dayHeading, plural } from "@/lib/format";
import { PageHeader } from "@/components/app/shell";
import { useUI } from "@/components/app/ui-state";
import { InlineQuickAdd } from "@/components/tasks/quick-add";
import { TaskRow } from "@/components/tasks/task-row";
import { DEFAULT_FILTERS, FilterBar, TaskCollection, TaskGroup, useFilteredTasks, useTaskData } from "@/components/tasks/task-list";
import { Button, EmptyState } from "@/components/ui/primitives";

const noResults = (
  <EmptyState icon={<SearchX className="size-5" />} title="Nenhuma tarefa encontrada" description="Ajuste a pesquisa ou os filtros para ver outras tarefas." />
);

/* ---------- Minhas tarefas ---------- */

export function AllTasksView() {
  const { tasks, fallback } = useTaskData();
  const [filters, setFilters] = useState<TaskFilters>(DEFAULT_FILTERS);
  const [sort, setSort] = useState<SortKey>("due");
  const filtered = useFilteredTasks(tasks, filters);
  const { openQuickAdd } = useUI();
  const isDefault = JSON.stringify(filters) === JSON.stringify(DEFAULT_FILTERS);

  return (
    <div className="animate-fade-in">
      <PageHeader title="Minhas tarefas" subtitle={tasks.length ? `${plural(tasks.filter((t) => !isDone(t)).length, "aberta", "abertas")} · ${plural(tasks.filter(isDone).length, "concluída", "concluídas")}` : undefined} />
      <div className="flex flex-col gap-3">
        <InlineQuickAdd />
        <FilterBar filters={filters} onChange={setFilters} sort={sort} onSort={setSort} />
      </div>
      <div className="mt-4 -mx-1">
        {fallback ?? (
          <TaskCollection
            tasks={filtered}
            sort={sort}
            empty={
              tasks.length === 0 ? (
                <EmptyState
                  icon={<ListTodo className="size-5" />}
                  title="Comece criando sua primeira tarefa"
                  description="Digite acima e pressione Enter. Dica: escreva “amanhã 9h !alta” para definir data e prioridade."
                  action={
                    <Button variant="primary" onClick={() => openQuickAdd()}>
                      Nova tarefa
                    </Button>
                  }
                />
              ) : isDefault ? (
                <EmptyState icon={<PartyPopper className="size-5" />} title="Nenhuma tarefa aberta" description="Tudo concluído! Veja o histórico em Concluídas." />
              ) : (
                noResults
              )
            }
          />
        )}
      </div>
    </div>
  );
}

/* ---------- Hoje ---------- */

export function TodayView() {
  const { tasks, fallback } = useTaskData();
  const today = toISODate(new Date());
  const [sort, setSort] = useState<SortKey>("due");
  const { open, done, overdue } = useMemo(() => {
    const due = tasks.filter((t) => t.dueDate === today);
    return {
      open: due.filter((t) => !isDone(t)).sort(compareTasks(sort)),
      done: due.filter(isDone),
      overdue: tasks.filter((t) => isOverdue(t) && t.dueDate !== today).sort(compareTasks("due")),
    };
  }, [tasks, today, sort]);

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Hoje"
        subtitle={dayHeading(today).replace("Hoje · ", "")}
        actions={
          <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Ordenar" className="h-9 rounded-lg border border-border bg-surface px-2 text-[13px] text-fg-2">
            <option value="due">Por horário</option>
            <option value="priority">Por prioridade</option>
            <option value="created">Por criação</option>
          </select>
        }
      />
      <InlineQuickAdd defaults={{ dueDate: today }} placeholder="Adicionar tarefa para hoje…" />
      <div className="mt-4 -mx-1">
        {fallback ?? (
          <>
            {overdue.length > 0 ? (
              <TaskGroup title="Atrasadas" count={overdue.length} tone="danger" collapsible>
                {overdue.map((t) => (
                  <TaskRow key={t.id} task={t} />
                ))}
              </TaskGroup>
            ) : null}
            <TaskGroup title="Hoje" count={open.length}>
              {open.length === 0 ? (
                <EmptyState
                  icon={<CalendarCheck2 className="size-5" />}
                  title={done.length ? "Dia concluído!" : "Nenhuma tarefa para hoje"}
                  description={done.length ? `Você concluiu ${plural(done.length, "tarefa", "tarefas")} hoje.` : "Adicione acima o que você quer realizar hoje."}
                />
              ) : (
                open.map((t) => <TaskRow key={t.id} task={t} showDate={false} />)
              )}
            </TaskGroup>
            {done.length > 0 ? (
              <TaskGroup title="Concluídas hoje" count={done.length} collapsible defaultOpen={false}>
                {done.map((t) => (
                  <TaskRow key={t.id} task={t} showDate={false} />
                ))}
              </TaskGroup>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

/* ---------- Próximas ---------- */

export function UpcomingView() {
  const { tasks, fallback } = useTaskData();
  const today = toISODate(new Date());
  const [filters, setFilters] = useState<TaskFilters>({ ...DEFAULT_FILTERS });
  const [sort, setSort] = useState<SortKey>("due");
  const base = useMemo(() => tasks.filter((t) => !isDone(t) && t.dueDate && t.dueDate > today), [tasks, today]);
  const filtered = useFilteredTasks(base, filters);
  const tomorrow = addDaysISO(today, 1);

  return (
    <div className="animate-fade-in">
      <PageHeader title="Próximas" subtitle="Atividades futuras em ordem cronológica" />
      <div className="flex flex-col gap-3">
        <InlineQuickAdd defaults={{ dueDate: tomorrow }} placeholder="Adicionar tarefa (padrão: amanhã)…" />
        <FilterBar filters={filters} onChange={setFilters} sort={sort} onSort={setSort} hide={["status", "date"]} />
      </div>
      <div className="mt-4 -mx-1">
        {fallback ??
          (sort === "due" ? (
            <TaskCollection tasks={filtered} groupBy="date" empty={base.length ? noResults : <EmptyState icon={<CalendarRange className="size-5" />} title="Nada agendado" description="Tarefas com vencimento a partir de amanhã aparecem aqui, agrupadas por dia." />} />
          ) : (
            <TaskCollection tasks={filtered} sort={sort} empty={noResults} />
          ))}
      </div>
    </div>
  );
}

/* ---------- Atrasadas ---------- */

export function OverdueView() {
  const { tasks, fallback } = useTaskData();
  const [filters, setFilters] = useState<TaskFilters>({ ...DEFAULT_FILTERS });
  const [sort, setSort] = useState<SortKey>("due");
  const base = useMemo(() => tasks.filter((t) => isOverdue(t)), [tasks]);
  const filtered = useFilteredTasks(base, filters);

  return (
    <div className="animate-fade-in">
      <PageHeader title="Atrasadas" subtitle={base.length ? `${plural(base.length, "tarefa passou", "tarefas passaram")} do prazo` : "Prazos vencidos e ainda não concluídos"} />
      {base.length > 0 ? <FilterBar filters={filters} onChange={setFilters} sort={sort} onSort={setSort} hide={["status", "date"]} /> : null}
      <div className="mt-4 -mx-1">
        {fallback ?? (
          <TaskCollection
            tasks={filtered}
            sort={sort}
            empty={base.length ? noResults : <EmptyState icon={<TriangleAlert className="size-5" />} title="Nenhuma tarefa atrasada" description="Ótimo! Você está em dia com seus prazos." />}
          />
        )}
      </div>
    </div>
  );
}

/* ---------- Concluídas ---------- */

export function CompletedView() {
  const { tasks, fallback } = useTaskData();
  const [filters, setFilters] = useState<TaskFilters>({ ...DEFAULT_FILTERS, status: "completed" });
  const [limit, setLimit] = useState(100);
  const base = useMemo(() => tasks.filter(isDone).sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? "")), [tasks]);
  const filtered = useFilteredTasks(base, filters);

  const groups = useMemo(() => {
    const map = new Map<string, typeof filtered>();
    for (const t of filtered.slice(0, limit)) {
      const k = t.completedAt ? toISODate(new Date(t.completedAt)) : "?";
      map.set(k, [...(map.get(k) ?? []), t]);
    }
    return [...map.entries()];
  }, [filtered, limit]);

  return (
    <div className="animate-fade-in">
      <PageHeader title="Concluídas" subtitle={`Histórico de ${plural(base.length, "tarefa finalizada", "tarefas finalizadas")}`} />
      {base.length > 0 ? <FilterBar filters={filters} onChange={setFilters} sort="due" hide={["status"]} /> : null}
      <div className="mt-4 -mx-1">
        {fallback ??
          (filtered.length === 0 ? (
            base.length ? noResults : <EmptyState icon={<CheckCircle2 className="size-5" />} title="Nenhuma tarefa concluída ainda" description="Quando você concluir tarefas, elas aparecerão aqui com a data de conclusão." />
          ) : (
            <>
              {groups.map(([day, items]) => (
                <TaskGroup key={day} title={day === "?" ? "Sem data" : dayHeading(day)} count={items.length}>
                  {items.map((t) => (
                    <div key={t.id} className="relative">
                      <TaskRow task={t} />
                      <span className="pointer-events-none absolute top-3 right-12 hidden text-[11px] text-fg-3 sm:block">{t.completedAt ? dateTime(t.completedAt).split(", ")[1] : ""}</span>
                    </div>
                  ))}
                </TaskGroup>
              ))}
              {filtered.length > limit ? (
                <div className="flex justify-center py-4">
                  <Button variant="outline" onClick={() => setLimit((l) => l + 100)}>
                    Carregar mais ({filtered.length - limit} restantes)
                  </Button>
                </div>
              ) : null}
            </>
          ))}
      </div>
    </div>
  );
}
