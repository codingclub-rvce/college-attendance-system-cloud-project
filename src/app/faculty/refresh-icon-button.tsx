"use client";

import { ArrowsClockwiseIcon } from "@phosphor-icons/react";
import { motion, useAnimate } from "motion/react";
import { useEffect } from "react";

export function RefreshIconButton({
  label,
  pending,
  onClick,
}: {
  label: string;
  pending: boolean;
  onClick: () => void;
}) {
  const [scope, animate] = useAnimate<HTMLSpanElement>();
  useEffect(() => {
    const icon = scope.current;
    if (!pending || !icon || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
      return;
    const spin = animate(
      icon,
      { rotate: [0, 360] },
      { duration: 0.8, ease: "linear", repeat: Infinity },
    );
    return () => {
      spin.stop();
      void animate(icon, { rotate: 360 }, { duration: 0.3, ease: "easeOut" }).then(() => {
        void animate(icon, { rotate: 0 }, { duration: 0 });
      });
    };
  }, [animate, pending, scope]);
  return (
    <motion.button
      type="button"
      className="roster-action admin-refresh-icon"
      aria-label={label}
      title={pending ? "Refreshing…" : label}
      disabled={pending}
      aria-busy={pending}
      onClick={onClick}
      whileTap={pending ? undefined : { scale: 0.92 }}
      whileHover={pending ? undefined : { y: -1 }}
      transition={{ type: "spring", stiffness: 520, damping: 30 }}
    >
      <span ref={scope} className="admin-refresh-glyph">
        <ArrowsClockwiseIcon size={20} aria-hidden />
      </span>
    </motion.button>
  );
}
