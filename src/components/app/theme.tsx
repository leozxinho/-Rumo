"use client";

import { useEffect } from "react";

export type ThemePref = "dark" | "light" | "system";

/** Applies a theme to <html> and remembers it locally to avoid a flash on next load. */
export function applyTheme(pref: ThemePref) {
  localStorage.setItem("pf-theme", pref);
  const resolved = pref === "system" ? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : pref;
  document.documentElement.dataset.theme = resolved;
}

/** Keeps the page in sync with the theme saved in the user's settings (database). */
export function useThemeSync(pref: ThemePref | undefined) {
  useEffect(() => {
    if (!pref) return;
    applyTheme(pref);
    if (pref !== "system") return;
    const mq = matchMedia("(prefers-color-scheme: light)");
    const onChange = () => applyTheme("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [pref]);
}
