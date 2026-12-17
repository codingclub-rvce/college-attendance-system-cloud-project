"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/features/faculty-ui/button";
import { ArchiveIcon, ArrowCounterClockwiseIcon, CalendarPlusIcon } from "@phosphor-icons/react";

export function CourseActions({ courseId, archived }: { courseId: string; archived: boolean }) {
  const router = useRouter();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function regenerate() {
    if (busy.current || archived) return;
    busy.current = true;
    setPending(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/v1/faculty/courses/${courseId}/generate`, {
        method: "POST",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Could not generate sessions.");
      setMessage(
        body.data.created > 0
          ? `Added ${body.data.created} missing class session${body.data.created === 1 ? "" : "s"}.`
          : "All weekly sessions for this term are already scheduled.",
      );
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not generate sessions.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  async function toggleArchive() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/v1/faculty/courses/${courseId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archived: !archived }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Could not update course.");
      setMessage(!archived ? "Course archived." : "Course restored.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update course.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <div className="stack-tight">
      <div className="website-inline-actions">
        {!archived && (
          <Button
            type="button"
            icon={CalendarPlusIcon}
            disabled={pending}
            busy={pending}
            onClick={() => void regenerate()}
          >
            Sync weekly sessions
          </Button>
        )}
        <Button
          type="button"
          variant={archived ? "primary" : "danger-quiet"}
          icon={archived ? ArrowCounterClockwiseIcon : ArchiveIcon}
          disabled={pending}
          onClick={() => void toggleArchive()}
        >
          {archived ? "Restore course" : "Archive course"}
        </Button>
      </div>
      {error && (
        <p className="website-error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="website-status" role="status">
          {message}
        </p>
      )}
    </div>
  );
}
