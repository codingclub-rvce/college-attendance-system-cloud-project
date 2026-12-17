"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { ApiResponseError, ApiResponseSuccess } from "@/lib/api/response";
import { isValidUuid, validateCreateClassInput, type ClassSessionObject } from "./contracts";
import { ReconcileCreate } from "./reconcile-create";
import { ReportDate, ReportSelect } from "@/features/reports/report-fields";
import { Button } from "@/features/faculty-ui/button";
import { FloppyDiskIcon, PlusIcon } from "@phosphor-icons/react";

const timeFields = [
  { key: "startsAt", label: "Class starts" },
  { key: "endsAt", label: "Class ends", after: "startsAt" },
] as const;

export function CreateClassForm({
  initial,
  courses = [],
  onCreated,
}: {
  initial?: { classSession: ClassSessionObject; editToken: string };
  courses?: { id: string; code: string; title: string }[];
  onCreated?: () => void;
}) {
  const router = useRouter();
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState("");
  const [stale, setStale] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const createBlocked = useRef(false);

  const localValue = (value: string) =>
    new Date(new Date(value).getTime() + 330 * 60000)
      .toISOString()
      .slice(0, 23)
      .replace(/:00\.000$/, "");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || (!initial && createBlocked.current)) return;
    setError("");
    setCreated("");

    const form = event.currentTarget;
    const fields = new FormData(form);
    const times = Object.fromEntries(
      timeFields.map(({ key }) => {
        const localTime = String(fields.get(key) ?? "");
        return [
          key,
          localTime ? `${localTime.length === 16 ? localTime + ":00" : localTime}+05:30` : "",
        ];
      }),
    );
    const payload = {
      ...(initial ? {} : { courseId: String(fields.get("courseId") ?? "") || null }),
      title: fields.get("title"),
      courseCode: String(fields.get("courseCode") ?? "") || null,
      room: String(fields.get("room") ?? "") || null,
      ...times,
    };

    if (!initial) {
      const validation = validateCreateClassInput(payload);
      if (!validation.ok) {
        setError(validation.error);
        return;
      }
    }

    submitting.current = true;
    setPending(true);
    try {
      const changes: Record<string, unknown> = {
        title: fields.get("title"),
        courseCode: String(fields.get("courseCode") ?? "") || null,
        room: String(fields.get("room") ?? "") || null,
      };
      if (initial) {
        if (changes.title === initial.classSession.title) delete changes.title;
        if (changes.courseCode === initial.classSession.courseCode) delete changes.courseCode;
        if (changes.room === initial.classSession.room) delete changes.room;
        for (const { key } of timeFields) {
          if (
            new Date(String(times[key])).getTime() !== new Date(initial.classSession[key]).getTime()
          ) {
            changes[key] = times[key];
          }
        }
        if (Object.keys(changes).length === 0) {
          setCreated("No changes to save");
          return;
        }
      }

      const response = await fetch(
        initial ? `/api/v1/faculty/classes/${initial.classSession.id}` : "/api/v1/faculty/classes",
        {
          method: initial ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
            ...(initial ? { "X-Class-Edit-Token": initial.editToken } : {}),
          },
          body: JSON.stringify(initial ? changes : payload),
        },
      );
      if (response.status === 401 || response.status === 403) {
        setError("Your session may have ended. Open faculty sign-in and try again.");
        return;
      }
      if (!response.ok) {
        if (!initial && (response.status >= 500 || response.status === 408)) {
          createBlocked.current = true;
          setUnconfirmed(true);
        }
        if (response.status === 409) setStale(true);
        const body: ApiResponseError = await response.json();
        setError(body.error.message);
        return;
      }
      const body: ApiResponseSuccess<{ classSession: ClassSessionObject }> = await response.json();
      if (
        !isValidUuid(body?.data?.classSession?.id) ||
        typeof body?.data?.classSession?.title !== "string"
      ) {
        throw new Error("Unconfirmed save response");
      }
      if (!initial) form.reset();
      setCreated(initial ? "Class updated" : `Class scheduled for ${body.data.classSession.title}`);
      router.refresh();
      if (!initial && onCreated) window.setTimeout(onCreated, 700);
    } catch {
      if (!initial) {
        createBlocked.current = true;
        setUnconfirmed(true);
      }
      setError("The save could not be confirmed. Reload the class list before trying again.");
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <form className="website-form" onSubmit={submit}>
      {initial && <p className="website-muted">Enter all dates and times in IST.</p>}
      <fieldset disabled={pending || stale || unconfirmed}>
        {!initial && courses.length > 0 && (
          <ReportSelect
            label="Course (optional)"
            name="courseId"
            defaultValue=""
            options={[
              { value: "", label: "Standalone class session" },
              ...courses.map((c) => ({ value: c.id, label: `${c.code} — ${c.title}` })),
            ]}
          />
        )}
        <label>
          Class title
          <input
            name="title"
            maxLength={160}
            required
            defaultValue={initial?.classSession.title}
            placeholder="e.g. Cloud Computing — Extra Lab"
          />
        </label>
        <div className="website-time-fields">
          <label>
            Course code (optional)
            <input
              name="courseCode"
              maxLength={32}
              autoCapitalize="characters"
              defaultValue={initial?.classSession.courseCode ?? ""}
              placeholder="e.g. IS352IA"
            />
          </label>
          <label>
            Room / Lab (optional)
            <input
              name="room"
              maxLength={64}
              defaultValue={initial?.classSession.room ?? ""}
              placeholder="e.g. ISE-304"
            />
          </label>
        </div>
        <div className="website-time-fields">
          {timeFields.map((field) => (
            <ReportDate
              key={field.key}
              label={field.label}
              name={field.key}
              inputType="datetime-local"
              required
              notBefore={"after" in field ? field.after : undefined}
              defaultValue={initial ? localValue(initial.classSession[field.key]) : ""}
            />
          ))}
        </div>
      </fieldset>
      <Button
        variant="primary"
        type="submit"
        icon={initial ? FloppyDiskIcon : PlusIcon}
        busy={pending}
        disabled={pending || stale || unconfirmed}
      >
        {pending ? "Saving…" : initial ? "Save class" : "Schedule class"}
      </Button>
      {error && (
        <p className="website-error" role="alert">
          {error}
        </p>
      )}
      <p className="website-status" role="status">
        {created && `${created}.`}
      </p>
      {stale && (
        <Button type="button" onClick={() => window.location.reload()}>
          Reload latest class
        </Button>
      )}
      {unconfirmed && (
        <ReconcileCreate
          onReviewed={() => {
            createBlocked.current = false;
            setUnconfirmed(false);
            setError("");
          }}
        />
      )}
    </form>
  );
}
