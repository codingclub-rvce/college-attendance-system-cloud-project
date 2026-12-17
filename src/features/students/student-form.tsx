"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import {
  ArrowCounterClockwiseIcon,
  FloppyDiskIcon,
  UserPlusIcon,
  XIcon,
} from "@phosphor-icons/react";
import { Button } from "@/features/faculty-ui/button";
import {
  CreateStudentInput,
  STUDENT_FIELDS,
  StudentInput,
  StudentRecordSchema,
  UpdateStudentInput,
  type StudentRecord,
} from "./contracts";
import { StudentFields, type StudentFieldErrors } from "./student-fields";
import { StudentSaveCheck } from "./student-save-check";

const ErrorResponse = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    fields: z.array(z.object({ path: z.string(), message: z.string().optional() })).optional(),
  }),
});
type SaveAttempt = { profile: StudentInput; studentId?: string };

export function StudentForm({ student }: { student?: StudentRecord }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const base = useRef(student);
  const inFlight = useRef(false);
  const blocked = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<StudentFieldErrors>({});
  const [savedId, setSavedId] = useState("");
  const [status, setStatus] = useState("");
  const [stale, setStale] = useState(false);
  const [conflict, setConflict] = useState<{ usn: string; studentId: string } | null>(null);
  const [unconfirmed, setUnconfirmed] = useState<SaveAttempt | null>(null);

  function confirmed(record: StudentRecord, reconciled = false) {
    blocked.current = false;
    setUnconfirmed(null);
    setError("");
    setFields({});
    setSavedId(record.id);
    setStatus(
      reconciled
        ? "Stored student record confirmed."
        : student
          ? "Student saved."
          : "Student added.",
    );
    const form = formRef.current;
    if (student) {
      base.current = record;
      if (form) {
        for (const key of STUDENT_FIELDS) {
          const input = form.elements.namedItem(key);
          if (input instanceof HTMLInputElement || input instanceof HTMLSelectElement) {
            input.value = String(record[key] ?? "");
          }
        }
        const reason = form.elements.namedItem("reason");
        if (reason instanceof HTMLTextAreaElement) reason.value = "";
      }
    } else {
      form?.reset();
    }
    router.refresh();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || blocked.current || stale) return;
    setError("");
    setFields({});
    setSavedId("");
    setStatus("");
    setConflict(null);

    const form = event.currentTarget;
    const values = new FormData(form);
    const raw = {
      fullName: values.get("fullName"),
      usn: values.get("usn"),
      studentId: values.get("studentId"),
      department: values.get("department"),
      semester: values.get("semester") ? Number(values.get("semester")) : null,
      section: values.get("section"),
      graduationYear: values.get("graduationYear") ? Number(values.get("graduationYear")) : null,
      email: values.get("email"),
      phone: values.get("phone"),
      status: values.get("status"),
    };
    const parsed = student
      ? UpdateStudentInput.safeParse({
          ...raw,
          editToken: base.current?.editToken,
          reason: values.get("reason"),
        })
      : CreateStudentInput.safeParse(raw);

    if (!parsed.success) {
      const issues: StudentFieldErrors = {};
      for (const issue of parsed.error.issues) {
        const name = String(issue.path[0]);
        if (name in raw || name === "reason") {
          issues[name as keyof StudentFieldErrors] ??= issue.message;
        }
      }
      setFields(issues);
      setError("Check the highlighted student fields.");
      const first = Object.keys(issues)[0];
      if (first) {
        requestAnimationFrame(() => form.querySelector<HTMLElement>(`#student-${first}`)?.focus());
      }
      return;
    }

    const profile = StudentInput.parse(
      Object.fromEntries(STUDENT_FIELDS.map((key) => [key, parsed.data[key]])),
    );
    const attempt: SaveAttempt = { profile, ...(student ? { studentId: student.id } : {}) };
    const uncertain = () => {
      blocked.current = true;
      setUnconfirmed(attempt);
    };

    inFlight.current = true;
    setPending(true);
    try {
      const response = await fetch(
        student ? `/api/v1/faculty/students/${student.id}` : "/api/v1/faculty/students",
        {
          method: student ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed.data),
        },
      );
      if (response.status >= 500 || response.status === 408) uncertain();
      const body: unknown = await response.json();
      if (!response.ok) {
        const failure = ErrorResponse.safeParse(body);
        if (!failure.success) throw new Error("Unconfirmed response");
        setError(failure.data.error.message);
        setStale(["STUDENT_CHANGED", "STUDENT_ARCHIVED"].includes(failure.data.error.code));
        if (failure.data.error.code === "STUDENT_IDENTIFIER_CONFLICT") {
          setConflict({ usn: profile.usn ?? "", studentId: profile.studentId });
          setFields({
            usn: "Review the existing identifiers.",
            studentId: "Review the existing identifiers.",
          });
        } else if (failure.data.error.fields) {
          const errors: StudentFieldErrors = {};
          for (const issue of failure.data.error.fields) {
            if (issue.path in raw || issue.path === "reason") {
              errors[issue.path as keyof StudentFieldErrors] = issue.message ?? "Check this field.";
            }
          }
          setFields(errors);
        }
        return;
      }
      const success = z
        .object({ data: z.object({ student: StudentRecordSchema }) })
        .safeParse(body);
      if (!success.success) throw new Error("Unconfirmed save response");
      confirmed(success.data.data.student);
    } catch {
      uncertain();
      setError("The save could not be confirmed. Check the stored student before trying again.");
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  function fieldChanged(name: keyof StudentFieldErrors) {
    setSavedId("");
    setStatus("");
    setError("");
    setFields((previous) => {
      const next = { ...previous };
      delete next[name];
      return next;
    });
    if (name === "usn" || name === "studentId") setConflict(null);
  }

  return (
    <form
      className="website-form"
      ref={formRef}
      onSubmit={submit}
      noValidate
      onChange={(event) => {
        const target = event.target;
        if (
          (target instanceof HTMLInputElement ||
            target instanceof HTMLSelectElement ||
            target instanceof HTMLTextAreaElement) &&
          target.name
        ) {
          fieldChanged(target.name as keyof StudentFieldErrors);
        }
      }}
    >
      <fieldset disabled={pending || stale || Boolean(unconfirmed)}>
        <StudentFields student={student} errors={fields} onFieldChange={fieldChanged} />
      </fieldset>
      <div className="website-scanner-actions">
        <Button
          variant="primary"
          icon={student ? FloppyDiskIcon : UserPlusIcon}
          busy={pending}
          disabled={pending || stale || Boolean(unconfirmed)}
          type="submit"
        >
          {pending ? "Saving…" : student ? "Save student" : "Add student"}
        </Button>
        {student && (
          <Button
            type="button"
            icon={XIcon}
            fx="spin"
            disabled={pending || Boolean(unconfirmed)}
            onClick={() => {
              if (!inFlight.current && !blocked.current) {
                router.push(`/faculty/students/${student.id}`);
              }
            }}
          >
            Cancel without saving
          </Button>
        )}
      </div>
      {error && (
        <p className="website-error" role="alert">
          {error}
        </p>
      )}
      {conflict && (
        <div className="website-scanner-actions">
          {(
            [
              ["usn", "Find existing USN"],
              ["studentId", "Find existing Student ID"],
            ] as const
          ).map(([key, label]) => (
            <Link
              key={key}
              className="website-link"
              href={{ pathname: "/faculty/students", query: { q: conflict[key] } }}
              target="_blank"
              rel="noopener noreferrer"
            >
              {label}
            </Link>
          ))}
        </div>
      )}
      {stale && (
        <Button
          type="button"
          icon={ArrowCounterClockwiseIcon}
          fx="spin"
          onClick={() => window.location.reload()}
        >
          Reload current student record
        </Button>
      )}
      <p className="website-status" role="status">
        {status}
      </p>
      {savedId && !student && (
        <Link className="website-link" href={`/faculty/students/${savedId}`}>
          Open student record
        </Link>
      )}
      {unconfirmed && (
        <StudentSaveCheck
          expected={unconfirmed.profile}
          studentRecordId={unconfirmed.studentId}
          onConfirmed={(record) => confirmed(record, true)}
          onReturn={() => {
            blocked.current = false;
            setUnconfirmed(null);
            setError("");
          }}
        />
      )}
    </form>
  );
}
