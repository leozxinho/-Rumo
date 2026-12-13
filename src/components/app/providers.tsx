"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Toaster } from "sonner";
import { ApiError } from "@/lib/api";
import { ConfirmProvider } from "@/components/ui/overlay";
import { UIProvider } from "./ui-state";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            // Tenta a requisição mesmo offline: o service worker responde com a última cópia salva.
            networkMode: "offlineFirst",
            refetchOnWindowFocus: true,
            retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 2,
          },
          mutations: { retry: 0 },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <ConfirmProvider>
        <UIProvider>{children}</UIProvider>
      </ConfirmProvider>
      <Toaster
        position="bottom-center"
        offset={{ bottom: 88 }}
        mobileOffset={{ bottom: 88 }}
        toastOptions={{
          className: "!bg-surface !text-fg !border-border !shadow-pop !rounded-xl",
          descriptionClassName: "!text-fg-2",
        }}
      />
    </QueryClientProvider>
  );
}
