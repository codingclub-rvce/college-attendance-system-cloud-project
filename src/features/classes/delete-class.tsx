"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { DeleteClassInput } from "./delete-class-input";
import { Button } from "@/features/faculty-ui/button";
import { RosterDialog, useDialogClose } from "@/features/students/roster-dialog";
import { TrashIcon, XIcon } from "@phosphor-icons/react";

export function DeleteClass({
  classId,
  title,
  iconOnly = false,
}: {
  classId: string;
  title: string;
  iconOnly?: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
  const validationId = useId();
  const [submitted, setSubmitted] = useState(false);

  const nameInvalid = submitted && name !== title;
  const confirmationInvalid = submitted && confirmation !== "delete";
  const ready = name === title && confirmation === "delete";

  function close() {
    setTrigger(null);
    setName("");
    setConfirmation("");
    setSubmitted(false);
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    setSubmitted(true);
    if (!ready) {
      const inputs = event.currentTarget.querySelectorAll<HTMLInputElement>("input");
      (name !== title ? inputs[0] : inputs[1])?.focus();
      return;
    }
    const input = DeleteClassInput.safeParse({ title: name, confirmation });
    if (!input.success) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const current = await fetch(`/api/v1/faculty/classes/${classId}`, { cache: "no-store" });
      const detail = await current.json();
      if (!current.ok) throw new Error(detail.error?.message ?? "Could not load this class.");
      if (detail.data.classSession.title !== name) {
        throw new Error("The class title changed. Reload before archiving it.");
      }
      const response = await fetch(`/api/v1/faculty/classes/${classId}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          "X-Class-Edit-Token": detail.data.editToken,
        },
        body: JSON.stringify(input.data),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Archiving could not be confirmed.");
      close();
      router.push("/faculty");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Archiving could not be confirmed. Reload before retrying.",
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <>
      <Button
        variant="danger-quiet"
        type="button"
        icon={TrashIcon}
        fx="wiggle"
        className={iconOnly ? "btn-icon" : ""}
        aria-label={iconOnly ? "Archive class" : undefined}
        title={iconOnly ? "Archive class" : undefined}
        onClick={(event) => setTrigger(event.currentTarget)}
      >
        {iconOnly ? null : "Archive class"}
      </Button>
      {trigger && (
        <RosterDialog
          title="Archive class session?"
          label={`Archive ${title}`}
          onCancel={close}
          disabled={pending}
          returnFocus={trigger}
          tone="danger"
        >
          <form className="website-form event-delete" onSubmit={submit} noValidate>
            <p className="website-muted">
              This archives the class session and stops scanner access. Attendance history remains
              available in reports.
            </p>
            <fieldset disabled={pending}>
              <label>
                Type the class title exactly
                <input
                  autoComplete="off"
                  spellCheck={false}
                  value={name}
                  placeholder={`Enter ${title}`}
                  aria-invalid={nameInvalid}
                  aria-describedby={nameInvalid ? `${validationId}-name` : undefined}
                  onChange={(e) => setName(e.target.value)}
                  required
                  maxLength={160}
                />
              </label>
              {nameInvalid && (
                <p className="website-error" id={`${validationId}-name`} role="alert">
                  The class title does not match. Type it exactly as shown.
                </p>
              )}
              <p className="website-muted">{title}</p>
              <label>
                Type delete to confirm
                <input
                  autoComplete="off"
                  spellCheck={false}
                  autoCapitalize="none"
                  value={confirmation}
                  placeholder="Type delete"
                  aria-invalid={confirmationInvalid}
                  aria-describedby={
                    confirmationInvalid ? `${validationId}-confirmation` : undefined
                  }
                  onChange={(e) => setConfirmation(e.target.value)}
                  required
                />
              </label>
              {confirmationInvalid && (
                <p className="website-error" id={`${validationId}-confirmation`} role="alert">
                  Type delete in lowercase to confirm.
                </p>
              )}
            </fieldset>
            <div className="website-scanner-actions">
              <Button
                variant="danger"
                type="submit"
                icon={TrashIcon}
                busy={pending}
                disabled={pending}
              >
                {pending ? "Archiving…" : "Archive class"}
              </Button>
              <CancelButton disabled={pending} />
            </div>
            {error && (
              <p className="website-error" role="alert">
                {error}
              </p>
            )}
          </form>
        </RosterDialog>
      )}
    </>
  );
}

function CancelButton({ disabled }: { disabled: boolean }) {
  const close = useDialogClose();
  return (
    <Button type="button" icon={XIcon} fx="spin" onClick={close} disabled={disabled}>
      Cancel
    </Button>
  );
}
