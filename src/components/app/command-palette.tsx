"use client";

import { ArrowRight, CheckCircle2, Circle, Plus, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useCategories, useProjects, useTasks } from "@/hooks/queries";
import { compareTasks, matchesQuery, PRIORITY_META } from "@/lib/domain/tasks";
import { dueLabel } from "@/lib/format";
import { Dialog } from "@/components/ui/overlay";
import { cn, Dot, Kbd } from "@/components/ui/primitives";
import { NAV_ITEMS } from "./nav";
import { useUI } from "./ui-state";

type Item = { id: string; group: string; label: string; hint?: string; icon: React.ReactNode; run: () => void };

export function CommandPalette() {
  const { searchOpen, setSearchOpen, openTask, openQuickAdd } = useUI();
  const router = useRouter();
  const { data: tasks = [] } = useTasks();
  const { data: projects = [] } = useProjects();
  const { data: categories = [] } = useCategories();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);

  const close = () => {
    setSearchOpen(false);
    setQ("");
    setActive(0);
  };

  const items = useMemo<Item[]>(() => {
    const needle = q.trim().toLowerCase();
    const out: Item[] = [];
    const matchingTasks = needle
      ? tasks.filter((t) => matchesQuery(t, needle)).sort((a, b) => Number(a.status === "completed") - Number(b.status === "completed") || compareTasks("due")(a, b))
      : [];
    for (const t of matchingTasks.slice(0, 30)) {
      const cat = categories.find((c) => c.id === t.categoryId);
      out.push({
        id: `task:${t.id}`,
        group: "Tarefas",
        label: t.title,
        hint: [t.dueDate ? dueLabel(t.dueDate) : null, cat?.name].filter(Boolean).join(" · "),
        icon: t.status === "completed" ? <CheckCircle2 className="size-4 text-accent" /> : <Circle className="size-4" style={{ color: PRIORITY_META[t.priority].color }} />,
        run: () => openTask(t.id),
      });
    }
    if (q.trim()) {
      out.push({ id: "create", group: "Ações", label: `Criar tarefa "${q.trim()}"`, icon: <Plus className="size-4" />, run: () => openQuickAdd({ title: q.trim() }) });
    } else {
      out.push({ id: "create", group: "Ações", label: "Nova tarefa", hint: "N", icon: <Plus className="size-4" />, run: () => openQuickAdd() });
    }
    for (const n of NAV_ITEMS) {
      if (!needle || n.label.toLowerCase().includes(needle)) {
        out.push({ id: `nav:${n.href}`, group: "Ir para", label: n.label, hint: n.shortcut ? `G ${n.shortcut.toUpperCase()}` : undefined, icon: <n.icon className="size-4" />, run: () => router.push(n.href) });
      }
    }
    for (const p of projects) {
      if (needle && p.name.toLowerCase().includes(needle)) {
        out.push({ id: `proj:${p.id}`, group: "Projetos", label: p.name, icon: <Dot color={p.color} className="rounded-sm" />, run: () => router.push(`/projects/${p.id}`) });
      }
    }
    return out;
  }, [q, tasks, projects, categories, openTask, openQuickAdd, router]);

  const run = (i: number) => {
    const item = items[i];
    if (!item) return;
    close();
    item.run();
  };

  let lastGroup = "";
  return (
    <Dialog open={searchOpen} onClose={close} hideHeader title="Buscar" className="sm:mt-[-15vh] sm:max-w-xl">
      <div className="flex items-center gap-3 border-b border-border px-4">
        <Search className="size-4 text-fg-3" />
        <input
          data-autofocus
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(items.length - 1, a + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === "Enter") {
              e.preventDefault();
              run(active);
            }
          }}
          placeholder="Buscar tarefas, páginas e projetos…"
          aria-label="Buscar"
          role="combobox"
          aria-expanded
          aria-controls="palette-results"
          className="h-13 flex-1 bg-transparent text-[15px] placeholder:text-fg-3 focus:outline-none focus-visible:shadow-none"
        />
        <span className="hidden sm:block">
          <Kbd>Esc</Kbd>
        </span>
      </div>
      <div id="palette-results" role="listbox" className="max-h-[60dvh] min-h-0 overflow-y-auto p-2 pb-safe">
        {q.trim() && !items.some((i) => i.group === "Tarefas") ? <p className="px-3 py-3 text-sm text-fg-3">Nenhuma tarefa encontrada para “{q.trim()}”.</p> : null}
        {items.map((item, i) => {
          const header = item.group !== lastGroup ? item.group : null;
          lastGroup = item.group;
          return (
            <div key={item.id}>
              {header ? <div className="px-3 pt-2 pb-1 text-[11px] font-medium tracking-wide text-fg-3 uppercase">{header}</div> : null}
              <button
                type="button"
                role="option"
                aria-selected={i === active}
                onMouseMove={() => setActive(i)}
                onClick={() => run(i)}
                className={cn("flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm sm:py-2", i === active ? "bg-surface-2" : "")}
              >
                <span className="grid size-5 place-items-center text-fg-2">{item.icon}</span>
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {item.hint ? <span className="shrink-0 text-[12px] text-fg-3">{item.hint}</span> : null}
                {i === active ? <ArrowRight className="size-3.5 shrink-0 text-fg-3" /> : null}
              </button>
            </div>
          );
        })}
      </div>
    </Dialog>
  );
}
