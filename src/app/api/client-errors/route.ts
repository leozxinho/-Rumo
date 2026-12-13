import { z } from "zod";
import { readJson, route } from "@/server/http";
import { logError } from "@/server/log";

const schema = z.object({
  source: z.string().max(40),
  message: z.string().max(500),
  stack: z.string().max(4000).optional(),
  digest: z.string().max(100).optional(),
  url: z.string().max(500),
});

/** Recebe erros do navegador (só de usuários logados) e grava no log do servidor. */
export const POST = route(async ({ req, user }) => {
  const report = await readJson(req, schema);
  const err = Object.assign(new Error(report.message), { stack: report.stack, digest: report.digest });
  logError(`client:${report.source}`, err, { url: report.url, userId: user.id });
  return undefined;
});
