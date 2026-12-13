"use client";

import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { BellPlus, BellRing, X } from "lucide-react";
import { useState } from "react";
import { useAlertMutations } from "@/hooks/queries";
import { ALERT_PRESETS, alertMoment, DEFAULT_DUE_TIME, offsetLabel } from "@/lib/domain/alerts";
import { addDaysISO, toISODate } from "@/lib/domain/dates";
import type { TaskAlertDTO, TaskDTO } from "@/lib/types";
import { Button, cn, Field, Input, Segmented, Select } from "@/components/ui/primitives";

type Mode = "before" | "at";
const UNITS = { min: 1, h: 60, d: 1440 } as const;

/** Fora do componente: comparar com "agora" não faz parte da renderização. */
function isPast(at: Date) {
  return at.getTime() <= Date.now();
}

function whenLabel(at: Date | null) {
  if (!at) return "a tarefa está sem vencimento";
  const sameYear = at.getFullYear() === new Date().getFullYear();
  return format(at, sameYear ? "EEE, d 'de' MMM 'às' HH:mm" : "d MMM yyyy 'às' HH:mm", { locale: ptBR });
}

/** Alertas de uma tarefa: lista, exclusão e criação (antes do prazo ou em data/hora fixas). */
export function TaskAlerts({ task }: { task: TaskDTO }) {
  const { add, remove } = useAlertMutations(task.id);
  const [open, setOpen] = useState(false);

  return (
    <div className="flex flex-col gap-1.5">
      {task.alerts.map((a) => (
        <AlertRow key={a.id} task={task} alert={a} onRemove={() => remove.mutate(a.id)} />
      ))}
      {open ? (
        <AlertForm
          task={task}
          saving={add.isPending}
          onCancel={() => setOpen(false)}
          onSave={(input) => add.mutate(input, { onSuccess: () => setOpen(false) })}
        />
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          disabled={task.alerts.length >= 10}
          className="flex min-h-9 items-center gap-2 rounded-lg px-1 text-left text-sm text-fg-3 hover:text-fg disabled:opacity-50"
        >
          <BellPlus className="size-4" />
          {task.alerts.length ? "Adicionar outro alerta" : "Adicionar alerta"}
        </button>
      )}
    </div>
  );
}

function AlertRow({ task, alert, onRemove }: { task: TaskDTO; alert: TaskAlertDTO; onRemove: () => void }) {
  const at = alertMoment(task, alert);
  const past = at ? isPast(at) : false;
  return (
    <div className={cn("group flex items-start gap-2.5 rounded-lg px-1 py-1.5 hover:bg-surface-2/60", past && "opacity-60")}>
      <BellRing className="mt-0.5 size-4 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <p className="text-sm">
          {alert.offsetMinutes != null ? <span className="font-medium">{offsetLabel(alert.offsetMinutes)} · </span> : null}
          {whenLabel(at)}
          {past ? <span className="text-fg-3"> · já passou</span> : null}
        </p>
        {alert.message ? <p className="mt-0.5 text-[12px] break-words text-fg-2">{alert.message}</p> : null}
      </div>
      <button
        type="button"
        onClick={onRemove}
        className="p-1 text-fg-3 hover:text-danger sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
        aria-label="Excluir alerta"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}

function AlertForm({
  task,
  saving,
  onCancel,
  onSave,
}: {
  task: TaskDTO;
  saving: boolean;
  onCancel: () => void;
  onSave: (input: { offsetMinutes: number; message: string | null } | { date: string; time: string; message: string | null }) => void;
}) {
  const hasDue = !!task.dueDate;
  const [mode, setMode] = useState<Mode>(hasDue ? "before" : "at");
  const [preset, setPreset] = useState<string>("1440");
  const [customValue, setCustomValue] = useState("2");
  const [customUnit, setCustomUnit] = useState<keyof typeof UNITS>("h");
  // Padrão para data/hora: véspera do vencimento às 09:00, ou amanhã às 09:00.
  const [date, setDate] = useState(() => (task.dueDate ? addDaysISO(task.dueDate, -1) : addDaysISO(toISODate(new Date()), 1)));
  const [time, setTime] = useState(DEFAULT_DUE_TIME);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);

  const offsetMinutes = preset === "custom" ? Math.round(Number(customValue) * UNITS[customUnit]) : Number(preset);
  const draft: TaskAlertDTO =
    mode === "before" ? { id: "", offsetMinutes, date: null, time: null, message: null } : { id: "", offsetMinutes: null, date, time, message: null };
  const at = alertMoment(task, draft);
  const due = task.dueDate ? alertMoment(task, { id: "", offsetMinutes: 0, date: null, time: null, message: null }) : null;

  const submit = () => {
    if (mode === "before" && (!Number.isFinite(offsetMinutes) || offsetMinutes < 1)) return setError("Informe a antecedência.");
    if (mode === "before" && offsetMinutes > 60 * 24 * 60) return setError("A antecedência máxima é de 60 dias.");
    if (mode === "at" && (!date || !time)) return setError("Informe a data e o horário.");
    if (!at) return setError("Defina o vencimento da tarefa para usar um alerta antes do prazo.");
    if (isPast(at)) return setError("Esse horário já passou. Escolha um momento no futuro.");
    if (due && at.getTime() > due.getTime()) return setError("O alerta precisa ser antes do prazo da tarefa.");
    setError(null);
    const msg = message.trim() || null;
    onSave(mode === "before" ? { offsetMinutes, message: msg } : { date, time, message: msg });
  };

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface-2/40 p-3">
      <Segmented<Mode>
        value={mode}
        onChange={(m) => {
          setMode(m);
          setError(null);
        }}
        options={[
          { value: "before", label: "Antes do prazo" },
          { value: "at", label: "Data e hora" },
        ]}
      />

      {mode === "before" ? (
        hasDue ? (
          <div className="flex flex-wrap gap-2">
            <Select value={preset} onChange={(e) => setPreset(e.target.value)} aria-label="Antecedência" className="min-w-40 flex-1">
              {ALERT_PRESETS.map((m) => (
                <option key={m} value={m}>
                  {offsetLabel(m)}
                </option>
              ))}
              <option value="custom">Personalizado…</option>
            </Select>
            {preset === "custom" ? (
              <div className="flex gap-2">
                <Input type="number" min={1} inputMode="numeric" value={customValue} onChange={(e) => setCustomValue(e.target.value)} aria-label="Quantidade" className="w-20" />
                <Select value={customUnit} onChange={(e) => setCustomUnit(e.target.value as keyof typeof UNITS)} aria-label="Unidade">
                  <option value="min">minutos</option>
                  <option value="h">horas</option>
                  <option value="d">dias</option>
                </Select>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="text-[12px] text-fg-3">Defina o vencimento da tarefa para avisar com antecedência, ou escolha &quot;Data e hora&quot;.</p>
        )
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Field label="Dia">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Horário">
            <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
        </div>
      )}

      <Field label="Sobre o que avisar? (opcional)">
        <Input value={message} onChange={(e) => setMessage(e.target.value)} maxLength={200} placeholder="Ex.: separar os documentos antes da reunião" />
      </Field>

      {at && (mode === "at" || hasDue) ? (
        <p className="text-[12px] text-fg-2">
          Aviso em <span className="font-medium text-fg">{whenLabel(at)}</span>
          {!task.dueTime && mode === "before" ? ` (tarefa sem horário: conta a partir das ${DEFAULT_DUE_TIME})` : ""}
        </p>
      ) : null}
      {error ? <p className="text-[12px] text-danger">{error}</p> : null}

      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
        <Button size="sm" variant="primary" onClick={submit} loading={saving}>
          Salvar alerta
        </Button>
      </div>
    </div>
  );
}
