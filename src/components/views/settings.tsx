"use client";

import { BellRing, Check, Download, LogOut, Monitor, Moon, Pencil, Plus, Sun, Trash2, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useCategories, useCategoryMutations, useMe, useTagMutations, useTags, useUpdateSettings } from "@/hooks/queries";
import { ApiError } from "@/lib/api";
import type { SettingsDTO } from "@/lib/types";
import { categorySchema, fieldErrors, isValidTimezone, tagSchema } from "@/lib/validation";
import { PageHeader, signOut } from "@/components/app/shell";
import { applyTheme } from "@/components/app/theme";
import { PUSH_HINT, usePush } from "@/components/app/push";
import { useConfirm } from "@/components/ui/overlay";
import { Button, Card, cn, ColorPicker, COLOR_SWATCHES, Field, Input, Select, Skeleton } from "@/components/ui/primitives";

export function SettingsView() {
  const { data: me, isPending } = useMe();
  const update = useUpdateSettings();
  const save = (patch: Partial<SettingsDTO>, msg = "Preferência salva") => update.mutate(patch, { onSuccess: () => toast.success(msg) });

  return (
    <div className="animate-fade-in">
      <PageHeader title="Configurações" subtitle={me?.user.email} />
      {isPending || !me ? (
        <Skeleton className="h-96" />
      ) : (
        <div className="flex flex-col gap-6">
          <Card>
            <SectionTitle title="Perfil" />
            <DisplayName key={me.settings.displayName ?? me.user.name ?? ""} initial={me.settings.displayName ?? me.user.name ?? ""} onSave={(v) => save({ displayName: v || null }, "Nome atualizado")} />
          </Card>

          <Card>
            <SectionTitle title="Aparência" description="O tema escuro é o padrão. A escolha é salva na sua conta." />
            <div className="grid grid-cols-3 gap-2 sm:max-w-md">
              {(
                [
                  ["dark", "Escuro", Moon],
                  ["light", "Claro", Sun],
                  ["system", "Sistema", Monitor],
                ] as const
              ).map(([value, label, Icon]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={me.settings.theme === value}
                  onClick={() => {
                    applyTheme(value);
                    save({ theme: value }, "Tema atualizado");
                  }}
                  className={cn(
                    "flex flex-col items-center gap-2 rounded-xl border p-3 text-[13px] transition-colors",
                    me.settings.theme === value ? "border-primary bg-primary-soft text-fg" : "border-border text-fg-2 hover:border-border-strong",
                  )}
                >
                  <Icon className="size-5" />
                  {label}
                </button>
              ))}
            </div>
          </Card>

          <Card>
            <SectionTitle title="Data e hora" description="Usado para calcular “hoje”, atrasos e estatísticas." />
            <div className="grid gap-4 sm:grid-cols-2">
              <TimezoneField value={me.settings.timezone} onSave={(tz) => save({ timezone: tz }, "Fuso horário atualizado")} />
              <Field label="Semana começa em">
                <Select value={me.settings.weekStartsOn} onChange={(e) => save({ weekStartsOn: Number(e.target.value) })}>
                  <option value={1}>Segunda-feira</option>
                  <option value={0}>Domingo</option>
                </Select>
              </Field>
            </div>
          </Card>

          <Card>
            <SectionTitle title="Lembretes" description="Avisos antes do vencimento de tarefas com horário: dentro do app e, se ativado, como notificação no aparelho." />
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
              <label className="flex h-10 cursor-pointer items-center gap-3 text-sm">
                <input type="checkbox" checked={me.settings.remindersEnabled} onChange={(e) => save({ remindersEnabled: e.target.checked }, e.target.checked ? "Lembretes ativados" : "Lembretes desativados")} className="size-4 accent-[var(--primary)]" />
                Ativar lembretes e notificações
              </label>
              <Field label="Avisar com antecedência de" className="sm:w-56">
                <Select value={me.settings.reminderLeadMinutes} disabled={!me.settings.remindersEnabled} onChange={(e) => save({ reminderLeadMinutes: Number(e.target.value) })}>
                  {[5, 10, 15, 30, 60, 120, 240, 1440].map((m) => (
                    <option key={m} value={m}>
                      {m < 60 ? `${m} minutos` : m === 1440 ? "1 dia" : `${m / 60} hora(s)`}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            {me.settings.remindersEnabled ? <PushDeviceRow /> : null}
          </Card>

          <Card>
            <SectionTitle title="Categorias" description="Organize tarefas por área da vida. Excluir uma categoria não exclui as tarefas." />
            <CatalogManager kind="category" />
          </Card>

          <Card>
            <SectionTitle title="Tags" description="Rótulos livres. Dica: na criação rápida, digite #tag." />
            <CatalogManager kind="tag" />
          </Card>

          <Card>
            <SectionTitle title="Exportar dados" description="Baixe uma cópia completa das suas tarefas, projetos, categorias e tags." />
            <div className="flex flex-wrap gap-2">
              <a href="/api/export?format=json" download className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3.5 text-sm hover:bg-surface-2">
                <Download className="size-4" /> JSON (completo)
              </a>
              <a href="/api/export?format=csv" download className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3.5 text-sm hover:bg-surface-2">
                <Download className="size-4" /> CSV (planilha)
              </a>
            </div>
          </Card>

          <Card>
            <SectionTitle title="Conta" />
            <Button variant="outline" onClick={signOut}>
              <LogOut className="size-4" /> Sair da conta
            </Button>
          </Card>
        </div>
      )}
    </div>
  );
}

function SectionTitle({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-[15px] font-semibold">{title}</h2>
      {description ? <p className="mt-0.5 text-[13px] text-fg-2">{description}</p> : null}
    </div>
  );
}

function DisplayName({ initial, onSave }: { initial: string; onSave: (v: string) => void }) {
  const [value, setValue] = useState(initial);
  const dirty = value.trim() !== initial.trim();
  return (
    <form
      className="flex items-end gap-2 sm:max-w-md"
      onSubmit={(e) => {
        e.preventDefault();
        if (dirty) onSave(value.trim());
      }}
    >
      <Field label="Como quer ser chamado(a)" className="flex-1">
        <Input value={value} onChange={(e) => setValue(e.target.value)} maxLength={60} placeholder="Seu nome" />
      </Field>
      <Button type="submit" variant="primary" disabled={!dirty}>
        Salvar
      </Button>
    </form>
  );
}

function TimezoneField({ value, onSave }: { value: string; onSave: (tz: string) => void }) {
  const zones = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [value];
  const browser = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <Field label="Fuso horário" hint={browser !== value ? `Seu navegador está em ${browser}.` : undefined}>
      <Select value={value} onChange={(e) => isValidTimezone(e.target.value) && onSave(e.target.value)}>
        {(zones.includes(value) ? zones : [value, ...zones]).map((z) => (
          <option key={z} value={z}>
            {z.replace(/_/g, " ")}
          </option>
        ))}
      </Select>
    </Field>
  );
}

function CatalogManager({ kind }: { kind: "category" | "tag" }) {
  const catQ = useCategories();
  const tagQ = useTags();
  const catM = useCategoryMutations();
  const tagM = useTagMutations();
  const confirm = useConfirm();
  const items = (kind === "category" ? catQ.data : tagQ.data) ?? [];
  const m = kind === "category" ? catM : tagM;
  const schema = kind === "category" ? categorySchema : tagSchema;
  const noun = kind === "category" ? "categoria" : "tag";

  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", color: COLOR_SWATCHES[0] });
  const [error, setError] = useState("");

  const startNew = () => {
    setEditing("new");
    setForm({ name: "", color: COLOR_SWATCHES[items.length % COLOR_SWATCHES.length] });
    setError("");
  };

  const submit = async () => {
    const parsed = schema.safeParse(form);
    if (!parsed.success) return setError(Object.values(fieldErrors(parsed.error))[0]);
    try {
      if (editing === "new") await m.create.mutateAsync(parsed.data);
      else if (editing) await m.update.mutateAsync({ id: editing, patch: parsed.data });
      toast.success(editing === "new" ? `${noun === "tag" ? "Tag criada" : "Categoria criada"}` : "Alterações salvas");
      setEditing(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Não foi possível salvar");
    }
  };

  const editor = (
    <form
      className="flex flex-col gap-3 rounded-xl border border-border bg-surface-2/40 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="flex gap-2">
        <Input autoFocus value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder={`Nome da ${noun}`} maxLength={kind === "category" ? 40 : 30} invalid={!!error} className="h-9" />
        <Button type="submit" variant="primary" size="icon" aria-label="Salvar" loading={m.create.isPending || m.update.isPending}>
          <Check className="size-4" />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Cancelar" onClick={() => setEditing(null)}>
          <X className="size-4" />
        </Button>
      </div>
      {error ? <p className="text-xs text-danger">{error}</p> : null}
      <ColorPicker value={form.color} onChange={(c) => setForm((f) => ({ ...f, color: c }))} />
    </form>
  );

  return (
    <div className="flex flex-col gap-1">
      {items.length === 0 && editing !== "new" ? <p className="py-2 text-sm text-fg-3">Nenhuma {noun} criada.</p> : null}
      {items.map((it) =>
        editing === it.id ? (
          <div key={it.id}>{editor}</div>
        ) : (
          <div key={it.id} className="group flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-surface-2/60">
            <span className="size-3 rounded-full" style={{ background: it.color }} />
            <span className="flex-1 text-sm">{kind === "tag" ? `#${it.name}` : it.name}</span>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Editar ${it.name}`}
              onClick={() => {
                setEditing(it.id);
                setForm({ name: it.name, color: it.color });
                setError("");
              }}
            >
              <Pencil className="size-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Excluir ${it.name}`}
              className="hover:text-danger"
              onClick={async () => {
                const ok = await confirm({
                  title: `Excluir ${noun} “${it.name}”?`,
                  description: kind === "category" ? "As tarefas desta categoria ficarão sem categoria." : "A tag será removida de todas as tarefas.",
                  confirmLabel: "Excluir",
                  danger: true,
                });
                if (ok) m.remove.mutate(it.id);
              }}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        ),
      )}
      {editing === "new" ? (
        editor
      ) : (
        <Button variant="ghost" size="sm" className="mt-1 w-fit" onClick={startNew}>
          <Plus className="size-4" /> Nova {noun}
        </Button>
      )}
    </div>
  );
}

/** Liga/desliga as notificações push neste aparelho. */
function PushDeviceRow() {
  const { state, busy, enable, disable } = usePush();
  return (
    <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-medium">Notificações neste aparelho</p>
        <p className="mt-0.5 text-[12px] text-fg-3">{PUSH_HINT[state.status]}</p>
      </div>
      {state.status === "off" ? (
        <Button size="sm" variant="primary" onClick={enable} disabled={busy}>
          <BellRing className="size-3.5" /> Ativar
        </Button>
      ) : state.status === "on" ? (
        <Button size="sm" variant="outline" onClick={disable} disabled={busy}>
          Desativar
        </Button>
      ) : null}
    </div>
  );
}
