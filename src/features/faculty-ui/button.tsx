"use client";

import Link, { type LinkProps } from "next/link";
import { CircleNotchIcon, type Icon } from "@phosphor-icons/react";
import { motion, type HTMLMotionProps } from "motion/react";
import type { ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "danger" | "danger-quiet";
/** How the icon moves when its button is hovered. */
export type IconFx = "left" | "right" | "up" | "down" | "spin" | "pop" | "wiggle";

const press = { type: "spring", stiffness: 520, damping: 30 } as const;
const MotionLink = motion.create(Link);

const buttonVariants = { rest: { scale: 1 }, tap: { scale: 0.97 } };
function Glyph({ icon: IconComponent, busy = false }: GlyphProps) {
  if (busy)
    return (
      <motion.span
        className="btn-glyph"
        aria-hidden
        animate={{ rotate: 360 }}
        transition={{ duration: 0.8, ease: "linear", repeat: Infinity }}
      >
        <CircleNotchIcon size={16} weight="bold" />
      </motion.span>
    );
  if (!IconComponent) return null;
  return (
    <span className="btn-glyph" aria-hidden>
      <IconComponent size={16} weight="bold" />
    </span>
  );
}

/** Starts the colour fill at the point where the pointer touched the button. */
function fillFrom(event: { currentTarget: HTMLElement; clientX: number; clientY: number }) {
  const box = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty("--fx", `${event.clientX - box.left}px`);
  event.currentTarget.style.setProperty("--fy", `${event.clientY - box.top}px`);
}

interface GlyphProps {
  icon?: Icon;
  /** Kept for call sites; icons no longer move. */
  fx?: IconFx;
  /** Shows a spinner in place of the icon while an action runs. */
  busy?: boolean;
}

/** One button look for the whole faculty portal, with an optional icon. */
export function Button({
  variant = "secondary",
  className = "",
  disabled,
  icon,
  fx,
  busy,
  children,
  ...props
}: Omit<HTMLMotionProps<"button">, "variants" | "children"> & {
  variant?: ButtonVariant;
  children?: ReactNode;
} & GlyphProps) {
  void fx;
  return (
    <motion.button
      {...props}
      disabled={disabled}
      className={`btn btn-${variant} ${className}`}
      variants={buttonVariants}
      initial="rest"
      onPointerEnter={fillFrom}
      onPointerLeave={fillFrom}
      whileTap={disabled ? undefined : "tap"}
      transition={press}
    >
      <Glyph icon={icon} busy={busy} />
      {children}
    </motion.button>
  );
}

export function ButtonLink({
  variant = "secondary",
  className = "",
  children,
  icon,
  fx,
  ...props
}: LinkProps &
  Pick<React.AnchorHTMLAttributes<HTMLAnchorElement>, "target" | "rel"> & {
    variant?: ButtonVariant;
    className?: string;
    children: ReactNode;
  } & GlyphProps) {
  void fx;
  return (
    <MotionLink
      {...props}
      className={`btn btn-${variant} ${className}`}
      variants={buttonVariants}
      initial="rest"
      onPointerEnter={fillFrom}
      onPointerLeave={fillFrom}
      whileTap="tap"
      transition={press}
    >
      <Glyph icon={icon} />
      {children}
    </MotionLink>
  );
}
