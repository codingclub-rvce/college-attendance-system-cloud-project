"use client";

import { AsciiReveal, AsciiSkeleton } from "ascii-reveal";
import { AnimatePresence, motion } from "motion/react";
import { CheckIcon, RepeatIcon } from "@phosphor-icons/react";
import { sampleName, studentIdParts } from "./student-id-parts";

export interface Scan {
  id: number;
  value: string;
  time: string;
  meanProb: number;
  /** How the read was accepted: one confident read, two matching reads, or a photo. */
  how: string;
  /** Time of the first scan of this ID in the session, when this one is a repeat. */
  repeatOf: string | null;
}

const SPRING = { type: "spring", stiffness: 420, damping: 34, mass: 0.8 } as const;

/**
 * A small tag on the camera view: the ID just read, or "Reading" while a card is in view. No
 * canvas or ASCII animation here (it competes with the video on phones); the tag eases in and out
 * with a short fade and rise, and a new tag crosses over the old one instead of popping.
 */
export function CameraTag({ scan, reading }: { scan: Scan | null; reading: boolean }) {
  const repeat = scan?.repeatOf != null;
  const key = scan ? `read-${scan.id}` : reading ? "reading" : null;
  return (
    <AnimatePresence initial={false}>
      {key && (
        <motion.div
          key={key}
          className={`sx-tag-toast is-${scan ? (repeat ? "repeat" : "read") : "reading"}`}
          initial={{ opacity: 0, y: -8, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.98 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        >
          {scan ? (
            <>
              {repeat ? (
                <RepeatIcon size={15} weight="bold" />
              ) : (
                <CheckIcon size={15} weight="bold" />
              )}
              <b className="sx-tag-id">{scan.value}</b>
              {repeat && <span className="sx-tag-sub">Repeat</span>}
            </>
          ) : (
            <>
              <span className="sx-status-dot" aria-hidden="true" />
              <span className="sx-tag-sub">Reading</span>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export interface FocusPoint {
  key: number;
  x: number;
  y: number;
  state: "busy" | "done" | "none";
}

/** Square that marks where the camera was asked to focus, with the outcome in words. */
export function FocusRing({ point }: { point: FocusPoint | null }) {
  return (
    <AnimatePresence>
      {point && (
        <motion.div
          key={point.key}
          className={`sx-focus is-${point.state}`}
          style={{ left: `${point.x}%`, top: `${point.y}%` }}
          initial={{ opacity: 0, scale: 1.5 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={SPRING}
          aria-hidden="true"
        >
          <span className="sx-focus-label">
            {point.state === "busy"
              ? "Focusing"
              : point.state === "done"
                ? "Focused"
                : "Focus not adjustable"}
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * The latest scan. Resolves in with ascii-reveal's `dither` preset (shaded blocks sharpen into
 * the text), with the card frame drawn first. Keyed by scan, so every new card replays it.
 */
export function ScanCard({
  scan,
  total,
  reading,
}: {
  scan: Scan | null;
  total: number;
  reading: boolean;
}) {
  if (!scan) {
    return (
      <section className="sx-card is-empty" aria-labelledby="sx-card-h">
        <p id="sx-card-h" className="sx-eyebrow">
          {reading ? "Reading" : "Waiting for a card"}
        </p>
        <AsciiSkeleton
          variant="dither"
          lines={3}
          widths={["16ch", "11ch", "20ch"]}
          className="sx-card-skel"
          aria-hidden="true"
        />
        <p className="sx-note">
          Hold the front of a Student ID in the frame. Cards are read one after another; nothing is
          saved.
        </p>
      </section>
    );
  }
  const parts = studentIdParts(scan.value);
  const repeat = scan.repeatOf !== null;
  return (
    <AsciiReveal
      key={scan.id}
      as="section"
      preset="dither"
      className={`sx-card${repeat ? " is-repeat" : " is-new"}`}
      aria-labelledby="sx-card-h"
    >
      <div className="sx-card-in" data-ascii="surface">
        <div className="sx-card-head">
          <p id="sx-card-h" className="sx-eyebrow sx-card-state">
            {repeat ? (
              <RepeatIcon size={14} weight="bold" aria-hidden />
            ) : (
              <CheckIcon size={14} weight="bold" aria-hidden />
            )}
            {repeat ? `Repeat, first ${scan.repeatOf}` : "Read"}
          </p>
          <p className="sx-eyebrow sx-card-meta">
            <span className="sx-sr">Card number </span>#{String(total).padStart(2, "0")}{" "}
            <span aria-hidden="true">/</span> {scan.time}
          </p>
        </div>

        <p className="sx-id">{scan.value}</p>

        <div className="sx-person">
          <p className="sx-name">{sampleName(scan.value)}</p>
          <span className="sx-tag" data-ascii="fade">
            Sample
          </span>
        </div>

        {parts && (
          <dl className="sx-facts">
            <div>
              <dt>Joined</dt>
              <dd>{parts.year}</dd>
            </div>
            <div>
              <dt>Dept</dt>
              <dd title={parts.department ?? undefined}>{parts.code}</dd>
            </div>
            <div>
              <dt>Serial</dt>
              <dd>{parts.serial}</dd>
            </div>
          </dl>
        )}

        <p className="sx-note">
          {parts?.department ? `${parts.department}. ` : ""}
          Name is a placeholder until the student roster is connected. Enrollment not checked.
        </p>
      </div>
    </AsciiReveal>
  );
}

/** Every card read in this session, newest first. Each new row types in. */
export function SessionList({
  scans,
  onClear,
  onTop,
}: {
  scans: Scan[];
  onClear: () => void;
  onTop: () => void;
}) {
  const unique = new Set(scans.map((s) => s.value)).size;
  return (
    <section id="sx-session" className="sx-session" aria-labelledby="sx-session-h">
      <div className="sx-session-head">
        <h2 id="sx-session-h" className="sx-eyebrow">
          This session
        </h2>
        <p className="sx-count" aria-live="polite">
          <span className="sx-count-n">{unique}</span> {unique === 1 ? "card" : "cards"}
        </p>
        {scans.length > 0 && (
          <button type="button" className="sx-link" onClick={onClear}>
            Clear
          </button>
        )}
        <button type="button" className="sx-link" onClick={onTop}>
          Camera
        </button>
      </div>
      {scans.length === 0 ? (
        <AsciiSkeleton
          variant="dither"
          lines={2}
          widths={["24ch", "17ch"]}
          className="sx-card-skel"
          aria-hidden="true"
        />
      ) : (
        <ol className="sx-list" aria-label="Scanned cards, newest first">
          {scans.map((s) => (
            <AsciiReveal
              key={s.id}
              as="li"
              preset="terminal"
              className={s.repeatOf ? "is-repeat" : undefined}
            >
              <span className="sx-list-id">{s.value}</span>
              <span className="sx-list-name">
                {s.repeatOf ? `Repeat of ${s.repeatOf}` : sampleName(s.value)}
              </span>
              <span className="sx-list-time">{s.time}</span>
            </AsciiReveal>
          ))}
        </ol>
      )}
    </section>
  );
}
