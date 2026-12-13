"use client";

import { ArrowRight, CalendarClock, CheckCircle2, CircleDashed, FolderKanban, Sparkles, Star, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useMe, useProjects } from "@/hooks/queries";
import { toISODate } from "@/lib/domain/dates";
import { compareTasks, isDone, isOverdue, pickFocus } from "@/lib/domain/tasks";
import { greeting, longDate, plural } from "@/lib/format";
import { PageHeader } from "@/components/app/shell";
import { useUI } from "@/components/app/ui-state";
import { InlineQuickAdd } from "@/components/tasks/quick-add";
import { TaskRow } from "@/components/tasks/task-row";
import { useTaskData } from "@/components/tasks/task-list";
import { Button, Card, cn, Dot, EmptyState, ProgressBar, ProgressRing, Skeleton } from "@/components/ui/primitives";

export function Dashboard() {
  const { data: me } = useMe();
  const { tasks, fallback } = useTaskData();
  const { data: projects = [] } = useProjects();
  const { openQuickAdd } = useUI();

  const now = new Date();
  const today = toISODate(now);
  const name = (me?.settings.displayName || me?.user.name || "").split(" ")[0];

  const s = (() => {
    const dueToday = tasks.filter((t) => t.dueDate === today);
    const doneToday = tasks.filter((t) => t.completedAt && toISODate(new Date(t.completedAt)) === today);
    const open = tasks.filter((t) => !isDone(t));
    const overdue = open.filter((t) => isOverdue(t));
    const todayOpen = dueToday.filter((t) => !isDone(t));
    // Daily progress: tasks due today + any other task completed today.
    const plannedIds = new Set([...dueToday.map((t) => t.id), ...doneToday.map((t) => t.id)]);
    const plannedDone = [...plannedIds].filter((id) => tasks.find((t) => t.id === id)?.status === "completed").length;
    const upcoming = open.filter((t) => t.dueDate && t.dueDate > today).sort(compareTasks("due")).slice(0, 5);
    return { dueToday, doneToday, open, overdue, todayOpen, planned: plannedIds.size, plannedDone, upcoming };
  })();

  const focus = pickFocus(tasks, 5, now);
  const activeProjects = projects.filter((p) => p.status === "active");

  const progress = s.planned ? s.plannedDone / s.planned : 0;

  return (
    <div className="animate-fade-in">
      <PageHeader
        title={me ? `${greeting(now)}${name ? `, ${name}` : ""}` : <Skeleton className="h-8 w-56" />}
        subtitle={longDate(now)}
      />

      {fallback ?? (
        <>
          {/* Summary */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3 lg:grid-cols-4">
            <Card className="col-span-3 flex items-center gap-4 lg:col-span-1">
              <ProgressRing value={progress} size={68}>
                <span className="text-[15px] font-semibold">{Math.round(progress * 100)}%</span>
              </ProgressRing>
              <div>
                <p className="text-[12px] text-fg-2">Progresso de hoje</p>
                <p className="mt-0.5 text-sm">
                  {s.planned === 0 ? "Nada planejado para hoje" : `${s.plannedDone} de ${s.planned} concluídas`}
                </p>
              </div>
            </Card>
            <Stat href="/today" icon={<CircleDashed className="size-4" />} label="Pendentes hoje" value={s.todayOpen.length} tone="primary" />
            <Stat href="/completed" icon={<CheckCircle2 className="size-4" />} label="Concluídas hoje" value={s.doneToday.length} tone="accent" />
            <Stat href="/overdue" icon={<TriangleAlert className="size-4" />} label="Atrasadas" value={s.overdue.length} tone={s.overdue.length ? "danger" : "muted"} />
          </div>

          <div className="mt-4">
            <InlineQuickAdd defaults={{ dueDate: today }} placeholder="Adicionar tarefa para hoje… (ex.: Ligar para o banco 15h !alta)" />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
            <div className="flex flex-col gap-6">
              {/* Focus */}
              <Card className="p-2 sm:p-2">
                <div className="flex items-center gap-2 px-3 pt-2 pb-1">
                  <Sparkles className="size-4 text-warning" />
                  <h2 className="text-[15px] font-semibold">Foco de hoje</h2>
                  <span className="ml-auto text-[12px] text-fg-3">{focus.pinned.length + focus.suggested.length || ""}</span>
                </div>
                {focus.pinned.length + focus.suggested.length === 0 ? (
                  <EmptyState
                    icon={<Star className="size-5" />}
                    title="Nada urgente por aqui"
                    description="Marque tarefas com a estrela para colocá-las no foco. Tarefas urgentes, atrasadas ou de hoje aparecem automaticamente."
                    action={
                      <Button variant="primary" size="sm" onClick={() => openQuickAdd({ isFocus: true, dueDate: today })}>
                        Adicionar tarefa ao foco
                      </Button>
                    }
                  />
                ) : (
                  <div className="flex flex-col">
                    {focus.pinned.map((t) => (
                      <TaskRow key={t.id} task={t} />
                    ))}
                    {focus.suggested.length > 0 && focus.pinned.length > 0 ? (
                      <p className="px-3 pt-3 pb-1 text-[11px] font-medium tracking-wide text-fg-3 uppercase">Sugeridas</p>
                    ) : null}
                    {focus.suggested.map((t) => (
                      <TaskRow key={t.id} task={t} />
                    ))}
                  </div>
                )}
              </Card>

              {/* Today list */}
              <Card className="p-2 sm:p-2">
                <SectionHead title="Para hoje" href="/today" count={s.todayOpen.length} />
                {s.todayOpen.length === 0 ? (
                  <p className="px-3 pb-3 text-sm text-fg-2">{s.dueToday.length ? "Tudo feito por hoje. 🎉" : "Nenhuma tarefa com vencimento hoje."}</p>
                ) : (
                  [...s.todayOpen].sort(compareTasks("due")).slice(0, 8).map((t) => <TaskRow key={t.id} task={t} showDate={false} />)
                )}
              </Card>
            </div>

            <div className="flex flex-col gap-6">
              {/* Upcoming */}
              <Card className="p-2 sm:p-2">
                <SectionHead title="Próximas atividades" href="/upcoming" icon={<CalendarClock className="size-4 text-fg-2" />} />
                {s.upcoming.length === 0 ? (
                  <p className="px-3 pb-3 text-sm text-fg-2">Nenhuma atividade futura agendada.</p>
                ) : (
                  s.upcoming.map((t) => <TaskRow key={t.id} task={t} compact />)
                )}
              </Card>

              {/* Projects */}
              <Card>
                <div className="mb-3 flex items-center gap-2">
                  <FolderKanban className="size-4 text-fg-2" />
                  <h2 className="text-[15px] font-semibold">Projetos ativos</h2>
                  <Link href="/projects" className="ml-auto text-[12px] text-fg-3 hover:text-fg">
                    Ver todos
                  </Link>
                </div>
                {activeProjects.length === 0 ? (
                  <p className="text-sm text-fg-2">
                    Nenhum projeto ativo.{" "}
                    <Link href="/projects" className="text-primary hover:underline">
                      Criar projeto
                    </Link>
                  </p>
                ) : (
                  <div className="flex flex-col gap-3.5">
                    {activeProjects.slice(0, 5).map((p) => {
                      const pt = tasks.filter((t) => t.projectId === p.id);
                      const done = pt.filter(isDone).length;
                      return (
                        <Link key={p.id} href={`/projects/${p.id}`} className="group block">
                          <div className="mb-1.5 flex items-center gap-2 text-sm">
                            <Dot color={p.color} className="rounded-sm" />
                            <span className="truncate group-hover:text-primary">{p.name}</span>
                            <span className="ml-auto text-[12px] text-fg-3">{pt.length ? `${done}/${pt.length}` : "sem tarefas"}</span>
                          </div>
                          <ProgressBar value={pt.length ? done / pt.length : 0} color={p.color} />
                        </Link>
                      );
                    })}
                  </div>
                )}
              </Card>

              <p className="px-1 text-[12px] text-fg-3">
                {plural(s.open.length, "tarefa aberta", "tarefas abertas")} no total.{" "}
                <Link href="/tasks" className="hover:text-fg">
                  Ver todas →
                </Link>
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function SectionHead({ title, href, count, icon }: { title: string; href: string; count?: number; icon?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 px-3 pt-2 pb-1">
      {icon}
      <h2 className="text-[15px] font-semibold">{title}</h2>
      {count ? <span className="text-[12px] text-fg-3">{count}</span> : null}
      <Link href={href} className="ml-auto inline-flex items-center gap-1 text-[12px] text-fg-3 hover:text-fg">
        Ver <ArrowRight className="size-3" />
      </Link>
    </div>
  );
}

function Stat({ href, icon, label, value, tone }: { href: string; icon: React.ReactNode; label: string; value: number; tone: "primary" | "accent" | "danger" | "muted" }) {
  const toneCls = { primary: "text-primary bg-primary-soft", accent: "text-accent bg-accent-soft", danger: "text-danger bg-danger-soft", muted: "text-fg-3 bg-surface-2" }[tone];
  return (
    <Link href={href} className="group rounded-2xl border border-border bg-surface p-3 transition-colors hover:border-border-strong sm:p-4">
      <span className={cn("grid size-8 place-items-center rounded-lg", toneCls)}>{icon}</span>
      <p className="mt-3 text-[26px] leading-none font-semibold tabular-nums">{value}</p>
      <p className="mt-1.5 text-[12px] text-fg-2">{label}</p>
    </Link>
  );
}

