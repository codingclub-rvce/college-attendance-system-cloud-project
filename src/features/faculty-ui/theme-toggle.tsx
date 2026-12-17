"use client";

import { AnimatePresence, motion } from "motion/react";
import { MoonIcon, SunIcon } from "@phosphor-icons/react";
import { useEffect, useLayoutEffect } from "react";
import { useSxTheme } from "@/features/shared-camera/use-sx-theme";

/**
 * Dark and light switch for the faculty portal. The choice is saved with the same key as the
 * scanner pages, and applied to the page wrapper, whose tokens switch with `data-theme`.
 */
export function ThemeToggle() {
  const { theme, isDark, toggle } = useSxTheme();
  // Apply the saved choice before the first paint, and never clear it while the hook is still
  // reading storage, so the page does not flash dark when the theme is light.
  useLayoutEffect(() => {
    const root = document.querySelector<HTMLElement>(".website");
    if (!root) return;
    try {
      const saved = localStorage.getItem("sx-theme");
      if (saved === "light" || saved === "dark") root.dataset.theme = saved;
    } catch {
      // Remembering the theme is a convenience only.
    }
  }, []);
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".website");
    if (root && theme) root.dataset.theme = theme;
  }, [theme]);
  return (
    <motion.button
      type="button"
      className="btn btn-secondary btn-icon theme-toggle"
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      title={isDark ? "Light theme" : "Dark theme"}
      onClick={toggle}
      whileTap={{ scale: 0.9 }}
      whileHover={{ y: -1 }}
      transition={{ type: "spring", stiffness: 500, damping: 28 }}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={isDark ? "sun" : "moon"}
          className="btn-glyph"
          initial={{ rotate: -90, scale: 0.4, opacity: 0 }}
          animate={{ rotate: 0, scale: 1, opacity: 1 }}
          exit={{ rotate: 90, scale: 0.4, opacity: 0 }}
          transition={{ type: "spring", stiffness: 380, damping: 22 }}
        >
          {isDark ? (
            <SunIcon size={18} weight="bold" aria-hidden />
          ) : (
            <MoonIcon size={18} weight="bold" aria-hidden />
          )}
        </motion.span>
      </AnimatePresence>
    </motion.button>
  );
}
