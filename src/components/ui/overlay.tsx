"use client";

import { X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button, cn } from "./primitives";

/* ---------- Dialog: centered on desktop, bottom sheet on mobile ---------- */

let openCount = 0;

export function Dialog({
  open,
  onClose,
  children,
  title,
  className,
  size = "md",
  hideHeader,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  title?: string;
  className?: string;
  size?: "sm" | "md" | "lg";
  hideHeader?: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useLayoutEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    openCount++;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current();
      }
      if (e.key === "Tab" && panelRef.current) {
        const focusables = panelRef.current.querySelectorAll<HTMLElement>(
          'a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    requestAnimationFrame(() => {
      const target = panelRef.current?.querySelector<HTMLElement>("[data-autofocus]") ?? panelRef.current;
      target?.focus();
    });
    return () => {
      document.removeEventListener("keydown", onKey);
      openCount--;
      if (openCount === 0) document.body.style.overflow = "";
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div className="absolute inset-0 bg-[var(--overlay)] backdrop-blur-[2px] animate-fade-in" onClick={onClose} aria-hidden />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={cn(
          "relative flex max-h-[92dvh] w-full flex-col overflow-hidden border border-border bg-surface shadow-pop outline-none",
          "rounded-t-2xl animate-sheet-in sm:rounded-2xl sm:animate-pop-in",
          size === "sm" && "sm:max-w-sm",
          size === "md" && "sm:max-w-lg",
          size === "lg" && "sm:max-w-2xl",
          className,
        )}
      >
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border-strong sm:hidden" aria-hidden />
        {!hideHeader && title ? (
          <div className="flex items-center justify-between px-5 pt-3 pb-1 sm:pt-4">
            <h2 className="text-[15px] font-semibold">{title}</h2>
            <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Fechar">
              <X className="size-4" />
            </Button>
          </div>
        ) : null}
        {children}
      </div>
    </div>,
    document.body,
  );
}

/* ---------- Confirm dialog, usable as `await confirm({...})` ---------- */

type ConfirmOptions = { title: string; description?: string; confirmLabel?: string; danger?: boolean };
const ConfirmContext = createContext<(o: ConfirmOptions) => Promise<boolean>>(async () => false);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const confirm = useCallback((o: ConfirmOptions) => new Promise<boolean>((resolve) => setState({ ...o, resolve })), []);
  const close = (v: boolean) => {
    state?.resolve(v);
    setState(null);
  };
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Dialog open={!!state} onClose={() => close(false)} size="sm" hideHeader title={state?.title}>
        <div className="p-5">
          <h2 className="text-[15px] font-semibold">{state?.title}</h2>
          {state?.description ? <p className="mt-1.5 text-sm text-fg-2">{state.description}</p> : null}
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => close(false)}>
              Cancelar
            </Button>
            <Button data-autofocus variant={state?.danger ? "danger" : "primary"} onClick={() => close(true)}>
              {state?.confirmLabel ?? "Confirmar"}
            </Button>
          </div>
        </div>
      </Dialog>
    </ConfirmContext.Provider>
  );
}

export const useConfirm = () => useContext(ConfirmContext);

/* ---------- Dropdown menu ---------- */

export type MenuItem =
  | { label: string; icon?: ReactNode; onSelect: () => void; danger?: boolean; shortcut?: string; checked?: boolean }
  | { separator: true }
  | { heading: string };

export function Menu({ trigger, items, align = "end", label, className }: { trigger: (p: { open: boolean; toggle: () => void }) => ReactNode; items: MenuItem[]; align?: "start" | "end"; label: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  // sheet: no celular o menu vira uma folha que sobe de baixo (como o Dialog).
  const [pos, setPos] = useState<{ top: number; left: number; right: number; up: boolean; maxHeight: number; sheet: boolean } | null>(null);

  useEffect(() => {
    if (!open) return;
    const r = ref.current?.getBoundingClientRect();
    if (r) {
      const sheet = window.matchMedia("(max-width: 639px)").matches;
      const margin = 8;
      const below = window.innerHeight - r.bottom - margin * 2;
      const above = r.top - margin * 2;
      // Abre para o lado com mais espaço e limita a altura ao que cabe na tela (o painel rola por dentro).
      const up = below < 320 && above > below;
      setPos({ top: up ? r.top : r.bottom, left: r.left, right: window.innerWidth - r.right, up, maxHeight: Math.max(160, up ? above : below), sheet });
    }
    const inPanel = (t: EventTarget | null) => t instanceof Element && !!t.closest("[data-menu-panel]");
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node) && !inPanel(e.target)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    // Rolar dentro do próprio menu não deve fechá-lo.
    const onScroll = (e: Event) => {
      if (!inPanel(e.target)) setOpen(false);
    };
    const onResize = () => setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  const list = items.map((item, i) =>
    "separator" in item ? (
      <div key={i} className="my-1 h-px bg-border" />
    ) : "heading" in item ? (
      <div key={i} className="px-2.5 pt-2 pb-1 text-[11px] font-medium tracking-wide text-fg-3 uppercase">
        {item.heading}
      </div>
    ) : (
      <button
        key={i}
        role="menuitem"
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(false);
          item.onSelect();
        }}
        className={cn(
          "flex w-full items-center gap-2.5 rounded-lg px-2.5 text-left transition-colors hover:bg-surface-2",
          pos?.sheet ? "py-3 text-[15px]" : "py-2 text-[13px] sm:py-1.5",
          item.danger ? "text-danger" : "text-fg",
        )}
      >
        <span className="grid size-4 place-items-center text-fg-2 [&>svg]:size-4">{item.icon}</span>
        <span className="flex-1">{item.label}</span>
        {item.checked ? <span className="text-primary">✓</span> : null}
        {item.shortcut && !pos?.sheet ? <span className="text-[11px] text-fg-3">{item.shortcut}</span> : null}
      </button>
    ),
  );

  return (
    <div ref={ref} className={cn("relative inline-flex", className)} onClick={(e) => e.stopPropagation()}>
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      {open && pos
        ? createPortal(
            pos.sheet ? (
              <div className="fixed inset-0 z-[60] flex items-end" onClick={(e) => e.stopPropagation()}>
                <div className="absolute inset-0 bg-[var(--overlay)] backdrop-blur-[2px] animate-fade-in" onClick={() => setOpen(false)} aria-hidden />
                <div
                  data-menu-panel
                  role="menu"
                  aria-label={label}
                  className="relative flex max-h-[85dvh] w-full flex-col rounded-t-2xl border-t border-border bg-surface shadow-pop animate-sheet-in"
                >
                  <div className="mx-auto mt-2 mb-1 h-1 w-10 shrink-0 rounded-full bg-border-strong" aria-hidden />
                  <div className="overflow-y-auto overscroll-contain px-2 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))]">{list}</div>
                </div>
              </div>
            ) : (
              <div
                data-menu-panel
                role="menu"
                aria-label={label}
                className="fixed z-[60] min-w-48 max-w-72 overflow-y-auto overscroll-contain rounded-xl border border-border bg-surface p-1 shadow-pop animate-pop-in"
                style={{
                  top: pos.up ? undefined : pos.top + 6,
                  bottom: pos.up ? window.innerHeight - pos.top + 6 : undefined,
                  maxHeight: pos.maxHeight,
                  ...(align === "end" ? { right: Math.max(8, pos.right) } : { left: Math.max(8, pos.left) }),
                }}
              >
                {list}
              </div>
            ),
            document.body,
          )
        : null}
    </div>
  );
}
