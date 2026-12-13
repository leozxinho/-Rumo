"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/report-error";
import { ErrorState } from "@/components/ui/primitives";

/** Erro numa página do app: mantém o menu e permite tentar de novo. */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => reportClientError(error, "error-boundary"), [error]);
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <ErrorState message={`Não foi possível carregar esta tela.${digest ? ` (código ${digest.slice(0, 8)})` : ""}`} onRetry={retry} />
    </div>
  );
}
