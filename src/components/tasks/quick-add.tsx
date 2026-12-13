"use client";

import { CalendarDays, Clock, CornerDownLeft, Flag, Folder, Hash, SlidersHorizontal } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useCategories, useCreateTask, useTagMutations, useTags } from "@/hooks/queries";
import { ApiError } from "@/lib/api";
import { quickParse } from "@/lib/domain/quick-parse";
import { PRIORITY_META } from "@/lib/domain/tasks";
import { dueLabel } from "@/lib/format";
import type { TaskCreateInput } from "@/lib/validation";
import { useUI } from "@/components/app/ui-state";
import { Dialog } from "@/components/ui/overlay";
import { Button, COLOR_SWATCHES, cn, Kbd } from "@/components/ui/primitives";

/**
 * One-line task creation with natural-language hints:
 * "Enviar relatório sexta 14h !alta #cliente @trabalho"
 */
export function useQuickCreate() {
  const create = useCreateTask();
  const { data: tags = [] } = useTags();
  const { data: categories = [] } = useCategories();
  const tagMut = useTagMutations();

  const submit = async (text: string, defaults: Partial<TaskCreateInput> = {}) => {
    const parsed = quickParse(text);
    if (!parsed.title) {
      toast.error("Informe um título para a tarefa");
      return false;
    }
    const tagIds: string[] = [...(defaults.tagIds ?? [])];
    let palette = tags.length;
    for (const name of parsed.tagNames) {
      const found = tags.find((t) => t.name.toLowerCase() === name.toLowerCase());
      if (found) tagIds.push(found.id);
      else {
        try {
          const t = await tagMut.create.mutateAsync({ name, color: COLOR_SWATCHES[palette++ % COLOR_SWATCHES.length] });
          tagIds.push(t.id);
        } catch {
          /* tag creation failing should not block the task */
        }
      }
    }
    const category = parsed.categoryName ? categories.find((c) => c.name.toLowerCase() === parsed.categoryName!.toLowerCase()) : undefined;
    if (parsed.categoryName && !category) toast.info(`Categoria "${parsed.categoryName}" não encontrada`);

    try {
      await create.mutateAsync({
        ...defaults,
        title: parsed.title,
        dueDate: parsed.dueDate ?? defaults.dueDate ?? null,
        dueTime: parsed.dueTime ?? defaults.dueTime ?? null,
        priority: parsed.priority ?? defaults.priority ?? "medium",
        categoryId: category?.id ?? defaults.categoryId ?? null,
        tagIds: [...new Set(tagIds)],
      });
      return true;
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Não foi possível criar a tarefa");
      return false;
    }
  };
  return { submit, pending: create.isPending };
}

function ParsePreview({ text }: { text: string }) {
  const p = useMemo(() => quickParse(text), [text]);
  const chips: { icon: React.ReactNode; label: string; color?: string }[] = [];
  if (p.dueDate) chips.push({ icon: <CalendarDays className="size-3" />, label: dueLabel(p.dueDate) });
  if (p.dueTime) chips.push({ icon: <Clock className="size-3" />, label: p.dueTime });
  if (p.priority) chips.push({ icon: <Flag className="size-3" />, label: PRIORITY_META[p.priority].label, color: PRIORITY_META[p.priority].color });
  for (const t of p.tagNames) chips.push({ icon: <Hash className="size-3" />, label: t });
  if (p.categoryName) chips.push({ icon: <Folder className="size-3" />, label: p.categoryName });
  if (chips.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {chips.map((c, i) => (
        <span key={i} className="inline-flex h-6 items-center gap-1 rounded-md bg-primary-soft px-2 text-[12px] text-primary" style={c.color ? { color: c.color } : undefined}>
          {c.icon}
          {c.label}
        </span>
      ))}
    </div>
  );
}

/** Inline quick-add bar used at the top of task lists. */
export function InlineQuickAdd({ defaults, placeholder = "Adicionar tarefa…" }: { defaults?: Partial<TaskCreateInput>; placeholder?: string }) {
  const [text, setText] = useState("");
  const { submit, pending } = useQuickCreate();
  const { newTask } = useUI();
  const ref = useRef<HTMLInputElement>(null);

  return (
    <form
      className="rounded-xl border border-border bg-surface px-3 py-2 transition-colors focus-within:border-primary/60"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!text.trim() || pending) return;
        if (await submit(text, defaults)) {
          setText("");
          ref.current?.focus();
        }
      }}
    >
      <div className="flex items-center gap-2">
        <span className="grid size-5 place-items-center rounded-full border-[1.5px] border-dashed border-border-strong text-fg-3">+</span>
        <input
          ref={ref}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={placeholder}
          maxLength={300}
          aria-label="Nova tarefa"
          className="h-8 min-w-0 flex-1 bg-transparent text-sm placeholder:text-fg-3 focus:outline-none focus-visible:shadow-none"
        />
        {text ? (
          <Button type="submit" size="sm" variant="primary" loading={pending} aria-label="Adicionar">
            <CornerDownLeft className="size-3.5" />
          </Button>
        ) : (
          <Button size="icon-sm" variant="ghost" onClick={() => newTask(defaults)} aria-label="Abrir formulário completo" title="Formulário completo">
            <SlidersHorizontal className="size-4" />
          </Button>
        )}
      </div>
      {text ? (
        <div className="mt-1.5 pl-7">
          <ParsePreview text={text} />
        </div>
      ) : null}
    </form>
  );
}

/** Global quick-add dialog (shortcut "N" / floating button on mobile). */
export function QuickAddDialog() {
  const { quickAddOpen, setQuickAddOpen, quickAddDefaults, newTask } = useUI();
  const [text, setText] = useState("");
  const { submit, pending } = useQuickCreate();

  const close = () => {
    setQuickAddOpen(false);
    setText("");
  };

  return (
    <Dialog open={quickAddOpen} onClose={close} hideHeader title="Criação rápida" className="sm:mt-[-20vh]">
      <form
        className="p-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!text.trim() || pending) return;
          if (await submit(text, quickAddDefaults)) {
            toast.success("Tarefa criada");
            close();
          }
        }}
      >
        <input
          data-autofocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ex.: Pagar boleto amanhã 10h !alta #contas"
          maxLength={300}
          aria-label="Nova tarefa"
          className="h-11 w-full bg-transparent text-[16px] placeholder:text-fg-3 focus:outline-none focus-visible:shadow-none"
        />
        <div className={cn("min-h-6", !text && "hidden")}>
          <ParsePreview text={text} />
        </div>
        <p className="mt-2 text-[12px] leading-relaxed text-fg-3">
          Use <span className="text-fg-2">hoje, amanhã, sexta, 25/12</span>, <span className="text-fg-2">14h</span>, <span className="text-fg-2">!urgente !alta !baixa</span>, <span className="text-fg-2">#tag</span> e <span className="text-fg-2">@categoria</span>.
        </p>
        <div className="mt-4 flex items-center justify-between gap-2 pb-safe">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              const p = quickParse(text);
              close();
              newTask({ ...quickAddDefaults, title: p.title, dueDate: p.dueDate, dueTime: p.dueTime, priority: p.priority });
            }}
          >
            <SlidersHorizontal className="size-3.5" /> Mais detalhes
          </Button>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1 text-[12px] text-fg-3 sm:flex">
              <Kbd>Enter</Kbd> criar
            </span>
            <Button type="submit" variant="primary" loading={pending} disabled={!text.trim()}>
              Criar
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
