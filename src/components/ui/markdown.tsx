"use client";

import { Bold, Code, Heading, Italic, Link2, List, ListChecks, ListOrdered, Quote, Strikethrough } from "lucide-react";
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "./primitives";

/** Renderiza Markdown (GFM: tabelas, checklists, tachado, links). Sem HTML bruto: seguro para texto do usuário. */
export function MarkdownView({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn("md", className)}>
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: (props) => <a href={props.href} title={props.title} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>{props.children}</a>,
          input: (props) => <input type="checkbox" checked={!!props.checked} disabled readOnly className="mr-1.5 size-3.5 translate-y-0.5 accent-[var(--primary)]" />,
        }}
      >
        {children}
      </Markdown>
    </div>
  );
}

type Action = { label: string; icon: ReactNode; shortcut?: string; run: (ta: HTMLTextAreaElement) => Edit };
type Edit = { value: string; start: number; end: number };

/** Envolve a seleção (ou insere um exemplo selecionado) com `before`/`after`. */
function wrap(ta: HTMLTextAreaElement, before: string, after: string, sample: string): Edit {
  const { value, selectionStart: s, selectionEnd: e } = ta;
  const sel = value.slice(s, e);
  // Já está envolvido? Remove (alternar).
  if (sel && value.slice(s - before.length, s) === before && value.slice(e, e + after.length) === after) {
    return { value: value.slice(0, s - before.length) + sel + value.slice(e + after.length), start: s - before.length, end: e - before.length };
  }
  const text = sel || sample;
  return { value: value.slice(0, s) + before + text + after + value.slice(e), start: s + before.length, end: s + before.length + text.length };
}

/** Aplica (ou remove) um prefixo em cada linha da seleção. */
function prefixLines(ta: HTMLTextAreaElement, prefix: (i: number) => string, pattern: RegExp): Edit {
  const { value, selectionStart: s, selectionEnd: e } = ta;
  const lineStart = value.lastIndexOf("\n", s - 1) + 1;
  const nl = value.indexOf("\n", e);
  const lineEnd = nl === -1 ? value.length : nl;
  const lines = value.slice(lineStart, lineEnd).split("\n");
  const all = lines.every((l) => pattern.test(l));
  const next = lines.map((l, i) => (all ? l.replace(pattern, "") : prefix(i) + l.replace(LIST_PREFIX, ""))).join("\n");
  const out = value.slice(0, lineStart) + next + value.slice(lineEnd);
  return { value: out, start: lineStart, end: lineStart + next.length };
}

const LIST_PREFIX = /^(\s*)([-*+] \[[ xX]\] |[-*+] |\d+\. |> |#{1,6} )/;

const ACTIONS: Action[] = [
  { label: "Negrito", icon: <Bold />, shortcut: "b", run: (ta) => wrap(ta, "**", "**", "texto") },
  { label: "Itálico", icon: <Italic />, shortcut: "i", run: (ta) => wrap(ta, "_", "_", "texto") },
  { label: "Tachado", icon: <Strikethrough />, run: (ta) => wrap(ta, "~~", "~~", "texto") },
  { label: "Título", icon: <Heading />, run: (ta) => prefixLines(ta, () => "## ", /^#{1,6} /) },
  { label: "Lista", icon: <List />, run: (ta) => prefixLines(ta, () => "- ", /^[-*+] (?!\[)/) },
  { label: "Lista numerada", icon: <ListOrdered />, run: (ta) => prefixLines(ta, (i) => `${i + 1}. `, /^\d+\. /) },
  { label: "Checklist", icon: <ListChecks />, run: (ta) => prefixLines(ta, () => "- [ ] ", /^[-*+] \[[ xX]\] /) },
  { label: "Citação", icon: <Quote />, run: (ta) => prefixLines(ta, () => "> ", /^> /) },
  {
    label: "Código",
    icon: <Code />,
    run: (ta) => (ta.value.slice(ta.selectionStart, ta.selectionEnd).includes("\n") ? wrap(ta, "```\n", "\n```", "código") : wrap(ta, "`", "`", "código")),
  },
  {
    label: "Link",
    icon: <Link2 />,
    shortcut: "k",
    run: (ta) => {
      const { value, selectionStart: s, selectionEnd: e } = ta;
      const text = value.slice(s, e) || "texto";
      const insert = `[${text}](https://)`;
      const urlStart = s + text.length + 3;
      return { value: value.slice(0, s) + insert + value.slice(e), start: urlStart, end: urlStart + 8 };
    },
  },
];

/**
 * Campo de texto com Markdown: barra de formatação, atalhos (Ctrl/⌘ + B, I, K),
 * continuação automática de listas no Enter e aba de pré-visualização. Sem limite de tamanho.
 */
export function MarkdownEditor({
  value,
  onChange,
  placeholder,
  label,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  label: string;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  // Com conteúdo, abre já formatado; um toque no texto volta para a edição.
  const [mode, setMode] = useState<"write" | "preview">(() => (value.trim() ? "preview" : "write"));

  const apply = (edit: Edit) => {
    onChange(edit.value);
    requestAnimationFrame(() => {
      const ta = ref.current;
      if (!ta) return;
      ta.focus();
      ta.setSelectionRange(edit.start, edit.end);
    });
  };

  const run = (a: Action) => {
    if (mode !== "write") setMode("write");
    requestAnimationFrame(() => ref.current && apply(a.run(ref.current)));
  };

  const edit = () => {
    setMode("write");
    requestAnimationFrame(() => {
      const ta = ref.current;
      if (!ta) return;
      ta.focus();
      ta.setSelectionRange(ta.value.length, ta.value.length);
    });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;
    if (e.metaKey || e.ctrlKey) {
      const a = ACTIONS.find((x) => x.shortcut === e.key.toLowerCase());
      if (a) {
        e.preventDefault();
        apply(a.run(ta));
      }
      return;
    }
    // Enter numa linha de lista continua a lista; numa linha de lista vazia, encerra.
    if (e.key === "Enter" && !e.shiftKey && ta.selectionStart === ta.selectionEnd) {
      const { value: v, selectionStart: s } = ta;
      const lineStart = v.lastIndexOf("\n", s - 1) + 1;
      const line = v.slice(lineStart, s);
      const m = line.match(/^(\s*)([-*+] \[[ xX]\] |[-*+] |\d+\. |> )/);
      if (!m) return;
      e.preventDefault();
      if (line === m[0]) return apply({ value: v.slice(0, lineStart) + v.slice(s), start: lineStart, end: lineStart });
      const num = m[2].match(/^(\d+)\. /);
      const marker = num ? `${Number(num[1]) + 1}. ` : m[2].replace(/\[[xX]\]/, "[ ]");
      const insert = `\n${m[1]}${marker}`;
      apply({ value: v.slice(0, s) + insert + v.slice(s), start: s + insert.length, end: s + insert.length });
    }
  };

  return (
    <div className={cn("rounded-xl border border-border bg-surface-2/30 focus-within:border-border-strong", className)}>
      <div className="flex items-center gap-0.5 overflow-x-auto border-b border-border px-1.5 py-1 [scrollbar-width:none]">
        <div role="tablist" className="mr-1 flex shrink-0 rounded-md bg-surface-2 p-0.5">
          {(["write", "preview"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => (m === "write" ? edit() : setMode("preview"))}
              className={cn("h-7 rounded px-2.5 text-[12px] font-medium transition-colors", mode === m ? "bg-surface text-fg shadow-sm" : "text-fg-2 hover:text-fg")}
            >
              {m === "write" ? "Escrever" : "Visualizar"}
            </button>
          ))}
        </div>
        {ACTIONS.map((a) => (
          <button
            key={a.label}
            type="button"
            title={a.shortcut ? `${a.label} (Ctrl+${a.shortcut.toUpperCase()})` : a.label}
            aria-label={a.label}
            onMouseDown={(e) => e.preventDefault()} // mantém a seleção do texto
            onClick={() => run(a)}
            className="grid size-8 shrink-0 place-items-center rounded-md text-fg-2 transition-colors hover:bg-surface-2 hover:text-fg [&_svg]:size-4"
          >
            {a.icon}
          </button>
        ))}
      </div>
      {mode === "write" ? (
        <textarea
          ref={ref}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          aria-label={label}
          className="field-sizing-content block min-h-24 w-full resize-none bg-transparent px-3 py-2.5 font-mono text-[13px] leading-relaxed text-fg placeholder:font-sans placeholder:text-fg-3 focus:outline-none focus-visible:shadow-none"
        />
      ) : value.trim() ? (
        <div role="button" tabIndex={0} onClick={edit} onKeyDown={(e) => e.key === "Enter" && edit()} aria-label={`${label}: tocar para editar`} className="cursor-text px-3 py-2.5">
          <MarkdownView>{value}</MarkdownView>
        </div>
      ) : (
        <button type="button" onClick={edit} className="block w-full px-3 py-2.5 text-left text-sm text-fg-3">
          {placeholder ?? "Nada para visualizar"}
        </button>
      )}
    </div>
  );
}
