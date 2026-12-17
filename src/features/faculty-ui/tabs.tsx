"use client";

import Link from "next/link";
import { LayoutGroup, motion } from "motion/react";
import { useId, useState } from "react";

const MotionLink = motion.create(Link);

export interface TabItem {
  href: string;
  label: string;
  active: boolean;
}

/**
 * Link tabs with a sliding highlight. The highlight moves as soon as a tab is pressed, before the
 * server has rendered the next page, so navigation feels immediate.
 */
export function TabNav({
  items,
  label,
  className = "",
}: {
  items: TabItem[];
  label: string;
  className?: string;
}) {
  const group = useId();
  const current = items.find((item) => item.active)?.href;
  const [pressed, setPressed] = useState<{ from?: string; to: string } | null>(null);
  // A pressed tab only counts until the page really changes.
  const shown = pressed && pressed.from === current ? pressed.to : current;

  return (
    <nav className={`tabs ${className}`} aria-label={label}>
      <LayoutGroup id={group}>
        {items.map((item) => (
          <MotionLink
            key={item.href}
            href={item.href}
            className="tab"
            aria-current={item.active ? "page" : undefined}
            data-shown={shown === item.href ? "true" : undefined}
            onClick={() => setPressed({ from: current, to: item.href })}
            whileTap={{ scale: 0.92 }}
            transition={{ type: "spring", bounce: 0.5, duration: 0.4 }}
          >
            {shown === item.href && (
              <motion.span
                layoutId="tab-highlight"
                className="tab-highlight"
                transition={{ type: "spring", bounce: 0.38, duration: 0.6 }}
              />
            )}
            <span className="tab-label">{item.label}</span>
          </MotionLink>
        ))}
      </LayoutGroup>
    </nav>
  );
}
