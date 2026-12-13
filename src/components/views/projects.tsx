"use client";

import { ArrowLeft, CalendarRange, FolderKanban, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useProjectMutations, useProjects } from "@/hooks/queries";
import { ApiError } from "@/lib/api";
import { toISODate } from "@/lib/domain/dates";
import { isDone, isOverdue } from "@/lib/domain/tasks";
import { dueLabel, plural } from "@/lib/format";
import type { ProjectDTO, ProjectStatus } from "@/lib/types";
import { fieldErrors, projectSchema } from "@/lib/validation";
import { PageHeader } from "@/components/app/shell";
import { InlineQuickAdd } from "@/components/tasks/quick-add";
import { TaskCollection, TaskGroup, useTaskData } from "@/components/tasks/task-list";
import { TaskRow } from "@/components/tasks/task-row";
import { Dialog, Menu, useConfirm } from "@/components/ui/overlay";
import { Button, cn, ColorPicker, COLOR_SWATCHES, EmptyState, ErrorState, Field, Input, ProgressBar, Segmented, Select, Skeleton, Textarea } from "@/components/ui/primitives";

export const PROJECT_STATUS_META: Record<ProjectStatus, { label: string; cls: string }> = {
  active: { label: "Ativo", cls: "text-accent bg-accent-soft" },
  paused: { label: "Pausado", cls: "text-warning bg-[color-mix(in_srgb,var(--warning)_14%,transparent)]" },
  completed: { label: "Concluído", cls: "text-primary bg-primary-soft" },
  archived: { label: "Arquivado", cls: "text-fg-3 bg-surface-2" },
};

/* ---------- Form ---------- */

export function ProjectFormDialog({ open, onClose, project }: { open: boolean; onClose: () => void; project?: ProjectDTO }) {
  return (
    <Dialog open={open} onClose={onClose} title={project ? "Editar projeto" : "Novo projeto"}>
      {open ? <ProjectForm project={project} onDone={onClose} /> : null}
    </Dialog>
  );
}

function ProjectForm({ project, onDone }: { project?: ProjectDTO; onDone: (p?: ProjectDTO) => void }) {
  const { create, update } = useProjectMutations();
  const { data: projects = [] } = useProjects();
  const [form, setForm] = useState({
    name: project?.name ?? "",
    description: project?.description ?? "",
    color: project?.color ?? COLOR_SWATCHES[projects.length % COLOR_SWATCHES.length],
    startDate: project?.startDate ?? toISODate(new Date()),
    dueDate: project?.dueDate ?? "",
    status: project?.status ?? ("active" as ProjectStatus),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: "" }));
  };
  const pending = create.isPending || update.isPending;

  const submit = async () => {
    const input = { ...form, description: form.description || null, startDate: form.startDate || null, dueDate: form.dueDate || null };
    const parsed = projectSchema.safeParse(input);
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    try {
      const saved = project
        ? await update.mutateAsync({ id: project.id, patch: { ...parsed.data, status: form.status } })
        : await create.mutateAsync({ ...parsed.data, description: parsed.data.description ?? null, startDate: parsed.data.startDate ?? null, dueDate: parsed.data.dueDate ?? null });
      toast.success(project ? "Projeto atualizado" : "Projeto criado");
      onDone(saved);
    } catch (e) {
      if (e instanceof ApiError && e.fields) setErrors(e.fields);
      toast.error(e instanceof ApiError ? e.message : "Não foi possível salvar o projeto");
    }
  };

  return (
    <form
      className="flex min-h-0 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="flex flex-col gap-4 overflow-y-auto px-5 py-3">
        <Field label="Nome" error={errors.name}>
          <Input data-autofocus value={form.name} onChange={(e) => set("name", e.target.value)} maxLength={80} placeholder="Ex.: Reforma da cozinha" invalid={!!errors.name} />
        </Field>
        <Field label="Descrição" error={errors.description}>
          <Textarea value={form.description} onChange={(e) => set("description", e.target.value)} maxLength={2000} placeholder="Objetivo, escopo, links…" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Início" error={errors.startDate}>
            <Input type="date" value={form.startDate} onChange={(e) => set("startDate", e.target.value)} />
          </Field>
          <Field label="Prazo final" error={errors.dueDate}>
            <Input type="date" value={form.dueDate} onChange={(e) => set("dueDate", e.target.value)} invalid={!!errors.dueDate} />
          </Field>
        </div>
        {project ? (
          <Field label="Status">
            <Select value={form.status} onChange={(e) => set("status", e.target.value as ProjectStatus)}>
              {(Object.keys(PROJECT_STATUS_META) as ProjectStatus[]).map((s) => (
                <option key={s} value={s}>
                  {PROJECT_STATUS_META[s].label}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        <Field label="Cor">
          <ColorPicker value={form.color} onChange={(c) => set("color", c)} />
        </Field>
      </div>
      <div className="flex justify-end gap-2 border-t border-border px-5 py-3 pb-safe">
        <Button variant="ghost" onClick={() => onDone()}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" loading={pending}>
          {project ? "Salvar" : "Criar projeto"}
        </Button>
      </div>
    </form>
  );
}

function useProjectStats() {
  const { tasks } = useTaskData();
  return useMemo(() => {
    const map = new Map<string, { total: number; done: number; overdue: number }>();
    for (const t of tasks) {
      if (!t.projectId) continue;
      const s = map.get(t.projectId) ?? { total: 0, done: 0, overdue: 0 };
      s.total++;
      if (isDone(t)) s.done++;
      if (isOverdue(t)) s.overdue++;
      map.set(t.projectId, s);
    }
    return map;
  }, [tasks]);
}

/* ---------- List ---------- */

export function ProjectsView() {
  const q = useProjects();
  const stats = useProjectStats();
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState<"open" | "all">("open");
  const projects = (q.data ?? []).filter((p) => filter === "all" || p.status === "active" || p.status === "paused");

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Projetos"
        subtitle="Agrupe tarefas e acompanhe o progresso"
        actions={
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus className="size-4" /> <span className="hidden sm:inline">Novo projeto</span>
          </Button>
        }
      />
      <Segmented value={filter} onChange={setFilter} options={[{ value: "open", label: "Em andamento" }, { value: "all", label: "Todos" }]} className="mb-4" />

      {q.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
      ) : q.isError ? (
        <ErrorState message={q.error.message} onRetry={() => q.refetch()} />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="size-5" />}
          title={q.data?.length ? "Nenhum projeto em andamento" : "Nenhum projeto ainda"}
          description="Projetos reúnem tarefas relacionadas, com prazo, cor e indicador de progresso."
          action={
            <Button variant="primary" onClick={() => setCreating(true)}>
              Criar projeto
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => {
            const s = stats.get(p.id) ?? { total: 0, done: 0, overdue: 0 };
            const pct = s.total ? s.done / s.total : 0;
            return (
              <Link key={p.id} href={`/projects/${p.id}`} className="group flex flex-col rounded-2xl border border-border bg-surface p-4 transition-colors hover:border-border-strong">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 size-3 shrink-0 rounded" style={{ background: p.color }} />
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-medium group-hover:text-primary">{p.name}</h3>
                    {p.description ? <p className="mt-0.5 line-clamp-2 text-[13px] text-fg-2">{p.description}</p> : null}
                  </div>
                  <span className={cn("shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium", PROJECT_STATUS_META[p.status].cls)}>{PROJECT_STATUS_META[p.status].label}</span>
                </div>
                <div className="mt-auto pt-5">
                  <div className="mb-1.5 flex items-center justify-between text-[12px] text-fg-2">
                    <span>{s.total ? `${s.done} de ${plural(s.total, "tarefa", "tarefas")}` : "Sem tarefas"}</span>
                    <span className="font-medium tabular-nums">{Math.round(pct * 100)}%</span>
                  </div>
                  <ProgressBar value={pct} color={p.color} />
                  <div className="mt-3 flex items-center gap-3 text-[12px] text-fg-3">
                    {p.dueDate ? (
                      <span className={cn("inline-flex items-center gap-1", p.dueDate < toISODate(new Date()) && p.status === "active" && "text-danger")}>
                        <CalendarRange className="size-3.5" /> Prazo: {dueLabel(p.dueDate)}
                      </span>
                    ) : null}
                    {s.overdue ? <span className="text-danger">{s.overdue} atrasada(s)</span> : null}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
      <ProjectFormDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

/* ---------- Detail ---------- */

export function ProjectDetailView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const q = useProjects();
  const { tasks, fallback } = useTaskData();
  const { remove, update } = useProjectMutations();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const project = q.data?.find((p) => p.id === id);

  const projectTasks = useMemo(() => tasks.filter((t) => t.projectId === id), [tasks, id]);
  const open = projectTasks.filter((t) => !isDone(t));
  const done = projectTasks.filter(isDone).sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));
  const pct = projectTasks.length ? done.length / projectTasks.length : 0;

  if (q.isPending) return <Skeleton className="h-64" />;
  if (q.isError) return <ErrorState message={q.error.message} onRetry={() => q.refetch()} />;
  if (!project)
    return (
      <EmptyState
        icon={<FolderKanban className="size-5" />}
        title="Projeto não encontrado"
        description="Ele pode ter sido excluído."
        action={
          <Button onClick={() => router.push("/projects")}>
            <ArrowLeft className="size-4" /> Voltar para projetos
          </Button>
        }
      />
    );

  const del = async () => {
    const ok = await confirm({
      title: "Excluir projeto?",
      description: `O projeto "${project.name}" será excluído. As ${projectTasks.length} tarefa(s) vinculadas serão mantidas, sem projeto.`,
      confirmLabel: "Excluir projeto",
      danger: true,
    });
    if (ok) remove.mutate(project.id, { onSuccess: () => router.push("/projects") });
  };

  return (
    <div className="animate-fade-in">
      <Link href="/projects" className="mb-3 inline-flex items-center gap-1 text-[13px] text-fg-3 hover:text-fg">
        <ArrowLeft className="size-3.5" /> Projetos
      </Link>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            <span className="size-3.5 shrink-0 rounded" style={{ background: project.color }} />
            <span className="truncate">{project.name}</span>
          </span>
        }
        subtitle={project.description ?? undefined}
        actions={
          <Menu
            label="Ações do projeto"
            items={[
              { label: "Editar projeto", icon: <Pencil />, onSelect: () => setEditing(true) },
              { heading: "Status" },
              ...(Object.keys(PROJECT_STATUS_META) as ProjectStatus[]).map((s) => ({
                label: PROJECT_STATUS_META[s].label,
                onSelect: () => update.mutate({ id: project.id, patch: { status: s } }),
                checked: project.status === s,
              })),
              { separator: true },
              { label: "Excluir projeto", icon: <Trash2 />, onSelect: del, danger: true },
            ]}
            trigger={({ toggle }) => (
              <Button variant="outline" size="icon" onClick={toggle} aria-label="Ações do projeto">
                <MoreHorizontal className="size-4" />
              </Button>
            )}
          />
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Info label="Status" value={<span className={cn("rounded-md px-1.5 py-0.5 text-[12px] font-medium", PROJECT_STATUS_META[project.status].cls)}>{PROJECT_STATUS_META[project.status].label}</span>} />
        <Info label="Início" value={project.startDate ? dueLabel(project.startDate) : "—"} />
        <Info label="Prazo final" value={project.dueDate ? dueLabel(project.dueDate) : "—"} />
        <Info label="Progresso" value={`${Math.round(pct * 100)}% · ${done.length}/${projectTasks.length}`} />
      </div>
      <ProgressBar value={pct} color={project.color} className="mb-6 h-2" />

      <InlineQuickAdd defaults={{ projectId: project.id }} placeholder={`Adicionar tarefa em ${project.name}…`} />
      <div className="mt-4 -mx-1">
        {fallback ?? (
          <>
            <TaskGroup title="Abertas" count={open.length}>
              <TaskCollection tasks={open} sort="due" empty={<p className="px-3 py-2 text-sm text-fg-3">Nenhuma tarefa aberta neste projeto.</p>} />
            </TaskGroup>
            {done.length > 0 ? (
              <TaskGroup title="Concluídas" count={done.length} collapsible defaultOpen={false}>
                {done.map((t) => (
                  <TaskRow key={t.id} task={t} />
                ))}
              </TaskGroup>
            ) : null}
          </>
        )}
      </div>
      <ProjectFormDialog open={editing} onClose={() => setEditing(false)} project={project} />
    </div>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-surface px-3 py-2.5">
      <p className="text-[11px] text-fg-3">{label}</p>
      <div className="mt-1 text-sm">{value}</div>
    </div>
  );
}

