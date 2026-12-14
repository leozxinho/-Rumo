"use client";

import {
  AlignLeft,
  Check,
  CalendarDays,
  CircleDot,
  Copy,
  Flag,
  ListChecks,
  MoreHorizontal,
  Pencil,
  Repeat,
  RotateCcw,
  Star,
  StarOff,
  Trash2,
} from "lucide-react";
import { memo, useRef } from "react";
import { useCategories, useDeleteTask, useDuplicateTask, useProjects, useTags, useUpdateTask } from "@/hooks/queries";
import { isOverdue, PRIORITY_META, STATUS_META, subtaskProgress } from "@/lib/domain/tasks";
import { dueLabel } from "@/lib/format";
import type { Priority, Status, TaskDTO } from "@/lib/types";
import { useUI } from "@/components/app/ui-state";
import { Menu, useConfirm, type MenuItem } from "@/components/ui/overlay";
import { Button, cn, Dot, TaskCheck } from "@/components/ui/primitives";
import { useSwipe } from "./use-swipe";

export function useTaskActions(task: TaskDTO) {
  const update = useUpdateTask();
  const del = useDeleteTask();
  const dup = useDuplicateTask();
  const confirm = useConfirm();
  const { openTask } = useUI();

  const toggleDone = () => update.mutate({ id: task.id, patch: { status: task.status === "completed" ? "pending" : "completed" } });
  const setPriority = (priority: Priority) => update.mutate({ id: task.id, patch: { priority } });
  const setStatus = (status: Status) => update.mutate({ id: task.id, patch: { status } });
  const toggleFocus = () => update.mutate({ id: task.id, patch: { isFocus: !task.isFocus } });
  const remove = async () => {
    const ok = await confirm({
      title: "Excluir tarefa?",
      description: `"${task.title}" e suas subtarefas serão excluídas permanentemente.`,
      confirmLabel: "Excluir",
      danger: true,
    });
    if (ok) del.mutate(task.id);
    return ok;
  };

  const menu: MenuItem[] = [
    { label: "Editar", icon: <Pencil />, onSelect: () => openTask(task.id), shortcut: "Enter" },
    { label: task.isFocus ? "Remover do foco" : "Adicionar ao foco de hoje", icon: task.isFocus ? <StarOff /> : <Star />, onSelect: toggleFocus },
    { label: "Duplicar", icon: <Copy />, onSelect: () => dup.mutate(task.id) },
    { heading: "Prioridade" },
    ...(["urgent", "high", "medium", "low"] as Priority[]).map((p) => ({
      label: PRIORITY_META[p].label,
      icon: <Flag style={{ color: PRIORITY_META[p].color }} />,
      onSelect: () => setPriority(p),
      checked: task.priority === p,
    })),
    { heading: "Status" },
    ...(["pending", "in_progress", "completed"] as Status[]).map((s) => ({
      label: STATUS_META[s].label,
      icon: <CircleDot />,
      onSelect: () => setStatus(s),
      checked: task.status === s,
    })),
    { separator: true },
    { label: "Excluir", icon: <Trash2 />, onSelect: remove, danger: true },
  ];

  return { toggleDone, setPriority, setStatus, toggleFocus, remove, menu };
}

export const TaskRow = memo(function TaskRow({ task, showDate = true, compact = false }: { task: TaskDTO; showDate?: boolean; compact?: boolean }) {
  const { openTask } = useUI();
  const { toggleDone, remove, menu } = useTaskActions(task);
  const rowRef = useRef<HTMLDivElement>(null);
  // Celular: deslizar → concluir/reabrir; deslizar ← excluir (com confirmação); segurar → menu de ações.
  const swipe = useSwipe({
    onSwipeRight: toggleDone,
    onSwipeLeft: () => void remove(),
    onLongPress: () => rowRef.current?.querySelector<HTMLButtonElement>('[aria-label="Mais ações"]')?.click(),
  });
  const { data: categories } = useCategories();
  const { data: projects } = useProjects();
  const { data: tags } = useTags();

  const done = task.status === "completed";
  const overdue = isOverdue(task);
  const category = categories?.find((c) => c.id === task.categoryId);
  const project = projects?.find((p) => p.id === task.projectId);
  const taskTags = tags?.filter((t) => task.tagIds.includes(t.id)) ?? [];
  const progress = subtaskProgress(task);
  const prio = PRIORITY_META[task.priority];

  const meta = (
    <>
      {showDate && task.dueDate ? (
        <span className={cn("inline-flex items-center gap-1", overdue ? "text-danger" : task.dueDate && !done ? "text-fg-2" : "")}>
          <CalendarDays className="size-3.5" />
          {dueLabel(task.dueDate)}
          {task.dueTime ? ` · ${task.dueTime}` : ""}
        </span>
      ) : !showDate && task.dueTime ? (
        <span className={cn(overdue && "text-danger")}>{task.dueTime}</span>
      ) : null}
      {task.recurrence ? <Repeat className="size-3.5" aria-label="Recorrente" /> : null}
      {progress.total > 0 ? (
        <span className="inline-flex items-center gap-1">
          <ListChecks className="size-3.5" />
          {progress.done}/{progress.total}
        </span>
      ) : null}
      {task.description ? <AlignLeft className="size-3.5" aria-label="Tem descrição" /> : null}
      {task.status === "in_progress" ? <span className="rounded bg-primary-soft px-1.5 py-px text-[11px] text-primary">Em andamento</span> : null}
      {project ? (
        <span className="inline-flex items-center gap-1">
          <Dot color={project.color} className="rounded-sm" />
          {project.name}
        </span>
      ) : null}
      {category ? (
        <span className="inline-flex items-center gap-1">
          <Dot color={category.color} />
          {category.name}
        </span>
      ) : null}
      {taskTags.map((t) => (
        <span key={t.id} style={{ color: t.color }}>
          #{t.name}
        </span>
      ))}
    </>
  );

  return (
    <div ref={rowRef} className="relative overflow-hidden rounded-xl">
      {/* Ações reveladas ao deslizar (celular) */}
      {swipe.dx !== 0 ? (
        <div
          aria-hidden
          className={cn(
            "absolute inset-0 flex items-center px-5 text-white transition-colors",
            swipe.dx > 0 ? (swipe.armed ? "justify-start bg-accent" : "justify-start bg-accent/50") : swipe.armed ? "justify-end bg-danger" : "justify-end bg-danger/50",
          )}
        >
          {swipe.dx > 0 ? (done ? <RotateCcw className="size-5" /> : <Check className="size-5" />) : <Trash2 className="size-5" />}
        </div>
      ) : null}
      <div
        role="button"
        tabIndex={0}
        {...swipe.handlers}
        style={swipe.dx ? { transform: `translateX(${swipe.dx}px)` } : undefined}
        onClick={() => openTask(task.id)}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === "Enter") openTask(task.id);
          if (e.key === " ") {
            e.preventDefault();
            toggleDone();
          }
        }}
        className={cn(
          "group relative flex cursor-pointer touch-pan-y items-start gap-3 rounded-xl px-3 transition-colors select-none hover:bg-surface-2/70 focus-visible:bg-surface-2/70 sm:select-auto [-webkit-touch-callout:none]",
          swipe.dx !== 0 && "bg-bg transition-none",
          compact ? "py-2" : "py-2.5 sm:py-2",
        )}
      >
        {/* Faixa com a cor da prioridade */}
        <span aria-hidden className={cn("absolute inset-y-2 left-0 w-[3px] rounded-full", done && "opacity-30")} style={{ background: prio.color }} />
        <div className="pt-0.5">
          <TaskCheck checked={done} onChange={toggleDone} color={done ? undefined : task.priority === "low" ? undefined : prio.color} label={done ? "Reabrir tarefa" : "Concluir tarefa"} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className={cn("truncate text-[14px] leading-snug", done && "text-fg-3 line-through decoration-fg-3/60")}>{task.title}</p>
            {task.isFocus && !done ? <Star className="size-3.5 shrink-0 fill-warning text-warning" aria-label="No foco de hoje" /> : null}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-fg-3 empty:hidden">{meta}</div>
        </div>
        {task.priority !== "medium" && task.priority !== "low" && !done ? (
          <span className="mt-0.5 hidden shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium sm:inline-flex" style={{ color: prio.color, background: `color-mix(in srgb, ${prio.color} 14%, transparent)` }}>
            <Flag className="size-3" />
            {prio.label}
          </span>
        ) : null}
        <Menu
          label="Ações da tarefa"
          items={menu}
          trigger={({ toggle, open }) => (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Mais ações"
              onClick={toggle}
              className={cn("-my-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100", open && "sm:opacity-100")}
            >
              <MoreHorizontal className="size-4" />
            </Button>
          )}
        />
      </div>
    </div>
  );
});
