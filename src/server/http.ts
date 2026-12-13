import "server-only";
import { connection } from "next/server";
import { z } from "zod";
import { auth } from "./auth";
import { fieldErrors } from "@/lib/validation";
import { logError } from "./log";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const notFound = (what = "Registro") => new HttpError(404, `${what} não encontrado(a)`);

export type AuthedUser = { id: string; name: string | null; email: string };

type Ctx<P> = { params: Promise<P> };
type Handler<P> = (args: { req: Request; user: AuthedUser; params: P }) => Promise<unknown>;

/**
 * Wraps a Route Handler: requires a session, runs the handler, and maps
 * errors to JSON responses. Every service call receives the user id,
 * so data is always scoped to the signed-in user.
 */
export function route<P = Record<string, never>>(handler: Handler<P>) {
  return async (req: Request, ctx: Ctx<P>) => {
    // Per-user data: never prerender at build time.
    await connection();
    try {
      const { data: session } = await auth.getSession();
      if (!session?.user) return Response.json({ error: "Não autenticado" }, { status: 401 });
      const user: AuthedUser = {
        id: session.user.id,
        name: session.user.name ?? null,
        email: session.user.email,
      };
      const params = ctx?.params ? await ctx.params : ({} as P);
      const result = await handler({ req, user, params });
      if (result instanceof Response) return result;
      if (result === undefined) return new Response(null, { status: 204 });
      return Response.json(result);
    } catch (err) {
      return toErrorResponse(err, req);
    }
  };
}

export async function readJson<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new HttpError(400, "Corpo da requisição inválido");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new HttpError(422, "Dados inválidos", fieldErrors(parsed.error));
  return parsed.data;
}

export function parseId(id: string) {
  if (!z.uuid().safeParse(id).success) throw notFound();
  return id;
}

function toErrorResponse(err: unknown, req: Request) {
  if (err instanceof HttpError) {
    return Response.json({ error: err.message, fields: err.fields }, { status: err.status });
  }
  const pgCode = (err as { code?: string; cause?: { code?: string } })?.code ?? (err as { cause?: { code?: string } })?.cause?.code;
  if (pgCode === "23505") return Response.json({ error: "Já existe um registro com esse nome" }, { status: 409 });
  if (pgCode === "23503") return Response.json({ error: "Referência inválida" }, { status: 422 });
  const errorId = logError("api", err, { method: req.method, path: new URL(req.url).pathname });
  return Response.json({ error: `Erro interno (código ${errorId}). Tente novamente.`, errorId }, { status: 500 });
}
