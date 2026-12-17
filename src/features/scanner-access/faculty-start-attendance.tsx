"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LockSimpleOpenIcon, ArrowLeftIcon } from "@phosphor-icons/react";
import { CollegeMark } from "@/features/brand/brand";
import { useSxTheme } from "@/features/shared-camera/use-sx-theme";
import "@/features/student-id-ocr/scan.css";
import "@/features/student-verification/verification.css";

export function FacultyStartAttendance({
  classId,
  classTitle,
  courseCode,
  room,
  editToken,
}: {
  classId: string;
  classTitle: string;
  courseCode: string | null;
  room: string | null;
  editToken: string;
}) {
  const router = useRouter();
  const { theme } = useSxTheme();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function openAndStart() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/v1/faculty/classes/${classId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-Class-Edit-Token": editToken,
        },
        body: JSON.stringify({ state: "open" }),
      });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.error?.message ?? "Could not open attendance for this class.");
      }
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not open attendance.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <div className="sx verify-theme" data-theme={theme ?? undefined}>
      <div className="sx-main verify-page-shell">
        <header className="verify-bar">
          <div className="sx-brand">
            <CollegeMark size="sm" />
            <div>
              <h1 className="sx-title">{classTitle}</h1>
              <p className="sx-sub">
                {[courseCode, room].filter(Boolean).join(" · ") || "Scheduled class session"}
              </p>
            </div>
          </div>
          <Link className="sx-secondary" href="/faculty">
            <ArrowLeftIcon size={16} aria-hidden />
            Back
          </Link>
        </header>

        <section className="verify-panel">
          <p className="result-heading">Attendance is currently scheduled (not open yet).</p>
          <p className="result-subtext">
            Open attendance now to unlock the Barcode &amp; OCR camera immediately for this class.
          </p>
          {error && (
            <p className="error-message" role="alert">
              {error}
            </p>
          )}
          <button
            type="button"
            className="sx-primary verify-submit"
            disabled={pending}
            onClick={() => void openAndStart()}
          >
            <LockSimpleOpenIcon size={18} aria-hidden />
            {pending ? "Opening attendance…" : "Open attendance & start scanner"}
          </button>
        </section>
      </div>
    </div>
  );
}
