// Registro estruturado de erros: uma linha JSON por erro, fácil de buscar nos logs da Vercel
// (procure por "errorId" ou pelo código mostrado ao usuário). Sem "server-only" de propósito:
// também é usado em src/instrumentation.ts, que roda fora da camada de React Server.

export type ErrorContext = Record<string, string | number | boolean | null | undefined>;

/** Código curto (6 caracteres) que o usuário vê e que aparece no log. */
export function newErrorId() {
  return Math.random().toString(36).slice(2, 8);
}

export function logError(scope: string, err: unknown, ctx: ErrorContext = {}, errorId = newErrorId()) {
  const e = err as { name?: string; message?: string; stack?: string; code?: string; digest?: string; cause?: { code?: string; message?: string } };
  const entry = {
    level: "error",
    scope,
    errorId,
    name: e?.name,
    message: e?.message ?? String(err),
    code: e?.code ?? e?.cause?.code,
    cause: e?.cause?.message,
    digest: e?.digest,
    stack: e?.stack?.split("\n").slice(0, 8).join("\n"),
    ...ctx,
  };
  console.error(JSON.stringify(entry));
  return errorId;
}
