"use client";

import { useSyncExternalStore, type ReactNode } from "react";

const subscribe = () => () => {};

/**
 * The signed-in app depends on the browser's clock and timezone ("today",
 * overdue, greetings), so it renders only in the browser. The server sends
 * a lightweight skeleton of the app frame instead.
 */
export function ClientGate({ children }: { children: ReactNode }) {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  return mounted ? <>{children}</> : <AppSkeleton />;
}

function AppSkeleton() {
  return (
    <div className="min-h-dvh" aria-busy="true" aria-label="Carregando">
      <div className="fixed inset-y-0 left-0 hidden w-[248px] border-r border-border md:block" />
      <div className="h-14 border-b border-border/60 md:hidden" />
      <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6 md:pt-8 md:pl-[288px] lg:px-10 lg:pl-[288px]">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-surface-2" />
        <div className="mt-2 h-4 w-40 animate-pulse rounded-lg bg-surface-2" />
        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-surface" />
          ))}
        </div>
      </div>
    </div>
  );
}
