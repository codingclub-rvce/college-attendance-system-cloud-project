"use client";

import { AsciiReveal, AsciiSkeleton } from "ascii-reveal";
import { stagger, useAnimate } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { RefreshIconButton } from "./refresh-icon-button";

export type LoadingShape = "cards" | "students" | "report" | "profile" | "form" | "login";

function Block({
  width = "100%",
  height = 44,
  seed = 1,
  rows = 2,
}: {
  width?: string | number;
  height?: number;
  seed?: number;
  rows?: number;
}) {
  return <AsciiSkeleton variant="dither" rows={rows} width={width} height={height} seed={seed} />;
}

function Line({
  width = "24ch",
  seed = 1,
  title = false,
}: {
  width?: string;
  seed?: number;
  title?: boolean;
}) {
  return (
    <AsciiSkeleton
      variant="dither"
      lines={1}
      widths={[width]}
      seed={seed}
      className={title ? "skel-line skel-title" : "skel-line"}
    />
  );
}

function Lines({ widths, seed = 1 }: { widths: string[]; seed?: number }) {
  return (
    <AsciiSkeleton
      variant="dither"
      lines={widths.length}
      widths={widths}
      seed={seed}
      className="skel-line"
    />
  );
}

function SkelTable({
  template,
  head,
  cells,
  rows,
}: {
  template: string;
  head: string[];
  cells: string[][];
  rows: number;
}) {
  return (
    <div className="skel-tablebox">
      <div className="skel-tr skel-th" style={{ gridTemplateColumns: template }}>
        {head.map((width, column) => (
          <Line key={column} width={width} seed={column} />
        ))}
      </div>
      {Array.from({ length: rows }, (_, row) => (
        <div className="skel-tr" key={row} style={{ gridTemplateColumns: template }}>
          {cells.map((widths, column) => (
            <Lines key={column} widths={widths} seed={row * 7 + column} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function FacultyLoading({
  message,
  shape = "students",
}: {
  message: string;
  shape?: LoadingShape;
}) {
  return (
    <div className="admin-loading" role="status" aria-busy="true">
      <p className="sr-only">{message}</p>
      <div className="skel-stack" aria-hidden="true">
        {shape === "cards" && (
          <>
            <div className="skel-row">
              <Block width={340} height={56} />
              <Block width={190} height={52} seed={3} />
            </div>
            <div className="skel-event-grid">
              {[0, 1].map((n) => (
                <div className="skel-event" key={n}>
                  <div className="skel-event-head">
                    <Line title width="18ch" seed={n} />
                    <Block width={76} height={30} seed={n + 6} />
                  </div>
                  <div className="skel-event-meta">
                    {[0, 1, 2, 3].map((m) => (
                      <div key={m}>
                        <Line width="10ch" seed={n + m} />
                        <Line width="20ch" seed={n + m + 2} />
                      </div>
                    ))}
                  </div>
                  <div className="skel-event-actions">
                    <Block width="38%" height={52} seed={n + 9} />
                    <Block width="22%" height={52} seed={n + 10} />
                    <Block width="28%" height={52} seed={n + 11} />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
        {shape === "students" && (
          <>
            <div className="skel-row">
              <Block width={260} height={44} />
              <Block width={260} height={44} seed={3} />
            </div>
            <div className="skel-row">
              <Block width="100%" height={48} seed={5} />
            </div>
            <SkelTable
              template="1.2fr 1.4fr 1.8fr 0.9fr 1fr"
              head={["8ch", "12ch", "12ch", "8ch", "8ch"]}
              rows={8}
              cells={[["14ch"], ["12ch", "20ch"], ["24ch"], ["12ch"], ["14ch", "13ch"]]}
            />
          </>
        )}
        {shape === "report" && (
          <>
            <div className="skel-row">
              <Block width="100%" height={48} seed={5} />
            </div>
            <div className="skel-grid">
              {[0, 1, 2].map((n) => (
                <div className="skel-card" key={n}>
                  <Line width="16ch" seed={n} />
                  <Line title width="6ch" seed={n + 3} />
                </div>
              ))}
            </div>
            <SkelTable
              template="1.2fr 1.4fr 1.2fr 1.3fr 1.1fr 1fr"
              head={["8ch", "8ch", "12ch", "14ch", "12ch", "10ch"]}
              rows={7}
              cells={[["14ch", "11ch"], ["20ch"], ["18ch"], ["9ch", "20ch"], ["12ch"], ["10ch"]]}
            />
          </>
        )}
        {shape === "profile" && (
          <>
            <div className="skel-row">
              <Block width={170} height={44} />
              <Block width={260} height={44} seed={3} />
            </div>
            <div className="skel-card">
              <Line title width="22ch" seed={2} />
              <div className="skel-grid">
                {[0, 1, 2].map((n) => (
                  <Lines
                    key={n}
                    widths={["10ch", "22ch", "12ch", "18ch", "11ch", "24ch"]}
                    seed={n + 3}
                  />
                ))}
              </div>
            </div>
            <div className="skel-card">
              <Line width="16ch" seed={7} />
              <Lines widths={["40ch", "28ch"]} seed={8} />
            </div>
          </>
        )}
        {shape === "login" && (
          <div className="skel-col">
            <Line width="16ch" seed={1} />
            <Line title width="24ch" seed={2} />
            <Line width="32ch" seed={3} />
            <Block height={44} seed={4} />
            <Block height={44} seed={5} />
            <Block height={46} seed={6} />
          </div>
        )}
        {shape === "form" && (
          <>
            <div className="skel-row">
              <Block width={170} height={44} />
            </div>
            <div className="skel-card">
              <div className="skel-grid">
                {[0, 1, 2, 3, 4, 5].map((n) => (
                  <div className="skel-col" key={n}>
                    <Line width="12ch" seed={n} />
                    <Block height={44} seed={n + 2} />
                  </div>
                ))}
              </div>
              <Block width={150} height={44} seed={12} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const REFRESH_EVENT = "faculty:refresh";
const SKELETON_MS = 450;

export function announceRefresh() {
  window.dispatchEvent(new Event(REFRESH_EVENT));
}

export function FacultyBoot({ shape, children }: { shape: LoadingShape; children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const latest = useRef(children);
  const waiting = useRef<ReactNode | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    latest.current = children;
    if (waiting.current !== null && children !== waiting.current) {
      waiting.current = null;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setReady(true), reduced() ? 0 : SKELETON_MS);
    }
  }, [children]);

  useEffect(() => {
    timer.current = window.setTimeout(() => setReady(true), reduced() ? 0 : SKELETON_MS);
    function refresh() {
      waiting.current = latest.current;
      setReady(false);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        waiting.current = null;
        setReady(true);
      }, 5000);
    }
    window.addEventListener(REFRESH_EVENT, refresh);
    return () => {
      window.removeEventListener(REFRESH_EVENT, refresh);
      window.clearTimeout(timer.current);
    };
  }, []);

  return (
    <AsciiReveal preset="terminal" as="div" className="admin-boot" loading={!ready} shimmer={false}>
      {ready ? children : <FacultyLoading message="Loading…" shape={shape} />}
    </AsciiReveal>
  );
}

export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <AsciiReveal preset="terminal" as="div" className={className}>
      {children}
    </AsciiReveal>
  );
}

export function FacultyTransition({
  children,
  className,
}: {
  children: ReactNode;
  className: string;
}) {
  const [scope, animate] = useAnimate<HTMLDivElement>();
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (preference.matches || !scope.current) return;
    const transition = animate(
      Array.from(scope.current.children),
      { opacity: [0, 1] },
      { duration: 0.35, delay: stagger(0.05), ease: "easeOut" },
    );
    const finish = () => {
      if (preference.matches) transition.complete();
    };
    preference.addEventListener("change", finish);
    return () => {
      preference.removeEventListener("change", finish);
      transition.complete();
    };
  }, [animate, scope]);
  return (
    <div ref={scope} className={className}>
      {children}
    </div>
  );
}

export function RefreshFaculty() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  useEffect(() => {
    if (pending) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible" || !document.hasFocus()) return;
      if (
        document.querySelector(
          'dialog[open], .report-field-menu[data-state="open"], [aria-busy="true"], details[open]:is([data-admin-refresh-protect], .website-scanner-controls, .event-delete)',
        )
      )
        return;
      if (
        document.activeElement?.closest(
          ".website-admin :is(form, input, select, textarea, button, .pagination, .tabs, [contenteditable])",
        )
      )
        return;
      startTransition(() => router.refresh());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [pending, router]);
  return (
    <RefreshIconButton
      label="Refresh results"
      pending={pending}
      onClick={() => {
        announceRefresh();
        startTransition(() => router.refresh());
      }}
    />
  );
}

export function FacultyScroll() {
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let lenis: Lenis | undefined;
    function syncScroll() {
      lenis?.destroy();
      lenis = preference.matches
        ? undefined
        : new Lenis({
            autoRaf: true,
            lerp: 0.12,
            stopInertiaOnNavigate: true,
            prevent: (element) => Boolean(element.closest("[data-lenis-prevent], dialog")),
          });
    }
    syncScroll();
    preference.addEventListener("change", syncScroll);
    return () => {
      preference.removeEventListener("change", syncScroll);
      lenis?.destroy();
    };
  }, []);
  return null;
}
