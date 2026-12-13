import type { Instrumentation } from "next";
import { logError } from "@/server/log";

/** Erros de renderização, Server Components e do proxy chegam aqui; as rotas de API usam route() em src/server/http.ts. */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  logError("request", err, {
    method: request.method,
    path: request.path.split("?")[0],
    routePath: context.routePath,
    routeType: context.routeType,
  });
};
