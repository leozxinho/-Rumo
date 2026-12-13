"use client";

import { ChevronDown, Filter, Search, X } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { useCategories, useProjects, useTags, useTasks } from "@/hooks/queries";
import { applyFilters, compareTasks, groupByDate, PRIORITY_META, STATUS_META, type SortKey, type TaskFilters } from "@/lib/domain/tasks";
import { dayHeading } from "@/lib/format";
import type { Priority, Status, TaskDTO } from "@/lib/types";
import { Button, cn, EmptyState, ErrorState, Select, Skeleton } from "@/components/ui/primitives";
import { TaskRow } from "./task-row";

export function TaskListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-1 px-1" aria-busy="true" aria-label="Carregando tarefas">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-start gap-3 px-3 py-2.5">
          <Skeleton className="size-5 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5" />
            <Skeleton className="h-2.5 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TaskGroup({ title, count, children, collapsible, defaultOpen = true, tone }: { title: ReactNode; count?: number; children: ReactNode; collapsible?: boolean; defaultOpen?: boolean; tone?: "danger" }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="mb-4">
      <button
        type="button"
        disabled={!collapsible}
        onClick={() => setOpen((o) => !o)}
        className={cn("sticky top-14 z-10 flex w-full items-center gap-2 bg-bg/90 px-3 py-2 text-left backdrop-blur md:top-0", collapsible && "cursor-pointer")}
      >
        {collapsible ? <ChevronDown className={cn("size-4 text-fg-3 transition-transform", !open && "-rotate-90")} /> : null}
        <h2 className={cn("text-[13px] font-semibold", tone === "danger" ? "text-danger" : "text-fg")}>{title}</h2>
        {count !== undefined ? <span className="text-[12px] text-fg-3">{count}</span> : null}
      </button>
      {open ? <div className="flex flex-col">{children}</div> : null}
    </section>
  );
}

/** Renders a list of tasks; optional grouping by due date. */
export function TaskCollection({ tasks, groupBy, sort = "due", showDate = true, empty }: { tasks: TaskDTO[]; groupBy?: "date"; sort?: SortKey; showDate?: boolean; empty: ReactNode }) {
  const sorted = useMemo(() => [...tasks].sort(compareTasks(sort)), [tasks, sort]);
  if (tasks.length === 0) return <>{empty}</>;
  if (groupBy === "date") {
    return (
      <>
        {groupByDate(sorted).map(([date, items]) => (
          <TaskGroup key={date} title={date === "nodate" ? "Sem data" : dayHeading(date)} count={items.length}>
            {items.map((t) => (
              <TaskRow key={t.id} task={t} showDate={false} />
            ))}
          </TaskGroup>
        ))}
      </>
    );
  }
  return (
    <div className="flex flex-col">
      {sorted.map((t) => (
        <TaskRow key={t.id} task={t} showDate={showDate} />
      ))}
    </div>
  );
}

/** Hook: loads tasks and returns loading/error UI when needed. */
export function useTaskData() {
  const q = useTasks();
  const fallback = q.isPending ? (
    <TaskListSkeleton />
  ) : q.isError ? (
    <ErrorState message={q.error.message || "Não foi possível carregar suas tarefas."} onRetry={() => q.refetch()} />
  ) : null;
  return { tasks: q.data ?? [], fallback };
}

/* ---------- Filter bar ---------- */

export const DEFAULT_FILTERS: TaskFilters = { q: "", status: "open", priority: "all", categoryId: "all", projectId: "all", tagId: "all", date: "all" };

export function FilterBar({
  filters,
  onChange,
  sort,
  onSort,
  hide = [],
}: {
  filters: TaskFilters;
  onChange: (f: TaskFilters) => void;
  sort: SortKey;
  /** Omit to hide the sort selector. */
  onSort?: (s: SortKey) => void;
  hide?: (keyof TaskFilters)[];
}) {
  const { data: categories = [] } = useCategories();
  const { data: projects = [] } = useProjects();
  const { data: tags = [] } = useTags();
  const [expanded, setExpanded] = useState(false);
  const set = (patch: Partial<TaskFilters>) => onChange({ ...filters, ...patch });

  const activeCount = (["status", "priority", "categoryId", "projectId", "tagId", "date"] as const).filter(
    (k) => !hide.includes(k) && filters[k] !== DEFAULT_FILTERS[k],
  ).length;

  const selects = (
    <>
      {!hide.includes("status") && (
        <Select value={filters.status} onChange={(e) => set({ status: e.target.value as TaskFilters["status"] })} aria-label="Status" className="h-9">
          <option value="open">Abertas</option>
          <option value="all">Todos os status</option>
          {(["pending", "in_progress", "completed"] as Status[]).map((s) => (
            <option key={s} value={s}>
              {STATUS_META[s].label}
            </option>
          ))}
        </Select>
      )}
      {!hide.includes("priority") && (
        <Select value={filters.priority} onChange={(e) => set({ priority: e.target.value as Priority | "all" })} aria-label="Prioridade" className="h-9">
          <option value="all">Todas prioridades</option>
          {(["urgent", "high", "medium", "low"] as Priority[]).map((p) => (
            <option key={p} value={p}>
              {PRIORITY_META[p].label}
            </option>
          ))}
        </Select>
      )}
      {!hide.includes("categoryId") && (
        <Select value={filters.categoryId} onChange={(e) => set({ categoryId: e.target.value })} aria-label="Categoria" className="h-9">
          <option value="all">Todas categorias</option>
          <option value="none">Sem categoria</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      )}
      {!hide.includes("projectId") && projects.length > 0 && (
        <Select value={filters.projectId} onChange={(e) => set({ projectId: e.target.value })} aria-label="Projeto" className="h-9">
          <option value="all">Todos projetos</option>
          <option value="none">Sem projeto</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      )}
      {!hide.includes("tagId") && tags.length > 0 && (
        <Select value={filters.tagId} onChange={(e) => set({ tagId: e.target.value })} aria-label="Tag" className="h-9">
          <option value="all">Todas tags</option>
          {tags.map((t) => (
            <option key={t.id} value={t.id}>
              #{t.name}
            </option>
          ))}
        </Select>
      )}
      {!hide.includes("date") && (
        <Select value={filters.date} onChange={(e) => set({ date: e.target.value as TaskFilters["date"] })} aria-label="Data" className="h-9">
          <option value="all">Qualquer data</option>
          <option value="today">Hoje</option>
          <option value="week">Próximos 7 dias</option>
          <option value="upcoming">Futuras</option>
          <option value="overdue">Atrasadas</option>
          <option value="nodate">Sem data</option>
        </Select>
      )}
      {onSort ? (
        <Select value={sort} onChange={(e) => onSort(e.target.value as SortKey)} aria-label="Ordenar por" className="h-9">
          <option value="due">Ordenar: vencimento</option>
          <option value="priority">Ordenar: prioridade</option>
          <option value="created">Ordenar: criação</option>
        </Select>
      ) : null}
    </>
  );

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-3" />
          <input
            value={filters.q ?? ""}
            onChange={(e) => set({ q: e.target.value })}
            placeholder="Pesquisar nesta lista…"
            aria-label="Pesquisar"
            className="h-9 w-full rounded-lg border border-border bg-surface pr-8 pl-9 text-sm placeholder:text-fg-3 focus:border-primary/60 focus:outline-none"
          />
          {filters.q ? (
            <button type="button" onClick={() => set({ q: "" })} className="absolute top-1/2 right-2 -translate-y-1/2 p-1 text-fg-3 hover:text-fg" aria-label="Limpar pesquisa">
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>
        <Button variant={expanded || activeCount ? "secondary" : "outline"} onClick={() => setExpanded((e) => !e)} aria-expanded={expanded} className="lg:hidden">
          <Filter className="size-4" />
          <span className="hidden sm:inline">Filtros</span>
          {activeCount ? <span className="rounded-full bg-primary px-1.5 text-[11px] text-white">{activeCount}</span> : null}
        </Button>
      </div>
      <div className={cn("grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex lg:flex-wrap lg:[&>select]:w-auto", expanded ? "grid" : "hidden lg:flex")}>
        {selects}
        {activeCount > 0 ? (
          <Button variant="ghost" size="sm" className="h-9" onClick={() => onChange({ ...DEFAULT_FILTERS, q: filters.q, ...Object.fromEntries(hide.map((k) => [k, filters[k]])) })}>
            Limpar filtros
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export function useFilteredTasks(tasks: TaskDTO[], filters: TaskFilters) {
  return useMemo(() => applyFilters(tasks, filters), [tasks, filters]);
}

export { EmptyState };
