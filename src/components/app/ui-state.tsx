"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { TaskCreateInput } from "@/lib/validation";

/** App-wide UI state: task editor, quick add, search palette, notifications. */
type EditorState = { mode: "edit"; taskId: string } | { mode: "create"; defaults: Partial<TaskCreateInput> } | null;

type UIState = {
  editor: EditorState;
  openTask: (taskId: string) => void;
  newTask: (defaults?: Partial<TaskCreateInput>) => void;
  closeEditor: () => void;
  quickAddOpen: boolean;
  setQuickAddOpen: (v: boolean) => void;
  quickAddDefaults: Partial<TaskCreateInput>;
  openQuickAdd: (defaults?: Partial<TaskCreateInput>) => void;
  searchOpen: boolean;
  setSearchOpen: (v: boolean) => void;
  notificationsOpen: boolean;
  setNotificationsOpen: (v: boolean) => void;
  shortcutsOpen: boolean;
  setShortcutsOpen: (v: boolean) => void;
};

const Ctx = createContext<UIState | null>(null);

export function UIProvider({ children }: { children: ReactNode }) {
  const [editor, setEditor] = useState<EditorState>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddDefaults, setQuickAddDefaults] = useState<Partial<TaskCreateInput>>({});
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const openTask = useCallback((taskId: string) => setEditor({ mode: "edit", taskId }), []);
  const newTask = useCallback((defaults: Partial<TaskCreateInput> = {}) => setEditor({ mode: "create", defaults }), []);
  const closeEditor = useCallback(() => setEditor(null), []);
  const openQuickAdd = useCallback((defaults: Partial<TaskCreateInput> = {}) => {
    setQuickAddDefaults(defaults);
    setQuickAddOpen(true);
  }, []);

  const value = useMemo(
    () => ({
      editor,
      openTask,
      newTask,
      closeEditor,
      quickAddOpen,
      setQuickAddOpen,
      quickAddDefaults,
      openQuickAdd,
      searchOpen,
      setSearchOpen,
      notificationsOpen,
      setNotificationsOpen,
      shortcutsOpen,
      setShortcutsOpen,
    }),
    [editor, openTask, newTask, closeEditor, quickAddOpen, quickAddDefaults, openQuickAdd, searchOpen, notificationsOpen, shortcutsOpen],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useUI() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useUI must be used inside <UIProvider>");
  return v;
}
