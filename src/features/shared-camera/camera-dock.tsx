"use client";

import { AnimatePresence, motion } from "motion/react";
import {
  ArrowsCounterClockwiseIcon,
  CrosshairSimpleIcon,
  FlashlightIcon,
  MagnifyingGlassPlusIcon,
  SunDimIcon,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";

export type DockPanel = "ev" | "zoom" | null;

interface Range {
  min: number;
  max: number;
  step: number;
}

const SPRING = { type: "spring", stiffness: 420, damping: 34, mass: 0.8 } as const;
export const fmtEv = (value: number) =>
  `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toFixed(1)}`;

/** Shared on-preview camera controls used by the barcode and OCR scanners. */
export function CameraDock({
  panel,
  onPanel,
  exposure,
  evRange,
  onEv,
  canFocus,
  onRefocus,
  torch,
  canTorch,
  onTorch,
  zoom,
  zoomRange,
  onZoom,
  canZoom = true,
  lensCount,
  onLens,
  extraControl,
}: {
  panel: DockPanel;
  onPanel: (panel: DockPanel) => void;
  exposure: number;
  evRange: Range | null;
  onEv: (value: number) => void;
  canFocus: boolean;
  onRefocus: () => void;
  torch: boolean;
  canTorch: boolean;
  onTorch: () => void;
  zoom: number;
  zoomRange: Range;
  onZoom: (value: number) => void;
  canZoom?: boolean;
  lensCount: number;
  onLens: () => void;
  extraControl?: ReactNode;
}) {
  const toggle = (next: "ev" | "zoom") => onPanel(panel === next ? null : next);
  const stops = [1, 2, 3, 4].filter((value) => value >= zoomRange.min && value <= zoomRange.max);

  return (
    <div className="sx-dock" data-ctl>
      <AnimatePresence initial={false}>
        {panel === "ev" && evRange && (
          <motion.div
            key="ev"
            className="sx-ruler-panel"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={SPRING}
          >
            <div className="sx-ruler-head">
              <span className="sx-ruler-k">Exposure</span>
              <output className="sx-ruler-v">{fmtEv(exposure)} EV</output>
              <button type="button" className="sx-ruler-btn" onClick={() => onEv(0)}>
                0
              </button>
            </div>
            <input
              type="range"
              className="sx-ruler"
              min={evRange.min}
              max={evRange.max}
              step={evRange.step}
              value={exposure}
              aria-label="Exposure"
              onChange={(event) => onEv(Number(event.target.value))}
            />
          </motion.div>
        )}
        {panel === "zoom" && canZoom && (
          <motion.div
            key="zoom"
            className="sx-ruler-panel"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={SPRING}
          >
            <div className="sx-ruler-head">
              <span className="sx-ruler-k">Zoom</span>
              <output className="sx-ruler-v">{zoom.toFixed(1)}x</output>
              <span className="sx-ruler-stops">
                {stops.map((value) => (
                  <button
                    key={value}
                    type="button"
                    className="sx-ruler-btn"
                    onClick={() => onZoom(value)}
                  >
                    {value}x
                  </button>
                ))}
              </span>
            </div>
            <input
              type="range"
              className="sx-ruler"
              min={zoomRange.min}
              max={zoomRange.max}
              step={zoomRange.step}
              value={zoom}
              aria-label="Zoom"
              onChange={(event) => onZoom(Number(event.target.value))}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <div className="sx-dock-row" role="toolbar" aria-label="Camera controls">
        {canFocus && (
          <button type="button" className="sx-cd" onClick={onRefocus}>
            <CrosshairSimpleIcon size={18} aria-hidden />
            <span className="sx-cd-k">Focus</span>
          </button>
        )}
        {evRange && (
          <button
            type="button"
            className={`sx-cd${panel === "ev" ? " is-on" : ""}`}
            onClick={() => toggle("ev")}
            aria-expanded={panel === "ev"}
          >
            <SunDimIcon size={18} aria-hidden />
            <span className="sx-cd-k">EV</span>
            <span className="sx-cd-v">{fmtEv(exposure)}</span>
          </button>
        )}
        {canZoom && (
          <button
            type="button"
            className={`sx-cd${panel === "zoom" ? " is-on" : ""}`}
            onClick={() => toggle("zoom")}
            aria-expanded={panel === "zoom"}
          >
            <MagnifyingGlassPlusIcon size={18} aria-hidden />
            <span className="sx-cd-k">Zoom</span>
            <span className="sx-cd-v">{zoom.toFixed(1)}x</span>
          </button>
        )}
        {canTorch && (
          <button
            type="button"
            className={`sx-cd${torch ? " is-on" : ""}`}
            onClick={onTorch}
            aria-pressed={torch}
          >
            <FlashlightIcon size={18} weight={torch ? "fill" : "regular"} aria-hidden />
            <span className="sx-cd-k">Light</span>
          </button>
        )}
        {lensCount > 1 && (
          <button type="button" className="sx-cd" onClick={onLens}>
            <ArrowsCounterClockwiseIcon size={18} aria-hidden />
            <span className="sx-cd-k">Lens</span>
          </button>
        )}
        {extraControl}
      </div>
    </div>
  );
}
