"use client";
import { animate } from "motion/react";
import { XIcon } from "@phosphor-icons/react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  type ReactNode,
} from "react";

const CloseContext = createContext<(() => void) | null>(null);

export function useDialogClose(): () => void {
  return useContext(CloseContext) ?? (() => undefined);
}

const ease = [0.32, 0.72, 0, 1] as const;
const reduced = () =>
  typeof window.matchMedia !== "function" ||
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function RosterDialog({
  title,
  label,
  children,
  onCancel,
  disabled = false,
  returnFocus,
  tone = "default",
}: {
  title: string;
  label: string;
  children: ReactNode;
  onCancel: () => void;
  disabled?: boolean;
  returnFocus?: HTMLElement | null;
  tone?: "default" | "danger";
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const closing = useRef(false);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current!;
    const trigger =
      returnFocus ??
      (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    element.showModal();
    heading.current?.focus({ preventScroll: true });
    if (!reduced()) {
      animate(element, { opacity: [0, 1], y: [18, 0], scale: [0.96, 1] }, { duration: 0.28, ease });
      animate(element, { "--dialog-fade": [0, 1] }, { duration: 0.28, ease: "easeOut" });
    }
    return () => {
      element.close();
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [returnFocus]);

  const requestClose = useCallback(() => {
    if (closing.current) return;
    const element = dialog.current;
    if (!element || reduced()) return onCancel();
    closing.current = true;
    const finish = () => {
      closing.current = false;
      onCancel();
    };
    animate(element, { opacity: 0, y: 10, scale: 0.97 }, { duration: 0.18, ease }).then(finish);
    animate(element, { "--dialog-fade": 0 }, { duration: 0.18 });
  }, [onCancel]);

  return (
    <CloseContext.Provider value={requestClose}>
      <dialog
        ref={dialog}
        className={`roster-dialog${tone === "danger" ? " is-danger" : ""}`}
        aria-label={label}
        aria-modal="true"
        data-lenis-prevent
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          const controls = [
            ...event.currentTarget.querySelectorAll<HTMLElement>(
              'button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])',
            ),
          ].filter((element) => element.getClientRects().length > 0);
          const first = controls[0];
          const last = controls.at(-1);
          if (!first || !last) {
            event.preventDefault();
            return;
          }
          if (
            event.shiftKey &&
            (document.activeElement === first || document.activeElement === heading.current)
          ) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }}
        onCancel={(event) => {
          event.preventDefault();
          if (!disabled) requestClose();
        }}
      >
        <header className="roster-dialog-header">
          <h2 ref={heading} id={titleId} tabIndex={-1}>
            {title}
          </h2>
          <button
            className="btn btn-secondary btn-icon roster-dialog-close"
            type="button"
            disabled={disabled}
            onClick={requestClose}
            aria-label="Close dialog"
          >
            <XIcon size={18} aria-hidden />
          </button>
        </header>
        <div className="roster-dialog-body">{children}</div>
      </dialog>
    </CloseContext.Provider>
  );
}
