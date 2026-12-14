"use client";

import { Check, Copy, Loader2, Plus, Star, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  useCategories,
  useCreateTask,
  useDuplicateTask,
  useProjects,
  useSubtaskMutations,
  useTasks,
  useUpdateTask,
} from "@/hooks/queries";
import { ApiError } from "@/lib/api";
import { PRIORITY_META, STATUS_META } from "@/lib/domain/tasks";
import { dateTime } from "@/lib/format";
import type { Priority, Status, TaskDTO } from "@/lib/types";
import { fieldErrors, taskCreateSchema, taskUpdateSchema, type TaskCreateInput, type TaskUpdateInput } from "@/lib/validation";
import type { RecurrenceRule } from "@/db/schema";
import { useUI } from "@/components/app/ui-state";
import { MarkdownEditor } from "@/components/ui/markdown";
import { Dialog } from "@/components/ui/overlay";
import { Button, cn, Field, Input, Select, Textarea, TaskCheck } from "@/components/ui/primitives";
import { useTaskActions } from "./task-row";
import { RecurrenceEditor, TagPicker } from "./task-pickers";
import { TaskAlerts } from "./task-alerts";

type Draft = {
  title: string;
  description: string;
  notes: string;
  dueDate: string;
  dueTime: string;
  priority: Priority;
  status: Status;
  categoryId: string;
  projectId: string;
  isFocus: boolean;
  recurrence: RecurrenceRule | null;
  tagIds: string[];
};

function draftFrom(t: Partial<TaskDTO> | Partial<TaskCreateInput>): Draft {
  return {
    title: t.title ?? "",
    description: t.description ?? "",
    notes: t.notes ?? "",
    dueDate: t.dueDate ?? "",
    dueTime: t.dueTime ?? "",
    priority: t.priority ?? "medium",
    status: t.status ?? "pending",
    categoryId: t.categoryId ?? "",
    projectId: t.projectId ?? "",
    isFocus: t.isFocus ?? false,
    recurrence: (t.recurrence as RecurrenceRule | null | undefined) ?? null,
    tagIds: t.tagIds ?? [],
  };
}

/** Converts a draft field into the API shape. */
function toPatch<K extends keyof Draft>(key: K, value: Draft[K]): TaskUpdateInput {
  switch (key) {
    case "description":
    case "notes":
      return { [key]: (value as string).trim() === "" ? null : value } as TaskUpdateInput;
    case "dueDate":
      return value ? { dueDate: value as string } : { dueDate: null, dueTime: null };
    case "dueTime":
    case "categoryId":
    case "projectId":
      return { [key]: value || null } as TaskUpdateInput;
    default:
      return { [key]: value } as TaskUpdateInput;
  }
}

export function TaskEditorHost() {
  const { editor, closeEditor } = useUI();
  const { data: tasks } = useTasks();
  const task = editor?.mode === "edit" ? tasks?.find((t) => t.id === editor.taskId) : undefined;

  // The task may have been deleted elsewhere.
  useEffect(() => {
    if (editor?.mode === "edit" && tasks && !task) closeEditor();
  }, [editor, tasks, task, closeEditor]);

  return (
    <Dialog open={!!editor && (editor.mode === "create" || !!task)} onClose={closeEditor} size="lg" hideHeader title={editor?.mode === "create" ? "Nova tarefa" : "Editar tarefa"}>
      {editor?.mode === "create" ? <CreateForm defaults={editor.defaults} onDone={closeEditor} /> : null}
      {editor?.mode === "edit" && task ? <EditForm key={task.id} task={task} onClose={closeEditor} /> : null}
    </Dialog>
  );
}

/* ---------- Create ---------- */

function CreateForm({ defaults, onDone }: { defaults: Partial<TaskCreateInput>; onDone: () => void }) {
  const [draft, setDraft] = useState<Draft>(() => draftFrom(defaults));
  const [subtasks, setSubtasks] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const create = useCreateTask();

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setDraft((d) => ({ ...d, [k]: v, ...(k === "dueDate" && !v ? { dueTime: "" } : {}) }));
    setErrors((e) => ({ ...e, [k]: "" }));
  };

  const submit = async (another = false) => {
    const input: TaskCreateInput = {
      title: draft.title,
      description: draft.description || null,
      notes: draft.notes || null,
      dueDate: draft.dueDate || null,
      dueTime: draft.dueTime || null,
      priority: draft.priority,
      status: draft.status,
      categoryId: draft.categoryId || null,
      projectId: draft.projectId || null,
      isFocus: draft.isFocus,
      recurrence: draft.recurrence,
      tagIds: draft.tagIds,
      subtasks,
    };
    const parsed = taskCreateSchema.safeParse(input);
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    try {
      await create.mutateAsync(parsed.data);
      toast.success("Tarefa criada");
      if (another) {
        setDraft((d) => ({ ...draftFrom(defaults), dueDate: d.dueDate, categoryId: d.categoryId, projectId: d.projectId }));
        setSubtasks([]);
      } else onDone();
    } catch (e) {
      if (e instanceof ApiError && e.fields) setErrors(e.fields);
      toast.error(e instanceof ApiError ? e.message : "Não foi possível criar a tarefa");
    }
  };

  return (
    <form
      className="isolate flex min-h-0 flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          submit();
        }
      }}
    >
      <EditorBody draft={draft} set={set} errors={errors} subtasksSlot={<LocalSubtasks items={subtasks} onChange={setSubtasks} />} />
      <div className="flex items-center justify-between gap-2 border-t border-border px-5 py-3 pb-safe">
        <span className="hidden text-xs text-fg-3 sm:block">Ctrl + Enter para salvar</span>
        <div className="ml-auto flex gap-2">
          <Button variant="ghost" onClick={onDone}>
            Cancelar
          </Button>
          <Button variant="outline" onClick={() => submit(true)} disabled={create.isPending} className="hidden sm:inline-flex">
            Criar e adicionar outra
          </Button>
          <Button type="submit" variant="primary" loading={create.isPending}>
            Criar tarefa
          </Button>
        </div>
      </div>
    </form>
  );
}

function LocalSubtasks({ items, onChange }: { items: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState("");
  const add = () => {
    const t = text.trim();
    if (!t) return;
    onChange([...items, t]);
    setText("");
  };
  return (
    <div className="flex flex-col gap-1">
      {items.map((s, i) => (
        <div key={i} className="group flex items-center gap-2.5 rounded-lg px-1 py-1.5">
          <TaskCheck checked={false} onChange={() => {}} size={16} label="Subtarefa" />
          <span className="flex-1 text-sm">{s}</span>
          <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} className="text-fg-3 hover:text-danger" aria-label="Remover subtarefa">
            <X className="size-4" />
          </button>
        </div>
      ))}
      <AddSubtaskInput value={text} onChange={setText} onAdd={add} />
    </div>
  );
}

function AddSubtaskInput({ value, onChange, onAdd, loading }: { value: string; onChange: (v: string) => void; onAdd: () => void; loading?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 px-1">
      <Plus className="size-4 shrink-0 text-fg-3" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            onAdd();
          }
        }}
        maxLength={200}
        placeholder="Adicionar subtarefa e pressionar Enter"
        className="h-9 flex-1 bg-transparent text-sm placeholder:text-fg-3 focus:outline-none focus-visible:shadow-none"
      />
      {loading ? <Loader2 className="size-4 animate-spin text-fg-3" /> : null}
    </div>
  );
}

/* ---------- Edit (autosave) ---------- */

type SaveState = "idle" | "pending" | "saving" | "saved" | "error";

function EditForm({ task, onClose }: { task: TaskDTO; onClose: () => void }) {
  const [draft, setDraft] = useState<Draft>(() => draftFrom(task));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const update = useUpdateTask();
  const dup = useDuplicateTask();
  const { remove } = useTaskActions(task);
  const pending = useRef<TaskUpdateInput>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const patch = pending.current;
    pending.current = {};
    if (Object.keys(patch).length === 0) return;
    const parsed = taskUpdateSchema.safeParse(patch);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      setSaveState("error");
      return;
    }
    setSaveState("saving");
    update.mutate(
      { id: task.id, patch: parsed.data },
      {
        onSuccess: () => setSaveState("saved"),
        onError: (e) => {
          setSaveState("error");
          if (e instanceof ApiError && e.fields) setErrors(e.fields);
        },
      },
    );
  }, [task.id, update]);

  // Save anything still pending when the editor closes/unmounts.
  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  });
  useEffect(() => () => flushRef.current(), []);

  // Keep in sync with changes made elsewhere (e.g., completing from the list) for fields not being edited.
  useEffect(() => {
    setDraft((d) => ({ ...d, status: task.status, isFocus: task.isFocus, priority: pending.current.priority ? d.priority : task.priority }));
  }, [task.status, task.isFocus, task.priority]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setDraft((d) => ({ ...d, [k]: v, ...(k === "dueDate" && !v ? { dueTime: "" } : {}) }));
    setErrors((e) => ({ ...e, [k]: "" }));
    if (k === "title" && !(v as string).trim()) {
      setErrors((e) => ({ ...e, title: "Informe um título" }));
      return;
    }
    if (k === "recurrence" && v && !draft.dueDate) {
      setErrors((e) => ({ ...e, recurrence: "Defina uma data de vencimento primeiro" }));
      return;
    }
    pending.current = { ...pending.current, ...toPatch(k, v) };
    setSaveState("pending");
    const textual = k === "title" || k === "description" || k === "notes";
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, textual ? 700 : 150);
  };

  return (
    <div className="isolate flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-1 border-b border-border px-3 py-2 sm:px-4">
        <SaveIndicator state={saveState} />
        <div className="ml-auto flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" onClick={() => set("isFocus", !draft.isFocus)} aria-label={draft.isFocus ? "Remover do foco" : "Adicionar ao foco de hoje"} title="Foco de hoje">
            <Star className={cn("size-4", draft.isFocus && "fill-warning text-warning")} />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => {
              flush();
              dup.mutate(task.id);
            }}
            aria-label="Duplicar"
            title="Duplicar"
          >
            <Copy className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={async () => {
              if (await remove()) {
                pending.current = {};
                onClose();
              }
            }}
            aria-label="Excluir"
            title="Excluir"
            className="hover:text-danger"
          >
            <Trash2 className="size-4" />
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Fechar">
            <X className="size-4" />
          </Button>
        </div>
      </div>
      <EditorBody
        draft={draft}
        set={set}
        errors={errors}
        task={task}
        subtasksSlot={<RemoteSubtasks task={task} />}
      />
      <div className="border-t border-border px-5 py-2.5 text-[11px] text-fg-3 pb-safe">
        Criada {dateTime(task.createdAt)}
        {task.completedAt ? ` · Concluída ${dateTime(task.completedAt)}` : ""}
      </div>
    </div>
  );
}

function SaveIndicator({ state }: { state: SaveState }) {
  const map: Record<SaveState, { text: string; cls: string; icon?: React.ReactNode }> = {
    idle: { text: "Alterações são salvas automaticamente", cls: "text-fg-3" },
    pending: { text: "Editando…", cls: "text-fg-3" },
    saving: { text: "Salvando…", cls: "text-fg-2", icon: <Loader2 className="size-3 animate-spin" /> },
    saved: { text: "Salvo", cls: "text-accent", icon: <Check className="size-3" /> },
    error: { text: "Não foi possível salvar", cls: "text-danger" },
  };
  const s = map[state];
  return (
    <span className={cn("inline-flex items-center gap-1.5 px-1 text-[12px]", s.cls)} aria-live="polite">
      {s.icon}
      {s.text}
    </span>
  );
}

function RemoteSubtasks({ task }: { task: TaskDTO }) {
  const { add, update, remove } = useSubtaskMutations(task.id);
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<string | null>(null);

  const submit = () => {
    const t = text.trim();
    if (!t) return;
    add.mutate(t, { onSuccess: () => setText("") });
  };

  return (
    <div className="flex flex-col gap-0.5">
      {task.subtasks.map((s) => (
        <div key={s.id} className="group flex items-center gap-2.5 rounded-lg px-1 py-1 hover:bg-surface-2/60">
          <TaskCheck checked={s.done} onChange={() => update.mutate({ id: s.id, patch: { done: !s.done } })} size={16} label={s.done ? "Desmarcar subtarefa" : "Concluir subtarefa"} />
          {editing === s.id ? (
            <input
              autoFocus
              defaultValue={s.title}
              maxLength={200}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v && v !== s.title) update.mutate({ id: s.id, patch: { title: v } });
                setEditing(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                if (e.key === "Escape") {
                  e.stopPropagation();
                  setEditing(null);
                }
              }}
              className="h-8 flex-1 rounded-md bg-surface-2 px-2 text-sm focus:outline-none"
            />
          ) : (
            <button type="button" onClick={() => setEditing(s.id)} className={cn("min-h-8 flex-1 text-left text-sm", s.done && "text-fg-3 line-through")}>
              {s.title}
            </button>
          )}
          <button
            type="button"
            onClick={() => remove.mutate(s.id)}
            className="p-1 text-fg-3 hover:text-danger sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
            aria-label="Excluir subtarefa"
          >
            <X className="size-4" />
          </button>
        </div>
      ))}
      <AddSubtaskInput value={text} onChange={setText} onAdd={submit} loading={add.isPending} />
    </div>
  );
}

/* ---------- Shared body ---------- */

function EditorBody({
  draft,
  set,
  errors,
  task,
  subtasksSlot,
}: {
  draft: Draft;
  set: <K extends keyof Draft>(k: K, v: Draft[K]) => void;
  errors: Record<string, string>;
  task?: TaskDTO;
  subtasksSlot: React.ReactNode;
}) {
  const { data: categories = [] } = useCategories();
  const { data: projects = [] } = useProjects();
  const done = draft.status === "completed";

  const prioColor = PRIORITY_META[draft.priority].color;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
      {/* Cor da prioridade no topo do modal (o painel do Dialog é o ancestral posicionado). */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-10 h-1 transition-colors" style={{ background: prioColor }} />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-28 transition-colors"
        style={{ background: `linear-gradient(to bottom, color-mix(in srgb, ${prioColor} 14%, transparent), transparent)` }}
      />
      <div className="flex items-start gap-3">
        {task ? (
          <div className="pt-2">
            <TaskCheck checked={done} onChange={() => set("status", done ? "pending" : "completed")} label={done ? "Reabrir" : "Concluir"} size={22} color={PRIORITY_META[draft.priority].color} />
          </div>
        ) : null}
        <div className="flex-1">
          <textarea
            data-autofocus
            value={draft.title}
            onChange={(e) => set("title", e.target.value.replace(/\n/g, " "))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.metaKey && !e.ctrlKey) e.preventDefault();
            }}
            placeholder="O que precisa ser feito?"
            rows={1}
            maxLength={200}
            aria-label="Título"
            className={cn("field-sizing-content w-full resize-none bg-transparent text-lg font-semibold leading-snug placeholder:text-fg-3 focus:outline-none focus-visible:shadow-none", done && "text-fg-3 line-through")}
          />
          {errors.title ? <p className="text-xs text-danger">{errors.title}</p> : null}
          <MarkdownEditor
            value={draft.description}
            onChange={(v) => set("description", v)}
            placeholder="Adicionar descrição… (aceita Markdown)"
            label="Descrição"
            className="mt-2"
          />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Vencimento" error={errors.dueDate}>
          <Input type="date" value={draft.dueDate} onChange={(e) => set("dueDate", e.target.value)} />
        </Field>
        <Field label="Horário" error={errors.dueTime}>
          <Input type="time" value={draft.dueTime} onChange={(e) => set("dueTime", e.target.value)} disabled={!draft.dueDate} />
        </Field>
        <Field label="Prioridade" className="col-span-2 sm:col-span-1">
          <div className="grid h-10 grid-cols-4 gap-1 rounded-lg bg-surface-2 p-1" role="radiogroup" aria-label="Prioridade">
            {(["low", "medium", "high", "urgent"] as Priority[]).map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={draft.priority === p}
                title={PRIORITY_META[p].label}
                onClick={() => set("priority", p)}
                className={cn("rounded-md text-[11px] font-medium transition-colors", draft.priority === p ? "bg-surface shadow-sm" : "text-fg-3 hover:text-fg")}
                style={draft.priority === p ? { color: PRIORITY_META[p].color } : undefined}
              >
                {PRIORITY_META[p].label}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Status">
          <Select value={draft.status} onChange={(e) => set("status", e.target.value as Status)}>
            {(["pending", "in_progress", "completed"] as Status[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_META[s].label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Categoria" error={errors.categoryId}>
          <Select value={draft.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
            <option value="">Sem categoria</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Projeto" error={errors.projectId}>
          <Select value={draft.projectId} onChange={(e) => set("projectId", e.target.value)}>
            <option value="">Nenhum</option>
            {projects
              .filter((p) => p.status !== "archived" || p.id === draft.projectId)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </Select>
        </Field>
      </div>

      <Section title="Alertas" aside={task && task.alerts.length > 0 ? String(task.alerts.length) : undefined}>
        {task ? <TaskAlerts task={task} /> : <p className="text-[12px] text-fg-3">Crie a tarefa para adicionar alertas com dia e horário.</p>}
      </Section>

      <Section title="Subtarefas" aside={task && task.subtasks.length > 0 ? `${task.subtasks.filter((s) => s.done).length}/${task.subtasks.length}` : undefined}>
        {subtasksSlot}
      </Section>

      <Section title="Tags">
        <TagPicker value={draft.tagIds} onChange={(ids) => set("tagIds", ids)} />
      </Section>

      <Section title="Repetição">
        <RecurrenceEditor value={draft.recurrence} onChange={(r) => set("recurrence", r)} dueDate={draft.dueDate || null} />
        {errors.recurrence ? <p className="mt-1 text-xs text-danger">{errors.recurrence}</p> : null}
      </Section>

      <Section title="Observações">
        <Textarea value={draft.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Links, contexto, anotações…" maxLength={5000} />
      </Section>

      {!task ? (
        <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm text-fg-2">
          <input type="checkbox" checked={draft.isFocus} onChange={(e) => set("isFocus", e.target.checked)} className="size-4 accent-[var(--primary)]" />
          Adicionar ao foco de hoje
        </label>
      ) : null}
    </div>
  );
}

function Section({ title, aside, children }: { title: string; aside?: string; children: React.ReactNode }) {
  return (
    <div className="mt-5">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[12px] font-medium tracking-wide text-fg-2">{title}</h3>
        {aside ? <span className="text-[12px] text-fg-3">{aside}</span> : null}
      </div>
      {children}
    </div>
  );
}
