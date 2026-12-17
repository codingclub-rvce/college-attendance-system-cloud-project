"use client";
import { AsciiSkeleton } from "ascii-reveal";
import { motion } from "motion/react";
const SPRING = { type: "spring", stiffness: 420, damping: 34, mass: 0.8 } as const;

export type EngineChoice = "phone" | "server";

/** Where cards are read: on this phone (GPU when it can) or on the server. */
export function EngineSwitch({
  value,
  phoneLabel,
  onChange,
}: {
  value: EngineChoice;
  phoneLabel: string;
  onChange: (v: EngineChoice) => void;
}) {
  const options: { value: EngineChoice; label: string }[] = [
    { value: "phone", label: phoneLabel },
    { value: "server", label: "Server" },
  ];
  return (
    <div className="sx-seg" role="radiogroup" aria-label="Read cards on">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            className="sx-seg-btn"
            onClick={() => onChange(o.value)}
          >
            {active && (
              <motion.span layoutId="sx-engine-pill" className="sx-seg-pill" transition={SPRING} />
            )}
            <span className="sx-seg-text">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

const STAGE_LABEL = {
  download: "Downloading model",
  runtime: "Starting runtime",
  start: "Preparing engine",
} as const;

/**
 * Start-up progress for on-phone recognition: a terminal skeleton, a stage label and a bar.
 * Not a dialog; it sits on the preview and the camera keeps working underneath.
 */
export function EngineLoad({
  pct,
  stage,
  compact,
}: {
  pct: number;
  stage: keyof typeof STAGE_LABEL;
  compact?: boolean;
}) {
  const value = Math.round(Math.min(100, Math.max(0, pct)));
  return (
    <div className={`sx-load${compact ? " is-compact" : ""}`} role="status" aria-live="polite">
      {!compact && (
        <AsciiSkeleton
          variant="terminal"
          lines={3}
          widths={["28ch", "20ch", "24ch"]}
          className="sx-load-skel"
          aria-hidden="true"
        />
      )}
      <p className="sx-load-line">
        <span>{STAGE_LABEL[stage]}</span>
        <span className="sx-load-pct">{value}%</span>
      </p>
      <div
        className="sx-load-bar"
        role="progressbar"
        aria-label="Loading recognition"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
      >
        <span style={{ transform: `scaleX(${value / 100})` }} />
      </div>
      {!compact && <p className="sx-load-note">Needed once; the browser keeps it afterwards.</p>}
    </div>
  );
}
