"use client";

import { Plus, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useTagMutations, useTags } from "@/hooks/queries";
import { ApiError } from "@/lib/api";
import type { RecurrenceRule } from "@/db/schema";
import { COLOR_SWATCHES, cn, Input, Select } from "@/components/ui/primitives";

/* ---------- Tags ---------- */

export function TagPicker({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const { data: tags = [] } = useTags();
  const { create } = useTagMutations();
  const [name, setName] = useState("");

  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);

  const add = async () => {
    const clean = name.trim().replace(/^#/, "");
    if (!clean) return;
    const existing = tags.find((t) => t.name.toLowerCase() === clean.toLowerCase());
    if (existing) {
      if (!value.includes(existing.id)) onChange([...value, existing.id]);
      setName("");
      return;
    }
    try {
      const tag = await create.mutateAsync({ name: clean, color: COLOR_SWATCHES[tags.length % COLOR_SWATCHES.length] });
      onChange([...value, tag.id]);
      setName("");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Não foi possível criar a tag");
    }
  };

  return (
    <div className="flex flex-col gap-2">
      {tags.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((t) => {
            const on = value.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(t.id)}
                className={cn(
                  "inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[12px] transition-colors",
                  on ? "border-transparent" : "border-border text-fg-2 hover:border-border-strong",
                )}
                style={on ? { background: `color-mix(in srgb, ${t.color} 18%, transparent)`, color: t.color } : undefined}
              >
                #{t.name}
                {on ? <X className="size-3" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
      <div className="flex gap-2">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder="Nova tag…"
          className="h-9"
          maxLength={30}
        />
        <button type="button" onClick={add} disabled={!name.trim() || create.isPending} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg px-3 text-[13px] text-fg-2 hover:bg-surface-2 disabled:opacity-40">
          <Plus className="size-4" /> Adicionar
        </button>
      </div>
    </div>
  );
}

/* ---------- Recurrence ---------- */

const WEEKDAY_LETTERS = ["D", "S", "T", "Q", "Q", "S", "S"];
const WEEKDAY_NAMES = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export function RecurrenceEditor({ value, onChange, dueDate }: { value: RecurrenceRule | null; onChange: (r: RecurrenceRule | null) => void; dueDate: string | null }) {
  const freq = value?.freq ?? "none";
  const set = (patch: Partial<RecurrenceRule>) => onChange({ ...(value ?? { freq: "daily", interval: 1 }), ...patch } as RecurrenceRule);
  const showWeekdays = value && (value.freq === "weekly" || (value.freq === "custom" && value.unit === "week"));

  return (
    <div className="flex flex-col gap-3">
      <Select
        value={freq}
        onChange={(e) => {
          const f = e.target.value;
          if (f === "none") return onChange(null);
          const weekday = dueDate ? new Date(`${dueDate}T12:00:00`).getDay() : new Date().getDay();
          onChange({
            freq: f as RecurrenceRule["freq"],
            interval: 1,
            unit: f === "custom" ? "day" : undefined,
            weekdays: f === "weekly" ? [weekday] : undefined,
            until: value?.until ?? null,
          });
        }}
        aria-label="Repetição"
      >
        <option value="none">Não repete</option>
        <option value="daily">Diariamente</option>
        <option value="weekly">Semanalmente</option>
        <option value="monthly">Mensalmente</option>
        <option value="custom">Personalizado…</option>
      </Select>

      {value?.freq === "custom" ? (
        <div className="flex items-center gap-2 text-sm text-fg-2">
          <span>A cada</span>
          <Input
            type="number"
            min={1}
            max={365}
            value={value.interval}
            onChange={(e) => set({ interval: Math.max(1, Math.min(365, Number(e.target.value) || 1)) })}
            className="h-9 w-20"
            aria-label="Intervalo"
          />
          <Select value={value.unit ?? "day"} onChange={(e) => set({ unit: e.target.value as RecurrenceRule["unit"] })} className="h-9 w-32" aria-label="Unidade">
            <option value="day">dia(s)</option>
            <option value="week">semana(s)</option>
            <option value="month">mês(es)</option>
          </Select>
        </div>
      ) : null}

      {showWeekdays ? (
        <div className="flex gap-1.5" role="group" aria-label="Dias da semana">
          {WEEKDAY_LETTERS.map((l, i) => {
            const on = value.weekdays?.includes(i);
            return (
              <button
                key={i}
                type="button"
                aria-pressed={on}
                aria-label={WEEKDAY_NAMES[i]}
                title={WEEKDAY_NAMES[i]}
                onClick={() => {
                  const cur = value.weekdays ?? [];
                  const next = on ? cur.filter((d) => d !== i) : [...cur, i];
                  set({ weekdays: next.sort() });
                }}
                className={cn("size-8 rounded-full text-[12px] font-medium transition-colors", on ? "bg-primary text-white" : "bg-surface-2 text-fg-2 hover:bg-surface-3")}
              >
                {l}
              </button>
            );
          })}
        </div>
      ) : null}

      {value ? (
        <label className="flex items-center gap-2 text-sm text-fg-2">
          <span className="shrink-0">Termina em</span>
          <Input type="date" value={value.until ?? ""} onChange={(e) => set({ until: e.target.value || null })} className="h-9" aria-label="Data final da recorrência" />
        </label>
      ) : null}
      {value && !dueDate ? <p className="text-xs text-warning">Defina uma data de vencimento para a repetição funcionar.</p> : null}
    </div>
  );
}
