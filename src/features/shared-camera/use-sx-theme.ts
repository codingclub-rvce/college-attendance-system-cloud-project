"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

export type SxTheme = "light" | "dark";

const THEME_KEY = "sx-theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

const hasMatchMedia = () => typeof window.matchMedia === "function";

const subscribeScheme = (callback: () => void) => {
  if (!hasMatchMedia()) return () => {};
  const query = window.matchMedia(DARK_QUERY);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
};

function readTheme(): SxTheme | null {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

/**
 * The scanner theme: the saved choice, otherwise the system setting. `theme` is what to put in
 * `data-theme` (null follows the system through CSS); `isDark` is what the page looks like now.
 */
export function useSxTheme() {
  const [theme, setTheme] = useState<SxTheme | null>(null);
  const systemDark = useSyncExternalStore(
    subscribeScheme,
    () => (hasMatchMedia() ? window.matchMedia(DARK_QUERY).matches : true),
    () => true,
  );

  useEffect(() => {
    const saved = window.setTimeout(() => setTheme(readTheme()), 0);
    return () => window.clearTimeout(saved);
  }, []);

  const isDark = (theme ?? (systemDark ? "dark" : "light")) === "dark";
  const toggle = () => {
    const next: SxTheme = isDark ? "light" : "dark";
    setTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Remembering the theme is a convenience only.
    }
  };
  return { theme, isDark, toggle };
}
