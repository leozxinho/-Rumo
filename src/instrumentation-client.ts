import { reportClientError } from "@/lib/report-error";

// Erros não tratados no navegador (fora dos error boundaries do React).
window.addEventListener("error", (event) => reportClientError(event.error ?? event.message, "window.error"));
window.addEventListener("unhandledrejection", (event) => reportClientError(event.reason, "unhandledrejection"));
