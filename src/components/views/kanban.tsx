"use client";

import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CalendarDays, ListChecks, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { useCategories, useProjects, useUpdateTask } from "@/hooks/queries";
import { applyFilters, isOverdue, PRIORITY_META, priorityCardStyle, STATUS_META, subtaskProgress, type TaskFilters } from "@/lib/domain/tasks";
import { dueLabel } from "@/lib/format";
import type { Status, TaskDTO } from "@/lib/types";
import { PageHeader } from "@/components/app/shell";
import { useUI } from "@/components/app/ui-state";
import { DEFAULT_FILTERS, FilterBar, useTaskData } from "@/components/tasks/task-list";
import { useTaskActions } from "@/components/tasks/task-row";
import { Menu } from "@/components/ui/overlay";
import { Button, cn, Dot, Segmented, Skeleton, TaskCheck } from "@/components/ui/primitives";

const COLUMNS: Status[] = ["pending", "in_progress", "completed"];
const COLUMN_ACCENT: Record<Status, string> = { pending: "var(--text-3)", in_progress: "var(--primary)", completed: "var(--accent)" };
type Columns = Record<Status, TaskDTO[]>;

function buildColumns(tasks: TaskDTO[]): Columns {
  const cols: Columns = { pending: [], in_progress: [], completed: [] };
  for (const t of tasks) cols[t.status].push(t);
  for (const s of COLUMNS) cols[s].sort((a, b) => a.position - b.position);
  // Show only recent completed cards (last 30 days) to keep the board light.
  const cutoff = Date.now() - 30 * 86400000;
  cols.completed = cols.completed.filter((t) => !t.completedAt || new Date(t.completedAt).getTime() > cutoff);
  return cols;
}

/** Position between neighbours, so a move only updates one row. */
function positionBetween(prev?: TaskDTO, next?: TaskDTO) {
  if (prev && next) return (prev.position + next.position) / 2;
  if (prev) return prev.position + 1024;
  if (next) return next.position - 1024;
  return 1024;
}

export function KanbanView() {
  const { tasks, fallback } = useTaskData();
  const [filters, setFilters] = useState<TaskFilters>({ ...DEFAULT_FILTERS, status: "all" });
  const filtered = useMemo(() => applyFilters(tasks, filters), [tasks, filters]);
  // While dragging, a local copy of the board is mutated; otherwise the board derives from server data.
  const [dragColumns, setColumns] = useState<Columns | null>(null);
  const serverColumns = useMemo(() => buildColumns(filtered), [filtered]);
  const columns = dragColumns ?? serverColumns;
  const [activeId, setActiveId] = useState<string | null>(null);
  const [mobileCol, setMobileCol] = useState<Status>("pending");
  const update = useUpdateTask();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const findColumn = (id: string): Status | undefined => {
    if ((COLUMNS as string[]).includes(id)) return id as Status;
    return COLUMNS.find((c) => columns[c].some((t) => t.id === id));
  };

  const onDragStart = (e: DragStartEvent) => {
    setActiveId(String(e.active.id));
    setColumns(serverColumns);
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const from = findColumn(String(active.id));
    const to = findColumn(String(over.id));
    if (!from || !to || from === to) return;
    setColumns((prev) => {
      const cols = prev ?? serverColumns;
      const moving = cols[from].find((t) => t.id === active.id);
      if (!moving) return cols;
      const target = [...cols[to]];
      const overIndex = target.findIndex((t) => t.id === over.id);
      target.splice(overIndex >= 0 ? overIndex : target.length, 0, { ...moving, status: to });
      return { ...cols, [from]: cols[from].filter((t) => t.id !== active.id), [to]: target };
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const id = String(active.id);
    setActiveId(null);
    setColumns(null); // back to server data (the optimistic update below moves the card immediately)
    if (!over) return;
    const col = findColumn(id);
    if (!col) return;
    const list = [...columns[col]];
    const from = list.findIndex((t) => t.id === id);
    let to = list.findIndex((t) => t.id === over.id);
    if (to < 0) to = from;
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);

    const original = tasks.find((t) => t.id === id);
    if (!original) return;
    const position = positionBetween(list[to - 1], list[to + 1]);
    const patch: { status?: Status; position: number } = { position };
    if (original.status !== col) patch.status = col;
    if (patch.status || original.position !== position) update.mutate({ id, patch });
  };

  const active = activeId ? tasks.find((t) => t.id === activeId) : null;

  return (
    <div className="animate-fade-in">
      <PageHeader title="Kanban" subtitle="Arraste os cartões entre as colunas para mudar o status" />
      <FilterBar filters={filters} onChange={setFilters} sort="manual" hide={["status"]} />

      <div className="mt-3 md:hidden">
        <Segmented
          value={mobileCol}
          onChange={setMobileCol}
          className="grid w-full grid-cols-3"
          options={COLUMNS.map((c) => ({ value: c, label: `${STATUS_META[c].label} ${columns[c].length}` }))}
        />
      </div>

      <div className="mt-4">
        {fallback ? (
          <div className="grid gap-4 md:grid-cols-3">
            {COLUMNS.map((c) => (
              <Skeleton key={c} className="h-64" />
            ))}
          </div>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={() => {
            setActiveId(null);
            setColumns(null);
          }}>
            <div className="grid gap-4 md:grid-cols-3">
              {COLUMNS.map((c) => (
                <Column key={c} status={c} tasks={columns[c]} className={cn(c !== mobileCol && "hidden md:flex")} />
              ))}
            </div>
            <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(.2,.9,.3,1)" }}>
              {active ? <Card task={active} overlay /> : null}
            </DragOverlay>
          </DndContext>
        )}
      </div>
    </div>
  );
}

function Column({ status, tasks, className }: { status: Status; tasks: TaskDTO[]; className?: string }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const { openQuickAdd } = useUI();
  return (
    <section className={cn("flex min-h-[200px] flex-col rounded-2xl border border-border bg-surface/60 p-2 transition-colors", isOver && "border-primary/50 bg-primary-soft/40", className)} aria-label={STATUS_META[status].label}>
      <header className="flex items-center gap-2 px-2 pt-1 pb-2">
        <span className="size-2 rounded-full" style={{ background: COLUMN_ACCENT[status] }} />
        <h2 className="text-[13px] font-semibold">{STATUS_META[status].label}</h2>
        <span className="text-[12px] text-fg-3">{tasks.length}</span>
        {status !== "completed" ? (
          <Button variant="ghost" size="icon-sm" className="ml-auto" aria-label={`Adicionar em ${STATUS_META[status].label}`} onClick={() => openQuickAdd({ status })}>
            <Plus className="size-4" />
          </Button>
        ) : null}
      </header>
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div ref={setNodeRef} className="flex flex-1 flex-col gap-2">
          {tasks.map((t) => (
            <SortableCard key={t.id} task={t} />
          ))}
          {tasks.length === 0 ? <p className="grid flex-1 place-items-center rounded-xl border border-dashed border-border py-8 text-[12px] text-fg-3">Solte cartões aqui</p> : null}
        </div>
      </SortableContext>
      {status === "completed" && tasks.length > 0 ? <p className="px-2 pt-2 text-[11px] text-fg-3">Exibindo concluídas dos últimos 30 dias</p> : null}
    </section>
  );
}

function SortableCard({ task }: { task: TaskDTO }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn(isDragging && "opacity-40")} {...attributes} {...listeners}>
      <Card task={task} />
    </div>
  );
}

function Card({ task, overlay }: { task: TaskDTO; overlay?: boolean }) {
  const { openTask } = useUI();
  const { toggleDone, menu } = useTaskActions(task);
  const { data: categories } = useCategories();
  const { data: projects } = useProjects();
  const done = task.status === "completed";
  const prog = subtaskProgress(task);
  const category = categories?.find((c) => c.id === task.categoryId);
  const project = projects?.find((p) => p.id === task.projectId);
  const prio = PRIORITY_META[task.priority];

  return (
    <Menu
      label="Ações"
      className="flex w-full"
      items={menu}
      trigger={({ toggle }) => (
        <div
          onClick={() => openTask(task.id)}
          onContextMenu={(e) => {
            e.preventDefault();
            toggle();
          }}
          className={cn(
            "w-full cursor-grab touch-manipulation rounded-xl border p-3 text-left transition-[filter,box-shadow] hover:brightness-110 active:cursor-grabbing",
            overlay && "rotate-[1.5deg] shadow-pop",
          )}
          style={priorityCardStyle(task.priority, done)}
        >
          <div className="flex items-start gap-2.5">
            <div className="pt-px" onPointerDown={(e) => e.stopPropagation()}>
              <TaskCheck checked={done} onChange={toggleDone} size={18} color={task.priority === "low" ? undefined : prio.color} label={done ? "Reabrir" : "Concluir"} />
            </div>
            <p className={cn("flex-1 text-[13.5px] leading-snug", done && "text-fg-3 line-through")}>{task.title}</p>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 pl-7 text-[11.5px] text-fg-3 empty:hidden">
            {task.dueDate ? (
              <span className={cn("inline-flex items-center gap-1", isOverdue(task) && "text-danger")}>
                <CalendarDays className="size-3" />
                {dueLabel(task.dueDate)}
                {task.dueTime ? ` ${task.dueTime}` : ""}
              </span>
            ) : null}
            {prog.total ? (
              <span className="inline-flex items-center gap-1">
                <ListChecks className="size-3" />
                {prog.done}/{prog.total}
              </span>
            ) : null}
            {task.priority === "urgent" || task.priority === "high" ? <span style={{ color: prio.color }}>{prio.label}</span> : null}
            {project ? (
              <span className="inline-flex items-center gap-1">
                <Dot color={project.color} className="rounded-sm" />
                {project.name}
              </span>
            ) : category ? (
              <span className="inline-flex items-center gap-1">
                <Dot color={category.color} />
                {category.name}
              </span>
            ) : null}
          </div>
        </div>
      )}
    />
  );
}
