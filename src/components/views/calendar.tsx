"use client";

import { addDays, addMonths, addWeeks, endOfMonth, endOfWeek, format, isSameMonth, startOfMonth, startOfWeek } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { useMe } from "@/hooks/queries";
import { parseISODate, toISODate } from "@/lib/domain/dates";
import { compareTasks, isDone, isOverdue, PRIORITY_META, priorityCardStyle } from "@/lib/domain/tasks";
import { capitalize, dayHeading } from "@/lib/format";
import type { TaskDTO } from "@/lib/types";
import { PageHeader } from "@/components/app/shell";
import { useUI } from "@/components/app/ui-state";
import { useTaskData } from "@/components/tasks/task-list";
import { TaskRow } from "@/components/tasks/task-row";
import { Button, cn, EmptyState, Segmented, Skeleton } from "@/components/ui/primitives";

type Mode = "month" | "week" | "day";

export function CalendarView() {
  const { tasks, fallback } = useTaskData();
  const { data: me } = useMe();
  const weekStartsOn = (me?.settings.weekStartsOn ?? 1) as 0 | 1;
  const [mode, setMode] = useState<Mode>("month");
  const [cursor, setCursor] = useState(() => new Date());
  const [selected, setSelected] = useState(() => toISODate(new Date()));
  const [showDone, setShowDone] = useState(true);

  const byDate = useMemo(() => {
    const map = new Map<string, TaskDTO[]>();
    for (const t of tasks) {
      if (!t.dueDate || (!showDone && isDone(t))) continue;
      map.set(t.dueDate, [...(map.get(t.dueDate) ?? []), t]);
    }
    for (const list of map.values()) list.sort(compareTasks("due"));
    return map;
  }, [tasks, showDone]);

  const move = (dir: -1 | 1) => {
    const next = mode === "month" ? addMonths(cursor, dir) : mode === "week" ? addWeeks(cursor, dir) : addDays(cursor, dir);
    setCursor(next);
    if (mode === "day") setSelected(toISODate(next));
  };
  const goToday = () => {
    setCursor(new Date());
    setSelected(toISODate(new Date()));
  };
  const openDay = (iso: string) => {
    setSelected(iso);
    setCursor(parseISODate(iso));
  };

  const title =
    mode === "month"
      ? capitalize(format(cursor, "MMMM yyyy", { locale: ptBR }))
      : mode === "week"
        ? `${format(startOfWeek(cursor, { weekStartsOn }), "d MMM", { locale: ptBR })} – ${format(endOfWeek(cursor, { weekStartsOn }), "d MMM yyyy", { locale: ptBR })}`
        : capitalize(format(cursor, "EEEE, d 'de' MMMM", { locale: ptBR }));

  return (
    <div className="animate-fade-in">
      <PageHeader title="Calendário" />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" onClick={() => move(-1)} aria-label="Anterior">
            <ChevronLeft className="size-4" />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => move(1)} aria-label="Próximo">
            <ChevronRight className="size-4" />
          </Button>
          <h2 className="ml-1 text-[15px] font-semibold sm:text-base">{title}</h2>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={goToday}>
            Hoje
          </Button>
          <Segmented value={mode} onChange={setMode} options={[{ value: "month", label: "Mês" }, { value: "week", label: "Semana" }, { value: "day", label: "Dia" }]} />
        </div>
      </div>
      <label className="mb-3 flex w-fit cursor-pointer items-center gap-2 text-[13px] text-fg-2">
        <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} className="size-4 accent-[var(--primary)]" />
        Mostrar concluídas
      </label>

      {fallback ? (
        <Skeleton className="h-[480px]" />
      ) : mode === "month" ? (
        <MonthGrid cursor={cursor} weekStartsOn={weekStartsOn} byDate={byDate} selected={selected} onSelect={openDay} onOpenDay={(iso) => { openDay(iso); setMode("day"); }} />
      ) : mode === "week" ? (
        <WeekGrid cursor={cursor} weekStartsOn={weekStartsOn} byDate={byDate} onOpenDay={(iso) => { openDay(iso); setMode("day"); }} />
      ) : (
        <DayPanel iso={toISODate(cursor)} tasks={byDate.get(toISODate(cursor)) ?? []} />
      )}

      {mode === "month" && !fallback ? (
        <div className="mt-5 md:hidden">
          <DayPanel iso={selected} tasks={byDate.get(selected) ?? []} compact />
        </div>
      ) : null}
    </div>
  );
}

function weekdayHeaders(weekStartsOn: 0 | 1) {
  const start = startOfWeek(new Date(), { weekStartsOn });
  return Array.from({ length: 7 }, (_, i) => format(addDays(start, i), "EEEEEE", { locale: ptBR }));
}

function MonthGrid({
  cursor,
  weekStartsOn,
  byDate,
  selected,
  onSelect,
  onOpenDay,
}: {
  cursor: Date;
  weekStartsOn: 0 | 1;
  byDate: Map<string, TaskDTO[]>;
  selected: string;
  onSelect: (iso: string) => void;
  onOpenDay: (iso: string) => void;
}) {
  const { openTask } = useUI();
  const today = toISODate(new Date());
  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursor), { weekStartsOn });
    const end = endOfWeek(endOfMonth(cursor), { weekStartsOn });
    const out: Date[] = [];
    for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
    return out;
  }, [cursor, weekStartsOn]);

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-surface">
      <div className="grid grid-cols-7 border-b border-border">
        {weekdayHeaders(weekStartsOn).map((w, i) => (
          <div key={i} className="py-2 text-center text-[11px] font-medium tracking-wide text-fg-3 uppercase">
            {w}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d) => {
          const iso = toISODate(d);
          const list = byDate.get(iso) ?? [];
          const inMonth = isSameMonth(d, cursor);
          const isToday = iso === today;
          const hasOverdue = list.some((t) => isOverdue(t));
          return (
            <div
              key={iso}
              onClick={() => onSelect(iso)}
              onDoubleClick={() => onOpenDay(iso)}
              className={cn(
                "group relative min-h-14 cursor-pointer border-r border-b border-border p-1 transition-colors [&:nth-child(7n)]:border-r-0 md:min-h-28 md:p-1.5",
                !inMonth && "bg-bg/40",
                selected === iso && "bg-primary-soft/50 md:bg-transparent",
                "hover:bg-surface-2/50",
              )}
            >
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenDay(iso);
                  }}
                  className={cn(
                    "mx-auto grid size-7 place-items-center rounded-full text-[12.5px] md:mx-0",
                    isToday ? "bg-primary font-semibold text-white" : inMonth ? "text-fg" : "text-fg-3",
                  )}
                  aria-label={`Ver ${dayHeading(iso)}`}
                >
                  {d.getDate()}
                </button>
                <QuickAddDay iso={iso} className="hidden opacity-0 group-hover:opacity-100 md:grid" />
              </div>
              {/* Desktop: chips */}
              <div className="mt-1 hidden flex-col gap-0.5 md:flex">
                {list.slice(0, 3).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openTask(t.id);
                    }}
                    className={cn("flex items-center gap-1.5 truncate rounded-md border px-1.5 py-0.5 text-left text-[11.5px] hover:brightness-110", isDone(t) && "text-fg-3 line-through")}
                    style={priorityCardStyle(t.priority, isDone(t))}
                    title={t.title}
                  >
                    {isOverdue(t) ? <span className="size-1.5 shrink-0 rounded-full bg-danger" aria-label="Atrasada" /> : null}
                    {t.dueTime ? <span className="shrink-0 text-fg-3">{t.dueTime}</span> : null}
                    <span className="truncate">{t.title}</span>
                  </button>
                ))}
                {list.length > 3 ? (
                  <button type="button" onClick={(e) => { e.stopPropagation(); onOpenDay(iso); }} className="px-1.5 text-left text-[11px] text-fg-3 hover:text-fg">
                    +{list.length - 3} mais
                  </button>
                ) : null}
              </div>
              {/* Mobile: dots */}
              {list.length > 0 ? (
                <div className="mt-0.5 flex justify-center gap-0.5 md:hidden">
                  {list.slice(0, 3).map((t) => (
                    <span key={t.id} className={cn("size-1.5 rounded-full", isDone(t) && "opacity-40")} style={{ background: hasOverdue && isOverdue(t) ? "var(--danger)" : PRIORITY_META[t.priority].color }} />
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function QuickAddDay({ iso, className }: { iso: string; className?: string }) {
  const { openQuickAdd } = useUI();
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        openQuickAdd({ dueDate: iso });
      }}
      className={cn("size-6 place-items-center rounded-md text-fg-3 transition-opacity hover:bg-surface-3 hover:text-fg", className)}
      aria-label="Adicionar tarefa neste dia"
    >
      <Plus className="size-3.5" />
    </button>
  );
}

function WeekGrid({ cursor, weekStartsOn, byDate, onOpenDay }: { cursor: Date; weekStartsOn: 0 | 1; byDate: Map<string, TaskDTO[]>; onOpenDay: (iso: string) => void }) {
  const { openTask } = useUI();
  const today = toISODate(new Date());
  const start = startOfWeek(cursor, { weekStartsOn });
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));

  return (
    <div className="grid gap-2 md:grid-cols-7">
      {days.map((d) => {
        const iso = toISODate(d);
        const list = byDate.get(iso) ?? [];
        return (
          <section key={iso} className={cn("group flex flex-col rounded-2xl border border-border bg-surface p-2 md:min-h-72", iso === today && "border-primary/50")}>
            <header className="flex items-center gap-2 px-1 pb-2">
              <button type="button" onClick={() => onOpenDay(iso)} className="flex items-baseline gap-1.5 hover:text-primary" aria-label={`Ver ${dayHeading(iso)}`}>
                <span className="text-[11px] font-medium tracking-wide text-fg-3 uppercase">{format(d, "EEE", { locale: ptBR })}</span>
                <span className={cn("text-[15px] font-semibold", iso === today && "text-primary")}>{d.getDate()}</span>
              </button>
              <span className="text-[11px] text-fg-3 md:hidden">{list.length ? `${list.length} tarefa(s)` : ""}</span>
              <QuickAddDay iso={iso} className="ml-auto grid md:opacity-0 md:group-hover:opacity-100" />
            </header>
            <div className="flex flex-col gap-1">
              {list.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => openTask(t.id)}
                  className={cn("rounded-lg border px-2 py-1.5 text-left text-[12px] leading-snug hover:brightness-110", isDone(t) && "text-fg-3 line-through", isOverdue(t) && "border-l-[3px] !border-l-danger")}
                  style={priorityCardStyle(t.priority, isDone(t))}
                >
                  {t.dueTime ? <span className="block text-[10.5px] text-fg-3">{t.dueTime}</span> : null}
                  {t.title}
                </button>
              ))}
              {list.length === 0 ? <p className="hidden px-1 text-[11px] text-fg-3 md:block">—</p> : null}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function DayPanel({ iso, tasks, compact }: { iso: string; tasks: TaskDTO[]; compact?: boolean }) {
  const { openQuickAdd } = useUI();
  const timed = tasks.filter((t) => t.dueTime);
  const allDay = tasks.filter((t) => !t.dueTime);
  return (
    <section className="rounded-2xl border border-border bg-surface p-2">
      <header className="flex items-center gap-2 px-3 pt-2 pb-2">
        <h3 className="text-[14px] font-semibold">{dayHeading(iso)}</h3>
        <Button variant="ghost" size="sm" className="ml-auto" onClick={() => openQuickAdd({ dueDate: iso })}>
          <Plus className="size-3.5" /> Adicionar
        </Button>
      </header>
      {tasks.length === 0 ? (
        compact ? (
          <p className="px-3 pb-3 text-sm text-fg-3">Nenhuma tarefa neste dia.</p>
        ) : (
          <EmptyState icon={<CalendarDays className="size-5" />} title="Dia livre" description="Nenhuma tarefa com vencimento nesta data." />
        )
      ) : (
        <>
          {allDay.length > 0 ? (
            <>
              <p className="px-3 pt-1 text-[11px] font-medium tracking-wide text-fg-3 uppercase">Dia inteiro</p>
              {allDay.map((t) => (
                <TaskRow key={t.id} task={t} showDate={false} />
              ))}
            </>
          ) : null}
          {timed.length > 0 ? (
            <>
              <p className="px-3 pt-3 text-[11px] font-medium tracking-wide text-fg-3 uppercase">Com horário</p>
              <div className="relative ml-3 border-l border-border pl-2">
                {timed.map((t) => (
                  <div key={t.id} className="relative">
                    <span className="absolute top-3.5 -left-[13px] size-2.5 rounded-full border-2 border-surface" style={{ background: PRIORITY_META[t.priority].color }} />
                    <TaskRow task={t} showDate={false} />
                  </div>
                ))}
              </div>
            </>
          ) : null}
        </>
      )}
    </section>
  );
}
