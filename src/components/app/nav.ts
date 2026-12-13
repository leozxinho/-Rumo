import {
  BarChart3,
  CalendarCheck2,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Columns3,
  FolderKanban,
  Home,
  ListTodo,
  Settings,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; shortcut?: string; badge?: "today" | "overdue" };

/** Single source of truth for navigation (sidebar, mobile menu, palette, shortcuts). */
export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Início", icon: Home, shortcut: "h" },
  { href: "/tasks", label: "Minhas tarefas", icon: ListTodo, shortcut: "t" },
  { href: "/today", label: "Hoje", icon: CalendarCheck2, shortcut: "d", badge: "today" },
  { href: "/upcoming", label: "Próximas", icon: CalendarRange, shortcut: "u" },
  { href: "/overdue", label: "Atrasadas", icon: TriangleAlert, shortcut: "a", badge: "overdue" },
  { href: "/completed", label: "Concluídas", icon: CheckCircle2, shortcut: "c" },
  { href: "/kanban", label: "Kanban", icon: Columns3, shortcut: "k" },
  { href: "/calendar", label: "Calendário", icon: CalendarDays, shortcut: "l" },
  { href: "/projects", label: "Projetos", icon: FolderKanban, shortcut: "p" },
  { href: "/stats", label: "Estatísticas", icon: BarChart3, shortcut: "e" },
  { href: "/settings", label: "Configurações", icon: Settings, shortcut: "s" },
];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
