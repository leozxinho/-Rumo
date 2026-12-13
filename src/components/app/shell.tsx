"use client";

import { Keyboard, Menu as MenuIcon, PanelLeftClose, PanelLeftOpen, Plus, Search, Moon, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { authClient } from "@/lib/auth-client";
import { useMe, useProjects, useTasks, useUpdateSettings } from "@/hooks/queries";
import { toISODate } from "@/lib/domain/dates";
import { isDone, isOverdue } from "@/lib/domain/tasks";
import { Dialog } from "@/components/ui/overlay";
import { Button, cn, Dot, Kbd } from "@/components/ui/primitives";
import { TaskEditorHost } from "@/components/tasks/task-editor";
import { QuickAddDialog } from "@/components/tasks/quick-add";
import { CommandPalette } from "./command-palette";
import { NAV_ITEMS, isActive, type NavItem } from "./nav";
import { NotificationBell, NotificationsPanel, ReminderWatcher } from "./notifications";
import { useUI } from "./ui-state";
import { Logo } from "./logo";
import { OfflineBanner } from "./offline-banner";
import { clearOfflineCache } from "./service-worker";
import { UpdateWatcher } from "./update-watcher";
import { TaskLinkHandler } from "./task-link";
import { applyTheme, useThemeSync } from "./theme";

function useBadges() {
  const { data: tasks } = useTasks();
  return useMemo(() => {
    const today = toISODate(new Date());
    let t = 0;
    let o = 0;
    for (const task of tasks ?? []) {
      if (isDone(task)) continue;
      if (task.dueDate === today) t++;
      if (isOverdue(task)) o++;
    }
    return { today: t, overdue: o };
  }, [tasks]);
}

function NavLink({ item, collapsed, onNavigate }: { item: NavItem; collapsed?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const badges = useBadges();
  const active = isActive(pathname, item.href);
  const count = item.badge ? badges[item.badge] : 0;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex h-9 items-center gap-3 rounded-lg px-2.5 text-[13.5px] transition-colors",
        active ? "bg-surface-2 font-medium text-fg" : "text-fg-2 hover:bg-surface-2/60 hover:text-fg",
        collapsed && "justify-center px-0",
      )}
    >
      <item.icon className={cn("size-[18px] shrink-0", active && "text-primary")} />
      {!collapsed ? <span className="flex-1 truncate">{item.label}</span> : null}
      {!collapsed && count > 0 ? (
        <span className={cn("rounded-md px-1.5 text-[11px] font-medium", item.badge === "overdue" ? "bg-danger-soft text-danger" : "text-fg-3")}>{count}</span>
      ) : null}
      {collapsed && count > 0 && item.badge === "overdue" ? <span className="absolute ml-5 -mt-5 size-1.5 rounded-full bg-danger" /> : null}
    </Link>
  );
}

function UserFooter({ collapsed }: { collapsed?: boolean }) {
  const { data: me } = useMe();
  const name = me?.settings.displayName || me?.user.name || me?.user.email?.split("@")[0] || "";
  const initial = (name || "?").charAt(0).toUpperCase();
  return (
    <Link href="/settings" className={cn("flex items-center gap-2.5 rounded-lg p-2 hover:bg-surface-2/60", collapsed && "justify-center")} title="Configurações">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary-soft text-[12px] font-semibold text-primary">{initial}</span>
      {!collapsed ? (
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium">{name}</span>
          <span className="block truncate text-[11px] text-fg-3">{me?.user.email}</span>
        </span>
      ) : null}
    </Link>
  );
}

function ProjectsNav({ onNavigate }: { onNavigate?: () => void }) {
  const { data: projects = [] } = useProjects();
  const pathname = usePathname();
  const active = projects.filter((p) => p.status === "active").slice(0, 8);
  if (active.length === 0) return null;
  return (
    <div className="mt-5">
      <div className="px-2.5 pb-1.5 text-[11px] font-medium tracking-wide text-fg-3 uppercase">Projetos ativos</div>
      {active.map((p) => (
        <Link
          key={p.id}
          href={`/projects/${p.id}`}
          onClick={onNavigate}
          className={cn("flex h-8 items-center gap-3 rounded-lg px-2.5 text-[13px] text-fg-2 hover:bg-surface-2/60 hover:text-fg", pathname === `/projects/${p.id}` && "bg-surface-2 text-fg")}
        >
          <Dot color={p.color} className="ml-1 rounded-sm" />
          <span className="truncate">{p.name}</span>
        </Link>
      ))}
    </div>
  );
}

function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const { openQuickAdd, setSearchOpen } = useUI();
  return (
    <aside className={cn("fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-border bg-bg transition-[width] duration-200 md:flex", collapsed ? "w-[64px]" : "w-[248px]")}>
      <div className={cn("flex h-14 items-center gap-2 px-4", collapsed && "justify-center px-0")}>
        {!collapsed ? (
          <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <Logo />
            Rumo
          </Link>
        ) : null}
        <Button variant="ghost" size="icon-sm" onClick={onToggle} className={cn(!collapsed && "ml-auto")} aria-label={collapsed ? "Expandir menu" : "Recolher menu"} title="Recolher/expandir ( [ )">
          {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
        </Button>
      </div>
      <div className={cn("flex flex-col gap-1.5 px-3", collapsed && "items-center px-2")}>
        <Button variant="primary" onClick={() => openQuickAdd()} className={cn("w-full justify-center", collapsed && "w-10 px-0")} title="Nova tarefa (N)">
          <Plus className="size-4" />
          {!collapsed ? (
            <>
              <span>Nova tarefa</span>
              <span className="ml-auto rounded bg-white/15 px-1.5 text-[10px]">N</span>
            </>
          ) : null}
        </Button>
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className={cn("flex h-9 w-full items-center gap-2.5 rounded-lg border border-border px-2.5 text-[13px] text-fg-3 hover:border-border-strong hover:text-fg-2", collapsed && "w-10 justify-center px-0")}
          title="Buscar (Ctrl K)"
        >
          <Search className="size-4" />
          {!collapsed ? (
            <>
              <span className="flex-1 text-left">Buscar…</span>
              <Kbd>Ctrl K</Kbd>
            </>
          ) : null}
        </button>
      </div>
      <nav className={cn("mt-4 flex-1 overflow-y-auto px-3", collapsed && "px-2")} aria-label="Principal">
        <div className="flex flex-col gap-0.5">
          {NAV_ITEMS.slice(0, -1).map((item) => (
            <NavLink key={item.href} item={item} collapsed={collapsed} />
          ))}
        </div>
        {!collapsed ? <ProjectsNav /> : null}
      </nav>
      <div className={cn("border-t border-border p-3", collapsed && "px-2")}>
        <NavLink item={NAV_ITEMS[NAV_ITEMS.length - 1]} collapsed={collapsed} />
        <UserFooter collapsed={collapsed} />
      </div>
    </aside>
  );
}

/* ---------- Mobile ---------- */

const MOBILE_TABS = ["/", "/today", "/calendar", "/kanban"];

function MobileNav({ onMenu }: { onMenu: () => void }) {
  const pathname = usePathname();
  const badges = useBadges();
  const tabs = MOBILE_TABS.map((h) => NAV_ITEMS.find((n) => n.href === h)!);
  const moreActive = !MOBILE_TABS.some((h) => isActive(pathname, h));
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-bg/95 backdrop-blur-lg pb-safe md:hidden" aria-label="Navegação">
      <div className="grid h-16 grid-cols-5">
        {tabs.map((item) => {
          const active = isActive(pathname, item.href);
          const count = item.badge ? badges[item.badge] : 0;
          return (
            <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={cn("relative flex flex-col items-center justify-center gap-1 text-[10.5px]", active ? "text-fg" : "text-fg-3")}>
              <item.icon className={cn("size-[22px]", active && "text-primary")} strokeWidth={active ? 2.2 : 1.8} />
              {item.label}
              {count > 0 ? <span className="absolute top-2 left-1/2 ml-2 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold text-white">{count}</span> : null}
            </Link>
          );
        })}
        <button type="button" onClick={onMenu} className={cn("relative flex flex-col items-center justify-center gap-1 text-[10.5px]", moreActive ? "text-fg" : "text-fg-3")}>
          <MenuIcon className={cn("size-[22px]", moreActive && "text-primary")} />
          Menu
          {badges.overdue > 0 ? <span className="absolute top-2.5 left-1/2 ml-2 size-2 rounded-full bg-danger" /> : null}
        </button>
      </div>
    </nav>
  );
}

function MobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Menu">
      <div className="overflow-y-auto px-3 pb-4 pb-safe">
        <div className="grid grid-cols-1 gap-0.5">
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.href} item={item} onNavigate={onClose} />
          ))}
        </div>
        <ProjectsNav onNavigate={onClose} />
        <div className="mt-4 border-t border-border pt-3">
          <UserFooter />
        </div>
      </div>
    </Dialog>
  );
}

function MobileHeader() {
  const pathname = usePathname();
  const { setSearchOpen } = useUI();
  const current = NAV_ITEMS.find((n) => isActive(pathname, n.href));
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-border/60 bg-bg/90 px-4 backdrop-blur-lg md:hidden">
      <Link href="/" className="flex items-center gap-2 font-semibold" aria-label="Início">
        <Logo />
      </Link>
      <span className="ml-1 truncate text-[15px] font-semibold">{pathname === "/" ? "Rumo" : current?.label ?? "Rumo"}</span>
      <div className="ml-auto flex items-center">
        <Button variant="ghost" size="icon" onClick={() => setSearchOpen(true)} aria-label="Buscar">
          <Search className="size-[18px]" />
        </Button>
        <NotificationBell />
      </div>
    </header>
  );
}

function Fab() {
  const { openQuickAdd, editor, quickAddOpen } = useUI();
  if (editor || quickAddOpen) return null;
  return (
    <button
      type="button"
      onClick={() => openQuickAdd()}
      aria-label="Nova tarefa"
      className="fixed right-4 z-30 grid size-14 place-items-center rounded-2xl bg-primary text-white shadow-[0_8px_24px_rgb(139_124_255/0.45)] transition-transform active:scale-95 md:hidden"
      style={{ bottom: "calc(env(safe-area-inset-bottom) + 80px)" }}
    >
      <Plus className="size-6" strokeWidth={2.4} />
    </button>
  );
}

/* ---------- Keyboard shortcuts ---------- */

const SHORTCUTS: [string, string][] = [
  ["N", "Criação rápida de tarefa"],
  ["Shift + N", "Nova tarefa (formulário completo)"],
  ["Ctrl/⌘ + K ou /", "Buscar"],
  ["[", "Recolher/expandir menu lateral"],
  ["?", "Mostrar atalhos"],
  ...NAV_ITEMS.filter((n) => n.shortcut).map((n) => [`G depois ${n.shortcut!.toUpperCase()}`, `Ir para ${n.label}`] as [string, string]),
  ["Enter (na lista)", "Abrir tarefa"],
  ["Espaço (na lista)", "Concluir/reabrir tarefa"],
  ["Ctrl/⌘ + Enter", "Salvar formulário"],
  ["Esc", "Fechar janela"],
];

function useShortcuts(toggleSidebar: () => void) {
  const router = useRouter();
  const ui = useUI();
  const gPressed = useRef<number>(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ui.setSearchOpen(true);
        return;
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;

      if (Date.now() - gPressed.current < 1200) {
        const item = NAV_ITEMS.find((n) => n.shortcut === e.key.toLowerCase());
        gPressed.current = 0;
        if (item) {
          e.preventDefault();
          router.push(item.href);
        }
        return;
      }
      switch (e.key) {
        case "n":
          e.preventDefault();
          ui.openQuickAdd();
          break;
        case "N":
          e.preventDefault();
          ui.newTask();
          break;
        case "/":
          e.preventDefault();
          ui.setSearchOpen(true);
          break;
        case "?":
          e.preventDefault();
          ui.setShortcutsOpen(true);
          break;
        case "[":
          e.preventDefault();
          toggleSidebar();
          break;
        case "g":
          gPressed.current = Date.now();
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, ui, toggleSidebar]);
}

function ShortcutsDialog() {
  const { shortcutsOpen, setShortcutsOpen } = useUI();
  return (
    <Dialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} title="Atalhos de teclado">
      <div className="overflow-y-auto px-5 pb-5">
        {SHORTCUTS.map(([k, label]) => (
          <div key={k} className="flex items-center justify-between border-b border-border/60 py-2 text-sm last:border-0">
            <span className="text-fg-2">{label}</span>
            <Kbd>{k}</Kbd>
          </div>
        ))}
      </div>
    </Dialog>
  );
}

/* ---------- Page header (desktop tools live here) ---------- */

export function HeaderTools() {
  const { setShortcutsOpen } = useUI();
  const updateSettings = useUpdateSettings();
  const toggleTheme = () => {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    applyTheme(next);
    updateSettings.mutate({ theme: next });
  };
  return (
    <div className="hidden items-center gap-0.5 md:flex">
      <Button variant="ghost" size="icon" onClick={() => setShortcutsOpen(true)} aria-label="Atalhos de teclado" title="Atalhos (?)">
        <Keyboard className="size-[18px]" />
      </Button>
      <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Alternar tema claro/escuro" title="Alternar tema">
        <Sun className="hidden size-[18px] [[data-theme=dark]_&]:block" />
        <Moon className="hidden size-[18px] [[data-theme=light]_&]:block" />
      </Button>
      <NotificationBell />
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-start gap-3 md:mb-6">
      <div className="min-w-0 flex-1">
        <h1 className="text-[22px] font-semibold tracking-tight md:text-[26px]">{title}</h1>
        {subtitle ? <p className="mt-0.5 text-sm text-fg-2">{subtitle}</p> : null}
      </div>
      <div className="flex items-center gap-2">
        {actions}
        <HeaderTools />
      </div>
    </div>
  );
}

/* ---------- Shell ---------- */

const sidebarListeners = new Set<() => void>();
function subscribeSidebar(cb: () => void) {
  sidebarListeners.add(cb);
  return () => sidebarListeners.delete(cb);
}

export function AppShell({ children }: { children: ReactNode }) {
  const collapsed = useSyncExternalStore(subscribeSidebar, () => localStorage.getItem("pf-sidebar") === "collapsed", () => false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { data: me } = useMe();
  useThemeSync(me?.settings.theme);

  const toggleSidebar = useCallback(() => {
    localStorage.setItem("pf-sidebar", localStorage.getItem("pf-sidebar") === "collapsed" ? "expanded" : "collapsed");
    sidebarListeners.forEach((l) => l());
  }, []);
  useShortcuts(toggleSidebar);

  return (
    <div className="min-h-dvh">
      <Sidebar collapsed={collapsed} onToggle={toggleSidebar} />
      <div className={cn("transition-[padding] duration-200", collapsed ? "md:pl-[64px]" : "md:pl-[248px]")}>
        <OfflineBanner />
        <MobileHeader />
        <main className="mx-auto w-full max-w-5xl px-4 pt-4 pb-32 sm:px-6 md:pt-8 md:pb-16 lg:px-10">{children}</main>
      </div>
      <MobileNav onMenu={() => setMenuOpen(true)} />
      <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} />
      <Fab />
      <TaskEditorHost />
      <QuickAddDialog />
      <CommandPalette />
      <NotificationsPanel />
      <ShortcutsDialog />
      <ReminderWatcher />
      <UpdateWatcher />
      <TaskLinkHandler />
    </div>
  );
}

export async function signOut() {
  await authClient.signOut();
  localStorage.removeItem("pf-sidebar");
  await clearOfflineCache();
  // Full reload: clears all client caches of the previous session.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- intentional full reload
  window.location.assign("/auth/sign-in");
}

