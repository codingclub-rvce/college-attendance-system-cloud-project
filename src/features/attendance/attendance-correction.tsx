"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowCounterClockwiseIcon, ProhibitIcon } from "@phosphor-icons/react";
import { CorrectionResult } from "./correction-contracts";
import { Button } from "@/features/faculty-ui/button";
import { RosterDialog, useDialogClose } from "@/features/students/roster-dialog";

function CorrectionForm({
  attendanceId,
  nextState,
  editToken,
  student,
  pending,
  error,
  onSubmit,
}: {
  attendanceId: string;
  nextState: "recorded" | "voided";
  editToken: string;
  student: string;
  pending: boolean;
  error: string;
  onSubmit: (reason: string) => void;
}) {
  const close = useDialogClose();
  const reasonId = useId();
  const [reason, setReason] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const voiding = nextState === "voided";
  const missingReason = submitted && !reason.trim();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (!reason.trim()) return;
    onSubmit(reason.trim());
  }

  return (
    <form
      className="website-form"
      onSubmit={submit}
      data-attendance-id={attendanceId}
      data-token={editToken}
    >
      <p className="website-muted">
        {voiding
          ? `Void attendance check-in for ${student}. Voided rows are excluded from active attendance counts and kept for audit history.`
          : `Restore attendance check-in for ${student}.`}
      </p>
      <label htmlFor={reasonId}>
        Reason for audit log
        <input
          id={reasonId}
          name="reason"
          type="text"
          maxLength={500}
          placeholder={
            voiding ? "e.g. Duplicate scan or wrong section" : "e.g. Verified present in lab"
          }
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          aria-invalid={missingReason}
        />
      </label>
      {missingReason && (
        <p className="website-error" role="alert">
          Enter a reason for this attendance change.
        </p>
      )}
      {error && (
        <p className="website-error" role="alert">
          {error}
        </p>
      )}
      <div className="roster-dialog-actions">
        <Button type="button" onClick={close}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant={voiding ? "danger" : "primary"}
          icon={voiding ? ProhibitIcon : ArrowCounterClockwiseIcon}
          disabled={pending}
          busy={pending}
        >
          {voiding ? "Void check-in" : "Restore check-in"}
        </Button>
      </div>
    </form>
  );
}

export function AttendanceCorrection({
  id,
  state,
  editToken,
  student,
}: {
  id: string;
  state: "recorded" | "voided";
  editToken: string;
  student: string;
}) {
  const router = useRouter();
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);

  const nextState = state === "recorded" ? "voided" : "recorded";

  async function submitReason(reason: string) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/v1/faculty/attendance/${id}/state`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state: nextState, reason, editToken }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Attendance change failed.");
      const result = CorrectionResult.safeParse(body.data);
      if (!result.success) throw new Error("Attendance change could not be confirmed.");
      setTrigger(null);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Attendance change could not be saved.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="roster-action"
        onClick={(event) => {
          setError("");
          setTrigger(event.currentTarget);
        }}
      >
        {state === "recorded" ? "Void" : "Restore"}
      </button>
      {trigger && (
        <RosterDialog
          title={state === "recorded" ? "Void attendance" : "Restore attendance"}
          label={`${state === "recorded" ? "Void" : "Restore"} attendance for ${student}`}
          onCancel={() => setTrigger(null)}
          returnFocus={trigger}
        >
          <CorrectionForm
            attendanceId={id}
            nextState={nextState}
            editToken={editToken}
            student={student}
            pending={pending}
            error={error}
            onSubmit={submitReason}
          />
        </RosterDialog>
      )}
    </>
  );
}
