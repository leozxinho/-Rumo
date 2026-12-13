"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/report-error";

/** Substitui o layout raiz quando ele falha: precisa de <html>/<body> e estilos próprios. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => reportClientError(error, "global-error"), [error]);
  return (
    <html lang="pt-BR">
      <body style={{ margin: 0, minHeight: "100dvh", display: "grid", placeItems: "center", background: "#101114", color: "#f4f4f5", fontFamily: "system-ui, sans-serif" }}>
        <title>Erro · Rumo</title>
        <div style={{ textAlign: "center", padding: 24 }}>
          <h1 style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>Algo deu errado</h1>
          <p style={{ color: "#92949e", fontSize: 14, margin: "8px 0 20px" }}>O erro foi registrado. Tente de novo em instantes.</p>
          <button onClick={() => retry()} style={{ background: "#8b7cff", color: "#fff", border: 0, borderRadius: 10, padding: "10px 18px", fontSize: 14, fontWeight: 500 }}>
            Tentar novamente
          </button>
        </div>
      </body>
    </html>
  );
}
