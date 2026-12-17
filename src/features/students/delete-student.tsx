"use client";
import { useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { StudentRecordSchema } from "./contracts";

const Context = z.object({
  student: StudentRecordSchema,
  attendanceCount: z.number().int().nonnegative(),
});

export function DeleteStudent({ studentId }: { studentId: string }) {
  const router = useRouter();
  const busy = useRef(false);
  const [context, setContext] = useState<z.infer<typeof Context> | null>(null);
  const [action, setAction] = useState<"archive" | "permanent">("archive");
  const [name, setName] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [unknown, setUnknown] = useState(false);
  const validationId = useId();
  const [submitted, setSubmitted] = useState(false);

  const nameInvalid = submitted && name !== context?.student.fullName;
  const confirmationInvalid = submitted && confirmation !== "delete";

  async function load(checking = false) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/v1/faculty/students/${studentId}`, { cache: "no-store" });
      if (checking && response.status === 404) {
        router.push("/faculty/students");
        router.refresh();
        return;
      }
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Could not check this student.");
      const result = Context.parse(body.data);
      if (checking && action === "archive" && result.student.archivedAt) {
        setUnknown(false);
        router.refresh();
      } else {
        setUnknown(false);
        setName("");
        setConfirmation("");
      }
      setContext(result);
      setSubmitted(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not check this student. Try again.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      busy.current ||
      unknown ||
      !context ||
      (action === "archive" && context.student.archivedAt)
    ) {
      return;
    }
    setSubmitted(true);
    if (name !== context.student.fullName || confirmation !== "delete") {
      const inputs = event.currentTarget.querySelectorAll<HTMLInputElement>(
        'input:not([type="radio"])',
      );
      (name !== context.student.fullName ? inputs[0] : inputs[1])?.focus();
      return;
    }
    busy.current = true;
    setPending(true);
    setError("");
    let uncertain = false;
    try {
      const response = await fetch(`/api/v1/faculty/students/${studentId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          studentName: name,
          confirmation,
          editToken: context.student.editToken,
          attendanceCount: context.attendanceCount,
        }),
      });
      if (response.status >= 500 || response.status === 408) uncertain = true;
      const body = await response.json();
      if (!response.ok) {
        if (response.status === 409) {
          setContext(null);
          setName("");
          setConfirmation("");
        }
        setError(body.error?.message ?? "Deletion could not be confirmed.");
        return;
      }
      const result = z
        .object({ data: z.object({ status: z.enum(["archived", "deleted"]) }) })
        .parse(body);
      router.push(
        result.data.status === "archived" ? "/faculty/students?view=archived" : "/faculty/students",
      );
      router.refresh();
    } catch {
      uncertain = true;
      setError(
        "Deletion could not be confirmed. Check the current student before another attempt.",
      );
    } finally {
      setUnknown(uncertain);
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <details
      className="website-panel member-delete"
      onToggle={(event) => {
        if (event.currentTarget.open && !context && !unknown) void load();
      }}
    >
      <summary className="website-link">Archive or delete student</summary>
      <form className="website-form" onSubmit={submit} noValidate>
        {context && (
          <>
            <p>
              <strong>{context.student.fullName}</strong> · USN {context.student.usn ?? "None"} ·
              Student ID {context.student.studentId}
            </p>
            <fieldset disabled={pending || unknown}>
              <legend>Choose what happens</legend>
              <label className="website-checkbox">
                <input
                  type="radio"
                  name="deletion-action"
                  checked={action === "archive"}
                  disabled={Boolean(context.student.archivedAt)}
                  onChange={() => setAction("archive")}
                />
                <span>
                  Archive student. Keep their identifiers and all attendance. Stop verification and
                  new check-ins.
                </span>
              </label>
              <label className="website-checkbox">
                <input
                  type="radio"
                  name="deletion-action"
                  checked={action === "permanent"}
                  onChange={() => setAction("permanent")}
                />
                <span>
                  Delete permanently. Remove the student and all their attendance. USN and Student
                  ID can be reused.
                </span>
              </label>
              <p className={action === "permanent" ? "website-error" : "website-muted"}>
                {context.attendanceCount} attendance record(s) will be{" "}
                {action === "permanent"
                  ? "permanently deleted. Past class counts will change. This cannot be undone."
                  : "retained."}
              </p>
              <label>
                Type the student name exactly
                <input
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={160}
                  value={name}
                  placeholder={`Enter ${context.student.fullName}`}
                  aria-invalid={nameInvalid}
                  aria-describedby={nameInvalid ? `${validationId}-name` : undefined}
                  required
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              {nameInvalid && (
                <p className="website-error" id={`${validationId}-name`} role="alert">
                  The student name does not match. Type it exactly as shown.
                </p>
              )}
              <label>
                Type delete to confirm
                <input
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={confirmation}
                  placeholder="Type delete"
                  aria-invalid={confirmationInvalid}
                  aria-describedby={
                    confirmationInvalid ? `${validationId}-confirmation` : undefined
                  }
                  required
                  onChange={(e) => setConfirmation(e.target.value)}
                />
              </label>
              {confirmationInvalid && (
                <p className="website-error" id={`${validationId}-confirmation`} role="alert">
                  Type delete in lowercase to confirm.
                </p>
              )}
            </fieldset>
            <button
              className="sx-primary website-action"
              disabled={
                pending || unknown || (action === "archive" && Boolean(context.student.archivedAt))
              }
            >
              {pending
                ? "Working…"
                : action === "archive"
                  ? "Archive student"
                  : "Delete student permanently"}
            </button>
          </>
        )}
        {unknown && (
          <p role="status">Deletion unconfirmed. Check the current student before continuing.</p>
        )}
        {(!context || unknown) && (
          <button
            className="sx-secondary website-action"
            type="button"
            disabled={pending}
            onClick={() => void load(unknown)}
          >
            {pending ? "Checking…" : "Check current student"}
          </button>
        )}
        {error && (
          <p className="website-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </details>
  );
}
