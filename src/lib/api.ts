"use client";

/** Thin fetch wrapper for the app's REST API. */

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: {
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        "x-timezone": Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError(0, "Sem conexão com o servidor. Verifique sua internet.");
  }

  // Session expired: the auth proxy redirects page requests; API returns 401.
  if (res.status === 401 || (res.redirected && res.url.includes("/auth/sign-in"))) {
    if (typeof window !== "undefined") {
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload drops the stale session caches
      window.location.assign(`/auth/sign-in?redirectTo=${encodeURIComponent(window.location.pathname)}`);
    }
    throw new ApiError(401, "Sessão expirada. Entre novamente.");
  }

  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(res.status, data?.error ?? "Algo deu errado. Tente novamente.", data?.fields);
  }
  return data as T;
}

export const api = {
  get: <T>(url: string) => request<T>("GET", url),
  post: <T>(url: string, body?: unknown) => request<T>("POST", url, body ?? {}),
  patch: <T>(url: string, body: unknown) => request<T>("PATCH", url, body),
  del: <T = void>(url: string, body?: unknown) => request<T>("DELETE", url, body),
};
